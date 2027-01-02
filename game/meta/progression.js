// Battle-stat derivation, conquest, the difficulty readout and dynasty
// prestige (DESIGN §3.3, §4.6, §5.3, §5.4; ARCHITECTURE §5, §6). Pure: no
// DOM, no Date.now, no Math.random, no storage globals.

import { PLAYER_BASE, DYNASTY, ECONOMY, DIFFICULTY, PEAKS, SMALLER_ARMY } from '../config/meta.js';
import { ENEMY_SCALING, BATTLE, SITE_TYPES, STRIKE_BACK } from '../config/battle.js';
import { RIVAL_MOVES } from '../config/rivalMoves.js';
import { PLAYER_FACTION, resetRegions } from './state.js';
import { UPGRADES, POWER_IDS, levelOf, upgradeCost } from './upgrades.js';
import { perkMultipliers, perkAccumulate } from './perks.js';
import { bounty } from './economy.js';
import { worksBattleEffects, worksScoutedFree, NO_WORKS_EFFECTS } from './worksEffects.js'; // the leaf: works.js imports this file
import { hexDistance } from '../core/hex.js';
import { hash32 } from '../core/rng.js';
import { canBuildArena, arenaBlockedReason } from '../battle/arena.js';
import { sabotageTroopMult, clearRegionIntel, isScouted } from './intelState.js'; // the dependency-free leaf: intel.js imports this file
import { unrestTroopMult, clearRegionUnrest } from './unrestState.js'; // PLAN-PHASE11b: the leaf (unrest.js imports this file)
import { occupationOf, retake, ensureFrontier, defaultFrontier } from './frontierState.js'; // the Living Frontier's leaf: frontier.js imports this file
import { fortEffects } from './fortsEffects.js';
import { FRONTIER } from '../config/frontier.js';
import { RENOWN } from '../config/renown.js';
import { GENERALS } from '../config/generals.js';
import { generalById, commanderEffects, recruitChampion, ensureGenerals, generalPart, knowsFoe } from './generalsState.js';
import { assign } from './generals.js';
import { rivalsFor, archipelagoFor } from './rivals.js';
import { earnRenown, defaultRenown } from './renownState.js';
import { typeBountyMult, typeRewards, ensureBoons, defaultBoons, monasteryScoutsFree } from './featuresState.js';
import { plagueMult, defaultWorldEvents } from './eventsState.js';
import { FEATURES } from '../config/features.js';
import { deedBonuses, everToppled, recordDeed } from './deeds.js';
import { projectedStreakMultiplier, onStreakConquest, defaultStreak } from './streak.js';
import { addGrudge, trophyBonus, defaultGrudges, defaultTrophies } from './grudges.js';
import { defaultBounties } from './bountiesState.js';
import { edictMods, defaultEdict, isEdictId } from './edicts.js'; // the leaf (PLAN-PHASE5): Edicts, Challenges and Legacy, one modifier source
import { ensureLegacy, legacyPointsForFounding, cleanChallenges, buyLegacy } from './legacy.js';
import { CHALLENGES } from '../config/edicts.js';
import { boonMods, boonSimStats, defaultBoons2, defaultRelics } from './boonsState.js'; // the leaf (PLAN-PHASE7): Boons and Relics, one modifier source
import { offerBoons, titheOnConquest, winBringsBoon, draftSourceOf } from './boons.js';
import { claimRelic, syncRelics } from './relics.js';
import { quayTile, hasSeafront } from '../world/archipelago.js';
import { ARCHIPELAGO, HARBOUR, SEA_FACTION } from '../config/sea.js';
import { THRONE } from '../config/crown.js';
import { onThroneToppled, clearAscension, crownOfAgesAvailable, noteReign } from './crown.js'; // PLAN-PHASE13
import { crownRivals } from '../world/crown.js';
import { startTroops } from '../battle/garrison.js';
import { cardOf, armyPower, regionStrength, placeFactor } from './cardOdds.js';
import { cleanAscensionChoice } from './ascension.js';
import { rememberOwner } from './timelineState.js';

/** The roster for a new dynasty: every General keeps level, XP and skills; where they last fought is forgotten. */
function carryGenerals(state) {
  const g = structuredClone(ensureGenerals(state));
  for (const x of g.roster) x.regionId = null;
  return g;
}

// --- Player --------------------------------------------------------------

/** The attack won from `faction` (the Kingbreaker deed, its Trophies: PLAN-PHASE4 §4C, §4D), in every battle against it: attacks here, raids and Duels in frontier.js againstRaiders. */
export function foeAttackMult(state, faction) {
  return (deedBonuses(state).attackVs[faction] ?? 1) * trophyBonus(state, faction);
}

/**
 * @param {import('./state.js').GameState} state
 * @param {import('../world/generate.js').World} world
 * @param {number} [targetRegionId] the region about to be fought over: the Works of the owned regions next to it (Region
 *   Works, DESIGN §5.8) join the army. Leave it out for a stat block that belongs to no particular battle.
 * @param {{ commander?: object|string|null }} [opts] the General commanding this battle (DESIGN §10.11): a General or its id. Its
 *   passive (with level and skills) is folded in and its ability is set on `ability`; none (the Militia Captain) adds nothing.
 * @returns {import('../battle/sim.js').PlayerStats}
 */
