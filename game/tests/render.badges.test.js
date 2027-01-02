// The troop numbers of a map (render/badgeLayout.js, scenes/battleBadges.js; DESIGN §7.5a): large enough to read, none over another, and the words beside them on free ground.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { badgeHeight, badgeWidth, labelEms, layoutBadges, onScreen, spotBeside } from '../render/badgeLayout.js';
import { createBattleBadges } from '../scenes/battleBadges.js';
import { drawScoutedGarrisons, drawWeakPointMarker } from '../render/intelMarks.js';
import { drawRegionLabels } from '../render/labels.js';
import { drawTroopBadge, drawSquad, troopLabel } from '../render/sprites.js';
import { createSiteSpriteCache } from '../render/sites.js';
import { createCamera } from '../render/camera.js';
import { elevOffset } from '../render/tiles.js';
import { BADGES } from '../config/badges.js';
import { TEXT_SIZES } from '../config/options.js';
import { generateWorld } from '../world/generate.js';
import { createGame, PLAYER_FACTION } from '../meta/state.js';
import { playerBattleStats, enemyBattleStats } from '../meta/progression.js';
import { attackArenaOpts } from '../meta/frontier.js';
import { buildArena } from '../battle/arena.js';

/** Settings > Text size, as main.js writes it on the page. */
function withText(size, fn) {
  const was = globalThis.document;
  globalThis.document = { documentElement: { dataset: { textSize: size } } };
  try { return fn(); } finally { if (was === undefined) delete globalThis.document; else globalThis.document = was; }
}

/** A canvas context that remembers what is written on it, how large and where. */
function recorder() {
  const calls = [];
  const state = { globalAlpha: 1, font: '' };
  return new Proxy({}, {
    get(_t, prop) {
      if (prop === 'calls') return calls;
      if (prop === 'measureText') return (s) => ({ width: String(s).length * 6 });
      if (/^create.*Gradient$/.test(String(prop))) return () => ({ addColorStop() {} });
      if (prop in state) return state[prop];
      return (...args) => { calls.push({ op: String(prop), args, font: state.font }); };
    },
    set(_t, prop, value) { state[prop] = value; return true; },
  });
}
const words = (ctx) => ctx.calls.filter((c) => c.op === 'fillText').map((c) => ({ text: String(c.args[0]), x: c.args[1], y: c.args[2], px: parseFloat(c.font.replace(/^\d+ /, '')) }));

/** What a battle has of a phone's screen, between its own controls: [width, height, room for the roofs in hexes, the zoom it never passes]. */
const SCREENS = { '360x740': [324, 447, 0.6, 46], '390x844': [354, 542, 0.6, 46], '430x932': [394, 630, 0.6, 46], '320x568': [284, 286, 0.6, 46], '844x390': [736, 246, 0, 46], '740x310': [582, 166, 0, 46] };
const battles = [];
for (const seed of [3, 11, 24]) {
  const world = generateWorld(seed);
  const state = createGame(seed, world, 0);
  const start = state.owner.slice();
  for (const r of world.regions) {
    if (start[r.id] === PLAYER_FACTION) continue;
    state.owner = start.map((o, id) => (id !== r.id && (world.regions[id].tier < r.tier || (r.neighbors.includes(id) && world.regions[id].tier <= r.tier)) ? PLAYER_FACTION : o));
    try {
      const arena = buildArena(world, state.owner, r.id, playerBattleStats(state, world, r.id), enemyBattleStats(world, state, r.id), attackArenaOpts(state, world, r.id));
      battles.push({ id: `${seed}/${r.name}`, focus: arena.focus, sites: arena.sites.map((s) => ({ x: world.tiles[s.tile].x, y: world.tiles[s.tile].y - elevOffset(world.tiles[s.tile], 1), ems: labelEms(troopLabel(Math.floor(s.troops))) })) });
    } catch (err) { if (!err.code) throw err; }
  }
}
/** The battle's numbers on that screen, framed as scenes/battle.js does it. */
function shown(battle, [w, h, roof, cap], minFont) {
  const f = battle.focus;
  const zoom = Math.min(cap, w / (f.maxX - f.minX), h / (f.maxY - f.minY + roof));
  const at = battle.sites.map((p) => ({ x: p.x * zoom, y: p.y * zoom, ems: p.ems }));
  const fit = layoutBadges(at, zoom * 0.95, minFont);
  const boxes = at.map((p, i) => ({ x: p.x + fit.at[i].dx, y: p.y + fit.at[i].dy, w: badgeWidth(fit.h, p.ems), h: fit.h }));
  let touch = 0;
  for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) if (Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < fit.h) touch += 1;
  const natural = badgeHeight(zoom * 0.95);
  const far = Math.max(...fit.at.map((p) => Math.max(Math.abs(p.dx), Math.abs(p.dy - (fit.h - natural) / 2))));
  return { font: fit.h * BADGES.fontShare, natural: natural * BADGES.fontShare, touch, far, zoom };
}

