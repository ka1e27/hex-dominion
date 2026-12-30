// A device's clock put back (game/meta/clockGuard.js, PLAN-PHASE22 22G): what was written while it ran ahead counts from now, and a clock that only runs forward changes nothing.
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
import { PROSPERITY } from '../config/prosperity.js';
import { EVENTS } from '../config/events.js';

const HOUR = 3600e3;
const REAL = 1e12;

/** A realm that lost an attack, was raided and paid for a Festival while the clock stood at `now`. */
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

test('a clock a day ahead, put right: wounds, militia, tenure and a Festival count from now, not from tomorrow', () => {
  for (const mended of [false, true]) {
    const { world, state, id, marshal } = realmAt(REAL + 24 * HOUR);
    if (mended) mendClock(state, REAL);
    const later = REAL + 0.25 * HOUR; // a quarter of an hour later
    assert.equal(isWounded(marshal, later), !mended, 'the General is up again after ten minutes');
    assert.equal(militiaFill(state, id, later) === 1, mended, 'the militia is back after eight');
    assert.equal(harvestActive(state, REAL + 1000), mended, 'the Festival that was paid for runs');
    assert.equal(harvestActive(state, REAL + EVENTS.harvest.durationSec * 1000 + 1000), false, 'and ends in its time');
    const day = REAL + PROSPERITY.thresholdsMs[0] + 1000;
    if (mended) mendClock(state, day); // (it is called every few seconds)
    updateProsperity(state, world, day);
    assert.equal(state.prosperity[id] >= 1, mended, 'the region prospers');
  }
});

test('with a clock that only runs forward nothing changes, whenever it is called', () => {
  const { state } = realmAt(REAL);
  const before = JSON.stringify(state);
  for (const at of [REAL, REAL + 1, REAL + 5 * 60e3, REAL + 30 * HOUR, 0, NaN, undefined]) mendClock(state, at);
  assert.equal(JSON.stringify(state), before);
  mendClock({}, REAL); // a realm from before all of this
});
