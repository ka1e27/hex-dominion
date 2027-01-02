// Unrest (PLAN-PHASE11b; numbers in game/config/unrest.js): a structural catch-up for map walls. The clock runs on ACTIVE seconds: while no
// attackable frontier region reads Easy or Fair on its card (the default commander credited), `state.unrest.idleSec` grows; at UNREST.idleSec
// the weakest frontier region (the best power ratio) becomes the target and thins by UNREST.perMin per minute up to UNREST.max, or until it reads
// Easy or Fair itself: then it STAYS as thin as it is (PLAN-PHASE19 19E; it recovered at once, read Hard again after 10 to 50 s, and so on in a
// circle). It calms when it is attacked (calmUnrest), when anything else on the frontier reads Easy or Fair, or when it leaves the frontier; calm
// regions recover UNREST.recoverPerMin per minute. A region being fought for never falls into it (PLAN-PHASE25 25B). Never in a challenge. Pure: no DOM, no Date.now, no Math.random.
import { UNREST } from '../config/unrest.js';
import { attackableFrontier, difficulty } from './progression.js';
import { bestFreeGeneral } from './generals.js';
import { commanderFor, edictMods } from './edicts.js';
import { ensureUnrest, unrestThin } from './unrestState.js';

export * from './unrestState.js';

/** The card's reading of a frontier region: its default commander (the best free General) credited, as world.js shows it. */
function cardDifficulty(state, world, regionId, nowMs) {
  const g = bestFreeGeneral(state, world, regionId, nowMs);
  return difficulty(state, world, regionId, { commander: commanderFor(state, g ? g.id : null) });
}

/** The wait is over: the region in Unrest is thinning (one that reads Easy or Fair, or did a moment ago, only stays as it is). */
const thins = (state) => state.unrest.idleSec >= UNREST.idleSec + edictMods(state).unrestIdleAdd; // Loyal Subjects (PLAN-PHASE13 Ascension 4)

/**
 * Advances Unrest by `dtSec` ACTIVE seconds (call it in chunks of a few seconds; skip it while paused, hidden or in a challenge).
 * MUTATES state.unrest. Returns `{ started, eased }`: the region that has just fallen into Unrest this call (for the first-time toast), and the one
 * that has just thinned until it reads Easy or Fair (for the news that it can be fought now), or null.
 * @param {import('./state.js').GameState} state
 * @param {import('../world/generate.js').World} world
 * @param {number} dtSec
 * @param {number} [nowMs] wall clock, for which Generals are free (the card's commander)
 */
export function tickUnrest(state, world, dtSec, nowMs = 0) {
  const out = { started: null, eased: null };
  if (state.challenge || !(dtSec > 0)) return out;
  const u = ensureUnrest(state);
  const fought = new Set((Array.isArray(state.battles) ? state.battles : []).filter(Boolean).map((r) => r.regionId)); // its garrisons are in the battle already
  const ids = attackableFrontier(state, world).filter((id) => world.regions[id] && world.regions[id].type !== 'dragon'); // the Lair is optional
  let ok = false;
  let stays = false; // the target itself reads Easy or Fair, and nothing else does
  let best = null;
  for (const id of ids) {
    const d = cardDifficulty(state, world, id, nowMs);
    if (d.surrender || d.label === 'Easy' || d.label === 'Fair') {
      if (id === u.target) { stays = true; continue; }
      ok = true;
      break;
    }
    if (!fought.has(id) && (!best || d.ratio > best.ratio)) best = { id, ratio: d.ratio };
  }
  const min = dtSec / 60;
  const calm = ok || !ids.length;
  if (calm || (u.target != null && !ids.includes(u.target))) u.target = null;
  for (const k of Object.keys(u.thin)) { // every region but the active target recovers
    if (Number(k) === u.target) continue;
    const v = Number(u.thin[k]) - UNREST.recoverPerMin * min;
    if (v > 1e-9) u.thin[k] = v; else delete u.thin[k];
  }
  if (stays && thins(state)) out.eased = u.target; // (null where something else reads so too)
  if (calm || stays) { u.idleSec = 0; return out; }
  u.idleSec += dtSec;
  if (u.target == null && thins(state) && best) {
    u.target = best.id;
    out.started = best.id;
  }
  if (u.target != null && thins(state)) u.thin[u.target] = Math.min(UNREST.max, (Number(u.thin[u.target]) || 0) + UNREST.perMin * min);
  return out;
}

/**
 * The player attacks `regionId`: if it is the region in Unrest, it calms (it starts to recover) and the idle clock starts over.
 * @returns {number|null} the idle clock as it stood (stirAgain wants it should the attack be called off), or null: nothing was calmed
 */
export function calmUnrest(state, regionId) {
  if (state.challenge) return null;
  const u = ensureUnrest(state);
  if (u.target !== regionId) return null;
  const { idleSec } = u;
  u.target = null;
  u.idleSec = 0;
  return idleSec;
}

/** That attack was called off before anybody marched (app/battles.js callOff): the region goes on as it was, unless another has fallen into Unrest since. */
export function stirAgain(state, regionId, idleSec) {
  const u = ensureUnrest(state);
  if (u.target != null) return;
  u.target = regionId;
  u.idleSec = Math.max(u.idleSec, idleSec);
}

/**
 * What the card and the map show: `{ pct, thinning, text }` for a region in Unrest (pct: whole percent its garrisons are down; thinning:
 * true while it is the active target, also when it has thinned as far as it goes; false while it recovers), or null.
 */
export function unrestInfo(state, regionId) {
  const thin = unrestThin(state, regionId);
  if (thin < UNREST.showMin) return null;
  const pct = Math.max(1, Math.round(thin * 100));
  const thinning = !!state.unrest && state.unrest.target === regionId;
  const copy = !thinning ? UNREST.copy.recovering : thin < UNREST.max && thins(state) ? UNREST.copy.thinning : UNREST.copy.thinned;
  return { pct, thinning, text: copy.replace('{pct}', String(pct)) };
}
