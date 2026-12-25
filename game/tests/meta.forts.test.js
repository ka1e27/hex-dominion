// Fortifications (DESIGN §10.3): slots (2, +1 at Prosperity II), one of each type, costs by depth, build / upgrade / demolish
// with a half refund, panel data with copy derived from the config, map marks, sanitising.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../world/generate.js';
import { createGame } from '../meta/state.js';
import { enemyDepth } from '../meta/progression.js';
import {
  fortCost, buildFort, canBuildFort, fortBuildRefusal, upgradeFort, fortUpgradeRefusal, demolishFort, fortDemolishRefund,
  fortSlots, fortsOf, fortLevel, fortsPanelData, fortsMarksData, fortEffectText, fortName, fortsToast, sanitizeForts,
  MAX_FORT_SLOTS, regionFortEffects, totalForts, resetForts, fortTowerTiles,
} from '../meta/forts.js';
import { occupy, retake } from '../meta/frontier.js';
import { worksPanelData } from '../meta/works.js';
import { updateProsperity } from '../meta/prosperity.js';
import { merchantFortPrice } from '../meta/events.js';
import { ensureBounties } from '../meta/bounties.js';
import { FORTS, FORT_TYPES } from '../config/frontier.js';

const world = generateWorld(5);
function realm() {
  const state = createGame(5, world, 0);
  for (const r of world.regions) if (r.tier <= 2) { state.owner[r.id] = 0; state.conqueredAt[r.id] = 0; }
  state.gold = 1e9;
  return state;
}
const owned = (state) => world.regions.filter((r) => state.owner[r.id] === 0 && r.tier > 0);

test('slots: 2 per owned region, 3 at Prosperity II, 0 where the player does not rule', () => {
  const state = realm();
  const r = owned(state)[0];
  assert.equal(fortSlots(state, r.id), FORTS.slots.base);
  state.prosperity = world.regions.map(() => 0);
  state.prosperity[r.id] = 1;
  assert.equal(fortSlots(state, r.id), 2);
  state.prosperity[r.id] = 2;
  assert.equal(fortSlots(state, r.id), 3);
  assert.equal(MAX_FORT_SLOTS, 3);
  const foreign = world.regions.find((x) => state.owner[x.id] !== 0);
  assert.equal(fortSlots(state, foreign.id), 0);
});

test('costs: base x perDepth^(depth-1) x level x type; Infinity for nonsense', () => {
  const state = realm();
  const r = owned(state)[2];
  const depth = Math.max(1, enemyDepth(world, r));
  for (const type of FORT_TYPES) {
    for (let level = 1; level <= FORTS.maxLevel[type]; level++) {
      const c = FORTS.cost;
      assert.equal(fortCost(state, world, r.id, type, level), Math.round(c.base * c.perDepth ** (depth - 1) * c.levelMult[level - 1] * c.typeMult[type]));
    }
  }
  assert.equal(fortCost(state, world, r.id, 'beacon', 3), Infinity, 'the Beacon stops at II');
  assert.equal(fortCost(state, world, r.id, 'moat', 1), Infinity);
  assert.equal(fortCost(state, world, 9999, 'walls', 1), Infinity);
});

test('build: fills slots in order, one of each type, pays gold, refuses with a reason', () => {
  const state = realm();
  const r = owned(state)[1];
  const gold = state.gold;
  const a = buildFort(state, world, r.id, 'walls');
  assert.deepEqual(a.fort, { type: 'walls', level: 1 });
  assert.equal(a.slot, 0);
  assert.equal(state.gold, gold - a.cost);
  assert.equal(fortBuildRefusal(state, world, r.id, 'walls'), 'duplicate');
  assert.ok(buildFort(state, world, r.id, 'tower'));
  assert.equal(fortBuildRefusal(state, world, r.id, 'hall'), 'noSlot');
  assert.equal(buildFort(state, world, r.id, 'hall'), false);
  assert.deepEqual(fortsOf(state, r.id).map((f) => f.type), ['walls', 'tower']);
  const poor = realm();
  poor.gold = 0;
  assert.equal(fortBuildRefusal(poor, world, r.id, 'walls'), 'gold');
  const foreign = world.regions.find((x) => state.owner[x.id] !== 0);
  assert.equal(fortBuildRefusal(state, world, foreign.id, 'walls'), 'notOwned');
  assert.equal(canBuildFort(state, world, r.id, 'nonsense'), false);
  assert.equal(totalForts(state), 2);
});

