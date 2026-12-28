import { test, describe, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createClock, createPaidClock, createRest, createFixedStepper } from '../input/clock.js';
import { MAP_REST } from '../scenes/timing.js';
import {
  tapThreshold, normalizeWheelDelta, wheelZoomFactor, trackpadPinch,
  pinchMidpoint, pinchSpread, velocityFromSamples, LONG_PRESS_MS, createInput,
} from '../input/pointer.js';
import { createCamera } from '../render/camera.js';

// ---------------------------------------------------------------------------
// game/input/clock.js — pure, so exercised directly with synthetic timestamps.
// ---------------------------------------------------------------------------

describe('createClock', () => {
  test('first tick has no previous frame, returns 0', () => {
    const clock = createClock();
    assert.equal(clock.tick(1000), 0);
  });

  test('returns elapsed seconds between calls', () => {
    const clock = createClock();
    clock.tick(1000);
    assert.ok(Math.abs(clock.tick(1016) - 0.016) < 1e-9);
    assert.ok(Math.abs(clock.tick(1032) - 0.016) < 1e-9);
  });

  test('clamps dt to 0.25s (a stall or a backgrounded tab)', () => {
    const clock = createClock();
    clock.tick(0);
    assert.equal(clock.tick(5000), 0.25);
  });

  test('never returns a negative dt if time appears to go backwards', () => {
    const clock = createClock();
    clock.tick(1000);
    assert.equal(clock.tick(900), 0);
  });
});

describe('createPaidClock', () => {
  test('every frame takes the time since the one before: together exactly the time that passed', () => {
    let wall = 1_000_000;
    const paid = createPaidClock(() => wall);
    let sum = 0;
    for (const ms of [16, 17, 0, 250, 16]) { wall += ms; sum += paid.take(); assert.equal(paid.upTo, wall); }
    assert.ok(Math.abs(sum - 0.299) < 1e-9);
  });

  test('while no frame comes (a hidden tab, a machine asleep) it stands: what a save is stamped with, and what is paid on the return, once', () => {
    let wall = 1_000_000;
    const paid = createPaidClock(() => wall);
    wall += 3 * 3600 * 1000;
    assert.equal(paid.upTo, 1_000_000);
    assert.equal(paid.take(), 3 * 3600);
    assert.equal(paid.upTo, wall);
    assert.equal(paid.take(), 0);
  });

  test('a clock set back pays nothing, and the time after it as usual', () => {
    let wall = 1_000_000;
    const paid = createPaidClock(() => wall);
    wall -= 3_600_000;
    assert.equal(paid.take(), 0);
    wall += 1000;
    assert.equal(paid.take(), 1);
  });
});

describe('createRest: the map that nobody touches', () => {
  /** The frames of a screen with `hz` from `from` on for a second (their stamps are a little off, as a browser's are): the ones that are drawn. */
  const drawnIn = (rest, hz, from) => {
    const at = Array.from({ length: hz }, (_, i) => from + i * (1000 / hz) + (i % 3) * 0.15);
    return { at, drawn: at.filter((ms) => rest.draws(ms)) };
  };

  test('awake, every frame is drawn; at rest 30 to 41 a second on every screen, evenly, and all of a slow one\'s', () => {
    for (const hz of [30, 60, 75, 90, 100, 120, 144, 165, 240, 360]) {
      const rest = createRest(MAP_REST);
      rest.wake(1000);
      const awake = drawnIn(rest, hz, 1000);
      assert.deepEqual(awake.drawn, awake.at, `${hz} Hz, just touched`);
      assert.equal(rest.resting(1000 + MAP_REST.afterMs), false);
      const { at, drawn } = drawnIn(rest, hz, 1000 + MAP_REST.afterMs + 1000);
      assert.ok(drawn.length >= 30 && drawn.length <= 42, `${hz} Hz at rest: ${drawn.length} a second`);
      const steps = new Set(drawn.slice(1).map((ms, i) => at.indexOf(ms) - at.indexOf(drawn[i])));
      assert.equal(steps.size, 1, `${hz} Hz at rest: the same step each time (${[...steps]})`);
    }
  });

  test('it begins awake, however long the page took to load', () => {
    const rest = createRest({ afterMs: 5000, everyMs: 23 });
    assert.deepEqual([12000, 12008, 17000, 17008].map(rest.draws), [true, true, true, false]);
  });

  test('a touch wakes it before the very next frame, and it rests again when nothing more comes', () => {
    const rest = createRest({ afterMs: 5000, everyMs: 23 });
    rest.wake(0);
    assert.deepEqual([6000, 6008, 6016].map(rest.draws), [true, false, false]);
    rest.wake(6020);
    assert.deepEqual([6024, 6032, 11020].map(rest.draws), [true, true, true]);
    assert.deepEqual([11028, 11036, 11044].map(rest.draws), [false, false, true]);
  });

  test('so does a camera that moves, in any way; one that stands still lets it rest', () => {
    const rest = createRest({ afterMs: 5000, everyMs: 23 });
    const camera = { x: 1, y: 2, zoom: 14 };
    rest.seen(0, camera);
    for (let ms = 1000; ms <= 5000; ms += 1000) rest.seen(ms, camera);
    assert.equal(rest.resting(5001), true);
    for (const [i, way] of ['x', 'y', 'zoom'].entries()) {
      const at = 20000 * (i + 1);
      camera[way] += 0.01;
      rest.seen(at, camera);
      assert.deepEqual([rest.resting(at + 5000), rest.resting(at + 5001)], [false, true], way);
    }
  });
});

