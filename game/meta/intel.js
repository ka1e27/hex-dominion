// Scout and Sabotage (DESIGN §5.7): costs, the scout report and the data the region card's intel
// panel needs. Pure: no DOM, no Date.now, no Math.random, no storage.
//
//   state.intel = { [regionId]: { scouted: boolean, sabotage: 0 | 1 | 2, lost?: number[] } }   (see intelState.js)
//
// The state accessors and the sabotage multiplier live in ./intelState.js (a leaf with no meta
// dependencies, so progression.js can import them without a cycle); this module re-exports them
// and adds everything that needs the economy, the upgrades or the battle arena.
import { edictMods, freeScoutsLeft, ensureEdict } from './edicts.js'; // the leaf (PLAN-PHASE5): free scouting
import { INTEL } from '../config/intel.js';
import { BATTLE, SITE_TYPES, ENEMY_SCALING } from '../config/battle.js';
import { PLAYER_FACTION } from './state.js';
import { incomePerSec } from './economy.js';
import { levelOf, upgradeCost } from './upgrades.js';
import { playerBattleStats, enemyBattleStats, difficulty } from './progression.js';
import { buildArena, canBuildArena } from '../battle/arena.js';
import { ownerStats, effectiveGrowth, effectiveCap } from '../battle/combat.js';
import { siteKindName, towerRangeMult } from '../battle/features.js';
import { PLAYER_OWNER, FREE_FOLK_OWNER } from '../battle/owner.js';
import { hexDistance, lineBetween } from '../core/hex.js';
import { buildTileIndex, findPath } from '../battle/geom.js';
import {
  ensureIntel, intelOf, sabotageLevel, sabotagePercent, defeatsAt,
} from './intelState.js';
import { worksScoutedFree } from './worksEffects.js'; // the leaf (no cycle): a Watchtower next door scouts for free
import { boonMods } from './boonsState.js'; // the leaf (PLAN-PHASE7): the Seer's Lens
import { monasteryScoutsFree } from './featuresState.js'; // a Monastery held within 2 scouts for free too (DESIGN §10.13)
import { addGrudge } from './grudges.js'; // the leaf (PLAN-PHASE4 §4D): sabotage feeds the owner's Grudge
import { leaderFor } from './leaders.js'; // DESIGN 3.6
import { capturedForts } from './frontierState.js'; // the leaf (DESIGN §10.2): your own fortifications fight for a region's occupier

export * from './intelState.js';

// --- Frontier / tutorial helpers ------------------------------------------------------------------

/** A region the player can act on: exists, is not player-owned, borders a player-owned region. */
function isFrontierRegion(state, world, regionId) {
  const region = world.regions[regionId];
  if (!region || state.owner[regionId] === PLAYER_FACTION) return false;
  return region.neighbors.some((n) => state.owner[n] === PLAYER_FACTION);
}

/** Writes `more` into what is known of a region; the rest of it stays. */
function note(state, regionId, more) {
  ensureIntel(state)[regionId] = { ...intelOf(state, regionId), ...state.intel[regionId], ...more };
}

function ownedCount(state) {
  let n = 0;
  for (const f of state.owner) if (f === PLAYER_FACTION) n += 1;
  return n;
}

/**
 * The tutorial region: while the realm is still just its start region, the frontier region with
 * the best Army Power to Strength ratio (ties: lowest id) - exactly the region the tutorial hint
 * points at (scenes/world.js `resolveAnchor`). Sabotage is ignored so buying it on another
 * region can never move the free scout. -1 once the player owns more than the start region.
 * @param {import('./state.js').GameState} state
 * @param {import('../world/generate.js').World} world
 * @returns {number} region id, or -1
 */
export function tutorialRegionId(state, world) {
  if (ownedCount(state) !== 1) return -1;
  const clean = { ...state, intel: {} };
  let best = -1;
  let bestRatio = -Infinity;
  for (const region of world.regions) {
    if (!isFrontierRegion(state, world, region.id)) continue;
    if (!canBuildArena(world, state.owner, region.id)) continue; // the lesson never points at a region that cannot be attacked (mountains all along its border)
    const { ratio } = difficulty(clean, world, region.id);
    if (ratio > bestRatio) { bestRatio = ratio; best = region.id; }
  }
  return best;
}

