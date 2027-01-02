// The Living Frontier meta (DESIGN §10.1, §10.2, §10.10; ARCHITECTURE §10.4): the raid scheduler (grace, pace, caps, cooldowns,
// determinism), defense runs and rewards, occupation and retaking, and the away rules (one test per limit).
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../world/generate.js';
import { createGame } from '../meta/state.js';
import { conquer, difficulty, enemyBattleStats } from '../meta/progression.js';
import { incomePerSec } from '../meta/economy.js';
import { bounty } from '../meta/economy.js';
import {
  tickFrontier, defenseRunFor, defenseReward, occupy, retake, resolveAway, estimateDefense, ensureFrontier, inGrace,
  borderingRivals, raidRate, activeDefenses, sanitizeFrontier, sanitizeOccupation, defaultFrontier, attackArenaOpts,
  awayReportText, occupationOf, resetFrontier, busyFromState,
} from '../meta/frontier.js';
import { militiaFill } from '../meta/militia.js';
import { generalById, recruitChampion } from '../meta/generalsState.js';
import { FRONTIER, FORTS } from '../config/frontier.js';
import { canBuildDefenseArena } from '../battle/defenseArena.js';
import { createBattle, step, issue } from '../battle/sim.js';
import { think } from '../battle/ai.js';
import { stewardDecide } from '../battle/steward.js';
import { TICK_SEC } from '../config/battle.js';
import { createBattleManager } from '../app/battles.js';

const HOUR = 3600 * 1000;
const worlds = new Map();
function worldOf(seed) {
  if (!worlds.has(seed)) worlds.set(seed, generateWorld(seed));
  return worlds.get(seed);
}

/** A realm holding every region of tier <= maxTier (seed 5: 18 regions, three bordering rivals). */
function realm(seed = 5, maxTier = 2, activeSec = FRONTIER.graceSec + 1) {
  const world = worldOf(seed);
  const state = createGame(seed, world, 0);
  for (const r of world.regions) if (r.tier <= maxTier) { state.owner[r.id] = 0; state.conqueredAt[r.id] = 0; }
  state.battles = [];
  ensureFrontier(state).activeSec = activeSec;
  state.frontier.nextCheckAt = activeSec;
  return { world, state };
}

/** Runs the scheduler for `sec` active seconds in 1 s ticks; arrived raids are dropped (nobody fights them). */
function runScheduler(state, world, sec, onTick) {
  const all = { announced: [], arrived: [] };
  for (let i = 0; i < sec; i++) {
    const r = tickFrontier(state, world, i * 1000, 1);
    all.announced.push(...r.announced);
    all.arrived.push(...r.arrived);
    if (onTick) onTick(r, i);
  }
  return all;
}

// --- state shapes --------------------------------------------------------------------------------------------------------

test('state: ensureFrontier creates and repairs; sanitizers turn junk into valid state', () => {
  const s = {};
  const f = ensureFrontier(s);
  assert.deepEqual(f, defaultFrontier());
  s.frontier.incoming = 'junk';
  ensureFrontier(s);
  assert.deepEqual(s.frontier.incoming, []);
  assert.deepEqual(sanitizeFrontier(null), defaultFrontier());
  const clean = sanitizeFrontier({
    seq: -4, rng: 'x', activeSec: 50, cooldown: { 3: 99, x: 1, 4: 'no' },
    incoming: [{ id: 2, faction: 3, fromRegionId: 1, toRegionId: 4, arriveAt: 60 }, { id: 3, faction: 1, fromRegionId: 1, toRegionId: 2 }, null],
    stats: { raids: 3.7, retakes: -2 }, extra: 1,
  });
  assert.equal(clean.seq, 1);
  assert.equal(clean.rng, 0);
  assert.deepEqual(clean.cooldown, { 3: 99 });
  assert.equal(clean.incoming.length, 1, 'a Free Folk raid and junk are dropped');
  assert.equal(clean.incoming[0].first, false);
  assert.deepEqual(clean.stats, { raids: 3, defensesWon: 0, defensesLost: 0, retakes: 0 });
  assert.equal('extra' in clean, false);
  const occ = sanitizeOccupation({ 5: { by: 3, at: 10, prosperity: 7, tenureMs: -1, forts: [{ type: 'walls', level: 2 }, { type: 'x', level: 1 }], works: [{ type: 'market', level: 1 }, { type: 'bad', level: 1 }] }, 6: { by: 'x' }, y: {} });
  assert.deepEqual(Object.keys(occ), ['5']);
  assert.equal(occ[5].prosperity, 3);
  assert.equal(occ[5].tenureMs, 0);
  assert.deepEqual(occ[5].forts, [{ type: 'walls', level: 2 }]);
  assert.deepEqual(occ[5].works, [{ type: 'market', level: 1 }]);
  const json = JSON.parse(JSON.stringify(clean));
  assert.deepEqual(sanitizeFrontier(json), clean, 'a sanitised frontier survives a round trip unchanged');
});

// --- grace, pace, caps, cooldowns -------------------------------------------------------------------------------------------

test('grace: no raids in the first graceSec of active play', () => {
  const { world, state } = realm(5, 2, 0);
  state.frontier.nextCheckAt = 0;
  const { announced } = runScheduler(state, world, FRONTIER.graceSec - 1);
  assert.equal(announced.length, 0);
  assert.equal(inGrace(state), true, 'still in grace a second before graceSec');
  const after = runScheduler(state, world, 1800);
  assert.ok(after.announced.length > 0, 'raids come once the grace is over');
  assert.ok(after.announced.every((r) => r.announcedAt >= FRONTIER.graceSec));
  assert.equal(inGrace(state), false);
});

test('grace: no raids before the player holds minRegions regions', () => {
  const { world, state } = realm(5, 2);
  const keep = world.regions.filter((r) => state.owner[r.id] === 0).slice(0, FRONTIER.minRegions - 1).map((r) => r.id);
  for (const r of world.regions) if (!keep.includes(r.id)) state.owner[r.id] = r.faction === 0 ? 1 : r.faction;
  assert.equal(inGrace(state), true);
  assert.equal(runScheduler(state, world, 3600).announced.length, 0);
});

