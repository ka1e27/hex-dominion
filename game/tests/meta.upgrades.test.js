import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  UPGRADES, UPGRADE_TABS, POWER_IDS, upgradesByTab,
  levelOf, upgradeCost, canBuy, buy, buyAll, buyMax, levelsWithin,
} from '../meta/upgrades.js';
import { makeWorld, makeGame } from './meta.fixtures.js';

test('every upgrade has the shape council.js needs', () => {
  for (const id of Object.keys(UPGRADES)) {
    const def = UPGRADES[id];
    assert.equal(def.id, id);
    assert.ok(UPGRADE_TABS.includes(def.tab), `${id} has a valid tab`);
    assert.equal(typeof def.name, 'string');
    assert.equal(typeof def.icon, 'string');
    assert.equal(typeof def.desc, 'string');
    assert.equal(typeof def.baseCost, 'number');
    assert.equal(typeof def.growth, 'number');
    assert.equal(typeof def.effectText(1), 'string');
  }
});

test('upgradesByTab groups the three War Council tabs per DESIGN §5.2', () => {
  assert.equal(upgradesByTab('army').length, 5);
  assert.equal(upgradesByTab('realm').length, 3);
  assert.equal(upgradesByTab('powers').length, 5);
  assert.deepEqual(POWER_IDS, ['rally', 'firestorm', 'bulwark', 'march', 'levy']);
});

test('upgradeCost: cost(0) is exactly baseCost, and costs rise monotonically', () => {
  for (const id of Object.keys(UPGRADES)) {
    assert.equal(upgradeCost(id, 0), UPGRADES[id].baseCost, `${id} level 0 cost`);
    let prev = upgradeCost(id, 0);
    for (let level = 1; level <= 10; level++) {
      const cost = upgradeCost(id, level);
      assert.ok(cost > prev, `${id} cost must grow (level ${level}: ${cost} vs ${prev})`);
      prev = cost;
    }
  }
});

test('buy: refuses when gold is short, never lets gold go negative', () => {
  const world = makeWorld();
  const state = makeGame(world, { gold: 0 });
  assert.equal(canBuy(state, 'steel'), false);
  assert.equal(buy(state, 'steel'), false);
  assert.equal(state.gold, 0);
});

test('buy: exact-cost purchase succeeds, deducts gold and raises the level by one', () => {
  const world = makeWorld();
  const cost0 = upgradeCost('steel', 0);
  const state = makeGame(world, { gold: cost0 });
  assert.equal(levelOf(state, 'steel'), 0);
  const newLevel = buy(state, 'steel');
  assert.equal(newLevel, 1);
  assert.equal(state.upgrades.steel, 1);
  assert.equal(state.gold, 0);
});

test('buy: treasury stops at its max level (16)', () => {
  const world = makeWorld();
  const state = makeGame(world, { gold: 1e9, upgrades: { treasury: 16 } });
  assert.equal(canBuy(state, 'treasury'), false);
  assert.equal(buy(state, 'treasury'), false);
  assert.equal(state.upgrades.treasury, 16);
});

test('buyMax: spends down to the last affordable level and never overspends', () => {
  const world = makeWorld();
  const state = makeGame(world, { gold: 200 });
  const { levels, spent, level } = buyMax(state, 'recruitment');
  assert.ok(levels >= 1, 'bought at least one level');
  assert.equal(level, levels);
  assert.equal(state.upgrades.recruitment, levels);
  assert.ok(spent <= 200, 'never overspent');
  assert.ok(state.gold >= 0, 'gold never negative');
  assert.ok(state.gold < upgradeCost('recruitment', levels), 'truly maxed out — cannot afford one more');
});

test('levelsWithin: as many levels as any way of spending the gold can buy, and nothing is bought (PLAN-PHASE21 21B)', () => {
  const state = makeGame(makeWorld(), { gold: 5000 });
  const before = JSON.stringify(state);
  const all = Object.keys(UPGRADES);
  const n = levelsWithin(state, all);
  assert.equal(JSON.stringify(state), before, 'nothing is bought');
  // the most there can be: every level of every card by its price, the dear ones left out (a card's prices rise, so what is left out is always its end)
  const prices = all.flatMap((id) => { const from = levelOf(state, id); return Array.from({ length: Math.min(60, (UPGRADES[id].max ?? 99) - from) }, (_, i) => upgradeCost(id, from + i)); }).sort((a, b) => a - b);
  let [sum, most] = [0, 0];
  while (sum + prices[most] <= 5000) sum += prices[most++];
  assert.ok(most > 20, `${most} levels for 5000 gold`);
  assert.equal(n, most);
  // only among what is sold
  assert.ok(levelsWithin(state, ['firestorm']) < n);
  const taught = makeGame(makeWorld(), { gold: 5000 });
  assert.equal(levelsWithin(taught, ['firestorm']), buyMax(taught, 'firestorm').levels);
  assert.equal(levelsWithin({ ...state, gold: 0 }, all), 0);
});

