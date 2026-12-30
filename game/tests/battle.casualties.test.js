// PLAN-PHASE17: every casualty is counted where it falls (battle/casualties.js). Zero growth on both sides, so troops are
// conserved exactly: what the player sent either sits in a garrison at the end or was lost, and what the enemy held
// either still stands or was killed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, step, issue } from '../battle/sim.js';
import { casualty, costliestSite } from '../battle/casualties.js';
import { AFTER_ACTION } from '../config/battle.js';
import { buildArena } from '../battle/arena.js';
import { buildTestWorld, TARGET_REGION, DEFAULT_OWNERS } from './fixtures/battle-world.js';

const PLAYER = Object.freeze({
  atk: 1, def: 1, growth: 0, speed: 1, campTroops: 30, garrisonShare: 0.35, capBonus: 0,
  cooldownMult: 1, powers: { rally: 1, firestorm: 1, bulwark: 1, march: 1, levy: 1 },
});
const ENEMY = Object.freeze({
  atk: 1, def: 1, growth: 0, speed: 1, troopMult: 1, thinkSec: 2, personality: 'passive', factionId: 2,
});

function tinyArena({ campTroops, enemyType = 'village', enemyTroops }) {
  const tiles = [
    { i: 0, q: 0, r: 0, x: 0, y: 0, cost: 1, terrain: 'grass', region: 0 },
    { i: 1, q: 1, r: 0, x: Math.sqrt(3), y: 0, cost: 1, terrain: 'grass', region: 0 },
  ];
  const sites = [
    { id: 0, settlement: -1, tile: 0, type: 'camp', owner: 0, troops: campTroops },
    { id: 1, settlement: 0, tile: 1, type: enemyType, owner: 2, troops: enemyTroops },
  ];
  return { regionId: 0, enemyFaction: 2, tiles, sites, focus: { minX: 0, maxX: Math.sqrt(3), minY: 0, maxY: 0 } };
}

function sendAllAndSettle(battle) {
  issue(battle, { type: 'send', owner: 0, from: [0], to: 1, fraction: 1.0 });
  let steps = 0;
  do { step(battle, 0.05); steps++; } while (!battle.result && battle.squads.length > 0 && steps < 20000);
}

test('a failed assault counts every troop sent as lost, against the site that held, and the garrison it wore down as killed', () => {
  const battle = createBattle(tinyArena({ campTroops: 30, enemyTroops: 60 }), PLAYER, ENEMY, { seed: 1 });
  sendAllAndSettle(battle);
  const sent = battle.stats.sent;
  const village = battle.sites[1];
  assert.equal(village.owner, 2, 'the village held');
  assert.ok(sent > 20, `sent ${sent}`);
  assert.ok(Math.abs(battle.stats.lost - sent) < 1e-6, `lost ${battle.stats.lost} = sent ${sent}`);
  assert.ok(Math.abs(battle.stats.fellAt[1] - sent) < 1e-6, 'all of it fell against site 1');
  assert.ok(Math.abs(battle.stats.killed - (60 - village.troops)) < 1e-6, `killed ${battle.stats.killed} = 60 - ${village.troops}`);
  assert.ok(battle.stats.killed > 5, 'the assault did wear the garrison down (before PLAN-PHASE17 this read 0)');
});

test('a capture: the garrison killed is the whole garrison, and lost + what now holds the site = what was sent', () => {
  const battle = createBattle(tinyArena({ campTroops: 60, enemyTroops: 15 }), PLAYER, ENEMY, { seed: 1 });
  sendAllAndSettle(battle);
  const village = battle.sites[1];
  assert.equal(village.owner, 0, 'captured');
  assert.ok(Math.abs(battle.stats.killed - 15) < 1e-6, `killed ${battle.stats.killed}`);
  assert.ok(Math.abs(battle.stats.lost + village.troops - battle.stats.sent) < 1e-6, `lost ${battle.stats.lost} + held ${village.troops} = sent ${battle.stats.sent}`);
  assert.ok(battle.stats.lost > 1, 'taking it cost troops');
});

