// Public battle simulation API (ARCHITECTURE §6): createBattle, step, issue, squadPosition,
// previewSend. Pure: no DOM, no Math.random, no Date.now — see docs/ARCHITECTURE.md §1.
//
// step() is deliberately agnostic to who is "playing": it only applies whatever commands are
// queued via issue(). The enemy AI (ai.js) and the harness's player bot (bot.js) are peers
// that read battle state and call issue() themselves (see their files) — step() never calls
// either one. This keeps mechanics fully testable in isolation (a test can construct a
// battle and step() it without any AI ever deciding to do something unplanned) and keeps
// ai.js/bot.js symmetric.
import { SITE_TYPES, SUPPLY, FORECAST, TICK_SEC } from '../config/battle.js';
import {
  effectiveCap, effectiveGrowth, resolveTowerVolleys, resolveEngagements, PLAYER_OWNER,
} from './combat.js';
import { applyPower, processPending } from './powers.js';
import { applyAbility, abilityState, abilityAdvice, abilityBlocked } from './abilities.js';
import { processDragon, initialDragon } from './dragon.js';
import { initialChampion, championSquadRef, processChampion } from './champion.js';
import { processRising } from './fallen.js';
import { processStrikeBack } from './strikeBack.js';
import { processRivalMove } from './rivalMoves.js';
import { processSea } from './sea.js';
import { initialThrone, processThrone, afterThrone, usurperSquadRef } from './throne.js';
import { processBoons } from './boons.js';
import { clearFallen } from './casualties.js';
import { FEATURES } from '../config/features.js';
import { sendFromSite } from './squads.js';
import { advanceMovement, mergeSquads } from './movement.js';
import { resolveCombat, applyGrowth, checkEndConditions, assaultStrengths, winNow } from './resolve.js';
import { getRuntime } from './runtime.js';
import { canRoute, routeFor, routeCost } from './routing.js';
import { computeTerritory, tileOwner, territoryVersion } from './territory.js';
import { squadPosition } from './position.js';

export { squadPosition, canRoute, routeFor, routeCost, computeTerritory, tileOwner, territoryVersion, abilityState, abilityAdvice, abilityBlocked };

/** @returns {object} a fresh BattleState (ARCHITECTURE §6) for an arena + stat blocks. */
export function createBattle(arena, player, enemy, opts = {}) {
  const arenaCopy = {
    ...arena,
    tiles: arena.tiles.map((t) => ({ ...t })),
    sites: arena.sites.map((s) => ({ ...s })),
    focus: { ...arena.focus },
  };
  const playerCopy = { ...player, powers: { ...player.powers } };
  if (player.ability) playerCopy.ability = { ...player.ability };
  // A Beacon in a defended region (DESIGN §10.3): the player's squads march faster in this battle
  if (arenaCopy.playerSpeedMult) playerCopy.speed = (playerCopy.speed ?? 1) * arenaCopy.playerSpeedMult;
  const enemyCopy = { ...enemy };

  const sites = arenaCopy.sites.map((s) => {
    const site = {
      id: s.id,
      tile: s.tile,
      type: s.type,
      owner: s.owner,
      troops: s.troops,
      cap: effectiveCap(s.type, s.owner, playerCopy, s.capMult, s.pCapMult),
      capMult: s.capMult ?? 1,
      growth: effectiveGrowth(s.type, s.owner, playerCopy, arenaCopy.enemyFaction, enemyCopy),
      def: SITE_TYPES[s.type].def * (s.defMult ?? 1),
      bulwarkUntil: 0,
      assault: null,
    };
    // Fortifications (DESIGN §10.3), only on defense arenas: Walls, an Arrow Tower's range and rate, the militia cap scale
    if (s.pCapMult != null) site.pCapMult = s.pCapMult;
    if (s.defMult != null) site.defMult = s.defMult;
    if (s.range != null) site.range = s.range;
    if (s.volleySec != null) site.volleySec = s.volleySec;
    if (s.volleyKills != null) site.volleyKills = s.volleyKills;
    if (s.fort) site.fort = s.fort;
    if (s.feature) site.feature = s.feature;
    if (s.squadPower != null) site.squadPower = s.squadPower;
    if (s.coastal) site.coastal = true; // PLAN-PHASE12: touches open sea (sea lanes, Broadside)
    if (s.port) site.port = true;       // PLAN-PHASE12: a harbour (holding one opens the lanes)
    if (s.throneChampion) site.throneChampion = s.throneChampion; // PLAN-PHASE13: a Champion's post at the Throne's Gate
    if (s.type === 'tower') site.nextVolley = 0;
    return site;
  });

  // Defense mode (ARCHITECTURE §10.3): the arena says so; opts may override the siege timer.
  if (arenaCopy.dragon) arenaCopy.dragon = { ...arenaCopy.dragon };
  const mode = opts.mode ?? arenaCopy.mode ?? 'attack';
  const modeFields = mode === 'defense'
    ? { mode, siegeSec: opts.siegeSec ?? arenaCopy.siegeSec ?? 120 }
    : {};

  const battle = {
    version: 1,
    t: 0,
    tick: 0,
    speed: 1,
    arena: arenaCopy,
    player: playerCopy,
    enemy: enemyCopy,
    sites,
    squads: [],
    supply: [],
    cooldowns: { rally: 0, firestorm: 0, bulwark: 0, march: 0, levy: 0 },
    effects: { marchUntil: 0 },
    pending: [],
    ai: { nextThink: 0, memo: {} },
    commands: [],
    events: [],
    result: null,
    stats: { sent: 0, lost: 0, killed: 0, captured: 0, durationSec: 0 },
    nextId: 0,
    ...opts,
    ...modeFields,
    ...(arenaCopy.dragon ? { dragon: initialDragon(arenaCopy) } : {}),
    ...(arenaCopy.champion ? { champion: initialChampion(arenaCopy) } : {}), // a Vendetta's Champion (PLAN-PHASE4 §4D, battle/champion.js)
    ...(arenaCopy.throne ? { throne: initialThrone(arenaCopy) } : {}), // the Throne of Ages (PLAN-PHASE13, battle/throne.js)
  };
  if (battle.dragon && battle.dragon.perch >= 0) battle.sites[battle.dragon.perch].dragonDef = FEATURES.dragon.perchDef;
  return battle;
}

