// The move of the rival who holds the region (PLAN-PHASE25 25C): the Legion's Charge, the Covenant's Eye, the Horde's Riders. Numbers: config/rivalMoves.js.
// Pure: no DOM, no Math.random, no Date.now. Called from inside step() (sim.js), so a command log replays it exactly.
//
//   battle.enemy.move = 'charge' | 'eye' | 'riders'          (meta/progression.js enemyBattleStats; absent in defended regions and in battles saved before)
//   battle.move = { stage: 'wait' | 'called', at, to?, from?, for? }   charge and riders: when the next one is called or leaves; at which settlements, from which, and for each of those at which (plain JSON, saved)
//               = { stage: 'rests' | 'glides' | 'blind' | 'shut', at, site, to? }   eye (and every settlement of theirs then holds `eyeDef`, combat.js siteDefence)
//
// Events: rivalMove { move, stage: 'call', at, from: [site ids], to: [site ids] } when it is told, a `send` with `move` for every squad that leaves;
//         rivalMove { move: 'eye', stage: 'glide' | 'rest' | 'blind' | 'shut', site, to?, at? }.
import { BATTLE } from '../config/battle.js';
import { RIVAL_MOVES } from '../config/rivalMoves.js';
import { PLAYER_OWNER } from './owner.js';
import { garrisonPerTroopStrength } from './combat.js';
import { canRoute, routeCost } from './routing.js';
import { sendFromSite } from './squads.js';

const EPS = 1e-9;
const WORTH = { keep: 2.2, town: 1.4, fort: 1.3, village: 1.1, hamlet: 0.8, tower: 0.8 }; // what the Legion would rather have

const everySec = (battle, sec) => sec * (battle.enemy.moveEvery ?? 1);
const theirs = (battle) => battle.sites.filter((s) => s.owner === battle.arena.enemyFaction);
const yours = (battle) => battle.sites.filter((s) => s.owner === PLAYER_OWNER);
const stormed = (battle, s) => !!s.assault && s.assault.owner !== battle.arena.enemyFaction;

/** One tick (sim.js step). Nothing at all unless the arena's enemy has a move. */
export function processRivalMove(battle, t) {
  const kind = battle.enemy && battle.enemy.move;
  if (!kind || battle.result) return;
  if (kind === 'eye') processEye(battle, t);
  else if (kind === 'charge') processCalled(battle, t, 'charge', planCharge);
  else if (kind === 'riders') processCalled(battle, t, 'riders', planRiders);
}

/** True while the Legion gathers for its Charge: its AI begins nothing else (ai.js). */
export function gathering(battle) {
  return !!battle.move && battle.move.stage === 'called' && battle.enemy.move === 'charge';
}

/** What a called move will send, as far as it can be told now: [{ from, to, count, inSec }] (inSec: until they arrive). For a General who leads alone (steward.js). */
export function calledSquads(battle) {
  const m = battle.move;
  if (!m || m.stage !== 'called') return [];
  const cfg = RIVAL_MOVES[battle.enemy.move];
  const foe = battle.arena.enemyFaction;
  const speed = BATTLE.baseSpeed * battle.enemy.speed * (cfg.speed ?? 1);
  const out = [];
  for (const [i, from] of m.from.entries()) {
    const s = battle.sites[from];
    const count = Math.floor(s.troops * (s.type === 'keep' ? cfg.keepShare ?? cfg.share : cfg.share));
    const cost = s.owner === foe && count >= 1 ? routeCost(battle, foe, from, m.for[i]) : Infinity;
    if (Number.isFinite(cost)) out.push({ from, to: m.for[i], count, inSec: Math.max(0, m.at - battle.t) + cost / speed });
  }
  return out;
}

// --- called moves: wait, call, go --------------------------------------------------------------------------------------------------------
function processCalled(battle, t, kind, plan) {
  const cfg = RIVAL_MOVES[kind];
  const m = battle.move || (battle.move = { stage: 'wait', at: (battle.enemy.graceSec ?? 0) + cfg.firstSec });
  if (t + EPS < m.at) return;
  const pairs = plan(battle, t, cfg, m);
  if (m.stage === 'wait') {
    if (!pairs.length) { m.at = t + cfg.lookSec; return; } // nobody to send, or nobody to send them at
    m.stage = 'called';
    m.at = t + cfg.warnSec;
    m.to = [...new Set(pairs.map((p) => p.to))];
    m.from = pairs.map((p) => p.from);
    m.for = pairs.map((p) => p.to);
    battle.events.push({ type: 'rivalMove', move: kind, stage: 'call', at: m.at, from: m.from.slice(), to: m.to.slice() });
    return;
  }
  if (!pairs.length) { battle.move = { stage: 'wait', at: t + cfg.lookSec }; return; } // the settlement it was told for is lost, or out of reach: nobody marches untold
  for (const p of pairs) {
    const squad = sendFromSite(battle, p.from, p.to, p.share, { move: kind });
    if (squad && p.speed) squad.speedMult = (squad.speedMult ?? 1) * p.speed;
  }
  battle.move = { stage: 'wait', at: t + everySec(battle, cfg.everySec) };
}