test('buyAll: buys what levelsWithin counted, the cheapest first, until the gold pays for none (PLAN-PHASE21 21E)', () => {
  const state = makeGame(makeWorld(), { gold: 5000 });
  const all = Object.keys(UPGRADES);
  const was = { ...state.upgrades };
  const n = levelsWithin(state, all);
  assert.equal(buyAll(state, all), n);
  const spent = all.flatMap((id) => { const from = was[id] ?? UPGRADES[id].startLevel ?? 0; return Array.from({ length: levelOf(state, id) - from }, (_, i) => upgradeCost(id, from + i)); });
  assert.equal(spent.length, n, 'as many levels as it says');
  assert.equal(state.gold, 5000 - spent.reduce((a, b) => a + b, 0), 'each at its price');
  const next = Math.min(...all.map((id) => upgradeCost(id, levelOf(state, id))));
  assert.ok(state.gold >= 0 && state.gold < next, `${state.gold} left, the next level costs ${next}`);
  assert.ok(Math.max(...spent) <= next, 'nothing dear was bought before something cheap');
  assert.equal(buyAll(state, all), 0, 'and no more');
  // only what is sold
  const some = makeGame(makeWorld(), { gold: 5000 });
  buyAll(some, ['steel', 'taxes']);
  assert.deepEqual(all.filter((id) => levelOf(some, id) !== (UPGRADES[id].startLevel ?? 0)), ['steel', 'taxes']);
});

test('levelsWithin: a card at its last level is passed over', () => {
  const state = makeGame(makeWorld(), { gold: 1e9 });
  state.upgrades.treasury = UPGRADES.treasury.max;
  assert.equal(levelsWithin(state, ['treasury']), 0);
  state.upgrades.treasury -= 2;
  assert.equal(levelsWithin(state, ['treasury']), 2);
  state.upgrades.treasury += 2;
  const n = levelsWithin(state, ['treasury', 'steel']);
  assert.ok(upgradeCost('steel', n) > upgradeCost('treasury', UPGRADES.treasury.max), 'the gold reaches further than where the level that does not exist would cost less');
  assert.equal(n, buyMax(state, 'steel').levels);
});

test('powers start locked (level 0) except Rally, and effectText says so', () => {
  const world = makeWorld();
  const state = makeGame(world);
  assert.equal(levelOf(state, 'firestorm'), 0);
  assert.equal(UPGRADES.firestorm.effectText(0), 'Locked');
  assert.equal(levelOf(state, 'rally'), 1);
  assert.notEqual(UPGRADES.rally.effectText(1), 'Locked');
});

test('buying a locked power unlocks it at level 1 with a real effect description', () => {
  const world = makeWorld();
  const state = makeGame(world, { gold: upgradeCost('firestorm', 0) });
  buy(state, 'firestorm');
  assert.equal(state.upgrades.firestorm, 1);
  const text = UPGRADES.firestorm.effectText(1);
  assert.notEqual(text, 'Locked');
  assert.match(text, /cooldown/);
});

test('power effectText cooldown shrinks with level (POWERS.cooldownPerLevel)', () => {
  const l1 = UPGRADES.bulwark.effectText(1);
  const l3 = UPGRADES.bulwark.effectText(3);
  const cooldownIn = (s) => Number(s.match(/([\d.]+)s cooldown/)[1]);
  assert.ok(cooldownIn(l3) < cooldownIn(l1), 'higher level means shorter cooldown');
});

test('every level of an upgrade reads better than the one before, before the cooldown too where the power itself grows (Forced March said "for 7s" twice; PLAN-PHASE20 20B)', () => {
  const effect = (id, l) => UPGRADES[id].effectText(l).split(' · ')[0];
  for (const id of Object.keys(UPGRADES)) {
    for (let l = 1; l < 12; l += 1) {
      assert.notEqual(UPGRADES[id].effectText(l), UPGRADES[id].effectText(l + 1), `${id} ${l}`);
      assert.doesNotMatch(UPGRADES[id].effectText(l), /\.\d\d/, 'no more than tenths');
      if (id !== 'rally') assert.notEqual(effect(id, l), effect(id, l + 1), `${id} ${l}: ${effect(id, l)}`); // (a Rally comes more often: its share stays)
    }
  }
  assert.deepEqual([1, 2, 3].map((l) => effect('march', l)), ['Speed ×2 for 6s', 'Speed ×2 for 6.5s', 'Speed ×2 for 7s']);
});
