// What the mouse lies over answers (PLAN-PHASE19 19I; DESIGN 7.4 "Hover: settlements and regions lift/brighten"): a settlement of a battle and a region of the map brighten
// under it, let go when it moves on, and also when it leaves the map for a control. A finger leaves no such light behind. The picture itself is read.
// Run by tools/check.mjs (`--only=hover`); HOVER_ONLY=mouse|touch runs one of its two pages.
import { makeOpen } from './robustChecks.mjs';

const LIT = 4;   // of 255: a settlement's glow gives the ground beside it 8 and more, a region's tint 5 and more
const STILL = 2; // what a picture nobody points at may change by itself (flags, smoke, a cloud's shadow)

/** In the page, for each group of points: how `gold` (yellow against blue) or `light` the picture is there, on average (0..255). */
const READ = (groups, what) => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => {
  const canvas = document.querySelector('#world');
  const k = canvas.width / canvas.getBoundingClientRect().width;
  const ctx = canvas.getContext('2d');
  done(groups.map((spots) => spots.reduce((sum, [x, y]) => {
    const [r, g, b] = ctx.getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data;
    return sum + (what === 'gold' ? (r + g) / 2 - b : (r + g + b) / 3);
  }, 0) / spots.length));
})));

/** In the page: the settlements no control lies over: { what, mine, x, y, reach: how far its light may fall on another's ground, spots: points on the ground round its picture, walls: points all over the picture }. */
const SITES = () => {
  const { battle, camera, screenPosOfSite } = window.__hd;
  return battle.sites.map((s) => {
    const { x, y } = screenPosOfSite(s.id);
    const at = (i) => [x + Math.cos(i / 24 * Math.PI) * 0.62 * camera.zoom, y + Math.sin(i / 24 * Math.PI) * 0.62 * camera.zoom];
    return { what: `the ${s.type}`, mine: s.owner === 0, x, y, reach: 2.2 * camera.zoom, spots: Array.from({ length: 48 }, (_, i) => at(i)),
      walls: Array.from({ length: 81 }, (_, i) => [x + (i % 9 - 4) * 0.08 * camera.zoom, y - (Math.floor(i / 9) * 0.08 - 0.1) * camera.zoom]) };
  }).filter((s) => [[s.x, s.y], ...s.spots].every(([x, y]) => document.elementFromPoint(x, y)?.id === 'world'));
};

/** In the page: the regions that are yours or can be attacked, with points of the screen that lie on them and under no control; the largest first. */
const REGIONS = async () => {
  const at = (file) => import(new URL(file, document.baseURI).href);
  const { pickLandTile } = await at('game/scenes/worldLayers.js');
  const { frontier } = await at('game/meta/progression.js');
  const { state, world, camera } = window.__hd;
  const open = new Set([...frontier(state, world), ...state.owner.flatMap((o, id) => (o === 0 ? [id] : []))]);
  const spots = new Map();
  for (let y = 12; y < innerHeight; y += 14) for (let x = 12; x < innerWidth; x += 14) {
    if (document.elementFromPoint(x, y)?.id !== 'world') continue;
    const on = (dx, dy) => { const w = camera.screenToWorld(x + dx, y + dy); return pickLandTile(world, w.x, w.y)?.region; };
    const id = on(0, 0);
    if (open.has(id) && [[9, 0], [-9, 0], [0, 9], [0, -9]].every(([dx, dy]) => on(dx, dy) === id)) spots.set(id, [...(spots.get(id) || []), [x, y]]);
  }
  return [...spots].map(([id, list]) => { const [x, y] = list[list.length >> 1]; return { what: world.regions[id].name, x, y, spots: list }; }).filter((r) => r.spots.length >= 12).sort((a, b) => b.spots.length - a.spots.length);
};

const live = async (t, sleep) => {
  const q = (fn, ...a) => t.page.eval(fn, ...a);
  await q(() => window.__hd.goto.world());
  await t.waitFor(() => window.__hd.scene === 'world', 20000);
  await q(() => { Object.assign(window.__hd.state.settings, { hints: false, reduceMotion: true }); }); // (no borders that pulse, no flags that wave)
  await sleep(1500);
};

/** Into a battle that is held still from its first moment on, its camera at rest. */
const battle = async (t, sleep) => {
  const q = (fn, ...a) => t.page.eval(fn, ...a);
  await q(async () => { const P = await import(new URL('game/meta/progression.js', document.baseURI).href); const hd = window.__hd; hd.startBattle(P.frontier(hd.state, hd.world).find((r) => P.attackable(hd.state, hd.world, r))); });
  const up = await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 20000);
  await q(() => { for (const b of window.__hd.battles.list()) window.__hd.battles.setGate(b.id, () => true); });
  await sleep(1500);
  return up;
};

