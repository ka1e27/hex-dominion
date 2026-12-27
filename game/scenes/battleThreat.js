// Threat readout for the player's settlements (docs/BACKLOG.md #1): for every settlement of yours that enemy squads are marching on (or already
// besieging), whether it holds if nobody gives another order. Like the forecast of a send (battle/sim.js previewSend) it plays the battle on, on a
// scratch copy, so every rule counts as it will: a Champion's or a veteran's strength, walls, your own squads and arrows in the attackers' way, help
// already marching, a supply line. It used to be a formula that knew none of these (PLAN-PHASE17 17N). Pure: reads a BattleState, never mutates it.
import { FORECAST, TICK_SEC } from '../config/battle.js';
import { trialOf, step } from '../battle/sim.js';
import { assaultStrengths } from '../battle/resolve.js';
import { warBandShare } from '../battle/fallen.js';
import { DEATH_THRESHOLD } from '../battle/combat.js';
import { PLAYER_OWNER } from '../battle/owner.js';
import { playOn } from './battleForecast.js';

/**
 * @typedef {Object} Threat
 * @property {number} siteId
 * @property {number} incoming total enemy troops heading here (including those already at the gate)
 * @property {boolean} holds
 * @property {number} loss     troops the garrison loses to them (if it holds): 0 when none of them gets there
 * @property {number|null} short garrison troops missing to hold (if it falls), null when no number would do
 * @property {string} text     "−14 · holds", "holds", "falls, 6 short" or "falls"
 */

/**
 * @param {object} battle BattleState
 * @returns {Map<number, Threat>} keyed by player-owned site id; sites nobody is coming for are absent
 */
export function computeThreats(battle) {
  const play = threatSlices(battle, 'threats');
  for (;;) { const { done, value } = play.next(); if (done) return value; }
}

/**
 * The chips of the battle on the screen, asked every frame (`dt`: its seconds): they are played a frame's share at a time (playOn), anew every
 * `everyMs`, and the last whole answer stands until the next is done, but not for a settlement that has fallen meanwhile.
 * @param {() => number} now real time in ms
 * @returns {(battle: object, dt: number) => Map<number, Threat>}
 */
export function createThreatWatch(now, everyMs) {
  let threats = new Map();
  let play = null;
  let at = -Infinity;
  return (battle, dt) => {
    if (!play && now() - at >= everyMs) { at = now(); play = threatSlices(battle, 'chips'); }
    if (play) {
      const { done, value } = playOn(play, dt, now);
      if (done) { threats = value; play = null; }
    }
    for (const id of threats.keys()) if (battle.sites[id].owner !== PLAYER_OWNER) threats.delete(id);
    return threats;
  };
}

/**
 * computeThreats in pieces of FORECAST.sliceTicks ticks: the battle may go on between them, all play on from how it stood at the first.
 * @param {string} use whose scratch copy it plays on (battle/sim.js trialOf)
 */
function* threatSlices(battle, use) {
  const out = new Map();
  const open = new Map(); // settlement id -> the attack on it as it stands
  for (const q of battle.squads) {
    const site = battle.sites[q.to];
    if (q.owner === PLAYER_OWNER || !site || site.owner !== PLAYER_OWNER) continue;
    if (!open.has(q.to)) open.set(q.to, { ids: new Set(), incoming: 0, loss: 0, short: null });
    const attack = open.get(q.to);
    attack.ids.add(q.id);
    attack.incoming += q.count;
  }
  if (!open.size) return out;

  const trial = trialOf(battle, use);
  const until = trial.t + FORECAST.maxSec;
  const settle = (siteId, attack, holds) => {
    open.delete(siteId);
    const loss = Math.round(attack.loss);
    const short = holds ? 0 : attack.short == null ? null : Math.max(1, Math.ceil(attack.short));
    const text = !holds ? (short == null ? 'falls' : `falls, ${short} short`) : loss ? `−${loss} · holds` : 'holds';
    out.set(siteId, { siteId, incoming: Math.round(attack.incoming), holds, loss, short, text });
  };
  for (let n = 1; open.size; n++) {
    const over = !!trial.result || trial.t >= until;
    for (const [siteId, attack] of open) {
      const squads = trial.squads.filter((q) => attack.ids.has(q.id));
      if (over || !squads.length) { settle(siteId, attack, true); continue; }
      const site = trial.sites[siteId];
      attack.before = site.troops;
      attack.fought = !!site.assault;
      if (!squads.some((q) => q.seg >= q.path.length - 1)) continue; // none of them is at the last tile yet: it cannot fall in this step
      const strength = squads.reduce((n, q) => n + q.count * (q.power ?? 1), 0);
      const { atkPerTroop, defPerTroop } = assaultStrengths(trial, site, squads[0].owner, strength, trial.t);
      const share = warBandShare(trial, site, squads[0].owner);
      const each = defPerTroop - share * atkPerTroop; // one more defender, less what an Ashen war band gains when it dies
      const dying = (strength * atkPerTroop) / each; // the defenders it still takes to kill them all
      const slain = squads.reduce((n, q) => n + q.count, 0) + (share * dying) / (squads[0].power ?? 1);
      // what its garrison lacks, should it fall now: those, less what it has and what the slain bring it (the Gravewarden)
      attack.short = each > 0 ? dying + DEATH_THRESHOLD - site.troops - (trial.player.reclaim || 0) * slain : null;
    }
    if (!open.size) break;
    step(trial, TICK_SEC);
    for (const [siteId, attack] of open) {
      const site = trial.sites[siteId];
      if (site.owner !== PLAYER_OWNER) settle(siteId, attack, false);
      else if (attack.fought || site.assault) attack.loss += Math.max(0, attack.before - site.troops);
    }
    if (n % FORECAST.sliceTicks === 0) yield;
  }
  return out;
}