/**
 * True for the one region whose scouting is free: the easiest tier-1 Free Folk region while the
 * player holds only their start region (so at the start of every dynasty, not only the first).
 */
export function isTutorialRegion(state, world, regionId) {
  const region = world.regions[regionId];
  if (!region || region.tier !== 1 || state.owner[regionId] !== 1) return false;
  return tutorialRegionId(state, world) === regionId;
}

// --- Scout ----------------------------------------------------------------------------------------

/**
 * Gold to scout `regionId`: about INTEL.scout.incomeSeconds of current income with a floor;
 * 0 on the tutorial region.
 * @returns {number}
 */
export function scoutCost(state, world, regionId) {
  if (isTutorialRegion(state, world, regionId)) return 0;
  if (edictMods(state).freeScout || freeScoutsLeft(state) > 0) return 0; // Open Roads; the Spymaster's free scouts (PLAN-PHASE5)
  const { incomeSeconds, minCost } = INTEL.scout;
  return Math.max(minCost, Math.round(incomePerSec(state, world) * incomeSeconds));
}

/**
 * Scouted by the player's money OR for free by a Watchtower next door (DESIGN 5.7, 5.8). The Watchtower scouting is never stored: it follows the building.
 * Exported so the map's garrison badges use the very same predicate as the card.
 */
export function isScoutedOrFree(state, world, regionId) {
  return intelOf(state, regionId).scouted || worksScoutedFree(state, world, regionId) || monasteryScoutsFree(state, world, regionId)
    || boonMods(state).scoutAll; // the Seer's Lens Relic (PLAN-PHASE7)
}

/** Frontier region, not scouted yet, and the gold is there. */
export function canScout(state, world, regionId) {
  if (!isFrontierRegion(state, world, regionId)) return false;
  if (isScoutedOrFree(state, world, regionId)) return false; // already scouted, or a Watchtower does it for free
  return state.gold >= scoutCost(state, world, regionId);
}

/**
 * Pays for and records a scouting of `regionId`.
 * @returns {{ cost: number } | false} false when refused (nothing changes)
 */
export function scout(state, world, regionId) {
  if (!canScout(state, world, regionId)) return false;
  const cost = scoutCost(state, world, regionId);
  state.gold -= cost;
  if (cost === 0 && !edictMods(state).freeScout && !isTutorialRegion(state, world, regionId) && freeScoutsLeft(state) > 0) ensureEdict(state).scoutsUsed += 1; // a Spymaster scout
  note(state, regionId, { scouted: true });
  return { cost };
}

// --- Sabotage -------------------------------------------------------------------------------------

function nextSteelCost(state) {
  return upgradeCost('steel', levelOf(state, 'steel'));
}

function pick(list, level) {
  return list[Math.min(level, list.length - 1)];
}

/**
 * Gold for the NEXT sabotage step on `regionId` (level -> level + 1):
 * `max(steelMult[level] x next Steel cost, incomeSeconds[level] x income)`, see config/intel.js.
 * Infinity when the region is already at the maximum (or unknown), so `gold >= cost` is false.
 * @returns {number}
 */
export function sabotageCost(state, world, regionId) {
  const level = sabotageLevel(state, regionId);
  if (!world.regions[regionId] || level >= INTEL.sabotage.maxLevel) return Infinity;
  const cfg = INTEL.sabotage;
  const byUpgrade = pick(cfg.steelMult, level) * nextSteelCost(state);
  const byIncome = pick(cfg.incomeSeconds, level) * incomePerSec(state, world);
  return Math.round(Math.max(byUpgrade, byIncome));
}

/** Scouted, below the maximum, frontier and affordable. */
export function canSabotage(state, world, regionId) {
  if (!isFrontierRegion(state, world, regionId)) return false;
  const { sabotage } = intelOf(state, regionId);
  if (!isScoutedOrFree(state, world, regionId) || sabotage >= INTEL.sabotage.maxLevel) return false;
  return state.gold >= sabotageCost(state, world, regionId);
}

