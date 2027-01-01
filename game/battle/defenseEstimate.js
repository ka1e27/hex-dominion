// Fast odds for a defense battle on a BUILT defense arena (ARCHITECTURE §10.3, DESIGN §10.1): no simulation, a closed form over what the two sides
// bring. Pure. The defense twin of meta/cardOdds.js; meta/frontier.js estimateDefense builds the arena and wraps this for the UI.
//
//   yours  = (keep x keepWeight + the other sites, each troops + what it makes in makeSec, at its defence with Walls; plus what the towers shoot in the siege
//            x towerWeight) x (attack x defence) ^ unitExp x (settlements) ^ siteExp
//   theirs = (the camp + the raider's settlements next door x haloWeight + a Vendetta's Champion) x (attack x defence) ^ foeExp x what the rival's kind is worth
//   winChance = sigmoid(a + b ln(yours / theirs)), (a, b) per commander (FRONTIER.estimate.fit); a General by kind and level
// The numbers are fitted to real raids by tools/raidAudit.mjs --fit, which weighs them with the functions of this file.
import { SITE_TYPES } from '../config/battle.js';
import { FRONTIER } from '../config/frontier.js';
import { ownerStats, siteDefence, PLAYER_OWNER } from './combat.js';

/**
 * What a raid's two sides are made of, each in what it is worth in a fight (troops x attack x defence): what defenseStrengths weighs, and the tool that fits
 * its numbers on real raids (tools/raidAudit.mjs) weighs anew.
 * @param {object} arena a defense Arena (buildDefenseArena)
 * @param {object} player PlayerStats
 * @param {object} enemy EnemyStats of the war band
 * @returns {{ siege:number, unit:number, foeUnit:number, sites:number, keep:number, others:number, keepMakes:number, othersMake:number, volleys:number, camp:number, next:number,
 *   champion:number, yoursTroops:number, theirsTroops:number }} `...makes`: what the sites make a second; `volleys`: what every tower's arrows kill a second; `unit`: attack x defence
 */
export function defenseParts(arena, player, enemy) {
  const foe = arena.enemyFaction;
  const eStats = ownerStats(foe, player, foe, enemy);
  const unit = player.atk * player.def;
  const eUnit = eStats.atk * eStats.def;
  const out = { siege: arena.siegeSec ?? 120, unit, foeUnit: eUnit, sites: 0, keep: 0, others: 0, keepMakes: 0, othersMake: 0, volleys: 0, camp: 0, next: 0, champion: 0, yoursTroops: 0, theirsTroops: 0 };
  for (const s of arena.sites) {
    const type = SITE_TYPES[s.type];
    if (!type) continue;
    if (s.owner === PLAYER_OWNER) {
      const worth = siteDefence(s) * unit;
      const keep = s.id === arena.keepSite;
      out[keep ? 'keep' : 'others'] += s.troops * worth;
      out[keep ? 'keepMakes' : 'othersMake'] += type.growth * (player.growth ?? 1) * worth;
      out.sites += 1;
      out.yoursTroops += s.troops;
      if (s.type === 'tower') out.volleys += (s.volleyKills ?? type.volleyKills ?? 1) / (s.volleySec ?? type.volleySec) * player.atk * eUnit;
    } else if (s.owner === foe) {
      out[s.type === 'camp' ? 'camp' : 'next'] += s.troops * eUnit;
      out.theirsTroops += s.troops;
    }
  }
  // a Vendetta's Champion (PLAN-PHASE4 §4D): its troops at their power, like the camp's
  if (arena.champion) {
    out.champion = arena.champion.troops * (arena.champion.power ?? 1) * eUnit;
    out.theirsTroops += arena.champion.troops;
  }
  return out;
}

/**
 * Those parts weighed (FRONTIER.estimate).
 * @param {ReturnType<typeof defenseParts>} p
 * @param {string} [personality] the rival's
 * @returns {{ yours:number, theirs:number, ratio:number }}
 */
export function weighDefense(p, personality, cfg = FRONTIER.estimate) {
  const mine = (p.keep + p.keepMakes * cfg.makeSec) * cfg.keepWeight + p.others + p.othersMake * cfg.makeSec + p.volleys * p.siege * cfg.towerWeight;
  const yours = mine * p.unit ** (cfg.unitExp - 1) * Math.max(1, p.sites) ** cfg.siteExp;
  const theirs = (p.camp + p.next * cfg.haloWeight + p.champion) * p.foeUnit ** (cfg.foeExp - 1) * (cfg.rival[personality] ?? 1);
  return { yours, theirs, ratio: theirs > 0 ? yours / theirs : Infinity };
}

/**
 * The two sides of a built arena, weighed.
 * @returns {{ yours:number, theirs:number, ratio:number, yoursTroops:number, theirsTroops:number }}
 */
export function defenseStrengths(arena, player, enemy, cfg = FRONTIER.estimate) {
  const p = defenseParts(arena, player, enemy);
  return { ...weighDefense(p, enemy.personality, cfg), yoursTroops: p.yoursTroops, theirsTroops: p.theirsTroops };
}

/**
 * The chance a defense holds for a strength ratio and whoever commands it: 'inPerson' (the player), 'captain' (the Militia Captain) or a General of theirs.
 * @param {number} ratio yours / theirs
 * @param {'inPerson'|'captain'|{kind:string, grown:number}} [who='captain'] a General's kind, and their level from 0 (level 1) to 1 (the highest)
 * @returns {number} 0..1, clamped to FRONTIER.estimate.range
 */
export function defenseWinChance(ratio, who = 'captain', cfg = FRONTIER.estimate) {
  const [lo, hi] = cfg.range;
  if (!(ratio > 0)) return lo;
  if (ratio === Infinity) return hi;
  return Math.max(lo, Math.min(hi, 1 / (1 + Math.exp(-defenseLogit(ratio, who, cfg)))));
}

/** The same before the sigmoid, unclamped (what tools/raidAudit.mjs fits). */
export function defenseLogit(ratio, who, cfg = FRONTIER.estimate) {
  const general = typeof who === 'object';
  const [a, b, levels = 0] = cfg.fit[general ? 'general' : who];
  return a + (general ? levels * who.grown : 0) + b * Math.log(ratio * (general ? cfg.kinds[who.kind] ?? 1 : 1));
}

/** The card label for a win chance: the attack labels' bands (Easy >= 85%, Fair >= 60%, Hard >= 35%, else Deadly). */
export function defenseLabel(chance) {
  if (chance >= 0.85) return 'Easy';
  if (chance >= 0.6) return 'Fair';
  if (chance >= 0.35) return 'Hard';
  return 'Deadly';
}
