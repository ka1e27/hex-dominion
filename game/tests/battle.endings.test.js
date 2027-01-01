// PLAN-PHASE22 22H: a fight that nothing on its field could end is over, the way out of a Siege without an attack opens again, and a Rally nobody would follow is
// told before it is spent. Hand-built lines of hexes; a tile left out is a mountain.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, step, issue, canRoute } from '../battle/sim.js';
import { cutOffForGood, holdout } from '../battle/routing.js';
import { think } from '../battle/ai.js';
import { RULES } from '../app/tutorialRules.js';
import { rallyForNothing } from '../battle/powers.js';
import { BATTLE, POWERS, FINISH } from '../config/battle.js';

const SQ3 = Math.sqrt(3);
const PLAYER = Object.freeze({ atk: 1, def: 1, growth: 0, speed: 1, campTroops: 30, garrisonShare: 0.35, capBonus: 0, cooldownMult: 1, powers: { rally: 1, firestorm: 0, bulwark: 0, march: 0, levy: 0 } });
const ENEMY = Object.freeze({ atk: 1, def: 1, growth: 0, speed: 1, troopMult: 1, thinkSec: 1, graceSec: 0, personality: 'aggressive', factionId: 2 });

/** `sites`: [tile, type, owner, troops]; `mountains`: tiles that are not there; `own`: tile -> stamped owner of land outside the region. */
function field({ length = 10, halo = 2, sites, mountains = [], own = {}, twist }) {
  const tiles = [];
  for (let q = 0; q < length; q++) {
    if (mountains.includes(q)) continue;
    const tile = { i: q, q, r: 0, x: q * SQ3, y: 0, cost: 1, terrain: 'grass', region: q < halo ? 1 : 0 };
    if (q < halo) tile.own = own[q] ?? 0;
    tiles.push(tile);
  }
  return createBattle({
    regionId: 0, enemyFaction: 2, tiles, ...(twist ? { twist } : {}),
    sites: sites.map(([tile, type, owner, troops], id) => ({ id, settlement: id - 1, tile, type, owner, troops })),
    focus: { minX: 0, maxX: (length - 1) * SQ3, minY: 0, maxY: 0 },
  }, PLAYER, ENEMY);
}
const run = (b, sec) => { const end = b.t + sec; while (!b.result && b.t < end - 1e-9) step(b, 0.05); };

test('an attack whose last settlement no road leaves or reaches is lost after BATTLE.cutOffSec, not never', () => {
  const b = field({ sites: [[0, 'camp', 2, 20], [3, 'keep', 2, 50], [8, 'village', 0, 30]], mountains: [5] });
  assert.equal(cutOffForGood(b), true);
  run(b, BATTLE.cutOffSec - 1);
  assert.equal(b.result, null, 'not at once: the player sees how it stands');
  run(b, 2);
  assert.equal(b.result, 'lose');
  assert.ok(b.t >= BATTLE.cutOffSec && b.t < BATTLE.cutOffSec + 0.5, `at ${b.t}`);
  assert.ok(b.events.some((e) => e.type === 'end' && e.result === 'lose'));
});

test('it goes on while anything can still happen: a squad on its way, the War Camp, a Shrine held, a road for either side', () => {
  const base = { sites: [[0, 'camp', 2, 20], [3, 'keep', 2, 50], [8, 'village', 0, 30]], mountains: [5] };
  const marching = field({ ...base, sites: [...base.sites, [9, 'village', 0, 40]] });
  issue(marching, { type: 'send', owner: 0, from: [3], to: 2, fraction: 0.5 });
  step(marching, 0.05);
  assert.equal(marching.squads.length, 1);
  assert.equal(marching.cutOffAt, undefined, 'a squad on the road');
  run(marching, 3);
  assert.ok(marching.cutOffAt > 0, 'counted from its arrival');
  const camp = field({ ...base, sites: [[8, 'camp', 0, 20], [3, 'keep', 2, 50]] });
  run(camp, BATTLE.cutOffSec + 2);
  assert.equal(camp.result, null, 'the War Camp still stands');
  const shrine = field({ ...base, sites: [[0, 'camp', 2, 20], [3, 'keep', 2, 50], [8, 'shrine', 0, 30]] });
  run(shrine, BATTLE.cutOffSec + 2);
  assert.equal(shrine.result, null, 'a Shrine held can win a Raid');
  const open = field({ ...base, mountains: [] });
  run(open, BATTLE.cutOffSec + 2);
  assert.equal(open.result, null, 'a road');
  assert.equal(open.cutOffAt, undefined);
  // the keep may not be stormed while its Gate stands, and no road leads to the Gate; but out of the keep one leads to the village
  const besieged = field({ sites: [[0, 'gate', 2, 20], [3, 'keep', 2, 50], [8, 'village', 0, 30]], mountains: [1], twist: 'siege' });
  assert.equal(canRoute(besieged, 0, 2, 1), false);
  assert.equal(cutOffForGood(besieged), false, 'the enemy can still come');
});