test('on a phone held upright the troop numbers of every battle are at least 11 px high, at every text size, and none touches another', () => {
  assert.ok(battles.length > 60, `${battles.length} battles`);
  for (const size of ['360x740', '390x844', '430x932']) {
    let small = 0;
    for (const b of battles) {
      const now = shown(b, SCREENS[size], BADGES.minFontPx);
      if (now.natural < 11) small += 1;
      assert.ok(now.font >= 10.99, `${size} ${b.id}: ${now.font} px`);
      assert.equal(now.touch, 0, `${size} ${b.id}`);
    }
    assert.ok(small > battles.length / 2, `${size}: in their settlements' size ${small} of ${battles.length} would be smaller (what this is for)`);
    for (const scale of [TEXT_SIZES.large, TEXT_SIZES.larger]) {
      const at = battles.map((b) => shown(b, SCREENS[size], BADGES.minFontPx * scale));
      assert.ok(at.every((o) => o.font >= 10.99 && !o.touch), `${size} x${scale}`);
      assert.ok(at.filter((o) => o.font >= BADGES.minFontPx * scale - 0.01).length > at.length * 0.95, `${size} x${scale}: they grow with the text`);
    }
  }
});

test('where a screen is too low for that they are as large as there is room for: never smaller than their settlement has them, and still at their place', () => {
  for (const [size, screen] of Object.entries(SCREENS)) {
    const at = battles.map((b) => ({ ...shown(b, screen, BADGES.minFontPx), id: b.id }));
    for (const o of at) {
      assert.ok(o.font >= o.natural - 1e-9, `${size} ${o.id}`);
      assert.ok(!o.touch || o.font <= o.natural + 1e-9, `${size} ${o.id}: numbers touch, though they could be smaller`);
      assert.ok(o.far <= o.zoom * 0.95 * BADGES.shiftPerHex + 1e-9, `${size} ${o.id}: ${o.far} px from its settlement`);
    }
    const mean = (k) => at.reduce((n, o) => n + o[k], 0) / at.length;
    if (size === '740x310') assert.ok(mean('font') > mean('natural') + 2.5, `${size}: ${mean('natural').toFixed(1)} px -> ${mean('font').toFixed(1)} px`);
  }
});

test('on a large screen a number is as large as its settlement has it, and stands in the middle of it', () => {
  const fit = layoutBadges([{ x: 0, y: 0, ems: 1.8 }, { x: 95, y: 0, ems: 1.8 }], 50, BADGES.minFontPx);
  assert.equal(fit.h, 31);
  assert.deepEqual(fit.at.map((p) => [p.dx, p.dy]), [[0, 0], [0, 0]]);
  assert.deepEqual(layoutBadges([], 50, 11).at, []);
  assert.ok(labelEms('3.14K') < labelEms('31400'), 'a dot is narrow');
});

test('words beside a badge stand under it; where others are in the way, over it or beside it; and on the screen', () => {
  const box = { x: 200, y: 100, w: 40, h: 18 };
  const under = { x: 200, y: 121, w: 60, h: 18 };
  assert.deepEqual(spotBeside(box, 60, 18, [box], 390), { x: 200, y: 121 });
  assert.deepEqual(spotBeside(box, 60, 18, [box, under], 390), { x: 200, y: 79 });
  const over = { ...under, y: 79 };
  assert.deepEqual(spotBeside(box, 60, 18, [box, under, over], 390), { x: 253, y: 100 });
  const right = { ...box, x: 253 };
  assert.deepEqual(spotBeside(box, 60, 18, [box, under, over, right], 390), { x: 147, y: 100 });
  // all taken: the place that hides least
  assert.deepEqual(spotBeside(box, 60, 18, [box, under, { ...over, x: 250 }, right, { ...right, x: 147 }], 390), { x: 200, y: 79 });
  // at the edge every word is on the screen
  assert.equal(spotBeside({ ...box, x: 17 }, 78, 17, [], 390).x, 42);
  assert.equal(spotBeside({ ...box, x: 380 }, 78, 17, [], 390).x, 348);
});