export function playerBattleStats(state, world, targetRegionId, opts = {}) {
  const perks = perkMultipliers(state, world);
  const em = edictMods(state); // PLAN-PHASE5: the Edict, the Challenges and the Legacy nodes
  const general = opts && opts.commander && !em.forceCaptain ? generalById(state, opts.commander) : null; // Lone Banner: the Militia Captain
  const dragonscale = state.boons && state.boons.dragonscale ? 1 + em.dragonscaleAtk : 1; // Age of Dragons: Dragonscale +10% attack
  const cmd = commanderEffects(general);
  const works = targetRegionId == null ? NO_WORKS_EFFECTS : worksBattleEffects(state, world, targetRegionId);
  const starAtkDef = 1 + state.dynasty.stars * DYNASTY.atkDefPerStar;
  const mult = (id) => 1 + levelOf(state, id) * UPGRADES[id].magnitude;
  const deeds = deedBonuses(state); // Phase 4: the settlement defence here, the attack against the target's owner in foeAttackMult
  const foe = targetRegionId == null ? null : targetFaction(state, world, targetRegionId);
  const led = { atk: foe == null ? 1 : cmd.attackMult * (knowsFoe(general, foe) ? 1 + GENERALS.knows.attack : 1), growth: cmd.growthMult }; // the Champion's passive, and who knows this rival: in an attack, never in a defense
  if (cmd.seaGrowthMult > 1 && targetRegionId != null && hasSeafront(world, targetRegionId)) led.growth *= cmd.seaGrowthMult; // the Admiral's: where the sea is

  const powers = {};
  for (const id of POWER_IDS) powers[id] = levelOf(state, id);

  let ability = cmd.ability;
  if (ability && em.noAbility) ability = null;
  else if (ability && em.abilityUses > 1) ability = { ...ability, uses: em.abilityUses }; // Warrior Kings: twice per battle

  const bm = boonMods(state); // PLAN-PHASE7: Boons and Relics (Blood Price's attack, the Dragon Banner's and Martyr's Crown's camp)
  const out = {
    atk: PLAYER_BASE.atk * mult('steel') * perks.atk * starAtkDef * (foe == null ? 1 : foeAttackMult(state, foe)) * led.atk * em.atkMult * dragonscale * bm.atkMult,
    def: PLAYER_BASE.def * mult('armour') * perks.def * starAtkDef,
    growth: PLAYER_BASE.growth * mult('recruitment') * perks.growth * led.growth,
    speed: PLAYER_BASE.speed * mult('logistics') * perks.speed * works.speedMult * cmd.speedMult * em.speedMult, // Swift Banners
    campTroops: (PLAYER_BASE.campTroops + levelOf(state, 'muster') * UPGRADES.muster.magnitude + works.campTroops) * cmd.campTroopsMult * em.campTroopsMult * bm.campTroopsMult, // Veteran Camp; the Dragon Banner x2
    garrisonShare: PLAYER_BASE.garrisonShare,
    capBonus: PLAYER_BASE.capBonus,
    cooldownMult: perks.cooldownMult * works.cooldownMult * cmd.cooldownMult * em.powerCooldownMult, // Warrior Kings +50%, Warlord -15%
    garrisonMult: cmd.garrisonMult * deeds.defenceMult, // the commander's passive (Marshal) x the Warden deed: the player's garrisons defend x this
    reclaim: cmd.reclaim,                 // the Gravewarden's passive (PLAN-PHASE6, battle/fallen.js): share of attackers' dead joining your settlement
    ability,                              // the commander's active (battle/abilities.js; `uses` > 1 under Warrior Kings), null with no General
    commander: general ? general.id : null,
    campVolleyLevel: works.campVolleyLevel, // Watchtowers next door: the War Camp looses arrows like a tower (CAMP_VOLLEY)
    campGrowthMult: works.campGrowthMult,       // Barracks next door: the War Camp's troops-per-second x this
    supplyIntervalMult: works.supplyIntervalMult, // Stables next door: supply lines fire this much sooner (x the interval)
    fieldStrengthMult: works.fieldStrengthMult,   // Stables next door: squads clash in the open this much stronger (the charge)
    powers,
  };
  if (general) out.led = led; // what of the attack and the growth is the commander's: another one sent in takes it along (generals.js assign)
  if (em.noPowers) out.powersBlocked = 'ironWill'; // Iron Will: battle/powers.js refuses every power
  if (cmd.laneShield) out.laneShield = true;                 // the Admiral's passive (PLAN-PHASE12, battle/boons.js towerIgnores)
  if (cmd.laneSpeedMult > 1) out.laneSpeedMult = cmd.laneSpeedMult; // the Admiral's laneFast skill (battle/boons.js marchBoonMult)
  let sim = boonSimStats(state); // PLAN-PHASE7: the Boons and Relics that change how the sim plays (battle/boons.js); absent with none
  // Harbour Chain (PLAN-PHASE12): lane squads +harbourChainStep per harbour the player holds on the map, up to harbourChainMax
  if (bm.harbourChainStep > 0 && world && world.archipelago) {
    const held = world.archipelago.harbours.filter((id) => state.owner[world.settlements[id].region] === PLAYER_FACTION).length;
    const k = 1 + Math.min(bm.harbourChainMax, bm.harbourChainStep * held);
    if (k > 1) sim = { ...(sim || {}), laneSpeedMult: k };
  }
  if (sim) out.boons = sim;
  return out;
}

/** The rival faction a battle for `regionId` is fought against: its occupier, else its owner; null for the player's own region. */
function targetFaction(state, world, regionId) {
  const occ = occupationOf(state, regionId);
  if (occ) return occ.by;
  const owner = state.owner[regionId];
  if (owner == null || owner === PLAYER_FACTION) return null;
  return owner;
}

/** The realm with `share` of its army's levels (PLAN-PHASE27 27E), for playerBattleStats, enemyBattleStats and difficulty: a power that is known stays known. The realm itself is not touched. */
export function withShare(state, share) {
  if (!(share > 0 && share < 1)) return state;
  const upgrades = { ...state.upgrades };
  for (const id of SMALLER_ARMY.levels) if (upgrades[id] > 0) upgrades[id] = Math.max(1, Math.round(upgrades[id] * share));
  return { ...state, upgrades };
}

/**
 * "Lead a smaller army" (PLAN-PHASE27 27E): what an attack on a region far outmatched would be with as much of the army as makes a Fair fight of it, or null where
 * that is not to be had: the region is no Easy one or yields, a win would pay no more (one of the player's own, a challenge), the Fallen hold it, or even a handful would win easily.
 * @returns {{ share: number, difficulty: object }|null}
 */
export function smallerArmy(state, world, regionId, opts = {}, full = difficulty(state, world, regionId, opts)) {
  if (state.challenge || full.surrender || full.label !== 'Easy' || full.ratio < SMALLER_ARMY.from || SMALLER_ARMY.never.includes(world.factions[state.owner[regionId]]?.personality) || oddsBounty(state, regionId, 'Fair') <= 1) return null;
  const at = (n) => { const share = SMALLER_ARMY.step ** n; return { share, difficulty: difficulty(withShare(state, share), world, regionId, opts) }; };
  let lo = 0, hi = SMALLER_ARMY.steps, best = at(hi);
  if (best.difficulty.label !== 'Fair' && best.difficulty.ratio > SMALLER_ARMY.ratio) return null;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1, x = at(mid);
    if (x.difficulty.ratio <= SMALLER_ARMY.ratio) { hi = mid; best = x; } else lo = mid;
  }
  return best.difficulty.label === 'Fair' ? best : null;
}

const LABELS = ['Easy', 'Fair', 'Hard', 'Deadly'];
/**
 * Another commander for a running battle (generals.js assign). An attack that is easier with them pays as such: the bounty and the Boon go by the odds it was begun at, and one
 * begun under the Captain and handed to the General it was easy for paid double. Nothing that was bought meanwhile counts, only the change of hands. MUTATES the run.
 */
export function sendCommander(run, generalId, state, world) {
  const army = withShare(state, run.share); // the part of it that is here
  const rank = () => LABELS.indexOf(difficulty(army, world, run.regionId, { commander: run.commander }).label);
  const before = run.kind === 'attack' && run.labelAtAttack ? rank() : null;
  assign(run, generalId, army, world, playerBattleStats);
  if (before == null) return;
  const now = rank();
  if (now < before && now < LABELS.indexOf(run.labelAtAttack)) run.labelAtAttack = LABELS[now];
}

// --- Enemy -----------------------------------------------------------------

const ladderCache = new WeakMap();
/**
 * Every region beyond the start gets a place on ONE difficulty ladder: sorted by tier (ties broken
 * by a hash of the world seed), evenly spaced from 0 (easiest) to 1 (hardest). Because the ladder is
 * spread over ranks, not tiers, a four-ring and a seven-ring world end equally hard, a world with six
 * first-ring regions does not hand out six trivial conquests, and every conquest is one small, regular
 * step up: no plateaus of similar regions that all flip at once, no cliff at the last few.
 */
function ladderPosition(world, region) {
  let map = ladderCache.get(world);
  if (!map) {
    const ranked = world.regions.filter((r) => r.tier >= 1)
      .map((r) => ({ id: r.id, tier: r.tier, h: hash32(world.seed, 'ladder', r.id) }))
      .sort((a, b) => a.tier - b.tier || a.h - b.h);
    map = new Map(ranked.map((r, i) => [r.id, ranked.length > 1 ? i / (ranked.length - 1) : 0]));
    ladderCache.set(world, map);
  }
  return map.get(region.id) ?? 0;
}

/**
 * How deep a region sits, as a fractional tier: the start region is 0; every other region is spread
 * evenly from 1 (the easiest, always a first-ring region: the tutorial fight) to the deepest rung of
 * ENEMY_SCALING.atkDefByTier by ladder rank.
 * @returns {number}
 */
