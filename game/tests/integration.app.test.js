// Integration-layer logic that needs no browser: state container, autosave gating,
// idle ticker, tutorial controller, world picking / framing helpers, bucket choice.
import test from 'node:test';
import assert from 'node:assert/strict';

import { createStateContainer } from '../app/stateContainer.js';
import { createAutosave } from '../app/autosave.js';
import { createIdleTicker } from '../app/idle.js';
import { createChallengeGame } from '../meta/challenges.js';
import { scenarioSpec } from '../meta/scenarios.js';
import { createTutorialController } from '../app/tutorial.js';
import {
  pickLandTile, regionLabelAnchors, realmBounds, realmFraming, frameInRect, battleBounds, freeRect, HEX_MARGIN,
} from '../scenes/worldLayers.js';
import { pickBucket, BUCKETS } from '../render/terrainCache.js';
import { SAVE_KEY, saveTo } from '../meta/save.js';
import { PLAYER_FACTION, createGame } from '../meta/state.js';
import { buildArena, canBuildArena } from '../battle/arena.js';
import { generateWorld } from '../world/generate.js';
import { createCamera } from '../render/camera.js';
import { TUTORIAL_STEPS } from '../scenes/timing.js';
import { effectiveRegionIncome } from '../app/income.js';
import { incomePerSec } from '../meta/economy.js';
import { conquer, enemyBattleStats, playerBattleStats } from '../meta/progression.js';
import { worksIncomeMult } from '../meta/worksEffects.js';

function memoryStorage(initial = {}) {
  const m = new Map(Object.entries(initial));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    _m: m,
  };
}

test('state container: fresh boot, save round-trip, repair, restart', () => {
  const storage = memoryStorage();
  const c = createStateContainer({ storage, now: () => 1000 });
  const first = c.boot();
  assert.equal(first.resumed, false);
  assert.equal(first.state.owner.filter((o) => o === PLAYER_FACTION).length, 1);

  saveTo(storage, first.state);
  const c2 = createStateContainer({ storage, now: () => 2000 });
  const second = c2.boot();
  assert.equal(second.resumed, true);
  assert.equal(second.state.seed, first.state.seed);
  assert.equal(second.world.regions.length, first.world.regions.length);

  // A save whose owner table does not fit its world is repaired, never trusted.
  const broken = JSON.parse(storage.getItem(SAVE_KEY));
  broken.owner = [0, 1];
  storage.setItem(SAVE_KEY, JSON.stringify(broken));
  const c3 = createStateContainer({ storage, now: () => 3000 });
  const third = c3.boot();
  assert.equal(third.state.owner.length, third.world.regions.length);

  third.state.gold = 500;
  const again = c3.restart();
  assert.equal(again.state.gold, 0);
  assert.equal(again.world.seed, third.world.seed, 'restart keeps the continent');
});

test('state container: newRealm(seed) is deterministic; garbage storage boots a fresh realm', () => {
  const c = createStateContainer({ storage: memoryStorage({ [SAVE_KEY]: '{not json' }), now: () => 1 });
  assert.equal(c.boot().resumed, false);
  const a = c.newRealm(42);
  const b = createStateContainer({ storage: memoryStorage(), now: () => 1 }).newRealm(42);
  assert.deepEqual(a.state.owner, b.state.owner);
  assert.equal(a.world.regions.length, b.world.regions.length);
});

test('autosave: gated by canSave, fires on the interval, stamps lastSeen', () => {
  const storage = memoryStorage();
  const state = createStateContainer({ storage: memoryStorage(), now: () => 5 }).newRealm(7).state;
  let allowed = false;
  let clock = 111_000;
  const auto = createAutosave({ storage, getState: () => state, now: () => clock, canSave: () => allowed });
  auto.tick(6);
  assert.equal(storage.getItem(SAVE_KEY), null, 'nothing written while gated');
  allowed = true;
  auto.tick(4.9);
  assert.equal(storage.getItem(SAVE_KEY), null, 'not yet 5 s');
  auto.tick(0.2);
  const saved = JSON.parse(storage.getItem(SAVE_KEY));
  assert.equal(saved.lastSeen, 111_000);
  clock = 222_000;
  auto.save();
  assert.equal(JSON.parse(storage.getItem(SAVE_KEY)).lastSeen, 222_000);
});

