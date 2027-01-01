// PLAN-PHASE23 23D: battles start at once. A garrison starts full at most, whatever the depth, the dynasty and the kind of site; what is cut from it is
// gone, what raises it may stand above the cap; the card counts what stands there; raids keep the numbers they had.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startTroops } from '../battle/garrison.js';
import { buildArena, canBuildArena } from '../battle/arena.js';
import { usurperTroops } from '../battle/throneArena.js';
import { risingTroops } from '../battle/fallen.js';
import { generateWorld } from '../world/generate.js';
import { createGame, PLAYER_FACTION } from '../meta/state.js';
import { enemyBattleStats, playerBattleStats, regionParts, enemyDepth } from '../meta/progression.js';
import { raidEnemyStats } from '../meta/frontier.js';
import { rivalsFor } from '../meta/rivals.js';
import { edictMods } from '../meta/edicts.js';
import { BATTLE, ENEMY_SCALING, SITE_TYPES } from '../config/battle.js';
import { DIFFICULTY } from '../config/meta.js';
import { INTEL } from '../config/intel.js';
import { EVENTS } from '../config/events.js';
import { BOON_LIST } from '../config/boons.js';
import { FRONTIER } from '../config/frontier.js';
import { THRONE } from '../config/crown.js';

const near = (a, b, what) => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${what}: ${a}, ${b} expected`);

test('startTroops: grows with depth until the settlement is full; cuts and raises count after that', () => {
  const cap = SITE_TYPES.village.cap;
  assert.equal(startTroops('village', 12, {}), 12);
  assert.equal(startTroops('village', 12, { troopMult: 2 }), 24);
  assert.equal(startTroops('village', 12, { troopMult: 500 }), cap, 'full, and no fuller');
  assert.equal(startTroops('village', 12, { troopMult: 500, capMult: 3 }), 3 * cap);
  // a cut of the garrison alone (a Plague, a fallen capital) is in troopMult already: it is felt within the cap and at it alike
  near(startTroops('village', 12, { troopMult: 2 * 0.7, startMult: 0.7 }), 24 * 0.7, 'cut, within the cap');
  near(startTroops('village', 12, { troopMult: 500 * 0.7, startMult: 0.7 }), cap * 0.7, 'cut, at the cap');
  near(startTroops('village', 12, { troopMult: 500 * 1.4, startMult: 1.4 }), cap * 1.4, 'raised (Overrun)');
  near(startTroops('keep', 35, { troopMult: 500 }, { extra: 0.6 }), SITE_TYPES.keep.cap * 0.6, 'Kingslayer');
  near(startTroops('keep', 35, { troopMult: 500 }, { capK: 1.5 }), SITE_TYPES.keep.cap * 1.5, "the Throne's");
});

/** Worlds as a realm meets them: the first dynasty, a later one, an archipelago, the Usurper's. */
function* realms() {
  for (const seed of [1, 2, 3, 4]) yield { seed, level: 1, world: generateWorld(seed) };
  for (const seed of [5, 6]) yield { seed, level: 3, world: generateWorld(seed, { dynasty: 3, rivals: rivalsFor(seed, 3, { archipelago: true }), archipelago: true }) };
  for (const seed of [7, 8]) yield { seed, level: 7, world: generateWorld(seed, { dynasty: 7, crownOfAges: true }) };
}
/** The region's attack arena with everything round it held by the player, or null where no way leads in. */
function arenaOf(world, state, region) {
  const s = structuredClone(state);
  for (const r of world.regions) if (r.id !== region.id && r.neighbors.includes(region.id)) s.owner[r.id] = PLAYER_FACTION;
  const enemy = enemyBattleStats(world, s, region.id);
  if (!canBuildArena(world, s.owner, region.id)) return null;
  return { s, enemy, arena: buildArena(world, s.owner, region.id, playerBattleStats(s, world, region.id), enemy) };
}

test('no garrison starts a battle above what its settlement holds: every region, every kind of site, early and late', () => {
  const seen = { full: 0, below: 0 };
  const kinds = new Set();
  for (const { seed, level, world } of realms()) {
    const state = createGame(seed, world, 0);
    state.dynasty.level = level;
    for (const region of world.regions.filter((r) => r.tier >= 1)) {
      const a = arenaOf(world, state, region);
      if (!a) continue;
      for (const x of a.arena.sites.filter((q) => q.owner !== PLAYER_FACTION)) {
        const cap = SITE_TYPES[x.type].cap * (x.capMult ?? 1);
        assert.ok(x.troops <= cap * (1 + 1e-12), `seed ${seed}, ${region.name}: ${x.feature || x.type} starts at ${x.troops}, holds ${cap}`);
        seen[x.troops > cap * 0.999 * a.enemy.startMult ? 'full' : 'below'] += 1; // (its own capital may be among the neighbours the player holds here)
        kinds.add(x.feature || x.type);
      }
      const keep = a.arena.sites.find((q) => q.type === 'keep' && q.owner === region.faction);
      if (enemyDepth(world, region) >= 3.6) near(keep.troops, SITE_TYPES.keep.cap * keep.capMult * a.enemy.startMult, `seed ${seed}, ${region.name}: a deep keep starts full`);
    }
  }
  for (const k of ['village', 'town', 'fort', 'tower', 'keep', 'gate', 'bandit', 'ancientTower', 'shrine', 'harbour', 'champion']) assert.ok(kinds.has(k), `${k} looked at`);
  assert.ok(seen.full > 100 && seen.below > 50, JSON.stringify(seen));
});

test('what is cut from a region is gone when the battle starts, and off its card; a raise stands above the cap', () => {
  const sabotage = (level) => [`Sabotage ${level}`, (s, r) => { s.intel = { [r.id]: { scouted: true, sabotage: level } }; }, () => 1 - level * INTEL.sabotage.step, true];
  const CHANGES = [sabotage(1), sabotage(2),
    ['a Plague', (s, r) => { s.worldEvents.plague = { faction: r.faction, until: s.worldEvents.activeSec + 60 }; }, () => EVENTS.plague.strength],
    ['its fallen capital', (s, r, w) => { s.owner[w.factions[r.faction].capitalRegion] = PLAYER_FACTION; }, () => ENEMY_SCALING.decapitationMult],
    ['Kingslayer', (s) => { s.boons2.owned.push('kingslayer'); }, (x) => (x.type === 'keep' ? BOON_LIST.find((b) => b.id === 'kingslayer').mods.enemyKeepTroopMult : 1)],
    ['the Overrun Challenge', (s) => { s.edict = { ...s.edict, challenges: ['overrun'] }; }, () => 1.4]];
  /** What the garrisons of a region are worth (the card's own measure, without its factors). */
  const worth = ({ arena, enemy }, region) => arena.sites.filter((x) => x.owner !== PLAYER_FACTION).reduce((n, x) => {
    const own = x.owner === region.faction;
    return n + (x.troops + SITE_TYPES[x.type].growth * (own ? enemy.growth : BATTLE.freeFolkGrowthMult) * DIFFICULTY.rivals.region.horizonSec) * SITE_TYPES[x.type].def * (x.defMult ?? 1) * (own ? enemy.atk * enemy.def : 1);
  }, 0);
  const seen = {};
  for (const seed of [1, 2, 3, 4]) {
    const world = generateWorld(seed);
    const state = createGame(seed, world, 0);
    // plain regions: a tower or a Dragon counts on the card for more than its garrison, and a Holy Ground's garrisons change with the player's powers
    for (const region of world.regions.filter((r) => r.faction > 1 && !r.isCapital && !r.type && r.twist !== 'holy' && !r.neighbors.includes(world.factions[r.faction].capitalRegion))) {
      const whole = arenaOf(world, state, region);
      if (!whole) continue;
      for (const [what, change, left, caps] of CHANGES) {
        const s = structuredClone(state);
        change(s, region, world);
        const cut = arenaOf(world, s, region);
        if (what === 'the Overrun Challenge') assert.equal(edictMods(s).enemyGarrisonMult, 1.4, 'the realm is under it');
        whole.arena.sites.forEach((x, i) => {
          const y = cut.arena.sites[i];
          if (x.owner !== region.faction) return;
          near(y.troops, x.troops * left(x), `${what}, ${region.name}'s ${x.type}`);
          near(y.capMult, x.capMult * (caps ? left(x) : 1), `${what}, what ${region.name}'s ${x.type} holds`);
        });
        const card = (q) => { const p = regionParts(world, region, q.enemy); return (p.start + DIFFICULTY.rivals.region.horizonSec * p.makes) * p.unit; };
        near(card(cut) / card(whole), worth(cut, region) / worth(whole, region), `${what}: the card of ${region.name}`);
        seen[what] = (seen[what] || 0) + 1;
      }
    }
  }
  for (const [what] of CHANGES) assert.ok(seen[what] >= 20, `${what}: ${seen[what]} regions`);
});