describe('createFixedStepper', () => {
  test('steps the right number of times for a clean multiple of stepSec', () => {
    const stepper = createFixedStepper(0.05);
    let steps = 0;
    const alpha = stepper.advance(0.2, 1, () => steps++);
    assert.equal(steps, 4);
    assert.ok(alpha < 1e-9);
  });

  test('returns a fractional alpha for the leftover time', () => {
    const stepper = createFixedStepper(0.05);
    let steps = 0;
    const alpha = stepper.advance(0.12, 1, () => steps++);
    assert.equal(steps, 2);
    assert.ok(Math.abs(alpha - 0.4) < 1e-9); // 0.02 leftover / 0.05
  });

  test('speed multiplies simulated time (0 = paused, 2 = double speed)', () => {
    const paused = createFixedStepper(0.05);
    let pausedSteps = 0;
    paused.advance(1, 0, () => pausedSteps++);
    assert.equal(pausedSteps, 0);

    const doubled = createFixedStepper(0.05);
    let doubledSteps = 0;
    doubled.advance(0.1, 2, () => doubledSteps++); // 0.2s of sim time / 0.05 = 4
    assert.equal(doubledSteps, 4);
  });

  test('caps steps per call at ~12 and DROPS the debt (no spiral of death)', () => {
    const stepper = createFixedStepper(0.05, 12);
    let steps = 0;
    // A monstrous stall: 10 real seconds in one call would naively demand 200 steps.
    const alpha = stepper.advance(10, 1, () => steps++);
    assert.equal(steps, 12);
    // If the debt were kept instead of dropped, the NEXT ordinary frame would
    // also be forced to run a full 12 steps just to pay it down — assert the
    // very next normal frame behaves like a normal frame instead.
    let nextSteps = 0;
    stepper.advance(1 / 60, 1, () => nextSteps++);
    assert.ok(nextSteps <= 1, `expected the accumulator debt to be dropped, not carried; got ${nextSteps} steps`);
    assert.ok(alpha >= 0 && alpha < 1);
  });

  test('accumulates leftover across calls', () => {
    const stepper = createFixedStepper(0.1);
    let steps = 0;
    stepper.advance(0.06, 1, () => steps++); // 0.06 acc, no step yet
    assert.equal(steps, 0);
    stepper.advance(0.05, 1, () => steps++); // 0.11 acc -> one step, 0.01 left
    assert.equal(steps, 1);
  });
});

// ---------------------------------------------------------------------------
// game/input/pointer.js — the DOM plumbing needs a browser (see
// tools/gallery/input-check.mjs for that), but the fiddly math is pulled out
// into small pure functions and is fully exercised here.
// ---------------------------------------------------------------------------