test('autosave survives a throwing storage', () => {
  const state = createStateContainer({ storage: memoryStorage(), now: () => 5 }).newRealm(7).state;
  const auto = createAutosave({
    storage: { setItem() { throw new Error('quota'); } }, getState: () => state, now: () => 1,
  });
  assert.doesNotThrow(() => { auto.tick(10); auto.save(); });
});

test('idle ticker accrues wall-clock income and schedules pops from the owned regions', () => {
  const { state, world } = createStateContainer({ storage: memoryStorage(), now: () => 1 }).newRealm(7);
  let r = 0;
  const rng = () => { r = (r + 0.37) % 1; return r; };
  const ticker = createIdleTicker({ getState: () => state, getWorld: () => world, rng });
  const before = state.gold;
  let pop = null;
  for (let i = 0; i < 20 && !pop; i++) pop = ticker.tick(0.5);
  assert.ok(state.gold > before, 'gold ticks up');
  assert.ok(pop, 'a pop fires within 10 s');
  assert.equal(state.owner[pop.regionId], PLAYER_FACTION);
  assert.ok(pop.gold > 0);
});

test('a coin over a region is what that region pays in three seconds, and none rises where no gold is paid (PLAN-PHASE17 17AF)', () => {
  const next = (state, world) => {
    let r = 0;
    const ticker = createIdleTicker({ getState: () => state, getWorld: () => world, rng: () => { r = (r + 0.37) % 1; return r; } });
    for (let i = 0; i < 60; i++) { const pop = ticker.tick(0.5); if (pop) return pop; }
    return null;
  };
  const { state, world } = createStateContainer({ storage: memoryStorage(), now: () => 1 }).newRealm(7);
  const card = (pop) => effectiveRegionIncome(state, world, world.regions[pop.regionId]) * 3;
  const early = next(state, world);
  assert.equal(early.gold, card(early));
  state.upgrades.taxes = 20;
  const late = next(state, world);
  assert.equal(late.gold, card(late));
  assert.ok(late.gold > early.gold * 1.4, `with twenty levels of Taxes too: ${early.gold.toFixed(1)} -> ${late.gold.toFixed(1)}`);
  const battle = createChallengeGame('scenario', scenarioSpec('gatekeeper'));
  assert.equal(next(battle.state, battle.world), null, 'a scenario that is a pure battle: "+11" rose over its regions while its purse stayed at 0');
  assert.equal(battle.state.gold, 0);
});