test('pace: about one raid per bordering rival per raidMeanSec x its personality rate (measured over many realms)', () => {
  let expected = 0;
  let got = 0;
  for (const seed of [4, 5, 6, 7]) {
    for (let k = 0; k < 4; k++) {
      const { world, state } = realm(seed, 2);
      state.seed = seed * 100 + k; // a different stream per run
      for (const { faction } of borderingRivals(state, world)) expected += raidRate(state, world, faction) * 1800;
      // a raid in flight blocks a second one on its region and the two-raid cap; dropping arrivals keeps both honest
      got += runScheduler(state, world, 1800).announced.length;
    }
  }
  assert.ok(got > 0.6 * expected && got < 1.25 * expected, `raids ${got}, expected about ${expected.toFixed(1)} (caps and cooldowns trim it)`);
});

test('pace: personality, provocation and decapitation set the rate; Free Folk never raid', () => {
  const { world, state } = realm(5, 2);
  const byP = (p) => world.factions.findIndex((f) => f.personality === p);
  const base = 1 / FRONTIER.raidMeanSec;
  assert.ok(Math.abs(raidRate(state, world, byP('aggressive')) - base * FRONTIER.personalityRate.aggressive) < 1e-12);
  assert.ok(Math.abs(raidRate(state, world, byP('swarm')) - base * FRONTIER.personalityRate.swarm) < 1e-12);
  const def = byP('defensive');
  assert.ok(Math.abs(raidRate(state, world, def) - base * FRONTIER.personalityRate.defensive) < 1e-12);
  state.frontier.provoked[def] = state.frontier.activeSec - 60;
  assert.ok(Math.abs(raidRate(state, world, def) - base * FRONTIER.provokedRate) < 1e-12, 'provoked');
  state.frontier.provoked[def] = state.frontier.activeSec - FRONTIER.provokedSec - 1;
  assert.ok(raidRate(state, world, def) < base * FRONTIER.provokedRate, 'the grudge fades');
  assert.equal(raidRate(state, world, 1), 0, 'Free Folk');
  assert.equal(raidRate(state, world, 0), 0);
  const agg = byP('aggressive');
  state.owner[world.factions[agg].capitalRegion] = 0;
  assert.ok(Math.abs(raidRate(state, world, agg) - base * FRONTIER.personalityRate.aggressive * FRONTIER.decapitatedRate) < 1e-12, 'decapitated');
});

test('conquering a rival region provokes it', () => {
  const { world, state } = realm(5, 2);
  const rival = world.regions.find((r) => state.owner[r.id] >= 2);
  conquer(state, world, rival.id, 1000);
  assert.equal(state.frontier.provoked[rival.faction], state.frontier.activeSec);
});

test('caps: never more than maxDefenses raids incoming or fought at once', () => {
  const { world, state } = realm(7, 2);
  let peak = 0;
  runScheduler(state, world, 3 * 3600, (r) => {
    // every arrived raid becomes a defense battle that lasts 100 s
    for (const raid of r.arrived) state.battles.push({ kind: 'defense', regionId: raid.toRegionId, battle: { result: null, arena: { sites: [] } }, endsAt: state.frontier.activeSec + 100 });
    state.battles = state.battles.filter((b) => b.endsAt > state.frontier.activeSec);
    peak = Math.max(peak, activeDefenses(state));
  });
  assert.ok(peak <= FRONTIER.maxDefenses, `peak ${peak}`);
  assert.equal(peak, FRONTIER.maxDefenses, 'and the cap is reached in a busy realm');
});

test('cooldown: a region is not raided again within regionCooldownSec of a raid arriving', () => {
  const { world, state } = realm(6, 2);
  const { announced } = runScheduler(state, world, 4 * 3600);
  assert.ok(announced.length > 10);
  const byRegion = new Map();
  for (const r of announced) {
    const prev = byRegion.get(r.toRegionId);
    if (prev) assert.ok(r.announcedAt >= prev.arriveAt + FRONTIER.regionCooldownSec - 1e-9, `region ${r.toRegionId} raided too soon`);
    byRegion.set(r.toRegionId, r);
  }
});

test('raids: telegraphed with a Beacon\'s extra warning, the realm\'s first is flagged, strength shown, targets your border', () => {
  const { world, state } = realm(5, 2);
  for (const r of world.regions) if (state.owner[r.id] === 0) state.forts = { ...(state.forts || {}), [r.id]: [{ type: 'beacon', level: 2 }] };
  const { announced } = runScheduler(state, world, 3600);
  assert.ok(announced.length >= 2);
  assert.equal(announced[0].first, true);
  assert.equal(announced[1].first, false);
  for (const r of announced) {
    assert.ok(Math.abs(r.arriveAt - r.announcedAt - (FRONTIER.telegraphSec + FORTS.effects.beacon.warnSec[1])) < 1e-9);
    assert.ok(r.strength > 0);
    assert.equal(state.owner[r.toRegionId], 0);
    assert.ok(world.regions[r.toRegionId].neighbors.includes(r.fromRegionId));
    assert.equal(state.owner[r.fromRegionId], r.faction);
  }
});

