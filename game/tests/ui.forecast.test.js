// What the drag says about a send (scenes/battleForecast.js, PLAN-PHASE17 17N): the forecast in words, what the night keeps to itself, how often
// it is asked, and how it and the chips (scenes/battleThreat.js) are played over several frames (17AG). The forecasts themselves: battle.forecast.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createForecast, forecastText, shownOutcome } from '../scenes/battleForecast.js';
import { computeThreats, createThreatWatch } from '../scenes/battleThreat.js';
import { createBattle, issue, previewSend, step } from '../battle/sim.js';
import { FORECAST, TICK_SEC } from '../config/battle.js';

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

test('a send that fails says so before the number of troops it lacks is known', () => {
  assert.equal(forecastText(said({})), 'Send 30 … not enough');
  assert.equal(forecastText(said({ unroutable: [4] })), 'Send 30 … not enough (1 cannot reach)');
});

const FRAME = 1 / 60;
const stats = { atk: 1, def: 1, growth: 0, speed: 1, powers: {} };
/** One road: a camp with 40 troops, a village with 30, a keep with 60. */
const field = () => createBattle({ enemyFaction: 2, tiles: Array.from({ length: 6 }, (_, q) => ({ i: q, q, r: 0, x: q * Math.sqrt(3), y: 0, cost: 1, terrain: 'grass', region: 0 })), focus: { minX: 0, maxX: 9, minY: 0, maxY: 0 },
  sites: [[0, 'camp', 0, 40], [3, 'village', 2, 30], [5, 'keep', 2, 60]].map(([tile, type, owner, troops], id) => ({ id, settlement: id, tile, type, owner, troops })) }, stats, { ...stats, factionId: 2 });
/** A clock that stands still while it is read: every frame's share is one piece, the least there is. `step` makes each reading take that long. */
const clock = () => { const c = { ms: 1000, step: 0, reads: 0 }; c.now = () => { c.reads += 1; c.ms += c.step; return c.ms; }; return c; };
const finish = (forecast, dt = FRAME) => { for (let n = 1; n < 2000; n++) if (forecast.work(dt)) return n; throw new Error('never done'); };

test('a new question is answered at once, only the number of troops a failing send lacks comes some frames later', () => {
  const c = clock();
  c.step = 1; // a piece takes as long as half a frame's share
  const forecast = createForecast(c.now);
  const b = field();
  const now = (...q) => { const last = forecast.ask(b, [0], 1, 0.5); const p = forecast.ask(...q); assert.notEqual(p, last); return p; };
  const first = now(b, [0], 1, 1);
  assert.deepEqual([first.outcome, first.sending, first.short], ['capture', 40, null], 'another size');
  assert.equal(forecast.work(FRAME), false, 'nothing is left to play for a send that takes it');
  assert.equal(now(field(), [0], 1, 0.5).outcome, 'fail', 'another battle');
  now(b, [0], 1, 0.5, { auto: true });
  const keep = now(b, [0], 2, 0.5);
  assert.equal(forecastText(keep), 'Send 20 … not enough', 'another settlement');
  assert.equal(forecast.work(FRAME), false);
  assert.deepEqual([forecast.ask(b, [0], 2, 0.5), keep.short], [keep, null], 'under way, and not a word of it before it is done');
  assert.ok(finish(forecast) > 1, 'it takes more than one frame');
  const whole = previewSend(b, [0], 2, 0.5);
  assert.ok(whole.short > 0);
  assert.deepEqual(forecast.ask(b, [0], 2, 0.5), whole, 'the same as one played in one go');
});

test('a resting pointer asks a few times a second, and the last answer stands until the next is done', () => {
  const c = clock();
  const forecast = createForecast(c.now);
  const b = field();
  const ask = () => forecast.ask(b, [0], 2, 0.5);
  ask();
  finish(forecast);
  const first = ask();
  b.sites[2].troops = 5;
  c.ms += FORECAST.refreshMs - 1;
  assert.equal(ask(), first, 'the same question, a moment later');
  assert.equal(forecast.work(FRAME), false, 'nothing is under way yet');
  c.ms += 1;
  c.step = 1;
  assert.equal(ask(), first);
  assert.equal(forecast.work(FRAME), false);
  for (let n = 0; ask() === first; n++) { // the pointer trembles: it asks every frame, and that does not begin it anew
    assert.ok(n < 200, 'the next one is under way for ever');
    forecast.work(FRAME);
  }
  assert.equal(ask().outcome, 'capture', 'the battle has moved on');
  assert.equal(forecast.work(FRAME), false, 'and it rests again');
});