test('upgrade to the type\'s max level; demolish refunds half of everything spent and frees the slot', () => {
  const state = realm();
  const r = owned(state)[0];
  buildFort(state, world, r.id, 'beacon');
  const up = upgradeFort(state, world, r.id, 0);
  assert.equal(up.level, 2);
  assert.equal(fortUpgradeRefusal(state, world, r.id, 0), 'maxed');
  assert.equal(fortLevel(state, r.id, 'beacon'), 2);
  const spent = fortCost(state, world, r.id, 'beacon', 1) + fortCost(state, world, r.id, 'beacon', 2);
  assert.equal(fortDemolishRefund(state, world, r.id, 0), Math.round(spent * FORTS.demolishRefund));
  const gold = state.gold;
  const d = demolishFort(state, world, r.id, 0);
  assert.equal(state.gold, gold + d.refund);
  assert.equal(state.forts[r.id], undefined, 'an emptied region drops its entry');
  assert.ok(canBuildFort(state, world, r.id, 'beacon'), 'free to build again');
  assert.equal(demolishFort(state, world, r.id, 0), false);
});

test('demolish gives back half of what it cost, not of today\'s prices (PLAN-PHASE17 17I): a Masons build-and-demolish loop costs gold', () => {
  const state = realm();
  state.generals.legacy = { v: 1, points: 0, spent: 0, nodes: { masons: true }, pendingBonus: 0 }; // the first fortification in a region is half price
  for (const r of owned(state).slice(0, 6)) {
    for (const type of FORT_TYPES) {
      const gold = state.gold;
      const price = fortCost(state, world, r.id, type, 1); // the Masons price: the region holds none yet
      const built = buildFort(state, world, r.id, type);
      assert.equal(built.cost, price);
      assert.ok(fortCost(state, world, r.id, type, 1) > price, 'once the region holds one, its price reads the full price again (what the refund used to read)');
      assert.equal(fortsOf(state, r.id)[0].spent, built.cost, 'the fortification keeps what it cost');
      assert.equal(fortDemolishRefund(state, world, r.id, 0), Math.round(built.cost * FORTS.demolishRefund), 'half of what it cost');
      demolishFort(state, world, r.id, 0);
      assert.ok(state.gold < gold, `${type} in ${r.name}: built and demolished it lost ${gold - state.gold} gold (it used to be free, or a gold up)`);
    }
  }
  // upgrades add what they cost; a second fortification in the region pays (and gets back half of) the full price
  const r = owned(state)[0];
  const a = buildFort(state, world, r.id, 'walls');
  const b = buildFort(state, world, r.id, 'tower');
  const up = upgradeFort(state, world, r.id, 0);
  assert.ok(b.cost > a.cost * 1.5, 'only the first is half price');
  assert.equal(fortsOf(state, r.id)[0].spent, a.cost + up.cost);
  assert.equal(fortDemolishRefund(state, world, r.id, 0), Math.round((a.cost + up.cost) * FORTS.demolishRefund));
  assert.equal(fortDemolishRefund(state, world, r.id, 1), Math.round(b.cost * FORTS.demolishRefund));
});

test('a fortification from an older save, with no record of its cost, is refunded at today\'s prices; the record survives a save, an occupation and a retake', () => {
  const state = realm();
  const [r, q] = owned(state);
  state.forts = { [r.id]: [{ type: 'hall', level: 2 }] };
  const prices = fortCost(state, world, r.id, 'hall', 1) + fortCost(state, world, r.id, 'hall', 2);
  assert.equal(fortDemolishRefund(state, world, r.id, 0), Math.round(prices * FORTS.demolishRefund));
  upgradeFort(state, world, r.id, 0);
  assert.equal('spent' in state.forts[r.id][0], false, 'an upgrade does not invent a record');
  assert.deepEqual(sanitizeForts({ 1: [{ type: 'walls', level: 2, spent: 300 }], 2: [{ type: 'tower', level: 1, spent: -5 }], 3: [{ type: 'hall', level: 1, spent: 'x' }], 4: [{ type: 'beacon', level: 1, spent: NaN }] }),
    { 1: [{ type: 'walls', level: 2, spent: 300 }], 2: [{ type: 'tower', level: 1 }], 3: [{ type: 'hall', level: 1 }], 4: [{ type: 'beacon', level: 1 }] }, 'a junk record is dropped, the fortification kept');
  const built = buildFort(state, world, q.id, 'walls');
  occupy(state, world, q.id, 3, 0);
  assert.equal(state.occupation[q.id].forts[0].spent, built.cost, 'the occupier holds it with its record');
  state.owner[q.id] = 0;
  retake(state, world, q.id, 1000);
  assert.equal(fortsOf(state, q.id)[0].spent, built.cost, 'and the retake brings the record back');
});