/** Queues a command; applied at the start of the next step() call. */
export function issue(battle, command) {
  battle.commands.push(command);
  return battle;
}

function applyCommand(battle, cmd, t) {
  if (!cmd) return;
  if (cmd.type === 'send') {
    // Front lines (DESIGN §4.4): sources with no legal route are dropped; if that leaves nothing, the send is refused.
    const froms = Array.isArray(cmd.from) ? cmd.from : [cmd.from];
    let dropped = 0;
    let routable = 0;
    for (const fromId of froms) {
      const site = battle.sites[fromId];
      if (!site || site.owner !== cmd.owner || fromId === cmd.to) continue;
      if (!canRoute(battle, cmd.owner, fromId, cmd.to)) { dropped += 1; continue; }
      routable += 1;
      sendFromSite(battle, fromId, cmd.to, cmd.fraction);
    }
    if (dropped > 0 && routable === 0) {
      battle.events.push({ type: 'refused', reason: 'noRoute', owner: cmd.owner, to: cmd.to });
    }
  } else if (cmd.type === 'supply') {
    applySupply(battle, cmd, t);
  } else if (cmd.type === 'unsupply') {
    applyUnsupply(battle, cmd);
  } else if (cmd.type === 'power') {
    applyPower(battle, cmd, t);
  } else if (cmd.type === 'ability') {
    applyAbility(battle, cmd, t); // a General's once-per-battle active (DESIGN §10.11)
  } else if (cmd.type === 'retreat') {
    battle.result = 'retreat';
    battle.stats.durationSec = t;
    battle.events.push({ type: 'end', result: 'retreat' });
  }
}

// --- Supply lines (DESIGN §4.3) --------------------------------------------------------------------------------
// battle.supply = [{ owner, from, to, nextAt }]: a standing order, at most one per source. Plain JSON, saved with the battle.
function supplyLines(battle) {
  if (!Array.isArray(battle.supply)) battle.supply = []; // a save from before supply lines
  return battle.supply;
}

function asList(v) {
  return Array.isArray(v) ? v : [v];
}

/** `{type:'supply', owner, from, to}` (from may be a list): creates or replaces each source's line. The first send
 * happens on this very tick (if the source holds enough), then every `SUPPLY.intervalSec`. A source with no route to
 * the target gets no line; if none of them can, a `refused` event says so. Repeating the same order changes nothing. */
