// The names on the map (render/labels.js). Their boxes, crowns and badges stand by the width of the name, which is measured once: with the letters the browser
// had at that moment. The game's own may come later (PLAN-PHASE17 17AH).
import { chestSizePx } from '../render/relicMarks.js';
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

test('the chip under a region says "Surrenders" when it would yield, in the colour of an easy one, and the label otherwise (PLAN-PHASE19 19F)', () => {
  const drawn = [];
  const ctx = new Proxy({}, {
    get: (own, key) => (key === 'measureText' ? (text) => ({ width: text.length * 6 }) : key === 'fillText' ? (text) => drawn.push([text, own.fillStyle]) : key in own ? own[key] : () => {}),
    set: (own, key, value) => { own[key] = value; return true; },
  });
  let zoom = 15; // (a new size each time: a picture of the chip is made only once it holds still)
  const chip = (difficulty) => {
    drawn.length = 0; zoom += 1;
    const [box] = drawRegionLabels(ctx, { zoom, viewW: 1000, viewH: 600, worldToScreen: (x, y) => ({ x, y }) }, [{ x: 500, y: 300, name: 'Ash', difficulty }]);
    return [...drawn.at(-1), box.x1 - box.x0];
  };
  const [easy, green] = chip({ label: 'Easy', word: 'Easy' });
  assert.equal(easy, 'Easy');
  const [word, colour, wide] = chip({ label: 'Fair', word: 'Surrenders', surrender: true }); // (the Free Folk may yield while they still read Fair)
  assert.deepEqual([word, colour], ['Surrenders', green]);
  assert.ok(wide > 10 * 6, 'and the chip is as wide as the word');
  const [fair, yellow] = chip({ label: 'Fair', word: 'Fair' });
  assert.equal(fair, 'Fair');
  assert.notEqual(yellow, green);
});

test('a gold dot on the corner of the chip: a contract can be fulfilled there (PLAN-PHASE24 24J)', () => {
  let arcs = []; const dots = [];
  const ctx = new Proxy({}, {
    get: (own, key) => (key === 'measureText' ? (text) => ({ width: text.length * 6 }) : key === 'beginPath' ? () => { arcs = []; } : key === 'arc' ? (...a) => arcs.push(a)
      : key === 'fill' ? () => { if (arcs.length === 1) dots.push([...arcs[0], own.fillStyle]); } : key in own ? own[key] : () => {}),
    set: (own, key, value) => { own[key] = value; return true; },
  });
  let zoom = 15;
  const draw = (contract) => {
    dots.length = 0; zoom += 1;
    const [box] = drawRegionLabels(ctx, { zoom, viewW: 1000, viewH: 600, worldToScreen: (x, y) => ({ x, y }) }, [{ x: 500, y: 300, name: 'Ash', kind: 1, difficulty: { label: 'Fair', word: 'Fair' }, ...(contract ? { contract } : {}) }]);
    return { box, dots: dots.slice() };
  };
  assert.deepEqual(draw(false).dots, []);
  const { box, dots: [dot, ...more] } = draw(true);
  assert.equal(more.length, 0);
  assert.ok(dot[0] > 500 && dot[0] < box.x1 + 2 && dot[1] > 300 && dot[1] < box.y1, `at the top right of the chip, inside what the label keeps free (${dot.slice(0, 3)} in ${JSON.stringify(box)})`);
  assert.ok(dot[2] >= 2.5, 'large enough to see');
  const same = draw(false).box; const withDot = draw(true).box;
  assert.ok(Math.abs((same.x1 - same.x0) - (withDot.x1 - withDot.x0)) < 2, 'and the label is no wider by it');
});

test("a region's perk stands as a sign at the front of its chip, each perk a shape of its own, the chip wider by it, the twist after it; a Throne has none (PLAN-PHASE19 19H)", async () => {
  const { PERK_GLYPHS } = await import('../render/featureGlyphs.js');
  const { generateWorld } = await import('../world/generate.js');
  // where a shape stands is where the context was moved to when it was drawn
  let at = null; let log = [];
  const ctx = new Proxy({}, {
    get: (own, key) => {
      if (key === 'measureText') return (text) => ({ width: text.length * 6 });
      if (key === 'translate') return (x, y) => { at = [x, y]; };
      if (key === 'scale') return (s) => log.push({ shape: [], x: at[0], size: s * 24 });
      if (key === 'fillText') return (text, x) => log.push({ text, x });
      if (key in own) return own[key];
      return (...a) => { if (log.length && log.at(-1).shape) log.at(-1).shape.push([key, ...a]); };
    },
    set: (own, key, value) => { own[key] = value; return true; },
  });
  let zoom = 15;
  const chip = (extra) => {
    log = []; zoom += 0.01; // (the letters keep their size; only the picture is a new one)
    const [box] = drawRegionLabels(ctx, { zoom, viewW: 1000, viewH: 600, worldToScreen: (x, y) => ({ x, y }) }, [{ x: 500, y: 300, name: 'Ash', difficulty: { label: 'Deadly', word: 'Deadly' }, ...extra }]);
    return { x0: box.x0, x1: box.x1, wide: box.x1 - box.x0, signs: log.filter((l) => l.shape), word: log.findLast((l) => l.text === 'Deadly').x };
  };
  const bare = chip({});
  const throne = chip({ perk: 'throne' });
  assert.deepEqual([bare.signs.length, throne.signs.length, throne.wide], [0, 0, bare.wide]);
  const shapes = new Set();
  const perks = new Set(generateWorld(7).regions.map((r) => r.perk).filter((p) => p !== 'throne'));
  assert.equal(perks.size, 7);
  for (const perk of perks) {
    const it = chip({ perk });
    assert.ok(PERK_GLYPHS[perk], perk);
    assert.equal(it.signs.length, 1, perk);
    const [sign] = it.signs;
    shapes.add(JSON.stringify(sign.shape));
    assert.ok(sign.x > it.x0 && sign.x + sign.size < it.word - 3 * 6 && it.word + 3 * 6 < it.x1, `${perk}: in the chip, before the word ${JSON.stringify([it.x0, sign.x, sign.size, it.word, it.x1])}`);
    assert.ok(it.wide - bare.wide >= sign.size, 'the chip has made room for it');
  }
  assert.equal(shapes.size, 7, 'no two perks look alike');
  const both = chip({ perk: 'iron', twist: 'night' });
  assert.equal(both.signs.length, 2);
  const [perk, twist] = both.signs; // (a twist's glyph is drawn round its middle)
  assert.ok(perk.x + perk.size <= twist.x - twist.size / 2 + 0.5 && twist.x + twist.size / 2 < both.word - 3 * 6, JSON.stringify([perk.x, perk.size, twist.x, twist.size, both.word]));
});