describe('pointer.js pure helpers', () => {
  test('tapThreshold: 6px mouse, 10px everything else', () => {
    assert.equal(tapThreshold('mouse'), 6);
    assert.equal(tapThreshold('touch'), 10);
    assert.equal(tapThreshold('pen'), 10);
  });

  test('LONG_PRESS_MS matches the 450ms spec', () => {
    assert.equal(LONG_PRESS_MS, 450);
  });

  describe('normalizeWheelDelta', () => {
    test('deltaMode 0 (pixel) passes through unchanged', () => {
      assert.deepEqual(normalizeWheelDelta(3, -100, 0), { dx: 3, dy: -100 });
    });
    test('deltaMode 1 (line) scales up to pixel-ish units', () => {
      const { dy } = normalizeWheelDelta(0, -3, 1);
      assert.equal(dy, -48);
    });
    test('deltaMode 2 (page) scales up further', () => {
      const { dy } = normalizeWheelDelta(0, 1, 2);
      assert.equal(dy, 800);
    });
  });

  describe('wheelZoomFactor', () => {
    test('scrolling up (negative dy) zooms in (factor > 1)', () => {
      assert.ok(wheelZoomFactor(-100) > 1);
    });
    test('scrolling down (positive dy) zooms out (factor < 1)', () => {
      assert.ok(wheelZoomFactor(100) < 1);
    });
    test('no delta means no zoom change', () => {
      assert.equal(wheelZoomFactor(0), 1);
    });
    test('is symmetric in log-space for +/- the same delta', () => {
      assert.ok(Math.abs(Math.log(wheelZoomFactor(50)) + Math.log(wheelZoomFactor(-50))) < 1e-12);
    });
  });

  describe('pinch geometry', () => {
    test('pinchMidpoint is the arithmetic mean of the two points', () => {
      assert.deepEqual(pinchMidpoint(0, 0, 10, 20), { x: 5, y: 10 });
    });
    test('pinchSpread is the Euclidean distance between the two points', () => {
      assert.equal(pinchSpread(0, 0, 3, 4), 5);
    });
  });

  describe('velocityFromSamples', () => {
    test('fewer than 2 samples yields zero velocity', () => {
      assert.deepEqual(velocityFromSamples([]), { vx: 0, vy: 0 });
      assert.deepEqual(velocityFromSamples([{ t: 0, sx: 0, sy: 0 }]), { vx: 0, vy: 0 });
    });
    test('computes px/s from the oldest and newest sample', () => {
      const samples = [
        { t: 0, sx: 0, sy: 0 },
        { t: 50, sx: 5, sy: -5 },
        { t: 100, sx: 12, sy: -12 },
      ];
      const v = velocityFromSamples(samples);
      assert.ok(Math.abs(v.vx - 120) < 1e-9); // 12px / 0.1s
      assert.ok(Math.abs(v.vy - -120) < 1e-9);
    });
    test('zero elapsed time yields zero velocity rather than Infinity', () => {
      const samples = [{ t: 10, sx: 0, sy: 0 }, { t: 10, sx: 50, sy: 50 }];
      assert.deepEqual(velocityFromSamples(samples), { vx: 0, vy: 0 });
    });
    test('what the finger did long before it was lifted does not count', () => {
      const samples = [{ t: 0, sx: 0, sy: 0 }, { t: 50, sx: 50, sy: 0 }, { t: 100, sx: 60, sy: 0 }];
      assert.deepEqual(velocityFromSamples(samples, 110), { vx: 600, vy: 0 });
      assert.deepEqual(velocityFromSamples(samples, 160), { vx: 200, vy: 0 }, 'only the last 50 ms of the movement');
      assert.deepEqual(velocityFromSamples(samples, 300), { vx: 0, vy: 0 });
    });
  });
});