test('a battle that turns under a resting pointer changes the arrow as soon as that is known, not only once the number of troops is', () => {
  const c = clock();
  c.step = 1;
  const forecast = createForecast(c.now);
  const b = field();
  const ask = () => forecast.ask(b, [0], 2, 0.5);
  /** The next forecast, frame by frame: after how many the answer was another one each time, and what it said then. */
  const next = () => {
    c.ms += FORECAST.refreshMs;
    const told = [];
    for (let n = 1, was = ask(); told.at(-1)?.short == null && n < 200; n++) {
      const fresh = forecast.work(FRAME);
      const is = ask();
      assert.equal(is !== was, fresh, 'the scene draws the arrow anew when there is something new to show');
      if (fresh) told.push({ n, outcome: is.outcome, short: is.short });
      was = is;
    }
    return told;
  };
  b.sites[2].troops = 5;
  assert.equal(ask().outcome, 'capture');
  b.sites[2].troops = 60; // help has come
  const told = next();
  assert.deepEqual(told.map((p) => [p.outcome, p.short > 0]), [['fail', false], ['fail', true]], 'first that, then the number');
  const [turned, whole] = told;
  const another = createForecast(c.now);
  another.ask(b, [0], 2, 0.5);
  const number = finish(another); // the frames it takes from the outcome to the number
  assert.ok(whole.n > turned.n && whole.n - turned.n <= number + 1, `after ${turned.n} frames, the number after ${whole.n}: the same play goes on for it (${number})`);
  b.sites[2].troops = 62;
  const still = next();
  assert.deepEqual([still.length, still[0].short > whole.short], [1, true], 'it still fails: the old number stands until the new one is known');
});

test('another question, or none for a while, ends the one under way', () => {
  const c = clock();
  c.step = 1;
  const forecast = createForecast(c.now);
  const b = field();
  forecast.ask(b, [0], 2, 0.5); // its number is under way
  const other = forecast.ask(b, [0], 1, 1);
  for (let n = 0; n < 50; n++) assert.equal(forecast.work(FRAME), false);
  assert.equal(forecast.ask(b, [0], 1, 1), other);
  forecast.ask(b, [0], 2, 0.5);
  forecast.forget(); // the pointer left the settlement
  for (let n = 0; n < 50; n++) assert.equal(forecast.work(FRAME), false);
  b.sites[2].troops = 5;
  assert.equal(forecast.ask(b, [0], 2, 0.5).outcome, 'capture', 'back on it: how it is now, not how it was');
});

test('a forecast takes its share of a frame and no more, however long it is', () => {
  const c = clock();
  c.step = 0.5; // ms a piece takes
  for (const [dt, pieces] of [[1 / 120, 2], [1 / 60, 4], [1 / 20, 10]]) {
    const forecast = createForecast(c.now);
    const b = field();
    for (const s of b.sites) s.troops *= 10; // a long fight
    forecast.ask(b, [0], 2, 0.5);
    c.reads = 0;
    assert.equal(forecast.work(dt), false);
    assert.equal(c.reads - 1, pieces, `a frame of ${(dt * 1000).toFixed(0)} ms`); // the clock is read before the first piece and after each
  }
});

test('the chips: asked anew every so often, played a share at a time, the last whole answer stands', () => {
  const c = clock();
  const watch = createThreatWatch(c.now, 250);
  const b = field();
  issue(b, { type: 'send', owner: 2, from: 2, to: 0, fraction: 1 });
  step(b, TICK_SEC);
  c.step = 1; // half a frame's share: two pieces to a frame
  const none = watch(b, FRAME);
  assert.equal(none.size, 0, 'under way');
  let frames = 1;
  let chips = none;
  while (chips === none && frames < 500) { chips = watch(b, FRAME); frames += 1; }
  assert.ok(frames > 2, `${frames} frames`);
  assert.equal(chips.get(0).text, computeThreats(b).get(0).text);
  c.step = 0;
  b.squads = [];
  assert.equal(watch(b, FRAME), chips, 'it rests');
  c.ms += 250;
  assert.equal(watch(b, FRAME).size, 0, 'asked again');
});

test('the chip of a settlement that has fallen goes with it, and does not wait for the next answer', () => {
  const c = clock();
  const watch = createThreatWatch(c.now, 250);
  const b = field();
  issue(b, { type: 'send', owner: 2, from: 2, to: 0, fraction: 1 });
  step(b, TICK_SEC);
  assert.equal(watch(b, FRAME).size, 1, 'an attack is on its way');
  c.ms += 250;
  c.step = 1;
  assert.equal(watch(b, FRAME).size, 1, 'the next answer is under way');
  b.sites[0].owner = 2;
  assert.equal(watch(b, FRAME).size, 0, 'it is theirs');
  for (let n = 0; n < 200; n++) assert.equal(watch(b, FRAME).size, 0, 'nor does the answer that began before bring it back');
});
