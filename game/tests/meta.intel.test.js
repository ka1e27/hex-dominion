// Scout and Sabotage (DESIGN §5.7): costs, gating, the sabotage multiplier, and the contract that
// matters most - the scout report's garrisons ARE the garrisons buildArena places for the battle.
import { test } from 'node:test';
import { FEATURES } from '../config/features.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateWorld } from '../world/generate.js';
import { createGame } from '../meta/state.js';
import { incomePerSec } from '../meta/economy.js';
import { upgradeCost, levelOf } from '../meta/upgrades.js';
import { difficulty, frontier, conquer, playerBattleStats, enemyBattleStats } from '../meta/progression.js';
import { startTroops } from '../battle/garrison.js';
import { buildArena } from '../battle/arena.js';
import { PLAYER_OWNER } from '../battle/owner.js';
import { SITE_TYPES, BATTLE, STRIKE_BACK } from '../config/battle.js';
import { INTEL } from '../config/intel.js';
import { DIFFICULTY, UPGRADE_TUNING } from '../config/meta.js';
import { FORTS } from '../config/frontier.js';
import { THRONE } from '../config/crown.js';
import { ensureBoons2 } from '../meta/boonsState.js';
import { attackArenaOpts } from '../meta/frontier.js';
import { occupy } from '../meta/frontierState.js';
import { towerRangeMult } from '../battle/features.js';
import { leaderFor } from '../meta/leaders.js';
import * as I from '../meta/intel.js';

const worlds = new Map();
function worldFor(seed) {
  if (!worlds.has(seed)) worlds.set(seed, generateWorld(seed));
  return worlds.get(seed);
}

/** A fresh game whose player already holds the `n` cheapest regions (lowest tier first), gold as given. */
function stateWithConquests(seed, n, gold = 0) {
  const world = generateWorld(seed); // fresh object: the report cache is per world identity
  const state = createGame(seed, world, 0);
  for (let i = 0; i < n; i += 1) {
    const front = frontier(state, world).sort((a, b) => world.regions[a].tier - world.regions[b].tier || a - b);
    conquer(state, world, front[0], 0);
  }
  state.gold = gold;
  return { world, state };
}

/** Conquers frontier regions (lowest tier first) until a rival-faction region borders the player. */
function stateAtRivalBorder(seed) {
  const world = generateWorld(seed);
  const state = createGame(seed, world, 0);
  for (let guard = 0; guard < world.regions.length; guard += 1) {
    const front = frontier(state, world);
    const rival = front.find((id) => world.regions[id].faction >= 2);
    if (rival != null) return { world, state, rival };
    front.sort((a, b) => world.regions[a].tier - world.regions[b].tier || a - b);
    conquer(state, world, front[0], 0);
  }
  throw new Error('no rival region ever became a frontier');
}

function plainFrontier(state, world) {
  return frontier(state, world).sort((a, b) => a - b);
}

// --- tutorial ------------------------------------------------------------------------------------

test('tutorial region: scouting it is free, and only it', () => {
  // Seed 3 has several tier-1 Free Folk regions around the start.
  const { world, state } = stateWithConquests(3, 0);
  const front = plainFrontier(state, world);
  assert.ok(front.length >= 2, 'need at least two frontier regions to tell them apart');
  const tutorial = I.tutorialRegionId(state, world);
  assert.ok(front.includes(tutorial));
  assert.equal(world.regions[tutorial].tier, 1);
  assert.equal(world.regions[tutorial].faction, 1);
  assert.equal(I.isTutorialRegion(state, world, tutorial), true);
  assert.equal(I.scoutCost(state, world, tutorial), 0);
  for (const id of front.filter((f) => f !== tutorial)) {
    assert.equal(I.isTutorialRegion(state, world, id), false);
    assert.ok(I.scoutCost(state, world, id) >= INTEL.scout.minCost);
  }
});

test('tutorial region is the easiest frontier region (best ratio, the one the tutorial hint points at)', async () => {
  const { difficulty } = await import('../meta/progression.js');
  const { world, state } = stateWithConquests(3, 0);
  const best = plainFrontier(state, world)
    .map((id) => ({ id, ratio: difficulty(state, world, id).ratio }))
    .sort((a, b) => b.ratio - a.ratio || a.id - b.id)[0];
  assert.equal(I.tutorialRegionId(state, world), best.id);
});

test('tutorial region: free scouting works with no gold, then it is spent; sabotage elsewhere cannot move it', () => {
  const { world, state } = stateWithConquests(3, 0, 0);
  const tutorial = I.tutorialRegionId(state, world);
  assert.equal(I.canScout(state, world, tutorial), true, 'free means affordable at 0 gold');
  assert.deepEqual(I.scout(state, world, tutorial), { cost: 0 });
  assert.equal(state.gold, 0);
  assert.equal(I.isScouted(state, tutorial), true);
  // Whatever intel other regions hold, the free scout stays put.
  const other = plainFrontier(state, world).find((id) => id !== tutorial);
  state.intel[other] = { scouted: true, sabotage: 2 };
  assert.equal(I.tutorialRegionId(state, world), tutorial);
});

test('tutorial region: nothing is free once the realm holds more than its start region', () => {
  const { world, state } = stateWithConquests(3, 1);
  assert.equal(I.tutorialRegionId(state, world), -1);
  for (const id of frontier(state, world)) assert.ok(I.scoutCost(state, world, id) >= INTEL.scout.minCost);
});

// --- scout costs and affordability -----------------------------------------------------------------

test('scoutCost: about 30 s of current income, never below the floor', () => {
  const { world, state } = stateWithConquests(3, 5, 1e9);
  const id = plainFrontier(state, world)[0];
  const income = incomePerSec(state, world);
  const expected = Math.max(INTEL.scout.minCost, Math.round(income * INTEL.scout.incomeSeconds));
  assert.equal(I.scoutCost(state, world, id), expected);
  assert.ok(income * INTEL.scout.incomeSeconds > INTEL.scout.minCost, 'this state should be above the floor');
  // Doubling income (Taxes) doubles the price.
  state.upgrades.taxes = 20; // +100 %
  const doubled = I.scoutCost(state, world, id);
  assert.ok(doubled > expected * 1.5);
  // At the very start (1 gold/s and a bit) it is a pocketful of coins, never below the floor.
  const start = stateWithConquests(3, 0);
  const notTutorial = plainFrontier(start.state, start.world).find((f) => f !== I.tutorialRegionId(start.state, start.world));
  const early = I.scoutCost(start.state, start.world, notTutorial);
  assert.ok(early >= INTEL.scout.minCost && early <= 2 * upgradeCost('steel', 0), `early scout costs ${early} (a couple of first upgrades at most)`);
});