test('tutorial controller: a set of seen steps, the right step for the facts, events and timeouts, the hints setting, replay', () => {
  const { state } = createStateContainer({ storage: memoryStorage(), now: () => 1 }).newRealm(7);
  const tut = createTutorialController({ getState: () => state });
  const world = { scene: 'world', panelsClosed: true, cardOpen: false, cardAttackable: false, cardUnscouted: false, frontierCount: 3, battlesWon: 0, conquests: 0, realmComplete: false, ownedFrontierCount: 1 };
  assert.deepEqual(state.tutorial, { seen: {}, done: false });
  assert.equal(tut.pick(world).id, 'W0');
  tut.notify('nothing'); // not W0's event
  assert.equal(tut.pick(world).id, 'W0');
  tut.update(4);
  assert.equal(tut.pick(world).id, 'W0');
  tut.update(1.5); // W0 has a 5 s timeout, counted while it is on screen
  assert.ok(state.tutorial.seen.W0);
  assert.equal(tut.pick(world).id, 'W1', 'W1 follows W0');
  tut.notify('panAndZoom');
  assert.equal(tut.pick(world).id, 'W2');
  // W2 needs a frontier; the card opening (W3) wins once a region is selected and attackable
  tut.notify('regionSelected');
  assert.ok(state.tutorial.seen.W2);
  assert.equal(tut.pick({ ...world, cardOpen: true, cardAttackable: true }).id, 'W3');
  tut.notify('battleStart');
  assert.equal(tut.pick({ ...world, cardOpen: true, cardAttackable: true }), null, 'nothing else on the map before the first victory');
  // the tutorial battle: B1 first, then B3 on the first capture (and only while it is shown); B2 (send size) and B4 (multi-select) wait for the
  // second battle (Phase 10A: four hints in the tutorial battle's first 10 s)
  const battle0 = { scene: 'battle', live: true, t: 3, battlesBefore: 0, ownSites: 1, enemySites: 3, captured: 0, rallyReady: false, firestormReady: false, selectedCount: 0, noRouteSeen: false };
  assert.equal(tut.pick(battle0).id, 'B1');
  assert.equal(tut.pick({ ...battle0, scene: 'world' }), null, 'a battle step is silent on the map');
  assert.equal(tut.pick(battle0).id, 'B1');
  tut.dismiss();
  assert.ok(state.tutorial.seen.B1, 'the x marks the current step seen');
  assert.equal(tut.pick(battle0), null, 'no send-size hint in the tutorial battle');
  assert.equal(tut.pick({ ...battle0, captured: 1, ownSites: 2 }).id, 'B3', 'the first capture explains captures and the keep');
  tut.notify('capture');
  assert.ok(state.tutorial.seen.B3, 'a capture while B3 is on screen marks it seen');
  assert.equal(tut.pick({ ...battle0, captured: 1, ownSites: 2 }), null, 'no multi-select hint in the tutorial battle either');
  // the second battle
  const battle = { ...battle0, battlesBefore: 1 };
  assert.equal(tut.pick(battle).id, 'B2');
  tut.notify('sizeChanged');
  assert.equal(tut.pick({ ...battle, ownSites: 2 }).id, 'B4');
  tut.notify('multiSend');
  assert.equal(tut.pick({ ...battle0, ownSites: 2, t: 16, rallyReady: true }), null, 'no Rally hint in the tutorial battle');
  assert.equal(tut.pick({ ...battle, ownSites: 2, t: 6, rallyReady: true }), null, 'Rally waits for 15 s');
  assert.equal(tut.pick({ ...battle, ownSites: 2, t: 16, rallyReady: true }).id, 'B5');
  tut.notify('rally');
  // steps that need a feature stay silent until it is on; Firestorm only when it is ready
  assert.equal(tut.pick({ ...battle, battlesBefore: 1, t: 25, features: {} }).id, 'C3', 'C1 and C2 need supply lines; C3 goes ahead without them');
  const noCapture = tut.pick({ ...battle, battlesBefore: 1, t: 25, captured: 0, features: { supply: true } });
  assert.notEqual(noCapture && noCapture.id, 'C1', 'the supply-line hint waits for the first capture of this battle');
  assert.equal(tut.pick({ ...battle, battlesBefore: 1, t: 25, captured: 1, features: { supply: true } }).id, 'C1');
  tut.notify('pauseOrSpeed');
  assert.ok(state.tutorial.seen.C3, 'an event marks a step seen even when it is not the one on screen');
  assert.equal(tut.pick({ ...battle, firestormReady: true }).id, 'P1');
  // the world again
  assert.equal(tut.pick({ ...world, battlesWon: 1 }).id, 'M1');
  tut.notify('councilOpened');
  assert.equal(tut.pick({ ...world, battlesWon: 1, cardOpen: true, cardUnscouted: true }).id, 'M2');
  assert.equal(tut.pick({ ...world, battlesWon: 1, realmComplete: true }).id, 'M4');
  const m3 = { ...world, battlesWon: 3, conquests: 3, ownedFrontierCount: 2, features: { works: true }, worksDue: true, worksRegion: 4 };
  assert.equal(tut.pick({ ...m3, worksRegion: -1 }), null, 'M3 needs an owned region with a free slot and a hostile border to point at');
  assert.equal(tut.pick({ ...m3, worksDue: false }), null, 'and no Work built yet');
  assert.equal(tut.pick(m3).id, 'M3');
  tut.notify('workBuilt');
  assert.ok(state.tutorial.seen.M3, 'a Work built marks M3 seen');
  // hints off: nothing shows, nothing is lost
  state.settings.hints = false;
  assert.equal(tut.pick(world), null);
  state.settings.hints = true;
  // replay: every step unseen again, hints on
  tut.replay();
  assert.deepEqual(state.tutorial, { seen: {}, done: false });
  assert.equal(tut.pick(world).id, 'W0');
  state.tutorial.done = true;
  assert.equal(tut.pick(world), null, 'done switches every hint off');
  assert.equal(TUTORIAL_STEPS.map((x) => x.id).join(' '), 'W0 W1 W2 W3 B1 B2 B3 B4 B5 C1 C2 C3 P3 P1 P2 P4 P5 M1 M2 M3 M4 F1 F3 F4 G1 G2 R1 V1 V2 V3 U2 V4 V6 X1 X2 X3 V7 V5 Q1 Q2 D1 D2 A1 U1 S1 K1 L1 H1 J1');
});

