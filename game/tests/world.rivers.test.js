// PLAN-PHASE26 26B: in every realm begun since, a river comes from high ground and reaches the sea, a lake or another river. In the realms before, three in ten end in a dip on dry land.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../world/generate.js';
import { neighborIndices } from '../world/terrain.js';
import { riversToTheWater } from '../world/rivers.js';
import { RIVERS } from '../config/world.js';
import { SEA_FACTION } from '../config/sea.js';

/** The rivers of a world: [{ tiles, mouths, joints }]; `mouths`: bits that lead into water, `joints`: between two of its tiles. */
function riversOf(w) {
  const seen = new Set(), out = [];
  for (const t of w.tiles) {
    if (!t.river || seen.has(t.i)) continue;
    const r = { tiles: [t.i], mouths: 0, joints: 0 };
    seen.add(t.i);
    for (const i of r.tiles) {
      for (const { dir, index } of neighborIndices(i, w.cols, w.rows)) {
        if (!((w.tiles[i].river >> dir) & 1)) continue;
        if (!w.tiles[index].land) { r.mouths += 1; continue; }
        r.joints += 0.5;
        if (!seen.has(index)) { seen.add(index); r.tiles.push(index); }
      }
    }
    out.push(r);
  }
  return out;
}

test('every river runs out into the sea or a lake, whole and without a ring; none crosses a mountain or is a puddle', () => {
  let rivers = 0, met = 0, long = 0;
  for (let seed = 1; seed <= 24; seed++) {
    const w = generateWorld(seed, { shore: true });
    assert.ok(w.tiles.every((t) => t.river >= 0 && t.river < 64), 'a bit for each of six neighbours, no other');
    const all = riversOf(w);
    assert.ok(all.length >= 2, `seed ${seed}: ${all.length} rivers`);
    for (const r of all) {
      rivers += 1;
      assert.equal(r.mouths, 1, `seed ${seed}, tile ${r.tiles[0]}: a river has one mouth`);
      assert.equal(r.joints, r.tiles.length - 1, `seed ${seed}, tile ${r.tiles[0]}: it never meets itself`);
      assert.ok(r.tiles.length >= RIVERS.minTiles, `seed ${seed}: ${r.tiles.length} tiles`);
      assert.ok(r.tiles.every((i) => w.tiles[i].land && w.tiles[i].terrain !== 'mountain'));
      const bits = (i) => [0, 1, 2, 3, 4, 5].filter((d) => (w.tiles[i].river >> d) & 1).length;
      if (r.tiles.some((i) => bits(i) > 2)) met += 1;
      if (r.tiles.length >= 12) long += 1;
      // it keeps off its own course: on a river without an arm no tile lies beside one that is not next to it in the course
      if (r.tiles.every((i) => bits(i) <= 2)) for (const i of r.tiles) assert.ok(neighborIndices(i, w.cols, w.rows).filter((n) => r.tiles.includes(n.index)).length <= 2, `seed ${seed}, tile ${i}: it curls back on itself`);
    }
  }
  assert.ok(met >= 5 && long >= 15 && rivers >= 80, `${rivers} rivers, ${met} with an arm, ${long} of 12 tiles and more`);
});

test('a river falls by the steepest way, leaves a dip by its lowest gap though that is the longer way, and runs straight out', () => {
  const cols = 18, rows = 13, n = cols * rows, at = (col, row) => row * cols + col;
  const land = new Uint8Array(n).fill(1), terrain = new Array(n).fill('grass'), height = new Float64Array(n);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) height[at(col, row)] = 0.3 + col * 0.1 + Math.abs(row - 6) * 0.12; // a valley along row 6, down to the sea in the west
    land[at(0, row)] = 0;
  }
  const pit = at(9, 6), into = at(10, 6), around = neighborIndices(pit, cols, rows).map((e) => e.index);
  const gap = around.find((i) => i > pit + 1), rim = around.filter((i) => i !== gap && i !== into);
  height[pit] = 0.8;
  for (const i of rim) height[i] = 1.5;
  const river = riversToTheWater({ int: () => 1 }, terrain, height, land, land, cols, rows);
  assert.ok(river[at(13, 6)] && river[into] && river[pit] && river[gap], 'down the valley, into the dip and out by the gap');
  assert.ok(rim.every((i) => !river[i]), 'never over the rim');
  const last = at(1, 6), out = neighborIndices(last, cols, rows);
  assert.ok(out.filter((e) => !land[e.index]).length === 3 && river[at(2, 6)], 'test setup: the sea on three sides of the last tile, the river from behind');
  assert.deepEqual(out.filter((e) => (river[last] >> e.dir) & 1).map((e) => e.index - last), [1, -1].sort((a, b) => out.find((e) => e.index === last + a).dir - out.find((e) => e.index === last + b).dir), 'straight on, into the sea');
});

test('islands: a river that a strait cuts runs out into it', () => {
  let cut = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const w = generateWorld(seed, { dynasty: 3, archipelago: true, rivals: [2, SEA_FACTION, 4], shore: true });
    for (const r of riversOf(w)) {
      assert.ok(r.mouths >= 1, `seed ${seed}, tile ${r.tiles[0]}: it ends on dry land`);
      if (r.tiles.some((i) => neighborIndices(i, w.cols, w.rows).some((n) => ((w.tiles[i].river >> n.dir) & 1) && w.tiles[n.index].ford))) cut += 1;
    }
  }
  assert.ok(cut >= 10, `${cut} rivers reach a strait`);
});