test('scout: pays, sets the flag once, refuses a repeat and refuses when short of gold', () => {
  const { world, state } = stateWithConquests(3, 5, 0);
  const id = plainFrontier(state, world)[0];
  const cost = I.scoutCost(state, world, id);
  assert.equal(I.canScout(state, world, id), false);
  assert.equal(I.scout(state, world, id), false);
  assert.equal(state.gold, 0);
  assert.equal(I.isScouted(state, id), false);

  state.gold = cost - 0.01;
  assert.equal(I.canScout(state, world, id), false, 'a hair short is still short');

  state.gold = cost + 100;
  assert.equal(I.canScout(state, world, id), true);
  const res = I.scout(state, world, id);
  assert.deepEqual(res, { cost });
  assert.equal(state.gold, 100);
  assert.deepEqual(I.intelOf(state, id), { scouted: true, sabotage: 0 });
  assert.equal(I.canScout(state, world, id), false, 'already scouted');
  assert.equal(I.scout(state, world, id), false);
  assert.equal(state.gold, 100, 'a refused scout costs nothing');
});

test('scout: only frontier regions; never your own land, never a region behind the fog', () => {
  const { world, state } = stateWithConquests(3, 2, 1e9);
  const owned = state.owner.findIndex((o) => o === 0);
  assert.equal(I.canScout(state, world, owned), false);
  const front = new Set(frontier(state, world));
  const far = world.regions.find((r) => state.owner[r.id] !== 0 && !front.has(r.id));
  assert.ok(far, 'there is a non-frontier region');
  assert.equal(I.canScout(state, world, far.id), false);
  assert.equal(I.scout(state, world, far.id), false);
  assert.equal(I.canScout(state, world, 9999), false);
});

// --- sabotage costs, gating and the multiplier -----------------------------------------------------------

test('sabotage: requires a scout first, then two steps, then refuses', () => {
  const { world, state } = stateWithConquests(3, 5, 1e9);
  const id = plainFrontier(state, world)[0];
  assert.equal(I.canSabotage(state, world, id), false, 'not scouted');
  assert.equal(I.sabotage(state, world, id), false);
  assert.equal(state.gold, 1e9, 'a refused sabotage costs nothing');

  assert.ok(I.scout(state, world, id));
  assert.equal(I.canSabotage(state, world, id), true);

  const cost1 = I.sabotageCost(state, world, id);
  const goldBefore = state.gold;
  assert.deepEqual(I.sabotage(state, world, id), { cost: cost1, level: 1 });
  assert.equal(state.gold, goldBefore - cost1);
  assert.equal(I.sabotageLevel(state, id), 1);

  const cost2 = I.sabotageCost(state, world, id);
  assert.ok(cost2 > cost1, 'the second step costs more');
  assert.deepEqual(I.sabotage(state, world, id), { cost: cost2, level: 2 });
  assert.equal(I.sabotageLevel(state, id), INTEL.sabotage.maxLevel);

  assert.equal(I.canSabotage(state, world, id), false, 'maxed');
  assert.equal(I.sabotageCost(state, world, id), Infinity);
  const gold = state.gold;
  assert.equal(I.sabotage(state, world, id), false);
  assert.equal(state.gold, gold);
  assert.equal(I.sabotageLevel(state, id), 2);
});

test('sabotage: unaffordable steps are refused without side effects', () => {
  const { world, state } = stateWithConquests(3, 5, 1e9);
  const id = plainFrontier(state, world)[0];
  I.scout(state, world, id);
  const cost = I.sabotageCost(state, world, id);
  state.gold = cost - 1;
  assert.equal(I.canSabotage(state, world, id), false);
  assert.equal(I.sabotage(state, world, id), false);
  assert.equal(state.gold, cost - 1);
  assert.equal(I.sabotageLevel(state, id), 0);
});

test('sabotageCost: max(steelMult x next Steel, incomeSeconds x income), rising with the level', () => {
  const { world, state } = stateWithConquests(3, 5, 0);
  const id = plainFrontier(state, world)[0];
  const income = incomePerSec(state, world);
  for (const steelLevel of [0, 4, 9]) {
    state.upgrades.steel = steelLevel;
    const steel = upgradeCost('steel', levelOf(state, 'steel'));
    for (const level of [0, 1]) {
      state.intel = { [id]: { scouted: true, sabotage: level } };
      const want = Math.round(Math.max(
        INTEL.sabotage.steelMult[level] * steel, INTEL.sabotage.incomeSeconds[level] * income,
      ));
      assert.equal(I.sabotageCost(state, world, id), want, `steel ${steelLevel}, level ${level}`);
    }
  }
});

test('sabotageCost follows the upgrade curve and cannot be gamed by skipping Steel', () => {
  const { world, state } = stateWithConquests(3, 5, 0);
  const id = plainFrontier(state, world)[0];
  const income = incomePerSec(state, world);
  const floor = Math.round(INTEL.sabotage.incomeSeconds[0] * income);

  state.upgrades.steel = 0; // neglected Steel: the cheap Steel term must not make sabotage cheap
  assert.equal(I.sabotageCost(state, world, id), floor);

  state.upgrades.steel = 14; // deep Steel: the price follows the upgrade curve (Steel's own growth per level)
  const deep = I.sabotageCost(state, world, id);
  assert.equal(deep, Math.round(INTEL.sabotage.steelMult[0] * upgradeCost('steel', 14)));
  state.upgrades.steel = 15;
  const deeper = I.sabotageCost(state, world, id);
  assert.ok(deeper / deep > UPGRADE_TUNING.steel.growth - 0.05, `one more Steel level makes sabotage ${deeper / deep}x dearer (Steel grows ${UPGRADE_TUNING.steel.growth}x per level)`);
});

test('sabotage is never a better buy than upgrading Steel', () => {
  // One sabotage step helps one region once; a Steel level helps every region for ever. The step must
  // therefore never be cheaper than the Steel level that comes with the same effect: at least 1x the
  // next Steel level, at every stage of a game.
  const { world, state } = stateWithConquests(3, 5, 0);
  const id = plainFrontier(state, world)[0];
  for (const steelLevel of [0, 2, 5, 8, 12]) {
    state.upgrades.steel = steelLevel;
    assert.ok(I.sabotageCost(state, world, id) >= upgradeCost('steel', steelLevel), `steel level ${steelLevel}`);
  }
});

test('sabotageTroopMult: 1, 0.85, 0.70 and never outside the configured range', () => {
  const state = { intel: {} };
  assert.equal(I.sabotageTroopMult(state, 3), 1);
  state.intel[3] = { scouted: true, sabotage: 1 };
  assert.ok(Math.abs(I.sabotageTroopMult(state, 3) - 0.85) < 1e-12);
  state.intel[3] = { scouted: true, sabotage: 2 };
  assert.ok(Math.abs(I.sabotageTroopMult(state, 3) - 0.7) < 1e-12);
  assert.equal(I.sabotageTroopMult(state, 4), 1, 'other regions are untouched');
  // A tampered save cannot push it past the configured maximum, or below zero.
  state.intel[3] = { scouted: true, sabotage: 99 };
  assert.ok(Math.abs(I.sabotageTroopMult(state, 3) - (1 - INTEL.sabotage.step * INTEL.sabotage.maxLevel)) < 1e-12);
  state.intel[3] = { scouted: true, sabotage: -5 };
  assert.equal(I.sabotageTroopMult(state, 3), 1);
  state.intel[3] = { scouted: true, sabotage: Number.NaN };
  assert.equal(I.sabotageTroopMult(state, 3), 1);
  assert.equal(I.sabotageTroopMult({}, 3), 1, 'a state with no intel table at all');
});