test('a real arena: the counts survive a JSON round trip and stay finite and non-negative', () => {
  const world = buildTestWorld();
  const arena = buildArena(world, DEFAULT_OWNERS, TARGET_REGION, { ...PLAYER, growth: 1 }, { ...ENEMY, growth: 1, personality: 'aggressive' });
  const battle = createBattle(arena, { ...PLAYER, growth: 1 }, { ...ENEMY, growth: 1, personality: 'aggressive' }, { seed: 3 });
  const keep = battle.sites.find((s) => s.type === 'keep' && s.owner !== 0);
  for (let i = 0; i < 1200 && !battle.result; i++) {
    if (i % 100 === 0) issue(battle, { type: 'send', owner: 0, from: battle.sites.filter((s) => s.owner === 0).map((s) => s.id), to: keep.id, fraction: 0.5 });
    step(battle, 0.05);
  }
  const copy = JSON.parse(JSON.stringify(battle.stats));
  assert.deepEqual(copy, battle.stats);
  for (const k of ['lost', 'killed']) assert.ok(Number.isFinite(battle.stats[k]) && battle.stats[k] >= 0, k);
  assert.ok(battle.stats.lost > 0 && battle.stats.killed > 0, `lost ${battle.stats.lost} killed ${battle.stats.killed}`);
  const fell = Object.values(battle.stats.fellAt || {}).reduce((a, b) => a + b, 0);
  assert.ok(fell <= battle.stats.lost + 1e-6, 'losses against sites are a part of all losses');
});

test('killed counts only what the player killed: a faction storming a Free Folk hamlet adds nothing to it', () => {
  const tiles = [
    { i: 0, q: 0, r: 0, x: 0, y: 0, cost: 1, terrain: 'grass', region: 0 },
    { i: 1, q: 1, r: 0, x: Math.sqrt(3), y: 0, cost: 1, terrain: 'grass', region: 0 },
    { i: 2, q: 2, r: 0, x: 2 * Math.sqrt(3), y: 0, cost: 1, terrain: 'grass', region: 0 },
  ];
  const sites = [
    { id: 0, settlement: -1, tile: 0, type: 'camp', owner: 0, troops: 10 },
    { id: 1, settlement: 0, tile: 1, type: 'hamlet', owner: 1, troops: 12 }, // Free Folk (owner 1)
    { id: 2, settlement: 1, tile: 2, type: 'village', owner: 2, troops: 60 },
  ];
  const arena = { regionId: 0, enemyFaction: 2, tiles, sites, focus: { minX: 0, maxX: 2 * Math.sqrt(3), minY: 0, maxY: 0 } };
  const battle = createBattle(arena, PLAYER, ENEMY, { seed: 1 });
  issue(battle, { type: 'send', owner: 2, from: [2], to: 1, fraction: 1.0 }); // the faction takes the hamlet; the player never moves
  let steps = 0;
  do { step(battle, 0.05); steps++; } while (battle.squads.length > 0 && steps < 20000);
  assert.equal(battle.sites[1].owner, 2, 'the faction took the hamlet');
  assert.equal(battle.stats.killed, 0, 'none of it was the player\'s doing');
  assert.equal(battle.stats.lost, 0);
});

test('a counterattack on a settlement of yours: its whole garrison is lost, and lostHome; what the attack cost them is killed', () => {
  const tiles = [
    { i: 0, q: 0, r: 0, x: 0, y: 0, cost: 1, terrain: 'grass', region: 0 },
    { i: 1, q: 1, r: 0, x: Math.sqrt(3), y: 0, cost: 1, terrain: 'grass', region: 0 },
    { i: 2, q: 2, r: 0, x: 2 * Math.sqrt(3), y: 0, cost: 1, terrain: 'grass', region: 0 },
  ];
  const sites = [
    { id: 0, settlement: -1, tile: 0, type: 'camp', owner: 0, troops: 5 },
    { id: 1, settlement: 0, tile: 1, type: 'village', owner: 0, troops: 12 }, // yours, thinly held
    { id: 2, settlement: 1, tile: 2, type: 'village', owner: 2, troops: 60 },
  ];
  const arena = { regionId: 0, enemyFaction: 2, tiles, sites, focus: { minX: 0, maxX: 2 * Math.sqrt(3), minY: 0, maxY: 0 } };
  const battle = createBattle(arena, PLAYER, ENEMY, { seed: 1 });
  issue(battle, { type: 'send', owner: 2, from: [2], to: 1, fraction: 1.0 });
  let steps = 0;
  do { step(battle, 0.05); steps++; } while (battle.squads.length > 0 && steps < 20000);
  const village = battle.sites[1];
  assert.equal(village.owner, 2, 'the counterattack took it');
  assert.ok(Math.abs(battle.stats.lostHome - 12) < 1e-6, `lostHome ${battle.stats.lostHome}: the whole garrison`);
  assert.ok(Math.abs(battle.stats.lost - 12) < 1e-6, `lost ${battle.stats.lost}: the camp was never touched`);
  assert.ok(Math.abs(battle.stats.killed - (60 - village.troops)) < 1e-6, `killed ${battle.stats.killed}: their losses taking it`);
  assert.equal(battle.stats.fellAt, undefined, 'none of it was the player attacking a site');
});

