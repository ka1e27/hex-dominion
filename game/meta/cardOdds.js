// What the region card's odds are made of (DESIGN §5.3). Pure: no state, no world, only what both sides bring, as plain numbers.
//   ratio = Army Power / Region Strength x what the place, the rival and the dynasty were measured to add
// progression.js reads the parts off the realm and turns the ratio into the label and the chance; tools/labelFit.mjs fits every number of it
// (config/meta.js DIFFICULTY) on real fights. There are two cards of one shape, one for rivals and one for the Free Folk. PLAN-PHASE24 24B.
import { SITE_TYPES } from '../config/battle.js';
import { DIFFICULTY } from '../config/meta.js';
import { GENERALS } from '../config/generals.js';
import { powerCooldown, levyTroops, firestormDamage, bulwarkSec } from '../battle/powerLevels.js';

/**
 * An army with nothing. `camp`: troops at the War Camp; `support`: those of the settlements at the border, `makes`: how many these make a second,
 * `sites`: how many they are; `blocked`: no powers in this fight; `boons`: the ids of its Boons and Relics;
 * `general`: who leads it ({ kind, level, knows }).
 */
export const NO_ARMY = Object.freeze({
  camp: 0, support: 0, makes: 0, sites: 0, atk: 1, def: 1, growth: 1, powers: Object.freeze({}), blocked: false, volley: 0, campGrowth: 1, field: 1, cooldown: 1,
  boons: Object.freeze([]), general: null,
});

/** The numbers for a region held by a rival of this personality, or by the Free Folk ('passive'). */
export const cardOf = (personality, cards = DIFFICULTY) => (personality === 'passive' ? cards.freeFolk : cards.rivals);

/** What a General is worth to an attack, x Army Power: as measured for its kind at level 1 and at the last level, a straight line of ln between them; `knows`: against the rival they once led. */
export function generalCredit(general, card = DIFFICULTY.rivals) {
  const line = general && card.generals[general.kind];
  return line ? line[0] * (line[1] / line[0]) ** ((general.level - 1) / (GENERALS.maxLevel - 1)) * (general.knows ? card.knows[general.kind] ?? 1 : 1) : 1;
}

/**
 * Army Power: the troops it brings and makes, by the same seconds for every army, x its attack x its defence. Most of a grown army is made during the fight: in the
 * War Camp, in the border's settlements, and by Levy; what Firestorm burns counts as troops too, but it burns no more than stands where it falls. Bulwark, arrows from
 * the camp, a charge, Boons and the General are a share on top. Rally, Forced March and march speed are not in it: an army that wins by them would have won without (tools/labelFit.mjs).
 * @param {object} parts see NO_ARMY
 * @param {{ whole: number }} foe what the region's garrisons would start with had nobody thinned them: a Sabotage doesn't make your own army read weaker
 */
export function armyPower(parts, foe, card = DIFFICULTY.rivals) {
  const cfg = card.army;
  const p = { ...NO_ARMY, ...parts };
  const level = (id) => (p.blocked ? 0 : p.powers[id] || 0);
  const perSec = (id, worth) => (level(id) > 0 ? worth(level(id)) / (powerCooldown(id, level(id)) * p.cooldown) : 0);
  const made = p.growth * (SITE_TYPES.camp.growth * p.campGrowth + p.makes)
    + cfg.levy * perSec('levy', levyTroops) * (p.sites + cfg.levyCamp) // the camp raises more of a Levy than a village does
    + cfg.firestorm * perSec('firestorm', (l) => burnt(firestormDamage(l), cfg.fireCap * foe.whole));
  let power = cfg.scale * (p.camp + p.support + cfg.makeSec * made) * p.atk * p.def;
  power *= (1 + cfg.bulwark * Math.min(1, perSec('bulwark', bulwarkSec))) * (1 + cfg.volley * p.volley) * (1 + cfg.field * (p.field - 1));
  for (const id of p.boons) power *= cfg.boons[id] ?? 1;
  return power * generalCredit(p.general, card);
}

/** What a Firestorm of this damage burns where about `there` troops stand: nearly all of its damage where they are many, never more than they are. */
const burnt = (damage, there) => (there > 0 ? (damage * there) / (damage + there) : 0);

/**
 * Region Strength: how good its troops are counts almost in full, how many they are far less: you meet them one settlement at a time.
 * The Free Folk's are all there is, for they make few more: what thins them (Sabotage, Unrest) counts there beyond the smaller number (`thinned`).
 * @param {{ start: number, makes: number, unit: number, whole?: number }} p its garrisons and what they make a second, each x its site's defence; `unit`: attack x defence of one;
 *   `whole`: what they would start with had nobody thinned them
 */
export function regionStrength(p, { region: cfg } = DIFFICULTY.rivals) {
  return cfg.scale * (p.start + cfg.horizonSec * p.makes) ** cfg.troops * p.unit ** cfg.unit * (p.whole > 0 ? p.start / p.whole : 1) ** (cfg.thinned ?? 0);
}

/**
 * What neither army says: the dynasty, a challenge's continent, the rival's personality, the ring, capitals, the Throne, the region's type and its twist.
 * Each number is what real fights were won more (above 1) or less often than both armies alone would tell.
 * @param {{ dynasty?: number, personality?: string, twist?: string|null, type?: string|null, capital?: boolean, throne?: boolean, tier?: number, challenge?: boolean }} ctx
 */
export function placeFactor(ctx, card = cardOf(ctx.personality)) {
  const cfg = card.place;
  let f = cfg.dynasty[Math.max(1, Math.min(cfg.dynasty.length, ctx.dynasty || 1)) - 1];
  f *= (cfg.personality[ctx.personality] ?? 1) * (cfg.tier[Math.min(ctx.tier, cfg.lastTier)] ?? 1) * (cfg.type[ctx.type] ?? 1) * (cfg.twist[ctx.twist] ?? 1);
  if (ctx.challenge) f *= cfg.challenge;
  if (ctx.throne) f *= cfg.throne ?? 1;
  else if (ctx.capital) f *= (ctx.personality === 'undying' ? cfg.barrow : cfg.capital) ?? 1;
  return f;
}
