// "Watch your conquest" (DESIGN §5.9, PLAN-PHASE20 20A): the record of who held which region when, and the story told from it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateWorld } from '../world/generate.js';
import { createGame } from '../meta/state.js';
import { conquer, frontier, foundDynasty } from '../meta/progression.js';
import { occupy } from '../meta/frontierState.js';
import { serialize, deserialize } from '../meta/save.js';
import { worldOptsFor } from '../meta/edicts.js';
import { createRng } from '../core/rng.js';
import { timelineOf, timelineOwners, sanitizeTimeline } from '../meta/timelineState.js';
import { canReplay, replayScript } from '../meta/timeline.js';
import { CHRONICLE } from '../config/chronicle.js';

const T0 = 1.79e12;
const DAY = CHRONICLE.dayMs;
const MAX = CHRONICLE.replay.maxChanges;

/** A realm played at random: conquests, regions lost, regions won back; `[owners, ...]` after every change. */
function play(seed, moves, { lossShare = 0.3, stepMs = 40 * 60e3 } = {}) {
  const world = generateWorld(seed);
  const state = createGame(seed, world, T0);
  const rng = createRng(seed * 7 + 1);
  const seen = [state.owner.slice()];
  let now = T0;
  for (let i = 0; i < moves; i++) {
    now += stepMs * (0.5 + rng.next());
    const mine = world.regions.filter((r) => state.owner[r.id] === 0).map((r) => r.id);
    const next = frontier(state, world);
    if (mine.length > 1 && (rng.next() < lossShare || !next.length)) occupy(state, world, mine[Math.floor(rng.next() * mine.length)], 2 + Math.floor(rng.next() * 3), now);
    else if (next.length) conquer(state, world, next[Math.floor(rng.next() * next.length)], now);
    seen.push(state.owner.slice());
  }
  return { world, state, seen, now };
}

test('every change of hands is remembered, in its order and at its time', () => {
  for (const seed of [3, 7, 21]) {
    const { world, state, seen, now } = play(seed, 60);
    const t = state.timeline;
    assert.equal(t.at, T0, 'the clock begins with the dynasty');
    assert.equal(t.ev.length, 60);
    seen.forEach((owners, i) => assert.deepEqual(timelineOwners(world, t.ev, i), owners, `seed ${seed}: the map after ${i} changes`));
    assert.ok(t.ev.every((e, i) => i === 0 || e[0] >= t.ev[i - 1][0]), 'in the order of time');
    assert.equal(t.ev[59][0], Math.round((now - T0) / 1000));
  }
});

test('nothing is kept before a region changes hands, and a new continent starts empty', () => {
  const world = generateWorld(7);
  const state = createGame(7, world, T0);
  assert.equal(state.timeline, null);
  assert.equal(canReplay(state, world, T0), false);
  state.owner = state.owner.map(() => 0);
  state.conqueredAt = state.owner.map(() => T0);
  conquerAllOf(state);
  const next = foundDynasty(state, 8, generateWorld(8), world);
  assert.ok(next, 'founded');
  assert.equal(next.timeline, null);
  assert.equal(foundDynasty(state, 8, null, world).timeline, null, 'also before its world is made');
  function conquerAllOf(s) { s.timeline = { v: 1, at: T0, ev: [[5, 1, 0]] }; }
});

test('the record survives a save, and a broken one is put together again', () => {
  const { world, state, now } = play(7, 40);
  const back = deserialize(serialize(state));
  assert.deepEqual(back.timeline, state.timeline);
  const n = world.regions.length;
  const good = state.timeline;
  for (const [why, bad] of Object.entries({
    'no object': 'x', 'another version': { ...good, v: 2 }, 'no start': { ...good, at: null }, 'no list': { ...good, ev: {} },
    'a region that is not there': { ...good, ev: [[1, n, 0]] }, 'half a region': { ...good, ev: [[1, 1.5, 0]] }, 'no such faction': { ...good, ev: [[1, 1, 16]] },
    'a change before its time': { ...good, ev: [[9, 1, 0], [8, 2, 0]] }, 'no change': { ...good, ev: [null] }, 'too many': { ...good, ev: Array.from({ length: MAX + 1 }, () => [1, 1, 0]) },
  })) assert.equal(sanitizeTimeline(bad, n), null, why);
  assert.deepEqual(sanitizeTimeline(good, n), good);
  // it does not end with today's map (the save went through an older version, which knows no record): put together again, from what every save knows
  state.timeline = { v: 1, at: T0, ev: good.ev.slice(0, 10) };
  const again = timelineOf(state, world, now);
  assert.notEqual(again, state.timeline);
  assert.deepEqual(timelineOwners(world, again.ev), state.owner);
});

