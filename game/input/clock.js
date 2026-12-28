// Frame-loop timing helpers for game/main.js (ARCHITECTURE §9).
//
// Pure math, no DOM: `tick` and `advance` are handed the current time / dt
// from outside rather than reading `performance.now`/`requestAnimationFrame`
// themselves, so both are exercised directly from plain Node
// (see game/tests/input.test.js).
//
// NOTE ON PLACEMENT: this is the frame-loop helper the integrator asked for
// under `game/core/loop.js`. It lives here instead — `game/core` belongs to
// another engineer, and this file is otherwise pure input-adjacent timing
// plumbing, so `game/input/clock.js` is the non-colliding home for it.

const MAX_DT = 0.25; // seconds; matches ARCHITECTURE §9's clamp

/**
 * @returns {{ tick(nowMs: number): number }}
 *   `tick(nowMs)` returns the elapsed time since the previous call, in
 *   seconds, clamped to [0, MAX_DT]. The very first call has no previous
 *   frame to diff against, so it returns 0.
 */
export function createClock() {
  let last = null;
  return {
    tick(nowMs) {
      if (last === null) {
        last = nowMs;
        return 0;
      }
      const dt = (nowMs - last) / 1000;
      last = nowMs;
      if (!Number.isFinite(dt) || dt <= 0) return 0;
      return Math.min(dt, MAX_DT);
    },
  };
}

/**
 * Up to when the realm's income has been paid, on the wall clock. Every frame takes the time since the one before and pays it; no frame comes while the
 * page is hidden or the machine sleeps, so this is also when the game last ran: the moment a save is stamped with (`lastSeen`).
 * @param {() => number} now  Date.now (performance.now stands still while most machines sleep)
 * @returns {{ readonly upTo: number, take(): number }}  take(): the seconds not paid yet, for the caller to pay now (0 when the clock was set back)
 */
export function createPaidClock(now) {
  let upTo = now();
  return {
    get upTo() { return upTo; },
    take() {
      const from = upTo;
      upTo = now();
      return Math.max(0, upTo - from) / 1000;
    },
  };
}

/**
 * Which frames of the map are left out while nobody touches it. It lives, so it is drawn anew in every frame, 60 to 240 times a second by the screen, and an
 * idle game is left open for hours: once nothing has woken it for `afterMs`, a frame every `everyMs` will do.
 * @param {{ afterMs: number, everyMs: number }} rule
 * @returns {{ wake(ms: number): void, seen(ms: number, camera: {x: number, y: number, zoom: number}): void, quietFor(ms: number): number,
 *   resting(ms: number): boolean, draws(ms: number): boolean }}  seen: from where the map was drawn at `ms` (a camera that moves wakes it); quietFor: how long
 *   nothing has woken it, ms; draws: is the frame at `ms` drawn?
 */
export function createRest({ afterMs, everyMs }) {
  let awakeAt = null;
  let drawnAt = -Infinity;
  let x; let y; let zoom;
  const quietFor = (ms) => ms - (awakeAt ??= ms); // (it begins awake, however long the page took to load)
  const resting = (ms) => quietFor(ms) > afterMs;
  return {
    wake(ms) { awakeAt = ms; },
    seen(ms, camera) {
      if (camera.x !== x || camera.y !== y || camera.zoom !== zoom) awakeAt = ms;
      ({ x, y, zoom } = camera);
    },
    quietFor,
    resting,
    draws(ms) {
      if (resting(ms) && ms - drawnAt < everyMs) return false;
      drawnAt = ms;
      return true;
    },
  };
}

/**
 * A fixed-timestep accumulator for the battle sim (stepped at a constant
 * `stepSec` regardless of frame rate) that hands back an interpolation alpha
 * for rendering between the last two simulated states.
 *
 * Caps steps per call at `cap` (~12) and then DROPS the remaining debt
 * (rather than merely refusing to run more than `cap` steps while leaving a
 * huge accumulator that forces `cap` steps again next frame, and the frame
 * after that) — that difference is what actually avoids the spiral of death
 * after a long stall (a slow tab, a dev-tools breakpoint, a backgrounded
 * page) instead of just turning it into a slow-motion crawl back to realtime.
 *
 * @param {number} stepSec fixed simulation step, e.g. 0.05
 * @param {number} [cap] max steps to run in a single `advance` call
 * @returns {{ advance(dtSec: number, speed: number, stepFn: () => void): number }}
 */
export function createFixedStepper(stepSec, cap = 12) {
  let acc = 0;
  const maxAcc = stepSec * cap;
  return {
    advance(dtSec, speed, stepFn) {
      acc += Math.max(0, dtSec) * Math.max(0, speed);
      if (acc > maxAcc) acc = maxAcc;
      let steps = 0;
      while (acc >= stepSec && steps < cap) {
        stepFn();
        acc -= stepSec;
        steps++;
      }
      return stepSec > 0 ? acc / stepSec : 0;
    },
  };
}
