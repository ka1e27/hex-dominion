// The war bands on the map (render/warBands.js): the strength of each stands in its pill, wherever that finds room.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawWarBands } from '../render/warBands.js';
import { createCamera } from '../render/camera.js';

/** A canvas context that follows its own origin and remembers the pill (its first corner to its last) and the words. */
function recorder() {
  let at = { x: 0, y: 0 };
  const stack = [];
  const out = { words: [], xs: [] };
  return Object.assign(new Proxy({}, {
    get(_t, prop) {
      if (prop === 'out') return out;
      if (prop === 'measureText') return (s) => ({ width: String(s).length * 7 });
      if (prop === 'save') return () => { stack.push({ ...at }); };
      if (prop === 'restore') return () => { at = stack.pop(); };
      if (prop === 'translate') return (x, y) => { at = { x: at.x + x, y: at.y + y }; };
      if (prop === 'beginPath') return () => { out.xs = []; };
      if (prop === 'arcTo') return (x1, _y1, x2) => { out.xs.push(at.x + x1, at.x + x2); };
      if (prop === 'fillText') return (text, x, y) => { out.words.push({ text, x: at.x + x, y: at.y + y, pill: [Math.min(...out.xs), Math.max(...out.xs)] }); };
      return () => {};
    },
    set() { return true; },
  }), {});
}

const camera = createCamera(); camera.resize(800, 600); camera.x = 10; camera.y = 10; camera.zoom = 20;
const band = { from: { x: 4, y: 10 }, to: { x: 16, y: 10 }, progress: 0.4, color: '#c33', strength: 1240 };
const drawn = (b, avoid) => { const ctx = recorder(); drawWarBands(ctx, camera, [b], { avoid }); return ctx.out.words[0]; };

test('a war band\'s strength stands in the middle of its pill, under the band or, where a name is there, beside or above it', () => {
  for (const b of [band, { ...band, sea: true }]) {
    const free = drawn(b, []);
    const places = new Set([`${free.x},${free.y}`]);
    const avoid = [];
    let last = free;
    for (let k = 0; k < 3; k++) { // each place it takes is taken from it
      avoid.push({ x0: last.pill[0] + 1, x1: last.pill[1] - 1, y0: last.y - 6, y1: last.y + 6 });
      last = drawn(b, avoid);
      assert.ok(Math.abs(last.x - (last.pill[0] + last.pill[1]) / 2) < 0.01, `${b.sea ? 'at sea' : 'on land'}, place ${k + 2}: the number at ${last.x}, its pill ${last.pill}`);
      places.add(`${last.x},${last.y}`);
    }
    assert.equal(places.size, 4, 'four places');
  }
});

test('where every place is taken in part, it stands where it hides least', () => {
  for (const b of [band, { ...band, sea: true }]) {
    const free = drawn(b, []);
    const at = (w) => ({ x0: w.pill[0], x1: w.pill[1], y0: w.y - 8, y1: w.y + 8 });
    const all = { x0: -1e4, x1: 1e4, y0: -1e4, y1: 1e4 };
    const second = drawn(b, [at(free)]);
    assert.ok(free.y > second.y, 'first of all under the band');
    assert.deepEqual(drawn(b, [all]), free, 'the same everywhere: under the band');
    assert.deepEqual(drawn(b, [all, at(free)]), second);
    const west = drawn(b, [{ ...all, x1: second.pill[1] - 10 }]); // only its right end can be free
    assert.ok(west.pill[1] >= second.pill[1] && west.pill[1] > free.pill[1], `${west.pill} of ${free.pill}, ${second.pill}`);
  }
});