test('three sides at one hamlet: a squad that comes upon a rival storming it fights the first of its squads still standing; it vanished once that one had fallen (PLAN-PHASE18 18B)', () => {
  const s3 = Math.sqrt(3);
  const tile = (i, q, r) => ({ i, q, r, x: s3 * (q + r / 2), y: 1.5 * r, cost: 1, terrain: 'grass', region: 0 });
  const tiles = [tile(0, 0, 0), tile(1, 1, 0), tile(2, 2, 0), tile(3, 3, 0), tile(4, 2, 1)];
  const sites = [
    { id: 0, settlement: -1, tile: 0, type: 'camp', owner: 0, troops: 60 },
    { id: 1, settlement: 0, tile: 2, type: 'hamlet', owner: 1, troops: 90 }, // Free Folk
    { id: 2, settlement: 1, tile: 3, type: 'village', owner: 2, troops: 20 }, // the rival's first squad comes from here and falls first
    { id: 3, settlement: 2, tile: 4, type: 'village', owner: 2, troops: 90 },
  ];
  const arena = { regionId: 0, enemyFaction: 2, tiles, sites, focus: { minX: 0, maxX: 3 * s3, minY: 0, maxY: 1.5 } };
  const battle = createBattle(arena, PLAYER, ENEMY, { seed: 1 });
  const standing = () => battle.sites.filter((x) => x.owner === 0).reduce((n, x) => n + x.troops, 0) + battle.squads.filter((q) => q.owner === 0).reduce((n, q) => n + q.count, 0);
  issue(battle, { type: 'send', owner: 2, from: [2], to: 1, fraction: 1.0 });
  let met = null;
  for (let k = 0; k < 400; k++) {
    if (k === 8) issue(battle, { type: 'send', owner: 2, from: [3], to: 1, fraction: 1.0 });
    if (k === 20) issue(battle, { type: 'send', owner: 0, from: [0], to: 1, fraction: 0.5 });
    const fallen = battle.sites[1].assault ? battle.sites[1].assault.squads.filter((id) => !battle.squads.some((q) => q.id === id)).length : 0;
    step(battle, 0.05);
    assert.ok(Math.abs(standing() + battle.stats.lost - 60) < 1e-6, `${battle.t.toFixed(2)} s: ${standing()} stand and ${battle.stats.lost} fell, of 60`);
    const clash = battle.events.find((e) => e.type === 'clash');
    if (clash && !met) met = { clash, fallen, listed: battle.sites[1].assault && battle.sites[1].assault.squads.includes(clash.b) };
  }
  assert.ok(met && met.fallen === 1, `it came when the first of the rival's squads had fallen: ${JSON.stringify(met)}`);
  assert.deepEqual([met.clash.a, met.clash.b, !!met.listed], [2, 1, false], 'and fought the second, which storms nothing meanwhile');
  assert.ok(battle.stats.lost > 20, `lost ${battle.stats.lost}`);

  // and when nobody at all is left of the rival's assault, the squad begins its own
  const late = createBattle(arena, PLAYER, ENEMY, { seed: 1 });
  issue(late, { type: 'send', owner: 0, from: [0], to: 1, fraction: 0.5 });
  let began = null;
  for (let k = 0; k < 100 && !began; k++) {
    if (late.squads.length && late.squads[0].state === 'march') late.sites[1].assault = { owner: 2, squads: [99] };
    step(late, 0.05);
    began = late.events.find((e) => e.type === 'assault') || null;
  }
  assert.deepEqual([began && began.owner, late.sites[1].assault && late.sites[1].assault.squads], [0, [0]], 'its own assault');
});

