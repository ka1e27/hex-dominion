// The Bounty Board as the shell shows it (game/app/goals.js, PLAN-PHASE17 17AF): the dot on the Regions button, the "new" marks of its contracts, and no board in a
// challenge. Plain Node, with the real pacer: the browser checks run with the waiting for a turn switched off, so none of them saw the dot stay dark.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGoals } from '../app/goals.js';
import { createPacer } from '../app/pacer.js';
import { PACING } from '../config/pacing.js';
import { generateWorld } from '../world/generate.js';
import { createGame } from '../meta/state.js';

const world = generateWorld(5);

function setup(t, { state = createGame(5, world, 0), services = {}, gapSec = PACING.introGapSec } = {}) {
  let now = 1000;
  t.mock.method(performance, 'now', () => now);
  const pacer = createPacer({ getState: () => state, gapSec });
  pacer.reset();
  const ui = { toasts: { update() {} }, regions: { setBoardStatus() {} } };
  const goals = createGoals({ getState: () => state, getWorld: () => world, ui, services: { pacer, ...services } });
  return {
    state, pacer, goals,
    play(sec) { for (let i = 0; i < sec * 2; i++) { now += 500; state.stats.playSec += 0.5; goals.tick(0.5); } },
    /** The first conquest beyond home, and the laurel its crowns bring: the first system a new player meets. */
    conquer() {
      const r = world.regions.find((x) => state.owner[x.id] !== 0 && x.neighbors.some((n) => state.owner[n] === 0));
      state.owner[r.id] = 0;
      state.stats.battlesWon += 1;
      pacer.introduce('renown');
    },
    open: () => !!state.bounties.unlocked,
    dot: () => goals.hudData().boardNews,
    contracts: () => { const b = goals.regionsData().board; return b && b.contracts; },
    news() { return (this.contracts() || []).filter((c) => c.isNew).length; },
  };
}

test('the board opens in its turn, minutes after the first conquest: the dot on Regions lights, and its three contracts are new', (t) => {
  const g = setup(t);
  g.play(20);
  assert.deepEqual([g.open(), g.dot()], [false, false], 'a new realm: no board');
  g.conquer();
  g.play(30);
  assert.deepEqual([g.open(), g.dot()], [false, false], 'the laurel had its turn just now: the board waits');
  g.play(PACING.introGapSec);
  assert.equal(g.open(), true, 'its turn');
  assert.equal(g.dot(), true, 'and the button says that there is something new (it stayed dark: the opening counted as seen)');
  assert.deepEqual([g.contracts().length, g.news()], [3, 3], 'each of them marked as new');
  g.goals.markBoardSeen(); // the Regions panel was opened
  g.play(5);
  assert.deepEqual([g.dot(), g.news()], [false, 0], 'seen once, new no more');
});

test('the dot lights as well when the very first look comes after the conquest (a page too busy for one before it)', (t) => {
  const g = setup(t, { gapSec: 0 });
  g.conquer();
  g.play(3);
  assert.deepEqual([g.open(), g.dot(), g.news()], [true, true, 3]);
});

test('after a reload a board that was open counts as seen, the slots it fills then too; a contract drawn later does not', (t) => {
  const first = setup(t);
  first.conquer();
  first.play(PACING.introGapSec + 5);
  assert.equal(first.open(), true);
  first.state.bounties.slots[1] = null; // (fulfilled just before the page went)
  t.mock.restoreAll();
  const g = setup(t, { state: first.state });
  g.play(5);
  assert.deepEqual([g.contracts().length, g.dot(), g.news()], [3, false, 0]);
  g.state.bounties.slots[2] = null;
  g.play(5);
  assert.deepEqual([g.contracts().length, g.dot(), g.news()], [3, true, 1]);
});

test('no Bounty Board in a challenge, however long it runs: none of its battles would count', (t) => {
  const g = setup(t, { services: { inChallenge: () => true } });
  g.conquer();
  g.conquer();
  g.play(PACING.introGapSec * 3);
  assert.equal(g.contracts(), null, 'the Regions panel shows none (it opened one with three contracts that could not be fulfilled)');
  assert.deepEqual([g.open(), g.dot()], [false, false], 'and none waits behind it');
  t.mock.restoreAll();
  const realm = setup(t);
  realm.conquer();
  realm.play(PACING.introGapSec + 5);
  assert.deepEqual([realm.dot(), realm.contracts().length], [true, 3]);
  t.mock.restoreAll();
  const resumed = setup(t, { state: realm.state, services: { inChallenge: () => true } }); // a run whose board the version before had opened
  resumed.play(5);
  assert.deepEqual([resumed.contracts(), resumed.dot()], [null, false], 'one that is open already is not shown either');
});