// PLAN-PHASE17 17AJ: the glide went by the last movements, however long ago they were: a map moved, held still for a second and let go flew on by 80 to 180 px.
test('a map that is thrown glides on; one that was held still stays where it was let go', () => {
  const realWindow = globalThis.window;
  globalThis.window = { addEventListener() {}, removeEventListener() {} };
  try {
    const glide = (pointerType, heldMs) => {
      const on = {};
      const canvas = { style: {}, getBoundingClientRect: () => ({ left: 0, top: 0 }), addEventListener: (type, fn) => { on[type] = fn; }, removeEventListener() {} };
      const camera = createCamera();
      camera.resize(400, 300);
      createInput(canvas, camera, {});
      const at = (type, x, timeStamp) => on[type]({ type, timeStamp, pointerId: 1, pointerType, button: 0, clientX: x, clientY: 100 });
      at('pointerdown', 300, 1000);
      for (let i = 1; i <= 10; i += 1) at('pointermove', 300 - i * 16, 1000 + i * 16);
      assert.equal(camera.x, 160, 'the map follows the finger');
      at('pointerup', 140, 1160 + heldMs);
      for (let i = 0; i < 180; i += 1) camera.update(1 / 60);
      return camera.x - 160;
    };
    for (const by of ['mouse', 'touch', 'pen']) {
      assert.ok(glide(by, 0) > 200 && Math.abs(glide(by, 0) - glide(by, 40)) < 1, `${by}: thrown (${glide(by, 0).toFixed(0)} px)`);
      assert.equal(glide(by, 250), 0, `${by}: held still for a quarter of a second`);
      assert.equal(glide(by, 1000), 0, `${by}: for a second`);
    }
  } finally { globalThis.window = realWindow; }
});

// PLAN-PHASE17 17L: a tap in the victory scene's first 0.7 s was meant for the battle. A slow phone hears of it 0.1 to 0.2 s late, and the scene was cut all the same.
test('a tap says when the finger did it, not when the page hears of it', () => {
  const realWindow = globalThis.window;
  globalThis.window = { addEventListener() {}, removeEventListener() {} };
  try {
    const on = {};
    const canvas = { style: {}, getBoundingClientRect: () => ({ left: 0, top: 0 }), addEventListener: (type, fn) => { on[type] = fn; }, removeEventListener() {} };
    let tap = null;
    createInput(canvas, { screenToWorld: (x, y) => ({ x, y }), fling() {} }, { onTap: (sx, sy, wx, wy, meta) => { tap = meta; } });
    const e = { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 50, clientY: 60 };
    on.pointerdown({ ...e, type: 'pointerdown', timeStamp: 1200 });
    on.pointerup({ ...e, type: 'pointerup', timeStamp: 1234 });
    assert.equal(tap.at, 1234);
    assert.equal(tap.pointerType, 'mouse');
  } finally { globalThis.window = realWindow; }
});

// PLAN-PHASE17 17L: Escape held closed Settings, or the building chooser, and then the region's card as well.
test('Escape held cancels once', () => {
  const realWindow = globalThis.window;
  const realDocument = globalThis.document;
  const keys = {};
  globalThis.window = { addEventListener: (type, fn) => { keys[type] = fn; }, removeEventListener() {} };
  globalThis.document = { activeElement: null, documentElement: { hasAttribute: () => false } };
  try {
    const canvas = { style: {}, getBoundingClientRect: () => ({ left: 0, top: 0 }), addEventListener() {}, removeEventListener() {} };
    const calls = [];
    createInput(canvas, { screenToWorld: (x, y) => ({ x, y }), fling() {} }, { onCancel: () => calls.push('cancel'), onKey: (key) => calls.push(key) });
    const press = (key, repeat) => { keys.keydown({ key, repeat, target: null }); return calls.splice(0); };
    assert.deepEqual(press('Escape', false), ['cancel']);
    for (let i = 0; i < 5; i++) assert.deepEqual(press('Escape', true), []);
    assert.deepEqual(press('Escape', false), ['cancel'], 'pressed again it does');
    assert.deepEqual(press('ArrowRight', true), ['ArrowRight'], 'the arrows go on');
  } finally { globalThis.window = realWindow; globalThis.document = realDocument; }
});