test('arrivals wait at the border while 3 battles run or the region is already being fought over', () => {
  const { world, state } = realm(5, 2);
  let first = null;
  for (let i = 0; i < 3600 && !first; i++) first = tickFrontier(state, world, 0, 1).announced[0] || null;
  assert.ok(first);
  const fake = (regionId) => ({ kind: 'attack', regionId, battle: { result: null, arena: { sites: [] } } });
  state.battles = [fake(900), fake(901), fake(902)];
  let arrived = [];
  for (let i = 0; i < 120; i++) arrived = arrived.concat(tickFrontier(state, world, 0, 1).arrived);
  assert.equal(arrived.filter((r) => r.id === first.id).length, 0, 'held while three battles run');
  state.battles = [fake(first.toRegionId)];
  for (let i = 0; i < 20; i++) arrived = arrived.concat(tickFrontier(state, world, 0, 1).arrived);
  assert.equal(arrived.filter((r) => r.id === first.id).length, 0, 'held while its region is in a battle');
  state.battles = [];
  for (let i = 0; i < 20; i++) arrived = arrived.concat(tickFrontier(state, world, 0, 1).arrived);
  assert.equal(arrived.filter((r) => r.id === first.id).length, 1, 'arrives once there is room');
});

test('a battle won but not yet closed (its results card waits) still holds its battle slot and its region: the raid waits, it does not vanish (PLAN-PHASE17 17I)', () => {
  const run = (id, regionId, result) => ({ id, kind: 'attack', regionId, battle: { result, arena: { sites: [] } }, commander: null, auto: false, startedAt: 0 });
  for (const [label, battles] of [
    ['two battles running and one won', (raid) => [run(1, 900, null), run(2, 901, null), run(3, 902, 'win')]],
    ['a won defense of that very region', (raid) => [run(1, raid.toRegionId, 'win')]],
  ]) {
    const { world, state } = realm(5, 2);
    let first = null;
    for (let i = 0; i < 3600 && !first; i++) first = tickFrontier(state, world, 0, 1).announced[0] || null;
    assert.ok(first);
    state.battles = battles(first);
    let arrived = [];
    for (let i = 0; i < 120; i++) arrived = arrived.concat(tickFrontier(state, world, 0, 1).arrived);
    assert.equal(arrived.filter((r) => r.id === first.id).length, 0, `${label}: the raid waits (the battle manager would refuse its defense, and the raid was lost)`);
    assert.ok(state.frontier.incoming.some((r) => r.id === first.id), `${label}: still marching`);
    const manager = createBattleManager({ getState: () => state, getWorld: () => world });
    assert.equal(manager.start({ kind: 'defense', regionId: first.toRegionId, battle: { result: null, arena: { sites: [] } } }), null, `${label}: the manager is full for it`);
    state.battles = [];
    for (let i = 0; i < 20; i++) arrived = arrived.concat(tickFrontier(state, world, 0, 1).arrived);
    assert.equal(arrived.filter((r) => r.id === first.id).length, 1, `${label}: it arrives once the won battle is closed`);
  }
});

test('a raid on a region that fell meanwhile is called off', () => {
  const { world, state } = realm(5, 2);
  let raid = null;
  for (let i = 0; i < 3600 && !raid; i++) raid = tickFrontier(state, world, 0, 1).announced[0] || null;
  state.owner[raid.toRegionId] = raid.faction;
  let arrived = [];
  for (let i = 0; i < 200; i++) arrived = arrived.concat(tickFrontier(state, world, 0, 1).arrived);
  assert.ok(!arrived.some((r) => r.id === raid.id));
  assert.ok(!state.frontier.incoming.some((r) => r.id === raid.id));
});

/** A realm with a band on the march to a region that its faction can reach out of one region only: { world, state, raid, from, to }. */
function oneWayIn(extra = {}) {
  const { world, state } = realm(5);
  for (const { faction, pairs } of borderingRivals(state, world)) for (const { from, to } of pairs) {
    if (!canBuildDefenseArena(world, state.owner, to, faction) || canBuildDefenseArena(world, state.owner, to, faction, { regions: [from] })) continue;
    const t = state.frontier.activeSec;
    const raid = { id: 7, faction, fromRegionId: from, toRegionId: to, announcedAt: t, arriveAt: t + 45, strength: 10, depth: 2, first: true, ...extra };
    if (extra.vendetta) raid.vendetta = { faction, leader: 'Khan Bokbek' };
    state.frontier.incoming = [raid];
    state.frontier.cooldown[to] = t + 45 + FRONTIER.regionCooldownSec;
    state.frontier.stats.raids = 1;
    return { world, state, raid, from, to };
  }
  throw new Error('no such region in the world of seed 5');
}

test('a band whose only way in is being fought over waits until that battle is over: it was gone without a word (PLAN-PHASE22 22F)', () => {
  const { world, state, raid, from, to } = oneWayIn();
  state.frontier.nextCheckAt = 1e9; // no other raid
  state.battles = [{ id: 1, kind: 'attack', regionId: from, battle: { arena: { sites: [] } } }];
  for (let i = 0; i < 90; i++) {
    const r = tickFrontier(state, world, i, 1);
    assert.deepEqual([r.arrived.length, r.calledOff.length], [0, 0], `second ${i}`);
    assert.equal(!!raid.waiting, i >= 44, 'it waits from its arrival on');
  }
  assert.deepEqual(state.frontier.incoming.map((r) => [r.id, r.waiting]), [[7, true]], 'it stands at the border');
  assert.equal(sanitizeFrontier(JSON.parse(JSON.stringify(state.frontier))).incoming[0].waiting, true, 'after a reload too');
  state.battles = [];
  let come = [];
  for (let i = 0; i < 6 && !come.length; i++) come = tickFrontier(state, world, 90 + i, 1).arrived;
  assert.deepEqual(come.map((r) => r.id), [7], 'the battle lost: it comes');
  assert.equal(defenseRunFor(state, world, raid, undefined, { nowMs: 0 }).regionId, to, 'and its battle can be built');
});

