// PLAN-PHASE26 26C: rivers and roads are laid tile by tile. Each piece used to end in a round cap that cut a dark ring into the next one: a river looked like a pipe with a joint on every hex.
// What is drawn is read back from a recording context.
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawRiver, drawRiverMouth, drawRoad, elevOffset } from '../render/tiles.js';
import { createCamera } from '../render/camera.js';
import { generateWorld } from '../world/generate.js';
import { createGame } from '../meta/state.js';

const S = 40;
const HALF = (Math.sqrt(3) / 2) * S;
const OUT = [0, -60, -120, 180, 120, 60].map((d) => [Math.cos((d * Math.PI) / 180), Math.sin((d * Math.PI) / 180)]); // as DIRS: E NE NW W SW SE

/** A context that keeps every path: [{ kind: 'stroke'|'fill', color, width, cap, pts: [[op, ...numbers]] }]. */
function recorder() {
  const drawn = [];
  let pts = [];
  const op = (name) => (...a) => { pts.push([name, ...a]); };
  const ctx = {
    drawn, beginPath() { pts = []; },
    moveTo: op('move'), lineTo: op('line'), bezierCurveTo: op('curve'), quadraticCurveTo: op('quad'), arc: op('arc'), closePath() {},
    stroke() { drawn.push({ kind: 'stroke', color: ctx.strokeStyle, width: ctx.lineWidth, cap: ctx.lineCap, pts }); },
    fill() { drawn.push({ kind: 'fill', color: ctx.fillStyle, pts }); },
    createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }),
    save() {}, restore() {}, setLineDash() {},
  };
  return ctx;
}
const draw = (fn, tile, s = S) => { const ctx = recorder(); fn(ctx, tile, 0, 0, s); return ctx.drawn; };
const numbers = (d) => d.pts.flatMap((p) => { const xy = p.slice(1); const out = []; for (let i = 0; i + 1 < xy.length; i += 2) out.push([xy[i], xy[i + 1]]); return out; });
const bitsOf = (...ds) => ds.reduce((m, d) => m | (1 << d), 0);

test('a piece ends at the middle of its edge, square to it and cut off straight, so that the next one goes on without a mark', () => {
  for (const [fn, key] of [[drawRiver, 'river'], [drawRoad, 'road']]) {
    for (let a = 0; a < 6; a++) {
      for (let b = a + 1; b < 6; b++) {
        const strokes = draw(fn, { elev: 1, jitter: 0.9, [key]: bitsOf(a, b) }).filter((d) => d.kind === 'stroke');
        assert.ok(strokes.length >= 2);
        const top = -elevOffset({ elev: 1 }, S);
        for (const st of strokes) {
          assert.equal(st.cap, 'butt', 'a round end is a dark ring on the next tile');
          for (const d of [a, b]) {
            const mid = [OUT[d][0] * HALF, top + OUT[d][1] * HALF];
            const way = (p) => { const x = p[0] - mid[0], y = p[1] - mid[1]; return { on: x * OUT[d][0] + y * OUT[d][1], off: Math.abs(x * -OUT[d][1] + y * OUT[d][0]) }; };
            const near = numbers(st).map(way).filter((w) => w.on > -HALF / 3 - 1 && w.off < 1);
            assert.ok(near.some((w) => w.on > 0 && w.on < S * 0.05), `${key} ${a}-${b}: a hair over edge ${d}`);
            assert.ok(near.some((w) => w.on < -S * 0.2 && w.off < 0.01), `${key} ${a}-${b}: it comes to edge ${d} square to it`);
          }
        }
      }
    }
  }
});

test('where three roads meet none of them turns round on its own edge, and no dot lies beside them', () => {
  const drawn = draw(drawRoad, { elev: 1, road: bitsOf(0, 1, 2) });
  for (const d of drawn) {
    if (d.kind === 'stroke') assert.equal(d.pts.filter((p) => p[0] === 'move').length, 2, 'two pieces: a turn at the edge in the middle would be a round cap on the next tile');
    assert.ok(!d.pts.some((p) => p[0] === 'arc'));
  }
});

test('a river begins thin and opens out where it reaches the water; a road does neither', () => {
  const across = (pts, d) => { const t = pts.map(([x, y]) => x * -OUT[d][1] + y * OUT[d][0]); return Math.max(...t) - Math.min(...t); };
  const flat = (tile, fn) => draw(fn, { elev: 0, ...tile }).filter((d) => d.kind === 'fill');
  const spring = flat({ river: bitsOf(0) }, drawRiver).filter((d) => d.pts.length === 4)[0];
  const [n1, w1, w2, n2] = numbers(spring);
  assert.ok(across([n1, n2], 0) < 0.5 * across([w1, w2], 0), 'thin at its spring');
  const lane = flat({ road: bitsOf(0) }, drawRoad).filter((d) => d.pts.length === 4)[0];
  const [r1, e1, e2, r2] = numbers(lane);
  assert.ok(Math.abs(across([r1, r2], 0) - across([e1, e2], 0)) < 0.01, 'a road is as wide where it ends');

  const mouth = (coast) => Math.max(...draw(drawRiver, { elev: 0, river: bitsOf(0, 3), coast }).map((d) => (d.kind === 'fill' ? across(numbers(d).filter(([x]) => Math.abs(x - HALF) < 0.01), 0) : d.width)));
  assert.ok(mouth(bitsOf(0)) > 1.6 * mouth(0), `${mouth(bitsOf(0))} at the sea, ${mouth(0)} inland`);
  assert.equal(draw(drawRiverMouth, { elev: 1, river: bitsOf(0, 3), coast: bitsOf(1, 2) }).length, 0, 'the sea beside a river that does not run into it');
  assert.ok(draw(drawRiverMouth, { elev: 1, river: bitsOf(0, 3), coast: bitsOf(0) }).length > 0);
});