test('pickLandTile resolves tile centres (and mountain faces) to the tile drawn there', () => {
  const world = generateWorld(7);
  let checked = 0;
  for (const t of world.tiles) {
    if (!t.land) continue;
    const hit = pickLandTile(world, t.x, t.y - (t.elev === 3 ? 0.5 : t.elev === 2 ? 0.34 : 0.22));
    // A raised tile's visible top must pick that tile unless a nearer (later-row) tile covers it.
    assert.ok(hit && hit.land, 'a land tile is hit');
    assert.ok(hit.row >= t.row || hit.i === t.i);
    checked++;
  }
  assert.ok(checked > 200);
  assert.equal(pickLandTile(world, -50, -50), null, 'off the grid is null');
});

test('label anchors sit on land in their own region; realm bounds cover owned + frontier', () => {
  const world = generateWorld(7);
  const anchors = regionLabelAnchors(world);
  assert.equal(anchors.length, world.regions.length);
  for (const region of world.regions) {
    const a = anchors[region.id];
    assert.ok(a.x >= region.bbox.minX - 1 && a.x <= region.bbox.maxX + 1, `region ${region.id} x`);
    assert.ok(a.y >= region.bbox.minY - 2 && a.y <= region.bbox.maxY + 1, `region ${region.id} y`);
  }
  const { state } = createStateContainer({ storage: memoryStorage(), now: () => 1 }).newRealm(7);
  const b = realmBounds(state, state.owner.length ? generateWorld(7) : world);
  const start = world.regions[world.startRegion].bbox;
  assert.ok(b.minX <= start.minX && b.maxX >= start.maxX && b.minY <= start.minY && b.maxY >= start.maxY);
});