/**
 * Pays for one sabotage step. The caller refreshes the region's difficulty afterwards (it now
 * reads `sabotageTroopMult` through `enemyBattleStats`).
 * @returns {{ cost: number, level: number } | false} false when refused (nothing changes)
 */
export function sabotage(state, world, regionId) {
  if (!canSabotage(state, world, regionId)) return false;
  const cost = sabotageCost(state, world, regionId);
  const level = intelOf(state, regionId).sabotage + 1;
  state.gold -= cost;
  note(state, regionId, { scouted: true, sabotage: level });
  const out = { cost, level };
  const owner = state.owner[regionId];
  const g = owner > 1 ? addGrudge(state, owner, 'sabotage') : null; // a rival leader remembers (PLAN-PHASE4 §4D)
  if (g) out.grudge = { faction: owner, value: g.value, crossed: g.crossed };
  return out;
}

// --- A defeat is remembered (PLAN-PHASE18 18D) ------------------------------------------------------------

/**
 * An attack that ended without the region: remembered when it was really fought, and never before the first battle is won (the realm's first fights are
 * for learning). MUTATES state.
 * @param {{ regionId: number, powerAtAttack?: number, battle: object }} run a BattleRun or a Quick Conquest's job; its Army Power as the card had it
 */
export function rememberDefeat(state, { regionId, powerAtAttack: power, battle }) {
  const fought = battle.result === 'lose' || battle.stats.lost >= INTEL.defeat.foughtShare * battle.player.campTroops;
  if (fought && power > 0 && state.stats.battlesWon > 0) note(state, regionId, { lost: [...defeatsAt(state, regionId), power].slice(-INTEL.defeat.keep) });
}

/** The share of the card's chance that the same attack keeps after the defeats at a region (the law of INTEL.defeat): each weighs less the more Army Power has grown since. @returns {number} 0..1, 1 where none was lost */
export function shareAgain(state, regionId, power) {
  const { weight, fade } = INTEL.defeat;
  return 1 / (1 + weight * defeatsAt(state, regionId).reduce((n, then) => n + 1 / (1 + fade * Math.max(0, power / then - 1)), 0));
}

/**
 * The chance of the same attack again at a region that beat you, or null when that says nothing (any more): never lost to, an army so much stronger than it
 * was then that the card's own chance is about right, or a region that offers its surrender by now.
 * @param {{ power: number, winChance: number, surrender?: boolean }} d the card's reading now (progression.js difficulty)
 * @returns {number|null}
 */
export function chanceAgain(state, regionId, { power, winChance, surrender }) {
  const share = shareAgain(state, regionId, power);
  return share < INTEL.defeat.tellBelow && !surrender ? winChance * share : null;
}

/** Fills `{region}` and `{pct}` in one of INTEL.toasts. */
export function intelToast(kind, { region = '', pct = 0 } = {}) {
  return String(INTEL.toasts[kind] || '').replace('{region}', region).replace('{pct}', String(pct));
}

/**
 * The win chance the region's card would show once the next sabotage step is paid for, or null when none is left. Changes nothing.
 * @param {import('./state.js').GameState} state
 * @param {import('../world/generate.js').World} world
 * @param {number} regionId
 * @param {{ commander?: string|null }} [opts] as for `difficulty`: the card's commander
 * @returns {number|null}
 */
export function chanceAfterSabotage(state, world, regionId, opts) {
  const level = sabotageLevel(state, regionId);
  if (level >= INTEL.sabotage.maxLevel) return null;
  const paid = { ...state, intel: { ...state.intel, [regionId]: { scouted: true, sabotage: level + 1 } } };
  return difficulty(paid, world, regionId, opts).winChance;
}

/** "Your agents weakened the garrisons (-15%)" for a battle start, or null when not sabotaged. */
export function sabotageBattleNote(state, regionId) {
  const level = sabotageLevel(state, regionId);
  return level > 0 ? intelToast('battle', { pct: sabotagePercent(level) }) : null;
}

// --- Scout report ---------------------------------------------------------------------------------