test('the Throne: every site of the Usurper holds THRONE.capMult times a capital\'s and starts full, his own troops and the Risings follow from it', () => {
  const world = generateWorld(7, { dynasty: 7, crownOfAges: true });
  const state = createGame(7, world, 0);
  state.dynasty.level = 7;
  const region = world.regions.find((r) => r.throne);
  const { arena, enemy } = arenaOf(world, state, region);
  const own = arena.sites.filter((x) => x.owner === region.faction);
  assert.ok(own.some((x) => x.type === 'gate') && own.filter((x) => x.feature === 'champion').length === THRONE.champions.length);
  for (const x of own) {
    near(x.capMult, enemy.capMult * THRONE.capMult, `the ${x.feature || x.type}`);
    near(x.troops, SITE_TYPES[x.type].cap * x.capMult, `the ${x.feature || x.type} starts full`);
  }
  assert.equal(arena.throne.keepTroops, arena.sites[arena.throne.keep].troops);
  near(arena.throne.usurper.troops, THRONE.usurperCapShare * SITE_TYPES.keep.cap * enemy.capMult * THRONE.capMult, 'the Usurper');
  near(usurperTroops(enemy), arena.throne.usurper.troops, 'and on the card');
});

test('raids keep their own numbers: what a raider\'s settlements hold grows by FRONTIER.warBand.capPerDepth, not with the attack arenas', () => {
  const world = generateWorld(3);
  const state = createGame(3, world, 0);
  assert.equal(FRONTIER.warBand.capPerDepth, 1.1);
  for (const depth of [1, 2.5, 4]) near(raidEnemyStats(state, world, { faction: 2, toRegionId: 0, depth }).capMult, 1.1 ** (depth - 1), `a raid at depth ${depth}`);
  const deep = world.regions.filter((r) => r.faction > 1 && !r.isCapital).sort((a, b) => enemyDepth(world, b) - enemyDepth(world, a))[0];
  near(enemyBattleStats(world, state, deep.id).capMult, ENEMY_SCALING.capPerDepth ** (enemyDepth(world, deep) - 1), 'an attack at the same depth');
  assert.ok(risingTroops({ keepTroops: 1000 }) === 300 && risingTroops({ keepTroops: 3 }) === 4, 'the Barrow Keep: three tenths of a full keep');
  // a battle saved before 23D began with a keep far fuller than it holds, when a Rising was a twentieth of that: it does not raise six times as many now
  assert.equal(risingTroops({ keepTroops: 24000 }, 1000), 300);
  assert.equal(risingTroops({ keepTroops: 700 }, 1000), 210, 'a keep that began below its cap: its own share');
});