test('at the edge of the screen a number is whole, and one whose settlement is dragged off it goes too, without a jump', () => {
  const [w, width] = [40, 390];
  assert.equal(onScreen(200, w, width), 200);
  assert.equal(onScreen(23, w, width), 23);
  for (const [x, at] of [[22, 23], [0, 23], [380, 367], [390, 367]]) assert.equal(onScreen(x, w, width), at, `at ${x}`);
  for (let x = -120, last = onScreen(-121, w, width); x < 520; x++) {
    const now = onScreen(x, w, width);
    assert.ok(now >= last && now - last <= 2, `at ${x}: ${last} -> ${now}`);
    last = now;
  }
  assert.deepEqual([-10, -23, -50, 400, 413, 440].map((x) => onScreen(x, w, width)), [3, -23, -50, 387, 413, 440], 'off the screen with its settlement');
  // every battle, framed as it begins (scenes/battle.js frames the settlements' places; the outermost stand a few pixels from the edge)
  let cut = 0;
  for (const b of battles) for (const minFont of [BADGES.minFontPx, BADGES.minFontPx * TEXT_SIZES.larger]) {
    const zoom = Math.min(46, 354 / (b.focus.maxX - b.focus.minX), 542 / (b.focus.maxY - b.focus.minY + 0.6));
    const camera = createCamera(); camera.resize(390, 844); camera.x = (b.focus.minX + b.focus.maxX) / 2; camera.y = (b.focus.minY + b.focus.maxY) / 2; camera.zoom = zoom;
    const sites = b.sites.map((p, id) => ({ ...p, id, troops: 10 ** (Math.round(p.ems / BADGES.digitEm) - 1) }));
    withText(minFont > 11 ? 'larger' : 'normal', () => {
      const numbers = createBattleBadges({ camera, siteWorldPos: (s) => s, siteLabel: () => null, screenWidth: () => 390 });
      numbers.update(sites);
      for (const s of sites) {
        const box = numbers.boxOf(s);
        assert.ok(box.x - box.w / 2 >= 0 && box.x + box.w / 2 <= 390, `${b.id}: ${box.x} +- ${box.w / 2}`);
        const x = camera.worldToScreen(s.x, s.y).x;
        if (x - box.w / 2 < 0 || x + box.w / 2 > 390) cut += 1;
      }
    });
  }
  assert.ok(cut > 5, `${cut} would be cut (what this is for)`);
});

const field = (zoom, sites) => {
  const camera = createCamera(); camera.resize(390, 844); camera.x = 5; camera.y = 5; camera.zoom = zoom;
  return createBattleBadges({ camera, siteWorldPos: (s) => ({ x: s.x, y: s.y }), siteLabel: (s) => s.label ?? null, screenWidth: () => 390, sites });
};

test('a battle\'s numbers: they keep their place while the digits go, and grow with Settings > Text size', () => {
  const sites = [{ id: 7, x: 4.4, y: 5, troops: 1040.6 }, { id: 3, x: 6.1, y: 5, troops: 88.9 }];
  withText('normal', () => {
    const numbers = field(20, sites);
    numbers.update(sites);
    assert.equal(numbers.labelOf(sites[1]), 88);
    const before = sites.map(numbers.boxOf);
    assert.ok(before[0].x < 195 + (4.4 - 5) * 20, 'the two were parted');
    assert.ok(Math.abs(before[0].h * BADGES.fontShare - 11) < 0.01);
    sites[0].troops = 7; // the wide number is gone
    numbers.update(sites);
    assert.deepEqual(sites.map(numbers.boxOf), before);
    numbers.reset(); // another battle
    numbers.update(sites);
    assert.ok(numbers.boxOf(sites[0]).w < before[0].w);
    assert.equal(numbers.labelOf({ troops: 5, label: '?' }), '?');
  });
  withText('larger', () => {
    const numbers = field(20, sites);
    numbers.update(sites);
    assert.ok(Math.abs(numbers.boxOf(sites[0]).h * BADGES.fontShare - 11 * TEXT_SIZES.larger) < 0.01);
    assert.equal(numbers.minFont(), 11 * TEXT_SIZES.larger);
  });
});

