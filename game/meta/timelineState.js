// Who held which region when (DESIGN §5.9): the small record behind "Watch your conquest". PURE: no DOM, no clock, no randomness, no storage.
//
//   rememberOwner(state, world, regionId, owner, nowMs)   progression.js conquer() and frontierState.js occupy(), BEFORE the region changes hands
//   timelineOf(state, world, nowMs)                       the record, or one put together from what an older save knows; changes nothing
//   timelineOwners(world, ev, upTo)                       region id -> faction after the first `upTo` changes
//   sanitizeTimeline(raw, regionCount)                    meta/save.js
//
// `state.timeline` is null until the first region changes hands: `{ v: 1, at: <ms: the dynasty began>, ev: [[sec, regionId, faction], ...] }`, oldest
// first, seconds since `at`. Changes at second 0 were there from the start (a challenge's lands). A record whose last picture is not the realm as it is
// (a save that went through an older version of the game, a developers' hook) is put together again: the replay must end where the player stands.
import { CHRONICLE } from '../config/chronicle.js';
import { PLAYER_FACTION } from './state.js';

const finite = (v) => typeof v === 'number' && Number.isFinite(v);

/** @returns {number[]} region id -> faction after the first `upTo` changes of `ev` */
export function timelineOwners(world, ev, upTo = ev.length) {
  const owners = world.regions.map((r) => r.faction);
  for (let i = 0; i < upTo; i++) owners[ev[i][1]] = ev[i][2];
  return owners;
}

/** Ends as the realm stands now. */
function agrees(state, world, ev) {
  const n = world.regions.length;
  if (!ev.every((e) => e[1] < n)) return false;
  const owners = timelineOwners(world, ev);
  return owners.every((o, id) => o === state.owner[id]);
}

/**
 * From what every save knows: when each region of today was won (`conqueredAt`), and what raids took. Prosperity's helpers move `conqueredAt` back, so the
 * order comes from the map as well: of the regions beside the realm, the one won first is next.
 */
function rebuild(state, world, nowMs) {
  const occupation = state.occupation || {};
  /** When it was won: of a region that raiders hold, what its Prosperity remembers. */
  const wonAt = (id) => (occupation[id] ? occupation[id].at - (finite(occupation[id].tenureMs) ? occupation[id].tenureMs : 0) : state.conqueredAt ? state.conqueredAt[id] : null);
  const begun = state.chronicle ? state.chronicle.startedAt : null;
  const home = wonAt(world.startRegion);
  const known = world.regions.map((r) => wonAt(r.id)).filter(finite);
  const at = [begun, home, known.length ? Math.min(...known) : null, nowMs].find(finite) ?? 0;
  const secOf = (ms) => (!finite(ms) ? 1 : Math.max(1, Math.round((ms - at) / 1000)));
  const held = new Set();
  const waiting = [];
  const changes = [];
  for (const r of world.regions) {
    const occ = occupation[r.id];
    const mine = state.owner[r.id] === PLAYER_FACTION;
    if (!mine && !occ) continue;
    if (r.faction === PLAYER_FACTION) held.add(r.id);
    else {
      const ms = wonAt(r.id);
      if (finite(ms) && ms === home) { held.add(r.id); changes.push([0, r.id, PLAYER_FACTION]); } // a challenge's lands: from the start, like the home region
      else waiting.push({ id: r.id, sec: secOf(ms) });
    }
    if (!mine) changes.push([secOf(occ.at), r.id, state.owner[r.id]]);
  }
  waiting.sort((a, b) => a.sec - b.sec || a.id - b.id);
  let last = 0;
  while (waiting.length) {
    const beside = waiting.findIndex((w) => world.regions[w.id].neighbors.some((n) => held.has(n)));
    const [next] = waiting.splice(Math.max(0, beside), 1);
    held.add(next.id);
    last = Math.max(last, next.sec);
    changes.push([last, next.id, PLAYER_FACTION]);
  }
  // in the order of time; a region is lost after it was won
  const wonSec = new Map(changes.filter((c) => c[2] === PLAYER_FACTION).map((c) => [c[1], c[0]]));
  const ev = changes
    .map((c) => (c[2] === PLAYER_FACTION ? c : [Math.max(c[0], wonSec.get(c[1]) ?? 0), c[1], c[2]]))
    .map((c, i) => ({ c, i }))
    .sort((a, b) => a.c[0] - b.c[0] || (a.c[2] === PLAYER_FACTION ? 0 : 1) - (b.c[2] === PLAYER_FACTION ? 0 : 1) || a.i - b.i)
    .map(({ c }) => c);
  // whatever that leaves unexplained is so today
  timelineOwners(world, ev).forEach((o, id) => { if (o !== state.owner[id]) ev.push([ev.length ? ev[ev.length - 1][0] : 0, id, state.owner[id]]); });
  return { v: 1, at, ev };
}

/**
 * The realm's record, or one put together for it. Changes nothing.
 * @param {import('./state.js').GameState} state
 * @param {import('../world/generate.js').World} world
 * @param {number} [nowMs]
 * @returns {{ v: 1, at: number, ev: [number, number, number][] }}
 */
export function timelineOf(state, world, nowMs) {
  const t = state.timeline;
  return t && t.v === 1 && Array.isArray(t.ev) && agrees(state, world, t.ev) ? t : rebuild(state, world, nowMs);
}

/** Over the cap the oldest region that was lost and came back goes, both changes: the picture before and after stays the same. */
function trim(ev) {
  while (ev.length > CHRONICLE.replay.maxChanges) {
    const lost = ev.findIndex((e, i) => e[2] !== PLAYER_FACTION && ev.slice(i + 1).some((x) => x[1] === e[1]));
    if (lost < 0) return;
    const back = ev.findIndex((x, i) => i > lost && x[1] === ev[lost][1]);
    ev.splice(back, 1);
    ev.splice(lost, 1);
  }
}

/** A region is about to change hands. MUTATES `state.timeline`. */
export function rememberOwner(state, world, regionId, owner, nowMs) {
  const t = timelineOf(state, world, nowMs);
  const last = t.ev.length ? t.ev[t.ev.length - 1][0] : 0;
  const sec = finite(nowMs) ? Math.round((nowMs - t.at) / 1000) : last;
  t.ev.push([Math.max(last, sec, 1), regionId, owner]); // a clock set back: right after the change before it
  trim(t.ev);
  state.timeline = t;
}

/** A save's record, or null: then it is put together again when it is wanted. */
export function sanitizeTimeline(raw, regionCount) {
  if (!raw || typeof raw !== 'object' || raw.v !== 1 || !finite(raw.at) || !Array.isArray(raw.ev)) return null;
  const whole = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
  const ok = raw.ev.length <= CHRONICLE.replay.maxChanges
    && raw.ev.every((e, i) => Array.isArray(e) && whole(e[0], 1e10) && whole(e[1], regionCount - 1) && whole(e[2], 15) && (i === 0 || e[0] >= raw.ev[i - 1][0]));
  return ok ? { v: 1, at: raw.at, ev: raw.ev.map((e) => [e[0], e[1], e[2]]) } : null;
}
