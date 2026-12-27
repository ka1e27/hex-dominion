// Idle income ticker (DESIGN §5.1, always wall-clock even mid-battle) plus the
// periodic "+gold" flavour pop scheduling (PLAYFEEL §2). The pop says what the
// region over which it floats pays in a few seconds (the card's own number) —
// real income already accrues continuously via `tickIncome`; this never grants
// extra gold. PLAN-PHASE17 17AF: it was the region's BASE income, so coins rose
// over a scenario that pays none, and a late realm's were a fraction of its pay.
import { tickIncome } from '../meta/economy.js';
import { effectiveRegionIncome } from './income.js';
import { PLAYER_FACTION } from '../meta/state.js';
import { WORLD_SCENE } from '../scenes/timing.js';

const POP_SECONDS_OF_INCOME = 3;

function randRange(a, b, rng) {
  return a + (rng ? rng() : Math.random()) * (b - a);
}

/**
 * @param {{ getState: () => object, getWorld: () => object, rng?: () => number }} deps
 */
export function createIdleTicker({ getState, getWorld, rng }) {
  let nextPopInSec = randRange(WORLD_SCENE.idlePopMinSec, WORLD_SCENE.idlePopMaxSec, rng);
  let acc = 0;

  /**
   * @param {number} dtSec real elapsed seconds (never scaled by battle speed)
   * @returns {{ regionId: number, gold: number } | null} a pop to show this frame, if one is due
   */
  function tick(dtSec) {
    const state = getState();
    const world = getWorld();
    tickIncome(state, world, dtSec);

    acc += dtSec;
    if (acc < nextPopInSec) return null;
    acc = 0;
    nextPopInSec = randRange(WORLD_SCENE.idlePopMinSec, WORLD_SCENE.idlePopMaxSec, rng);

    const owned = world.regions.filter((r) => state.owner[r.id] === PLAYER_FACTION);
    if (owned.length === 0) return null;
    const region = owned[Math.floor(randRange(0, owned.length, rng))] || owned[0];
    const gold = effectiveRegionIncome(state, world, region) * POP_SECONDS_OF_INCOME;
    return gold > 0 ? { regionId: region.id, gold } : null;
  }

  return { tick };
}