/**
 * @typedef {Object} ScoutSite
 * @property {number} id          arena site id: the same id the battle uses (index in arena.sites)
 * @property {number} settlement  world settlement id (index in world.settlements)
 * @property {number} tile        world tile index
 * @property {string} name        settlement name; a site without one (a Gate, a Harbour, a Champion's post) has its kind's name
 * @property {'keep'|'fort'|'tower'|'town'|'village'|'hamlet'|'gate'|'bandit'|'harbour'|'shrine'} type
 * @property {string} [feature]   a feature site's kind (config/features.js siteNames), DESIGN §10.13
 * @property {string} [fort]      'tower' on the Arrow Tower an occupier took from you
 * @property {number} defMult     its defence x this (veterans, captured Walls); 1 on a plain site
 * @property {number} [range]     a tower's: how far it shoots HERE, in hexes (an Ancient Tower further, at Night half as far)
 * @property {number} [volleySec] @property {number} [volleyKills]  a tower's: its rate of fire
 * @property {number} garrison    EXACT starting troops, as buildArena places them (not rounded)
 * @property {number} capMult     the site's cap multiplier as buildArena stamps it (depth, capital, Free Folk)
 * @property {number} x           world-unit tile centre
 * @property {number} y
 * @property {number} elev        tile elevation 0..3, for the elevation contract (topY = cy - elevOffset)
 * @property {boolean} isKeep
 * @property {number} owner       faction id that holds it in the battle (Free Folk for a neutral hamlet)
 * @property {boolean} neutral    a Free Folk hamlet inside a rival region (fights nobody's war)
 */

/**
 * @typedef {Object} ScoutGroup    one composition chip: "Tower 14 x2"
 * @property {string} type @property {string} label @property {number} count
 * @property {number} garrison @property {boolean} neutral
 * @property {boolean} plain       a settlement by its type; false for a named kind (Gate, Bandit Camp, Champion ...)
 * @property {boolean} weak        the weak point is one of these (never the keep)
 */

/**
 * @typedef {Object} ScoutReport
 * @property {number} regionId
 * @property {ScoutSite[]} sites            every enemy-side settlement, in arena order
 * @property {ScoutGroup[]} groups          sites grouped for display, keep first
 * @property {number} total                 sum of all garrisons
 * @property {{ id: number, name: string, color: string, colorDark: string, colorLight: string, emblem: string }} faction
 * @property {'passive'|'aggressive'|'defensive'|'swarm'} personality
 * @property {string|null} leader           "Warlord Korius", "Reeve Alfton" (DESIGN 3.6)
 * @property {string} personalityLine
 * @property {number} weakPoint             ScoutSite.id of the suggested first strike
 * @property {string} weakPointType
 * @property {string} weakPointName         what it is called: "Village", "Harbour", "Champion"
 * @property {string} weakPointReason       one short sentence: why that site
 * @property {string} weakPointGloss        what "weak point" means, in one line (config/intel.js glossary)
 * @property {string[]} notes               at most INTEL.maxNotes short tactical notes
 * @property {number} sabotage              sabotage level the garrisons already reflect
 */

const reportCache = new WeakMap(); // world -> Map(regionId -> { key, report })

/** Everything buildArena and the weak point read: whole objects, so a new number (Kingslayer's keep, a Gate's troops) can never be left out. */
function reportKey(player, enemy, owners, level, forts) {
  return JSON.stringify([owners, level, forts || 0, player, enemy]);
}

/** Same rule as buildArena's enemy sites, for a region that is not (yet) adjacent to the player. */
function formulaSites(world, owners, regionId, enemy) {
  const isRival = owners[regionId] !== FREE_FOLK_OWNER;
  const out = [];
  const settlements = world.regions[regionId].settlements
    .map((id) => world.settlements[id]).sort((a, b) => a.id - b.id);
  for (const s of settlements) {
    const neutral = isRival && s.type === 'hamlet';
    out.push({
      id: out.length + 1, settlement: s.id, tile: s.tile, type: s.type,
      owner: neutral ? FREE_FOLK_OWNER : owners[regionId],
      troops: BATTLE.enemyStart[s.type] * (neutral ? 1 : enemy.troopMult),
      capMult: neutral ? ENEMY_SCALING.freeFolkCapMult : (enemy.capMult ?? 1),
    });
  }
  return { sites: out, campTile: null, enemyFaction: owners[regionId], pathFn: null };
}