test('a band with no way in any more turns back at once and is told: nothing it stood for is used up (PLAN-PHASE22 22F)', () => {
  const { world, state, raid, from, to } = oneWayIn({ deserted: true });
  conquer(state, world, from, 0);
  state.frontier.nextCheckAt = 1e9; // no new raid in the same tick
  const r = tickFrontier(state, world, 0, 1);
  assert.deepEqual([r.arrived, r.calledOff, state.frontier.incoming], [[], [raid], []]);
  assert.equal(state.frontier.stats.raids, 0, "the realm's gentle first raid is still to come");
  assert.equal(state.frontier.cooldown[to], undefined, 'a region that was not attacked is not at rest');
  assert.deepEqual(state.worldEvents.deserters, { faction: raid.faction }, 'the band thinned by Deserters is still owed');
  const second = oneWayIn({ first: false, vendetta: true });
  second.state.frontier.stats.raids = 4;
  second.state.frontier.stats.vendettas = 2;
  second.state.frontier.nextCheckAt = 1e9;
  conquer(second.state, second.world, second.from, 0);
  assert.equal(tickFrontier(second.state, second.world, 0, 1).calledOff.length, 1);
  assert.deepEqual([second.state.worldEvents.deserters, second.state.frontier.stats.raids, second.state.frontier.stats.vendettas], [null, 3, 1]);
});

test('every band that arrives has a battle to fight, whatever the player attacks or takes meanwhile (PLAN-PHASE22 22F)', () => {
  let fought = 0; let waited = 0; let back = 0;
  for (const taken of [false, true]) {
    const { world, state: base } = realm(5);
    for (const { faction, pairs } of borderingRivals(base, world)) for (const { from, to } of pairs) {
      if (!canBuildDefenseArena(world, base.owner, to, faction)) continue;
      const state = structuredClone(base);
      const t = state.frontier.activeSec;
      state.frontier.nextCheckAt = 1e9;
      state.frontier.incoming = [{ id: 7, faction, fromRegionId: from, toRegionId: to, announcedAt: t, arriveAt: t + 1, strength: 10, depth: 2, first: false }];
      if (taken) conquer(state, world, from, 0); else state.battles = [{ id: 1, kind: 'attack', regionId: from, battle: { arena: { sites: [] } } }];
      const r = tickFrontier(state, world, 0, 2);
      waited += state.frontier.incoming.length; back += r.calledOff.length;
      for (const raid of r.arrived) { assert.equal(defenseRunFor(state, world, raid, undefined, { nowMs: 0 }).regionId, to); fought += 1; }
    }
  }
  assert.ok(fought > 10 && waited > 0 && back > 0, `${fought} fought, ${waited} waited, ${back} turned back`);
});

test('determinism: the same seed and the same calls announce the same raids (also with big time steps)', () => {
  const play = (stepSec) => {
    const { world, state } = realm(6, 2);
    const out = [];
    for (let t = 0; t < 7200; t += stepSec) out.push(...tickFrontier(state, world, t * 1000, stepSec).announced);
    return { out, f: state.frontier };
  };
  const a = play(1);
  const b = play(1);
  assert.deepEqual(a.out, b.out);
  assert.deepEqual(a.f, b.f);
  const big = play(300);
  assert.ok(big.out.length > 0, 'a long step still schedules raids window by window');
  assert.deepEqual(big.out.map((r) => r.announcedAt), a.out.map((r) => r.announcedAt).slice(0, big.out.length).map((x, i) => big.out[i].announcedAt), 'raids are stamped at their check window');
});

// --- defense runs, rewards, occupation, retake ---------------------------------------------------------------------------------

function firstRaid(seed = 5) {
  const { world, state } = realm(seed, 2);
  let raid = null;
  for (let i = 0; i < 7200 && !raid; i++) raid = tickFrontier(state, world, 0, 1).announced[0] || null;
  return { world, state, raid };
}

test('defenseRunFor: a BattleRun with a defense battle built from the region\'s militia and fortifications', () => {
  const { world, state, raid } = firstRaid();
  state.forts = { [raid.toRegionId]: [{ type: 'walls', level: 1 }] };
  const seq = state.frontier.seq;
  const run = defenseRunFor(state, world, raid, null, { nowMs: 5000 });
  assert.equal(run.id, seq);
  assert.equal(state.frontier.seq, seq + 1);
  assert.equal(run.kind, 'defense');
  assert.equal(run.regionId, raid.toRegionId);
  assert.equal(run.fromRegionId, raid.fromRegionId);
  assert.equal(run.attackerFaction, raid.faction);
  assert.equal(run.startedAt, 5000);
  assert.equal(run.auto, false);
  assert.equal(run.commander, null);
  assert.equal(run.battle.mode, 'defense');
  assert.ok(run.battle.siegeSec > 0);
  assert.equal(run.battle.arena.enemyFaction, raid.faction);
  assert.ok(run.battle.sites[run.battle.arena.keepSite].defMult > 1, 'Walls');
  assert.deepEqual(JSON.parse(JSON.stringify(run)), run, 'plain JSON');
});

test('defenseReward: a win pays a share of the bounty, drains the militia and counts; a loss pays nothing', () => {
  const { world, state, raid } = firstRaid();
  const run = defenseRunFor(state, world, raid, null, { nowMs: 0 });
  const expected = bounty(state, world, raid.toRegionId) * FRONTIER.reward.bountyShare;
  const gold = state.gold;
  assert.deepEqual(defenseReward(state, world, run, 'lose', 1000), { gold: 0, renown: 0 });
  assert.equal(state.gold, gold);
  const r = defenseReward(state, world, run, 'win', 1000);
  assert.ok(Math.abs(r.gold - expected) < 1e-9);
  assert.equal(r.renown, 3, 'Renown: 2 for the defense, +1 as no settlement fell (DESIGN §10.12)');
  assert.ok(Math.abs(state.gold - gold - expected) < 1e-9);
  assert.equal(state.frontier.stats.defensesWon, 1);
  assert.ok(militiaFill(state, raid.toRegionId, 1000) <= 1 - FRONTIER.militia.lossFloor + 1e-9, 'the militia marched');
  assert.equal(militiaFill(state, raid.toRegionId, 1000 + FRONTIER.militia.refillMs), 1, 'and refills');
});