export function enemyDepth(world, region) {
  const tier = Math.max(0, region.tier);
  if (tier <= 0) return 0;
  // PLAN-PHASE9: a challenge's small continent climbs a shorter ladder (world.ladderSpan, set by meta/challenges.js challengeWorld)
  const span = Number.isFinite(world.ladderSpan) ? world.ladderSpan : ENEMY_SCALING.atkDefByTier.length - 2;
  // the curve shapes the realm's ladder (PLAN-PHASE11); a challenge's short ladder stays evenly spaced, as Phase 9 tuned it
  const curve = Number.isFinite(world.ladderSpan) ? 1 : ENEMY_SCALING.ladderCurve;
  if (region.throne && THRONE.topRung) return 1 + span; // PLAN-PHASE13: the Throne of Ages is the top rung, wherever it sits
  return 1 + span * Math.pow(ladderPosition(world, region), curve);
}

/** Table lookup with linear interpolation between tiers (tier may be fractional). */
function tableAt(table, x) {
  const i = Math.max(0, Math.min(table.length - 1, x));
  const lo = Math.floor(i);
  const hi = Math.min(table.length - 1, lo + 1);
  return table[lo] + (table[hi] - table[lo]) * (i - lo);
}

/**
 * Holy Ground (DESIGN §10.13) takes the powers away, which late in a realm are most of an army's worth. Its garrisons and caps shrink by what the powers
 * count for there (FEATURES.holy.powers: every unlocked one its weight, a little more per level past the first), so the fight plays differently without
 * walling the campaign: FEATURES.holy.garrison / (1 + powerBonusPerUnlocked x those units), never below FEATURES.holy.floor. A rule of the fight, not the
 * card's estimate (cardOdds.js), which is fitted to fights and moves.
 */
function holyGarrisonMult(state) {
  const cfg = FEATURES.holy.powers;
  let units = 0;
  for (const id of Object.keys(cfg.powerWeight)) { const level = levelOf(state, id); if (level > 0) units += cfg.powerWeight[id] * (1 + cfg.powerLevelWeight * (level - 1)); }
  return Math.max(FEATURES.holy.floor, FEATURES.holy.garrison / (1 + cfg.powerBonusPerUnlocked * units));
}

/**
 * True once the player holds `factionId`'s capital region (DESIGN §3.3
 * decapitation: -30% strength to the rest of that faction's regions).
 */
function isDecapitated(state, world, factionId) {
  const faction = world.factions[factionId];
  if (!faction || faction.capitalRegion == null || faction.capitalRegion < 0) return false;
  return state.owner[faction.capitalRegion] === PLAYER_FACTION;
}

/**
 * @param {import('../world/generate.js').World} world
 * @param {import('./state.js').GameState} state
 * @param {number} regionId
 * @returns {import('../battle/sim.js').EnemyStats}
 */
export function enemyBattleStats(world, state, regionId) {
  const enemy = ownBattleStats(world, state, regionId);
  const gathered = gatheredMult(world, state, regionId);
  return gathered > 1 ? { ...enemy, troopMult: enemy.troopMult * gathered, capMult: enemy.capMult * gathered, gathered } : enemy;
}

/**
 * A peak of the continent gathers against a great army (PEAKS.gather, PLAN-PHASE25 25D): how many times its troops, garrisons and caps alike, it holds; 1 for every
 * other region. By the army as the Militia Captain would lead it, so that the numbers on the map stand still while a General is chosen, and by the region as it is
 * untouched, so that what thins it (Sabotage, Unrest, a Plague, a fallen capital) is not made up for. Not for what was yours, nor on a challenge's continent, whose times are compared; nor the
 * Throne of Ages, whose battle has its own size (config/crown.js) and grew from some 8 minutes to 30.
 */
function gatheredMult(world, state, regionId) {
  const region = world.regions[regionId];
  if (!isPeak(region) || region.throne || occupationOf(state, regionId) || Number.isFinite(world.ladderSpan)) return 1;
  const cfg = PEAKS.gather;
  const enemy = ownBattleStats(world, state, regionId, { untouched: true });
  const card = cardOf(enemy.personality);
  const foe = regionParts(world, region, enemy);
  const power = armyPower(armyParts(state, world, region, playerBattleStats(state, world, regionId)), foe, card);
  const ratio = power / (regionStrength(foe, card) / placeOf(state, world, region, enemy, card));
  return Math.max(1, Math.min(cfg.most, ratio / (enemy.personality === 'passive' ? cfg.aboveFreeFolk : cfg.above)));
}