test('the numbers are arranged anew when the view is zoomed, and when one of them grows wider', () => {
  const sites = [{ id: 0, x: 4.4, y: 5, troops: 1040 }, { id: 1, x: 6.1, y: 5, troops: 88 }];
  withText('normal', () => {
    const camera = createCamera(); camera.resize(390, 844); camera.x = 5; camera.y = 5; camera.zoom = 20;
    const numbers = createBattleBadges({ camera, siteWorldPos: (s) => s, siteLabel: () => null, screenWidth: () => 390 });
    numbers.update(sites);
    const parted = (i) => numbers.boxOf(sites[i]).x - camera.worldToScreen(sites[i].x, sites[i].y).x;
    assert.ok(parted(0) < -1, 'side by side they are parted');
    camera.zoom = 40;
    numbers.update(sites);
    assert.equal(parted(0), 0, 'and from nearer there is room');
    const was = numbers.boxOf(sites[1]).w;
    sites[1].troops = 1088;
    numbers.update(sites);
    assert.ok(numbers.boxOf(sites[1]).w > was);
  });
});

test('the words beside the numbers keep off every number and off each other', () => {
  const sites = [{ id: 0, x: 5, y: 5, troops: 40 }, { id: 1, x: 5, y: 6.5, troops: 50 }];
  withText('normal', () => {
    const numbers = field(20, sites);
    numbers.update(sites);
    const [a, b] = sites.map(numbers.boxOf);
    const first = numbers.spotFor(sites[0], 70, 18); // its own ground is taken by the settlement below it
    assert.ok(first.y < a.y);
    const second = numbers.spotFor(sites[0], 70, 18);
    assert.ok(second.x > a.x + a.w / 2, 'the next words go beside it');
    assert.ok(numbers.spotFor(sites[1], 70, 18).y > b.y);
    numbers.update(sites); // the next frame begins anew
    assert.deepEqual(numbers.spotFor(sites[0], 70, 18), first);
  });
});

test('what is drawn has that size: a badge, a marching squad\'s count, a threat chip', () => {
  const one = recorder();
  drawTroopBadge(one, 50, 50, 1234, 1, 20, { live: true, h: 20 });
  assert.deepEqual(words(one).map((w) => [w.text, w.px]), [['1.23K', 12]]);
  const plain = recorder();
  drawTroopBadge(plain, 50, 50, 12, 1, 20, { live: true });
  assert.deepEqual(words(plain).map((w) => [w.text, w.px]), [['12', 7]]);

  const squads = [undefined, BADGES.squadMinFontPx].map((minFont) => { const ctx = recorder(); drawSquad(ctx, 50, 50, 14, 1, 18, 0, 1, 0, { live: true, minFont }); return words(ctx)[0]; });
  assert.equal(squads[0].px, 6);
  assert.equal(squads[1].px, 10);
  assert.ok(squads[1].y > squads[0].y, 'it grows downward, away from the soldiers');

  const asked = [];
  const chip = recorder();
  createSiteSpriteCache().drawThreatChips(chip, [{ y: 9, s: 20, threat: { text: 'falls, 2 short', holds: false } }, { y: 4, s: 20, threat: { text: '-3 · holds', holds: true } }], 0, 11, (item, w, h) => { asked.push([item.threat.text, w > 60, h > 15]); return { x: 100, y: 60 }; });
  assert.deepEqual(asked, [['-3 · holds', true, true], ['falls, 2 short', true, true]], 'from the top of the screen down');
  assert.deepEqual(words(chip).map((w) => [w.px, w.x, w.y]), [[11, 100, 60.5], [11, 100, 60.5]]);
});