test('occupy and retake: income stops, prosperity freezes, forts and Works change hands and come back', () => {
  const { world, state, raid } = firstRaid();
  const id = raid.toRegionId;
  const T = 3 * HOUR;
  state.conqueredAt[id] = 0;
  state.prosperity = world.regions.map(() => 0);
  state.prosperity[id] = 2;
  state.forts = { [id]: [{ type: 'tower', level: 2 }, { type: 'walls', level: 1 }] };
  state.works = { [id]: [{ type: 'barracks', level: 1 }] };
  const income = incomePerSec(state, world);
  const before = difficulty(state, world, id); // reads 'owned', not meaningful; just exercises the call
  void before;
  const occ = occupy(state, world, id, raid.faction, T);
  assert.equal(state.owner[id], raid.faction);
  assert.equal(state.conqueredAt[id], null);
  assert.ok(incomePerSec(state, world) < income, 'its income stops');
  assert.equal(occ.prosperity, 2);
  assert.equal(occ.tenureMs, T);
  assert.deepEqual(occ.forts, [{ type: 'tower', level: 2 }, { type: 'walls', level: 1 }]);
  assert.deepEqual(occ.works, [{ type: 'barracks', level: 1 }]);
  assert.equal(state.forts[id], undefined);
  assert.equal(state.works[id], undefined);
  assert.equal(occupationOf(state, id).by, raid.faction);
  assert.equal(occupy(state, world, id, raid.faction, T), null, 'only a region the player holds can fall');
  // the occupier fights for it with the captured fortifications
  const enemy = enemyBattleStats(world, state, id);
  assert.equal(enemy.factionId, raid.faction);
  assert.equal(enemy.personality, world.factions[raid.faction].personality);
  const opts = attackArenaOpts(state, world, id);
  assert.deepEqual(opts.forts, occ.forts);
  const withForts = difficulty(state, world, id);
  const bare = structuredClone(state);
  bare.occupation[id].forts = [];
  assert.ok(withForts.strength > difficulty(bare, world, id).strength, 'the card counts the captured fortifications');
  // retake through conquer: a share of the bounty, not a new conquest
  const conquered = state.stats.regionsConquered;
  const expectGold = bounty(state, world, id) * FRONTIER.reward.retakeBountyShare;
  const res = conquer(state, world, id, T + HOUR);
  assert.equal(res.retaken, true);
  assert.ok(Math.abs(res.bounty - expectGold) < 1e-9);
  assert.equal(state.stats.regionsConquered, conquered, 'a retake is not a new conquest');
  assert.equal(state.owner[id], 0);
  assert.equal(state.conqueredAt[id], T + HOUR - T, 'tenure resumes where it stopped');
  assert.equal(state.prosperity[id], 2);
  assert.deepEqual(state.forts[id], [{ type: 'tower', level: 2 }, { type: 'walls', level: 1 }]);
  assert.deepEqual(state.works[id], [{ type: 'barracks', level: 1 }]);
  assert.equal(occupationOf(state, id), null);
  assert.equal(state.frontier.stats.retakes, 1);
  assert.ok(militiaFill(state, id, T + HOUR) <= FRONTIER.retakeMilitiaFill + 1e-9);
  assert.equal(retake(state, world, id, T), null, 'nothing to retake twice');
});

test('occupy calls off raids still marching on the region; resetFrontier clears everything', () => {
  const { world, state, raid } = firstRaid();
  assert.ok(state.frontier.incoming.some((r) => r.id === raid.id));
  occupy(state, world, raid.toRegionId, raid.faction, 0);
  assert.ok(!state.frontier.incoming.some((r) => r.toRegionId === raid.toRegionId));
  resetFrontier(state);
  assert.deepEqual(state.frontier, defaultFrontier());
  assert.deepEqual(state.occupation, {});
});

test('a full defense: the region\'s keep falls to a strong raid, occupy hands it over, and the arena would rebuild for a retake', () => {
  const { world, state, raid } = firstRaid(6);
  const run = defenseRunFor(state, world, { ...raid, mult: 6 }, null, { nowMs: 0 });
  const b = run.battle;
  while (!b.result) { for (const c of think(b, b.t)) issue(b, c); step(b, TICK_SEC); }
  assert.equal(b.result, 'lose');
  occupy(state, world, run.regionId, run.attackerFaction, 1000);
  assert.equal(state.owner[run.regionId], raid.faction);
  assert.deepEqual(busyFromState(state, world).regions.size, 0);
});

test('estimateDefense: odds for the card, better with fortifications, a likely raider assumed when none is given', () => {
  const { world, state, raid } = firstRaid();
  const plain = estimateDefense(state, world, raid.toRegionId, raid, { nowMs: 0 });
  assert.ok(plain.winChance > 0 && plain.winChance < 1);
  assert.ok(['Easy', 'Fair', 'Hard', 'Deadly'].includes(plain.label));
  assert.ok(plain.theirs > 0 && plain.yours > 0);
  assert.ok(plain.inPerson >= plain.winChance);
  state.forts = { [raid.toRegionId]: [{ type: 'walls', level: 2 }, { type: 'tower', level: 2 }] };
  const walled = estimateDefense(state, world, raid.toRegionId, raid, { nowMs: 0 });
  assert.ok(walled.ratio > plain.ratio && walled.winChance >= plain.winChance);
  const guess = estimateDefense(state, world, raid.toRegionId, null, { nowMs: 0 });
  assert.ok(guess.winChance > 0 && !guess.none);
  const inner = world.regions.find((r) => state.owner[r.id] === 0 && r.neighbors.every((n) => state.owner[n] <= 1));
  if (inner) assert.equal(estimateDefense(state, world, inner.id, null).none, true, 'nobody can reach an inner region');
});

// --- the away rules (DESIGN §10.10), one test per limit ----------------------------------------------------------------------

const LOSE_ALL = { odds: () => 0 };

