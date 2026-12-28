// The shade round a battle, the mists and the weather over the whole screen (PLAN-PHASE18 18H). The shade is a picture (the mask with the lit arena cut out) and
// plain colour round it. Where the two met inside a pixel, that column of the screen was shaded twice, or not enough: a line from the top of the screen to the
// bottom, in most battles on a phone held sideways. And while the field shook (a settlement falls) the shade and the mists moved along and bared a strip at the
// screen's edge. A stand-in for the page's canvas writes down every rectangle that is laid on it, in device pixels.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../world/generate.js';

/** A 2D context that knows its transform and its alpha, and what was laid with them. */
function context(canvas) {
  let m = { k: 1, e: 0, f: 0 };
  let alpha = 1;
  const kept = [];
  const laid = [];
  const lay = (what, x, y, w, h) => { // (a width or height below 0 is painted to the other side, as in a browser)
    const xs = [x * m.k + m.e, (x + w) * m.k + m.e]; const ys = [y * m.k + m.f, (y + h) * m.k + m.f];
    if (w && h && alpha > 0) laid.push({ what, x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) });
  };
  const known = {
    canvas, laid,
    save: () => { kept.push([m, alpha]); },
    restore: () => { [m, alpha] = kept.pop(); },
    setTransform: (a, b, c, d, e, f) => { assert.ok(a === d && b === 0 && c === 0, 'the page is only scaled and moved'); m = { k: a, e, f }; },
    translate: (x, y) => { m = { ...m, e: m.e + x * m.k, f: m.f + y * m.k }; },
    getTransform: () => ({ a: m.k, b: 0, c: 0, d: m.k, e: m.e, f: m.f }),
    fillRect: (x, y, w, h) => lay('plain', x, y, w, h),
    drawImage: (src, ...at) => { const [x, y, w, h] = at.length === 8 ? at.slice(4) : at; lay('picture', x, y, w ?? src.width, h ?? src.height); },
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    measureText: (s) => ({ width: String(s).length * 7 }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    get globalAlpha() { return alpha; },
    set globalAlpha(v) { alpha = v; },
  };
  return new Proxy(known, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
}
class Canvas {
  constructor(w = 300, h = 150) { this.width = w; this.height = h; }
  getContext() { this.ctx ||= context(this); return this.ctx; }
}
globalThis.OffscreenCanvas = Canvas;
globalThis.Path2D = class { constructor() { return new Proxy(this, { get: () => () => {} }); } };

const { createRenderer } = await import('../render/renderer.js');
const { createCamera } = await import('../render/camera.js');
const { drawNightShade, drawSnow } = await import('../render/battleFeatures.js');

const world = generateWorld(7);
const region = world.regions[3];
const holeTiles = region.tiles.map((i) => world.tiles[i]);
const middle = holeTiles.reduce((s, t) => ({ x: s.x + t.x / holeTiles.length, y: s.y + t.y / holeTiles.length }), { x: 0, y: 0 });

const SCREENS = [[844, 390, 1], [844, 390, 2], [1280, 720, 1], [1366, 768, 1.25], [1281, 721, 1.5], [390, 844, 2]];
const SHAKES = [{ x: 0, y: 0 }, { x: 4.8, y: 2.2 }, { x: -5.37, y: -3.14 }, { x: 0.31, y: 17.6 }];
const at = (what, [w, h, dpr], shake) => `${what} on ${w}x${h} at ${dpr}${shake.x || shake.y ? `, shaken by ${shake.x}, ${shake.y}` : ''}`;

function stage([w, h, dpr]) {
  const canvas = new Canvas();
  const renderer = createRenderer(canvas);
  renderer.setWorld(world);
  renderer.resize(w, h, dpr);
  const camera = createCamera({ minZoom: 1, maxZoom: 100 });
  camera.resize(w, h);
  return { renderer, camera, ctx: canvas.getContext(), W: canvas.width, H: canvas.height };
}
/** What `draw` lays on the page, in a frame begun with `shake`. */
function laidBy({ renderer, camera, ctx }, shake, draw) {
  renderer.beginFrame(camera, shake);
  ctx.laid.length = 0;
  draw(ctx);
  return ctx.laid.slice();
}
/** How often each part of the screen is covered: the edges of all rectangles cut it into cells, and a cell is as its middle is. */
function covers(rects, W, H) {
  const cuts = (lo, hi, a, b) => [...new Set([lo, hi, ...rects.flatMap((r) => [r[a], r[b]]).filter((v) => v > lo && v < hi)])].sort((p, q) => p - q);
  const xs = cuts(0, W, 'x0', 'x1'); const ys = cuts(0, H, 'y0', 'y1');
  const seen = new Set();
  for (let i = 1; i < xs.length; i += 1) {
    for (let j = 1; j < ys.length; j += 1) {
      if (xs[i] - xs[i - 1] < 1e-6 || ys[j] - ys[j - 1] < 1e-6) continue;
      const x = (xs[i] + xs[i - 1]) / 2; const y = (ys[j] + ys[j - 1]) / 2;
      seen.add(rects.filter((r) => x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1).length);
    }
  }
  return [...seen].sort();
}
/** The edges that lie inside the screen and not between two pixels. */
const inside = (rects, W, H) => rects.flatMap((r) => [[r.x0, W], [r.x1, W], [r.y0, H], [r.y1, H]]).filter(([v, end]) => v > 0 && v < end && Math.abs(v - Math.round(v)) > 1e-6).map(([v]) => v);

test('every pixel of the screen is shaded once, wherever the view stands and while the field shakes', () => {
  let seams = 0;
  for (const screen of SCREENS) {
    const s = stage(screen);
    s.renderer.arena.begin({ regionId: region.id, holeTiles });
    for (const zoom of [6, 9.3, 13.7, 30]) {
      const far = 400 / zoom;
      const places = [[0, 0], [0.0137, 0.0091], [0.31, -0.27], [-1.713, 2.291], [far, 0], [-far, 0], [0, far], [0, -far], [far, far], [900, 0], [0, -900]];
      for (const [dx, dy] of places) {
        for (const shake of SHAKES) {
          s.camera.zoom = zoom; s.camera.x = middle.x + dx; s.camera.y = middle.y + dy;
          const rects = laidBy(s, shake, (ctx) => s.renderer.arena.drawDim(ctx, s.camera, 0.5));
          const where = `${at('the shade', screen, shake)}, zoom ${zoom}, ${dx}, ${dy} beside its middle`;
          assert.deepEqual(inside(rects, s.W, s.H), [], `${where}: picture and plain colour meet between two pixels`);
          assert.deepEqual(covers(rects, s.W, s.H), [1], `${where}: how often parts of the screen are shaded`);
          assert.equal(rects.filter((r) => r.what === 'picture').length, 1, `${where}: one picture`);
          if (rects.some((r) => r.what === 'picture' && ((r.x0 > 0 && r.x0 < s.W) || (r.x1 > 0 && r.x1 < s.W) || (r.y0 > 0 && r.y0 < s.H) || (r.y1 > 0 && r.y1 < s.H)))) seams += 1;
        }
      }
    }
  }
  assert.ok(seams > 300, `${seams} of these views have an edge of the picture on the screen`);
});

test('the mask lies where the arena is: at most half a device pixel beside its place', () => {
  const s = stage([844, 390, 2]);
  s.renderer.arena.begin({ regionId: region.id, holeTiles });
  s.camera.zoom = 13.7; s.camera.x = middle.x + 0.31; s.camera.y = middle.y - 0.27;
  const [picture] = laidBy(s, null, (ctx) => s.renderer.arena.drawDim(ctx, s.camera, 0.5));
  const xs = holeTiles.map((t) => t.x); const ys = holeTiles.map((t) => t.y);
  const tl = s.camera.worldToScreen(Math.min(...xs) - 14, Math.min(...ys) - 14);
  const br = s.camera.worldToScreen(Math.max(...xs) + 14, Math.max(...ys) + 14);
  for (const [is, want] of [[picture.x0, tl.x * 2], [picture.y0, tl.y * 2], [picture.x1, br.x * 2], [picture.y1, br.y * 2]]) assert.ok(Math.abs(is - want) <= 0.5 + 1e-9, `${is} and ${want}`);
});

test('the field shakes by whole device pixels, and as far as it was told', () => {
  for (const screen of SCREENS) {
    const s = stage(screen);
    for (const shake of SHAKES) {
      s.renderer.beginFrame(s.camera, shake);
      const { e, f } = s.ctx.getTransform();
      for (const [is, want] of [[e, shake.x * screen[2]], [f, shake.y * screen[2]]]) {
        assert.ok(Math.abs(is - Math.round(is)) < 1e-6, `${at('the field', screen, shake)}: moved by ${is} device pixels`);
        assert.ok(Math.abs(is - want) <= 0.5 + 1e-6, `${at('the field', screen, shake)}: moved by ${is} device pixels, not ${want}`);
      }
    }
  }
});

test('the mists, Night and the snow stay with the screen while the field shakes: no bare strip at its edge', () => {
  const hidden = world.regions.map((r) => r.id);
  for (const screen of SCREENS) {
    const [w, h, dpr] = screen;
    const s = stage(screen);
    s.camera.zoom = 20; s.camera.x = middle.x; s.camera.y = middle.y;
    const LAYERS = {
      'the mists': (ctx) => s.renderer.clouds.draw(ctx, s.camera, hidden, 0, 0, 1),
      Night: (ctx) => drawNightShade(ctx, w, h, 1),
      'the snow': (ctx) => drawSnow(ctx, w, h, 3, false),
    };
    for (const [name, draw] of Object.entries(LAYERS)) {
      for (const shake of SHAKES) {
        const rects = laidBy(s, shake, draw);
        assert.equal(rects.length, 1, `${at(name, screen, shake)}: one layer`);
        const [r] = rects;
        for (const [is, want] of [[r.x0, 0], [r.y0, 0], [r.x1, w * dpr], [r.y1, h * dpr]]) assert.ok(Math.abs(is - want) < 1e-6, `${at(name, screen, shake)}: covers ${r.x0}, ${r.y0} to ${r.x1}, ${r.y1}`);
        const { e, f } = s.ctx.getTransform();
        assert.ok(Math.abs(e - shake.x * dpr) <= 0.5 + 1e-6 && Math.abs(f - shake.y * dpr) <= 0.5 + 1e-6, `${at(name, screen, shake)}: the field shakes on after it`);
      }
    }
  }
});
