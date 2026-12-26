// A low, wide screen: a phone held sideways, or a desktop window at 200 % zoom (DESIGN §7.5, docs/PLAN-PHASE17.md 17Q). The stylesheet and the JavaScript must
// agree on what one is, and what JavaScript places must keep to the edges the interface has there. The real-browser half is tools/sidewaysChecks.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { LOW_SCREEN, isLowScreen, NARROW_SCREEN, isNarrowScreen } from '../ui/screen.js';
import { freeRect, frameInRect, openCameraLimits, realmFraming, regionLabelAnchors, HEX_MARGIN } from '../scenes/worldLayers.js';
import { placeHint } from '../ui/coach.js';
import { createCamera } from '../render/camera.js';
import { generateWorld } from '../world/generate.js';
import { createGame } from '../meta/state.js';
import { tutorialRegionId } from '../meta/intel.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const STYLES = ['../app/app.css', ...['../styles/', '../styles/components/'].flatMap((dir) => readdirSync(new URL(dir, import.meta.url)).filter((f) => f.endsWith('.css')).map((f) => dir + f))];
/** What phones really give a page when they are held sideways (the browser's own bars take the rest), and a desktop window at 200 % zoom. */
const SIDEWAYS = [[844, 340], [812, 325], [740, 310], [667, 331], [640, 280], [592, 280], [568, 232], [720, 450]];

