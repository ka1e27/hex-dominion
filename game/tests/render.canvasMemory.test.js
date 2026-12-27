// What the render caches hold (PLAN-PHASE17 17AB). An iPhone or iPad up to iOS 16 refuses new canvases once a page holds 224 to 384 MB of them, and
// Safari's garbage collector is slow, so a cache gives back at once what it lets go of, all of them together stay within one allowance on a phone or
// tablet, and a refused picture is left out for a frame, never the frame with it. A stand-in for OffscreenCanvas counts the living pixels, refuses
// past a limit, and throws when a canvas that was given back is drawn, as a browser does. It can also lose what was painted on it (17AC).
import { test, beforeEach, after, mock } from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../world/generate.js';
import { createGame } from '../meta/state.js';

let living = 0; // pixels of the canvases that have a context
let peak = 0;
let limit = Infinity;
let refused = 0;
let asked = 0;
let turnsAway = () => false; // (n) => true: the n-th canvas is refused, although the next one fits (land gave way in between, or the browser cleaned up)
let made = 0;
const all = new Set();
let lostDrawn = 0; // pictures that were drawn although the browser had lost them
let readable = true; // may a page read what it painted?

class Canvas extends EventTarget {
  #w; #h; #ctx = null;
  lost = false; // blank since the browser lost it; painted again when something is painted on it
  constructor(w = 300, h = 150) { super(); this.#w = w; this.#h = h; all.add(this); }
  get width() { return this.#w; }
  get height() { return this.#h; }
  set width(v) { this.#size(v, this.#h); }
  set height(v) { this.#size(this.#w, v); }
  #size(w, h) {
    if (this.#ctx) living += w * h - this.#w * this.#h;
    this.#w = w; this.#h = h;
    peak = Math.max(peak, living);
  }
  getContext() {
    if (this.#ctx) return this.#ctx;
    asked += 1;
    if (living + this.#w * this.#h > limit || turnsAway(asked)) { refused += 1; return null; }
    living += this.#w * this.#h;
    made += 1;
    peak = Math.max(peak, living);
    this.#ctx = context(this);
    return this.#ctx;
  }
}
/** A 2D context that swallows everything, and will not draw from an empty canvas. It knows which single pixels were painted: a picture is looked at that way. */
function context(canvas = null) {
  const there = new Set();
  const painted = () => { if (canvas) canvas.lost = false; };
  const known = {
    drawImage: (src, ...at) => {
      if (!(src.width > 0 && src.height > 0)) throw new Error('InvalidStateError: drawImage of an empty canvas');
      const [, , w, h, x, y] = at;
      if (at.length === 8 && w === 1 && h === 1) { if (!src.lost) there.add(`${x},${y}`); } else if (src.lost) lostDrawn += 1;
    },
    fillRect: (x, y) => there.add(`${x},${y}`),
    clearRect: painted,
    putImageData: painted,
    getImageData: (x, y, w) => ({ data: Uint8ClampedArray.from({ length: w * 4 }, (_, i) => (i % 4 === 3 && readable && there.has(`${x + (i >> 2)},${y}`) ? 255 : 0)) }),
    measureText: (s) => ({ width: String(s).length * 7 }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    getTransform: () => ({ a: 2, b: 0 }),
    getLineDash: () => [],
  };
  return new Proxy(known, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
}
globalThis.OffscreenCanvas = Canvas;
globalThis.Path2D = class { constructor() { return new Proxy(this, { get: () => () => {} }); } };
globalThis.document = { createElement: () => new Canvas() }; // the picture of the map is drawn on a page's canvas

const { setHandheld, makeCanvas, contextOf, freeCanvas, roomLeft, refusals, losses } = await import('../render/canvas.js');
const { createTerrainCache } = await import('../render/terrainCache.js');
const { createOverlays } = await import('../render/overlays.js');
const { createArenaLayer } = await import('../render/arenaLayer.js');
const { createSiteSpriteCache } = await import('../render/sites.js');
const { createSpriteCache } = await import('../render/ambientSprites.js');
const { bake, bannerStrip, rung, quant, clearSpriteCaches } = await import('../render/spriteCache.js');
const { drawSquad, setBannerStyle } = await import('../render/sprites.js');
const { setPalette } = await import('../render/accessibility.js');
const { createRenderer } = await import('../render/renderer.js');
const { renderWorldImage, saveTapestry } = await import('../scenes/worldImage.js');
const { createCamera } = await import('../render/camera.js');
const { drawMedallion, createLeaderBanner } = await import('../ui/leaderBanner.js');
const { getPuffSprite, clearPuffSprites } = await import('../render/clouds.js');
const { createCloudLayer } = await import('../render/cloudLayer.js');
delete globalThis.document; // no other module may take this for a page

const world = generateWorld(7);
const owners = createGame(7, world, 0).owner;
let clock = 1000;
let tick = 0; // how long everything takes between two looks at the clock
mock.method(performance, 'now', () => { clock += tick; return clock; });
let asleep = 0; // ms the machine slept: only the wall clock knows of them
mock.method(Date, 'now', () => 1.8e12 + clock + asleep);
after(() => mock.restoreAll());

beforeEach(() => {
  clearSpriteCaches();
  clearPuffSprites();
  for (const c of all) freeCanvas(c);
  all.clear();
  assert.equal(living, 0);
  setHandheld(false);
  peak = 0; limit = Infinity; refused = 0; made = 0; lostDrawn = 0; turnsAway = () => false;
});
/** What the game itself believes that its canvases hold. */
const ALLOWANCE = 48e6;
const counted = () => { setHandheld(true); return ALLOWANCE - roomLeft(); };

const PHONE = { w: 390, h: 844 };
function cameraOf({ w, h }, zoom, x = world.bounds.maxX / 2, y = world.bounds.maxY / 2) {
  const camera = createCamera({ minZoom: 1, maxZoom: 100 });
  camera.resize(w, h);
  camera.zoom = zoom; camera.x = x; camera.y = y;
  return camera;
}
const screen = context();
let drawn = 0; // pictures drawn on the screen
const draw = screen.drawImage;
screen.drawImage = (src) => { draw(src); drawn += 1; };
const partsDrawn = (terrain, camera, own = owners) => { drawn = 0; rest(terrain, camera, own, 1); return drawn; };
/** Frames until the view has rested and everything in it is baked at its size. */
function rest(terrain, camera, own = owners, frames = 40) {
  for (let i = 0; i < frames; i += 1) { clock += 50; terrain.draw(screen, camera, own); }
}
/** Looks at the whole map, a view at a time. */
function tour(terrain, camera, look = () => rest(terrain, camera, owners, 2)) {
  const b = world.bounds;
  let stops = 0;
  for (let y = b.minY; y < b.maxY + camera.viewH / camera.zoom; y += (camera.viewH / camera.zoom) * 0.8) {
    for (let x = b.minX; x < b.maxX + camera.viewW / camera.zoom; x += (camera.viewW / camera.zoom) * 0.8) { camera.x = x; camera.y = y; look(); stops += 1; }
  }
  return stops;
}

test('a canvas is made at whole pixels, at least one, and given back at once', () => {
  const c = makeCanvas(10.2, 0);
  assert.deepEqual([c.width, c.height], [11, 1]);
  c.getContext('2d');
  assert.equal(living, 11);
  assert.equal(counted(), 11);
  freeCanvas(c);
  freeCanvas(c); // twice: counted once
  freeCanvas(undefined); // nothing there: nothing to do
  freeCanvas(Object.assign(new Canvas(40, 30))); // a canvas of the page's own
  assert.deepEqual([living, counted()], [0, 0]);
});

test('a canvas that is refused is not counted, and from then on the page keeps clear of what it was refused at', () => {
  setHandheld(true);
  assert.equal(roomLeft(), ALLOWANCE);
  const held = makeCanvas(5000, 2000);
  assert.ok(contextOf(held));
  assert.equal(roomLeft(), ALLOWANCE - 10e6);
  limit = 12e6;
  const before = refusals();
  const c = makeCanvas(3000, 1000);
  assert.equal(contextOf(c), null);
  assert.deepEqual([c.width, refusals() - before], [0, 1]);
  assert.equal(roomLeft(), -1.5e6, 'it was refused with 10 million held: 8.5 may stay');
  const own = new Canvas(3000, 1000); // a canvas of the page's own keeps its size
  assert.equal(contextOf(own), null);
  assert.deepEqual([own.width, refusals() - before, roomLeft()], [3000, 2, -1.5e6]);
  assert.equal(contextOf(null), null);
  assert.equal(contextOf({}), null, 'no canvas at all (a page without graphics) is no refusal');
  assert.equal(refusals() - before, 2);
  limit = living;
  drawMedallion(own, { color: '#336699' }); // a rival's seal: left out, no error
  assert.equal(refusals() - before, 3);
  assert.equal(getPuffSprite(200, 3), null); // a cloud of a size not seen before
  limit = Infinity;
  assert.ok(getPuffSprite(200, 3).canvas.width > 200);
});

test('a part of the map that is baked again gives its old picture back', () => {
  const terrain = createTerrainCache(world);
  const camera = cameraOf(PHONE, 20);
  rest(terrain, camera);
  const [held, bakes] = [living, terrain.stats().bakes];
  assert.ok(held > 1e6, `${held}`);
  const other = owners.map((o) => (o === 1 ? 2 : o === 2 ? 1 : o)); // the land changes hands: the same pictures in other colours
  rest(terrain, camera, other);
  assert.ok(terrain.stats().bakes > bakes, 'baked again');
  assert.equal(living, held);
  terrain.invalidateAll();
  assert.ok(living < 1e5, `only the sea's scratch canvas is left: ${living}`);
  rest(terrain, camera);
  assert.equal(living, held, 'and everything comes back');
});

test('looking at the whole map holds a bounded number of pictures: 24 million pixels on a phone or tablet, 46 on a desktop', () => {
  // of three views one after the other the first goes when there is room for two
  setHandheld(true);
  const ballast = makeCanvas(5400, 7000); // 10 million are left, a view is 4
  const few = createTerrainCache(world);
  few.setPixelRatio(2);
  const eye = cameraOf(PHONE, 40);
  const go = (f) => { eye.x = world.bounds.maxX * f; const { bakes } = few.stats(); rest(few, eye, owners, 3); return few.stats().bakes - bakes; };
  const first = [0.15, 0.5, 0.85].map(go);
  assert.ok(Math.min(...first) >= 3, `${first} parts in the three views`);
  assert.equal(go(0.5), 0, 'the second view is still there');
  assert.equal(go(0.85), 0, 'and the third');
  const again = go(0.15);
  assert.ok(again > 0 && again < 3, `the first was let go of, as far as it was needed: ${again} parts`);
  freeCanvas(ballast); few.dispose();

  for (const [handheld, budget] of [[true, 24e6], [false, 46e6]]) {
    setHandheld(handheld); peak = 0;
    const terrain = createTerrainCache(world);
    terrain.setPixelRatio(2);
    const camera = cameraOf(PHONE, 40);
    rest(terrain, camera);
    assert.ok(tour(terrain, camera) > 30);
    const total = terrain.stats().bakes * (living / terrain.stats().chunks);
    assert.ok(total > budget * 1.2, `the whole map would be ${total}`);
    assert.ok(living > budget * 0.9 && peak <= budget + 1e5, `held ${living}, at most ${peak} of ${budget}`);
    terrain.invalidateAll();
  }
});

test('on a phone or tablet all pictures together stay within one allowance: the land seen longest ago gives way to them, never the land in view', () => {
  // 48 million pixels for everything on a phone: beside 30 million of other pictures 18 are left for land, beside 45 only what is in view
  for (const [handheld, others, least, most] of [[true, 30e6, 16e6, 18e6], [true, 45e6, 4e6, 5e6], [false, 45e6, 44e6, 46e6]]) {
    setHandheld(handheld);
    const terrain = createTerrainCache(world);
    terrain.setPixelRatio(2);
    const camera = cameraOf(PHONE, 40);
    tour(terrain, camera);
    const ballast = makeCanvas(others / 1000, 1000); // the other caches grow
    contextOf(ballast);
    if (handheld) assert.ok(living - others <= most + 1e5, `at once: ${living - others} of land`);
    tour(terrain, camera);
    camera.x = world.bounds.maxX / 2; camera.y = world.bounds.maxY / 2;
    rest(terrain, camera);
    assert.ok(living - others >= least && living - others <= most + 1e5, `${living - others} of land beside ${others}`);
    peak = 0;
    const { bakes } = terrain.stats();
    rest(terrain, camera);
    assert.equal(terrain.stats().bakes, bakes, 'what is in view is not baked again and again');
    tour(terrain, camera);
    if (others === 30e6) assert.ok(peak <= ALLOWANCE + 1e5, `never more than ${peak}`);
    terrain.invalidateAll(); freeCanvas(ballast);
    // a map that is gone is not asked any more (and not kept alive by the question)
    terrain.dispose();
    tour(terrain, camera);
    const { chunks } = terrain.stats();
    const more = makeCanvas(others / 1000, 1000);
    assert.equal(terrain.stats().chunks, chunks);
    terrain.dispose(); freeCanvas(more);
  }
});

test('a view that zooms out bakes the land that comes in as small as it is seen, and a resting one never bakes a part twice', () => {
  const terrain = createTerrainCache(world);
  terrain.setPixelRatio(2);
  const camera = cameraOf({ w: 768, h: 1024 }, 45); // a battle on a tablet
  rest(terrain, camera);
  assert.equal(terrain.stats().bucket, 90);
  const battle = living;
  camera.zoom = 8; // out to the whole continent; the camera has not come to rest yet
  clock += 16;
  terrain.draw(screen, camera, owners);
  assert.ok(terrain.stats().chunks > 25, `${terrain.stats().chunks} parts in view`);
  assert.ok(living < battle + 6e6, `${living}: at the battle's size the continent would be ${terrain.stats().chunks * 1.35e6}`);
  rest(terrain, camera);
  assert.equal(terrain.stats().bucket, 16, 'at rest everything has the size it is seen in');
  assert.ok(living < 6e6, `${living}`);

  // a zoom at which the size in use is one above the smallest that would do (the steps have some play, so that a small pinch bakes nothing)
  const still = createTerrainCache(world);
  still.setPixelRatio(2);
  const pan = cameraOf(PHONE, 40, 20, 20);
  rest(still, pan);
  assert.equal(still.stats().bucket, 90);
  pan.zoom = 34;
  rest(still, pan);
  assert.equal(still.stats().bucket, 90);
  const before = { ...still.stats() };
  pan.x += 30;
  rest(still, pan);
  const now = still.stats();
  assert.ok(now.chunks > before.chunks);
  assert.equal(now.bakes - before.bakes, now.chunks - before.chunks, 'one bake for each new part');
});

/** One frame of every layer that keeps pictures, as the scenes draw it. Returns how many pictures were drawn. */
function frame(renderer, camera, own = owners, sig = 'a') {
  const everywhere = world.regions.map((r) => r.id); // a glow round each region in view, and fog over it
  clock += 50;
  drawn = 0;
  renderer.beginFrame(camera);
  renderer.terrain.draw(screen, camera, own);
  renderer.arena.drawTerritory(screen, camera, (t) => own[t.region] ?? -1, sig);
  renderer.overlays.drawFrontierPulse(screen, camera, everywhere, clock / 1000);
  for (const st of world.settlements) {
    const t = world.tiles[st.tile];
    const p = camera.worldToScreen(t.x, t.y);
    renderer.sites.drawSite(screen, p.x, p.y, camera.zoom, st.type, own[t.region], 20, clock / 1000, { phase: 1 });
  }
  for (const faction of [0, 1, 2]) drawSquad(screen, 50, 50, 20, faction, camera.zoom, clock / 1000, 1, 0, { phase: 0.3 });
  renderer.arena.drawDim(screen, camera, 0.5);
  renderer.ambient.prewarm(camera.zoom);
  renderer.clouds.draw(screen, camera, everywhere, clock / 1000, clock);
  return drawn;
}

test('whatever a page may hold, no frame ever fails; what does not fit is left out, and comes back when there is room', () => {
  setHandheld(true);
  const own = new Canvas();
  const renderer = createRenderer(own);
  renderer.resize(PHONE.w, PHONE.h, 2);
  renderer.setWorld(world);
  const battle = world.regions.find((r) => r.tier > 0);
  const begin = () => renderer.arena.begin({ regionId: battle.id, holeTiles: battle.tiles.map((i) => world.tiles[i]) });
  begin();
  const at = (f) => cameraOf(PHONE, 40, world.bounds.maxX * f, world.bounds.maxY / 2);
  const frames = (f, n = 6) => { let last = 0; const camera = at(f); for (let i = 0; i < n; i += 1) last = frame(renderer, camera); return last; };
  const places = [0.2, 0.5, 0.8];
  const whole = places.map((f) => frames(f, 40));
  const view = living; // three views of land and everything else
  assert.equal(counted(), living - own.width * own.height, 'every layer makes its canvases where they are counted');

  const seen = [];
  for (const share of [0, 0.02, 0.05, 0.1, 0.2, 0.3, 0.45, 0.6, 0.75]) {
    renderer.dispose();
    clearSpriteCaches();
    setHandheld(true);
    limit = living + view * share; refused = 0;
    begin(); // the battle is opened with no more room than that
    const drew = places.map((f) => frames(f));
    assert.ok(refused > 0, `${share}: something was refused`);
    drew.forEach((n, i) => assert.ok(n <= whole[i], `${share}: ${n} of ${whole[i]}`));
    seen.push(drew.join());
    if (share > 0.7) assert.deepEqual(drew, whole, 'one view and all that belongs to it fits: nothing is missing for long');
  }
  assert.ok(new Set(seen).size > 4, `the more room, the more is drawn: ${seen.join(' | ')}`);

  limit = 0; // land that changes hands while nothing fits keeps its old picture
  const other = owners.map((o) => (o === 1 ? 2 : o === 2 ? 1 : o));
  const terrain = renderer.terrain;
  const last = at(0.8);
  assert.equal(partsDrawn(terrain, last, other), partsDrawn(terrain, last, owners));
  assert.ok(partsDrawn(terrain, last, other) >= 3);
  limit = Infinity;
  setHandheld(true);
  assert.deepEqual(places.map((f) => frames(f, 40)), whole, 'and with room again everything is there');
});

test('one canvas refused while the next one fits: that picture is missing for a frame, never the frame with it', () => {
  const renderer = createRenderer(new Canvas());
  renderer.resize(PHONE.w, PHONE.h, 2);
  renderer.setWorld(world);
  const camera = cameraOf(PHONE, 40);
  const frames = (n) => { let last = 0; for (let i = 0; i < n; i += 1) last = frame(renderer, camera); return last; };
  const whole = frames(40);
  for (const every of [2, 3, 5, 7]) {
    renderer.dispose();
    clearSpriteCaches();
    refused = 0;
    turnsAway = (n) => n % every === 0;
    assert.ok(frames(12) <= whole);
    assert.ok(refused > 12, `every ${every}th: ${refused} were refused`);
    turnsAway = () => false;
    assert.equal(frames(40), whole, 'and with room again everything is there');
  }
  renderer.dispose();
});

test('a page that was refused once keeps clear of that from then on', () => {
  setHandheld(true);
  const renderer = createRenderer(new Canvas());
  renderer.resize(PHONE.w, PHONE.h, 2);
  renderer.setWorld(world);
  const camera = cameraOf(PHONE, 40);
  limit = 18e6; // less than the land alone would hold
  const look = () => { for (let i = 0; i < 2; i += 1) { renderer.beginFrame(camera); rest(renderer.terrain, camera, owners, 1); } };
  assert.ok(tour(renderer.terrain, camera, look) > 30);
  assert.ok(refused > 0 && refused < 4, `refused ${refused} times`);
  const before = refused;
  tour(renderer.terrain, camera, look);
  assert.equal(refused, before);
  assert.ok(renderer.terrain.stats().megapixels > 10, 'and it still keeps what it may');
});

test('a part of the land whose sea could not be painted is left out whole', () => {
  const terrain = createTerrainCache(world);
  terrain.setPixelRatio(2);
  const camera = cameraOf(PHONE, 40);
  rest(terrain, camera, owners, 1);
  const part = [...all].find((c) => c.width > 900).width * [...all].find((c) => c.width > 900).height;
  terrain.dispose();
  assert.equal(living, 0);
  limit = part + 500; // the first part fits, the sea's little scratch canvas beside it does not
  assert.equal(partsDrawn(terrain, camera), 0);
  assert.ok(refused > 0);
  const missing = terrain.stats().holes;
  assert.ok(missing >= 3);
  assert.deepEqual([living, counted()], [0, 0]);
  limit = Infinity;
  assert.equal(partsDrawn(terrain, camera), missing);
  assert.equal(terrain.stats().holes, 0);
});

test('under the boot splash the land comes a part at a time, and the parts that still wait are counted as missing', () => {
  const terrain = createTerrainCache(world);
  const camera = cameraOf(PHONE, 10);
  const missing = [];
  tick = 1;
  while (missing.at(-1) !== 0 && missing.length < 60) { terrain.draw(screen, camera, owners, undefined, { newBakeMs: 0.5 }); missing.push(terrain.stats().holes); }
  tick = 0;
  assert.ok(missing.length > 6, `${missing}`);
  assert.deepEqual(missing, missing.map((_, i) => missing.length - 1 - i));
  assert.equal(terrain.stats().chunks, missing.length);
});

test('after a refusal everything that is not in view goes, and all that is in view stays', () => {
  const own = new Canvas();
  const renderer = createRenderer(own);
  renderer.resize(PHONE.w, PHONE.h, 2);
  renderer.setWorld(world);
  const camera = cameraOf(PHONE, 40);
  tour(renderer.terrain, camera);
  camera.x = world.bounds.maxX / 2; camera.y = world.bounds.maxY / 2;
  rest(renderer.terrain, camera);
  const parts = partsDrawn(renderer.terrain, camera);
  assert.ok(renderer.terrain.stats().chunks > parts * 2, 'more land is kept than is in view');
  frame(renderer, camera);
  renderer.clouds.dispose(); // the fog's own buffer is in view: it is as large as the screen
  limit = living;
  renderer.sites.drawSite(screen, 100, 100, 60, 'keep', 7, 20, 1, { phase: 0 });
  assert.ok(refused > 0);
  assert.ok(renderer.terrain.stats().chunks > parts * 2, 'nothing is taken away in the middle of a frame');
  const bakes = renderer.terrain.stats().bakes;
  renderer.beginFrame(camera);
  assert.equal(renderer.terrain.stats().chunks, parts);
  assert.ok(living - own.width * own.height - renderer.terrain.stats().megapixels * 1e6 < 1e4, 'glows, settlements, squads, clouds and the living map gave everything back');
  assert.equal(partsDrawn(renderer.terrain, camera), parts);
  assert.equal(renderer.terrain.stats().bakes, bakes, 'the land in view was not baked again');
  drawn = 0;
  renderer.sites.drawSite(screen, 100, 100, 60, 'keep', 7, 20, 1, { phase: 0 });
  assert.ok(drawn >= 2, 'the settlement and its flag');
  // once is enough: the next frames leave everything alone
  const now = living;
  renderer.beginFrame(camera);
  assert.equal(living, now);
});

test('the glow round the regions in reach: one picture each, those out of sight go, and none is left behind', () => {
  const overlays = createOverlays(world);
  const ids = world.regions.map((r) => r.id);
  const camera = cameraOf(PHONE, 10);
  const frames = (n = 30) => { for (let i = 0; i < n; i += 1) overlays.drawFrontierPulse(screen, camera, ids, i / 10); };
  frames();
  camera.zoom = 24; frames();
  const near = living;
  camera.zoom = 10; frames();
  camera.zoom = 24; frames();
  assert.ok(near > 0);
  assert.equal(living, near, 'other sizes were given back');
  const look = (handheld) => {
    setHandheld(handheld);
    let most = 0;
    for (const r of world.regions) { camera.x = r.centroid?.x ?? r.bbox.minX; camera.y = r.centroid?.y ?? r.bbox.minY; frames(3); most = Math.max(most, living); }
    return most;
  };
  const desktop = look(false);
  assert.ok(look(true) < desktop * 0.75, `a phone keeps fewer: ${look(true)} of ${desktop}`);
  overlays.setPixelRatio(2);
  assert.equal(living, 0);
  frames();
  overlays.dispose();
  assert.equal(living, 0);
});

test('a battle’s own layers: two sizes never live side by side, and nothing is left when it ends', () => {
  const arena = createArenaLayer(world);
  assert.throws(() => arena.begin({ regionId: 1, holeTiles: [undefined] }), TypeError, 'a saved battle whose land is broken is refused when it is opened, not in every frame');
  arena.end();
  const [one, two] = world.regions.filter((r) => r.tier > 0);
  const begin = (r) => arena.begin({ regionId: r.id, holeTiles: r.tiles.map((i) => world.tiles[i]) });
  const camera = cameraOf(PHONE, 20);
  const draw = (sig) => { arena.drawTerritory(screen, camera, () => 0, sig); arena.drawDim(screen, camera, 0.5); };
  begin(one); draw('a');
  const small = living;
  camera.zoom = 60; draw('a'); draw('b');
  assert.ok(living > small);
  camera.zoom = 20; draw('b');
  assert.equal(living, small);
  begin(two); arena.end(); // another battle is looked at, and left
  assert.equal(living, 0);
  draw('c'); // nothing to draw, and nothing drawn from what was given back
  begin(one); draw('a');
  arena.setPixelRatio(2); draw('a');
  arena.end();
  assert.equal(living, 0);
});

test('squads in a pinch: their flags are baked at a few sizes, none smaller than it is drawn, and all bakes together stay bounded', () => {
  const sizes = new Set();
  for (let v = 1; v < 160; v += 0.5) {
    assert.ok(rung(v) >= v || v < 4, `${v} -> ${rung(v)}`);
    assert.ok(rung(v) <= Math.max(5, v * 1.2 + 1), `${v} -> ${rung(v)}: not much larger either`);
    sizes.add(rung(v));
  }
  assert.ok(sizes.size < 25, `${sizes.size}`);

  const pinch = () => {
    for (let round = 0; round < 3; round += 1) {
      for (let s = 20; s < 60; s += 0.25) for (const faction of [0, 1, 2, 3]) drawSquad(screen, 50, 50, 20 + Math.round(s * 7), faction, s, 1.5, 1, 0, { phase: 0.3 });
    }
  };
  pinch();
  assert.ok(peak < 24.5e6, `a desktop: ${peak}`);
  made = 0;
  pinch();
  assert.equal(made, 0, 'and the next pinch finds all of them');
  clearSpriteCaches();
  assert.ok(living < 100, `${living}: the 4 x 4 canvas that measures words stays`);
  peak = 0;
  setHandheld(true);
  pinch();
  assert.ok(peak > 2e6 && peak < 6.7e6, `a phone: ${peak}, two caches of 3 million and the bake that pushes the oldest out`);
});

test('a bake that is refused is drawn live, and the oldest bake goes first', () => {
  setHandheld(true);
  const square = (px) => () => ({ w: px, h: px, ox: 0, oy: 0 });
  const first = bake('first', 1, square(1000), () => {});
  for (let i = 0; i < 2; i += 1) bake(`next${i}`, 1, square(1000), () => {});
  assert.equal(first.canvas.width, 1000);
  assert.equal(bake('first', 1, square(1000), () => { throw new Error('baked again'); }), first);
  bake('last', 1, square(1000), () => {});
  assert.equal(first.canvas.width, 0, 'given back');
  assert.equal(living, 3e6);
  const huge = bake('huge', 1, square(3000), () => {});
  assert.equal(huge.canvas.width, 3000, 'one that is larger than the whole cache is still drawn');
  limit = living;
  assert.equal(bake('refused', 1, square(10), () => {}), null);
  assert.equal(bannerStrip('refused', 30, () => {}), null);
  drawSquad(screen, 50, 50, 20, 0, 31, 1.5, 1, 0, { phase: 0.3 }); // and a squad still marches
  assert.equal(quant(31.3), 31.5);
});

test('settlements and flags: a phone or tablet lets go of the sizes it drew longest ago, a desktop keeps them', () => {
  const types = ['hamlet', 'village', 'town', 'fort', 'tower', 'keep', 'camp', 'harbour'];
  const visit = (sites, zooms) => {
    for (const s of zooms) for (const type of types) for (const faction of [0, 1, 2, 3, 4]) sites.drawSite(screen, 100, 100, s, type, faction, 20, 1.2, { phase: 0.4, hideBadge: true });
  };
  const zooms = [8, 11, 16, 22, 32, 45, 60];
  const desktop = createSiteSpriteCache();
  desktop.setPixelRatio(2);
  visit(desktop, zooms);
  const all = living;
  made = 0;
  visit(desktop, zooms);
  assert.equal(made, 0, 'nothing baked twice');
  desktop.dispose();
  assert.equal(living, 0);

  setHandheld(true);
  const phone = createSiteSpriteCache();
  phone.setPixelRatio(2);
  peak = 0;
  visit(phone, [45]); const last = living; phone.dispose();
  visit(phone, [60]); const largest = living; phone.dispose();
  visit(phone, zooms);
  assert.ok(all > 9e6, `${all}`);
  assert.ok(living <= Math.max(6e6, last + largest), `${living} of ${all}`);
  // a War Camp that drops in is drawn at other sizes beside the settlements: the two sizes in use stay
  made = 0;
  for (let i = 0; i < 5; i += 1) visit(phone, [45, 60]);
  assert.equal(made, 0);
  visit(phone, zooms); // and the sizes that went come back
  for (const change of [() => setBannerStyle('ember'), () => setPalette('deutan', world), () => setBannerStyle('plain'), () => setPalette('default', world)]) {
    made = 0; // the realm's flag, or every faction's colour: all is baked again, and nothing of the old is left
    change();
    visit(phone, [60]);
    assert.equal(made, types.length * 5 + 5);
    visit(phone, [60]);
    assert.equal(made, types.length * 5 + 5);
  }
  phone.dispose();
  assert.equal(living, 0);
  visit(phone, [8, 11, 16, 22]); // far below what a phone may keep
  made = 0;
  visit(phone, [8, 11, 16, 22]);
  assert.equal(made, 0, 'what went is not counted any more');
});

test('the fog keeps one buffer, as large as the view needs it', () => {
  const clouds = createCloudLayer(world);
  const hidden = world.regions.map((r) => r.id);
  const fog = (w, h) => { clouds.draw(screen, cameraOf({ w, h }, 12), hidden, 1, clock += 500); clearPuffSprites(); return living; };
  const upright = fog(390, 844);
  assert.ok(upright > 5e4);
  assert.ok(fog(1024, 768) > upright);
  assert.equal(fog(390, 844), upright);
  clouds.dispose();
  assert.equal(living, 0);
  assert.equal(fog(390, 844), upright, 'and it comes back');
});

test('the little things of the living map give theirs back', () => {
  const sprites = createSpriteCache();
  sprites.prewarm(1);
  sprites.prewarm(2);
  assert.ok(living > 1e5 && sprites.count() > 50, `${living} in ${sprites.count()}`);
  sprites.clear();
  assert.deepEqual([living, sprites.count()], [0, 0]);
  // each of them refused, or a part of it: nothing, never an error
  const makers = [() => sprites.cart(0, 0), () => sprites.sails(0), () => sprites.boat(0, 1), () => sprites.plume(0, 1, true), () => sprites.puff('dust', 2)];
  for (const make of makers) {
    for (limit = 0; limit < 90e3; limit += 1000) { const sprite = make(); assert.ok(sprite === null || sprite.canvas.width > 0); sprites.clear(); }
    limit = Infinity;
    const first = asked;
    assert.ok(make().canvas.width > 0);
    const parts = asked - first; // a wisp of smoke is painted from eight puffs
    sprites.clear();
    for (let k = 1; k <= parts; k += 1) { // one of them refused, and the others fit
      const last = asked + k;
      turnsAway = (n) => n === last;
      assert.equal(make(), null, `${k} of ${parts}`);
      assert.ok(make().canvas.width > 0, 'asked for again, it is there');
      sprites.clear();
    }
    turnsAway = () => false;
  }
});

test('another continent, or the picture of the map saved: nothing baked for it stays behind, and no picture has a hole in it', async () => {
  const own = new Canvas();
  const renderer = createRenderer(own);
  renderer.resize(390, 844, 2);
  const look = (w) => {
    renderer.setWorld(w);
    const camera = cameraOf(PHONE, 20);
    renderer.beginFrame(camera);
    renderer.terrain.draw(screen, camera, owners);
    renderer.overlays.drawFrontierPulse(screen, camera, [1, 2, 3], 0);
    const r = w.regions[1];
    renderer.arena.begin({ regionId: 1, holeTiles: r.tiles.map((i) => w.tiles[i]) });
    renderer.arena.drawTerritory(screen, camera, () => 0, 'a');
    renderer.sites.drawSite(screen, 100, 100, 60, 'keep', 1, 20, 1, { phase: 0, hideBadge: true });
    renderer.ambient.prewarm(20);
    renderer.clouds.draw(screen, camera, [1, 2, 3], 1, clock);
  };
  look(world);
  const once = living;
  for (let i = 0; i < 4; i += 1) look(world);
  assert.ok(Math.abs(living - once) < 2e5, `${living} after five continents, ${once} after one`);
  renderer.dispose();
  clearPuffSprites(); // of the whole page
  assert.equal(living, own.width * own.height, 'its own canvas');

  freeCanvas(own); peak = 0;
  let link = null;
  globalThis.document = {
    createElement: (kind) => (kind === 'canvas' ? new Canvas() : (link = { click() { this.clicked = true; }, remove() {}, style: {} })),
    body: { appendChild() {} },
  };
  const { createObjectURL, revokeObjectURL } = URL;
  Object.assign(URL, { createObjectURL: () => 'blob:map', revokeObjectURL() {} });
  Canvas.prototype.toBlob = function toBlob(cb) { assert.ok(this.width > 1000 && this.height > 500, 'the picture is still there when it is written'); cb({}); };
  const state = createGame(7, world, 0);
  const picture = renderWorldImage({ world, state, width: 300, scale: 2 });
  assert.ok(picture.width === 600 && living - picture.width * picture.height < 2e5, `${living} for a picture of ${picture.width * picture.height}`);
  const picture0 = picture.width * picture.height + 5e5;
  freeCanvas(picture);
  const left = () => { clearSpriteCaches(); return living; }; // the names of the regions are baked in a cache of the whole page
  const before = left();
  peak = 0;
  assert.equal((await saveTapestry(state, world, 0)).ok, true);
  const needed = peak - before;
  assert.ok(link.clicked && needed > 2e6, `a download of ${needed}`);
  assert.equal(left(), before, 'nothing is left of it');
  limit = living + picture0;
  assert.throws(() => renderWorldImage({ world, state, width: 300, scale: 2 }), /No room/, 'its land did not fit beside it');
  assert.equal(left(), before);
  // no room for all of it: no picture at all rather than one with holes, nothing stays behind, and the next try finds what it needs
  for (const share of [0, 0.3, 0.6, 0.9]) {
    link.clicked = false;
    limit = before + needed * share;
    assert.deepEqual([(await saveTapestry(state, world, 0)).ok, link.clicked, left()], [false, false, before], `${share}`);
  }
  limit = before + needed * 1.2;
  assert.deepEqual([(await saveTapestry(state, world, 0)).ok, link.clicked, left()], [true, true, before]);
  delete globalThis.document;
  Object.assign(URL, { createObjectURL, revokeObjectURL });
});

/** The browser's graphics process was restarted: nothing is left of what was painted. */
function lose(told) {
  for (const c of all) {
    c.lost = c.width > 0;
    if (told) for (const kind of ['contextlost', 'contextrestored']) c.dispatchEvent(new Event(kind));
  }
}

test('a browser that lost what was painted on the canvases: everything is painted again, whether the browser says so or not', () => {
  for (const told of [true, false]) {
    const own = new Canvas();
    if (told) own.oncontextlost = null; // the browser knows the event
    const renderer = createRenderer(own);
    renderer.resize(PHONE.w, PHONE.h, 2);
    renderer.setWorld(world);
    const battle = world.regions.find((r) => r.tier > 0);
    renderer.arena.begin({ regionId: battle.id, holeTiles: battle.tiles.map((i) => world.tiles[i]) });
    const camera = cameraOf(PHONE, 40);
    const frames = (n) => { let last = 0; for (let i = 0; i < n; i += 1) last = frame(renderer, camera); return last; };
    const whole = frames(150);
    const held = living;
    const parts = partsDrawn(renderer.terrain, camera);
    const { bakes } = renderer.terrain.stats();
    const before = losses();
    made = 0;
    assert.equal(frames(300), whole); // 15 seconds in which nothing happens
    assert.deepEqual([renderer.terrain.stats().bakes, living, losses(), lostDrawn], [bakes, held, before, 0], 'nothing was lost: nothing is painted again');
    assert.equal(made, told ? 0 : 3, 'a browser that says it is not asked');

    lose(told);
    if (!told) {
      frames(60); // three seconds
      assert.ok(lostDrawn > 20, `${lostDrawn} blank pictures were drawn (or this test sees nothing)`);
      frames(41); // the next look is due after five
    }
    lostDrawn = 0;
    assert.equal(frame(renderer, camera), whole, 'the next frame is as whole as the one before the loss');
    assert.equal(lostDrawn, 0);
    assert.equal(renderer.terrain.stats().bakes, bakes + parts, 'each part of the land in view was baked once');
    assert.deepEqual([...all].filter((c) => c.lost && c.width > 4 && c !== own), [], 'nothing blank is kept anywhere (the canvas of 4 by 4 only measures words)');
    frames(150);
    assert.deepEqual([renderer.terrain.stats().bakes, living, lostDrawn], [bakes + parts, held, 0]);

    // the machine slept, and the pictures went without a word: the first frame knows
    for (const ms of [6000, -3.6e6]) { // (or its clock was set back an hour)
      lose(false);
      asleep += ms;
      assert.equal(frame(renderer, camera), whole);
      assert.equal(lostDrawn, 0);
    }
    // what was given back has nothing to lose, and its events come late
    const now = losses();
    for (const c of all) if (!(c.width > 0)) c.dispatchEvent(new Event('contextrestored'));
    assert.equal(losses(), now);
    renderer.dispose(); freeCanvas(own);
  }
  const bare = createRenderer(new Canvas()); // no continent yet
  lose(true);
  clock += 6000;
  bare.beginFrame(cameraOf(PHONE, 40));
});

test('a rival’s seal that was refused, or lost, is painted as soon as it can be, and otherwise once', () => {
  let medal = null;
  class El extends Canvas { style = { setProperty() {} }; dataset = {}; classList = { add() {}, toggle() {} }; setAttribute() {} appendChild() {} }
  globalThis.Node = El;
  globalThis.document = { createElement: (tag) => { const e = new El(); if (tag === 'canvas') medal = e; return e; }, createTextNode: () => new El() };
  try {
    const banner = createLeaderBanner();
    const speak = (color) => banner.update({ name: 'Gashrok', line: 'You are loud.', faction: { color, emblem: 'sun' }, durationMs: 0 });
    medal.lost = true; // blank
    limit = living;
    speak('#aa5511');
    assert.deepEqual([medal.lost, refused], [true, 1]);
    limit = Infinity;
    banner.reflow();
    assert.equal(medal.lost, false);
    lose(true);
    banner.reflow();
    assert.equal(medal.lost, false);
    medal.lost = true;
    banner.reflow(); speak('#aa5511');
    assert.equal(medal.lost, true, 'nothing changed: not painted again in every frame');
    speak('#1155aa');
    assert.equal(medal.lost, false, 'another rival has another seal');
  } finally { delete globalThis.document; delete globalThis.Node; }
});

test('a look at the pictures: land may give way to it, it may be refused, and a page that may not read its canvases learns nothing from it', () => {
  setHandheld(true);
  const renderer = createRenderer(new Canvas());
  renderer.resize(PHONE.w, PHONE.h, 2);
  renderer.setWorld(world);
  const camera = cameraOf(PHONE, 40);
  const ballast = makeCanvas(ALLOWANCE / 1000 - 12e3, 1000); // 12 million pixels are left for the land
  tour(renderer.terrain, camera);
  const { chunks, bakes } = renderer.terrain.stats();
  const fill = makeCanvas(roomLeft() / 100 - 1, 100);
  assert.ok(roomLeft() < 9e4 && renderer.terrain.stats().chunks === chunks, `${roomLeft()} left, not enough for the canvas of a look`);
  const look = () => { const before = losses(); clock += 6000; renderer.beginFrame(camera); return losses() - before; };
  assert.equal(look(), 0);
  assert.ok(renderer.terrain.stats().chunks < chunks, 'the land seen longest ago made room for it');
  for (const c of [ballast, fill]) freeCanvas(c);
  readable = false;
  try { assert.equal(look(), 0); } finally { readable = true; }
  assert.equal(renderer.terrain.stats().bakes, bakes, 'nothing was baked again');
  limit = living;
  assert.equal(look(), 0);
  assert.ok(refused > 0);
  limit = Infinity;
  camera.x = world.bounds.maxX / 2; camera.y = world.bounds.maxY / 2;
  rest(renderer.terrain, camera);
  const parts = renderer.terrain.pictures();
  assert.ok(parts.length > 3);
  parts.at(-1).lost = true;
  assert.equal(look(), 1, 'a single lost part is enough');

  // lost while the page is full: what is not in view makes room, and the same frame looks and paints them again
  const lostWhileFull = (holds) => {
    for (const p of renderer.terrain.pictures()) p.lost = true;
    limit = living; refused = 0;
    assert.equal(look(), 1, `the look is not put off for another five seconds (${holds})`);
    assert.equal(refused, 1);
    limit = Infinity;
    setHandheld(true);
    rest(renderer.terrain, camera);
  };
  renderer.beginFrame(camera); rest(renderer.terrain, camera);
  const near = renderer.terrain.pictures().length;
  tour(renderer.terrain, camera);
  camera.x = world.bounds.maxX / 2; camera.y = world.bounds.maxY / 2;
  rest(renderer.terrain, camera);
  assert.ok(renderer.terrain.pictures().length > near, 'more land is kept than is in view');
  lostWhileFull('land out of view held the room');
  assert.equal(renderer.terrain.pictures().length, near);
  const bare = living;
  frame(renderer, camera);
  assert.ok(living - bare > 2e5, `${living - bare}`);
  lostWhileFull('glows and settlements did');
  // and when what is in view fills the page by itself, it asks twice and then waits for its next turn
  renderer.beginFrame(camera);
  limit = living; refused = 0;
  assert.equal(look(), 0);
  const twice = refused;
  for (let i = 0; i < 5; i += 1) { clock += 16; renderer.beginFrame(camera); }
  assert.deepEqual([twice, refused], [2, 2]);
  renderer.dispose();
});