// --- the scout report ----------------------------------------------------------------------------------

function arenaEnemySites(world, state, regionId, player, enemy) {
  const arena = buildArena(world, state.owner, regionId, player, enemy);
  return arena.sites.filter((s) => s.owner !== PLAYER_OWNER && s.type !== 'camp');
}

/** buildArena throws for a graph-adjacent region with no passable border tile (all-mountain edge). */
function attackable(world, state, regionId, player, enemy) {
  try { buildArena(world, state.owner, regionId, player, enemy); return true; } catch { return false; }
}

test('scoutReport garrisons are EXACTLY the starting troops buildArena places (every frontier region, two worlds)', () => {
  for (const seed of [3, 7]) {
    for (const conquests of [0, 6]) {
      const { world, state } = stateWithConquests(seed, conquests);
      for (const id of plainFrontier(state, world)) {
        const player = playerBattleStats(state, world);
        const enemy = enemyBattleStats(world, state, id);
        if (!attackable(world, state, id, player, enemy)) continue;
        const report = I.scoutReport(state, world, id, player, enemy);
        const expected = arenaEnemySites(world, state, id, player, enemy);
        assert.equal(report.sites.length, expected.length, `region ${id}: same number of sites`);
        assert.deepEqual(
          report.sites.map((s) => [s.id, s.settlement, s.type, s.garrison]),
          expected.map((s) => [s.id, s.settlement, s.type, s.troops]),
          `seed ${seed}, ${conquests} conquests, region ${id}`,
        );
      }
    }
  }
});

test('scoutReport: rival regions keep neutral Free Folk hamlets at base strength, like the arena', () => {
  const { world, state, rival } = stateAtRivalBorder(7);
  const player = playerBattleStats(state, world);
  const enemy = enemyBattleStats(world, state, rival);
  const report = I.scoutReport(state, world, rival, player, enemy);
  const arenaSites = arenaEnemySites(world, state, rival, player, enemy);
  assert.deepEqual(report.sites.map((s) => s.garrison), arenaSites.map((s) => s.troops));
  const neutral = report.sites.filter((s) => s.neutral);
  for (const s of neutral) {
    assert.equal(s.type, 'hamlet');
    assert.equal(s.owner, 1);
    assert.equal(s.garrison, BATTLE.enemyStart.hamlet, 'neutral hamlets start at the base garrison, never scaled by tier');
  }
  for (const s of report.sites.filter((x) => !x.neutral)) assert.equal(s.owner, world.regions[rival].faction);
  assert.equal(report.faction.id, world.regions[rival].faction);
  assert.equal(report.personality, world.factions[world.regions[rival].faction].personality);
  assert.equal(report.personalityLine, INTEL.personalityLines[report.personality]);
  // the Free Folk past the first ring say that their keep answers a capture (PLAN-PHASE23 23F); the first ring's do not
  for (const r of world.regions.filter((x) => x.faction === 1 && state.owner[x.id] !== 0)) {
    const line = I.scoutReport(state, world, r.id, playerBattleStats(state, world), enemyBattleStats(world, state, r.id)).personalityLine;
    assert.equal(line, r.tier >= STRIKE_BACK.fromTier ? INTEL.personalityLines.strikesBack : INTEL.personalityLines.passive, `${r.name}, tier ${r.tier}`);
  }
  // the leader who speaks for that rival (PLAN-PHASE19 19H), the one of this dynasty; the Free Folk have a Reeve
  assert.equal(report.leader, leaderFor(state.seed, state.dynasty.level, report.faction.id).fullName);
  const third = structuredClone(state);
  third.dynasty.level = 3;
  const { leader } = I.scoutReport(third, structuredClone(world), rival, player, enemy); // (a dynasty has a world of its own)
  assert.equal(leader, leaderFor(state.seed, 3, report.faction.id).fullName);
  assert.notEqual(leader, report.leader);
  const folk = frontier(state, world).find((id) => state.owner[id] === 1);
  assert.equal(I.scoutReport(state, world, folk, player, enemyBattleStats(world, state, folk)).leader, leaderFor(state.seed, state.dynasty.level, 1).fullName);
});

test('contract: applying sabotageTroopMult to enemyStats.troopMult and capMult before buildArena cuts garrisons by 15% and 30%', () => {
  const { world, state, rival } = stateAtRivalBorder(7);
  const region = rival;
  const player = playerBattleStats(state, world);
  const baseEnemy = enemyBattleStats(world, state, region);
  const baseline = arenaEnemySites(world, state, region, player, baseEnemy);
  const sites = baseline.filter((s) => s.owner === world.regions[region].faction);
  assert.ok(sites.length >= 2, 'the region has enemy-owned sites');

  for (const [level, cut] of [[1, 0.15], [2, 0.30]]) {
    const local = { intel: { [region]: { scouted: true, sabotage: level } } };
    const k = I.sabotageTroopMult(local, region);
    const enemy = { ...baseEnemy, troopMult: baseEnemy.troopMult * k, capMult: baseEnemy.capMult * k };
    const weakened = arenaEnemySites(world, state, region, player, enemy);
    assert.equal(weakened.length, baseline.length);
    weakened.forEach((site, i) => {
      const before = baseline[i];
      if (before.owner === world.regions[region].faction) {
        assert.ok(Math.abs(site.troops - before.troops * (1 - cut)) < 1e-9,
          `${before.type}: ${before.troops} -> ${site.troops} should be -${cut * 100}%`);
      } else {
        assert.equal(site.troops, before.troops, 'neutral Free Folk hamlets are not sabotaged');
      }
    });
    // ... and the scout report reflects exactly the same numbers.
    const report = I.scoutReport(state, world, region, player, enemy);
    assert.deepEqual(report.sites.map((s) => s.garrison), weakened.map((s) => s.troops));
  }
});

test('scoutReport is deterministic, JSON-safe and read-only friendly', () => {
  const a = stateWithConquests(7, 6);
  const b = stateWithConquests(7, 6);
  for (const id of plainFrontier(a.state, a.world)) {
    const ra = I.scoutReport(a.state, a.world, id);
    const rb = I.scoutReport(b.state, b.world, id);
    assert.deepEqual(ra, rb, 'same seed and state, separate worlds: identical report');
    assert.deepEqual(JSON.parse(JSON.stringify(ra)), ra, 'plain JSON only');
    assert.equal(I.scoutReport(a.state, a.world, id), ra, 'cached: the same object comes back');
  }
});

test('scoutReport cache is invalidated by ownership, sabotage and player stats', () => {
  const { world, state } = stateWithConquests(7, 3);
  const id = plainFrontier(state, world)[0];
  const first = I.scoutReport(state, world, id);
  assert.equal(first.sabotage, 0);
  // A real sabotage: emulate what enemyBattleStats will do once Balance applies the multiplier.
  const player = playerBattleStats(state, world);
  const enemy = enemyBattleStats(world, state, id);
  const cut = I.scoutReport(state, world, id, player, { ...enemy, troopMult: enemy.troopMult * 0.7, capMult: enemy.capMult * 0.7 });
  assert.notEqual(cut, first);
  assert.ok(cut.total < first.total);
  const better = I.scoutReport(state, world, id, { ...player, atk: player.atk * 2 }, enemy);
  assert.notEqual(better, first);
  // Back to the original inputs: recomputed, equal to the first result.
  assert.deepEqual(I.scoutReport(state, world, id, player, enemy), first);
});

