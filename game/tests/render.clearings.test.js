// PLAN-PHASE26 26E: trees, hills, pools and tufts stand beside the road and the river, not on them, and a hill grows out of the ground (it was a light half-disc over a dark one, and hung in the air).
import test from 'node:test';
import assert from 'node:assert/strict';
import { clearing } from '../render/clearings.js';
import { drawTileDecor, elevOffset } from '../render/tiles.js';
import { recorder } from './baked.helpers.js';

const STEP = Math.sqrt(3) / 2;
const MID = [0, -60, -120, 180, 120, 60].map((d) => [Math.cos((d * Math.PI) / 180) * STEP, Math.sin((d * Math.PI) / 180) * STEP]);
/** How far (x, y) is from the middle of a road or river between the edges a and b. */
function off(x, y, a, b) {
  let best = Infinity;
  for (let k = 0; k <= 200; k++) { const t = k / 200, u = 1 - t; best = Math.min(best, Math.hypot(x - u * u * MID[a][0] - t * t * MID[b][0], y - u * u * MID[a][1] - t * t * MID[b][1])); }
  return best;
}

test('a thing stands clear of what runs through its tile, as near as it can to where it was to stand, and still on the tile; without a road it stays where it is', () => {
  let asked = 0, found = 0;
  for (const [key, half] of [['road', 0.13], ['river', 0.16]]) {
    for (let a = 0; a < 6; a++) {
      for (let b = a + 1; b < 6; b++) {
        const clear = clearing({ road: 0, river: 0, [key]: (1 << a) | (1 << b) });
        for (let n = 0; n < 60; n++) {
          const x = Math.cos(n * 2.4) * 0.009 * n, y = Math.sin(n * 2.4) * 0.007 * n;
          const at = clear(x, y, 0.2);
          asked += 1;
          if (!at) continue;
          found += 1;
          assert.ok(off(...at, a, b) > half + 0.2 - 0.03, `${key} ${a}-${b}: ${off(...at, a, b).toFixed(2)} from its middle`);
          assert.ok(Math.hypot(...at) < 0.75, 'on its own tile');
          if (off(x, y, a, b) > half + 0.22) assert.deepEqual(at, [x, y], 'it was clear already');
        }
      }
    }
  }
  assert.ok(found / asked > 0.8, `room for ${found} of ${asked}`);
  assert.deepEqual(clearing({ road: 0, river: 0 })(0.01, 0, 0.3), [0.01, 0]);
  const end = clearing({ road: 1, river: 0 }); // a road that ends here, from the east
  assert.ok(Math.abs(end(0.4, 0.05, 0.2)[1]) > 0.3, 'beside its last piece');
  assert.deepEqual(end(-0.4, 0.05, 0.2), [-0.4, 0.05], 'and where it no longer runs');
});

const S = 40;
const decor = (tile) => { const ctx = recorder(); const trunks = []; ctx.fillRect = (x, y, w) => trunks.push([(x + w / 2) / S, (y + elevOffset(tile, S)) / S]); ctx.translate = () => {}; ctx.scale = () => {}; ctx.ellipse = (x, y, rx) => { ctx.lineTo(x - rx, y); ctx.lineTo(x + rx, y); }; ctx.arcTo = (x, y, x2, y2) => ctx.lineTo(x2, y2); drawTileDecor(ctx, tile, 0, 0, S); return { trunks, drawn: ctx.drawn }; };
const EAST_WEST = 0b001001;

test('no tree, tuft or hill is drawn over a road that runs through its tile', () => {
  let trees = 0, blades = 0, hills = 0;
  for (let i = 0; i < 60; i++) {
    const tile = (terrain, elev = 1) => ({ i, jitter: (i * 0.37) % 1, elev, terrain, river: 0, road: EAST_WEST });
    for (const kind of ['forest', 'pine']) for (const [, y] of decor(tile(kind)).trunks) { trees += 1; assert.ok(Math.abs(y) > 0.13, `${kind} ${i}: a trunk ${y.toFixed(2)} from the middle of the road`); }
    for (const d of decor(tile('grass')).drawn) { blades += 1; const foot = (d.pts[0][2] + elevOffset(tile('grass'), S)) / S; assert.ok(Math.abs(foot) > 0.13, `grass ${i}: ${foot.toFixed(2)}`); }
    for (const d of decor(tile('hills', 2)).drawn.filter((x) => x.kind === 'fill' && x.pts.some((p) => p[0] === 'curve'))) {
      hills += 1;
      const y = d.pts.flatMap((p) => (p[0] === 'move' ? [p[2]] : p[0] === 'curve' ? [p[6]] : [p[4]])).map((v) => (v + elevOffset(tile('hills', 2), S)) / S);
      assert.ok(Math.min(...y) > 0.1 || Math.max(...y) < -0.1, `hill ${i}: from ${Math.min(...y).toFixed(2)} to ${Math.max(...y).toFixed(2)}`);
    }
  }
  assert.ok(trees > 250 && blades > 100 && hills > 60, `${trees} trees, ${blades} blades, ${hills} hills`);
});