/** Points at each of `places` in turn, then at `control`: what lies under the mouse, and only that, is brighter than before. */
async function pointAt(t, sleep, ok, tag, places, what, control) {
  const read = async () => { await sleep(120); return t.page.eval(READ, places.map((p) => p.spots), what); };
  const wrong = (now, before, on) => now.flatMap((v, i) => {
    const d = v - before[i];
    if (i === on) return d < LIT ? [`${places[i].what} under it is not (${d.toFixed(1)})`] : [];
    const beside = on >= 0 && Math.hypot(places[i].x - places[on].x, places[i].y - places[on].y) < (places[on].reach || 0);
    return !beside && Math.abs(d) > STILL ? [`${places[i].what} is too (${d.toFixed(1)})`] : [];
  });
  const away = await t.page.eval((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, control);
  const move = (p) => t.page.mouse('mouseMoved', p.x, p.y, 'none', 0);
  await move(away);
  const before = await read();
  for (const i of [0, 1, 2].filter((k) => places[k])) {
    await move(places[i]);
    const now = await read();
    const bad = wrong(now, before, i);
    if (places[i].walls) {
      const each = places[i].walls.map((p) => [p]); // (a hamlet is small: some of these points lie beside its houses)
      const lit = await t.page.eval(READ, each, 'light');
      await move(away);
      await sleep(120);
      const plain = await t.page.eval(READ, each, 'light');
      const more = lit.filter((v, k) => v - plain[k] > 2 * LIT).length;
      if (more < 5) bad.push(`its walls are not (${more} of ${each.length} points)`);
    }
    ok(!bad.length, tag(`the mouse over ${places[i].what} lights it (+${(now[i] - before[i]).toFixed(1)}), and nothing else${bad.length ? ` (${bad.join('; ')})` : ''}`));
  }
  await move(away);
  const bad = wrong(await read(), before, -1);
  ok(!bad.length, tag(`and from there on to a control: the light goes out${bad.length ? ` (${bad.join('; ')})` : ''}`));
}

async function mouse(t, sleep, ok, tag) {
  const q = (fn, ...a) => t.page.eval(fn, ...a);
  await live(t, sleep);
  const regions = await q(REGIONS);
  ok(regions.length >= 3, tag(`the map shows ${regions.length} regions to point at`));
  await pointAt(t, sleep, ok, (s) => tag(`map: ${s}`), regions, 'light', '.hud-gold-block');
  ok(await battle(t, sleep), tag('a battle is live, and held still'));
  const sites = await q(SITES);
  const places = [sites.find((s) => s.mine), sites.find((s) => !s.mine), ...sites.filter((s) => !s.mine).slice(1)].filter(Boolean);
  ok(places.length >= 3 && places[0].mine, tag(`${places.length} settlements to point at, one of them yours`));
  await pointAt(t, sleep, ok, (s) => tag(`battle: ${s}`), places, 'gold', '.battle-topright button');
}

async function touch(t, sleep, ok, tag) {
  const q = (fn, ...a) => t.page.eval(fn, ...a);
  await live(t, sleep);
  ok(await battle(t, sleep), tag('a battle is live, and held still'));
  const mine = (await q(SITES)).filter((s) => s.mine);
  const read = async () => { await sleep(300); return (await q(READ, [mine[0].spots], 'gold'))[0]; };
  const before = await read();
  await t.press(mine[0].x, mine[0].y);
  await sleep(500);
  await t.press(mine[0].x, mine[0].y); // chosen, and let go again
  const after = await read();
  ok(Math.abs(after - before) <= STILL, tag(`${mine[0].what}, tapped and tapped again, is as before (${before.toFixed(1)} -> ${after.toFixed(1)})`));
}

export async function hoverChecks({ launch, BASE, ok, sleep, allErrors }) {
  console.log('\n== hover: what the mouse lies over (a settlement, a region) is lit, and only while it does ==');
  const only = process.env.HOVER_ONLY;
  const open = makeOpen(launch, sleep);
  for (const [name, run, size] of [['mouse', mouse, { width: 1280, height: 720 }], ['touch', touch, { width: 390, height: 844, mobile: true }]].filter(([n]) => !only || only === n)) {
    const t = await open(`${BASE}/index.html?dev=1&seed=7`, { ...size, init: 'window.__HD_TEST_NO_PACING = true; window.__HD_TEST_NO_BOON_MOMENTS = true;' });
    const tag = (s) => `hover ${name}: ${s}`;
    try {
      await t.atTitle();
      await run(t, sleep, ok, tag);
      const errs = t.unexpected();
      ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs[0]}` : ''}`));
      allErrors.push(...errs);
    } catch (e) { ok(false, tag(`scenario threw: ${e && e.message}`)); } finally { await t.page.close(); }
  }
}