test('scoutReport: null for your own land and unknown regions; works on a non-adjacent region via the formula', () => {
  const { world, state } = stateWithConquests(3, 2);
  const owned = state.owner.findIndex((o) => o === 0);
  assert.equal(I.scoutReport(state, world, owned), null);
  assert.equal(I.scoutReport(state, world, 12345), null);
  const front = new Set(frontier(state, world));
  const far = world.regions.find((r) => state.owner[r.id] !== 0 && !front.has(r.id));
  const report = I.scoutReport(state, world, far.id);
  assert.ok(report && report.sites.length === far.settlements.length);
});

test('scoutReport shape: keep first in groups, chips add up, at most two notes, valid weak point', () => {
  for (const seed of [3, 7]) {
    const { world, state } = stateWithConquests(seed, 6);
    for (const id of plainFrontier(state, world)) {
      const r = I.scoutReport(state, world, id);
      assert.equal(r.regionId, id);
      assert.equal(r.sites.filter((s) => s.isKeep).length, 1);
      assert.equal(r.groups[0].type, 'keep');
      assert.equal(r.groups.reduce((n, g) => n + g.count, 0), r.sites.length);
      assert.ok(Math.abs(r.total - r.sites.reduce((n, s) => n + s.garrison, 0)) < 1e-9);
      assert.ok(r.notes.length <= INTEL.maxNotes && r.notes.every((n) => n.length > 0 && n.length <= 48));
      const weak = r.sites.find((s) => s.id === r.weakPoint);
      assert.ok(weak, 'the weak point is one of the sites');
      assert.equal(r.weakPointType, weak.type);
      assert.ok(r.weakPointReason.length > 0);
      // The keep is the objective, not the first strike, whenever there is anything else to take.
      const candidates = r.sites.filter((s) => !s.isKeep && !s.neutral);
      if (candidates.length > 0) assert.ok(candidates.some((s) => s.id === weak.id));
      for (const s of r.sites) {
        const tile = world.tiles[s.tile];
        assert.equal(s.x, tile.x);
        assert.equal(s.y, tile.y);
        assert.equal(s.elev, tile.elev);
        // a feature site (DESIGN §10.13) carries its kind's name; settlements their own
        const featureOf = { gate: 'gate', shrine: 'shrine', bandit: 'bandit', tower: 'ancientTower' };
        assert.equal(s.name, s.settlement >= 0 ? world.settlements[s.settlement].name : FEATURES.copy.siteNames[featureOf[s.type]]);
      }
      assert.ok(r.personalityLine.length > 0 && r.personalityLine.length <= 56);
    }
  }
});

// --- the report is the battle's own field (PLAN-PHASE17 17M) --------------------------------------------

/** Every region of a dynasty, a Crown and an archipelago continent as if you stood at its border: [world, state, region, report]. */
let varied = null;
function variedRegions() {
  if (varied) return varied;
  varied = [];
  for (const [seed, opts] of [[2, { dynasty: 4 }], [11, { dynasty: 7, crownOfAges: true }], [3, { dynasty: 5, archipelago: true }]]) {
    const world = generateWorld(seed, opts);
    const state = createGame(seed, world, 0);
    state.dynasty.level = opts.dynasty;
    for (const region of world.regions) {
      if (state.owner[region.id] === 0) continue;
      const at = { ...state, owner: state.owner.map((o, id) => (region.neighbors.includes(id) ? 0 : o)) };
      if (!attackable(world, at, region.id, playerBattleStats(at, world, region.id), enemyBattleStats(world, at, region.id))) continue;
      varied.push([world, at, region, I.scoutReport(at, world, region.id)]);
    }
  }
  return varied;
}

test('every kind of site is named, never by its code word; the Throne\'s three Champions are one chip', () => {
  const labels = new Set();
  let thrones = 0;
  for (const [, , region, r] of variedRegions()) {
    for (const g of r.groups) labels.add(g.label);
    for (const s of r.sites) assert.match(s.name, /^[A-Z]/, `${s.type} ${s.feature}`);
    const weak = r.sites.find((s) => s.id === r.weakPoint);
    const marked = r.groups.filter((g) => g.weak);
    assert.equal(marked.length, weak.isKeep ? 0 : 1, 'one chip is the weak point, never the keep');
    if (marked.length) assert.deepEqual([marked[0].label, Math.round(marked[0].garrison)], [r.weakPointName, Math.round(weak.garrison)]);
    if (region.throne) {
      thrones += 1;
      assert.equal(r.groups.find((g) => g.label === 'Champion').count, 3);
      assert.deepEqual(r.sites.filter((s) => s.feature === 'champion').map((s) => s.name), THRONE.champions.map((c) => c.name));
    }
  }
  assert.equal(thrones, 1);
  assert.deepEqual([...labels].sort(), ['Ancient Tower', 'Bandit Camp', 'Champion', 'Fort', 'Gate', 'Hamlet', 'Harbour', 'Keep', 'Shrine', 'Tower', 'Town', 'Village']);
});

test('composition chips: one per kind and garrison; the one that holds the weak point is marked, never the keep', () => {
  const sites = [site(1, 0, 'keep', 35), site(2, 1, 'tower', 10), site(3, 2, 'tower', 10, { feature: 'ancientTower' }), site(4, 3, 'village', 12), site(5, 4, 'village', 12)];
  assert.deepEqual(I.groupSites(sites, 3).map((g) => [g.label, g.count, g.plain, g.weak]),
    [['Keep', 1, true, false], ['Tower', 1, true, false], ['Ancient Tower', 1, false, true], ['Village', 2, true, false]]);
  assert.ok(I.groupSites(sites, 1).every((g) => !g.weak), 'the keep is the objective, not a first strike');
});

test('notes: a Gate bars the keep, so the report says so first and never calls it a straight fight', () => {
  let gates = 0;
  for (const [, , region, r] of variedRegions()) {
    assert.ok(r.notes.length <= INTEL.maxNotes && r.notes.every((n) => n.length <= 48), r.notes.join(' | '));
    if (!r.sites.some((s) => s.type === 'gate')) continue;
    gates += 1;
    assert.equal(r.notes[0], region.throne ? 'Champions first, then the Gate, then the keep' : 'The Gate bars the keep: take it first');
    assert.ok(!r.notes.some((n) => /straight fight/.test(n)));
  }
  assert.ok(gates >= 8, `${gates} regions with a Gate`);
});