test('the count stops when a road opens again, and a saved battle keeps it', () => {
  const b = field({ sites: [[0, 'camp', 2, 20], [3, 'keep', 2, 50], [8, 'village', 0, 30]], mountains: [5] });
  run(b, 4);
  const again = JSON.parse(JSON.stringify(b));
  assert.equal(again.cutOffAt, b.cutOffAt);
  run(again, BATTLE.cutOffSec - 3.5);
  assert.equal(again.result, 'lose', 'counted on from where it was saved');
  b.sites[0].owner = 0; // (the War Camp is back)
  run(b, 1);
  assert.equal(b.cutOffAt, undefined);
});

test('Siege: a player who can attack nothing but the keep behind its Gate is let through to the Gate', () => {
  // the camp reaches only the keep's own land; the Gate stands behind it. The road to a keep nobody may storm is no way out
  const b = field({ length: 9, sites: [[0, 'camp', 0, 40], [4, 'keep', 2, 50], [7, 'gate', 2, 5]], twist: 'siege' });
  assert.equal(canRoute(b, 0, 0, 1), false, 'the Gate first');
  assert.equal(canRoute(b, 0, 0, 2), true, 'and the Gate can be reached');
  b.sites[2].owner = 0;
  assert.equal(canRoute(b, 0, 0, 1), true, 'then the keep');
});

test('rallyForNothing: alone, nobody with a troop to send, or null when it does something or the sim refuses it itself', () => {
  const b = field({ sites: [[0, 'camp', 0, 40], [2, 'village', 0, 10], [4, 'village', 2, 5], [9, 'keep', 2, 50]] });
  assert.equal(rallyForNothing(b, 0, 2), null);
  b.sites[0].troops = 1.9; b.sites[1].troops = 1.9; // half of it is not one troop
  assert.equal(rallyForNothing(b, 0, 2), 'empty');
  b.sites[1].troops = 1 / POWERS.rally.share;
  assert.equal(rallyForNothing(b, 0, 2), null, 'one settlement with one troop to send is enough');
  b.sites[1].troops = 0; b.sites[0].troops = 40;
  assert.equal(rallyForNothing(b, 0, 0), 'empty', 'to the camp: the village is empty, the camp itself does not count');
  assert.equal(rallyForNothing(b, 0, 3), null, 'no road there: refused by the sim, at no cost, in its own words');
  issue(b, { type: 'power', owner: 0, power: 'rally', target: 3 });
  step(b, 0.05);
  assert.ok(b.events.some((e) => e.type === 'refused' && e.reason === 'noRoute'));
  assert.equal(b.cooldowns.rally, 0);
  b.sites[0].owner = 2;
  assert.equal(rallyForNothing(b, 0, 1), 'alone');
});

// PLAN-PHASE24 24G: the enemy finishes a fight it has won (ai.js beaten, FINISH), and a settlement it has no road to is told (routing.js holdout, hint V7).
const PLAYERS = { ...PLAYER, growth: 1 };
/** A last tower of the player's, an emptied hamlet beside it, a full keep further off; the player has had `most` men in this battle and has `left`. */
function lastTower({ left = 2, most = 60, personality = 'swarm', keep = 200, atk = 1, mode } = {}) {
  const b = field({ length: 12, sites: [[0, 'camp', 2, 3], [3, 'tower', 0, most], [5, 'hamlet', 2, 2], [10, 'keep', 2, keep]] });
  Object.assign(b.player, PLAYERS, { atk });
  Object.assign(b.enemy, { growth: 1, personality });
  if (mode) Object.assign(b, { mode, siegeSec: 1e6 });
  for (const c of think(b, 0)) issue(b, c);
  b.squads.length = 0;
  b.sites[1].troops = left;
  return b;
}
function fight(b, sec, each = () => {}) {
  const sent = [];
  const end = b.t + sec;
  while (!b.result && b.t < end - 1e-9) { for (const c of think(b, b.t)) { sent.push({ t: b.t, men: b.sites[c.from[0]].troops * c.fraction, to: c.to }); issue(b, c); } step(b, 0.05); each(b); }
  return sent;
}