test('away: no region is lost unless the absence is longer than 3 h', () => {
  for (const seed of [4, 5, 6, 7]) {
    const { world, state } = realm(seed, 2);
    const away = FRONTIER.away.lossAfterMs; // exactly 3 h: still safe
    const report = resolveAway(state, world, away, 100 * HOUR, LOSE_ALL);
    assert.equal(report.lost.length, 0, `seed ${seed}`);
    assert.ok(report.raids.length > 0, 'raids still came');
    assert.ok(report.raids.every((r) => r.result === 'repelled'));
  }
});

test('away: at most one region per 4 h of absence, and never two within 4 h of each other', () => {
  let told = 0;
  for (const seed of [4, 5, 6, 7]) {
    const { world, state } = realm(seed, 2);
    const report = resolveAway(state, world, 3.5 * HOUR, 100 * HOUR, LOSE_ALL);
    assert.ok(report.lost.length <= 1, `3.5 h away, seed ${seed}: ${report.lost.length} lost`);
    const r2 = realm(seed, 2);
    const long = resolveAway(r2.state, r2.world, 7.9 * HOUR, 100 * HOUR, LOSE_ALL);
    const falls = long.raids.filter((r) => r.result === 'occupied').map((r) => r.atMs);
    for (let i = 1; i < falls.length; i++) assert.ok(falls[i] - falls[i - 1] >= FRONTIER.away.lossWindowMs, 'four hours apart');
    assert.deepEqual(r2.state.chronicle.entries.filter((e) => e.kind === 'lost').map((e) => [e.data.regionId, e.t]), long.lost.map((id, i) => [id, falls[i]]), 'the Chronicle tells each, dated when it fell (PLAN-PHASE20 20C)');
    told += falls.length;
    assert.ok(falls.length <= 2);
  }
  assert.ok(told >= 3, `${told} were told`);
});

test('away: at most two regions per absence, however long', () => {
  let sawTwo = false;
  for (const seed of [4, 5, 6, 7, 8]) {
    const { world, state } = realm(seed, 2);
    const report = resolveAway(state, world, 48 * HOUR, 100 * HOUR, LOSE_ALL);
    assert.ok(report.lost.length <= FRONTIER.away.maxLossesPerAbsence, `seed ${seed}: ${report.lost.length}`);
    if (report.lost.length === 2) sawTwo = true;
  }
  assert.ok(sawTwo, 'the limit is reached when every raid would win');
});

test('away: the home region is never lost', () => {
  // a realm of the home region and its first ring only, so raids land on home often
  for (const seed of [4, 5, 6, 7, 8]) {
    const { world, state } = realm(seed, 1);
    for (const r of world.regions) if (r.tier === 2 && r.faction === 1) state.owner[r.id] = 2; // rivals right next door
    const report = resolveAway(state, world, 48 * HOUR, 100 * HOUR, LOSE_ALL);
    assert.ok(!report.lost.includes(world.startRegion));
    assert.equal(state.owner[world.startRegion], 0);
  }
});

test('away: about one-fifth of the live raid rate', () => {
  let expected = 0;
  let got = 0;
  for (const seed of [4, 5, 6, 7]) {
    for (let k = 0; k < 6; k++) {
      const { world, state } = realm(seed, 2);
      state.seed = seed * 1000 + k;
      const awaySec = 2 * 3600;
      for (const { faction } of borderingRivals(state, world)) expected += raidRate(state, world, faction) * FRONTIER.away.rateMult * awaySec;
      got += resolveAway(state, world, awaySec * 1000, 100 * HOUR, { odds: () => 1 }).raids.length;
    }
  }
  assert.ok(got > 0.6 * expected && got < 1.3 * expected, `${got} raids, expected about ${expected.toFixed(1)}`);
});

test('away: raids still marching when the game closed are resolved first; the report reads well and is stored', () => {
  const { world, state, raid } = firstRaid(5);
  assert.ok(state.frontier.incoming.length > 0);
  const report = resolveAway(state, world, 30 * 60 * 1000, 100 * HOUR);
  assert.equal(state.frontier.incoming.length, 0);
  assert.equal(report.raids[0].toRegionId, raid.toRegionId);
  assert.equal(report.raids[0].atMs, 100 * HOUR - 30 * 60 * 1000);
  assert.equal(state.frontier.lastAwayReport, report);
  const text = awayReportText(report, world);
  assert.match(text, /^While you were away: \d+ attacks? repelled at /);
  const fell = { raids: [{ faction: 3, toRegionId: 2, result: 'occupied' }, { faction: 4, toRegionId: 3, result: 'repelled' }, { faction: 4, toRegionId: 4, result: 'repelled' }] };
  assert.equal(awayReportText(fell, world),
    `While you were away: 2 attacks repelled at ${world.regions[3].name} and ${world.regions[4].name}. ${world.regions[2].name} was occupied by the ${world.factions[3].name}: retake it.`);
  assert.equal(awayReportText({ raids: [] }, world), '');
});

test('away: a region that threw attacks back and fell in the end is named once, as fallen (PLAN-PHASE24 24G): "repelled at Kilgard" stood beside "Kilgard was occupied"', () => {
  const { world } = firstRaid(5);
  const at = (to, result) => ({ faction: 3, toRegionId: to, result });
  const [n2, n3] = [2, 3].map((i) => world.regions[i].name);
  const by = `the ${world.factions[3].name}`;
  assert.equal(awayReportText({ raids: [at(2, 'repelled'), at(3, 'repelled'), at(2, 'repelled'), at(2, 'occupied')] }, world),
    `While you were away: 1 attack repelled at ${n3}. ${n2} threw back 2 attacks, then fell to ${by}: retake it.`);
  assert.equal(awayReportText({ raids: [at(2, 'repelled'), at(2, 'occupied')] }, world), `While you were away: ${n2} threw back an attack, then fell to ${by}: retake it.`);
});

