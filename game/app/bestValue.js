// "Best value" in the War Council (DESIGN §5.2): the ONE Army or Powers card that raises Army Power the most per gold right now. PLAN-PHASE11b:
// it rates the Powers cards too (a power level grows 1.12x a level against the Army lines' 1.4x, so powers are often the cheaper Army Power;
// pinned to the Army tab, the tag steered a player who follows it away from them, tools/campaign.mjs --policy=human --shop=bot3).
// Army Power here is exactly the "Your power" number the region card shows: `difficulty(state, world, regionId).power`, which is built
// from `playerBattleStats` (game/meta/progression.js). For each Army or Powers card we take that estimate again one level
// higher and divide the gain by the gold it costs. The power depends on the target (support troops, terrain), so it is averaged over
// the regions the player can attack next (the frontier), which is what they are shopping for.
//
// Pure (reads state and world, never mutates them). The scene computes it (throttled) and hands the council a `bestValue` flag per
// card as plain data, so game/ui/council.js stays free of game logic.
import { UPGRADES, levelOf, levelsWithin, upgradeCost } from '../meta/upgrades.js';
import { edictMods } from '../meta/edicts.js';
import { difficulty, frontier } from '../meta/progression.js';
import { incomePerSec, paysGold } from '../meta/economy.js';
import { BEST_VALUE, BUY_ALL, WELCOME_COUNCIL } from '../config/meta.js';

/** Mean Army Power (the region card's "Your power") over the given regions. */
export function meanArmyPower(state, world, regionIds) {
  if (!regionIds.length) return 0;
  let sum = 0;
  for (const id of regionIds) sum += difficulty(state, world, id).power;
  return sum / regionIds.length;
}

/**
 * @param {import('../meta/state.js').GameState} state
 * @param {import('../world/generate.js').World} world
 * @returns {{ id: string, gain: number, cost: number, perGold: number } | null}  the best Army or Powers card by Army Power per gold, or null
 *   when nothing in the Army or Powers tabs raises the power (everything maxed, or no region left to fight).
 */
export function bestValueUpgrade(state, world) {
  const ids = frontier(state, world);
  if (!ids.length) return null;
  const base = meanArmyPower(state, world, ids);
  // PLAN-PHASE11b: only cards affordable now or within BEST_VALUE.horizonSec of current income; none in reach -> the cheapest that raises power
  const reach = (Number(state.gold) || 0) + incomePerSec(state, world) * BEST_VALUE.horizonSec;
  let best = null;
  let cheapest = null;
  for (const def of Object.values(UPGRADES)) {
    if (def.tab !== 'army' && def.tab !== 'powers') continue; // Realm cards (Taxes, Treasury, Plunder) raise no Army Power
    const level = levelOf(state, def.id);
    if (def.max != null && level >= def.max) continue;
    const cost = upgradeCost(def.id, level);
    if (!(cost > 0)) continue;
    const next = { ...state, upgrades: { ...state.upgrades, [def.id]: level + 1 } };
    const gain = meanArmyPower(next, world, ids) - base;
    if (!(gain > 0)) continue;
    const perGold = gain / cost;
    if (!cheapest || cost < cheapest.cost || (cost === cheapest.cost && perGold > cheapest.perGold)) cheapest = { id: def.id, gain, cost, perGold };
    if (cost > reach) continue;
    if (!best || perGold > best.perGold) best = { id: def.id, gain, cost, perGold };
  }
  return best || cheapest;
}

/** What the War Council sells: under Iron Will no powers, and in a challenge nothing that works only while the player is away (the Treasury). */
export function forSale(state, { challenge = false } = {}) {
  const { noPowers } = edictMods(state);
  return Object.keys(UPGRADES).filter((id) => !(noPowers && UPGRADES[id].tab === 'powers') && !(challenge && UPGRADES[id].whileAway));
}

/**
 * How many levels of anything the War Council sells the treasury pays for (the Welcome-back card, PLAN-PHASE21 21B; "Buy all", 21E): 0 when nothing is left to fight for.
 * @param {import('../meta/state.js').GameState} state
 * @param {import('../world/generate.js').World} world
 * @param {{ challenge?: boolean }} [where]
 */
export const levelsInReach = (state, world, where) => (frontier(state, world).length ? levelsWithin(state, forSale(state, where)) : 0);

/** Whether the Welcome-back card leads on to the War Council, `buys` levels being in reach (PLAN-PHASE24 24H). */
export const leadsToCouncil = (state, buys) => paysGold(state) && buys >= WELCOME_COUNCIL.from;

/**
 * Whether the War Council, opened now, offers to buy all of it with one press (21E). Not where no gold is paid: there nothing is for sale.
 * `away`: the gold of an absence is still unspent (PLAN-PHASE25 25D): then from fewer levels.
 */
export const offersBuyAll = (state, world, { away = false, ...where } = {}) => paysGold(state) && levelsInReach(state, world, where) >= (away ? BUY_ALL.fromAway : BUY_ALL.from);