test('a battle is framed with every settlement whole: none half off the side of a phone (PLAN-PHASE25 25B)', () => {
  const focus = { minX: 0, minY: 0, maxX: 8, maxY: 9 };
  const inner = battleBounds(focus, [{ x: 3, y: 3 }, { x: 5, y: 8 }]);
  assert.deepEqual(inner, { minX: 0, minY: -0.6, maxX: 8, maxY: 9 }, 'nothing at the edge: no room is given away');
  const b = battleBounds(focus, [{ x: 0, y: 3 }, { x: 8, y: 8 }], { roof: 0 });
  assert.deepEqual(b, { minX: -0.8, minY: 0, maxX: 8.8, maxY: 9 });
  // on the phone, real regions: the middle of every settlement stands at least 30 px inside the screen (it was 18 in one battle of three)
  let battles = 0;
  for (const seed of [1, 7]) {
    const world = generateWorld(seed);
    const state = createGame(seed, world, 0);
    for (const r of world.regions) {
      const owner = state.owner.map((o, i) => (r.neighbors.includes(i) ? 0 : o));
      if (owner[r.id] === 0 || !canBuildArena(world, owner, r.id)) continue;
      const arena = buildArena(world, owner, r.id, playerBattleStats(state, world, r.id), enemyBattleStats(world, state, r.id));
      const at = arena.sites.map((s) => world.tiles[s.tile]);
      const v = frameInRect({ viewW: 390, viewH: 844 }, battleBounds(arena.focus, at), { x0: 8, y0: 110, x1: 382, y1: 674 }, { padding: 10, maxZoom: 46 });
      for (const p of at) { const x = 195 + (p.x - v.x) * v.zoom; assert.ok(x >= 29 && x <= 361, `seed ${seed}, ${r.name}: a settlement at ${x.toFixed(0)} px`); }
      battles += 1;
    }
  }
  assert.ok(battles > 30, `${battles}`);
});

test('frameInRect centres the bounds in the free rect and caps zoom', () => {
  const cam = createCamera({ minZoom: 0.05, maxZoom: 200 });
  cam.resize(1440, 900);
  const rect = freeRect(1440, 900);
  assert.ok(rect.y0 >= 80, 'below the HUD');
  assert.ok(rect.x1 <= 1440 - 340, 'leaves room for the region card');
  const t = frameInRect(cam, { minX: 10, minY: 10, maxX: 14, maxY: 12 }, rect, { padding: 24, maxZoom: 26 });
  assert.equal(t.zoom, 26);
  cam.x = t.x; cam.y = t.y; cam.zoom = t.zoom;
  const p = cam.worldToScreen(12, 11);
  assert.ok(Math.abs(p.x - (rect.x0 + rect.x1) / 2) < 1e-6);
  assert.ok(Math.abs(p.y - (rect.y0 + rect.y1) / 2) < 1e-6);
  // big bounds are limited by the rect, not by the cap
  const big = frameInRect(cam, { minX: 0, minY: 0, maxX: 80, maxY: 50 }, rect, { padding: 24, maxZoom: 26 });
  assert.ok(big.zoom < 14);
});

test('realmFraming: home + nearest frontier, no more than stays readable', () => {
  const world = generateWorld(7);
  const { state } = createStateContainer({ storage: memoryStorage(), now: () => 1 }).newRealm(7);
  const cam = createCamera({ minZoom: 0.05, maxZoom: 200 });
  cam.resize(1440, 900);
  const rect = freeRect(1440, 900);
  const b = realmFraming(state, generateWorld(7), cam, rect, { minReadable: 19, padding: 30 });
  const home = world.regions[world.startRegion].bbox;
  // A region's bbox is its tile centres: the framing adds a hex-and-a-bit margin so the outer hexes are fully in view.
  assert.ok(b.minX <= home.minX - HEX_MARGIN + 1e-9 && b.maxX >= home.maxX + HEX_MARGIN - 1e-9);
  const full = realmBounds(state, world);
  assert.ok(b.maxX - b.minX <= full.maxX - full.minX + 2 * HEX_MARGIN + 1e-9);
  const phone = freeRect(390, 844);
  assert.equal(phone.x0, 10);
  assert.ok(phone.y0 >= 72);
});

test('bake bucket choice: covers the range, with hysteresis', () => {
  assert.equal(pickBucket(20), 22);
  assert.equal(pickBucket(1000), BUCKETS[BUCKETS.length - 1]);
  assert.equal(pickBucket(2), BUCKETS[0]);
  const b = pickBucket(30);
  assert.equal(pickBucket(b * 1.1, b), b, 'small zoom wiggles keep the bucket');
  assert.notEqual(pickBucket(b * 1.6, b), b, 'a real zoom change re-buckets');
});