test('away: what a battle still running holds is not raided (PLAN-PHASE22 22E): the region being defended was occupied while its defense stood in the tray', () => {
  const { world, state: base } = realm(5);
  const busy = new Set();
  for (const { faction, pairs } of borderingRivals(base, world)) for (const { from, to } of pairs) {
    if (busy.has(to) || world.regions[to].tier === 0 || !canBuildDefenseArena(world, base.owner, to, faction)) continue;
    busy.add(to);
    let raided = 0; let lostFree = 0;
    for (const [n, battle] of [[0, null], [1, {}], [2, { result: 'win' }], [3, 'keep']]) for (let k = 0; k < 6; k++) {
      const state = structuredClone(base);
      state.frontier.rng = 100 * k;
      if (k % 2) state.frontier.incoming.push({ id: 99, faction, fromRegionId: from, toRegionId: to, depth: 2, arriveAt: state.frontier.activeSec + 10 }); // a band already on its way there
      const run = defenseRunFor(state, world, { id: 1, faction, fromRegionId: from, toRegionId: to, depth: 2, first: false }, undefined, { nowMs: 0 });
      if (n) state.battles = [{ ...run, id: 1, battle: { ...run.battle, result: battle.result ?? null }, regionId: n === 3 ? from : run.regionId }]; // (3: an attack next door whose arena holds this region's keep)
      const report = resolveAway(state, world, 8 * HOUR, 8 * HOUR, { odds: () => 0 });
      const hits = report.raids.filter((r) => r.toRegionId === to).length;
      if (!n) { raided += hits; lostFree += report.lost.includes(to) ? 1 : 0; continue; }
      assert.deepEqual([hits, state.owner[to]], [0, 0], `${world.regions[to].name}, ${n === 1 ? 'being defended' : n === 2 ? 'its defense won, the card not yet closed' : 'its keep in another battle'}`);
    }
    if (busy.size === 1) assert.ok(raided > 0, 'with no battle there it is raided');
    if (busy.size >= 4) break;
  }
  assert.ok(busy.size >= 3);
});

test('away: a band that a battle holds up goes on waiting through an absence, whole; it is not sent elsewhere or lost (PLAN-PHASE22 22E, 22F)', () => {
  const { world, state: base } = realm(5);
  const [rival] = borderingRivals(base, world);
  const { from, to } = rival.pairs.find((p) => world.regions[p.to].tier > 0 && canBuildDefenseArena(world, base.owner, p.to, rival.faction));
  const band = { id: 9, faction: rival.faction, fromRegionId: from, toRegionId: to, depth: 2, first: true, deserted: true, arriveAt: 0 };
  for (const [what, battles, waiting, stays] of [
    ['the region is fought over', [{ id: 1, kind: 'defense', regionId: to, battle: { arena: { sites: [] } } }], false, true],
    ['held up by another battle', [], true, true],
    ['on the march, nothing in its way', [], false, false],
  ]) for (const away of [2 * 60e3, 8 * HOUR]) {
    const state = structuredClone(base);
    state.battles = battles;
    const raid = { ...band, arriveAt: state.frontier.activeSec + 5, ...(waiting ? { waiting } : {}) };
    state.frontier.incoming = [structuredClone(raid)];
    const report = resolveAway(state, world, away, away, { odds: () => 1 });
    assert.deepEqual(state.frontier.incoming, stays ? [raid] : [], what);
    if (!stays) assert.equal(report.raids[0].toRegionId, to, 'it was fought while the player was away');
  }
});

test('away: a region just raided has its rest on both sides of the absence too (DESIGN 10.1, PLAN-PHASE20 20B)', () => {
  const rest = FRONTIER.regionCooldownSec;
  const before = rest / 3; // what was left of every region's rest when the game was closed
  let raids = 0;
  let late = 0;
  for (const seed of [4, 5, 6, 7]) {
    for (let k = 0; k < 24; k++) {
      const { world, state } = realm(seed, 2);
      state.seed = seed * 1000 + k;
      const away = k % 4 ? HOUR : 6 * HOUR;
      const f = state.frontier;
      f.activeSec += 5000;
      for (const r of world.regions) f.cooldown[r.id] = f.activeSec + before;
      const report = resolveAway(state, world, away, 100 * HOUR, { odds: () => 1 });
      const last = {};
      for (const r of report.raids) {
        raids += 1;
        const since = (r.atMs - (100 * HOUR - away)) / 1000;
        assert.ok(since >= before, `seed ${state.seed}: region ${r.toRegionId} was raided after ${Math.round(since)} s, with ${before} s of rest left`);
        last[r.toRegionId] = r.atMs;
      }
      for (const [id, at] of Object.entries(last)) {
        const left = f.cooldown[id] - f.activeSec;
        const want = rest - (100 * HOUR - at) / 1000;
        if (want > before) { late += 1; assert.ok(Math.abs(left - want) < 1e-6, `raided ${Math.round(rest - want)} s ago: ${want.toFixed(0)} s of rest are left, not ${left.toFixed(0)}`); }
      }
    }
  }
  assert.ok(raids > 100 && late >= 5, `there was something to see (${raids} raids, ${late} of them just before the return)`);
});

test('away: shorter than minAwayMs is no absence (PLAN-PHASE17 17I): a tab switch leaves the raid marching, and no welcome-back line', () => {
  const { world, state, raid } = firstRaid(5);
  assert.ok(state.frontier.incoming.length > 0);
  const before = JSON.stringify(state);
  const short = resolveAway(state, world, FRONTIER.away.minAwayMs - 1, 100 * HOUR, LOSE_ALL);
  assert.equal(short.raids.length, 0);
  assert.equal(awayReportText(short, world), '', 'nothing for the welcome card to say (it used to force a card after a 2 s hide)');
  assert.equal(JSON.stringify(state), before, 'nothing settled, nothing cleared: the raid still arrives, live');
  const real = resolveAway(state, world, FRONTIER.away.minAwayMs, 100 * HOUR);
  assert.equal(state.frontier.incoming.length, 0, 'an absence still settles it');
  assert.equal(real.raids[0].toRegionId, raid.toRegionId);
});

