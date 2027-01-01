// The last region of a continent falls (PLAN-PHASE24 24G): when it is told, and what is said. Played in a browser by tools/wholeChecks.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWholeWatch, endedByBattle, wholeLines } from '../app/continent.js';
import { createDynasty } from '../app/dynasty.js';
import { createGame, PLAYER_FACTION } from '../meta/state.js';
import { generateWorld } from '../world/generate.js';
import { TUTORIAL_STEPS } from '../scenes/timing.js';

test('the fall of the last region is told once, and only on a calm map', () => {
  const w = createWholeWatch();
  const ask = (whole, calm, more = {}) => w.ask({ epoch: 1, whole, calm, ...more });
  assert.equal(ask(false, true), false);
  assert.equal(ask(true, false), false, 'a dialog, or the land still changing its colours: later');
  assert.equal(ask(true, false), false);
  assert.equal(ask(true, true), true);
  assert.equal(ask(true, true), false, 'once');
  assert.equal(ask(false, true), false, 'a region is lost again ...');
  assert.equal(ask(true, true), true, '... and won back: whole once more');
  ask(false, true);
  ask(true, false);
  assert.equal(ask(false, true), false, 'lost again before it was told: nothing to tell');
  assert.equal(ask(false, true), false);
});

test('a realm that is whole when it is opened is no news; one that comes straight from its last battle is', () => {
  const opened = createWholeWatch();
  for (let i = 0; i < 3; i++) assert.equal(opened.ask({ epoch: 4, whole: true, calm: true }), false);
  const fought = createWholeWatch(); // (a battle resumed at once after the start: the map has not been seen before)
  assert.equal(fought.ask({ epoch: 4, whole: true, calm: false, fromBattle: true }), false);
  assert.equal(fought.ask({ epoch: 4, whole: true, calm: true, fromBattle: true }), true);
  assert.equal(fought.ask({ epoch: 4, whole: true, calm: true, fromBattle: true }), false);
  // another realm (a founding, an import) begins afresh
  assert.equal(fought.ask({ epoch: 5, whole: true, calm: true }), false);
  const waiting = createWholeWatch();
  waiting.ask({ epoch: 1, whole: false, calm: true });
  waiting.ask({ epoch: 1, whole: true, calm: false });
  assert.equal(waiting.ask({ epoch: 2, whole: false, calm: true }), false, 'what the old realm had to tell goes with it');
  assert.equal(waiting.ask({ epoch: 2, whole: true, calm: true }), true);
});

test('a realm finished by the dev hook is not celebrated', () => {
  const w = createWholeWatch();
  w.ask({ epoch: 1, whole: false, calm: true });
  w.hush();
  assert.equal(w.ask({ epoch: 1, whole: true, calm: true }), false);
});

test('its words: whose it is, the Dragon while it still stands, and what a founding brings', () => {
  const facts = { house: 'Fenwall', lairs: [], stars: 4, legacy: 5 };
  const [won, next] = wholeLines(facts);
  assert.equal(won, 'Every banner from sea to sea is the House of Fenwall’s.');
  assert.match(next, /^Found a dynasty and begin again .* 4 more stars and 5 Legacy points to spend\.$/);
  assert.match(wholeLines({ ...facts, lairs: ['Dunspire'] })[0], / Only the Dragon of Dunspire is left, and you may leave it its peak\.$/);
  assert.match(wholeLines({ ...facts, lairs: ['Dunspire', 'Ashtor'] })[0], / Only the Dragons of Dunspire and Ashtor are left, and you may leave them their peaks\.$/);
  assert.match(wholeLines({ ...facts, stars: 1, legacy: 1 })[1], /1 more star and 1 Legacy point to spend/);
});

test('every Dragon that still stands is named: an Age of Dragons has two lairs', () => {
  const world = generateWorld(1, { edict: 'ageOfDragons' });
  const state = createGame(1, world, 0);
  const lairs = world.regions.filter((r) => r.type === 'dragon');
  assert.equal(lairs.length, 2);
  for (const r of world.regions) if (r.type !== 'dragon') state.owner[r.id] = PLAYER_FACTION;
  const { wholeFacts } = createDynasty({ getState: () => state, getWorld: () => world, ui: {}, services: {} });
  assert.deepEqual(wholeFacts().lairs, lairs.map((r) => r.name));
  state.owner[lairs[0].id] = PLAYER_FACTION;
  assert.deepEqual(wholeFacts().lairs, [lairs[1].name]);
  state.owner[lairs[1].id] = PLAYER_FACTION;
  assert.deepEqual(wholeFacts().lairs, []);
});

test('the battle that made the continent whole is news, one for the Dragon after it is not', () => {
  const world = { regions: [{ type: null }, { type: 'dragon' }, {}] };
  assert.equal(endedByBattle(world, { regionId: 0 }), true);
  assert.equal(endedByBattle(world, { regionId: 2 }), true);
  assert.equal(endedByBattle(world, { regionId: 1 }), false, 'it was whole without the Lair');
  for (const none of [null, undefined]) assert.equal(endedByBattle(world, none), false, 'nothing was won (a defeat, a retreat, a look at the map)');
});

test('the hint that speaks of Found a Dynasty waits for an event of its own', () => {
  assert.deepEqual(TUTORIAL_STEPS.find((s) => s.id === 'M4').seenOn, ['dynastyShown']);
});