test('a tower reaches as far in the report as in the battle: an Ancient Tower further, at Night half as far', () => {
  const seen = new Set();
  for (const [world, state, region, r] of variedRegions()) {
    const arena = buildArena(world, state.owner, region.id, playerBattleStats(state, world, region.id), enemyBattleStats(world, state, region.id));
    for (const s of r.sites.filter((x) => x.type === 'tower')) {
      const real = arena.sites[s.id];
      assert.equal(s.range, (real.range ?? SITE_TYPES.tower.range) * towerRangeMult({ arena }), `${region.type} ${region.twist}`);
      assert.equal(s.volleyKills / s.volleySec, (real.volleyKills ?? SITE_TYPES.tower.volleyKills) / (real.volleySec ?? SITE_TYPES.tower.volleySec));
      seen.add(`${s.feature || 'plain'}${region.twist === 'night' ? ' at night' : ''}`);
    }
  }
  assert.ok(seen.has('ancientTower') && seen.has('plain') && seen.has('plain at night'), [...seen].join(', '));
  // the reach decides which routes are under fire, and what the note says
  const world = hexWorld([[0, 0], [6, 0], [3, 4]]);
  const at = (extra) => I.routeExposure([site(1, 1, 'keep', 35), site(2, 2, 'tower', 10, extra)], world, world.tiles[0], PLAYER).get(1);
  assert.equal(at({}).towers, 0, 'a plain tower four hexes off covers nothing');
  assert.equal(at({ range: 4 }).towers, 1);
  assert.ok(at({ range: 4, volleySec: 0.25, volleyKills: 2 }).troops > at({ range: 4 }).troops * 3.9, 'and at its own rate');
  const note = (...towers) => I.buildNotes([site(1, 1, 'keep', 35), ...towers], world, world.tiles[0], new Map())[0];
  assert.equal(note(site(2, 2, 'tower', 10)), 'A tower shoots within 2.6 hexes');
  assert.equal(note(site(2, 2, 'tower', 10, { range: 4 })), 'A tower shoots within 4 hexes');
  assert.equal(note(site(2, 2, 'tower', 10, { range: 1.3 }), site(3, 1, 'tower', 10, { range: 1.3 })), '2 towers shoot within 1.3 hexes');
  assert.equal(note(site(2, 2, 'tower', 10, { range: 4 }), site(3, 1, 'tower', 10, { range: 2.6 })), '2 towers shoot up to 4 hexes');
});

test('an occupied region: the report has the Arrow Tower and the Walls its occupier took from you, as the battle has', () => {
  const { world, state } = stateWithConquests(7, 6);
  const id = state.owner.findIndex((o, r) => o === 0 && r !== world.startRegion && world.regions[r].neighbors.some((n) => state.owner[n] === 0));
  state.forts = { [id]: [{ type: 'tower', level: 2 }, { type: 'walls', level: 1 }] };
  occupy(state, world, id, 2, 0);
  const player = playerBattleStats(state, world, id);
  const enemy = enemyBattleStats(world, state, id);
  const arena = buildArena(world, state.owner, id, player, enemy, attackArenaOpts(state, world, id));
  const report = I.scoutReport(state, world, id);
  assert.deepEqual(
    report.sites.map((s) => [s.id, s.type, s.garrison, s.defMult]),
    arena.sites.filter((s) => s.owner !== PLAYER_OWNER).map((s) => [s.id, s.type, s.troops, s.defMult ?? 1]),
  );
  const tower = report.sites.find((s) => s.fort === 'tower');
  assert.deepEqual([tower.name, tower.range], ['Arrow Tower', FORTS.effects.tower.range[1]]);
  assert.ok(report.groups.some((g) => g.label === 'Arrow Tower'));
  assert.equal(report.notes[0], `Your old Walls: the keep defends at ${Math.round(SITE_TYPES.keep.def * FORTS.effects.walls.defMult[0] * 10) / 10}\u00d7`);
  // the captured works change: the report follows them
  state.occupation[id].forts = [];
  const bare = I.scoutReport(state, world, id);
  assert.ok(!bare.sites.some((s) => s.fort) && !/Walls/.test(bare.notes.join()));
});

test('a Boon that thins the keep (Kingslayer) shows in the report at once', () => {
  const { world, state, rival } = stateAtRivalBorder(7);
  const keepOf = () => I.scoutReport(state, world, rival).sites.find((s) => s.isKeep).garrison;
  const before = keepOf();
  ensureBoons2(state).owned.push('kingslayer');
  const inBattle = buildArena(world, state.owner, rival, playerBattleStats(state, world, rival), enemyBattleStats(world, state, rival))
    .sites.find((s) => s.type === 'keep' && s.owner !== PLAYER_OWNER).troops;
  assert.ok(inBattle < before * 0.9);
  assert.equal(keepOf(), inBattle);
});

test('weak point: veterans and captured Walls count (defence), not only the garrison', () => {
  const world = hexWorld([[0, 0], [3, 0], [0, 3], [9, 9]]);
  const first = (defMult) => I.chooseWeakPoint([site(1, 3, 'keep', 35), site(2, 1, 'bandit', 9, { defMult }), site(3, 2, 'village', 14)], world, world.tiles[0], PLAYER, ENEMY, 2).site.id;
  assert.equal(first(1), 2, 'nine plain troops are softer than fourteen');
  assert.equal(first(1.69), 3, 'nine veterans are not');
});

// --- weak point heuristic (synthetic geometry, hand-checkable) ------------------------------------------

function hexWorld(points) {
  // world.tiles[i] = axial (q, r); tile index = position in the list.
  return { tiles: points.map(([q, r]) => ({ q, r })) };
}
const PLAYER = { atk: 1, def: 1, speed: 1, capBonus: 0 };
const ENEMY = { atk: 1, def: 1, growth: 1, troopMult: 1 };
function site(id, tile, type, garrison, extra = {}) {
  return { id, tile, type, garrison, isKeep: type === 'keep', owner: 2, neutral: false, ...extra };
}

test('weak point: the softest non-keep site wins; the keep and neutral hamlets are never chosen while others exist', () => {
  const world = hexWorld([[0, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0]]);
  const camp = world.tiles[0];
  const sites = [
    site(1, 5, 'keep', 35),
    site(2, 1, 'fort', 22),                       // 22 x 1.8 = 39.6
    site(3, 2, 'village', 12),                    // 12 x 1.0 (+ growth on the march)
    site(4, 3, 'hamlet', 3, { owner: 1, neutral: true }), // tiny, but neutral: skipped
  ];
  const { site: weak } = I.chooseWeakPoint(sites, world, camp, PLAYER, ENEMY, 2);
  assert.equal(weak.id, 3);
});

test('weak point: arrow losses on the way in make a site costly', () => {
  // Two villages with the same garrison at the same distance; the route to one crosses a tower's range.
  const world = hexWorld([[0, 0], [3, 0], [0, 3], [9, 9], [1, 0]]);
  const camp = world.tiles[0];
  const sites = [
    site(1, 3, 'keep', 35),
    site(2, 1, 'village', 12),
    site(3, 2, 'village', 12),
    site(4, 4, 'tower', 10),
  ];
  const exposure = new Map([[2, { troops: 28, towers: 1 }], [3, { troops: 0, towers: 0 }], [4, { troops: 12, towers: 1 }]]);
  const { site: weak, reason } = I.chooseWeakPoint(sites, world, camp, PLAYER, ENEMY, 2, exposure);
  assert.equal(weak.id, 3, 'the village whose route is not shot at');
  assert.match(reason, /tower/i);
});