test('the last fraction of a squad that arrows or flames wore down falls with it, and is counted (PLAN-PHASE18 18B)', () => {
  const s3 = Math.sqrt(3);
  const tiles = [0, 1, 2].map((q) => ({ i: q, q, r: 0, x: q * s3, y: 0, cost: 1, terrain: 'grass', region: 0 }));
  tiles.push({ i: 3, q: 2, r: 1, x: 2.5 * s3, y: 1.5, cost: 1, terrain: 'grass', region: 0 }); // the tower stands beyond the village
  const run = (from, to, tower, boons) => {
    const sites = [
      { id: 0, settlement: -1, tile: 0, type: 'camp', owner: from, troops: 3 },
      { id: 1, settlement: 0, tile: 2, type: 'village', owner: to, troops: 40 },
      { id: 2, settlement: 1, tile: 3, type: 'tower', owner: tower, troops: 40, volleyKills: 2.7, volleySec: 30, range: 9 },
    ];
    const battle = createBattle({ regionId: 0, enemyFaction: 2, tiles, sites, focus: { minX: 0, maxX: 2.5 * s3, minY: 0, maxY: 1.5 } }, { ...PLAYER, ...boons }, ENEMY, { seed: 1 });
    issue(battle, { type: 'send', owner: from, from: [0], to: 1, fraction: 1.0 });
    let shot = false;
    for (let k = 0; k < 10; k++) { step(battle, 0.05); shot = shot || battle.events.some((e) => e.type === 'arrow'); }
    assert.ok(shot, 'the tower shot at it');
    assert.equal(battle.squads.length, 0, 'three troops less 2.7 is no squad');
    return battle.stats;
  };
  for (const boons of [{ boons: { plunder: true, plunderSec: 5 } }, {}]) { // with a Boon and without one (PLAN-PHASE22: only a Boon took it off the field)
    const yours = run(0, 2, 2, boons);
    assert.ok(Math.abs(yours.lost - 3) < 1e-6, `yours: all three are lost, not ${yours.lost}`);
    const theirs = run(2, 0, 0, boons);
    assert.ok(Math.abs(theirs.killed - 3) < 1e-6, `theirs: all three are killed, not ${theirs.killed}`);
  }
});

