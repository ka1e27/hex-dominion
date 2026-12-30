// A device's clock that was put back (a wrong date put right, a restored machine; PLAN-PHASE22 22G). Wounds, the militia's refill, a region's tenure and a
// Harvest Festival are kept as moments of the wall clock: written while the clock ran a day ahead, they lay a day in the future once it was right again, and a
// General "wounded for 10 minutes" was gone for a day. Nothing of the past can lie in the future, so whatever does counts from now. Pure: the time is passed in.
import { GENERALS } from '../config/generals.js';

/** Brings every stored moment that cannot be true at `nowMs` back to now. MUTATES `state`; with a clock that only runs forward it changes nothing. */
export function mendClock(state, nowMs) {
  if (!Number.isFinite(nowMs) || nowMs <= 0) return;
  for (const g of (state.generals && state.generals.roster) || []) if (g.woundedUntil > nowMs + GENERALS.woundMs) g.woundedUntil = nowMs + GENERALS.woundMs;
  for (const m of Object.values(state.militia || {})) if (m && m.at > nowMs) m.at = nowMs;
  for (const h of (state.worldEvents && state.worldEvents.harvests) || []) if (h.from > nowMs) { h.until = nowMs + (h.until - h.from); h.from = nowMs; }
  const held = state.conqueredAt || [];
  for (let i = 0; i < held.length; i++) if (held[i] > nowMs) held[i] = nowMs;
}