test('effects follow the built levels; copy is derived from the config numbers', () => {
  const state = realm();
  const r = owned(state)[0];
  buildFort(state, world, r.id, 'walls');
  upgradeFort(state, world, r.id, 0);
  buildFort(state, world, r.id, 'hall');
  const fx = regionFortEffects(state, r.id);
  assert.equal(fx.wallsMult, FORTS.effects.walls.defMult[1]);
  assert.equal(fx.hallMult, FORTS.effects.hall.garrisonMult[0]);
  assert.equal(fx.towerLevel, 0);
  assert.equal(fortName('tower'), 'Arrow Tower');
  assert.ok(fortEffectText('walls', 2).includes(String(FORTS.effects.walls.defMult[1])));
  assert.ok(fortEffectText('beacon', 1).includes(String(FORTS.effects.beacon.warnSec[0])));
  assert.equal(fortsToast('upgraded', { fort: 'Walls', region: 'Fenwall', level: 2 }), 'Walls in Fenwall is now level II');
});

test('panel data: three slots (built / empty / locked), choices with reasons, a locked slot says when it opens', () => {
  const state = realm();
  const r = owned(state)[0];
  buildFort(state, world, r.id, 'tower');
  const data = fortsPanelData(state, world, r.id, 60 * 1000);
  assert.equal(data.slots.length, MAX_FORT_SLOTS);
  assert.deepEqual(data.slots.map((s) => s.state), ['built', 'empty', 'locked']);
  assert.equal(data.freeSlot, 1);
  assert.equal(data.choices.length, FORT_TYPES.length);
  assert.equal(data.choices.find((c) => c.type === 'tower').reason, FORTS.copy.reasons.duplicate);
  assert.ok(data.slots[0].demolishPrompt.startsWith('Demolish Arrow Tower?'));
  assert.ok(data.slots[2].unlockLabel.includes('II'));
  assert.ok(data.slots[2].unlockInMs > 0);
  assert.equal(data.owned, true);
});

test('map marks show owned and occupied fortifications with the tower\'s tile', () => {
  const state = realm();
  const [a, b] = owned(state);
  buildFort(state, world, a.id, 'tower');
  buildFort(state, world, b.id, 'walls');
  occupy(state, world, b.id, 3, 0);
  const marks = fortsMarksData(state, world);
  const ma = marks.find((m) => m.regionId === a.id);
  assert.equal(ma.occupiedBy, null);
  assert.equal(ma.towerTile, fortTowerTiles(world, a.id, 1)[0]);
  const mb = marks.find((m) => m.regionId === b.id);
  assert.equal(mb.occupiedBy, 3);
  assert.deepEqual(mb.forts, [{ type: 'walls', level: 1 }]);
});

test('sanitizeForts: junk-proof; resetForts empties', () => {
  assert.deepEqual(sanitizeForts(null), {});
  assert.deepEqual(sanitizeForts({ 1: [{ type: 'walls', level: 2 }, { type: 'walls', level: 1 }, { type: 'beacon', level: 3 }, { type: 'x', level: 1 }],
    2: 'no', a: [], 3: [] }), { 1: [{ type: 'walls', level: 2 }] });
  assert.deepEqual(sanitizeForts([[{ type: 'hall', level: 1 }]]), { 0: [{ type: 'hall', level: 1 }] });
  const many = sanitizeForts({ 4: FORT_TYPES.map((type) => ({ type, level: 1 })) });
  assert.equal(many[4].length, MAX_FORT_SLOTS);
  const state = realm();
  buildFort(state, world, owned(state)[0].id, 'walls');
  resetForts(state);
  assert.deepEqual(state.forts, {});
});

test('every upgrade that is sold changes the region\'s defenses, and the panel says what it does there, Dragonscale included (PLAN-PHASE17 17O)', () => {
  for (const dragonscale of [false, true]) {
    for (const type of FORT_TYPES) {
      const state = realm();
      state.boons.dragonscale = dragonscale;
      const r = owned(state)[0];
      const offered = fortsPanelData(state, world, r.id).choices.find((c) => c.type === type).effect;
      buildFort(state, world, r.id, type);
      assert.equal(offered, fortsPanelData(state, world, r.id).slots[0].effect, `${type}: the chooser promises what the panel then shows`);
      const fights = () => { // the level it fights at: the one whose plain effects are the region's
        const now = regionFortEffects(state, r.id);
        return [1, 2, 3].filter((l) => l <= FORTS.maxLevel[type]).find((l) => JSON.stringify(regionFortEffects({ ...state, boons: { dragonscale: false }, forts: { [r.id]: [{ type, level: l }] } }, r.id)) === JSON.stringify(now));
      };
      for (;;) {
        const slot = fortsPanelData(state, world, r.id).slots[0];
        assert.equal(slot.effect, fortEffectText(type, fights()), `${type} ${slot.level}: what it says is what it does`);
        assert.deepEqual([slot.counts, /Dragonscale/.test(slot.countsNote || '')], [fights(), fights() > slot.level]);
        const price = merchantFortPrice(state, world, r.id, type);
        const gold = state.gold;
        const before = fights();
        if (!upgradeFort(state, world, r.id, 0)) {
          assert.deepEqual([slot.upgradeCost, slot.nextEffect, state.gold, price], [null, null, gold, Infinity], `${type} ${slot.level}: neither the panel nor the merchant sells it`);
          assert.equal(before, FORTS.maxLevel[type], `${type}: as strong as it gets`);
          assert.equal(slot.reason, FORTS.copy.reasons[slot.level === FORTS.maxLevel[type] ? 'maxed' : 'dragonscale']);
          break;
        }
        assert.equal(fights(), before + 1, `${type} ${slot.level + 1}: the gold bought a level`);
        assert.equal(slot.nextEffect, fortEffectText(type, fights()));
        assert.ok(price > 0 && price < Infinity);
      }
      state.forts[r.id][0].level = FORTS.maxLevel[type]; // at its top before the Dragon fell: nothing above it to count as
      const top = fortsPanelData(state, world, r.id).slots[0];
      assert.deepEqual([top.effect, top.countsNote, top.upgradeCost, top.reason, fights()], [fortEffectText(type, FORTS.maxLevel[type]), null, null, FORTS.copy.reasons.maxed, FORTS.maxLevel[type]]);
    }
  }
});