test('a squad worn down to nothing leaves the field in that very step, whatever did it, and holds nobody up (PLAN-PHASE22 22A)', () => {
  const s3 = Math.sqrt(3);
  const tiles = Array.from({ length: 9 }, (_, q) => ({ i: q, q, r: 0, x: q * s3, y: 0, cost: 1, terrain: 'grass', region: 0 }));
  tiles.push({ i: 9, q: 1, r: 6, x: 4 * s3, y: 9, cost: 1, terrain: 'grass', region: 0 }); // far from the road: a tower beside it would close it
  const field = (towers = []) => createBattle({
    regionId: 0, enemyFaction: 2, tiles, focus: { minX: 0, maxX: 8 * s3, minY: 0, maxY: 0 },
    sites: [
      { id: 0, settlement: -1, tile: 0, type: 'camp', owner: 0, troops: 40 },
      { id: 1, settlement: 0, tile: 8, type: 'keep', owner: 2, troops: 60 },
      ...towers.map((t, i) => ({ id: 2 + i, settlement: 1 + i, type: 'tower', troops: 40, volleySec: 30, range: 20, ...t })),
    ],
  }, PLAYER, ENEMY, { seed: 1 });
  const alive = (b) => b.squads.every((q) => q.count >= 0.5);

  // arrows: two on the road towards each other, and yours shoots theirs down before they meet: yours marches on as if nobody had been there
  const shot = field([{ tile: 9, owner: 0, volleyKills: 50 }]);
  const alone = field();
  issue(shot, { type: 'send', owner: 2, from: [1], to: 0, fraction: 0.5 });
  for (const b of [shot, alone]) issue(b, { type: 'send', owner: 0, from: [0], to: 1, fraction: 0.5 });
  let clashes = 0;
  for (let k = 0; k < 150; k++) {
    for (const b of [shot, alone]) step(b, 0.05);
    clashes += shot.events.filter((e) => e.type === 'clash').length;
    assert.ok(alive(shot), `${shot.t.toFixed(2)} s: ${shot.squads.map((q) => q.count)}`);
  }
  assert.deepEqual([shot.stats.killed, clashes], [30, 0], 'it fell to the first volley, and nobody fights the empty squad');
  assert.deepEqual(shot.squads.map((q) => [q.state, q.seg, q.prog, q.count]), alone.squads.map((q) => [q.state, q.seg, q.prog, q.count]), 'yours is where it would have been');

  // a Firestorm
  const fire = field();
  issue(fire, { type: 'send', owner: 2, from: [1], to: 0, fraction: 0.1 }); // six troops
  step(fire, 0.05);
  issue(fire, { type: 'power', owner: 0, power: 'firestorm', target: { q: 7, r: 0 } });
  let landed = 0;
  for (let k = 0; k < 60; k++) { step(fire, 0.05); landed += fire.events.filter((e) => e.type === 'firestorm').length; assert.ok(alive(fire), 'burnt out and still marching'); }
  assert.deepEqual([landed, fire.squads.length], [1, 0]);

  // an enemy's empty squad storms nothing: the settlement it was sent to is never under assault
  const storm = field([{ tile: 9, owner: 0, volleyKills: 50 }]);
  issue(storm, { type: 'send', owner: 2, from: [1], to: 0, fraction: 0.5 });
  let stormed = 0;
  for (let k = 0; k < 200; k++) { step(storm, 0.05); stormed += storm.events.filter((e) => e.type === 'assault').length; }
  assert.deepEqual([stormed, storm.squads.length], [0, 0]);

  // one that falls to arrows in the middle of a clash lets the other go
  const duel = field([{ tile: 9, owner: 0, volleyKills: 50 }]);
  duel.sites[2].nextVolley = Infinity;
  issue(duel, { type: 'send', owner: 0, from: [0], to: 1, fraction: 0.5 });
  issue(duel, { type: 'send', owner: 2, from: [1], to: 0, fraction: 0.5 });
  for (let k = 0; k < 400 && !duel.squads.some((q) => q.state === 'fight'); k++) step(duel, 0.05);
  assert.equal(duel.squads.filter((q) => q.state === 'fight').length, 2);
  duel.sites[2].nextVolley = 0;
  step(duel, 0.05);
  step(duel, 0.05);
  assert.deepEqual(duel.squads.map((q) => [q.owner, q.state, q.foe]), [[0, 'march', null]]);
});

test('costliestSite names a site only when it stands out', () => {
  const battle = { sites: [{ id: 0, type: 'camp' }, { id: 1, type: 'fort' }, { id: 2, type: 'village' }], stats: { lost: 0, killed: 0 } };
  assert.equal(costliestSite(battle, AFTER_ACTION), null, 'nothing lost');
  casualty(battle, 0, 30, 2, 1);
  casualty(battle, 0, 8, 2, 2);
  casualty(battle, 0, 12, 2); // the field
  casualty(battle, 2, 40, 0, 1); // enemy losses are never kept per site
  assert.equal(battle.stats.lost, 50);
  assert.equal(battle.stats.killed, 40);
  const worst = costliestSite(battle, AFTER_ACTION);
  assert.equal(worst.site.id, 1);
  assert.equal(worst.lost, 30);
  assert.ok(Math.abs(worst.share - 0.6) < 1e-9);
  // spread out: no single site holds minShare of the losses
  casualty(battle, 0, 40, 2);
  assert.equal(costliestSite(battle, AFTER_ACTION), null, `30 of 90 is under ${AFTER_ACTION.minShare}`);
  // too few to name
  const small = { sites: [{ id: 0 }, { id: 1 }], stats: { lost: 0, killed: 0 } };
  casualty(small, 0, AFTER_ACTION.minLost - 1, 2, 1);
  assert.equal(costliestSite(small, AFTER_ACTION), null);
});