test('the last tower of a beaten player falls: once they have been down for FINISH.afterSec the enemy comes in strength, not two men at a time', () => {
  const b = lastTower(); // (a swarm: its nearest settlement is the emptied hamlet, and two men are all it thinks it needs)
  const sent = fight(b, 120);
  assert.equal(b.result, 'lose', JSON.stringify(b.sites.map((s) => [s.type, s.owner, Math.round(s.troops)])));
  const from = b.ai.memo.beatenAt + FINISH.afterSec;
  assert.ok(b.t > from && b.t < from + 15, `after ${b.t.toFixed(1)} s, the finish from ${from.toFixed(1)}`);
  const before = sent.filter((c) => c.t < from && c.to === 1);
  assert.ok(before.length >= 3 && before.every((c) => c.men < 5), `until then by twos and threes: ${before.map((c) => c.men.toFixed(0))}`);
  const last = sent.filter((c) => c.t >= from && c.to === 1);
  const wave = last.filter((c) => c.t < last[0].t + 6.1).reduce((n, c) => n + c.men, 0); // (from several settlements, launched so that they arrive together)
  assert.ok(wave >= FINISH.window.men - 1, `${wave.toFixed(1)} men in the first wave`);
  for (const personality of ['aggressive', 'defensive', 'undying', 'raider', 'usurper']) {
    const other = lastTower({ personality });
    fight(other, FINISH.afterSec + 40);
    assert.equal(other.result, 'lose', personality);
  }
});

test('the finish is for the beaten: not for an army that rallies, a strong one that is small, one with no great losses, the Free Folk or a raid', () => {
  const b = lastTower({ personality: 'swarm' });
  fight(b, 5);
  assert.ok(b.ai.memo.beatenAt >= 0 && b.ai.memo.beatenAt < 3, 'found beaten');
  const at = b.ai.memo.beatenAt;
  b.sites[1].troops = FINISH.rallied * b.ai.memo.plMost - 0.5;
  fight(b, 1);
  assert.equal(b.ai.memo.beatenAt, at, 'counted on while they are not back on their feet');
  assert.equal(JSON.parse(JSON.stringify(b)).ai.memo.beatenAt, at, 'a saved battle keeps it');
  b.sites[1].troops = 30;
  fight(b, 1);
  assert.equal(b.ai.memo.beatenAt, undefined, 'rallied: counted anew');
  for (const [what, how] of Object.entries({
    'men that are worth ten each': { left: 5, atk: 10 }, 'few from the start': { left: 5, most: 5 }, 'the Free Folk': { personality: 'passive' }, 'a raid on the player': { mode: 'defense' },
  })) {
    const other = lastTower(how);
    fight(other, 3);
    assert.equal(other.ai.memo.beatenAt, undefined, what);
  }
});

test('holdout: the War Camp has fallen and the enemy has no road to what is left, though one leads out (hint V7)', () => {
  // the keep and the Gate of a Siege: no road from either side until the Gate falls is another matter; here the enemy may not march into the player's own land
  const far = { length: 10, halo: 3, sites: [[3, 'camp', 2, 20], [8, 'keep', 2, 50], [1, 'village', 0, 30], [0, 'hamlet', 0, 9]] };
  const b = field(far);
  const reach = (x) => x.sites.some((t) => t.owner !== 0 && x.sites.some((s) => s.owner === 0 && canRoute(x, t.owner, t.id, s.id)));
  assert.equal(holdout(b) !== null, !reach(b), 'by the roads there are');
  const walled = field({ ...far, sites: [[3, 'camp', 2, 20], [8, 'keep', 2, 50], [1, 'village', 0, 30]], mountains: [2] });
  assert.equal(holdout(walled).id, 2, 'the village they cannot reach');
  const two = field({ ...far, mountains: [2] });
  assert.equal(holdout(two).id, 2, 'the one with the most men');
  const camp = field({ ...far, sites: [[1, 'camp', 0, 20], [8, 'keep', 2, 50], [0, 'hamlet', 0, 9]], mountains: [2] });
  assert.equal(holdout(camp), null, 'the War Camp stands');
  walled.squads.push({ id: 9, owner: 0, count: 5 });
  assert.equal(holdout(walled), null, 'men are out');
  walled.squads.length = 0;
  walled.result = 'lose';
  assert.equal(holdout(walled), null, 'it is over');
  walled.result = null;
  walled.mode = 'defense';
  assert.equal(holdout(walled), null, 'not in a defense');
  assert.equal(holdout(null), null);
  assert.ok(RULES.V7({ live: true, holdout: true }) && !RULES.V7({ live: true, holdout: false }) && !RULES.V7({ live: false, holdout: true }));
});
