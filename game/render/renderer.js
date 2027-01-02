// Top-level renderer (ARCHITECTURE §7, §9): owns the canvas/DPR/resize
// lifecycle and the sub-layer caches (terrain, site sprites, clouds, overlays,
// units, fx), rebuilding the world-shaped caches whenever the world changes
// (New Realm / Found Dynasty). Scenes (game/scenes/*) do the actual per-frame
// draw-order composition by calling these layers directly — this file is the
// shared instance + canvas plumbing they compose.
import { createTerrainCache, oceanStops } from './terrainCache.js';
import { createSeaLayer } from './seaLayer.js';
import { createSiteSpriteCache } from './sites.js';
import { createCloudLayer } from './cloudLayer.js';
import { createOverlays } from './overlays.js';
import { createArenaLayer } from './arenaLayer.js';
import { createUnitLayer } from './units.js';
import { createAmbient } from './ambient.js';
import { createFx } from './fx.js';
import { contextOf, refusals, losses, lookForLosses } from './canvas.js';
import { clearSpriteCaches } from './spriteCache.js';
import { clearPuffSprites } from './clouds.js';
import { createDaylight } from './daylight.js';

export const MAX_DPR = 2;
const LOOK_MS = 5000; // how often a browser that does not say when it lost the pictures (Safari) is looked after, and any browser after as long without a frame

/**
 * Rectangles with round corners, for a canvas that cannot draw them (they came with Safari 16 and Firefox 112): the drawing code simply calls `ctx.roundRect`, and on an
 * iPhone 7, whose last Safari is a 15, a padlock on a battle's map ended every frame with an error: the clock and the buttons stood still (docs/PLAN-PHASE17.md 17U).
 * @param {object} [proto]  the prototype of a 2D context
 */
export function teachRoundRect(proto) {
  if (!proto || proto.roundRect) return;
  proto.roundRect = function roundRect(x, y, w, h, radius = 0) {
    const r = Math.min(radius, w / 2, h / 2);
    this.moveTo(x + r, y);
    this.arcTo(x + w, y, x + w, y + h, r);
    this.arcTo(x + w, y + h, x, y + h, r);
    this.arcTo(x, y + h, x, y, r);
    this.arcTo(x, y, x + w, y, r);
    this.closePath();
  };
}
teachRoundRect(globalThis.CanvasRenderingContext2D?.prototype);
teachRoundRect(globalThis.OffscreenCanvasRenderingContext2D?.prototype);

/**
 * @param {HTMLCanvasElement} canvas
 */
