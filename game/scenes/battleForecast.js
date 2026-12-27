// What the drag tooltip, the arrow and the spoken site cursor say about a send (battle/sim.js previewSend), and how often they ask it. No DOM.
import { previewSlices } from '../battle/sim.js';
import { FORECAST } from '../config/battle.js';
import { NO_ROUTE_TEXT } from './timing.js';

/**
 * Plays a forecast on for a frame's share, FORECAST.frameShare. A whole one in one frame made a slow phone's battle stumble five times a second.
 * @param {Generator} play @param {number} dt the frame's length in seconds @param {() => number} now real time in ms
 * @returns {{ done: boolean, value: * }} value: the last it said in this share, if anything
 */
export function playOn(play, dt, now) {
  const until = now() + FORECAST.frameShare * dt * 1000;
  let said;
  for (;;) {
    const { done, value } = play.next();
    if (value) said = value;
    if (done || now() >= until) return { done, value: said };
  }
}

/**
 * previewSend at a pointer's pace: it plays the battle on, and a pointer moves a hundred times a second.
 * @param {() => number} now real time in ms
 */
export function createForecast(now) {
  let last = null; // { battle, key, at, forecast }
  let next = null; // the one that will replace it, under way: { at, play }
  return {
    /**
     * The same question gets the same answer for FORECAST.refreshMs; then a new one is begun, and the old one stands until that knows better (work). A
     * new question (another settlement, size or source) is answered at once, only how many troops a failing send lacks comes some frames later.
     */
    ask(battle, from, to, fraction, opts = null) {
      const key = `${from.join()}>${to}x${fraction}${opts && opts.auto ? 's' : ''}`;
      const begin = () => ({ at: now(), play: previewSlices(battle, from, to, fraction, opts, 'drag') });
      if (!last || last.battle !== battle || last.key !== key) {
        next = begin();
        let first;
        do first = next.play.next(); while (!first.value);
        last = { battle, key, at: next.at, forecast: first.value };
        if (first.done) next = null;
      } else if (!next && now() - last.at >= FORECAST.refreshMs) next = begin();
      return last.forecast;
    },
    /** Once a frame of `dt` seconds. @returns {boolean} there is a new answer: a whole one, or another outcome than the last, whose number follows */
    work(dt) {
      if (!next) return false;
      const { done, value } = playOn(next.play, dt, now);
      if (!done && (!value || value.outcome === last.forecast.outcome)) return false;
      last.forecast = value;
      if (done) { last.at = next.at; next = null; }
      return true;
    },
    /** Nobody asks any more: the same question asked later is a new one. */
    forget() { last = null; next = null; },
  };
}

/** " (1 cannot reach)": the sources the front lines leave out of a send. */
export function cutText(p) {
  return p.unroutable.length ? ` (${p.unroutable.length} cannot reach)` : '';
}

/**
 * The outcome as the arrow shows it, 'unknown' for a garrison the night hides: green or red, or the troops left, would give its size away.
 * @param {boolean} hidden
 */
export function shownOutcome(p, hidden) {
  return hidden && (p.outcome === 'capture' || p.outcome === 'fail') ? 'unknown' : p.outcome;
}

/** The send in words: the tooltip under the pointer, and what the keyboard's cursor speaks. */
export function forecastText(p, hidden = false) {
  const outcome = shownOutcome(p, hidden);
  if (outcome === 'noRoute') return NO_ROUTE_TEXT;
  if (p.sending === 0) return `Nothing to send${cutText(p)}`;
  const send = Math.round(p.sending);
  if (outcome === 'reinforce') return `Reinforce +${send}${cutText(p)}`;
  if (outcome === 'unknown') return `Send ${send} … garrison unknown${cutText(p)}`;
  if (outcome === 'capture') return `Send ${send} → capture, ${Math.round(p.remaining)} left${cutText(p)}`;
  if (p.warded) return 'Warded until he has borrowed every weapon'; // the Throne's keep (battle/throne.js): no number of troops takes it before
  return `Send ${send} … not enough${p.short == null ? '' : `, ${p.short} short`}${cutText(p)}`; // the number may still be on its way (createForecast)
}
