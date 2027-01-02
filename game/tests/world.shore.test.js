// PLAN-PHASE26 26A: the coast of every realm begun since then. The edge of the grid cut the land off along one row: in every world a coast as straight as a ruler, some 20 tiles
// long, in the north or the south. Now the land sinks before it gets there. A realm begun before keeps the map it has: its save does not know of the new coast.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../world/generate.js';
import { neighborIndices } from '../world/terrain.js';
import { createGame, resetRegions, PLAYER_FACTION } from '../meta/state.js';
import { foundDynasty } from '../meta/progression.js';
import { worldOptsFor } from '../meta/edicts.js';
import { serialize, migrate } from '../meta/save.js';
import { createStateContainer } from '../app/stateContainer.js';
import { SEA_FACTION } from '../config/sea.js';
import { SHORE } from '../config/world.js';

const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const same = (a, b) => assert.ok(JSON.stringify(a) === JSON.stringify(b), 'the same world, byte for byte');

/** The longest row of land tiles side by side, along any of the grid's three lines, with open water all along one side of it. */
function longestStraight(w) {
  const at = (i, d) => (i < 0 ? -1 : neighborIndices(i, w.cols, w.rows).find((n) => n.dir === d)?.index ?? -1);
  const dry = (i) => i >= 0 && w.tiles[i].land;
  let best = 0;
  for (let along = 0; along < 6; along++) {
    const open = (i) => dry(i) && !dry(at(i, (along + 1) % 6)) && !dry(at(i, (along + 2) % 6));
    for (const t of w.tiles) {
      let run = 0;
      if (!open(at(t.i, (along + 3) % 6))) for (let i = t.i; open(i); i = at(i, along)) run += 1;
      best = Math.max(best, run);
    }
  }
  return best;
}

test('no coast is drawn with a ruler, the land is as large as it was, and none of it lies at the edge of the grid', () => {
  const before = SEEDS.slice(0, 12).map((seed) => longestStraight(generateWorld(seed)));
  const now = [];
  for (const seed of SEEDS) {
    const w = generateWorld(seed, { shore: true });
    assert.equal(w.shore, true);
    now.push(longestStraight(w));
    const land = w.tiles.filter((t) => t.land).length / w.tiles.length;
    assert.ok(land > 0.47 && land < 0.51, `seed ${seed}: ${(100 * land).toFixed(1)}% land`);
    assert.ok(w.tiles.every((t) => !t.land || (t.row >= 2 && t.row < w.rows - 2 && t.col >= 2 && t.col < w.cols - 2)), `seed ${seed}: water all round`);
  }
  assert.ok(median(before) >= 18, `it was ${median(before)}`);
  assert.ok(median(now) <= 6 && Math.max(...now) <= SHORE.straight, `now ${median(now)}, ${Math.max(...now)} at the most`);
});

test('the islands and the Crown of Ages on the new coast: islands apart, harbours, the Throne; everything within reach', () => {
  for (const seed of [2, 5, 11]) {
    const sea = generateWorld(seed, { dynasty: 3, archipelago: true, rivals: [2, SEA_FACTION, 4], shore: true });
    assert.ok(sea.archipelago.islands.length >= 2 && sea.archipelago.harbours.length > 0 && sea.tiles.some((t) => t.ford), `seed ${seed}: islands`);
    const crown = generateWorld(seed, { dynasty: 5, crownOfAges: true, shore: true });
    assert.ok(crown.regions[crown.crown.throne].isCapital && crown.crown.usurper.length > 1 && crown.crown.seaKings.length > 1, `seed ${seed}: the Crown`);
    for (const w of [sea, crown]) {
      const seen = new Set([w.startRegion]);
      for (const id of seen) for (const n of w.regions[id].neighbors) seen.add(n);
      assert.equal(seen.size, w.regions.length);
    }
  }
});

test('a save remembers which coast its realm has; one from before keeps its map', () => {
  for (const shore of [true, false]) {
    const w = generateWorld(6, { shore });
    assert.equal('shore' in w, shore);
    const state = createGame(6, w, 0);
    assert.equal(state.shore, shore);
    const back = migrate(JSON.parse(serialize(state)));
    assert.equal(back.shore, shore);
    same(generateWorld(6, worldOptsFor(back)), w);
  }
  const old = JSON.parse(serialize(createGame(6, generateWorld(6), 0)));
  delete old.shore; // (as the versions before wrote it)
  assert.equal(migrate(old).shore, false);
  same(generateWorld(6, worldOptsFor(migrate(old))), generateWorld(6));
});

test('every realm and every dynasty begun now has it; a realm that goes on keeps what it has, a restart too', () => {
  const m = new Map();
  const storage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  const fresh = createStateContainer({ storage, now: () => 1 });
  assert.equal(fresh.newRealm(6).world.shore, true);
  assert.equal(fresh.restart().state.shore, true);
  assert.equal(fresh.reseed(7).world.shore, true);

  // a realm from before, resumed; then its next dynasty
  const was = generateWorld(6), state = createGame(6, was, 0);
  const old = JSON.parse(serialize(state));
  delete old.shore;
  old.owner = was.regions.map(() => PLAYER_FACTION);
  old.conqueredAt = was.regions.map(() => 0);
  const page = createStateContainer({ storage: { ...storage, getItem: () => JSON.stringify(old) }, now: () => 1 });
  const { state: resumed, world, resumed: yes } = page.boot();
  assert.equal(yes, true);
  assert.equal(resumed.shore, false);
  same(world, was);
  const next = foundDynasty(resumed, 9, undefined, world);
  assert.equal(next.shore, true);
  const founded = page.tryFoundDynasty({ seed: 9 });
  assert.equal(founded.world.shore, true);
  assert.equal(founded.state.shore, true);
  assert.equal(resetRegions(structuredClone(founded.state), founded.world, 2).shore, true);
});
