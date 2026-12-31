// Battle crowns tuning (DESIGN §4.8). Every number the crown system uses lives here;
// game/meta/crowns.js reads it and hard-codes nothing. The balance harness calibrates the
// par times (goal: a competent bot earns Swift about half the time) — edit this file only.

/** The three crowns, in display order. Also the keys of every stored/returned crown object. */
export const CROWN_KEYS = Object.freeze(['victory', 'swift', 'unbroken']);

/**
 * Par time = battle seconds (`battle.t`, so 1x/2x/3x/pause never matter) a win must not exceed
 * to earn Swift. Resolved per region as: capital -> `capitalSec`, otherwise the first band whose
 * [minTier, maxTier] contains the region's `tier`.
 *
 * Bands (region.tier = graph distance from the start region, see world contract):
 *   tier1  tiers 0-1   the Free Folk ring: quick fights (about 45 s), so a tight par
 *   tier2  tier 2      the next ring: the bot needs about 2 minutes, so its own par (one pooled par made Swift automatic at
 *                      tier 1 and nearly out of reach at tier 2)
 *   mid    tiers 3-5   the body of the campaign
 *   deep   tiers 6+    late regions (few battles to measure), split out so balance can lift them without touching mid
 * A rival capital is always the capital band, whatever its tier.
 *
 * Calibrated (tools/campaign.mjs, 36 seeds, the 3-second-cadence bot): each par is about the MEDIAN winning battle of its band, so a
 * competent player earns Swift about half the time in every band. PLAN-PHASE23 23D measured them again when garrisons stopped starting
 * above their caps, since fights no longer begin with a wait: mid 114 s (was 136), capital 176 s (was 207; with the old par 72 % of the
 * capitals were Swift). The first two rings did not change (tier 1 40 s, tier 2 101 s in this measure; their pars stay). Deep regions are
 * too few in the bot's one dynasty (8 fights), so theirs is the median of a patient player over five dynasties: 115 s, and some room.
 * That player earns Swift in 60 % of the middle, 55 % of the deep fights and 75 % of the capitals, and in a third of tier 2.
 */
export const PAR = Object.freeze({
  bands: Object.freeze([
    Object.freeze({ id: 'tier1', minTier: 0, maxTier: 1, parSec: 43 }),
    Object.freeze({ id: 'tier2', minTier: 2, maxTier: 2, parSec: 114 }),
    Object.freeze({ id: 'mid', minTier: 3, maxTier: 5, parSec: 115 }),
    Object.freeze({ id: 'deep', minTier: 6, maxTier: Infinity, parSec: 130 }),
  ]),
  capitalSec: 175,
  // Later dynasties fight tougher enemies; seconds added to every par per dynasty level above 1.
  // 0 = par does not move with the dynasty (starting value; a balance lever).
  perDynastySec: 0,
  // A win at exactly par must count even if summing 0.05 s ticks left 60.0000000001 s.
  toleranceSec: 0.001,
});

/** Each crown adds this fraction of the region's bounty (DESIGN §4.8: +25%). */
export const BOUNTY_FRACTION_PER_CROWN = 0.25;

/** Crowns granted by accepting a surrender (DESIGN §4.8: Victory only). */
export const SURRENDER_CROWNS = Object.freeze(['victory']);

/** Player-facing crown copy, shared by the UI and the hookup doc. `{par}` is filled by the UI. */
export const CROWN_TEXT = Object.freeze({
  victory: { label: 'Victory', hint: 'Win the battle.' },
  swift: { label: 'Swift', hint: 'Win within the par time (battle time, at any speed).' },
  unbroken: { label: 'Unbroken', hint: 'Win without losing a settlement you started the battle with.' },
});