test('routeExposure: counts route tiles inside a tower range, in seconds x kills per second', () => {
  // Camp (0,0), village (6,0), a tower at (3,1): route tiles q=2..5 on r=0 are within 2 hexes of it (2.6 range).
  const world = hexWorld([[0, 0], [6, 0], [3, 1], [0, 6]]);
  const camp = world.tiles[0];
  const sites = [
    site(1, 1, 'village', 12),
    site(2, 2, 'tower', 10),
    site(3, 3, 'village', 12),   // (0,6): the route heads away from the tower
  ];
  const ex = I.routeExposure(sites, world, camp, PLAYER);
  const { volleySec, volleyKills } = SITE_TYPES.tower;
  const perTile = (1 / (BATTLE.baseSpeed * PLAYER.speed)) * (volleyKills / volleySec);
  assert.ok(Math.abs(ex.get(1).troops - 4 * perTile) < 1e-9, 'four route tiles under fire');
  assert.equal(ex.get(1).towers, 1);
  assert.equal(ex.get(3).troops, 0, 'a route away from the tower is free');
  assert.equal(ex.get(3).towers, 0);
  // Attacking the tower itself adds its own fire for a few seconds.
  assert.ok(ex.get(2).troops > INTEL.weakPoint.towerFightSec * (volleyKills / volleySec) - 1e-9);
  // No towers, no losses, whatever the route.
  const none = I.routeExposure([site(1, 1, 'village', 12)], world, camp, PLAYER);
  assert.equal(none.get(1).troops, 0);
  // Faster armies spend less time under the arrows.
  const fast = I.routeExposure(sites, world, camp, { ...PLAYER, speed: 2 });
  assert.ok(fast.get(1).troops < ex.get(1).troops);
});

test('notes: most useful first, at most two, and never empty', () => {
  const world = hexWorld([[0, 0], [3, 0], [6, 0], [9, 0], [12, 0], [15, 0]]);
  const camp = world.tiles[0];
  const keep = site(1, 5, 'keep', 35);
  const guarded = new Map([[1, { troops: 20, towers: 2 }]]);
  // A guarded keep road outranks a fort, which outranks neutral hamlets and towns.
  const many = [keep, site(2, 1, 'fort', 22), site(3, 2, 'tower', 10), site(4, 3, 'town', 18),
    site(5, 4, 'hamlet', 8, { owner: 1, neutral: true })];
  assert.deepEqual(I.buildNotes(many, world, camp, guarded), ['2 towers guard the keep road', 'Fort defends at 1.8\u00d7']);
  assert.equal(I.buildNotes(many, world, camp, new Map())[0], 'Fort defends at 1.8\u00d7');
  // Nothing special: a plain line rather than an empty box.
  const plain = [site(1, 1, 'keep', 35), site(2, 2, 'village', 12)];
  assert.deepEqual(I.buildNotes(plain, world, camp, new Map()), ['No walls or towers: a straight fight']);
  // A far-off keep earns the long-march note when nothing else is going on.
  const far = [site(1, 5, 'keep', 35), site(2, 2, 'village', 12)];
  assert.match(I.buildNotes(far, world, camp, new Map())[0], /^Long march: keep is 15 hexes from camp$/);
  // Neutral hamlets and forts read naturally in the plural.
  const plural = [keep, site(2, 1, 'fort', 22), site(3, 2, 'fort', 22)];
  assert.equal(I.buildNotes(plural, world, camp, new Map())[0], 'Forts defend at 1.8\u00d7');
});

test('weak point: nearer the War Camp beats farther when everything else is equal', () => {
  const world = hexWorld([[0, 0], [2, 0], [6, 0], [8, 0]]);
  const camp = world.tiles[0];
  const sites = [site(1, 3, 'keep', 35), site(2, 1, 'village', 12), site(3, 2, 'village', 12)];
  assert.equal(I.chooseWeakPoint(sites, world, camp, PLAYER, ENEMY, 2).site.id, 2);
});

test('weak point: falls back to the keep when nothing else can be taken', () => {
  const world = hexWorld([[0, 0], [3, 0]]);
  const sites = [site(1, 1, 'keep', 35)];
  const { site: weak, reason } = I.chooseWeakPoint(sites, world, world.tiles[0], PLAYER, ENEMY, 2);
  assert.equal(weak.id, 1);
  assert.match(reason, /keep/i);
});

test('weak point: a fort (defence 1.8) is judged by garrison x defence, not garrison alone', () => {
  const world = hexWorld([[0, 0], [2, 0], [2, 1], [7, 0]]);
  const camp = world.tiles[0];
  const sites = [
    site(1, 3, 'keep', 35),
    site(2, 1, 'fort', 15),     // 15 troops but 1.8x defence = 27
    site(3, 2, 'village', 20),  // 20 troops at 1.0x = 20 < 27
  ];
  assert.equal(I.chooseWeakPoint(sites, world, camp, PLAYER, ENEMY, 2).site.id, 3);
  assert.ok(SITE_TYPES.fort.def > 1.2);
});

// --- reset, clear, sanitise, panel data ---------------------------------------------------------------------

test('resetIntel and clearRegionIntel', () => {
  const state = { intel: { 2: { scouted: true, sabotage: 1 }, 5: { scouted: true, sabotage: 0 } } };
  I.clearRegionIntel(state, 2);
  assert.deepEqual(state.intel, { 5: { scouted: true, sabotage: 0 } });
  I.clearRegionIntel(state, 99); // harmless
  I.clearRegionIntel({}, 1); // harmless with no table
  assert.equal(I.resetIntel(state), state);
  assert.deepEqual(state.intel, {});
  assert.equal(I.sabotageTroopMult(state, 5), 1);
});

test('conquest clears intel: after clearRegionIntel the region reads as never scouted', () => {
  const { world, state } = stateWithConquests(3, 5, 1e9);
  const id = plainFrontier(state, world)[0];
  I.scout(state, world, id);
  I.sabotage(state, world, id);
  conquer(state, world, id, 0);
  I.clearRegionIntel(state, id);
  assert.deepEqual(I.intelOf(state, id), { scouted: false, sabotage: 0 });
  assert.ok(!(id in state.intel));
});

test('ensureIntel creates a missing table defensively and leaves an existing one alone', () => {
  const state = {};
  const table = I.ensureIntel(state);
  assert.deepEqual(table, {});
  table[1] = { scouted: true, sabotage: 0 };
  assert.equal(I.ensureIntel(state), table);
  const broken = { intel: [1, 2, 3] };
  assert.deepEqual(I.ensureIntel(broken), {});
  assert.deepEqual(I.intelOf({}, 4), { scouted: false, sabotage: 0 });
});

test('a game state with no intel table still works end to end (old saves)', () => {
  const { world, state } = stateWithConquests(3, 5, 1e9);
  delete state.intel;
  const id = plainFrontier(state, world)[0];
  assert.equal(I.isScouted(state, id), false);
  assert.ok(I.scout(state, world, id));
  assert.ok(state.intel && state.intel[id].scouted);
});