test('a scouted region that is looked at: its numbers can be read, the ring goes round the weakest one, and the name keeps off them', () => {
  const camera = createCamera(); camera.resize(390, 844); camera.x = 10; camera.y = 10; camera.zoom = 14;
  const sites = [{ id: 1, x: 10, y: 10, elev: 1, garrison: 407 }, { id: 2, x: 12, y: 12, elev: 1, garrison: 139 }];
  const small = drawScoutedGarrisons(recorder(), camera, sites, 2, 14);
  const large = drawScoutedGarrisons(recorder(), camera, sites, 2, 14, { minFont: 11 });
  assert.ok(small[0].h * BADGES.fontShare < 7 && Math.abs(large[0].h * BADGES.fontShare - 11) < 0.01);
  assert.deepEqual(large.map((b) => b.id), [1, 2]);
  assert.deepEqual(drawScoutedGarrisons(recorder(), camera, [], 2, 14), []);

  for (const box of large) {
    const ring = recorder();
    drawWeakPointMarker(ring, camera, sites[1], 14, 0, { reduceMotion: true, box });
    const [cx, cy, rx, ry] = ring.calls.find((c) => c.op === 'ellipse').args;
    assert.deepEqual([cx, cy], [box.x, box.y]);
    assert.ok((box.w / 2 / rx) ** 2 + (box.h / 2 / ry) ** 2 <= 1, 'its corners are inside the ring');
  }
  const free = recorder();
  drawWeakPointMarker(free, camera, sites[1], 40, 0, { reduceMotion: true, box: { x: 9, y: 9, w: 30, h: 20 } });
  assert.equal(free.calls.find((c) => c.op === 'ellipse').args[2], 32, 'on a large map it keeps its own size');

  const label = { x: 10, y: 10, name: 'Westreach', difficulty: { label: 'Deadly' }, priority: 0 };
  const hides = (b, l) => b.x + b.w / 2 > l.x0 && b.x - b.w / 2 < l.x1 && b.y + b.h / 2 > l.y0 && b.y - b.h / 2 < l.y1;
  assert.ok(drawRegionLabels(recorder(), camera, [label]).some((l) => hides(large[0], l)), 'left where it is, it covers the keep\'s number');
  assert.ok(!drawRegionLabels(recorder(), camera, [label], { garrisons: large }).some((l) => large.some((b) => hides(b, l))));
  const other = { ...label, priority: 1 };
  assert.ok(!drawRegionLabels(recorder(), camera, [other], { garrisons: large }).some((l) => large.some((b) => hides(b, l))), 'and that of a region nobody has chosen');
  // where a name finds no free place: another region's lies on as little of a number as it can, and is left out where that is one of the region that is looked at
  const wall = [-3, -2, -1, 0, 1, 2, 3].map((k) => ({ id: k, x: 195, y: 422 + k * 18, w: 44, h: 18 }));
  const drawn = (d, chosen, boxes = wall) => drawRegionLabels(recorder(), camera, [d], { garrisons: boxes.map((b) => ({ ...b, chosen })) });
  assert.equal(drawn(other, false).length, 1);
  assert.equal(drawn(other, true).length, 0);
  assert.equal(drawn(label, true).length, 1, 'its own name stays');
  const four = wall.slice(1, 6); // (its own goes further out of the way than theirs)
  assert.ok(drawn(other, false, four).some((l) => four.some((b) => hides(b, l))));
  assert.ok(!drawn(label, true, four).some((l) => four.some((b) => hides(b, l))));
  const far = { ...label, x: 3, y: 3 };
  assert.deepEqual(drawRegionLabels(recorder(), camera, [far], { garrisons: large }), drawRegionLabels(recorder(), camera, [far]), 'a name with no number near it stays where it is');
});

test('two numbers on one tile (the War Camp on a village of yours) part further rather than shrink (PLAN-PHASE27 27F)', () => {
  // world 3, its first battle, on a screen 310 px high: the camp and a village at one place, a hamlet beside them
  const s = 12.3, sites = [{ x: 348, y: 215, ems: 1.2 }, { x: 348, y: 215, ems: 0.6 }, { x: 337, y: 196, ems: 1.2 }, { x: 326, y: 141, ems: 1.2 }];
  const { h, at } = layoutBadges(sites, s, 11);
  assert.ok(h * 0.6 >= 8, `${(h * 0.6).toFixed(1)} px high`);
  const box = at.map((p, i) => ({ x: sites[i].x + p.dx, y: sites[i].y + p.dy, w: p.w }));
  for (let i = 0; i < box.length; i++) for (let j = i + 1; j < box.length; j++) assert.ok(Math.abs(box[i].x - box[j].x) >= (box[i].w + box[j].w) / 2 - 0.1 || Math.abs(box[i].y - box[j].y) >= h - 0.1, `${i} over ${j}`);
  assert.ok(Math.abs(at[3].dx) <= s / 2 && Math.abs(at[2].dx) <= s / 2 + 0.01, 'the others stay as near as ever');
});