export function createRenderer(canvas) {
  const ctx = contextOf(canvas, { alpha: false });
  // No 2D context (graphics off, a blocked or exhausted GPU, a very old browser): say so at boot (main.js shows the message) instead of a blank map that throws every frame.
  if (!ctx) throw new Error('This browser could not start the game’s graphics (no 2D canvas). Try another browser, or switch hardware acceleration back on.');
  let dpr = 1;
  let cssW = canvas.clientWidth || 300;
  let cssH = canvas.clientHeight || 150;

  let world = null;
  let terrain = null;
  let clouds = null;
  let overlays = null;
  let arena = null;
  let ambient = null; // caravans, smoke, sails, boats, birds: one per world
  let sea = null; // PLAN-PHASE12: an archipelago's harbours and sea lanes (null on a land continent)
  let reduceMotion = false;

  // World-independent layers persist across `setWorld` calls.
  const sites = createSiteSpriteCache();
  const units = createUnitLayer();
  const fx = createFx({ reduceMotion: false });
  const daylight = createDaylight();

  // Vertical extent of the sea gradient in world units (see terrainCache.js).
  let oceanMinY = -2;
  let oceanMaxY = 56;

  /** What was baked for this world gives its memory back (canvas.js). */
  function disposeWorld() {
    if (!world) return;
    terrain.dispose();
    overlays.dispose();
    arena.end();
    ambient.dispose();
    clouds.dispose();
  }

  let refusalsSeen = refusals();
  /** The browser refused a canvas (canvas.js): what is not in view gives its memory back, and the frame bakes again what it needs. */
  function makeRoom() {
    refusalsSeen = refusals();
    if (!world) return;
    terrain.dropUnseen();
    overlays.dispose();
    ambient.dispose();
    sites.dispose();
    daylight.dispose();
    clearSpriteCaches();
    clearPuffSprites();
  }

  let lossesSeen = losses();
  const told = 'oncontextlost' in canvas;
  let lookedAt = Date.now();
  /** The browser lost what was painted (canvas.js): the frame bakes everything again that it needs. */
  function bakeAgain() {
    lossesSeen = losses();
    if (!world) return;
    terrain.invalidateAll();
    arena.invalidate();
    clouds.dispose();
    makeRoom();
  }

  /** @param {import('../world/generate.js').World} newWorld */
  function setWorld(newWorld) {
    disposeWorld();
    world = newWorld;
    terrain = createTerrainCache(world);
    terrain.setPixelRatio(dpr);
    clouds = createCloudLayer(world);
    clouds.setPixelRatio(dpr);
    overlays = createOverlays(world);
    overlays.setPixelRatio(dpr);
    arena = createArenaLayer(world);
    arena.setPixelRatio(dpr);
    // The ambient life shares the terrain cache's prosperity plan (the windmill sites).
    ambient = createAmbient({ world, seed: world.seed, plan: terrain.plan, pixelRatio: dpr, reduceMotion });
    sea = createSeaLayer(world);
    oceanMinY = terrain.seaExtent.minY;
    oceanMaxY = terrain.seaExtent.maxY;
    units.reset();
    fx.clear();
  }

  /** @param {number} cssWidth @param {number} cssHeight @param {number} devicePixelRatio */
  function resize(cssWidth, cssHeight, devicePixelRatio) {
    cssW = Math.max(1, Math.round(cssWidth));
    cssH = Math.max(1, Math.round(cssHeight));
    dpr = Math.max(1, Math.min(MAX_DPR, devicePixelRatio || 1));
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    if (terrain) terrain.setPixelRatio(dpr);
    if (clouds) clouds.setPixelRatio(dpr);
    if (overlays) overlays.setPixelRatio(dpr);
    if (arena) arena.setPixelRatio(dpr);
    if (ambient) ambient.setPixelRatio(dpr);
    sites.setPixelRatio(dpr);
  }

  /**
   * Call once per animation frame, before any scene draws. Paints the sea
   * gradient (so anything beyond the baked chunk grid, e.g. deep water past the
   * world edge at extreme zoom-out, matches the chunks exactly), syncs the
   * camera's viewport, and — if `shake` is given — translates all following
   * drawing (never hit testing) by the fx shake offset.
   * @param {object} camera
   * @param {{x:number,y:number}} [shake]
   */
  function beginFrame(camera, shake) {
    const now = Date.now(); // it goes on while a phone or a computer sleeps
    if (world && Math.abs(now - lookedAt) > LOOK_MS) {
      lookedAt = now;
      if (!lookForLosses(terrain.pictures)) { makeRoom(); lookForLosses(terrain.pictures); } // the page is full: what is not in view goes first
    } else if (told) lookedAt = now;
    if (losses() !== lossesSeen) bakeAgain();
    if (refusals() !== refusalsSeen) makeRoom();
    camera.resize(cssW, cssH);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const [top, bottom] = oceanStops();
    const y0 = camera.worldToScreen(0, oceanMinY).y;
    const y1 = camera.worldToScreen(0, oceanMaxY).y;
    const g = ctx.createLinearGradient(0, y0, 0, Math.max(y0 + 1, y1));
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cssW, cssH);
    if (shake && (shake.x || shake.y)) {
      ctx.translate(Math.round(shake.x * dpr) / dpr, Math.round(shake.y * dpr) / dpr); // by whole device pixels: what is laid edge to edge (arenaLayer.js) stays so
      // Cover the strip the translate exposes.
      ctx.fillRect(-24, -24, cssW + 48, cssH + 48);
    }
  }

  return {
    canvas,
    get ctx() { return ctx; },
    get world() { return world; },
    get cssWidth() { return cssW; },
    get cssHeight() { return cssH; },
    get dpr() { return dpr; },
    setWorld,
    /** Everything baked for this renderer goes; its own canvas stays (a picture drawn once, scenes/worldImage.js). */
    dispose() { disposeWorld(); sites.dispose(); daylight.dispose(); },
    resize,
    beginFrame,
    get terrain() { return terrain; },
    get clouds() { return clouds; },
    get overlays() { return overlays; },
    get arena() { return arena; },
    get sea() { return sea; },
    get ambient() { return ambient; },
    /** Reduce Motion for the ambient layer (no birds, still sails, half the smoke, slower carts). */
    setReduceMotion(on) { reduceMotion = !!on; if (ambient) ambient.setReduceMotion(reduceMotion); },
    sites,
    units,
    fx,
    /** The light of the hour over the map (render/daylight.js): plain day until somebody says otherwise. */
    daylight,
  };
}