test('a save from before: the regions in the order they were won, each beside the realm, what raids took at the end', () => {
  for (const seed of [3, 7, 12, 21, 40]) {
    const { world, state, now } = play(seed, 70, { lossShare: 0.12 });
    const real = state.timeline;
    delete state.timeline;
    const before = JSON.stringify(state);
    const t = timelineOf(state, world, now);
    assert.equal(JSON.stringify(state), before, 'asking changes nothing');
    assert.deepEqual(timelineOwners(world, t.ev), state.owner, `seed ${seed}: it ends with the realm of today`);
    const owners = timelineOwners(world, t.ev, 0);
    let last = 0;
    for (const [sec, id, owner] of t.ev) {
      assert.ok(sec >= last, 'in the order of time');
      last = sec;
      if (owner === 0) assert.ok(world.regions[id].neighbors.some((n) => owners[n] === 0), `seed ${seed}: region ${id} is won from beside`);
      else assert.equal(owners[id], 0, 'only the realm loses');
      owners[id] = owner;
    }
    // what was never lost keeps its true order and time
    const lostOnce = new Set(real.ev.filter((e) => e[2] !== 0).map((e) => e[1]));
    const kept = (ev) => ev.filter((e) => e[2] === 0 && !lostOnce.has(e[1])).map((e) => e[1]);
    if (!lostOnce.size) assert.deepEqual(kept(t.ev), kept(real.ev));
  }
  // no losses: exactly as it was
  const { world, state, now } = play(7, 20, { lossShare: 0 });
  const real = state.timeline;
  delete state.timeline;
  assert.deepEqual(timelineOf(state, world, now), real);
});

test('Prosperity’s helpers move a region’s date back: it is still won from beside the realm, and no earlier than its neighbour', () => {
  const { world, state, now } = play(7, 12, { lossShare: 0 });
  const order = state.timeline.ev.map((e) => e[1]);
  const late = order[order.length - 1];
  state.conqueredAt[late] = T0 - 5 * 3600e3; // a Festival and three crowns
  delete state.timeline;
  const t = timelineOf(state, world, now);
  assert.equal(t.at, T0);
  assert.deepEqual(timelineOwners(world, t.ev), state.owner);
  const owners = timelineOwners(world, t.ev, 0);
  for (const [sec, id] of t.ev) {
    assert.ok(sec >= 1, 'a region taken is never there from the start');
    assert.ok(world.regions[id].neighbors.some((n) => owners[n] === 0));
    owners[id] = 0;
  }
});

test('a dynasty full of raids stays small, and what is dropped was lost and won back', () => {
  const { world, state } = play(7, 900, { lossShare: 0.5 });
  const { ev } = state.timeline;
  assert.ok(ev.length <= MAX && ev.length > MAX - 4, `${ev.length} changes kept`);
  assert.deepEqual(timelineOwners(world, ev), state.owner);
  const owners = timelineOwners(world, ev, 0);
  for (const [, id, owner] of ev) { assert.notEqual(owners[id], owner, 'every change is one'); owners[id] = owner; }
  assert.ok(JSON.stringify(state.timeline).length < 5000, 'a few kilobytes');
  const firsts = (list) => new Map(list.filter((e) => e[2] === 0).reverse().map((e) => [e[1], e[0]]));
  const begun = firsts(play(7, 100, { lossShare: 0.5 }).state.timeline.ev);
  const kept = firsts(ev);
  assert.ok(begun.size > 5);
  for (const [id, sec] of begun) if (id !== world.startRegion) assert.equal(kept.get(id), sec, `region ${id} was won for the first time then`);
});

test('a clock set back does not break the order', () => {
  const { world, state, now } = play(7, 5, { lossShare: 0 });
  conquer(state, world, frontier(state, world)[0], now - 9e8);
  conquer(state, world, frontier(state, world)[0], undefined);
  const { ev } = state.timeline;
  assert.ok(ev.every((e, i) => Number.isInteger(e[0]) && (i === 0 || e[0] >= ev[i - 1][0])));
  assert.ok(sanitizeTimeline(state.timeline, world.regions.length));
});

