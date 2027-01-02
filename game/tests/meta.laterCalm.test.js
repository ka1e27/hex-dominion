// PLAN-PHASE25 25D: from the second dynasty on raids and events begin sooner: a dynasty takes 45 to 50 minutes, and 20 to 25 of them were without either.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../world/generate.js';
import { createGame, resetRegions, PLAYER_FACTION } from '../meta/state.js';
import { foundDynasty } from '../meta/progression.js';
import { tickFrontier, ensureFrontier, firstRaidPlannedAt, raidGraceSec } from '../meta/frontier.js';
import { tickEvents, declineEvent, ensureWorldEvents } from '../meta/events.js';
import { createEventsLoop } from '../app/eventsLoop.js';
import { FRONTIER } from '../config/frontier.js';
import { EVENTS } from '../config/events.js';

const MIN = 60;
const world = generateWorld(5);
const grow = (state) => { for (const r of world.regions) if (r.tier <= 2) { state.owner[r.id] = PLAYER_FACTION; state.conqueredAt[r.id] = 0; } state.battles = []; ensureFrontier(state); ensureWorldEvents(state); return state; };
/** A realm in dynasty `level` that holds its first two rings from the start. */
function realm(level, ascension = 0) {
  const state = createGame(5, world, 0);
  state.dynasty.level = level;
  if (ascension) state.ascension = ascension;
  return grow(resetRegions(state, world, 0) || state);
}
/** When the first raid sets out, the first event comes (active seconds), looking for an hour. */
function firsts(state) {
  const planned = firstRaidPlannedAt(state);
  let raid = null, event = null;
  for (let i = 0; i < 3600 && (raid == null || event == null); i++) {
    if (raid == null && tickFrontier(state, world, 0, 1).announced.length) raid = state.frontier.activeSec;
    if (event == null && tickEvents(state, world, 0, 1).offered) { event = state.worldEvents.activeSec; declineEvent(state); }
  }
  return { planned, raid, event };
}

test('the first raid and the first event of a later dynasty come in its first third; a first realm keeps its long calm', () => {
  const [lo, hi] = FRONTIER.firstRaidAfterGraceSec;
  const first = firsts(realm(1)), later = firsts(realm(2)), fifth = firsts(realm(5));
  assert.ok(first.raid >= 20 * MIN + lo && first.raid <= 20 * MIN + hi + 2 * FRONTIER.checkSec, `dynasty 1: the first raid after ${first.raid} s`);
  assert.ok(first.event >= 25 * MIN && first.event <= 25 * MIN + 2, `dynasty 1: the first event after ${first.event} s`);
  for (const [name, got] of [['dynasty 2', later], ['dynasty 5', fifth]]) {
    assert.ok(got.raid >= 10 * MIN + lo && got.raid <= 10 * MIN + hi + 2 * FRONTIER.checkSec, `${name}: the first raid after ${got.raid} s`);
    assert.ok(got.event >= 12 * MIN && got.event <= 12 * MIN + 2, `${name}: the first event after ${got.event} s`);
  }
  // (what the pacer keeps a slot for is when it does set out)
  for (const got of [first, later, fifth]) assert.ok(Math.abs(got.raid - got.planned) <= 2 * FRONTIER.checkSec, `planned ${got.planned}, set out ${got.raid}`);
  assert.ok(first.planned - later.planned > 5 * MIN);
});

test('Restless Borders halves it, and the plan knows', () => {
  const state = realm(3, 2);
  assert.equal(raidGraceSec(state), FRONTIER.graceSecLater / 2);
  const got = firsts(state);
  assert.ok(got.raid < 10 * MIN, `the first raid after ${got.raid} s`);
  assert.ok(Math.abs(got.raid - got.planned) <= 2 * FRONTIER.checkSec, `planned ${got.planned}, set out ${got.raid}`);
});

test('a dynasty founded by the game has the shorter calm', () => {
  const state = createGame(5, world, 0);
  for (const r of world.regions) state.owner[r.id] = PLAYER_FACTION;
  const next = foundDynasty(state, 9);
  assert.equal(next.dynasty.level, 2);
  assert.equal(next.worldEvents.nextAt, EVENTS.graceSecLater);
  const land = generateWorld(9, { dynasty: 2 });
  assert.equal(resetRegions(next, land, 0).worldEvents.nextAt, EVENTS.graceSecLater, 'and on its continent');
});

test('a player who has met no event yet: the first one waits its turn in a later dynasty too', () => {
  const state = realm(2);
  const pacer = { ready: () => false, known: () => false, introduce() {} };
  const up = new Set();
  const ui = { toasts: { update: (t) => up.add(t.id), dismissId: (id) => up.delete(id), has: (id) => up.has(id) } };
  const loop = createEventsLoop({ getState: () => state, getWorld: () => world, manager: { list: () => [], busy: () => ({ regions: new Set(), sites: new Set() }) }, ui, services: { pacer }, isActive: () => true, inBattle: () => false });
  for (let i = 0; i < 20 * MIN; i++) loop.tick(1);
  assert.equal(state.worldEvents.pending, null);
  assert.ok(state.worldEvents.activeSec <= EVENTS.graceSecLater, `its clock holds at ${state.worldEvents.activeSec} s`);
});