test('sanitizeIntel keeps only plausible entries, clamps levels and implies scouted', () => {
  const clean = I.sanitizeIntel({
    3: { scouted: true, sabotage: 1 },
    4: { scouted: false, sabotage: 2 },        // sabotage implies scouted
    5: { scouted: true, sabotage: 99 },        // clamped
    6: { scouted: false, sabotage: 0 },        // nothing to remember
    '-1': { scouted: true, sabotage: 1 },      // not a region id
    x: { scouted: true },
    7: 'nope',
    8: null,
    9: { scouted: 1, sabotage: 'two' },        // truthy scouted, junk level
  });
  assert.deepEqual(clean, {
    3: { scouted: true, sabotage: 1 },
    4: { scouted: true, sabotage: 2 },
    5: { scouted: true, sabotage: 2 },
    9: { scouted: true, sabotage: 0 },
  });
  for (const junk of [null, undefined, 'x', 5, [], [1, 2]]) assert.deepEqual(I.sanitizeIntel(junk), {});
});

test('state.intel survives a JSON round trip (the save format)', () => {
  const { world, state } = stateWithConquests(3, 5, 1e9);
  const id = plainFrontier(state, world)[0];
  I.scout(state, world, id);
  I.sabotage(state, world, id);
  const copy = JSON.parse(JSON.stringify(state));
  assert.deepEqual(I.intelOf(copy, id), { scouted: true, sabotage: 1 });
  assert.deepEqual(I.sanitizeIntel(copy.intel), copy.intel);
});

// PLAN-PHASE18 18D: the numbers of the law are measured (tools/defeatAudit.mjs); these tests pin what the game makes of them
const attack = (regionId, powerAtAttack, result = 'lose', lost = 0) => ({ regionId, powerAtAttack, battle: { result, stats: { lost }, player: { campTroops: 40 } } });

test('a region remembers the attacks lost there: the same attack again is worth a third, a fifth, a seventh of the card\'s chance, until the army has clearly grown', () => {
  const state = { intel: {}, stats: { battlesWon: 1 } };
  const again = (power, winChance = 0.9) => I.chanceAgain(state, 4, { power, winChance });
  const near = (got, want) => assert.ok(Math.abs(got - want) < 1e-9, `${got} for ${want}`);
  assert.equal(again(200), null, 'never lost to');
  I.rememberDefeat(state, attack(4, 200));
  near(again(200), 0.3);
  near(again(200, 0.3), 0.1);
  near(again(150), 0.3); // a weaker army (its General wounded) has no better odds than the one that lost
  near(again(205), 0.45); // an army 2.5 % stronger: the defeat weighs half as much
  assert.ok(again(210) > 0.5 && again(220) > again(210), 'better with every upgrade');
  assert.ok(again(224) > 0.66 && again(226) === null, 'and an eighth stronger, the card is right again');
  I.rememberDefeat(state, attack(4, 200));
  near(again(200), 0.18);
  assert.ok(again(230) < 0.6 && again(250) < 0.68, 'beaten twice it takes more');
  assert.equal(again(260), null);
  I.rememberDefeat(state, attack(4, 150));
  near(again(150), 0.9 / 7);
  assert.ok(again(200) > 0.9 / 7 && again(200) < 0.18, `the defeat of the weaker army says less of the stronger one: ${again(200)}`);
  assert.equal(I.chanceAgain(state, 5, { power: 200, winChance: 0.9 }), null, 'its neighbour is not concerned');
  assert.equal(I.chanceAgain(state, 4, { power: 200, winChance: 0.9, surrender: true }), null, 'nor one that lays down its arms');
  for (let i = 0; i < 20; i += 1) I.rememberDefeat(state, attack(4, 300 + i));
  assert.equal(I.defeatsAt(state, 4).length, INTEL.defeat.keep);
  assert.equal(I.defeatsAt(state, 4).at(-1), 319, 'the last ones are kept');
});

test('what counts as a defeat: a battle lost, or a retreat after half of the War Camp fell; none before the first battle is won, none whose army is not known', () => {
  const state = { intel: {}, stats: { battlesWon: 1 } };
  const after = (run) => { state.intel = {}; I.rememberDefeat(state, run); return I.defeatsAt(state, 4); };
  assert.deepEqual(after(attack(4, 200, 'lose', 0)), [200]);
  assert.deepEqual(after(attack(4, 200, 'retreat', 19)), [], 'a change of mind');
  assert.deepEqual(after(attack(4, 200, 'retreat', 20)), [200], 'given up');
  assert.deepEqual(after(attack(4, undefined)), [], 'a battle saved before the game kept its Army Power');
  assert.deepEqual(state.intel, {}, 'and no empty entry');
  state.stats.battlesWon = 0;
  assert.deepEqual(after(attack(4, 200)), []);
});

test('a defeat stays through scouting, Sabotage and a save, tells nobody that the region was scouted, and goes with its conquest', () => {
  const { world, state } = stateWithConquests(3, 5, 1e9);
  state.stats.battlesWon = 1;
  const id = plainFrontier(state, world)[0];
  const saved = () => I.sanitizeIntel(JSON.parse(JSON.stringify(state.intel)));
  I.rememberDefeat(state, attack(id, 200));
  assert.deepEqual(saved(), state.intel, 'a save opens as it was written');
  assert.deepEqual(I.intelOf(state, id), { scouted: false, sabotage: 0 });
  assert.equal(I.isScouted(state, id), false);
  I.scout(state, world, id);
  I.sabotage(state, world, id);
  assert.deepEqual(I.intelOf(state, id), { scouted: true, sabotage: 1 });
  assert.deepEqual(I.defeatsAt(state, id), [200]);
  I.rememberDefeat(state, attack(id, 210));
  assert.deepEqual(I.intelOf(state, id), { scouted: true, sabotage: 1 }, 'and what was paid for stays through a defeat');
  assert.deepEqual(saved(), state.intel);
  conquer(state, world, id, 0);
  assert.deepEqual(I.defeatsAt(state, id), []);
  // whatever a save holds
  assert.deepEqual(I.sanitizeIntel({ 1: { lost: [120, 0, -3, null, '7', 130] }, 2: { lost: [] }, 3: { lost: 'x' }, 4: { scouted: true, lost: { 0: 5 } }, 5: { lost: Array(30).fill(9) } }), {
    1: { scouted: false, sabotage: 0, lost: [120, 130] },
    4: { scouted: true, sabotage: 0 },
    5: { scouted: false, sabotage: 0, lost: Array(INTEL.defeat.keep).fill(9) },
  });
});