/** The region's own numbers, before a peak gathers; `untouched`: as if nothing had thinned or swollen its garrisons. */
function ownBattleStats(world, state, regionId, { untouched = false } = {}) {
  const region = world.regions[regionId];
  // An occupied region (DESIGN §10.2) is held by its occupier: that faction's personality fights for it, on the region's own rung.
  const occ = occupationOf(state, regionId);
  const factionId = occ ? occ.by : region.faction;
  const faction = world.factions[factionId] || world.factions[region.faction];
  const tier = Math.max(0, region.tier);

  const decapitated = isDecapitated(state, world, factionId);
  const done = Math.max(0, state.dynasty.level - 1); // dynasties completed
  const dynastyMult = done === 0 ? 1 : DYNASTY.enemyMultFirst * Math.pow(DYNASTY.enemyMultPerDynasty, done - 1);

  // Depth: the tutorial ring keeps its plain tier; every other region's DEPTH is its place on the
  // world's difficulty ladder (ladderPosition), a fractional tier from 2 to the deepest one in the
  // scaling table. Troops, regrowth and per-troop attack/defence all scale with depth, so one
  // conquest is always one small step up instead of a wall at every tier boundary.
  const atkDefTable = ENEMY_SCALING.atkDefByTier;
  const depth = enemyDepth(world, region);

  let troopMult = ENEMY_SCALING.troopAtDepth1 * Math.pow(ENEMY_SCALING.troopPerTier, depth - 1) * dynastyMult;
  if (faction.personality === 'passive') troopMult *= ENEMY_SCALING.freeFolkTroopMult;
  if (region.isCapital) troopMult *= ENEMY_SCALING.capitalMult;
  const cutMult = untouched ? 1 : (decapitated ? ENEMY_SCALING.decapitationMult : 1)
    * plagueMult(state, factionId); // a Plague on the faction (DESIGN §10.13): -20% for a while
  troopMult *= cutMult;
  const sabotaged = untouched ? 1 : sabotageTroopMult(state, regionId); // DESIGN §5.7: 1, 0.85, 0.70, garrisons and caps alike (PLAN-PHASE22 22B); growth, atk and def stay
  troopMult *= sabotaged;
  const unrest = untouched ? 1 : unrestTroopMult(state, regionId); // Unrest (PLAN-PHASE11b): a walled frontier region thins, down to -30%
  troopMult *= unrest;
  const holy = region.twist === 'holy' ? holyGarrisonMult(state) : 1; // Holy Ground: no powers, garrisons smaller in proportion
  troopMult *= holy;
  const em = edictMods(state);
  const swollen = untouched ? 1 : em.enemyGarrisonMult;
  troopMult *= swollen; // Open Roads +10%, the Overrun Challenge x1.4 (PLAN-PHASE5)

  const growth = Math.pow(ENEMY_SCALING.growthPerTier, depth)
    * (faction.personality === 'passive' ? BATTLE.freeFolkGrowthMult : 1);

  // Settlement caps (DESIGN §4.6): deeper regions hold more, capitals a little more, Free Folk less. The arena
  // stamps this on every enemy-side site (neutral Free Folk hamlets in a rival region get freeFolkCapMult).
  const capMult = Math.pow(ENEMY_SCALING.capPerDepth, Math.max(0, depth - 1)) * dynastyMult
    * (region.isCapital ? ENEMY_SCALING.capitalCapMult : 1)
    * (faction.personality === 'passive' ? ENEMY_SCALING.freeFolkCapMult : 1)
    * holy // Holy Ground: smaller garrisons and caps
    * sabotaged // a deep garrison starts full (battle/garrison.js): what cuts it has to cut what its settlement holds
    * unrest; // Unrest thins the caps too

  const graceTable = ENEMY_SCALING.graceSecByTier;
  const graceSec = Math.max(ENEMY_SCALING.graceFloorSec, graceTable[Math.min(tier, graceTable.length - 1)]
    * (region.isCapital ? ENEMY_SCALING.capitalGraceMult : 1));

  const thinkTable = ENEMY_SCALING.thinkSecByTier;
  const thinkSec = thinkTable[Math.min(tier, thinkTable.length - 1)];

  // Gentle factions' garrisons are worth less per troop than a rival AI's at equal size (the bot
  // measured it), so they hit/hold a little harder from tier 2 on to keep the difficulty curve
  // continuous across the Free Folk -> rival border (the tier-1 ring stays untouched).
  const personalityStat = tier >= 2 ? (ENEMY_SCALING.personalityStat[faction.personality] ?? 1) : 1;
  // Every region is a little stronger or weaker than its tier says (deterministic per world), so
  // regions of one tier do not all flip from Hard to Fair on the same purchase.
  // (Not in the tutorial ring: tier 1 stays tight so the first battle reads the same on every seed.)
  const jitterAmp = tier >= 2 ? ENEMY_SCALING.regionJitter : 0;
  const jitter = 1 + jitterAmp * ((2 * hash32(world.seed, 'strength', regionId)) / 4294967296 - 1);
  const atkDef = tableAt(atkDefTable, depth) * personalityStat * jitter
    * (region.isCapital ? ENEMY_SCALING.capitalStat : 1); // the throne rooms are the finale

  return {
    atk: atkDef,
    def: atkDef,
    growth,
    speed: em.enemySpeedMult, // The Last Age (Ascension 10): +10%
    troopMult,
    startMult: cutMult * swollen, // the part of troopMult that changes its garrisons and not their caps (battle/garrison.js)
    capMult,
    thinkSec,
    graceSec,
    personality: faction.personality,
    ...(RIVAL_MOVES.byPersonality[faction.personality] && tier >= RIVAL_MOVES.fromTier && region.type !== 'dragon' ? { move: RIVAL_MOVES.byPersonality[faction.personality], ...(region.isCapital ? { moveEvery: RIVAL_MOVES.capitalEvery } : {}) } : {}), // PLAN-PHASE25: battle/rivalMoves.js
    ...(faction.personality === 'passive' && tier >= STRIKE_BACK.fromTier ? { strikesBack: true } : {}), // PLAN-PHASE23: battle/strikeBack.js
    factionId,
    // PLAN-PHASE5, read by battle/arena.js: Merchant Princes' towers and forts, Kingmaker's capital Gates, Age of Dragons' Dragon
    fortTroopMult: em.enemyFortTroopMult,
    gateTroopMult: (region.isCapital ? em.capitalGateTroopMult : 1) * em.gateTroopMult, // Kingmaker; Iron Gates (Ascension 3)
    dragonHpMult: em.dragonHpMult,
    keepTroopMult: boonMods(state).enemyKeepTroopMult, // Kingslayer (PLAN-PHASE7): the keep's starting garrison (arena.js)
    // PLAN-PHASE13 (Ascension): the Usurper's health, the hazards' interval (the Throne's borrowing, the Rising, the Tide)
    throneHpMult: em.throneHpMult,
    hazardIntervalMult: em.hazardIntervalMult,
  };
}

// --- Map state ---------------------------------------------------------------

/**
 * @param {import('./state.js').GameState} state
 * @param {import('../world/generate.js').World} world
 * @returns {number[]} region ids not owned by the player, adjacent to one that is
 */
export function frontier(state, world) {
  const owned = (id) => state.owner[id] === PLAYER_FACTION;
  const out = [];
  for (const region of world.regions) {
    if (owned(region.id)) continue;
    if (region.neighbors.some(owned)) out.push(region.id);
  }
  return out;
}

/**
 * Can the player attack this region right now? False when it is the player's own, or when no arena can be built for it:
 * the border it shares with the player's land is mountains and no passable strip of at most BATTLE.corridorMaxTiles tiles
 * leads round them (arena.js canBuildArena). The region card shows "No passable border: conquer a neighbour first" for a
 * frontier region that fails this, instead of Attack.
 * @param {import('./state.js').GameState} state
 * @param {import('../world/generate.js').World} world
 * @param {number} regionId
 * @returns {boolean}
 */
export function attackable(state, world, regionId) {
  return state.owner[regionId] !== PLAYER_FACTION && canBuildArena(world, state.owner, regionId);
}

/**
 * Why a region cannot be attacked, or null when it can: 'owned' | 'not-adjacent' | 'no-passable-border' | 'no-region'.
 * @returns {string|null}
 */
export function attackBlocker(state, world, regionId) {
  return arenaBlockedReason(world, state.owner, regionId);
}

/**
 * `frontier()` without the regions whose border is only mountains (see `attackable`): the ones the player can actually attack.
 * @param {import('./state.js').GameState} state
 * @param {import('../world/generate.js').World} world
 * @returns {number[]}
 */
export function attackableFrontier(state, world) {
  return frontier(state, world).filter((id) => canBuildArena(world, state.owner, id));
}

/**
 * @param {import('./state.js').GameState} state
 * @param {import('../world/generate.js').World} world
 * @returns {boolean[]} per region id: owned, or adjacent to an owned region
 */
export function revealed(state, world) {
  const owned = world.regions.map((r) => state.owner[r.id] === PLAYER_FACTION);
  return world.regions.map((region) => owned[region.id] || region.neighbors.some((n) => owned[n]));
}

/**
 * The gold `conquer` pays for this region right now: the conquest bounty, or, for an occupied region of yours (DESIGN 10.2), the retake share of it
 * (it was the player's already). The ONE place the payout is computed: the region card and the results card read it too.
 * @param {string|null} [label] what the card says of an attack now, or said when it began: worse odds pay more (oddsBounty). None for a surrender.
 */
export function conquestBounty(state, world, regionId, label = null) {
  const occupied = occupationOf(state, regionId) !== null;
  // a Gold Mine pays x3, a Bandit Hold x2 the first time it is taken (DESIGN §10.13)
  // x the Conquest Streak the win would make (PLAN-PHASE4 §4B: gold only; the card shows what the next win pays)
  // PLAN-PHASE5: Merchant Princes x2 (not a retake: that was already the player's), Age of Dragons' Lair rewards x2
  const em = edictMods(state);
  const region = world.regions[regionId];
  const edict = occupied ? 1 : em.bountyMult * (region && region.type === 'dragon' ? em.dragonRewardMult : 1)
    * boonMods(state).bountyMult; // Fortune Favours x1.5 (PLAN-PHASE7)
  return bounty(state, world, regionId) * (occupied ? FRONTIER.reward.retakeBountyShare : typeBountyMult(region))
    * projectedStreakMultiplier(state) * edict * oddsBounty(state, regionId, label);
}

/** What a win against these odds pays, x the bounty (PLAN-PHASE24 24F): 1 for an Easy one, and for a retake (it was the player's already). */
export const oddsBounty = (state, regionId, label) => (occupationOf(state, regionId) !== null ? 1 : ECONOMY.oddsBounty[label] ?? 1);

/**
 * Whether winning this region now pays crowns: a region keeps the crowns it was first won with (crowns.js awardCrowns pays nothing when the region
 * already has some), so a retaken region that holds crowns earns none again.
 */
