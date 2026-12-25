// What the drag says about a send (scenes/battleForecast.js, PLAN-PHASE17 17N): the forecast in words, what the night keeps to itself, and how
// often it is asked. The forecast itself: battle.forecast.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createForecast, forecastText, shownOutcome } from '../scenes/battleForecast.js';
import { createBattle } from '../battle/sim.js';
import { FORECAST } from '../config/battle.js';

const said = (p) => ({ sending: 30, arriveSec: 5, outcome: 'fail', remaining: 12.4, short: null, warded: false, routable: true, unroutable: [], ...p });

test('the forecast in words: what marches, how it ends, and how many more it takes', () => {
  assert.equal(forecastText(said({ outcome: 'capture' })), 'Send 30 → capture, 12 left');
  assert.equal(forecastText(said({ short: 8 })), 'Send 30 … not enough, 8 short', 'the troops it takes, not the defenders left');
  assert.equal(forecastText(said({ warded: true })), 'Warded until he has borrowed every weapon');
  assert.equal(forecastText(said({ outcome: 'reinforce' })), 'Reinforce +30');
  assert.equal(forecastText(said({ sending: 0 })), 'Nothing to send');
  assert.equal(forecastText(said({ outcome: 'capture', unroutable: [4, 7] })), 'Send 30 → capture, 12 left (2 cannot reach)');
  assert.match(forecastText(said({ outcome: 'noRoute', sending: 0, unroutable: [4] })), /^No route/);
});

test('by night a hidden garrison stays hidden: neither the words nor the colour of the arrow give its size away', () => {
  const texts = new Set([said({ outcome: 'capture' }), said({ short: 8 }), said({ warded: true })].map((p) => forecastText(p, true)));
  assert.deepEqual([...texts], ['Send 30 … garrison unknown']);
  assert.deepEqual([shownOutcome(said({ outcome: 'capture' }), true), shownOutcome(said({}), true)], ['unknown', 'unknown']);
  for (const outcome of ['noRoute', 'reinforce']) assert.equal(shownOutcome(said({ outcome }), true), outcome);
  for (const outcome of ['capture', 'fail', 'noRoute', 'reinforce']) assert.equal(shownOutcome(said({ outcome }), false), outcome);
});

test('a resting pointer asks a few times a second, a new question at once', () => {
  const tiles = Array.from({ length: 6 }, (_, q) => ({ i: q, q, r: 0, x: q * Math.sqrt(3), y: 0, cost: 1, terrain: 'grass', region: 0 }));
  const stats = { atk: 1, def: 1, growth: 0, speed: 1, powers: {} };
  const battle = () => createBattle({ enemyFaction: 2, tiles, focus: { minX: 0, maxX: 9, minY: 0, maxY: 0 },
    sites: [[0, 'camp', 0, 40], [3, 'village', 2, 30], [5, 'keep', 2, 60]].map(([tile, type, owner, troops], id) => ({ id, settlement: id, tile, type, owner, troops })) }, stats, { ...stats, factionId: 2 });
  let ms = 1000;
  const ask = createForecast(() => ms);
  const b = battle();
  const first = ask(b, [0], 1, 0.5);
  assert.equal(first.outcome, 'fail');
  b.sites[1].troops = 5;
  ms += FORECAST.refreshMs - 1;
  assert.equal(ask(b, [0], 1, 0.5), first, 'the same question, a moment later');
  ms += 1;
  assert.equal(ask(b, [0], 1, 0.5).outcome, 'capture', 'the battle has moved on');
  const now = (...q) => { const last = ask(b, [0], 1, 0.5); const p = ask(...q); assert.notEqual(p, last); return p; };
  assert.equal(now(b, [0], 2, 0.5).outcome, 'fail', 'another settlement');
  assert.equal(now(b, [0], 1, 1).sending, 40, 'another size');
  assert.equal(now(battle(), [0], 1, 0.5).outcome, 'fail', 'another battle');
  now(b, [0], 1, 0.5, { auto: true });
});