test('a name steps aside when no height is free of garrison numbers, and not further than it must (PLAN-PHASE26 26I)', () => {
  const ctx = new Proxy({}, {
    get: (own, key) => (key === 'measureText' ? (text) => ({ width: text.length * 6 }) : key in own ? own[key] : () => {}),
    set: (own, key, value) => { own[key] = value; return true; },
  });
  const camera = { zoom: 14, viewW: 1000, viewH: 600, worldToScreen: (x, y) => ({ x, y }) };
  const place = (garrisons) => drawRegionLabels(ctx, camera, [{ x: 500, y: 300, name: 'Frostborough' }], { garrisons })[0];
  const clear = (box, g) => box.x1 <= g.x - g.w / 2 || box.x0 >= g.x + g.w / 2 || box.y1 <= g.y - g.h / 2 || box.y0 >= g.y + g.h / 2;
  const middle = (box) => (box.x0 + box.x1) / 2;
  assert.equal(middle(place([])), 500);
  const low = { x: 470, y: 300, w: 20, h: 14 }; // one number beside the middle: another height is enough
  assert.equal(middle(place([low])), 500);
  assert.ok(clear(place([low]), low));
  const column = [-3, -2, -1, 0, 1, 2, 3].map((k) => ({ x: 470, y: 292 + k * 15, w: 20, h: 14 })); // numbers one above the other, all along
  const box = place(column);
  assert.ok(column.every((g) => clear(box, g)), `over no number: ${JSON.stringify(box)}`);
  assert.ok(middle(box) > 500 && middle(box) <= 500 + 0.9 * 36 + 1e-9, 'to the free side, still at its region');
});

test('far out the map says what can be attacked and how hard it is, the easiest first; regions of yours are silent (PLAN-PHASE27 27A)', () => {
  const words = [];
  const ctx = new Proxy({}, {
    get: (own, key) => (key === 'measureText' ? (text) => ({ width: text.length * 6 }) : key === 'fillText' ? (text) => words.push(text) : key in own ? own[key] : () => {}),
    set: (own, key, value) => { own[key] = value; return true; },
  });
  const far = (zoom, labels, opts = { targets: true }) => {
    words.length = 0;
    drawRegionLabels(ctx, { zoom, viewW: 1000, viewH: 600, worldToScreen: (x, y) => ({ x, y }) }, labels, opts);
    return [...words];
  };
  const own = { x: 100, y: 100, name: 'Home', kind: 3, priority: 3 };
  const hard = { x: 500, y: 300, name: 'Wynglen', kind: 1, priority: 1, difficulty: { label: 'Deadly', word: 'Deadly' } };
  const easy = { x: 510, y: 304, name: 'Irongate', kind: 1, priority: 1, difficulty: { label: 'Easy', word: 'Easy' } };
  assert.deepEqual(far(5, [own, { ...hard, x: 800 }, easy]), ['Easy', 'Deadly']);
  assert.equal(far(5.1, [own, hard, { ...easy, y: 300 }, { ...hard, x: 504 }])[0], 'Easy', 'the easy one has its place before the others');
  assert.deepEqual(far(5.2, [{ ...own, priority: 0 }, { ...easy, priority: 0, x: 700 }]).sort(), ['Easy', 'Home', 'Irongate'], 'the chosen one keeps its name');
  assert.ok(far(12, [own, easy]).includes('Home'), 'closer, everything has its name');
  assert.ok(far(5.3, [own, easy], {}).includes('Home'), 'so has the picture of the whole map');
});

test('a chest far out is smaller than the ground it stands on, and as large as ever closer in (PLAN-PHASE27 27A)', () => {
  assert.equal(chestSizePx(4), 12);
  assert.ok(chestSizePx(18) <= 18 * 0.75 + 1e-9 || chestSizePx(18) === 24);
  let last = 0;
  for (let zoom = 3; zoom <= 80; zoom += 1) { const px = chestSizePx(zoom); assert.ok(px >= last && px >= 12 && px <= 44, `${zoom}: ${px}`); last = px; }
  assert.equal(last, 44);
});