test('the fortify contract never asks for more levels than are for sale, Dragonscale included (PLAN-PHASE17 17O)', () => {
  for (const dragonscale of [false, true]) {
    const forSale = (state) => { // what the player could really still buy: buy it all
      const s = structuredClone(state);
      let n = 0;
      for (const r of world.regions) {
        for (const type of FORT_TYPES) if (buildFort(s, world, r.id, type)) n += 1;
        for (let slot = 0; slot < MAX_FORT_SLOTS; slot++) while (upgradeFort(s, world, r.id, slot)) n += 1;
      }
      return n;
    };
    for (const level of [1, 2, 3]) { // two regions, every slot built at this level
      const state = realm();
      const kept = owned(state).slice(0, 2).map((r) => r.id);
      state.owner = state.owner.map((o, id) => (o !== 0 || kept.includes(id) ? o : 1));
      state.boons.dragonscale = dragonscale;
      for (const id of kept) state.forts[id] = ['tower', 'walls'].map((type) => ({ type, level }));
      const most = forSale(state);
      assert.equal(most, 4 * Math.max(0, (dragonscale ? 2 : 3) - level));
      const goals = new Set();
      for (let i = 0; i < 150; i++) {
        if (state.bounties) state.bounties.slots = [];
        for (const c of ensureBounties(state, world).slots) if (c && c.kind === 'fortify') goals.add(c.goal);
      }
      assert.equal(goals.size > 0, most >= 2, `level ${level}, Dragonscale ${dragonscale}: a contract is offered while there is something to build`);
      assert.ok(Math.max(0, ...goals) <= most, `level ${level}, Dragonscale ${dragonscale}: asks for ${[...goals]}, only ${most} for sale`);
    }
  }
});

test('a locked slot opens when its countdown says, under Grand Festival and after a Harvest Festival too (PLAN-PHASE17 17O)', () => {
  const HOUR = 3600 * 1000;
  for (const [name, set] of [
    ['a plain realm', () => {}],
    ['Grand Festival', (s) => { s.edict = { id: 'grandFestival', challenges: [] }; }],
    ['a Harvest Festival', (s) => { s.worldEvents.harvests = [{ from: HOUR / 2, until: 5 * HOUR, mult: 2 }]; }],
  ]) {
    const state = realm();
    const r = owned(state)[0];
    set(state);
    state.prosperity = world.regions.map(() => 0);
    const at = HOUR / 6;
    const locked = [
      ...fortsPanelData(state, world, r.id, at).slots.flatMap((x, i) => (x.state === 'locked' ? [{ panel: fortsPanelData, i, opensAt: at + x.unlockInMs }] : [])),
      ...worksPanelData(state, world, r.id, at).slots.flatMap((x, i) => (x.state === 'locked' ? [{ panel: worksPanelData, i, opensAt: at + x.unlockInMs }] : [])),
    ];
    assert.equal(locked.length, 3, name);
    for (const { panel, i, opensAt } of locked) {
      state.prosperity = world.regions.map(() => 0); // a level never drops, so each slot starts afresh
      updateProsperity(state, world, opensAt - 1000);
      assert.equal(panel(state, world, r.id, opensAt - 1000).slots[i].state, 'locked', `${name}: slot ${i + 1} is still locked a second before`);
      updateProsperity(state, world, opensAt);
      assert.equal(panel(state, world, r.id, opensAt).slots[i].state, 'empty', `${name}: slot ${i + 1} opens on time`);
    }
  }
});
