// Army Power: what an army is worth in a fight, in one number (DESIGN §5.3). Pure. The region card (meta/progression.js difficulty), the quick estimate of a
// built arena (difficulty.js) and the tool that fits its numbers on real fights (tools/labelFit.mjs) all read this one formula.
import { DIFFICULTY } from '../config/meta.js';

/** What each part is when an army has nothing of it. `camp`: troops at the War Camp, `works` of them from Barracks next door; `support`: troops of the settlements at the border, `makes`: how many those make a second, `sites`: how many they are. */
export const NO_PARTS = Object.freeze({
  camp: 0, works: 0, support: 0, makes: 0, sites: 0, atk: 1, def: 1, growth: 1, speed: 1, powers: Object.freeze({}), blocked: false, volley: 0, campGrowth: 1, supply: 1, field: 1, cooldown: 1,
});

/** What the owned powers are worth: each unlocked power adds its weight (Levy is worth several Rallies in a fight, Bulwark less than one), a little more per level past the first. */
export function powerUnits(powers, cfg = DIFFICULTY) {
  let n = 0;
  for (const id of Object.keys(cfg.powerWeight)) {
    const level = powers[id];
    if (level > 0) n += cfg.powerWeight[id] * (1 + cfg.powerLevelWeight * (level - 1));
  }
  return n;
}

/**
 * @param {object} parts see NO_PARTS; `blocked`: no powers in this fight (Holy Ground, Iron Will)
 * @param {object} [cfg] the numbers (config/meta.js DIFFICULTY)
 */
export function armyPower(parts, cfg = DIFFICULTY) {
  const p = { ...NO_PARTS, ...parts };
  const troops = p.camp - (1 - cfg.worksCampCredit) * p.works + cfg.supportWeight * p.support;
  return troops * p.atk * p.def * Math.pow(p.growth, cfg.growthExp)
    * (1 + cfg.powerBonusPerUnlocked * (p.blocked ? 0 : powerUnits(p.powers, cfg)))
    * (1 + cfg.volleyPerLevel * p.volley)
    * (1 + cfg.campGrowthCredit * (p.campGrowth - 1))
    * (1 + cfg.supplyCredit * (1 / p.supply - 1))
    * (1 + cfg.fieldCredit * (p.field - 1))
    * (1 + cfg.cooldownCredit * (1 / p.cooldown - 1));
}