function enemySitesOf(arena, world) {
  const camp = arena.sites.find((s) => s.type === 'camp');
  const byKey = buildTileIndex(arena.tiles);
  return {
    sites: arena.sites.filter((s) => s.owner !== PLAYER_OWNER && s.type !== 'camp'),
    campTile: camp ? world.tiles[camp.tile] : null,
    enemyFaction: arena.enemyFaction,
    // The march your squads will really take (the same A* the battle uses) through the arena tiles.
    pathFn: (from, to) => findPath(byKey, from, to),
  };
}

/** Straight hex line from `from` to `to`, start excluded, unit terrain cost: the fallback march. */
function straightPath(from, to) {
  return lineBetween(from, to).slice(1).map((t) => ({ q: t.q, r: t.r, cost: 1 }));
}

/**
 * Arrow attrition on the march from your War Camp to each enemy site: every tile of the route that lies
 * inside an enemy tower's range costs (seconds spent crossing it) x (that tower's kills per second), and
 * attacking a tower adds a few more seconds under its own fire (INTEL.weakPoint.towerFightSec). A plain tower is
 * never within range of another settlement (settlements are 3+ hexes apart, range is 2.6), so this is
 * about the ROUTE, not the target. Sites with no towers on the way cost nothing.
 * @param {ScoutSite[]} sites
 * @param {{ tiles: {q:number,r:number}[] }} world
 * @param {{ q: number, r: number }|null} campTile
 * @param {{ speed: number }} player
 * @param {(from: object, to: object) => {q:number,r:number,cost:number}[]|null} [pathFn]
 * @returns {Map<number, { troops: number, towers: number }>} by site id; `towers` = distinct towers on the route
 */
export function routeExposure(sites, world, campTile, player, pathFn) {
  const out = new Map();
  const towers = sites.filter((s) => s.type === 'tower' && !s.neutral);
  if (!campTile || towers.length === 0) {
    for (const s of sites) out.set(s.id, { troops: 0, towers: 0 });
    return out;
  }
  const plain = SITE_TYPES.tower; // an Ancient Tower, a captured Arrow Tower and a Night tower carry their own numbers
  const reach = (tw) => tw.range ?? plain.range;
  const kills = (tw) => (tw.volleyKills ?? plain.volleyKills) / (tw.volleySec ?? plain.volleySec);
  const speed = Math.max(0.01, BATTLE.baseSpeed * player.speed);
  for (const s of sites) {
    const t = world.tiles[s.tile];
    const path = (pathFn && pathFn(campTile, t)) || straightPath(campTile, t);
    let troops = 0;
    const hit = new Set();
    for (const tile of path) {
      for (const tw of towers) {
        const tt = world.tiles[tw.tile];
        if (hexDistance(tile.q, tile.r, tt.q, tt.r) <= reach(tw)) {
          troops += (tile.cost / speed) * kills(tw);
          hit.add(tw.id);
        }
      }
    }
    if (s.type === 'tower' && !s.neutral) {
      troops += INTEL.weakPoint.towerFightSec * kills(s);
      hit.add(s.id);
    }
    out.set(s.id, { troops, towers: hit.size });
  }
  return out;
}

/**
 * The suggested first strike (see INTEL.weakPoint). Candidates are enemy sites that are neither the keep
 * nor a neutral hamlet; the keep is the fallback when nothing else is left. Exported for tests;
 * scoutReport is the public entry point.
 * @param {ScoutSite[]} sites
 * @param {{ tiles: {q:number,r:number}[] }} world
 * @param {{ q: number, r: number }|null} campTile  your War Camp's tile (null: no distance bias)
 * @param {Map<number, { troops: number, towers: number }>} [exposure] from routeExposure (none: towers do not matter)
 * @returns {{ site: ScoutSite, reason: string }}
 */
