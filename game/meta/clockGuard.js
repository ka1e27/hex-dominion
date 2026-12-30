// A device's clock that was put back (a wrong date put right, a restored machine; PLAN-PHASE22 22G). Wounds and the militia's refill are kept as moments of the wall
// clock: written while the clock ran a day ahead, they lay a day in the future once it was right again, and a General "wounded for ten minutes" was gone for a day.
// A wound is never longer than a wound, and a militia was not raided tomorrow: whatever lies further ahead counts from now. Pure: the time is passed in.
//
// Only these two. It cannot know which clock was the wrong one: when it is the one of NOW that is behind, what is brought back to it lies in the past once the clock is
// right. A wound healed early and a militia refilled do no harm; a region's tenure (Prosperity, which never goes down again) and a Harvest Festival would, and those
// merely start later by themselves.
import { GENERALS } from '../config/generals.js';

/** Brings a wound and a militia's last raid that cannot be true at `nowMs` back to now. MUTATES `state`; with a clock that only runs forward it changes nothing. */
export function mendClock(state, nowMs) {
  if (!Number.isFinite(nowMs) || nowMs <= 0) return;
  for (const g of (state.generals && state.generals.roster) || []) if (g.woundedUntil > nowMs + GENERALS.woundMs) g.woundedUntil = nowMs + GENERALS.woundMs;
  for (const m of Object.values(state.militia || {})) if (m && m.at > nowMs) m.at = nowMs;
}
