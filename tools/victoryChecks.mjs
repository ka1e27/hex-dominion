// The win (PLAN-PHASE25 25B) in the running game: a battle opens with every settlement whole on the screen; when the keep falls the whole region turns to the player's
// colour, the strip its army marched over too, before the card comes; Skip and Reduce Motion bring it at once; and a purchase in the War Council answers with one small jump.
// Run by tools/check.mjs (`--only=victory`; VICTORY_ONLY=phone|narrow|desktop).
import { makeOpen } from './robustChecks.mjs';

const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const VIEWS = [
  { name: 'phone', size: { width: 390, height: 844, mobile: true }, end: 'watch' },
  { name: 'narrow', size: { width: 320, height: 568, mobile: true }, end: 'still' },
  { name: 'desktop', size: { width: 1280, height: 720 }, end: 'skip' },
];
/** In the page: a region whose battle has a border-march corridor (seed 7: Greenreach), or the first of the frontier. */
const REGION = () => {
  const hd = window.__hd;
  hd.hideDev(true);
  hd.state.settings.hints = false;
  hd.state.settings.leaderVoices = false;
  const open = hd.world.regions.filter((r) => hd.state.owner[r.id] !== 0 && r.neighbors.some((n) => hd.state.owner[n] === 0));
  return (open.find((r) => r.name === 'Greenreach') || open[0]).id;
};
/** In the page: how much bluer than green each corridor tile is on the screen (the mean of five small patches: a road, a tree or a banner may stand on one), and how near the settlements come to the sides. */
const LOOK = () => {
  const hd = window.__hd;
  const c = document.querySelector('canvas');
  const k = c.width / c.getBoundingClientRect().width;
  const s = document.createElement('canvas');
  s.width = 9; s.height = 9;
  const g = s.getContext('2d', { willReadFrequently: true });
  const blue = hd.battle.arena.tiles.filter((t) => t.link).map((t) => {
    const p = hd.services.camera.worldToScreen(t.x, t.y);
    let n = 0;
    for (const [dx, dy] of [[-12, -4], [4, -4], [-4, -13], [-4, 4], [-14, 3]]) {
      g.drawImage(c, (p.x + dx) * k, (p.y + dy) * k, 9 * k, 9 * k, 0, 0, 9, 9);
      const d = g.getImageData(0, 0, 9, 9).data;
      for (let i = 0; i < d.length; i += 4) n += d[i + 2] - d[i + 1];
    }
    return Math.round(n / 405);
  });
  const sites = hd.siteInfo();
  return { blue, side: Math.round(Math.min(...sites.map((x) => Math.min(x.x, innerWidth - x.x)))), phase: hd.battlePhase };
};
/** In the page: the next blow takes the last keep; when the win and its card come is written down by the page itself. */
const WIN = () => {
  const hd = window.__hd;
  const b = hd.battle;
  const w = window.__win = { at: 0, card: 0, skipped: 0 };
  const up = () => { const r = document.querySelector('.results-card'); return !!r && !r.hidden && r.getClientRects().length > 0; };
  const look = () => {
    if (!w.at && hd.battlePhase === 'victory') w.at = performance.now();
    if (w.at && !w.card && up()) w.card = performance.now();
    if (!w.card) requestAnimationFrame(look);
  };
  look();
  const home = b.sites.find((s) => s.owner === 0);
  const keep = b.sites.find((s) => s.type === 'keep' && s.owner !== 0);
  home.troops = 400;
  for (const s of b.sites) if (s.owner !== 0) s.troops = 1;
  b.commands.push({ type: 'send', owner: 0, from: [home.id], to: keep.id, fraction: 1 });
};
/** In the page: the purchase's animations that have begun since the last look (written down as they begin: on a busy machine they are over before anybody asks). */
const POPS = () => { const n = window.__pops || 0; if (window.__pops == null) document.addEventListener('animationstart', (e) => { if (/^upgrade-bought/.test(e.animationName)) window.__pops += 1; }, true); window.__pops = 0; return n; };