// PLAN-PHASE17 17L: the world map installs no long press, and a finger held 0.45 s on a region opened nothing: the press counted as "long" all the same.
test('a finger held still: a long press where the scene listens for one, a plain tap where it does not', () => {
  const realWindow = globalThis.window;
  globalThis.window = { addEventListener() {}, removeEventListener() {} };
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const on = {};
    const canvas = { style: {}, getBoundingClientRect: () => ({ left: 0, top: 0 }), addEventListener: (type, fn) => { on[type] = fn; }, removeEventListener() {} };
    const camera = { screenToWorld: (x, y) => ({ x, y }), fling() {} };
    const calls = [];
    const handlers = { onTap: () => calls.push('tap') };
    createInput(canvas, camera, handlers);
    const press = (ms) => {
      const e = { pointerId: 1, pointerType: 'touch', button: 0, clientX: 50, clientY: 60, timeStamp: 0 };
      on.pointerdown({ ...e, type: 'pointerdown' });
      mock.timers.tick(ms);
      on.pointerup({ ...e, type: 'pointerup' });
      return calls.splice(0);
    };
    assert.deepEqual(press(80), ['tap']);
    assert.deepEqual(press(LONG_PRESS_MS + 250), ['tap'], 'the map: held longer, still a tap');
    handlers.onLongPress = () => calls.push('long'); // the battle
    assert.deepEqual(press(LONG_PRESS_MS + 250), ['long'], 'a battle: the long press, and no tap after it');
    handlers.onLongPress = () => { calls.push('nothing here'); return false; }; // ... which has something to do on a settlement of the player's only (PLAN-PHASE18 18N)
    assert.deepEqual(press(LONG_PRESS_MS + 250), ['nothing here', 'tap'], 'a slow tap on anything else in a battle is a tap');
    assert.deepEqual(press(80), ['tap']);
  } finally {
    mock.timers.reset();
    globalThis.window = realWindow;
  }
});