test('at a step down toward the viewer the ribbon goes on down the side, as far as the side is drawn', () => {
  for (const [fn, key] of [[drawRiver, 'river'], [drawRoad, 'road']]) {
    const low = (elev, d, s) => Math.max(...draw(fn, { elev, [key]: bitsOf(1, d) }, s).filter((x) => x.kind === 'fill').flatMap((x) => numbers(x).map((p) => p[1])), -Infinity);
    const foot = (s, d) => OUT[d][1] * (Math.sqrt(3) / 2) * s; // the edge's middle on the ground
    for (const d of [4, 5]) for (const elev of [1, 2]) assert.ok(low(elev, d, S) >= foot(S, d), `${key}, height ${elev}, edge ${d}: down to the ground`);
    assert.equal(low(2, 3, S), -Infinity, `${key}: nothing at an edge whose side is not seen`);
    assert.equal(low(2, 5, 10), -Infinity, `${key}: from far away no side is drawn, and no fall`);
  }
});

/** The parts of the map round (x, y) as the cache bakes them: what each was painted with, in order. */
async function bakedAround(t, world, x, y) {
  const baked = [];
  class Canvas {
    constructor(w, h) { this.width = w; this.height = h; }
    getContext() {
      const ctx = recorder();
      ctx.createRadialGradient = (x0, y0, r0, x1, y1, r) => ({ addColorStop() {}, at: [x1, y1], r });
      baked.push(ctx.drawn);
      const rest = { canvas: this, getImageData: (x0, y0, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }), getTransform: () => ({ a: 1 }) };
      return new Proxy(ctx, { get: (o, k) => (k in o ? o[k] : k in rest ? rest[k] : () => {}) });
    }
  }
  const was = globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas = Canvas;
  t.after(() => { globalThis.OffscreenCanvas = was; });
  const { createTerrainCache } = await import('../render/terrainCache.js');
  const camera = createCamera({ minZoom: 1, maxZoom: 100 });
  camera.resize(600, 600);
  Object.assign(camera, { zoom: 40, x, y });
  createTerrainCache(world).draw(new Canvas(600, 600).getContext(), camera, createGame(world.seed, world, 0).owner);
  return baked;
}

test("on the map the outline of a realm does not close a river's mouth like a dam: the water is painted over it", async (t) => {
  const world = generateWorld(4, { shore: true });
  const mouth = world.tiles.find((w) => w.river & w.coast);
  const baked = await bakedAround(t, world, mouth.x, mouth.y);
  const plume = (x) => x.kind === 'fill' && x.color.r && x.pts.length === 1 && x.pts[0][0] === 'arc' && Math.abs(Math.abs(x.pts[0][5] - x.pts[0][4]) - Math.PI) < 1e-9; // half a disc out from the shore
  const outline = (x) => x.kind === 'stroke' && x.cap === 'round' && x.width === 3 && x.pts.length === 2; // a rival's border, a tile's edge long
  const parts = baked.filter((d) => d.some(plume));
  assert.ok(parts.length > 0 && parts.every((d) => d.some(outline)), 'test setup: a river runs out of a rival realm');
  for (const d of parts) assert.ok(d.findIndex(plume) > d.findLastIndex(outline), 'the outline is drawn over the water of a mouth');
});

test('no wheat in the snow: a village has its fields on every other kind of low land', async (t) => {
  const world = generateWorld(4);
  const at = (v) => world.tiles[v.tile];
  const field = (v) => world.tiles.find((w) => w.land && w.elev === 1 && w.settlement === -1 && w.terrain === 'grass' && Math.hypot(w.x - at(v).x, w.y - at(v).y) < 1.8);
  const beside = field(world.settlements.find((v) => v.type === 'village' && field(v)));
  const painted = async (terrain) => { beside.terrain = terrain; return (await bakedAround(t, world, beside.x, beside.y)).flat().filter((x) => x.kind === 'fill' && ['#e8d17c', '#e0b95c', '#a2c766', '#94c060', '#c8a86c'].includes(x.color)).length; };
  const [grass, meadow, snow] = [await painted('grass'), await painted('meadow'), await painted('snow')];
  assert.ok(grass > 0 && meadow === grass && snow < grass, `plots: ${grass} on grass, ${meadow} on a meadow, ${snow} on snow`);
});
