// PLAN-PHASE23 23G: a power never comes back sooner than half its first wait; past that level it is stronger instead, by as much as the shorter wait
// would have been worth. The sim, the War Council's words and the bots read the same functions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { powerCooldown, rallyShare, firestormDamage, levyTroops, bulwarkSec, marchSec, marchMult, floorLevel } from '../battle/powerLevels.js';
import { createBattle, issue, step } from '../battle/sim.js';
import { POWERS, TICK_SEC } from '../config/battle.js';
import { UPGRADES, POWER_IDS } from '../meta/upgrades.js';

const near = (a, b, what) => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${what}: ${a}, ${b} expected`);

test('the wait shortens with every level down to the floor, and no further', () => {
  const f = floorLevel();
  assert.equal(f, 15, 'half the wait at 5 % a level');
  for (const id of POWER_IDS) {
    near(powerCooldown(id, 1), POWERS[id].cooldown, id);
    for (let l = 2; l < f; l++) near(powerCooldown(id, l), POWERS[id].cooldown * POWERS.cooldownPerLevel ** (l - 1), `${id} level ${l}`);
    for (const l of [f, f + 1, 30, 60]) near(powerCooldown(id, l), POWERS[id].cooldown * POWERS.cooldownFloor, `${id} level ${l}`);
  }
});

test('up to the floor a power is what it was; past it Firestorm and Levy are worth as much a second as the shorter wait', () => {
  const old = { firestorm: (l) => POWERS.firestorm.damage + POWERS.firestorm.damagePerLevel * (l - 1), levy: (l) => POWERS.levy.troops + POWERS.levy.troopsPerLevel * (l - 1) };
  for (let l = 1; l < floorLevel(); l++) {
    near(firestormDamage(l), old.firestorm(l), `Firestorm ${l}`);
    near(levyTroops(l), old.levy(l), `Levy ${l}`);
    near(marchMult(l), POWERS.march.mult, `March ${l}`);
    near(marchSec(l), POWERS.march.duration + POWERS.march.durationPerLevel * (l - 1), `March ${l} s`);
  }
  for (const l of [floorLevel(), 20, 35, 50]) {
    const wait = POWERS.cooldownPerLevel ** (l - 1);
    near(firestormDamage(l) / powerCooldown('firestorm', l), old.firestorm(l) / (POWERS.firestorm.cooldown * wait), `Firestorm ${l} a second`);
    near(levyTroops(l) / powerCooldown('levy', l), old.levy(l) / (POWERS.levy.cooldown * wait), `Levy ${l} a second`);
  }
});

test('no level is empty, and Forced March never lasts until the next one', () => {
  for (let l = 1; l < 50; l++) {
    assert.ok(firestormDamage(l + 1) > firestormDamage(l), `Firestorm ${l + 1}`);
    assert.ok(levyTroops(l + 1) > levyTroops(l), `Levy ${l + 1}`);
    assert.ok(bulwarkSec(l + 1) > bulwarkSec(l), `Bulwark ${l + 1}`);
    assert.ok(rallyShare(l + 1) > rallyShare(l), `Rally ${l + 1}`);
    assert.ok(marchMult(l + 1) > marchMult(l) || marchSec(l + 1) > marchSec(l), `March ${l + 1}`);
    assert.ok(marchSec(l) < powerCooldown('march', l) * 0.8, `March ${l}: ${marchSec(l)} of ${powerCooldown('march', l)} s`);
    // the War Council says what changes: a level never reads like the one before it
    for (const id of POWER_IDS) assert.notEqual(UPGRADES[id].effectText(l + 1), UPGRADES[id].effectText(l), `${id} ${l + 1}`);
  }
  // Rally never empties a settlement (PLAN-PHASE23 23G: it called everybody from level 51 on), and each level still says something new
  assert.equal(rallyShare(1), POWERS.rally.share);
  for (const l of [51, 80, 200, 1000]) assert.ok(rallyShare(l) > 0.75 && rallyShare(l) <= POWERS.rally.shareMost && POWERS.rally.shareMost < 0.9, `Rally ${l}: ${rallyShare(l)}`);
});

/** camp(0) .. keep(1) on a straight road of `n` tiles; the player's powers all at `level`. */
function field(level, { n = 12, keep = 5000, camp = 200 } = {}) {
  const tiles = Array.from({ length: n }, (_, q) => ({ i: q, q, r: 0, x: q * Math.sqrt(3), y: 0, cost: 1, terrain: 'grass', region: 0 }));
  const player = { atk: 1, def: 1, growth: 0, speed: 1, campTroops: camp, garrisonShare: 0.35, capBonus: 0, cooldownMult: 1, powers: Object.fromEntries(POWER_IDS.map((id) => [id, level])) };
  const enemy = { atk: 1, def: 1, growth: 0, speed: 1, troopMult: 1, thinkSec: 2, personality: 'aggressive', factionId: 2 };
  return createBattle({
    regionId: 0, enemyFaction: 2, tiles, focus: { minX: 0, maxX: n * Math.sqrt(3), minY: 0, maxY: 0 },
    sites: [{ id: 0, settlement: -1, tile: 0, type: 'camp', owner: 0, troops: camp }, { id: 1, settlement: 0, tile: n - 1, type: 'keep', owner: 2, troops: keep, cap: keep }],
  }, player, enemy);
}
const cast = (battle, power, target = null) => { issue(battle, { type: 'power', owner: 0, power, target }); step(battle, TICK_SEC); };

test('the sim does what the levels say: early, at the floor and far past it', () => {
  for (const level of [1, 8, 15, 30]) {
    const rally = field(level);
    cast(rally, 'rally', 1);
    assert.equal(rally.squads[0].count, Math.floor(200 * rallyShare(level)), `Rally ${level}`);
    near(rally.cooldowns.rally, powerCooldown('rally', level), `Rally ${level} is back`);

    const levy = field(level, { camp: 1 });
    const had = levy.sites[0].troops;
    cast(levy, 'levy');
    near(levy.sites[0].troops - had, levyTroops(level), `Levy ${level}`);

    const wall = field(level);
    cast(wall, 'bulwark', 0);
    near(wall.sites[0].bulwarkUntil, bulwarkSec(level), `Bulwark ${level}`);

    const fire = field(level);
    const calm = field(level); // the same battle without it (the keep stands above its cap and bleeds)
    cast(fire, 'firestorm', { q: 11, r: 0 });
    step(calm, TICK_SEC);
    while (fire.pending.length) { step(fire, TICK_SEC); step(calm, TICK_SEC); }
    assert.ok(Math.abs(calm.sites[1].troops - fire.sites[1].troops - firestormDamage(level)) < 0.02 * firestormDamage(level), `Firestorm ${level}: ${calm.sites[1].troops - fire.sites[1].troops}, ${firestormDamage(level)} said`);

    // Forced March: how far a squad gets in 2 s with it and without
    const road = (march) => {
      const b = field(level, { n: 60 });
      if (march) cast(b, 'march'); else step(b, TICK_SEC);
      issue(b, { type: 'send', owner: 0, from: [0], to: 1, fraction: 0.5 });
      step(b, TICK_SEC);
      const at = () => b.squads[0].seg + b.squads[0].prog;
      const from = at();
      for (let i = 0; i < 40; i++) step(b, TICK_SEC);
      return { went: at() - from, until: b.effects.marchUntil };
    };
    const fast = road(true);
    assert.ok(Math.abs(fast.went / road(false).went - marchMult(level)) < 0.02, `March ${level}: x${fast.went / road(false).went}`);
    near(fast.until, marchSec(level), `March ${level} lasts`);
  }
});

test('a Rally far past the floor leaves somebody at home', () => {
  const b = field(60);
  cast(b, 'rally', 1);
  assert.ok(b.sites[0].troops >= 200 * (1 - POWERS.rally.shareMost), `${b.sites[0].troops} of 200 stay`);
  assert.equal(b.squads[0].count, Math.floor(200 * rallyShare(60)));
});