// PLAN-PHASE18 18O: "Scroll (or pinch) to zoom", says the first hint. A trackpad's pinch reaches the page as wheel events with ctrlKey and very small steps (Chrome, Edge, Firefox) or as
// Safari's own gesture events: the first zoomed the map by a tenth where the fingers had doubled their distance, the second zoomed the page and not the map.
describe("a trackpad's pinch", () => {
  /** A canvas and a real camera; `on` fires an event, `spread(scale, steps)` is Chrome's pinch, `gesture` Safari's. */
  const table = () => {
    const on = {};
    const canvas = { style: {}, clientWidth: 800, clientHeight: 600, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }), addEventListener: (type, fn) => { on[type] = fn; }, removeEventListener: (type) => { delete on[type]; } };
    const camera = createCamera();
    camera.resize(800, 600);
    camera.zoom = 20;
    const input = createInput(canvas, camera, {});
    let kept = 0; // events the page itself no longer acts on
    const fire = (type, e = {}) => on[type]?.({ type, preventDefault: () => { kept += 1; }, clientX: 500, clientY: 200, deltaX: 0, deltaMode: 0, ...e });
    const spread = (scale, steps = 12, e = {}) => { for (let i = 0; i < steps; i++) fire('wheel', { ctrlKey: true, deltaY: (-100 * Math.log(scale)) / steps, ...e }); };
    const gesture = (...scales) => { fire('gesturestart', { scale: 1 }); for (const scale of scales) fire('gesturechange', { scale }); fire('gestureend', { scale: scales.at(-1) }); };
    return { on, camera, input, fire, spread, gesture, kept: () => kept };
  };
  const close = (a, b, by = 1e-6) => Math.abs(a - b) <= by * Math.max(1, Math.abs(b));
  const realWindow = globalThis.window;
  const withWindow = (fn) => { globalThis.window = { addEventListener() {}, removeEventListener() {} }; try { fn(); } finally { globalThis.window = realWindow; } };

  test('as wheel events with ctrlKey: the map grows as far as the fingers part, whatever the number of steps', () => withWindow(() => {
    for (const steps of [3, 12, 60]) {
      const t = table();
      const under = t.camera.screenToWorld(500, 200);
      t.spread(2, steps);
      assert.ok(close(t.camera.zoom, 40), `twice as far in ${steps} steps: ${t.camera.zoom} px a hex, from 20`);
      const now = t.camera.screenToWorld(500, 200);
      assert.ok(close(now.x, under.x, 1e-3) && close(now.y, under.y, 1e-3), 'the land under the pointer stays there');
      t.spread(0.5, steps);
      assert.ok(close(t.camera.zoom, 20), `and back: ${t.camera.zoom}`);
    }
  }));

  test('a mouse wheel keeps its speed, with Ctrl held as well; so does a scroll with two fingers', () => withWindow(() => {
    for (const deltaY of [-100, 100, -120, 53, -40]) {
      const [plain, held] = [table(), table()];
      plain.fire('wheel', { deltaY }); held.fire('wheel', { deltaY, ctrlKey: true });
      assert.ok(close(plain.camera.zoom, 20 * wheelZoomFactor(deltaY)) && close(held.camera.zoom, plain.camera.zoom), `${deltaY}: ${held.camera.zoom} with Ctrl, ${plain.camera.zoom} without`);
    }
    const t = table();
    t.fire('wheel', { deltaY: -4 });
    assert.ok(close(t.camera.zoom, 20 * wheelZoomFactor(-4)), 'a small step without ctrlKey is a scroll');
    assert.equal(trackpadPinch({ ctrlKey: true, deltaMode: 1 }, -16), false, 'lines are a wheel\'s');
  }));

  test("as Safari's gesture events: the scale since the start, around the pointer, and the page itself stays as it is", () => withWindow(() => {
    const t = table();
    t.fire('pointermove', { pointerId: 1, pointerType: 'mouse', clientX: 620, clientY: 140 });
    const under = t.camera.screenToWorld(620, 140);
    t.gesture(1.2, 1.5, 2);
    assert.ok(close(t.camera.zoom, 40), `twice as far: ${t.camera.zoom}`);
    const now = t.camera.screenToWorld(620, 140);
    assert.ok(close(now.x, under.x, 1e-3) && close(now.y, under.y, 1e-3), 'the land under the pointer stays there');
    assert.equal(t.kept(), 4, 'its start and every step are kept from the page');
    t.fire('pointermove', { pointerId: 2, pointerType: 'touch', clientX: 100, clientY: 500 }); // (an iPad has both: a finger on the glass is not where the pointer is)
    t.gesture(0.8, 0.5);
    assert.ok(close(t.camera.zoom, 20), `the next pinch begins at 1 again: ${t.camera.zoom}`);
    const last = t.camera.screenToWorld(620, 140);
    assert.ok(close(last.x, under.x, 1e-3) && close(last.y, under.y, 1e-3), 'still around the pointer');
    for (const scale of [0, NaN, undefined, -1]) t.gesture(scale);
    assert.ok(close(t.camera.zoom, 20), 'a scale that is none changes nothing');
    t.gesture(2);
    assert.ok(close(t.camera.zoom, 40), 'nor does it spoil the next one');
  }));

  test('no pointer yet: around the middle of the map', () => withWindow(() => {
    const t = table();
    const mid = t.camera.screenToWorld(400, 300);
    t.gesture(2);
    const now = t.camera.screenToWorld(400, 300);
    assert.ok(close(t.camera.zoom, 40) && close(now.x, mid.x, 1e-3) && close(now.y, mid.y, 1e-3), JSON.stringify(now));
  }));

  test("an iPhone's two fingers send gesture events beside their pointers: those zoom the map already, once", () => withWindow(() => {
    const t = table();
    const finger = (type, id, x) => t.fire(type, { pointerId: id, pointerType: 'touch', button: 0, clientX: x, clientY: 300, timeStamp: 0 });
    finger('pointerdown', 1, 350); finger('pointerdown', 2, 450);
    t.fire('gesturestart', { scale: 1 });
    finger('pointermove', 1, 300); finger('pointermove', 2, 500);
    t.fire('gesturechange', { scale: 2 });
    assert.ok(close(t.camera.zoom, 40), `twice as far: ${t.camera.zoom} px a hex`);
    assert.equal(t.kept(), 0, 'and nothing changes for them');
    finger('pointerup', 1, 300); finger('pointerup', 2, 500);
    t.fire('gestureend', { scale: 2 });
    assert.ok(close(t.camera.zoom, 40));
  }));

  test('while the map takes no input it is deaf to them; a scene that ends leaves no listener behind', () => withWindow(() => {
    const t = table();
    t.input.setEnabled(false);
    t.spread(2); t.gesture(2);
    assert.equal(t.camera.zoom, 20);
    t.input.destroy();
    assert.deepEqual(Object.keys(t.on), []);
  }));
});