export function crownsPayable(state, regionId) {
  return !(Array.isArray(state.crowns) && state.crowns[regionId]);
}

/**
 * Flips a region to the player, pays its bounty and updates conquest stats.
 * Does NOT touch battlesWon/battlesLost/surrenders/settlementsTaken/troopsSent
 * — those are per-battle counters the integration layer owns, since this
 * function is also the one called for an instant surrender (DESIGN §5.3),
 * which never runs a battle at all.
 * @param {import('./state.js').GameState} state
 * @param {import('../world/generate.js').World} world
 * @param {number} regionId
 * @param {number} now
 * @returns {{ bounty: number, perk: string, decapitated?: true }}
 */
export function conquer(state, world, regionId, now, opts = {}) {
  const region = world.regions[regionId];
  const occupied = occupationOf(state, regionId) !== null;
  const share = opts && Number.isFinite(opts.bountyShare) ? Math.max(0, opts.bountyShare) : 1; // Quick Conquest pays part (PLAN-PHASE5 §5D)
  const gold = conquestBounty(state, world, regionId, opts.labelAtAttack) * share; // a retake pays its share (DESIGN §10.2)
  const loser = state.owner[regionId];
  // PLAN-PHASE7: a conquest won IN BATTLE (opts.viaBattle; not a surrender, not Quick Conquest) drafts Boons once they are unlocked
  // (asked before the region flips: the tutorial win never drafts). An old save's Relics are placed before this region is taken.
  // ... and only when the win counts (meta/boons.js winBringsBoon: Fair or harder at attack time, typed regions, capitals). `opts.labelAtAttack`
  // is the card's label when the attack began (BattleRun.labelAtAttack); without it, the card's label now (before the region flips).
  const draftBoons = !!(opts && opts.viaBattle) && winBringsBoon(state, world, regionId, opts.labelAtAttack || difficulty(state, world, regionId).label);
  syncRelics(state, world);

  rememberOwner(state, world, regionId, PLAYER_FACTION, now); // "Watch your conquest" (meta/timelineState.js)
  state.owner[regionId] = PLAYER_FACTION;
  state.conqueredAt[regionId] = now;
  clearRegionUnrest(state, regionId);
  clearRegionIntel(state, regionId); // a conquered region forgets what was scouted or sabotaged (DESIGN §5.7)
  state.gold += gold;
  state.stats.goldEarned += gold;
  if (!occupied) state.stats.regionsConquered += 1;
  // Taking a region from a rival provokes it (a defensive faction raids mostly after you take one of theirs, DESIGN §10.1)
  if (loser > 1) {
    const f = ensureFrontier(state);
    f.provoked[loser] = f.activeSec;
  }

  const result = { bounty: gold, perk: region.perk };
  if (region.isCapital) result.decapitated = true;
  result.streak = onStreakConquest(state); // PLAN-PHASE4 §4B: { count, mult } (the gold above already carries the mult)
  // a rival leader's Grudge (PLAN-PHASE4 §4D): +12 for a region, +40 for the capital
  if (loser > 1) {
    const g = addGrudge(state, loser, region.isCapital && region.faction === loser ? 'capital' : 'region', now);
    if (g) result.grudge = { faction: loser, value: g.value, crossed: g.crossed };
  }
  // Deeds (PLAN-PHASE4 §4C): regions conquered (not retakes), a Dragon slain, a rival capital toppled
  if (!occupied) recordDeed(state, 'conquer', 1);
  if (!occupied && region.type === 'dragon') recordDeed(state, 'dragon', 1);
  if (region.isCapital && !occupied && loser > 1) recordDeed(state, `capital:${region.faction}`, 1);
  // Toppling a rival capital (not a retake of one) recruits its faction's champion and pays Renown (DESIGN §10.11, §10.12)
  // A region type's Renown (Monastery 3, Bandit Hold 2, Ruins 5, the Dragon 10 and Dragonscale; DESIGN §10.13), once
  const rewards = typeRewards(region);
  if (rewards && !occupied) {
    const dragonMult = region.type === 'dragon' ? edictMods(state).dragonRewardMult : 1; // Age of Dragons: Dragon rewards x2
    result.renown = (result.renown || 0) + earnRenown(state, (rewards.renown || 0) * dragonMult, 'feature');
    if (region.type === 'dragon') { ensureBoons(state).dragonscale = true; result.dragonscale = true; }
    result.type = region.type;
  }
  if (region.isCapital && !occupied && loser > 1) {
    const champion = recruitChampion(state, region.faction);
    if (champion) result.recruited = champion.id;
    result.renown = (result.renown || 0) + earnRenown(state, RENOWN.earn.capital, 'capital');
  }
  // Long Winter (PLAN-PHASE5 §5A): +Renown for every Blizzard region won (not a retake)
  const winter = edictMods(state).blizzardRenown;
  if (winter > 0 && region.twist === 'blizzard' && !occupied) result.renown = (result.renown || 0) + earnRenown(state, winter, 'feature');
  if (occupied) {
    const back = retake(state, world, regionId, now); // restores prosperity, fortifications, Works and a thin militia
    result.retaken = true;
    result.renown = (result.renown || 0) + (back ? back.renown : 0);
  }
  // Phase 7 (PLAN-PHASE7): the Relic in this region is claimed; Tithe counts the conquest; a battle win drafts Boons
  const relic = claimRelic(state, regionId);
  if (relic) {
    result.relic = relic; // { id, name, icon, text, newFind, renown, deeds }
    if (relic.renown) result.renown = (result.renown || 0) + relic.renown;
  }
  if (!occupied) {
    const tithe = titheOnConquest(state);
    if (tithe) { result.tithe = tithe; result.renown = (result.renown || 0) + tithe; }
  }
  // PLAN-PHASE13: the Throne of Ages fell (the ending: the crowned marker, the deed, this dynasty's Ascension cleared); or the continent is
  // whole at an Ascension level (cleared)
  if (region.throne && !occupied && loser > 1) {
    result.crowned = onThroneToppled(state, world, now);
    if (result.crowned.ascension) result.ascension = result.crowned.ascension;
  }
  if (!result.ascension && canFoundDynasty(state, world)) { const a = clearAscension(state); if (a) result.ascension = a; }
  if (draftBoons) {
    const choices = offerBoons(state, world, draftSourceOf(region));
    if (choices) {
      result.boonOffer = choices; // boon ids; the pending offer is state.boons2.pending (meta/boons.js pendingBoons)
      if (state.boons2.pending.missed) result.boonMissed = true; // a pending offer was replaced: "you missed a pick"
    }
  }
  return result;
}

// --- Difficulty readout (DESIGN §5.3) ---------------------------------------

const FREE_FOLK_FACTION = 1;

/**
 * What the player's own settlements near `region` bring to the fight: every settlement in an owned region within BATTLE.arenaPlayerDepth hexes of the
 * target joins the arena with garrisonShare x its cap (buildArena's rule) and makes troops all through it. Needs tile geometry; a world without tiles (a
 * unit-test fixture) has no border garrisons to count.
 * @returns {{ support: number, makes: number, sites: number }} their troops at the start, how many they make a second (before the army's growth), and how many they are
 */
function borderSupport(state, world, region, player) {
  const out = { support: 0, makes: 0, sites: 0 };
  if (!world.tiles || world.tiles.length === 0) return out;
  const depth = BATTLE.arenaPlayerDepth;
  const pad = depth * 1.8 + 1;
  const b = region.bbox;
  let cells = null;
  for (const settlement of world.settlements) {
    if (state.owner[settlement.region] !== PLAYER_FACTION) continue;
    const t = world.tiles[settlement.tile];
    if (!t || t.x < b.minX - pad || t.x > b.maxX + pad || t.y < b.minY - pad || t.y > b.maxY + pad) continue;
    if (!cells) cells = region.tiles.map((i) => world.tiles[i]);
    if (!cells.some((c) => hexDistance(t.q, t.r, c.q, c.r) <= depth)) continue;
    const type = SITE_TYPES[settlement.type];
    out.support += Math.max(player.garrisonShare * (type.cap + player.capBonus), BATTLE.playerGarrisonFloor);
    out.makes += type.growth;
    out.sites += 1;
  }
  return out;
}