/** Every settlement that is not stormed sends a share of its men to one of yours, never to a War Camp: the one that is worth most for the men it takes. Once called, it is the only target. */
function planCharge(battle, t, cfg, m) {
  const foe = battle.arena.enemyFaction;
  const sources = theirs(battle).filter((s) => s.type !== 'gate' && !stormed(battle, s));
  const share = (s) => (s.type === 'keep' ? cfg.keepShare : cfg.share);
  const goes = (s, to) => Math.floor(s.troops * share(s)) >= 1 && canRoute(battle, foe, s.id, to.id);
  const against = (to) => sources.filter((s) => goes(s, to));
  const men = (list) => list.reduce((n, s) => n + Math.floor(s.troops * share(s)), 0);
  let to = null;
  if (m.stage === 'called') {
    const told = battle.sites[m.to[0]];
    if (told.owner === PLAYER_OWNER) to = told;
  } else {
    let best = 0;
    for (const s of yours(battle)) {
      if (s.type === 'camp') continue; // that would be the battle's end, not a move in it
      const list = against(s);
      if (men(list) < cfg.minTroops) continue;
      const holds = Math.max(1, s.troops) * garrisonPerTroopStrength(s, PLAYER_OWNER, battle.player, foe, battle.enemy, t);
      const far = Math.min(...list.map((x) => routeCost(battle, foe, x.id, s.id)));
      const score = ((WORTH[s.type] ?? 1) * men(list)) / (holds * (far + 4));
      if (score > best) { best = score; to = s; }
    }
  }
  return to ? against(to).map((s) => ({ from: s.id, to: to.id, share: share(s) })) : [];
}

/** Your weakest settlements they can ride to (at most cfg.targets), and for each of theirs the nearest of those. */
function planRiders(battle, t, cfg, m) {
  const foe = battle.arena.enemyFaction;
  const sources = theirs(battle).filter((s) => s.type !== 'gate' && !stormed(battle, s) && Math.floor(s.troops * cfg.share) >= Math.max(1, Math.ceil(cfg.minTroops * cfg.share)));
  let targets;
  if (m.stage === 'called') targets = m.to.map((id) => battle.sites[id]).filter((s) => s.owner === PLAYER_OWNER);
  else {
    targets = yours(battle).filter((s) => sources.some((x) => canRoute(battle, foe, x.id, s.id))).sort((a, b) => a.troops - b.troops || a.id - b.id).slice(0, cfg.targets);
  }
  const load = new Map(targets.map((s) => [s.id, 0]));
  const pairs = [];
  for (const s of sources) {
    let to = null;
    let best = Infinity;
    for (const x of targets) {
      if (!canRoute(battle, foe, s.id, x.id)) continue;
      const cost = routeCost(battle, foe, s.id, x.id) + 6 * load.get(x.id); // another one each, while there are others
      if (cost < best) { best = cost; to = x; }
    }
    if (!to) continue;
    load.set(to.id, load.get(to.id) + 1);
    pairs.push({ from: s.id, to: to.id, share: cfg.share, speed: cfg.speed });
  }
  return pairs;
}

// --- the Eye -----------------------------------------------------------------------------------------------------------------------------
/** The settlement of theirs most of your men are on their way to, or storming; null when nobody marches on them. */
function watched(battle) {
  const on = new Map();
  for (const q of battle.squads) {
    const to = battle.sites[q.to];
    if (q.owner === PLAYER_OWNER && to && to.owner === battle.arena.enemyFaction) on.set(to, (on.get(to) || 0) + q.count);
  }
  let best = null;
  for (const [s, n] of on) if (!best || n > best.n || (n === best.n && s.id < best.s.id)) best = { s, n };
  return best && best.s;
}

/** What the Eye does for each settlement now (combat.js siteDefence): more where it rests, less at all their others; nothing for yours. */
function guard(battle, cfg) {
  const m = battle.move;
  for (const s of battle.sites) {
    if (s.owner === battle.arena.enemyFaction) s.eyeDef = m.stage === 'rests' && m.site === s.id ? cfg.def : cfg.away;
    else if (s.eyeDef) delete s.eyeDef;
  }
}

function processEye(battle, t) {
  lookRound(battle, t, RIVAL_MOVES.eye);
  if (battle.move) guard(battle, RIVAL_MOVES.eye);
}

/** One look: it rests, sees where most of your men are marching, glides there. It is blind for a while when the settlement under it falls, and shut while only one is left. */
function lookRound(battle, t, cfg) {
  const mine = theirs(battle);
  const say = (stage, more) => battle.events.push({ type: 'rivalMove', move: 'eye', stage, site: battle.move.site, ...more });
  const m = battle.move;
  if (mine.length <= 1) { // nothing left to choose between
    if (!m || m.stage === 'shut') { battle.move = { stage: 'shut', at: t, site: mine.length ? mine[0].id : 0 }; return; }
    battle.move = { stage: 'shut', at: t, site: m.site };
    say('shut');
    return;
  }
  const keep = mine.find((s) => s.type === 'keep') || mine[0];
  if (!m || m.stage === 'shut') { // it opens over the keep (again, when they have taken a settlement back)
    battle.move = { stage: 'rests', at: Math.max(t, battle.enemy.graceSec ?? 0) + cfg.lookSec, site: keep.id };
    if (m) say('rest');
    return;
  }
  const faction = battle.arena.enemyFaction;
  const glide = (to) => { battle.move = { stage: 'glides', at: t + cfg.glideSec, site: m.site, to: to.id }; say('glide', { to: to.id, at: battle.move.at }); };
  if (m.stage === 'rests' && battle.sites[m.site].owner !== faction) {
    battle.move = { stage: 'blind', at: t + cfg.blindSec, site: m.site };
    say('blind', { at: battle.move.at });
    return;
  }
  if (t + EPS < m.at) return;
  const look = watched(battle);
  if (m.stage === 'rests') {
    m.at = t + everySec(battle, cfg.lookSec);
    if (look && look.id !== m.site) glide(look);
  } else if (m.stage === 'blind') glide(look || keep);
  else if (battle.sites[m.to].owner !== faction) glide(look || keep); // it fell before the Eye was there
  else { battle.move = { stage: 'rests', at: t + everySec(battle, cfg.lookSec), site: m.to }; say('rest'); }
}