function applySupply(battle, cmd, t) {
  const to = battle.sites[cmd.to];
  if (!to) return;
  const lines = supplyLines(battle);
  let made = 0;
  let dropped = 0;
  for (const fromId of asList(cmd.from)) {
    const site = battle.sites[fromId];
    if (!site || site.owner !== cmd.owner || fromId === cmd.to) continue;
    if (!canRoute(battle, cmd.owner, fromId, cmd.to)) { dropped += 1; continue; }
    made += 1;
    const at = lines.findIndex((l) => l.from === fromId);
    if (at >= 0 && lines[at].to === cmd.to && lines[at].owner === cmd.owner) continue;
    const line = { owner: cmd.owner, from: fromId, to: cmd.to, nextAt: t };
    if (at >= 0) lines[at] = line;
    else lines.push(line);
    battle.events.push({ type: 'supply', owner: cmd.owner, from: fromId, to: cmd.to });
  }
  if (dropped > 0 && made === 0) {
    battle.events.push({ type: 'refused', reason: 'noRoute', owner: cmd.owner, to: cmd.to });
  }
}

/** `{type:'unsupply', owner, from}` (from may be a list): removes those sources' lines. */
function applyUnsupply(battle, cmd) {
  const lines = supplyLines(battle);
  for (const fromId of asList(cmd.from)) {
    const at = lines.findIndex((l) => l.from === fromId && l.owner === cmd.owner);
    if (at < 0) continue;
    lines.splice(at, 1);
    battle.events.push({ type: 'unsupply', owner: cmd.owner, from: fromId, reason: 'removed' });
  }
}

const SUPPLY_EPS = 1e-9;

/** Runs every standing line: each one checks in every `SUPPLY.intervalSec` and, if its source still belongs to the
 * line's owner, holds at least `SUPPLY.minTroops` and has a route, sends `SUPPLY.fraction` of its troops as an
 * ordinary squad (its `send` event carries `auto: true`). A line whose source changed hands ends; one whose target
 * was captured goes on (it now reinforces). */
function processSupply(battle, t) {
  const lines = supplyLines(battle);
  if (lines.length === 0) return;
  const keep = [];
  for (const line of lines) {
    const from = battle.sites[line.from];
    if (!from || !battle.sites[line.to] || from.owner !== line.owner) {
      battle.events.push({ type: 'unsupply', owner: line.owner, from: line.from, reason: 'lost' });
      continue;
    }
    if (t + SUPPLY_EPS >= line.nextAt) {
      if (from.troops >= SUPPLY.minTroops && canRoute(battle, line.owner, line.from, line.to)) {
        sendFromSite(battle, line.from, line.to, SUPPLY.fraction, { auto: true });
      }
      // Stables next door (DESIGN §5.8): the player's lines check in sooner
      const interval = SUPPLY.intervalSec * (line.owner === PLAYER_OWNER ? (battle.player.supplyIntervalMult ?? 1) : 1);
      line.nextAt += interval;
      if (line.nextAt <= t) line.nextAt = t + interval;
    }
    keep.push(line);
  }
  battle.supply = keep;
}