/** What the player brings to a fight for `region`, as the parts Army Power is made of (cardOdds.js armyPower): the War Camp, the border's garrisons, the stats, the powers, Boons and the General. */
export function armyParts(state, world, region, player, general = null) {
  const blocked = region.twist === 'holy' || !!player.powersBlocked; // Holy Ground (DESIGN §10.13) or Iron Will (PLAN-PHASE5): no powers in this fight
  return {
    camp: player.campTroops, ...borderSupport(state, world, region, player),
    atk: player.atk, def: player.def, growth: player.growth, powers: player.powers,
    blocked,
    volley: player.campVolleyLevel || 0, campGrowth: player.campGrowthMult || 1, field: player.fieldStrengthMult || 1, cooldown: player.cooldownMult || 1,
    boons: [...(state.boons2?.owned || []), ...(state.relics?.owned || [])], general: generalPart(general, world, region.id, targetFaction(state, world, region.id), blocked),
  };
}

/** The share of its garrisons that Sabotage and Unrest have left a region. */
export const thinnedTo = (state, regionId) => sabotageTroopMult(state, regionId) * unrestTroopMult(state, regionId);

/**
 * What a region's garrisons are made of (cardOdds.js regionStrength): `start`, what they start with (battle/garrison.js, as buildArena places them), and `makes`, what
 * they make a second while you fight, each x its site's defence; `unit`: the attack x defence of one of the owner's troops. Neutral Free Folk hamlets inside a rival
 * region are base-stat troops, exactly as buildArena places them: they count for as much less.
 * `whole`: what they would start with had they not been thinned to this share (`thinnedTo`).
 * @returns {{ start: number, makes: number, unit: number, whole: number }}
 */
export function regionParts(world, region, enemy, captured = null, left = 1) {
  const rival = enemy.factionId !== FREE_FOLK_FACTION;
  const out = { start: 0, makes: 0, unit: enemy.atk * enemy.def, whole: 0 };
  const capK = region.throne ? THRONE.capMult : 1; // the Throne's sites hold more (PLAN-PHASE13)
  const site = (type, { troops = BATTLE.enemyStart[type] ?? 0, extra = 1, x = 1 } = {}) => {
    const cfg = SITE_TYPES[type];
    if (!cfg) return;
    out.start += startTroops(type, troops, enemy, { extra, capK }) * cfg.def * x;
    out.makes += cfg.growth * enemy.growth * cfg.def * x;
  };
  for (const siteId of region.settlements) {
    const { type } = world.settlements[siteId];
    if (rival && type === 'hamlet') { // nobody's
      out.start += (BATTLE.enemyStart.hamlet * SITE_TYPES.hamlet.def) / out.unit;
      out.makes += (SITE_TYPES.hamlet.growth * BATTLE.freeFolkGrowthMult * SITE_TYPES.hamlet.def) / out.unit;
      continue;
    }
    const fortMult = type === 'tower' || type === 'fort' ? (enemy.fortTroopMult ?? 1) : 1; // Merchant Princes
    const keepMult = type === 'keep' ? (enemy.keepTroopMult ?? 1) : 1; // Kingslayer (PLAN-PHASE7)
    site(type, { extra: fortMult * keepMult, x: captured && (type === 'keep' || type === 'fort') ? captured.wallsMult : 1 });
  }
  // An occupied region's captured fortifications fight for the occupier (DESIGN §10.2): its Arrow Tower is one more tower site, worth more per level
  // (FRONTIER.occupation.towerCredit), and its Walls harden the keep and forts (above).
  if (captured && captured.towerLevel > 0) site('tower', { x: 1 + FRONTIER.occupation.towerCredit * captured.towerLevel });
  // a varied map (DESIGN §10.13): the feature sites the arena places (arena.js addFeatureSites)
  if (region.type === 'bandit') site('bandit', { troops: FEATURES.bandit.troops, x: FEATURES.bandit.vet * FEATURES.bandit.vet });
  if (region.type === 'ruins') site('tower', { troops: FEATURES.ancientTower.troops, x: 1 + FRONTIER.occupation.towerCredit * 3 });
  const gateTroops = region.throne ? THRONE.gateTroops : FEATURES.gate.troops; // PLAN-PHASE13: the Throne's Gate is the realm's last wall
  if (region.twist === 'siege') site('gate', { troops: gateTroops, extra: enemy.gateTroopMult ?? 1 }); // Kingmaker
  if (region.throne) site('bandit', { troops: THRONE.championTroops, x: THRONE.championVet * THRONE.championVet * THRONE.champions.length }); // PLAN-PHASE13: the three Champions' posts (veterans)
  if (region.twist === 'raid') site('shrine', { troops: FEATURES.shrine.troops, x: FEATURES.shrine.count });
  if (region.type === 'dragon') out.start += (FEATURES.dragon.hp * enemy.troopMult * (enemy.dragonHpMult ?? 1) * FEATURES.dragon.cardWeight) / out.unit; // Age of Dragons
  if (quayTile(world, region.id) != null) site('harbour', { troops: HARBOUR.quayTroops }); // PLAN-PHASE12: the quay (seaArena.js)
  out.whole = out.start / left;
  return out;
}

/** The label bands as { label, min (ratio), lo, hi (win chance) }, best first; built once from ECONOMY and DIFFICULTY. */
const WIN_BANDS = (() => {
  const [floor, ceil] = DIFFICULTY.winChanceRange;
  const labels = ECONOMY.difficultyLabels; // best first, the last one has min 0
  return labels.map((entry, i) => ({
    label: entry.label,
    min: entry.min,
    lo: i === labels.length - 1 ? floor : DIFFICULTY.winAtLabelEdge[entry.label],
    hi: i === 0 ? ceil : DIFFICULTY.winAtLabelEdge[labels[i - 1].label],
  }));
})();
/** The anchors (ratio at a label's lower edge, the win chance promised there), worst first, and the logit slope of each gap. */
const WIN_ANCHORS = WIN_BANDS.filter((b) => b.min > 0).reverse().map((b) => ({ ratio: b.min, logit: Math.log(b.lo / (1 - b.lo)) }));
const WIN_SLOPES = WIN_ANCHORS.slice(1).map((a, i) => (a.logit - WIN_ANCHORS[i].logit) / Math.log(a.ratio / WIN_ANCHORS[i].ratio));

/**
 * The estimated chance of winning a fight, 0..1, from the card's ratio (power / strength): what the region card's bar shows
 * (DESIGN §5.3). Monotonic in the ratio and clamped to DIFFICULTY.winChanceRange. It agrees with the label at every edge: the
 * chance is 0.85 at the Easy edge (ratio 1.55) and above it for Easy, 0.60..0.85 for Fair, 0.35..0.60 for Hard and under 0.35 for
 * Deadly; a ratio just under an edge reads just under the band's lower value. One curve serves every fight: cardOdds.js puts each
 * of them on the same scale (tools/labelFit.mjs fits its numbers against this curve).
 * @param {number} ratio  power / strength; 0, negatives and NaN read as hopeless, Infinity as certain
 * @returns {number}
 */
