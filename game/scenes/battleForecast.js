// What the drag tooltip, the arrow and the spoken site cursor say about a send (battle/sim.js previewSend), and how often they ask it. No DOM.
import { previewSend } from '../battle/sim.js';
import { FORECAST } from '../config/battle.js';
import { NO_ROUTE_TEXT } from './timing.js';

/**
 * previewSend at a pointer's pace. It plays the battle on, and a pointer moves a hundred times a second: the same question gets the same answer for
 * FORECAST.refreshMs, and a new one (another settlement, size or source) is worked out at once.
 * @param {() => number} now real time in ms
 */
export function createForecast(now) {
  let last = null;
  return (battle, from, to, fraction, opts = null) => {
    const key = `${from.join()}>${to}x${fraction}${opts && opts.auto ? 's' : ''}`;
    const at = now();
    if (!last || last.battle !== battle || last.key !== key || at - last.at >= FORECAST.refreshMs) {
      last = { battle, key, at, forecast: previewSend(battle, from, to, fraction, opts) };
    }
    return last.forecast;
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
  return `Send ${send} … not enough, ${p.short} short${cutText(p)}`;
}