/** Advances the battle by `dt` seconds. Clears then fills `battle.events`. */
export function step(battle, dt) {
  battle.events = [];
  if (battle.result) return battle;

  const startT = battle.t;
  const commands = battle.commands;
  battle.commands = [];
  for (const cmd of commands) {
    applyCommand(battle, cmd, startT);
    if (battle.result) return battle; // a retreat command ends the battle immediately
  }

  battle.t += dt;
  battle.tick += 1;
  const t = battle.t;
  const champion = battle.champion ? championSquadRef(battle) : null; // the Champion's squad before this step (did it die, or settle?)
  const usurper = battle.throne ? usurperSquadRef(battle) : null; // the Usurper's squad before this step (PLAN-PHASE13)

  processSupply(battle, t);
  const blocked = resolveEngagements(battle);
  advanceMovement(battle, dt, t, blocked);
  mergeSquads(battle);
  processPending(battle, t);
  processDragon(battle, t); // a Dragon's Lair (DESIGN §10.13): flights, telegraphed breath
  processRising(battle, t); // a Barrow Keep (PLAN-PHASE6): its dead rise every 20 s, telegraphed
  processStrikeBack(battle, t); // PLAN-PHASE23: a Free Folk keep's one answer to your first capture, told before it marches
  processRivalMove(battle, t); // PLAN-PHASE25: the Legion's Charge, the Covenant's Eye, the Horde's Riders, each told before it comes
  processSea(battle, dt, t); // PLAN-PHASE12: the Tide Fortress's Tide and boats, Broadside (nothing on a land continent)
  processThrone(battle, dt, t); // PLAN-PHASE13: the Throne of Ages' Champions, phases and borrowing (nothing elsewhere)
  resolveCombat(battle, dt, t);
  resolveTowerVolleys(battle, getRuntime(battle), t);
  processBoons(battle, dt, t); // Boons and Relics (PLAN-PHASE7, battle/boons.js): scorched ground, fire arrows, Martyr's Crown
  clearFallen(battle); // PLAN-PHASE22: a squad that arrows, a Firestorm or flames wore down to nothing is off the field in the same step
  applyGrowth(battle, dt);
  checkEndConditions(battle, t);
  if (battle.champion) processChampion(battle, t, champion); // launches it on time; its fall cuts the war band's attack
  if (battle.throne && afterThrone(battle, t, usurper)) winNow(battle, t); // the Usurper fell with the keep yours: the Throne is won

  return battle;
}

const trials = new WeakMap(); // battle -> its scratch copies by use, kept: tile lookups and routes are then built once, not for every forecast

/** The battle as it stands, as text (it is plain JSON): all of it but the arena and the player's stats, which no rule changes. Orders already queued go with it. */
function standing(battle) {
  const { arena, player, events, ...live } = battle;
  return JSON.stringify(live);
}

/**
 * A scratch copy of the battle, to play on with step() without the battle knowing (previewSlices, scenes/battleThreat.js).
 * @param {string} [use] whose: a forecast is played over several frames, so another one meanwhile must not have the same copy
 * @param {string} [from] the battle as it stood (standing) when the forecast began; by now it may have moved on
 */
export function trialOf(battle, use = 'send', from = standing(battle)) {
  let kept = trials.get(battle);
  if (!kept) { kept = {}; trials.set(battle, kept); }
  const trial = kept[use] || (kept[use] = {});
  const next = { ...JSON.parse(from), arena: battle.arena, player: battle.player, events: [] };
  for (const key of Object.keys(trial)) if (!(key in next)) delete trial[key];
  return Object.assign(trial, next);
}

/** One play of a send on a scratch copy (previewSlices), its first squad `extra` troops stronger; `each`: the defenders one more troop is worth. */
function* playSend(trial, owner, froms, to, fraction, opts, extra) {
  const since = trial.t;
  const queued = trial.commands;
  trial.commands = [];
  for (const cmd of queued) applyCommand(trial, cmd, trial.t); // given under Pause: they go out before this one
  const target = trial.sites[to];
  const out = { sending: 0, arriveSec: 0, outcome: 'fail', remaining: target.troops, short: null, warded: false, routable: false, unroutable: [] };
  const first = trial.nextId;
  for (const id of froms) {
    const site = trial.sites[id];
    if (!site || site.owner !== owner || id === to) continue;
    if (!canRoute(trial, owner, id, to)) { out.unroutable.push(id); continue; }
    out.routable = true;
    sendFromSite(trial, id, to, fraction, opts);
  }
  const sent = trial.squads.filter((q) => q.id >= first);
  if (!sent.length) {
    if (!out.routable && out.unroutable.length) out.outcome = 'noRoute';
    return { out, each: 0 };
  }
  sent[0].count += extra;
  out.sending = sent.reduce((n, q) => n + q.count, 0);
  const power = sent.reduce((n, q) => n + q.count * (q.power ?? 1), 0) / out.sending;

  const hostile = target.owner !== owner;
  const bound = new Set(trial.squads.filter((q) => q.owner === owner && q.to === to).map((q) => q.id));
  const coming = () => trial.squads.filter((q) => bound.has(q.id));
  const until = trial.t + FORECAST.maxSec;
  let arrived = false;
  for (let n = 1; trial.t < until && !trial.result && coming().length && !(hostile && target.owner === owner); n++) {
    step(trial, TICK_SEC);
    if (!arrived) { out.arriveSec = trial.t - since; arrived = sent.some((q) => q.seg >= q.path.length); }
    if (n % FORECAST.sliceTicks === 0) yield;
  }

  out.remaining = target.troops;
  let each = 0;
  if (!hostile) out.outcome = 'reinforce';
  else if (target.owner === owner) {
    out.outcome = 'capture';
    out.remaining += coming().reduce((n, q) => n + q.count, 0);
  } else {
    out.warded = !!(trial.throne && trial.throne.warded && to === trial.arena.throne.keep);
    const { atkPerTroop, defPerTroop } = assaultStrengths(trial, target, owner, (out.sending + target.troops) * power, trial.t);
    each = (atkPerTroop * power) / defPerTroop;
  }
  return { out, each };
}