test('the income the region cards show adds up to what the game pays, Markets included (app/income.js mirrors meta/economy.js)', () => {
  const { state, world } = createStateContainer({ storage: memoryStorage(), now: () => 1 }).newRealm(7);
  for (let i = 0; i < 3; i++) {
    const next = world.regions.find((r) => state.owner[r.id] !== PLAYER_FACTION && r.neighbors.some((n) => state.owner[n] === PLAYER_FACTION));
    conquer(state, world, next.id, 1000 + i);
  }
  const owned = world.regions.filter((r) => state.owner[r.id] === PLAYER_FACTION);
  const sum = () => owned.reduce((a, r) => a + effectiveRegionIncome(state, world, r), 0);
  assert.ok(Math.abs(sum() - incomePerSec(state, world)) < 1e-9, 'no Works: the cards sum to incomePerSec');
  const before = effectiveRegionIncome(state, world, owned[1]);
  state.works = { [owned[1].id]: [{ type: 'market', level: 2 }] };
  assert.ok(worksIncomeMult(state, owned[1].id) > 1, 'a Market raises its region');
  assert.ok(Math.abs(sum() - incomePerSec(state, world)) < 1e-9, 'with a Market: the cards still sum to incomePerSec');
  assert.ok(effectiveRegionIncome(state, world, owned[1]) > before, 'and the Market region shows its raise');
});

test('the region cards add up to what the game pays with a Deed, an Edict, the Royal Hoard or a scenario that pays nothing (PLAN-PHASE17 17I)', () => {
  const close = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));
  const cases = [
    ['Age of Iron (-15% income)', (s) => { s.edict = { id: 'ageOfIron', challenges: [], scoutsUsed: 0 }; }],
    ['the Conqueror Deed at its top tier', (s) => { s.generals.deeds.earned.conqueror = 3; }],
    ['the Royal Hoard on a full treasury', (s) => { s.boons2.owned.push('hoard'); s.gold = 1e9; }],
    ['a scenario that pays nothing', (s) => { s.challenge = { mods: { incomeMult: 0 } }; }],
  ];
  for (const [label, apply] of cases) {
    const { state, world } = createStateContainer({ storage: memoryStorage(), now: () => 1 }).newRealm(7);
    for (let i = 0; i < 3; i++) {
      const next = world.regions.find((r) => state.owner[r.id] !== PLAYER_FACTION && r.neighbors.some((n) => state.owner[n] === PLAYER_FACTION));
      conquer(state, world, next.id, 1000 + i);
    }
    const plain = incomePerSec(state, world);
    apply(state);
    const paid = incomePerSec(state, world);
    assert.notEqual(paid, plain, `${label} changes what the game pays`);
    const cards = world.regions.filter((r) => state.owner[r.id] === PLAYER_FACTION).reduce((a, r) => a + effectiveRegionIncome(state, world, r), 0);
    assert.ok(close(cards, paid), `${label}: the region cards add up to ${cards}/s, the game pays ${paid}/s`);
  }
});