test('intelPanelData: unscouted, scouted and maxed', () => {
  const { world, state } = stateWithConquests(7, 3, 1e9);
  const id = plainFrontier(state, world)[0];

  let d = I.intelPanelData(state, world, id);
  assert.equal(d.regionId, id);
  assert.equal(d.scouted, false);
  assert.equal(d.report, null);
  assert.equal(d.scoutCost, I.scoutCost(state, world, id));
  assert.equal(d.sabotage, 0);
  assert.equal(d.sabotageMax, INTEL.sabotage.maxLevel);
  assert.equal(d.sabotageStep, INTEL.sabotage.step);
  assert.equal(d.sabotageCost, I.sabotageCost(state, world, id));
  assert.equal(d.gold, 1e9);

  I.scout(state, world, id);
  d = I.intelPanelData(state, world, id);
  assert.equal(d.scouted, true);
  assert.equal(d.scoutCost, 0);
  assert.equal(d.report.regionId, id);

  I.sabotage(state, world, id);
  I.sabotage(state, world, id);
  d = I.intelPanelData(state, world, id);
  assert.equal(d.sabotage, 2);
  assert.equal(d.sabotageCost, null, 'maxed: no next price');
  assert.deepEqual(JSON.parse(JSON.stringify(d)), d);
});

test('chanceAfterSabotage: the win chance the card shows once the next step is paid for, asked without paying (PLAN-PHASE17 17O)', () => {
  const { world, state } = stateWithConquests(7, 6, 1e9);
  for (const id of plainFrontier(state, world)) {
    I.scout(state, world, id);
    for (let step = 1; step <= INTEL.sabotage.maxLevel; step += 1) {
      const before = JSON.stringify(state);
      const now = difficulty(state, world, id).winChance;
      const then = I.chanceAfterSabotage(state, world, id);
      assert.equal(JSON.stringify(state), before, 'asking changes nothing');
      I.sabotage(state, world, id);
      assert.equal(difficulty(state, world, id).winChance, then, `region ${id}, step ${step}`);
      assert.ok(then > now || DIFFICULTY.winChanceRange.includes(then), `region ${id}: ${now} -> ${then}`);
    }
    assert.equal(I.chanceAfterSabotage(state, world, id), null, 'no step left');
  }
});

test('toasts and battle note', () => {
  const state = { intel: {} };
  assert.equal(I.sabotageBattleNote(state, 3), null);
  state.intel[3] = { scouted: true, sabotage: 1 };
  assert.equal(I.sabotageBattleNote(state, 3), 'Your agents weakened the garrisons (−15%)');
  state.intel[3] = { scouted: true, sabotage: 2 };
  assert.equal(I.sabotageBattleNote(state, 3), 'Your agents weakened the garrisons (−30%)');
  assert.equal(I.intelToast('sabotaged', { region: 'Fenwall', pct: 15 }), 'Saboteurs weakened Fenwall (−15%)');
  assert.equal(I.intelToast('scouted', { region: 'Fenwall' }), 'Scouts report back from Fenwall');
  assert.equal(I.sabotagePercent(0), 0);
  assert.equal(I.sabotagePercent(2), 30);
});

test('intel modules are pure: no DOM, clock, randomness or storage', () => {
  for (const file of ['../meta/intel.js', '../meta/intelState.js', '../config/intel.js']) {
    const src = readFileSync(new URL(file, import.meta.url), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    for (const banned of [/Math\.random/, /Date\.now/, /performance\./, /\bdocument\b/, /\bwindow\b/, /localStorage/, /requestAnimationFrame/]) {
      assert.doesNotMatch(src, banned, `${file} must not use ${banned}`);
    }
  }
});

test('progression can import the leaf without a cycle: intelState.js has no meta dependencies', () => {
  const src = readFileSync(new URL('../meta/intelState.js', import.meta.url), 'utf8');
  const imports = [...src.matchAll(/^import .* from '(.*)';$/gm)].map((m) => m[1]);
  assert.deepEqual(imports, ['../config/intel.js']);
});

test('scoutReport falls back to the arena formula for a region buildArena cannot build (no passable border)', () => {
  let checked = 0;
  for (const seed of [3, 4, 6, 7, 11]) {
    const { world, state } = stateWithConquests(seed, 6);
    for (const id of plainFrontier(state, world)) {
      const player = playerBattleStats(state, world);
      const enemy = enemyBattleStats(world, state, id);
      if (attackable(world, state, id, player, enemy)) continue;
      const report = I.scoutReport(state, world, id, player, enemy);
      const rival = world.regions[id].faction !== 1;
      const expected = world.regions[id].settlements
        .map((sid) => world.settlements[sid]).sort((a, b) => a.id - b.id)
        .map((st) => (rival && st.type === 'hamlet' ? BATTLE.enemyStart.hamlet : startTroops(st.type, BATTLE.enemyStart[st.type], enemy)));
      assert.deepEqual(report.sites.map((x) => x.garrison), expected, `seed ${seed} region ${id}`);
      assert.ok(world.regions[id].settlements.includes(report.sites[0].settlement));
      checked += 1;
    }
  }
  assert.ok(checked > 0, 'at least one unattackable frontier region exists in these worlds (seed 4 region 11, seed 6 region 23: a ridge thicker than BATTLE.corridorMaxTiles)');
});

test('a region at night that is scouted for free has the odds of a scouted one: a Watchtower next door, a Monastery within reach (PLAN-PHASE20 20B)', () => {
  const met = new Set();
  for (let seed = 1; seed <= 40 && met.size < 2; seed += 1) {
    const world = worldFor(seed);
    for (const region of world.regions.filter((r) => r.twist === 'night' && r.tier > 0)) {
      const night = () => {
        const state = createGame(seed, world, 0);
        const beside = region.neighbors.find((n) => world.regions[n].type !== 'monastery');
        if (beside == null) return null;
        state.owner[beside] = 0;
        return { state, beside };
      };
      const plain = night();
      if (!plain || I.isScoutedOrFree(plain.state, world, region.id)) continue;
      const dark = difficulty(plain.state, world, region.id);
      const paid = night();
      paid.state.intel = { [region.id]: { scouted: true, sabotage: 0 } };
      const seen = difficulty(paid.state, world, region.id);
      assert.ok(seen.rawRatio > dark.rawRatio, 'scouted, the night is no longer dark');

      const tower = night();
      tower.state.works = { [tower.beside]: [{ type: 'watchtower', level: 3 }] };
      assert.ok(I.isScoutedOrFree(tower.state, world, region.id));
      const both = structuredClone(tower.state);
      both.intel = { [region.id]: { scouted: true, sabotage: 0 } };
      assert.equal(difficulty(tower.state, world, region.id).rawRatio, difficulty(both, world, region.id).rawRatio, `seed ${seed}, region ${region.id}: a Watchtower`);
      met.add('watchtower');

      const cloister = world.regions.find((r) => r.type === 'monastery' && r.id !== region.id);
      if (!cloister) continue;
      const monks = night().state;
      monks.owner[cloister.id] = 0;
      if (!I.isScoutedOrFree(monks, world, region.id)) continue;
      const asked = structuredClone(monks);
      asked.intel = { [region.id]: { scouted: true, sabotage: 0 } };
      assert.equal(difficulty(monks, world, region.id).rawRatio, difficulty(asked, world, region.id).rawRatio, `seed ${seed}, region ${region.id}: a Monastery`);
      met.add('monastery');
    }
  }
  assert.deepEqual([...met].sort(), ['monastery', 'watchtower'], 'both were met');
});
