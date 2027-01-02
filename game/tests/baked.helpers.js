// What the map is painted with, read back: a recording context, and the parts of the map that the terrain cache bakes round a place.
import { createCamera } from '../render/camera.js';
import { createGame } from '../meta/state.js';

/** A context that keeps every path: [{ kind: 'stroke'|'fill', color, width, cap, pts: [[op, ...numbers]] }]. */
export function recorder() {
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

/** The parts of the map round (x, y) as the cache bakes them: what each was painted with, in order. */
export async function bakedAround(t, world, x, y) {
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