export function winChance(ratio) {
  const [floor, ceil] = DIFFICULTY.winChanceRange;
  if (!(ratio > 0)) return floor;
  if (ratio === Infinity) return ceil;
  const band = WIN_BANDS.find((b) => ratio >= b.min) || WIN_BANDS[WIN_BANDS.length - 1];
  // the segment this ratio lies on (the outermost ones are extended past the first and last anchor)
  let seg = WIN_SLOPES.length - 1;
  for (let i = 1; i < WIN_ANCHORS.length; i++) if (ratio < WIN_ANCHORS[i].ratio) { seg = i - 1; break; }
  const anchor = WIN_ANCHORS[seg];
  const logit = anchor.logit + WIN_SLOPES[seg] * Math.log(ratio / anchor.ratio);
  const p = 1 / (1 + Math.exp(-logit));
  // inside the label's own band, whatever rounding does at the edges (a ratio exactly on an edge belongs to the better label)
  return Math.min(Math.max(p, band.lo), band.hi === ceil ? ceil : band.hi - 1e-9);
}

function labelFor(ratio) {
  for (const entry of ECONOMY.difficultyLabels) {
    if (ratio >= entry.min) return entry.label;
  }
  return ECONOMY.difficultyLabels[ECONOMY.difficultyLabels.length - 1].label;
}

/** The one word for a region's difficulty wherever it is written (map, card, list): a region that would yield says so. PLAN-PHASE19 19F. */
export const labelWord = (d) => (d.surrender ? ECONOMY.surrenderWord : d.label);

/**
 * Scouted by the player's money OR for free by a Watchtower next door (DESIGN 5.7, 5.8), a Monastery held within 2 (DESIGN 10.13) or the Seer's Lens (PLAN-PHASE7). What is
 * free is never stored: it follows the building. The card, the map's garrison badges, the battle's fog and the odds of a Night region all ask this one question.
 */
export function isScoutedOrFree(state, world, regionId) {
  return isScouted(state, regionId) || worksScoutedFree(state, world, regionId) || monasteryScoutsFree(state, world, regionId) || !!boonMods(state).scoutAll;
}

/** The peaks of a continent, a battle of their own in any case: never surrendered (PLAN-PHASE24 24J; taken back, they are a region like any other), never a Quick Conquest. */
export const isPeak = (region) => !!region && (region.isCapital || PEAKS.types.includes(region.type));

/** How many regions have surrendered since the player last won a battle (PLAN-PHASE25 25D): after ECONOMY.surrendersPerWin the others wait to see one. */
const yieldedSinceWin = ({ stats }) => (stats.yieldedAtWin === stats.battlesWon ? stats.yielded || 0 : 0);

/** A surrender was accepted: counted for life, and towards the next battle unless the region was the player's own (`retaken`). */
export function countSurrender(state, { retaken = false } = {}) {
  const { stats } = state;
  stats.surrenders += 1;
  if (retaken) return;
  stats.yielded = yieldedSinceWin(state) + 1;
  stats.yieldedAtWin = stats.battlesWon;
}

/** What the place is worth on the card (cardOdds.js placeFactor). */
const placeOf = (state, world, region, enemy, card) => placeFactor({
  dynasty: state.dynasty.level, personality: enemy.personality, twist: region.twist, type: region.type, capital: region.isCapital, throne: region.throne, tier: region.tier,
  challenge: Number.isFinite(world.ladderSpan), // a small continent of its own (PLAN-PHASE9)
}, card);

/**
 * @param {import('./state.js').GameState} state
 * @param {import('../world/generate.js').World} world
 * @param {number} regionId
 * @param {{ commander?: object|string|null }} [opts] who would lead it (DESIGN §10.11): credited at the measured worth of its kind and level
 * @returns {{ power: number, strength: number, ratio: number, label: string, surrender: boolean, winChance: number }}
 *   `power`: Army Power; `strength`: the region's, as the bar shows it: power / strength = `ratio`, which the label, `winChance` and the surrender read
 */
export function difficulty(state, world, regionId, opts = {}) {
  const region = world.regions[regionId];
  const player = playerBattleStats(state, world, regionId);
  const enemy = enemyBattleStats(world, state, regionId);
  const general = opts && opts.commander && !edictMods(state).forceCaptain ? generalById(state, opts.commander) : null; // Lone Banner: no General to credit
  const card = cardOf(enemy.personality);
  const occ = occupationOf(state, regionId);
  const foe = regionParts(world, region, enemy, occ && occ.forts && occ.forts.length ? fortEffects(occ.forts) : null, thinnedTo(state, regionId));
  const power = armyPower(armyParts(state, world, region, player, general), foe, card);
  const garrisons = regionStrength(foe, card);
  const strength = garrisons / placeOf(state, world, region, enemy, card);
  const ratio = strength > 0 ? power / strength : Infinity;

  // Surrender is a reward for a proven army: never offered before the first battle is won, so the tutorial fight always happens (DESIGN §5.3).
  // Old Alliances (PLAN-PHASE5 Legacy): Free Folk regions surrender at a lower ratio
  // ... and the Crown of the Reeve Relic (PLAN-PHASE7): the lowest ratio that is set wins
  const ffs = [edictMods(state).freeFolkSurrender, boonMods(state).freeFolkSurrender].filter((x) => x > 0);
  const surrenderAt = enemy.personality === 'passive' ? Math.min(ECONOMY.surrenderRatioFreeFolk, ...ffs) : ECONOMY.surrenderRatio;
  const yields = ratio >= surrenderAt && state.stats.battlesWon > 0 && (!isPeak(region) || !!occ);
  const surrender = yields && (!!occ || yieldedSinceWin(state) < ECONOMY.surrendersPerWin);

  const out = { power, strength, ratio, label: labelFor(ratio), surrender, winChance: winChance(ratio) };
  if (yields && !surrender) out.waits = true; // it would yield, once another battle is won (the card says so)
  if (enemy.gathered > 1) out.gathered = enemy.gathered; // a peak against a great army: how many times its troops (the card says so)
  if (enemy.personality === 'undying') out.mechanic = 'fallen'; // PLAN-PHASE6: the card shows The Fallen Rise (meta/rivals.js fallenLine)
  if (enemy.personality === 'raider') out.mechanic = 'sea'; // PLAN-PHASE12: the card shows the sea lines (meta/rivals.js seaLines)
  if (enemy.personality === 'usurper') out.mechanic = 'throne'; // PLAN-PHASE13: the card shows the Usurper's lines (meta/crown.js throneLines)
  return out;
}

// --- Perks (UI display) ------------------------------------------------------

/**
 * UI-facing summary of every perk bonus the player currently holds, for
 * realm.js/regionCard.js. See perks.js for the raw aggregation.
 * @param {import('./state.js').GameState} state
 * @param {import('../world/generate.js').World} world
 */
export function perkTotals(state, world) {
  const { totals, counts, throneDetail } = perkAccumulate(state, world);
  return { totals, counts, throneDetail, multipliers: perkMultipliers(state, world) };
}

// --- Dynasty prestige (DESIGN §5.4) -----------------------------------------

/** @param {import('./state.js').GameState} state */
/**
 * True when the continent is whole. With `world`, an unconquered Dragon's Lair does not count (DESIGN §10.13: an optional peak;
 * founding without it only forgoes its Renown and Dragonscale). Without `world` (the old signature) every region must be held.
 * @param {import('./state.js').GameState} state
 * @param {import('../world/generate.js').World} [world] the CURRENT continent
 */
export function canFoundDynasty(state, world) {
  if (!(state.owner.length > 0)) return false;
  // PLAN-PHASE13 §13B: after the ending (the Throne of Ages toppled) the player may found anew at once, or play on
  if (world && world.crown && state.owner[world.crown.throne] === PLAYER_FACTION) return true;
  return state.owner.every((f, id) => f === PLAYER_FACTION || (world && world.regions[id] && world.regions[id].type === 'dragon'));
}