test('the stylesheet and the JavaScript agree on what a low screen is', () => {
  const css = read('../styles/components/lowscreen.css');
  const bounds = [...css.matchAll(/@media ([^{]+) \{/g)].map((m) => m[1]);
  assert.deepEqual(bounds, [LOW_SCREEN.maxHeight, LOW_SCREEN.smallHeight].map((h) => `(max-height: ${h}px) and (min-width: ${LOW_SCREEN.minWidth}px)`));
  for (const [w, h] of SIDEWAYS) assert.equal(isLowScreen(w, h), true, `${w}x${h}`);
  for (const [w, h] of [[390, 844], [360, 640], [768, 1024], [1280, 720], [1440, 900], [390, 340]]) assert.equal(isLowScreen(w, h), false, `${w}x${h}`); // 390x340: an upright phone with its keyboard up
});

test('the stylesheet and the JavaScript agree on what a narrow screen is, and its panels start under the two rows its gold bar has there (17S)', () => {
  const css = read('../styles/components/narrowscreen.css');
  assert.deepEqual([...css.matchAll(/@media ([^{]+) \{/g)].map((m) => m[1]), [`(max-width: ${NARROW_SCREEN.maxWidth}px)`, '(max-width: 319px)']);
  for (const w of [280, 320, 344, 359]) assert.equal(isNarrowScreen(w), true, `${w}`);
  for (const w of [360, 390, 540, 768, 1280]) assert.equal(isNarrowScreen(w), false, `${w}`);
  const panels = +css.match(/\.generals, \.realm, \.regions \{ top: (\d+)px/)[1];
  for (const [w, h] of [[280, 653], [320, 568], [344, 882]]) {
    const free = freeRect(w, h);
    assert.ok(panels >= 100 && free.y0 >= panels - 4 && free.y0 <= panels + 8, `${w}x${h}: the map begins at ${free.y0}, the panels at ${panels}`); // the bar ends at 94 to 100 px, by the text size
  }
  assert.equal(freeRect(360, 640).y0, 72, 'one row from 360 px on');
});

test('the rules of a low and of a narrow screen come after every component they change, and before the one that only raises touch targets', () => {
  const order = [...read('../styles/main.css').matchAll(/@import url\('\.\/(?:components\/)?([\w-]+)\.css'\)/g)].map((m) => m[1]);
  assert.deepEqual(order.slice(-3), ['lowscreen', 'narrowscreen', 'a11y']);
});

test('nothing is sized by vh: on an iPhone that is the height without the browser\'s bars; a panel ran on beneath them, and the region card came up over the battles', () => {
  const free = { '../styles/components/crown.css': /\b11vh\b/g, '../styles/components/title.css': /font-size:[^;]*/g }; // the ending's two bars, the logo's letters
  const found = STYLES.flatMap((f) => (read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(free[f] || '', '').match(/[\d.]+vh\b/g) || []).map((v) => `${f}: ${v}`));
  assert.deepEqual(found, []);
});

test('the map\'s free part of a low screen is left of the region card, under the HUD, and clear of a notch', () => {
  const [, px, pct] = read('../styles/components/lowscreen.css').match(/--low-side: min\((\d+)px, (\d+)%\)/); // the card's column, as the stylesheet has it
  const side = { px: +px, pct: +pct };
  for (const [w, h] of SIDEWAYS) {
    for (const notch of [0, 47]) {
      const where = `${w}x${h}, notch ${notch}`;
      const left = notch;
      const right = w - notch;
      const card = Math.min(side.px, ((right - left) * side.pct) / 100);
      const beside = freeRect(w, h, { left, right });
      assert.ok(beside.x0 >= left + 8 && beside.x1 <= right - card - 8, `beside the card: ${where} ${JSON.stringify(beside)}`);
      assert.ok(beside.x1 - beside.x0 >= 180, `room for a region: ${where}`);
      const whole = freeRect(w, h, { left, right, reserveCard: false });
      assert.ok(whole.x0 >= left + 8 && whole.x1 <= right - 8 && whole.x1 > beside.x1, `without the card: ${where}`);
      for (const r of [beside, whole]) assert.ok(r.y0 >= 60 && r.y1 <= h && r.y1 - r.y0 >= h - 90, `under the flat HUD, nearly all the height: ${where} ${JSON.stringify(r)}`);
    }
  }
  assert.deepEqual(freeRect(844, 340), freeRect(844, 340, { left: 0, right: 844 }), 'no notch: the whole width');
});

test('a hint keeps off a notch: the bubble stays between the edges the interface keeps to', () => {
  const edges = { l: 47, r: 797 };
  const v = { w: 844, h: 340, ...edges };
  let placed = 0;
  for (let x = edges.l; x <= edges.r - 44; x += 29) {
    for (let y = 8; y <= 288; y += 28) {
      for (const b of [{ w: 280, h: 58 }, { w: 190, h: 84 }]) {
        const p = placeHint(b, { x, y, w: 44, h: 44 }, v);
        if (!p) continue;
        placed += 1;
        assert.ok(p.x >= edges.l + 7.5 && p.x + b.w <= edges.r - 7.5, `a target at ${x},${y}: ${JSON.stringify(p)}`);
      }
    }
  }
  assert.ok(placed > 400, `${placed} placed`);
  // hard against the notch the bubble stands beside the button, not in the notch
  const gear = placeHint({ w: 280, h: 58 }, { x: 750, y: 10, w: 44, h: 44 }, v);
  assert.ok(gear && gear.x + 280 <= edges.r - 7.5, JSON.stringify(gear));
});

test('a new realm opens with the region its first hint is about in view', () => {
  for (const seed of [4, 7, 11, 12, 13]) { // worlds where another region lies nearer: the view stopped there, and the hinted one lay under the HUD
    const world = generateWorld(seed);
    const state = createGame(seed, world, 1);
    const id = tutorialRegionId(state, world);
    const label = regionLabelAnchors(world)[id];
    const box = world.regions[id].bbox;
    for (const [w, h] of [...SIDEWAYS.filter(([, sh]) => sh >= 280), [390, 844], [768, 1024], [1280, 720]]) {
      const phone = w < 768; // main.js isPhone
      const camera = createCamera({ minZoom: 0.05, maxZoom: 200 });
      camera.resize(w, h);
      openCameraLimits(camera);
      const rect = freeRect(w, h);
      const opts = { padding: phone ? 18 : 30, maxZoom: phone ? 22 : 32 }; // world.js realmTarget
      Object.assign(camera, frameInRect(camera, realmFraming(state, world, camera, rect, { minReadable: phone ? 12 : 19, first: id, ...opts }), rect, opts));
      const at = camera.worldToScreen(label.x, label.y);
      const p = camera.worldToScreen(box.minX - HEX_MARGIN, box.minY - HEX_MARGIN);
      const q = camera.worldToScreen(box.maxX + HEX_MARGIN, box.maxY + HEX_MARGIN);
      const free = freeRect(w, h, { reserveCard: false });
      const seen = Math.max(0, Math.min(q.x, free.x1) - Math.max(p.x, free.x0)) * Math.max(0, Math.min(q.y, free.y1) - Math.max(p.y, free.y0)) / ((q.x - p.x) * (q.y - p.y));
      assert.ok(at.x > free.x0 && at.x < free.x1 && at.y > free.y0 && at.y < free.y1 && seen >= 0.7, `seed ${seed}, ${w}x${h}: its name at ${Math.round(at.x)},${Math.round(at.y)}, ${Math.round(100 * seen)} % of it in view`);
    }
  }
});