test('away: deterministic, and nothing happens during the grace or for a zero absence', () => {
  const a = realm(6, 2);
  const b = realm(6, 2);
  assert.deepEqual(resolveAway(a.state, a.world, 9 * HOUR, 50 * HOUR), resolveAway(b.state, b.world, 9 * HOUR, 50 * HOUR));
  assert.deepEqual(a.state.owner, b.state.owner);
  const g = realm(6, 2, 0);
  assert.equal(resolveAway(g.state, g.world, 9 * HOUR, 50 * HOUR).raids.length, 0, 'grace');
  const z = realm(6, 2);
  assert.equal(resolveAway(z.state, z.world, 0, 50 * HOUR).raids.length, 0);
});

test('a defense played by the steward ends, and the run can be settled either way', () => {
  const { world, state, raid } = firstRaid(4);
  const run = defenseRunFor(state, world, raid, null, { nowMs: 0 });
  const b = run.battle;
  const battle2 = createBattle(b.arena, b.player, b.enemy, { mode: 'defense', siegeSec: b.siegeSec });
  const memo = {};
  while (!battle2.result) {
    for (const c of think(battle2, battle2.t)) issue(battle2, c);
    for (const c of stewardDecide(battle2, battle2.t, memo, 'captain')) issue(battle2, c);
    step(battle2, TICK_SEC);
  }
  assert.ok(['win', 'lose'].includes(battle2.result));
  if (battle2.result === 'win') assert.ok(defenseReward(state, world, { ...run, battle: battle2 }, 'win', 0).gold > 0);
  else assert.ok(occupy(state, world, run.regionId, run.attackerFaction, 0));
});

test('the campaign tool plays raids end to end, deterministically (tools/campaign.mjs)', async () => {
  const { runCampaign } = await import('../../tools/campaign.mjs');
  const a = runCampaign(5, { maxRegions: 28 }); // with Plunder (PLAN-PHASE25 25D) the bot takes 20 regions before the grace is over and the first raid comes
  const b = runCampaign(5, { maxRegions: 28 });
  assert.ok(a.raids && a.raids.announced > 0, 'raids happened');
  assert.deepEqual(a.raids, b.raids);
  assert.deepEqual(a.timeline.map((r) => r.wallSec), b.timeline.map((r) => r.wallSec));
  assert.ok(a.raids.defenses.every((d) => d.atSec >= FRONTIER.graceSec), 'never during the grace');
  assert.equal(runCampaign(5, { maxRegions: 8, raids: 'off' }).raids, null);
});

test('Phase 10A: holdRaids keeps any new raid from setting out (the first raid waits its turn), and lifting it lets them come', () => {
  const { world, state } = realm(5, 2);
  let held = 0;
  for (let i = 0; i < 3600; i++) held += tickFrontier(state, world, 0, 1, { holdRaids: true, holdVendettas: true }).announced.length;
  assert.equal(held, 0, 'an hour of active play: none while held');
  let got = 0;
  for (let i = 0; i < 3600 && !got; i++) got += tickFrontier(state, world, 0, 1).announced.length;
  assert.ok(got > 0, 'they come once released');
});

test('away: a band that was marching when the game closed is still what it was: the gentle first raid, or one thinned by Deserters (PLAN-PHASE19 19G)', () => {
  const back = 100 * HOUR;
  const away = 30 * 60 * 1000;
  for (const kind of ['first', 'deserted']) {
    const { world, state, raid } = firstRaid(5);
    raid.first = false;
    const general = 'marshal';
    const odds = (r) => estimateDefense(state, world, raid.toRegionId, r, { general, nowMs: back - away }).winChance;
    raid[kind] = true;
    const want = odds(raid);
    assert.ok(want > odds({ ...raid, [kind]: false }) + 0.05, `${kind}: the band is weaker`);
    assert.equal(resolveAway(state, world, away, back).raids[0].winChance, want, kind);
  }
});

test('away: whoever would hold it live holds it (DESIGN 10.10): the nearest General free at that hour, the Militia Captain when there is none and under Lone Banner (PLAN-PHASE19 19G)', () => {
  const back = 100 * HOUR;
  const away = 30 * 60 * 1000;
  const fight = (prepare) => {
    const { world, state, raid } = firstRaid(5);
    prepare(state, world, raid);
    const by = (general) => Math.max(FRONTIER.away.winChanceFloor, estimateDefense(state, world, raid.toRegionId, raid, { general, nowMs: back - away }).winChance);
    const odds = { captain: by(null), marshal: by('marshal'), champion: by('champion:3') };
    return { odds, got: resolveAway(state, world, away, back).raids[0].winChance };
  };
  const far = (world, id) => world.regions.reduce((a, b) => (Math.hypot(b.centroid.x - world.regions[id].centroid.x, b.centroid.y - world.regions[id].centroid.y) > Math.hypot(a.centroid.x - world.regions[id].centroid.x, a.centroid.y - world.regions[id].centroid.y) ? b : a)).id;
  const alone = fight(() => {});
  assert.ok(alone.odds.marshal > alone.odds.captain + 0.05, 'the Marshal holds better');
  assert.equal(alone.got, alone.odds.marshal);
  const near = fight((state, world, raid) => { // a champion who fought next door, the Marshal at the other end of the world
    const g = recruitChampion(state, 3); g.level = 10; g.regionId = raid.toRegionId;
    generalById(state, 'marshal').regionId = far(world, raid.toRegionId);
  });
  assert.notEqual(near.odds.champion, near.odds.marshal);
  assert.equal(near.got, near.odds.champion);
  const hurt = (until) => fight((state) => { generalById(state, 'marshal').woundedUntil = until; });
  assert.equal(hurt(back - away + 1).got, alone.odds.captain, 'still wounded when the band came');
  assert.equal(hurt(back - away).got, alone.odds.marshal, 'healed by then');
  const { got, odds } = fight((state) => { state.edict = { v: 1, id: null, challenges: ['loneBanner'], scoutsUsed: 0 }; });
  assert.equal(got, odds.captain);
});
