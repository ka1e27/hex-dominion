// What an enemy garrison starts a battle with (DESIGN §4.6, PLAN-PHASE23 23D). One rule for every attack: the arena, the Scout report and the region card:
// garrisons grow with depth until they are full, and never start fuller than their settlement can hold. Before, the deep regions started at 8 to 19
// times their caps and had to bleed down to them for one to two and a half minutes before a fight could begin.
import { SITE_TYPES } from '../config/battle.js';

/**
 * @param {string} type      SITE_TYPES key
 * @param {number} base      its starting garrison at depth 1 (BATTLE.enemyStart, FEATURES ...)
 * @param {{ troopMult?: number, startMult?: number, capMult?: number }} enemy  EnemyStats
 * @param {{ extra?: number, capK?: number }} [opts]  `extra`: a multiplier of this one garrison (Merchant Princes' forts, a Gate, Kingslayer);
 *   `capK`: a cap of its own on top of capMult (the Throne)
 * @returns {number} troops. `startMult` and `extra` change what a garrison starts with and not what its settlement holds, so they count after the
 *   cap: a cut is always felt, a raise may stand above the cap (and bleeds down from there).
 */
export function startTroops(type, base, enemy, { extra = 1, capK = 1 } = {}) {
  const own = enemy.startMult ?? 1;
  const cap = (SITE_TYPES[type] ? SITE_TYPES[type].cap : 0) * (enemy.capMult ?? 1) * capK;
  return Math.min(base * (enemy.troopMult ?? 1) / own, cap) * own * extra;
}