/**
 * What a send would do if nobody gave another order (ARCHITECTURE §6): the drag's tooltip and arrow, the spoken site cursor. It plays the battle
 * on, on a scratch copy, until the settlement falls or the last squad now bound for it is gone. So every rule counts as it will in the fight:
 * Boons, an ability, veterans, Champions, the dead who rise, arrows and squads on the road, troops already on their way. It used to be a formula
 * beside the rules, which knew none of these (PLAN-PHASE17 17N). Read-only.
 *
 * Front lines (DESIGN §4.4): `routable` is true when at least one source has a legal route; `unroutable` lists the source site ids that have none
 * (a real send drops them). When no source can route, `outcome` is `'noRoute'` and nothing is sent.
 * @param {{auto?: boolean, short?: boolean}} [opts] `auto`: as a supply line sends it; `short: false`: without `short`, which takes two more plays
 * @returns {{ sending: number, arriveSec: number, outcome: 'capture'|'fail'|'reinforce'|'noRoute', remaining: number, short: number|null,
 *   warded: boolean, routable: boolean, unroutable: number[] }}
 *   sending: the troops that march (a Vanguard's extra ones included); arriveSec: until the first of them arrive; remaining: your troops there and on
 *   their way when it falls, or the defenders left; short (a 'fail'): how many more marching troops would take it (null: it is warded, or nothing marches);
 *   warded (a 'fail'): it is the Throne's keep, which cannot fall yet, so waiting helps and more troops do not.
 */
export function previewSend(battle, from, to, fraction, opts = null) {
  const play = previewSlices(battle, from, to, fraction, opts, 'send');
  for (;;) { const { done, value } = play.next(); if (done) return value; }
}

/**
 * previewSend in pieces of FORECAST.sliceTicks ticks (scenes/battleForecast.js): the battle may go on between them, all play on from how it stood at
 * the first. A send that fails yields its answer without `short` as soon as that is known, then plays on for the number.
 * @param {string} use whose scratch copy it plays on (trialOf)
 */
export function* previewSlices(battle, from, to, fraction, opts, use) {
  const froms = Array.isArray(from) ? from : [from];
  const sources = froms.map((id) => battle.sites[id]).filter(Boolean);
  if (!battle.sites[to] || !sources.length) return { sending: 0, arriveSec: 0, outcome: 'fail', remaining: 0, short: null, warded: false, routable: false, unroutable: [] };
  const owner = sources.some((s) => s.owner === PLAYER_OWNER) ? PLAYER_OWNER : sources[0].owner;
  const start = standing(battle);
  const play = (extra) => playSend(trialOf(battle, use, start), owner, froms, to, fraction, opts, extra);
  const { out, each } = yield* play(0);
  if (out.outcome !== 'fail' || out.warded || !out.sending || (opts && opts.short === false)) return out;
  yield { ...out };
  // the bigger send is played too: its longer fight lets the garrison regrow a little, and arrows on the road take their share. What the troops
  // added to it were really worth says how many more it needs
  let added = 0;
  let left = out.remaining;
  let worth = each;
  out.short = 0;
  for (let k = 0; k <= FORECAST.shortTries; k++) {
    out.short += Math.ceil(left / worth) + 1;
    if (k === FORECAST.shortTries) break;
    const more = (yield* play(out.short)).out;
    if (more.outcome !== 'fail') break;
    if (more.remaining < left) worth = (left - more.remaining) / (out.short - added);
    added = out.short;
    left = more.remaining;
  }
  return out;
}