export function chooseWeakPoint(sites, world, campTile, player, enemy, enemyFaction, exposure = new Map()) {
  const cfg = INTEL.weakPoint;
  const speed = Math.max(0.01, BATTLE.baseSpeed * player.speed);
  const pool = sites.filter((s) => !s.isKeep && !s.neutral);
  const anyTower = sites.some((s) => s.type === 'tower' && !s.neutral);
  let best = null;
  let bestScore = Infinity;
  let bestShot = 0;
  const costs = [];
  for (const s of pool) {
    const t = world.tiles[s.tile];
    const dist = campTile ? hexDistance(campTile.q, campTile.r, t.q, t.r) : 0;
    const stats = ownerStats(s.owner, player, enemyFaction, enemy);
    const growth = effectiveGrowth(s.type, s.owner, player, enemyFaction, enemy);
    const cap = effectiveCap(s.type, s.owner, player, s.capMult);
    // Troops grow toward the cap while your first squad marches over; never below where they start.
    const atArrival = Math.max(s.garrison, Math.min(cap, s.garrison + growth * (dist / speed)));
    const shot = exposure.get(s.id)?.troops ?? 0;
    const cost = (atArrival * SITE_TYPES[s.type].def * (s.defMult ?? 1) * stats.atk * stats.def + shot) * (1 + cfg.campBiasPerHex * dist);
    costs.push({ s, cost, shot });
    if (cost < bestScore - 1e-9) { bestScore = cost; best = s; bestShot = shot; }
  }
  if (best && best.type !== 'town' && cfg.townPreference > 0) {
    // Towns out-grow everything once held (DESIGN §5.7): take one first when it costs at most 20% more than the softest site.
    const towns = costs.filter((c) => c.s.type === 'town' && c.cost <= bestScore * (1 + cfg.townPreference) + 1e-9);
    if (towns.length) {
      const t = towns.reduce((a, b) => (b.cost < a.cost ? b : a));
      return { site: t.s, reason: 'A town: it out-grows everything once it is yours' };
    }
  }
  if (best) {
    let reason = 'Softest site to take, close to your camp';
    if (bestShot > 0) reason = 'Softest site, even counting tower fire';
    else if (anyTower) reason = 'Softest site, and no tower covers the way in';
    return { site: best, reason };
  }
  const keep = sites.find((s) => s.isKeep) || sites[0];
  return { site: keep, reason: 'Nothing else to take first: go for the keep' };
}

/**
 * Up to INTEL.maxNotes short tactical notes, most useful first:
 *  1. a Gate: the keep cannot be attacked while it stands (at the Throne its Champions strengthen it)
 *  2. your own Walls, on a region an occupier holds: the keep defends with them
 *  3. towers that cover the road to the keep (arrow fire on the way in)
 *  4. forts (walls: defence x1.8)
 *  5. other towers, then neutral Free Folk hamlets (free reinforcement points)
 *  6. towns (they out-produce everything else: take them early)
 *  7. a long march from your War Camp to the keep
 *  8. otherwise reassure: no walls or towers, just a fight
 */
export function buildNotes(sites, world, campTile, exposure) {
  const notes = [];
  const keep = sites.find((s) => s.isKeep);
  const towers = sites.filter((s) => s.type === 'tower' && !s.neutral);
  const forts = sites.filter((s) => s.type === 'fort');
  const guarding = keep ? (exposure.get(keep.id)?.towers ?? 0) : 0;
  const defends = (s) => Math.round(SITE_TYPES[s.type].def * (s.defMult ?? 1) * 10) / 10;

  if (sites.some((s) => s.type === 'gate')) {
    notes.push(sites.some((s) => s.feature === 'champion') ? 'Champions first, then the Gate, then the keep' : 'The Gate bars the keep: take it first');
  }
  if (keep && (keep.defMult ?? 1) > 1) notes.push(`Your old Walls: the keep defends at ${defends(keep)}\u00d7`);
  if (guarding > 0) notes.push(`${guarding === 1 ? 'A tower guards' : `${guarding} towers guard`} the keep road`);
  if (forts.length > 0) notes.push(`${forts.length > 1 ? 'Forts defend' : 'Fort defends'} at ${defends(forts[0])}\u00d7`);
  if (towers.length > 0 && guarding === 0) {
    const reach = towers.map((s) => s.range ?? SITE_TYPES.tower.range);
    const far = Math.max(...reach);
    notes.push(`${towers.length > 1 ? `${towers.length} towers shoot` : 'A tower shoots'} ${reach.every((r) => r === far) ? 'within' : 'up to'} ${Math.round(far * 10) / 10} hexes`);
  }
  const neutral = sites.filter((s) => s.neutral);
  if (neutral.length > 0) notes.push(`${neutral.length} neutral hamlet${neutral.length > 1 ? 's' : ''}: free to take`);
  if (sites.some((s) => s.type === 'town')) notes.push('Towns grow fastest: take them early');
  if (keep && campTile) {
    const kt = world.tiles[keep.tile];
    const hexes = hexDistance(campTile.q, campTile.r, kt.q, kt.r);
    if (hexes >= INTEL.notes.longMarchHexes) notes.push(`Long march: keep is ${hexes} hexes from camp`);
  }
  if (notes.length === 0) notes.push('No walls or towers: a straight fight');
  return notes.slice(0, INTEL.maxNotes);
}

