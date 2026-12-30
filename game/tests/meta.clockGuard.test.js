// A device's clock put back (game/meta/clockGuard.js, PLAN-PHASE22 22G): a wound or a raid written down while it ran ahead counts from now; a clock
// that only runs forward changes nothing, and one that is behind for a moment gives and takes nothing that lasts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../world/generate.js';
import { createGame } from '../meta/state.js';
import { conquer, attackableFrontier } from '../meta/progression.js';
import { settleCommander, isWounded } from '../meta/generals.js';
import { drainMilitia, militiaFill } from '../meta/militia.js';
import { updateProsperity } from '../meta/prosperity.js';
import { harvestActive } from '../meta/events.js';
import { ensureWorldEvents } from '../meta/eventsState.js';
import { mendClock } from '../meta/clockGuard.js';
import { EVENTS } from '../config/events.js';

const HOUR = 3600e3;
const REAL = 1e12;

/** A realm that lost an attack, was raided and holds a Festival, all at `now`. */
function realmAt(now) {
  const world = generateWorld(3);
  const state = createGame(3, world, REAL);
  const id = attackableFrontier(state, world)[0];
  conquer(state, world, id, now);
  settleCommander(state, { kind: 'attack', regionId: id, commander: 'marshal' }, 'lose', now);
  drainMilitia(state, id, 1, now);
  ensureWorldEvents(state).harvests.push({ from: now, until: now + EVENTS.harvest.durationSec * 1000, mult: 2 });
  return { world, state, id, marshal: state.generals.roster[0] };
}

test('a clock a day ahead, put right: a wound and a militia count from now, not from tomorrow', () => {
  for (const mended of [false, true]) {
    const { state, id, marshal } = realmAt(REAL + 24 * HOUR);
    if (mended) mendClock(state, REAL);
    const later = REAL + 0.25 * HOUR; // a quarter of an hour later
    assert.equal(isWounded(marshal, later), !mended, 'the General is up again after ten minutes');
    assert.equal(militiaFill(state, id, later) === 1, mended, 'the militia is back after eight');
  }
});

test('a clock ten hours behind for a moment gives no region the prosperity of years, and takes no Festival away', () => {
  const { world, state, id } = realmAt(REAL);
  mendClock(state, REAL - 10 * HOUR);
  updateProsperity(state, world, REAL - 10 * HOUR);
  mendClock(state, REAL + 1000);
  updateProsperity(state, world, REAL + 1000);
  assert.equal(state.prosperity[id], 0, 'conquered a second ago');
  assert.equal(harvestActive(state, REAL + 1000), true);
});

test('with a clock that only runs forward nothing changes, whenever it is called', () => {
  const { state } = realmAt(REAL);
  const before = JSON.stringify(state);
  for (const at of [REAL, REAL + 1, REAL + 5 * 60e3, REAL + 30 * HOUR, 0, NaN, undefined]) mendClock(state, at);
  assert.equal(JSON.stringify(state), before);
  mendClock({}, REAL); // a realm from before all of this
});
