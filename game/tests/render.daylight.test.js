// The light of the day (PLAN-PHASE25 25A): what the map looks like at an hour, that colour still says whose land it is, and what is drawn. In the browser: tools/daylightChecks.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAYLIGHT } from '../config/daylight.js';
import { generateWorld } from '../world/generate.js';
import { FACTIONS } from '../config/world.js';
import { dist } from '../core/colorDistance.js';
import { lightAt, createDaylight } from '../render/daylight.js';

const QUARTERS = Array.from({ length: 96 }, (_, i) => i / 4);

test('the day is as painted, the night has lit settlements, and the hours run into one another', () => {
  for (const h of [9, 12, 16]) assert.deepEqual(lightAt(h), { tint: [255, 255, 255], lamps: 0 }, `${h} h`);
  for (const h of [22.5, 0, 3]) assert.equal(lightAt(h).lamps, 1, `${h} h`);
  assert.ok(lightAt(23).tint[2] > lightAt(23).tint[0], 'the night is blue');
  assert.ok(lightAt(18.5).tint[0] > lightAt(18.5).tint[2], 'the evening is warm');
  assert.deepEqual(lightAt(24), lightAt(0));
  assert.deepEqual(lightAt(-5), lightAt(19));
  assert.deepEqual(lightAt(42.5), lightAt(18.5));
  assert.equal(DAYLIGHT.hours[0].at, 0);
  assert.equal(DAYLIGHT.hours.at(-1).at, 24);
  DAYLIGHT.hours.forEach((x, i, all) => assert.ok(i === 0 || x.at > all[i - 1].at, 'in order'));
  // nobody sees it jump: the clock is read every DAYLIGHT.lookEveryMs, and by then a colour has moved by one step of 256 at the most, and a light by half a hundredth
  for (let h = 0; h < 24; h += DAYLIGHT.lookEveryMs / 3.6e6) {
    const [a, b] = [lightAt(h), lightAt(h + DAYLIGHT.lookEveryMs / 3.6e6)];
    a.tint.forEach((c, i) => assert.ok(Math.abs(c - b.tint[i]) <= 1, `${h} h`));
    assert.ok(Math.abs(a.lamps - b.lamps) < 0.005, `${h} h`);
  }
});

test('at every hour colour still says whose land it is', () => {
  const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  for (const h of QUARTERS) {
    const { tint } = lightAt(h);
    const seen = FACTIONS.map((f) => `#${rgb(f.color).map((v, i) => Math.round((v * tint[i]) / 255).toString(16).padStart(2, '0')).join('')}`);
    for (let i = 0; i < seen.length; i++) {
      for (let j = i + 1; j < seen.length; j++) {
        const d = dist(seen[i], seen[j], 'normal');
        assert.ok(d >= (i === 0 ? 18 : 15), `${h} h: ${FACTIONS[i].name} and ${FACTIONS[j].name} only ${d.toFixed(1)} apart`); // (the player's own land, and the game's bar: ui.a11y.test.js)
      }
    }
  }
});

test('every kind of settlement on the map has its light', () => {
  const kinds = new Set([[1], [7], [11], [3, { archipelago: true, dynasty: 3 }]].flatMap((w) => generateWorld(...w).settlements.map((x) => x.type)));
  assert.ok(kinds.size >= 5);
  for (const type of kinds) assert.ok(DAYLIGHT.reach[type] > 0, type);
});

