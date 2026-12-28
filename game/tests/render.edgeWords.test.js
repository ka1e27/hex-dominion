// What is written over the field for a moment (render/fx-draw.js floatText, scenes/battleBoons.js) is whole on the screen, also where it belongs to a settlement at the very edge of it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFx } from '../render/fx.js';
import { createCamera } from '../render/camera.js';

const W = 390;
const view = (x) => { const c = createCamera(); c.resize(W, 844); c.x = 10; c.y = 10; c.zoom = 20; return { camera: c, wx: 10 + (x - W / 2) / 20 }; };

/** A canvas context that follows its own origin and scale, and remembers the words. */
function recorder() {
  let m = { x: 0, k: 1 };
  const stack = [];
  const words = [];
  const discs = [];
  const state = { font: '10px x', textAlign: 'left' };
  return new Proxy({}, {
    get(_t, prop) {
      if (prop === 'words') return words;
      if (prop === 'discs') return discs;
      if (prop === 'arc') return (x, _y, r) => { discs.push({ l: m.x + (x - r) * m.k, r: m.x + (x + r) * m.k }); };
      if (prop === 'measureText') return (s) => ({ width: String(s).length * parseFloat(state.font.match(/([\d.]+)px/)[1]) * 0.55 });
      if (prop === 'save') return () => { stack.push({ ...m }); };
      if (prop === 'restore') return () => { m = stack.pop(); };
      if (prop === 'translate') return (x) => { m = { x: m.x + x * m.k, k: m.k }; };
      if (prop === 'scale') return (k) => { m = { x: m.x, k: m.k * k }; };
      if (prop === 'fillText') return (text, x) => { const w = this_width(text) * m.k; const at = m.x + x * m.k; words.push({ text, l: state.textAlign === 'center' ? at - w / 2 : at, r: state.textAlign === 'center' ? at + w / 2 : at + w }); };
      if (prop in state) return state[prop];
      return () => {};
    },
    set(_t, prop, v) { state[prop] = v; return true; },
  });
  function this_width(s) { return String(s).length * parseFloat(state.font.match(/([\d.]+)px/)[1]) * 0.55; }
}

test('"Captured!" at the edge of the screen is whole, from the first moment it springs up to the last, and in its place anywhere else', () => {
  for (const x of [4, 12, 200, 380, 387]) {
    const { camera, wx } = view(x);
    const fx = createFx();
    fx.spawn('floatText', wx, 10, { text: 'Captured!', size: 0.36 });
    for (let k = 0; k < 20; k++) {
      const ctx = recorder();
      fx.draw(ctx, camera);
      const [w] = ctx.words;
      if (!w) break;
      assert.ok(w.l >= 0 && w.r <= W, `at ${x}, frame ${k}: ${w.l}..${w.r}`);
      if (x === 200) assert.ok(Math.abs((w.l + w.r) / 2 - 200) < 1e-6);
      fx.update(0.04);
    }
  }
  const { camera, wx } = view(-80);
  const fx = createFx();
  fx.spawn('floatText', wx, 10, { text: 'Captured!', size: 0.36 });
  const ctx = recorder();
  fx.draw(ctx, camera);
  assert.ok(ctx.words[0].r <= 0, 'what happens off the screen stays there');
});

test('what a Boon does is written beside its icon: right of it, or left of it by the right edge, and both are on the screen', async () => {
  const node = () => ({ style: {}, classList: { add() {} }, setAttribute() {}, append() {}, appendChild() {}, outerHTML: '<svg/>', innerHTML: '' });
  const was = { document: globalThis.document, Image: globalThis.Image };
  globalThis.document = { createElementNS: node, createElement: node, documentElement: { dataset: {} } };
  globalThis.Image = class {};
  try {
    const { createBattleBoons } = await import('../scenes/battleBoons.js');
    for (const [x, side] of [[4, 'right'], [200, 'right'], [360, 'left'], [388, 'left']]) {
      const { camera, wx } = view(x);
      const ctx = recorder();
      const boons = createBattleBoons({ camera, ctx, reduceMotion: () => false });
      boons.reset({});
      boons.onEvent({ type: 'boonTriggered', boon: 'secondWind', count: 24, x: wx, y: 10 }, 0);
      boons.drawAir(0, 300);
      const [w] = ctx.words;
      assert.equal(w.text, 'Holds! +24');
      assert.ok(w.l >= 5 && w.r <= W - 5, `at ${x}: ${w.l}..${w.r}`);
      assert.ok(ctx.discs.length && ctx.discs.every((d) => d.l >= 0 && d.r <= W), `the icon at ${x}: ${JSON.stringify(ctx.discs)}`);
      assert.equal((w.l + w.r) / 2 > x ? 'right' : 'left', side, `at ${x}`);
    }
  } finally {
    for (const [k, v] of Object.entries(was)) { if (v === undefined) delete globalThis[k]; else globalThis[k] = v; }
  }
});