test('no pool, reed, flower, palm, cactus, dune or snowdrift lies on the road either', () => {
  const seen = { pool: 0, reed: 0, flower: 0, palm: 0, cactus: 0, dune: 0, drift: 0 };
  const span = (d) => { const ys = d.pts.map((p) => (p.at(-1) + elevOffset({ elev: 1 }, S)) / S); return [Math.min(...ys), Math.max(...ys)]; }; // from its top to its foot
  for (let i = 0; i < 120; i++) {
    const at = (terrain) => decor({ i, jitter: (i * 0.37) % 1, elev: 1, terrain, river: 0, road: EAST_WEST }).drawn;
    const clear = (what, d) => { seen[what] += 1; const [top, foot] = span(d); assert.ok(foot < -0.13 || top > (what === 'reed' ? -1 : 0.1) && foot > 0.13, `${what} ${i}: from ${top.toFixed(2)} to ${foot.toFixed(2)}, and the road's middle is 0`); };
    const marsh = at('marsh');
    const pool = marsh.find((d) => d.kind === 'fill'); if (pool) clear('pool', pool);
    for (const d of marsh) if (d.kind === 'stroke' && d.pts[1][0] === 'quad') clear('reed', d);
    for (const d of at('meadow')) if (d.pts[0][0] === 'arc') { seen.flower += 1; assert.ok(Math.abs(d.pts[0][2] / S + elevOffset({ elev: 1 }, S) / S) > 0.13, `a flower ${i} on the road`); }
    for (const d of at('savanna')) if (d.color === '#7a5a2e') clear('palm', d);
    for (const d of at('desert')) if (d.kind === 'stroke' && d.pts[1]?.[0] === 'quad') { seen.dune += 1; assert.ok(Math.abs((d.pts[0][2] + elevOffset({ elev: 1 }, S)) / S) > 0.13, `a dune ${i} on the road`); }
    for (const d of at('snow')) if (d.color === '#fbfdff') { seen.drift += 1; assert.ok(Math.abs((d.pts[0][2] + elevOffset({ elev: 1 }, S)) / S) > 0.13, `a drift ${i} on the road`); }
    const green = at('desert').find((d) => d.color === '#5b8a4f'); if (green) clear('cactus', green);
  }
  assert.ok(seen.pool > 60 && seen.reed > 200 && seen.flower > 200 && seen.palm > 20 && seen.cactus > 20 && seen.dune > 200 && seen.drift > 100, JSON.stringify(seen));
});

test('a hill stands on the ground: one back from foot to foot, with nothing below its feet but the curve of the ground', () => {
  for (let i = 0; i < 40; i++) {
    for (const d of decor({ i, jitter: 0.4, elev: 2, terrain: 'hills', river: 0, road: 0 }).drawn) {
      if (d.kind !== 'fill' || !d.pts.some((p) => p[0] === 'curve')) continue;
      const curves = d.pts.filter((p) => p[0] === 'curve');
      if (curves.length !== 2) continue; // (the flank in shade)
      const [, x0, foot] = d.pts[0], [x1, foot2] = curves[1].slice(5), top = curves[0][6];
      const under = d.pts.find((p) => p[0] === 'quad');
      assert.equal(foot, foot2, 'both feet on one line');
      assert.ok(foot - top > 0.3 * (x1 - x0), 'it rises');
      assert.ok((under[2] - foot) / 2 < 0.2 * (foot - top) * 1.2, 'the ground line only bends');
    }
  }
});