/** A context that writes down what is drawn, with the state it is drawn in. */
function paper() {
  const calls = [];
  const state = { globalCompositeOperation: 'source-over', globalAlpha: 1, fillStyle: '' };
  const kept = [];
  const ctx = {
    save() { kept.push({ ...state }); }, restore() { Object.assign(state, kept.pop()); },
    fillRect(...at) { calls.push({ what: 'rect', at, ...state }); },
    drawImage(img, ...at) { calls.push({ what: 'light', at, ...state }); },
    createRadialGradient: () => ({ addColorStop() {} }),
  };
  for (const k of Object.keys(state)) Object.defineProperty(ctx, k, { get: () => state[k], set: (v) => { state[k] = v; } });
  return { ctx, calls, state };
}
const camera = { viewW: 400, viewH: 800, zoom: 20, visibleBounds: () => ({ minX: -10, maxX: 10, minY: -10, maxY: 10 }), worldToScreen: (x, y) => ({ x: 200 + x * 20, y: 400 + y * 20 }) };
const site = (i, type, x, y, region = 0) => ({ s: { type }, tile: { i, x, y, region, terrain: 'grass', land: true } });
globalThis.OffscreenCanvas = class { constructor(w, h) { Object.assign(this, { width: w, height: h }); } getContext() { return paper().ctx; } };

test('by day nothing is drawn; at night one wash, then a light at every settlement that is seen', () => {
  const day = createDaylight();
  const sites = [site(1, 'keep', 0, 0), site(2, 'village', 3, 1), site(3, 'village', 5, 5, 7), site(4, 'village', 40, 0)];
  const a = paper();
  day.draw(a.ctx, camera, { sites, visible: (r) => r !== 7, t: 1 });
  assert.deepEqual(a.calls, [], 'noon until somebody says otherwise');
  day.setHour(23);
  const b = paper();
  day.draw(b.ctx, camera, { sites, visible: (r) => r !== 7, t: 1 });
  const [wash, ...lights] = b.calls;
  assert.equal(wash.what, 'rect');
  assert.equal(wash.globalCompositeOperation, 'multiply');
  assert.equal(wash.fillStyle, `rgb(${lightAt(23).tint.join(',')})`);
  assert.ok(wash.at[0] < 0 && wash.at[1] < 0 && wash.at[0] + wash.at[2] > 400 && wash.at[1] + wash.at[3] > 800, 'past the edges, for a shaken field');
  assert.deepEqual(lights.map((l) => [l.what, l.globalCompositeOperation]), [['light', 'lighter'], ['light', 'lighter']], 'not in the fog, not out of view');
  const [x, y, w] = lights[0].at;
  assert.ok(Math.abs(x + w / 2 - 200) < 1e-9 && y < 400 && y + w > 400, 'round the keep');
  assert.ok(Math.abs(w - 2 * DAYLIGHT.reach.keep * 20) < 1e-9);
  assert.ok(lights.every((l) => l.globalAlpha <= DAYLIGHT.strength * (1 + DAYLIGHT.flicker) + 1e-9 && l.globalAlpha > 0.5 * DAYLIGHT.strength));
  assert.deepEqual(b.state, { globalCompositeOperation: 'source-over', globalAlpha: 1, fillStyle: '' }, 'the context is as it was');
});

test('a light seen from far above is still a point; under Reduce Motion it does not flicker', () => {
  const day = createDaylight();
  day.setHour(23);
  const far = { ...camera, zoom: 2 };
  const size = (c, t) => { const p = paper(); day.draw(p.ctx, c, { sites: [site(1, 'hamlet', 0, 0)], t }); return p.calls.at(-1); };
  assert.equal(size(far).at[2], 2 * DAYLIGHT.minReachPx);
  assert.equal(size(far).globalAlpha, DAYLIGHT.strength);
  assert.notEqual(size(far, 1).globalAlpha, size(far, 2).globalAlpha);
});

test('the wash alone fades to plain day, as a battle lights up', () => {
  const day = createDaylight();
  day.setHour(23);
  const at = (strength) => { const p = paper(); day.draw(p.ctx, camera, { strength }); return p.calls; };
  assert.deepEqual(at(0), []);
  const [half] = at(0.5);
  assert.equal(half.fillStyle, `rgb(${lightAt(23).tint.map((c) => Math.round(255 - (255 - c) * 0.5)).join(',')})`);
  assert.equal(at(1).length, 1, 'no lights without settlements');
});
