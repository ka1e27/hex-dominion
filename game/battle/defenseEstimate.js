// Fast odds for a defense battle on a BUILT defense arena (ARCHITECTURE §10.3, DESIGN §10.1): no simulation, a closed form
// over the arena's starting troops, the defenders' growth over the siege and the war band's camp. Pure. The defense twin of
// difficulty.js estimateDifficulty; meta/frontier.js estimateDefense builds the arena and wraps this for the UI.
//
//   yours  = sum over the player's sites of (troops + growth x horizon) x site defence (Walls included) x atk x def,
//            the keep weighted by keepWeight, plus an Arrow Tower's volleys over the siege (enemy troops it kills x their unit)
//   theirs = (camp troops + camp growth x siege x campGrowthWeight) x atk x def, plus the raider's settlements in the arena
//            at haloWeight
//   winChance = sigmoid(a + b ln(yours / theirs)) with (a, b) fitted per commander (FRONTIER.estimate.fit) by tools/balance.mjs
// The weights were chosen by log-loss over 11,268 defense battles (tools/balance.mjs --defense --dump, seeds 1-12, war bands x0.5
// to x1.8, three fortification sets): with today's values horizon 0, keep 1, tower 0.5, camp growth 1, halo 1.
import { SITE_TYPES } from '../config/battle.js';
import { FRONTIER } from '../config/frontier.js';
import { ownerStats, siteDefence, PLAYER_OWNER } from './combat.js';

/**
 * What a raid's two sides are made of, each in what it is worth in a fight (troops x attack x defence): what defenseStrengths weighs, and the tool that fits
 * its numbers on real raids (tools/raidAudit.mjs) weighs anew.
 * @param {object} arena a defense Arena (buildDefenseArena)
 * @param {object} player PlayerStats
 * @param {object} enemy EnemyStats of the war band
 * @returns {{ siege:number, keep:number, others:number, keepMakes:number, othersMake:number, volleys:number, camp:number, campMakes:number, next:number, nextMakes:number,
 *   champion:number, yoursTroops:number, theirsTroops:number }} `...makes`: what the sites make a second; `volleys`: what every tower's arrows kill a second
 */
export function defenseParts(arena, player, enemy) {
  const foe = arena.enemyFaction;
  const eStats = ownerStats(foe, player, foe, enemy);
  const unit = player.atk * player.def;
  const eUnit = eStats.atk * eStats.def;
  const out = { siege: arena.siegeSec ?? 120, keep: 0, others: 0, keepMakes: 0, othersMake: 0, volleys: 0, camp: 0, campMakes: 0, next: 0, nextMakes: 0, champion: 0, yoursTroops: 0, theirsTroops: 0 };
  for (const s of arena.sites) {
    const type = SITE_TYPES[s.type];
    if (!type) continue;
    if (s.owner === PLAYER_OWNER) {
      const worth = siteDefence(s) * unit;
      const keep = s.id === arena.keepSite;
      out[keep ? 'keep' : 'others'] += s.troops * worth;
      out[keep ? 'keepMakes' : 'othersMake'] += type.growth * (player.growth ?? 1) * worth;
      out.yoursTroops += s.troops;
      if (s.type === 'tower') out.volleys += (s.volleyKills ?? type.volleyKills ?? 1) / (s.volleySec ?? type.volleySec) * player.atk * eUnit;
    } else if (s.owner === foe) {
      const camp = s.type === 'camp';
      out[camp ? 'camp' : 'next'] += s.troops * eUnit;
      out[camp ? 'campMakes' : 'nextMakes'] += type.growth * (eStats.growth ?? 1) * eUnit;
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
 * The same, weighed (FRONTIER.estimate).
 * @returns {{ yours:number, theirs:number, ratio:number, yoursTroops:number, theirsTroops:number }}
 */
export function defenseStrengths(arena, player, enemy, cfg = FRONTIER.estimate) {
  const p = defenseParts(arena, player, enemy);
  const yours = p.keep * cfg.keepWeight + p.others + p.volleys * p.siege * cfg.towerWeight;
  const theirs = p.camp + p.campMakes * p.siege * cfg.campGrowthWeight + (p.next + p.nextMakes * p.siege * cfg.campGrowthWeight) * cfg.haloWeight + p.champion;
  return { yours, theirs, ratio: theirs > 0 ? yours / theirs : Infinity, yoursTroops: p.yoursTroops, theirsTroops: p.theirsTroops };
}

/**
 * The chance a defense holds for a strength ratio and a commander: 'inPerson' (the player defends it), 'captain', 'stalwart'
 * (and the other steward styles, which share the stalwart curve until they are measured).
 * @param {number} ratio yours / theirs
 * @param {string} [who='captain']
 * @returns {number} 0..1, clamped to FRONTIER.estimate.range
 */
export function defenseWinChance(ratio, who = 'captain') {
  const cfg = FRONTIER.estimate;
  const [lo, hi] = cfg.range;
  if (!(ratio > 0)) return lo;
  if (ratio === Infinity) return hi;
  const [a, k] = cfg.fit[who] || cfg.fit.stalwart;
  const p = 1 / (1 + Math.exp(-(a + k * Math.log(ratio))));
  return Math.max(lo, Math.min(hi, p));
}

/** The card label for a win chance: the attack labels' bands (Easy >= 85%, Fair >= 60%, Hard >= 35%, else Deadly). */
export function defenseLabel(chance) {
  if (chance >= 0.85) return 'Easy';
  if (chance >= 0.6) return 'Fair';
  if (chance >= 0.35) return 'Hard';
  return 'Deadly';
}