export async function victoryChecks({ launch, BASE, ok, sleep, allErrors }) {
  console.log('\n== victory: every settlement in sight, the whole region in your colour, then the card; and a purchase that answers ==');
  const open = makeOpen(launch, sleep);
  const only = process.env.VICTORY_ONLY;
  const one = async (view) => {
    const tag = (s) => `victory ${view.name}: ${s}`;
    const t = await open(`${BASE}/index.html?dev=1&seed=7&hour=12`, view.size);
    const q = (fn, ...a) => t.page.eval(fn, ...a);
    try {
      ok(await t.atTitle() && await t.clickText('button', 'New Realm') && await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('a new realm'));
      await sleep(900);
      const id = await q(REGION);
      if (view.end === 'still') await q(() => { window.__hd.state.settings.reduceMotion = true; document.documentElement.classList.add('reduce-motion'); });

      // ---- the War Council: one jump, and only for the purchase
      await q(() => { window.__hd.state.gold = 5e4; document.querySelector('.hud-council').click(); });
      await sleep(700);
      const lv = () => q(() => document.querySelectorAll('.upgrade-card-level')[1].textContent);
      const before = await lv();
      await q(POPS);
      await q(() => document.querySelectorAll('.upgrade-card-buy')[1].click());
      await t.waitFor((b) => document.querySelectorAll('.upgrade-card-level')[1].textContent !== b, 4000, before);
      await sleep(1400);
      const pops = await q(POPS);
      ok(view.end === 'still' ? pops === 0 : pops === 4, tag(`a purchase (${before} to ${await lv()}) ${view.end === 'still' ? 'moves nothing under Reduce Motion' : 'makes its picture, level and worth answer'} (${pops})`));
      for (const k of [1, 0]) { await q((i) => document.querySelectorAll('.council-tab')[i].click(), k); await sleep(150); }
      const again = await q(POPS);
      ok(again === 0, tag(`and not once more when its tab is opened again (${again})`));
      await q(() => document.querySelector('.council-close').click());
      await sleep(300);

      // ---- the battle
      await q((i) => window.__hd.startBattle(i), id);
      ok(await t.waitFor(() => window.__hd.battlePhase === 'live', 25000), tag('the battle begins'));
      await sleep(700);
      const start = await q(LOOK);
      ok(start.side >= 20, tag(`every settlement stands whole on the screen (the nearest ${start.side} px from its side)`));
      ok(start.blue.length > 0, tag(`a corridor leads to it (${start.blue.length} hexes)`));
      await q(WIN);
      ok(await t.waitFor(() => window.__win.at > 0, 60000), tag('the keep falls'));
      if (view.end === 'watch') {
        ok(await t.waitFor(() => performance.now() - window.__win.at > 1500 || window.__win.card > 0, 6000) && !(await q(() => window.__win.card)), tag('a second and a half later there is no card yet'));
        const won = await q(LOOK);
        ok(won.phase === 'victory' && mean(won.blue) > mean(start.blue) + 20, tag(`and the corridor is in your colour like the rest (blue over green ${start.blue.join(' ')}, now ${won.blue.join(' ')})`));
      }
      if (view.end === 'skip') ok(await t.waitFor(() => [...document.querySelectorAll('.hd-skip')].some((b) => b.getClientRects().length), 4000) && await q(() => { window.__win.skipped = performance.now(); document.querySelector('.hd-skip').click(); return true; }), tag('Skip is there and pressed'));
      ok(await t.waitFor(() => window.__win.card > 0, 9000), tag('the card comes'));
      const w = await q(() => ({ after: Math.round(window.__win.card - window.__win.at), skip: Math.round(window.__win.card - window.__win.skipped) }));
      if (view.end === 'watch') ok(w.after >= 1900 && w.after <= 4500, tag(`${w.after} ms after the win`));
      if (view.end === 'skip') ok(w.skip > 0 && w.skip <= 700, tag(`${w.skip} ms after Skip`));
      if (view.end === 'still') ok(w.after >= 0 && w.after <= 1700, tag(`under Reduce Motion ${w.after} ms after the win`));
      const errs = t.unexpected();
      ok(errs.length === 0, tag(`no errors (${JSON.stringify(errs).slice(0, 200)})`));
    } catch (e) {
      ok(false, tag(`unexpected error: ${e && e.stack}`));
    } finally { allErrors.push(...t.unexpected()); await t.page.close(); }
  };
  await Promise.all(VIEWS.filter((v) => !only || only === v.name).map(one));
}