test('the story: the home region first, a line for every change, and today at the end', () => {
  const { world, state, now } = play(7, 60);
  const script = replayScript(state, world, now);
  const home = world.regions[world.startRegion].name;
  assert.equal(script.steps.length, 61);
  assert.equal(script.title, `The conquest of ${home}`);
  assert.equal(script.steps[0].text, `It began at ${home}`);
  assert.equal(script.steps[0].year, 'Year 1');
  assert.equal(script.steps[0].count, `1 of ${world.regions.length} regions`);
  assert.deepEqual(script.steps[60].owners, state.owner);
  assert.equal(script.steps[60].year, `Year ${Math.floor((now - T0) / DAY) + 1}`);
  const had = new Set([world.startRegion]);
  script.steps.slice(1).forEach((s, i) => {
    const before = script.steps[i].owners;
    const r = world.regions[s.region];
    assert.equal(s.from, before[r.id]);
    assert.doesNotMatch(s.text, /[{}]|undefined|the The|the $/, s.text);
    assert.ok(s.text.includes(r.name));
    const want = s.owners[r.id] !== 0 ? 'lost' : had.has(r.id) ? 'back' : r.isCapital ? 'capital' : 'won';
    assert.equal(s.kind, want);
    if (want === 'lost') assert.ok(s.text.endsWith(`lost to the ${world.factions[s.owners[r.id]].name}`), s.text);
    if (want === 'won') assert.ok(s.text.endsWith(`taken from the ${world.factions[s.from].name}`), s.text);
    had.add(r.id);
  });
  assert.equal(script.whole, false);
  assert.equal(script.end, CHRONICLE.replay.text.now);
});

test('the whole continent is a story too, and the Usurper keeps his article once', () => {
  const world = generateWorld(7, { crownOfAges: true });
  const state = createGame(7, world, T0);
  let now = T0;
  for (let next = frontier(state, world); next.length; next = frontier(state, world)) conquer(state, world, next[0], (now += 3600e3));
  const script = replayScript(state, world, now);
  assert.equal(script.whole, state.owner.every((o) => o === 0));
  assert.equal(script.whole, true);
  assert.equal(script.end, CHRONICLE.replay.text.whole);
  for (const s of script.steps) assert.doesNotMatch(s.text, /the The|undefined/);
});

test('the button waits for something to watch; a challenge’s own lands are the opening picture', () => {
  const world = generateWorld(7);
  const state = createGame(7, world, T0);
  const ids = [];
  for (let i = 0; i < CHRONICLE.replay.minConquests; i++) {
    assert.equal(canReplay(state, world, T0), false, `${i} conquests`);
    ids.push(frontier(state, world)[0]);
    conquer(state, world, ids[i], T0 + (i + 1) * 60e3);
  }
  assert.equal(canReplay(state, world, T0), true);
  const given = createGame(7, world, T0);
  for (const id of ids) { given.owner[id] = 0; given.conqueredAt[id] = T0; } // meta/challenges.js: owned from its first second
  assert.equal(canReplay(given, world, T0), false);
  const script = replayScript(given, world, T0);
  assert.equal(script.steps.length, 1);
  assert.equal(script.steps[0].count, `4 of ${world.regions.length} regions`);
  conquer(given, world, frontier(given, world)[0], T0 + 90e3);
  assert.equal(replayScript(given, world, T0).steps.length, 2);
  assert.equal(replayScript(given, world, T0).steps[0].count, `4 of ${world.regions.length} regions`);
});

test('a realm saved by the live version of December 2026, which kept no record, has its story too', () => {
  const realms = JSON.parse(readFileSync(new URL('./fixtures/realms-2026-12.json', import.meta.url), 'utf8'));
  for (const { realm, save } of realms) {
    const state = deserialize(JSON.stringify(save));
    const world = generateWorld(state.seed, worldOptsFor(state));
    assert.equal(state.timeline, null, realm);
    const script = replayScript(state, world, state.lastSeen);
    assert.deepEqual(script.steps[script.steps.length - 1].owners, state.owner, realm);
    assert.ok(script.steps.length > 1, realm);
    // the next conquest writes down what came before it as well
    const [{ regionId }] = state.battles;
    conquer(state, world, regionId, state.lastSeen + 60e3);
    assert.equal(state.timeline.ev.length, script.steps.length, realm);
    assert.deepEqual(replayScript(state, world, state.lastSeen).steps.slice(0, script.steps.length), script.steps, realm);
  }
});