test('the Living Frontier steps (F1-F4): a raid toast with Go on the map or in a battle, two battles at once, then fortify', async () => {
  const { createTutorialController } = await import('../app/tutorial.js');
  const seen = {};
  const st = { tutorial: { seen, done: false }, settings: { hints: true } };
  const tut = createTutorialController({ getState: () => st });
  const all = (ids) => ids.forEach((id) => { seen[id] = true; });
  all(['W0', 'W1', 'W2', 'W3', 'B1', 'B2', 'B3', 'B4', 'B5', 'C1', 'C2', 'C3', 'P1', 'P2', 'M1', 'M2', 'M3', 'M4']);
  const world = { scene: 'world', panelsClosed: true, cardOpen: false, frontierCount: 3, battlesWon: 3, conquests: 4, incoming: 0, raidToast: false, raids: 0, fortRegion: 5, features: { frontier: true, works: true, supply: true } };
  assert.equal(tut.pick(world), null, 'nothing before the first raid');
  assert.equal(tut.pick({ ...world, incoming: 1, raidToast: true }).id, 'F1', 'a war band is coming: Go or the Captain');
  assert.equal(tut.pick({ ...world, incoming: 1, raidToast: true, features: {} }), null, 'silent while the frontier is off');
  const battle = { scene: 'battle', live: true, t: 20, battlesBefore: 3, ownSites: 2, enemySites: 3, captured: 1, incoming: 1, raidToast: true, runs: 1, features: { frontier: true, supply: true } };
  assert.equal(tut.pick(battle).id, 'F1', 'in a battle elsewhere too');
  tut.notify('raidGo');
  assert.ok(seen.F1, 'Go marks it seen');
  assert.equal(tut.pick({ ...battle, incoming: 0, runs: 2 }).id, 'F3', 'two battles at once: switch');
  tut.notify('battleSwitched');
  assert.equal(tut.pick({ ...world, raids: 1, fortRegion: -1 }), null, 'no region to fortify, no hint');
  assert.equal(tut.pick({ ...world, raids: 1 }).id, 'F4', 'after the first raid: fortify');
  tut.notify('fortBuilt');
  assert.equal(tut.pick({ ...world, raids: 1 }), null);
});

test('the revisited hints put back what they changed: the record, and the Hints setting of a player who had them off (PLAN-PHASE17 17L)', () => {
  const c = createStateContainer({ storage: memoryStorage(), now: () => 1 });
  c.newRealm(7);
  const tut = createTutorialController({ getState: () => c.get().state, getRealm: () => c.main().state });
  const st = c.get().state;
  st.tutorial = { seen: { W0: true, W1: true }, done: true };
  st.settings.hints = false;
  tut.revisit(true);
  assert.equal(tut.revisiting(), true);
  assert.deepEqual(st.tutorial, { seen: {}, done: false });
  assert.equal(st.settings.hints, true, 'they show');
  tut.notify('regionSelected'); // W2 is seen meanwhile
  tut.revisit(false);
  assert.equal(tut.revisiting(), false);
  assert.equal(st.settings.hints, false, 'they stayed on');
  assert.deepEqual({ seen: Object.keys(st.tutorial.seen).filter((k) => /^W[012]$/.test(k)).sort(), done: st.tutorial.done }, { seen: ['W0', 'W1', 'W2'], done: true });
  // the switch is off for a realm it did not restart: a new one, and one whose tutorial was replayed since
  tut.revisit(true);
  c.newRealm(8);
  assert.equal(tut.revisiting(), false, 'a new realm has its own record');
  tut.revisit(false);
  assert.deepEqual(c.get().state.tutorial, { seen: {}, done: false }, 'its hints were all marked seen');
  tut.revisit(true);
  tut.replay();
  assert.equal(tut.revisiting(), false);
  // a founding carries the record over, so the switch still knows it
  c.get().state.tutorial.seen.W0 = true;
  tut.revisit(true);
  c.get().state.tutorial = { ...c.get().state.tutorial, done: true };
  assert.equal(tut.revisiting(), true);
});

test('hints restarted while a challenge is played are the realm\'s: a challenge shows none, and its state is thrown away (PLAN-PHASE17 17L)', () => {
  const c = createStateContainer({ storage: memoryStorage(), now: () => 1 });
  c.newRealm(7);
  const realm = c.get();
  realm.state.tutorial = { seen: { W0: true }, done: true };
  const other = createStateContainer({ storage: memoryStorage(), now: () => 1 }).newRealm(9);
  other.state.tutorial = { seen: {}, done: true };
  const tut = createTutorialController({ getState: () => c.get().state, getRealm: () => c.main().state });
  c.enterSandbox(other);
  tut.replay();
  assert.deepEqual(other.state.tutorial, { seen: {}, done: true }, 'no hints in the challenge');
  c.leaveSandbox();
  assert.deepEqual(realm.state.tutorial, { seen: {}, done: false }, 'the realm\'s start again');
});