/** The composition chips: one per kind of site and garrison, `weak` on the one that holds the weak point. Exported for tests. */
export function groupSites(sites, weakId) {
  const map = new Map();
  for (const s of sites) {
    const label = siteKindName(s);
    const key = `${label}|${s.neutral ? 1 : 0}|${Math.round(s.garrison)}`;
    let g = map.get(key);
    if (!g) {
      g = { type: s.type, label, count: 0, garrison: s.garrison, neutral: s.neutral, plain: !s.feature && !s.fort, weak: false };
      map.set(key, g);
    }
    g.count += 1;
    if (s.id === weakId && !s.isKeep) g.weak = true;
  }
  const order = (t) => { const i = INTEL.siteOrder.indexOf(t); return i < 0 ? 99 : i; };
  return [...map.values()].sort((a, b) => order(a.type) - order(b.type) || Number(a.neutral) - Number(b.neutral));
}

/**
 * What a scout would learn about `regionId`: every enemy settlement with its EXACT starting
 * garrison (taken from `buildArena` with the captured fortifications, so it matches the battle that follows), the leader's
 * faction and personality, a suggested weak point and up to two tactical notes.
 *
 * By default it uses the live `playerBattleStats` / `enemyBattleStats`, which include the
 * region's sabotage once `enemyBattleStats` applies `sabotageTroopMult`. Pass explicit stats
 * to preview something else (the contract test does). The result is cached per world, region,
 * ownership, sabotage level and stats, so calling it on every card refresh is cheap; treat it
 * as read-only. Returns null for a player-owned or unknown region.
 * @param {import('./state.js').GameState} state
 * @param {import('../world/generate.js').World} world
 * @param {number} regionId
 * @param {import('../battle/sim.js').PlayerStats} [playerStats]
 * @param {import('../battle/sim.js').EnemyStats} [enemyStats]
 * @returns {ScoutReport|null}
 */
