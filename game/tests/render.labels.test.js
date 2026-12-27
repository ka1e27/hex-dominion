// The names on the map (render/labels.js). Their boxes, crowns and badges stand by the width of the name, which is measured once: with the letters the browser
// had at that moment. The game's own may come later (PLAN-PHASE17 17AH).
import { test } from 'node:test';
import assert from 'node:assert/strict';

const on = {};
globalThis.document = { fonts: { addEventListener: (type, fn) => { on[type] = fn; }, ready: Promise.resolve() }, createElement: () => ({ getContext: () => null }) };
const { drawRegionLabels } = await import('../render/labels.js');

test('the names on the map are measured once, and again when the letters arrive late', () => {
  let each = 6; // the width of a letter
  let asked = 0;
  const ctx = new Proxy({}, {
    get: (own, key) => (key === 'measureText' ? (text) => { asked += 1; return { width: text.length * each }; } : key in own ? own[key] : () => {}),
    set: (own, key, value) => { own[key] = value; return true; },
  });
  const camera = { zoom: 14, viewW: 1000, viewH: 600, worldToScreen: (x, y) => ({ x, y }) };
  const width = () => { const [box] = drawRegionLabels(ctx, camera, [{ x: 500, y: 300, name: 'Frostborough' }]); return box.x1 - box.x0; };
  assert.equal(width(), 12 * 6);
  each = 8;
  assert.deepEqual([width(), asked], [12 * 6, 1], 'not every frame');
  on.loadingdone();
  assert.equal(width(), 12 * 8, 'a crown beside the name would stand on its first letters');
});