/** Whether the next founding brings the player's first archipelago for certain: from Dynasty 3 on, for who has met none (PLAN-PHASE23 23H). */
export const firstVoyageNext = (state) => state.dynasty.level + 1 >= ARCHIPELAGO.fromDynasty && !state.archipelago && !everToppled(state, SEA_FACTION);

/**
 * Whether the continent of the next founding is an archipelago (PLAN-PHASE12 §12A). The first one comes for certain, at the first founding that can have one
 * (Dynasty 3): by the roll alone three players in ten had never seen the sea by the end of their fifth dynasty (PLAN-PHASE23 23H). After that the roll decides.
 * @param {import('./state.js').GameState} state the dynasty that ends
 * @param {number} newSeed
 */
export function archipelagoNext(state, newSeed) {
  return firstVoyageNext(state) || archipelagoFor(newSeed, state.dynasty.level + 1);
}

/**
 * Founds the next dynasty: keeps dynasty stars (plus the newly earned batch),
 * lifetime stats and settings; resets gold, upgrades, tutorial and the
 * in-progress battle. Matches ARCHITECTURE §5's `foundDynasty(state, newSeed)`
 * exactly; `world` is an OPTIONAL third argument — pass the freshly
 * generated continent for `newSeed` if you already have it and this call
 * will populate `owner`/`conqueredAt` for you via resetRegions(). If you
 * don't have it yet, omit it: owner/conqueredAt come back empty and you must
 * call `resetRegions(state, newWorld, now)` yourself once the new world
 * exists (DESIGN says the new continent is "slightly larger", so it cannot
 * be generated until this call decides there IS a next dynasty).
 * @param {import('./state.js').GameState} state
 * @param {number} newSeed
 * @param {import('../world/generate.js').World} [world] the NEW continent (optional, see above)
 * @param {import('../world/generate.js').World} [currentWorld] the continent being left: with it, an unconquered Dragon's Lair does not
 *   block founding (canFoundDynasty)
 * @returns {import('./state.js').GameState|false}
 */
export function foundDynasty(state, newSeed, world, currentWorld, choice = {}) {
  if (!canFoundDynasty(state, currentWorld)) return false;

  const earned = DYNASTY.starBase + state.dynasty.level;
  const legacyEarned = legacyPointsForFounding(state); // PLAN-PHASE5 §5B/§5C: the stars x the Challenge bonus of the dynasty completed
  const edictId = choice && isEdictId(choice.edict) ? choice.edict : null;
  const challenges = cleanChallenges(choice && choice.challenges);
  const next = {
    ...state,
    seed: newSeed,
    dynasty: { level: state.dynasty.level + 1, stars: state.dynasty.stars + earned },
    gold: 0,
    owner: [],
    conqueredAt: [],
    timeline: null,
    upgrades: { rally: 1 },
    settings: { ...state.settings },
    stats: { ...state.stats },
    tutorial: { ...state.tutorial, done: true },
    battles: [], // no battle crosses into a new continent (ARCHITECTURE 10.2)
    // per-continent state starts empty (resetRegions would do it too; this keeps the interim state clean)
    intel: {},
    crowns: [],
    metFactions: [],
    prosperity: [],
    // the Living Frontier is per continent too (ARCHITECTURE 10.2): the raid clock and its grace start over
    frontier: defaultFrontier(),
    occupation: {},
    forts: {},
    militia: {},
    // Renown belongs to the dynasty (DESIGN §10.12); the Generals' roster carries over (spread above), freed from the old map
    renown: defaultRenown(),
    boons: defaultBoons(),          // Dragonscale is this dynasty's (DESIGN §10.13)
    worldEvents: defaultWorldEvents(state.dynasty.level + 1),
    generals: carryGenerals(state), // the lifetime Deeds ride inside it (meta/deeds.js)
    // Phase 4 (PLAN-PHASE4): the Bounty Board, the Conquest Streak, the Grudges and the Trophies start over; the Deeds are kept
    bounties: defaultBounties(),
    streak: defaultStreak(),
    grudges: defaultGrudges(),
    trophies: defaultTrophies(),
    // Phase 7 (PLAN-PHASE7): Boons and Relics belong to the dynasty (resetRegions places the new continent's Relics); the Reliquary is kept
    boons2: defaultBoons2(),
    relics: defaultRelics(),
  };
  // Phase 5: this dynasty's Edict and Challenges; the lifetime Legacy (inside `generals`) gains the points founding pays
  next.edict = { ...defaultEdict(), id: edictId, challenges };
  // PLAN-PHASE13: Seek the Crown of Ages (from CROWN.fromDynasty on) and this dynasty's Ascension level (0..one above the highest cleared)
  const crown = !!(choice && choice.crownOfAges) && crownOfAgesAvailable(state);
  next.crownOfAges = crown;
  next.ascension = cleanAscensionChoice(state, choice && choice.ascension);
  next.shore = true; // PLAN-PHASE26 26A: every new continent has the coast that the grid's edge does not cut
  next.archipelago = crown ? false : archipelagoNext(state, newSeed); // (the Crown cuts its own coast)
  next.rivals = crown ? crownRivals(newSeed) : rivalsFor(newSeed, next.dynasty.level, { archipelago: next.archipelago }); // PLAN-PHASE6 §6A (+ the Sea Kings on an archipelago): worldOptsFor passes them on
  noteReign(next); // PLAN-PHASE13: the lasting record of every Edict chosen (the ending scroll)
  const legacy = ensureLegacy(next);
  legacy.points += legacyEarned;
  legacy.pendingBonus = CHALLENGES.legacyBonus * challenges.length;
  // the ceremony's Legacy purchases (choice.legacyBuys), in order, after the points are credited: a refused one is skipped and reported
  const report = { legacyEarned, bought: [], refused: [], crownOfAges: next.crownOfAges, ascension: next.ascension };
  for (const id of Array.isArray(choice && choice.legacyBuys) ? choice.legacyBuys : []) {
    const r = buyLegacy(next, id);
    if (r.ok) report.bought.push(id); else report.refused.push({ id, reason: r.reason });
  }
  Object.defineProperty(next, 'founding', { value: report, enumerable: false, configurable: true, writable: true }); // never saved
  applyLegacyStart(next); // after the buys: nodes bought in the ceremony count for this dynasty
  const startRenown = deedBonuses(next).renownAtDynastyStart + edictMods(next).startRenown; // the Dragonslayer deed and Patronage (resetRegions grants them again on its fresh record)
  if (startRenown > 0) earnRenown(next, startRenown, 'deed');
  return world ? resetRegions(next, world, state.lastSeen) : next;
}

/**
 * The Legacy start effects that need no world (PLAN-PHASE5 §5B), applied by foundDynasty to the new dynasty's state: War Chest (free
 * levels of the cheapest Army upgrade) and Royal Treasury (start gold). Old Roads and Patronage are resetRegions' (they need the world
 * or a fresh Renown record).
 */
function applyLegacyStart(next) {
  const em = edictMods(next);
  if (em.warChestLevels > 0) {
    const army = Object.values(UPGRADES).filter((u) => u.tab === 'army');
    const cheapest = army.reduce((a, u) => (upgradeCost(u.id, levelOf(next, u.id)) < upgradeCost(a.id, levelOf(next, a.id)) ? u : a));
    next.upgrades[cheapest.id] = levelOf(next, cheapest.id) + em.warChestLevels;
  }
  if (em.treasuryGoldSec > 0) next.gold += Math.round(em.treasuryGoldSec * ECONOMY.startRegionIncome * next.dynasty.level);
}