export function scoutReport(state, world, regionId, playerStats, enemyStats) {
  const region = world.regions[regionId];
  if (!region || state.owner[regionId] === PLAYER_FACTION) return null;
  const player = playerStats || playerBattleStats(state, world, regionId);
  const enemy = enemyStats || enemyBattleStats(world, state, regionId);
  const level = sabotageLevel(state, regionId);

  const forts = capturedForts(state, regionId);
  const key = reportKey(player, enemy, state.owner, level, forts);
  let perWorld = reportCache.get(world);
  if (!perWorld) { perWorld = new Map(); reportCache.set(world, perWorld); }
  const hit = perWorld.get(regionId);
  if (hit && hit.key === key) return hit.report;

  let source;
  try {
    source = enemySitesOf(buildArena(world, state.owner, regionId, player, enemy, { forts }), world);
  } catch {
    source = formulaSites(world, state.owner, regionId, enemy);
  }
  const { sites: raw, campTile, enemyFaction, pathFn } = source;
  const rangeMult = towerRangeMult({ arena: region }); // Night: half as far

  const sites = raw.map((s) => {
    const t = world.tiles[s.tile];
    return {
      id: s.id,
      settlement: s.settlement,
      tile: s.tile,
      name: world.settlements[s.settlement]?.name ?? siteKindName(s), // a feature site (DESIGN §10.13) has its kind's name
      type: s.type,
      ...(s.feature ? { feature: s.feature } : {}),
      ...(s.fort ? { fort: s.fort } : {}),
      garrison: s.troops,
      capMult: s.capMult ?? 1,
      defMult: s.defMult ?? 1,
      ...(s.type === 'tower' ? {
        range: (s.range ?? SITE_TYPES.tower.range) * rangeMult,
        volleySec: s.volleySec ?? SITE_TYPES.tower.volleySec,
        volleyKills: s.volleyKills ?? SITE_TYPES.tower.volleyKills,
      } : {}),
      x: t.x,
      y: t.y,
      elev: t.elev ?? 0,
      isKeep: s.type === 'keep',
      owner: s.owner,
      neutral: s.owner !== enemyFaction,
    };
  });

  const faction = world.factions[enemyFaction] || world.factions[region.faction];
  const personality = faction.personality;
  const exposure = routeExposure(sites, world, campTile, player, pathFn);
  const weak = chooseWeakPoint(sites, world, campTile, player, enemy, enemyFaction, exposure);

  const report = {
    regionId,
    sites,
    groups: groupSites(sites, weak.site.id),
    total: sites.reduce((sum, s) => sum + s.garrison, 0),
    faction: {
      id: faction.id, name: faction.name, color: faction.color,
      colorDark: faction.colorDark, colorLight: faction.colorLight, emblem: faction.emblem,
    },
    personality,
    leader: leaderFor(state.seed ?? 0, state.dynasty ? state.dynasty.level : 1, faction.id)?.fullName ?? null,
    personalityLine: INTEL.personalityLines[personality] || '',
    weakPoint: weak.site.id,
    weakPointType: weak.site.type,
    weakPointName: siteKindName(weak.site),
    weakPointReason: weak.reason,
    weakPointGloss: INTEL.glossary.weakPoint, // plain words for the term, shown in the panel (touch has no hover)
    notes: buildNotes(sites, world, campTile, exposure),
    sabotage: level,
  };
  perWorld.set(regionId, { key, report });
  return report;
}

// --- Region card data -----------------------------------------------------------------------------

/**
 * @typedef {Object} IntelPanelData   what ui/intelPanel.js `update()` takes
 * @property {number} regionId
 * @property {number} gold                   current gold, so the panel can say how much is missing
 * @property {boolean} scouted
 * @property {'watchtower'|null} scoutedBy   set when a Watchtower next door did it (no purchase); the panel can say so
 * @property {number} scoutCost              0 = free
 * @property {ScoutReport|null} report       null until scouted
 * @property {number} sabotage               0..sabotageMax
 * @property {number} sabotageMax
 * @property {number} sabotageStep           fraction per step, 0.15
 * @property {number|null} sabotageCost      null when maxed
 */

/**
 * Everything the region card's intel panel needs for one frontier region, in one call. Cheap
 * enough for the 300 ms card refresh (the scout report is cached).
 * @param {import('./state.js').GameState} state
 * @param {import('../world/generate.js').World} world
 * @param {number} regionId
 * @returns {IntelPanelData}
 */
export function intelPanelData(state, world, regionId) {
  const { sabotage: level } = intelOf(state, regionId);
  const scouted = isScoutedOrFree(state, world, regionId);
  const cost = sabotageCost(state, world, regionId);
  return {
    regionId,
    gold: state.gold,
    scouted,
    scoutedBy: scouted && !intelOf(state, regionId).scouted ? 'watchtower' : null,
    scoutCost: scouted ? 0 : scoutCost(state, world, regionId),
    report: scouted ? scoutReport(state, world, regionId) : null,
    sabotage: level,
    sabotageMax: INTEL.sabotage.maxLevel,
    sabotageStep: INTEL.sabotage.step,
    sabotageCost: Number.isFinite(cost) ? cost : null,
  };
}
