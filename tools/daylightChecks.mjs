// The light of the day (PLAN-PHASE25 25A) in the running game: the real clock's hour on the title and the map, what switches it off, a battle fought by day, names and numbers as
// bright as ever, the switch by real presses and after a reload. Run by tools/check.mjs (`--only=daylight`; DAYLIGHT_ONLY=clock|switch|battle).
import { makeOpen } from './robustChecks.mjs';

/** In the page, before the game: the player's clock stands at this hour. */
const CLOCK = (h) => `{ window.__at = ${h}; window.__asked = 0; Date.prototype.getHours = function () { window.__asked += 1; return Math.floor(window.__at); }; Date.prototype.getMinutes = function () { return Math.round((window.__at % 1) * 60); }; }`;
/** In the page: the picture's middle colour over the whole canvas, 0 to 255 each. */
const MEAN = () => { const c = document.querySelector('canvas'); const s = document.createElement('canvas'); s.width = 40; s.height = 40; const x = s.getContext('2d'); x.drawImage(c, 0, 0, 40, 40); const d = x.getImageData(0, 0, 40, 40).data; const m = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) m[k] += d[i + k] / 1600; return m.map(Math.round); };
const LIGHT = () => window.__hd.renderer.daylight.light;
const noon = (l) => l.lamps === 0 && l.tint.every((c) => c === 255);

export async function daylightChecks({ launch, BASE, ok, sleep, allErrors }) {
  console.log('\n== daylight: the map takes the light of your own clock; battles are fought by day; the switch in Settings ==');
  const open = makeOpen(launch, sleep);
  const only = process.env.DAYLIGHT_ONLY;
  const close = async (t, tag) => { const errs = t.unexpected(); ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs.slice(0, 3).join(' | ')}` : ''}`)); allErrors.push(...errs); await t.page.close(); };

  const clock = async () => { // the game as players open it, no dev page: its title at noon and at night
    const seen = {};
    await Promise.all([12, 23].map(async (h) => {
      const t = await open(`${BASE}/index.html?seed=7`, { width: 390, height: 844, mobile: true, init: CLOCK(h) });
      const tag = (s) => `daylight clock at ${h}: ${s}`;
      ok(await t.waitFor(() => { const b = [...document.querySelectorAll('button')].find((x) => /New Realm/.test(x.textContent)); return !!b && b.getClientRects().length > 0; }, 30000), tag('the title'));
      await sleep(4000); // (the land is painted over the first frames)
      seen[h] = await t.page.eval(MEAN);
      if (h === 12) { // the phone is put away at noon and taken up at night: it wakes to the night, not to the old light for a while
        const asked = await t.page.eval(() => { window.__at = 23; window.__asked = 0; document.dispatchEvent(new Event('visibilitychange')); return window.__asked; });
        await sleep(1000);
        seen.woken = await t.page.eval(MEAN);
        ok(asked > 0, tag('the clock is read at once when the page comes back'));
      }
      await close(t, tag);
    }));
    const [d, n] = [seen[12], seen[23]];
    ok(n[0] < d[0] * 0.8 && n[1] < d[1] * 0.85 && n[2] / n[0] > (d[2] / d[0]) * 1.1, `daylight clock: at 23 h the title is darker and bluer than at noon (${n} against ${d})`);
    const w = seen.woken;
    ok(w[0] < d[0] * 0.8 && w[2] / w[0] > (d[2] / d[0]) * 1.1, `daylight clock: taken up again at 23 h, the picture is the night's (${w})`);
  };

  const sw = async () => {
    const t = await open(`${BASE}/index.html?dev=1&seed=7&hour=23`, { width: 390, height: 844, mobile: true });
    const tag = (s) => `daylight switch: ${s}`;
    const q = (fn, ...a) => t.page.eval(fn, ...a);
    try {
      ok(await t.atTitle() && await t.clickText('button', 'New Realm') && await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('a new realm at 23 h'));
      await q(() => { const hd = window.__hd; hd.hideDev(true); hd.state.settings.hints = false; hd.conquerRegions(3); });
      await sleep(3000);
      ok((await q(LIGHT)).lamps === 1, tag('the night, its lights on'));
      const night = await q(MEAN);
      await t.clickSel('.hud .btn-icon[aria-label="Settings"]');
      ok(await t.waitFor(() => { const s = document.querySelector('.settings'); return !!s && !s.hidden; }, 4000), tag('Settings'));
      const on = () => q(() => document.querySelector('[data-option="daylight"]')?.getAttribute('aria-checked'));
      await q(() => document.querySelector('[data-option="daylight"]')?.scrollIntoView({ block: 'center' }));
      ok(await on() === 'true', tag('"Light of the day" is there, and on'));
      await sleep(300);
      await t.clickSel('[data-option="daylight"]');
      await sleep(400);
      ok(await on() === 'false' && noon(await q(LIGHT)), tag('a press turns it off: plain day at once'));
      await q(() => { document.querySelector('.settings-close').click(); });
      await sleep(500);
      const day = await q(MEAN);
      ok(night[0] < day[0] * 0.8, tag(`the map shows it (${night} against ${day})`));
      await q(() => window.__hd.save?.());
      await t.page.goto(`${BASE}/index.html?dev=1&seed=7&hour=23`);
      ok(await t.atTitle() && noon(await q(LIGHT)), tag('the next visit keeps it off'));
      await q(() => window.__hd.setOption('daylight', true));
      ok((await q(LIGHT)).lamps === 1, tag('on again'));
      for (const [k, v, back] of [['highContrast', true, false], ['palette', 'deutan', 'default']]) {
        await q((kk, vv) => window.__hd.setOption(kk, vv), k, v);
        const off = noon(await q(LIGHT));
        await q((kk, vv) => window.__hd.setOption(kk, vv), k, back);
        ok(off && (await q(LIGHT)).lamps === 1, tag(`${k} ${v}: plain day, as long as it is set`));
      }
      await t.page.goto(`${BASE}/index.html?dev=1&seed=7`);
      ok(await t.atTitle() && noon(await q(LIGHT)), tag('a dev page is at noon whatever the clock says (the other checks depend on it)'));
    } finally { await close(t, tag); }
  };

  const battle = async () => {
    const t = await open(`${BASE}/index.html?dev=1&seed=7&hour=23`, { width: 390, height: 844, mobile: true });
    const tag = (s) => `daylight battle: ${s}`;
    const q = (fn, ...a) => t.page.eval(fn, ...a);
    try {
      ok(await t.atTitle() && await t.clickText('button', 'New Realm') && await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('a new realm at 23 h'));
      // what is written down: the wash of each frame, and the order of wash and names
      const id = await q(async () => {
        const hd = window.__hd; hd.hideDev(true); hd.state.settings.hints = false; hd.state.stats.battlesWon = 5; hd.conquerRegions(3);
        const ctx = hd.renderer.ctx; const seen = { frames: [], now: null }; window.__seen = seen;
        const begin = hd.renderer.beginFrame; hd.renderer.beginFrame = (...a) => { if (seen.now) { seen.frames.push(seen.now); if (seen.frames.length > 400) seen.frames.shift(); } seen.now = { scene: hd.scene, wash: null, after: 0, words: 0 }; begin(...a); };
        const rect = ctx.fillRect.bind(ctx); ctx.fillRect = (...a) => { if (seen.now && ctx.globalCompositeOperation === 'multiply') { seen.now.wash = ctx.fillStyle; seen.now.words = 0; } rect(...a); };
        const text = ctx.fillText.bind(ctx); ctx.fillText = (...a) => { if (seen.now) { if (seen.now.wash) seen.now.after += 1; seen.now.words += 1; } text(...a); };
        const img = ctx.drawImage.bind(ctx); ctx.drawImage = (...a) => { if (seen.now && seen.now.wash && ctx.globalCompositeOperation !== 'lighter') seen.now.after += 1; img(...a); };
        const P = await import(new URL('game/meta/progression.js', document.baseURI).href); return P.attackableFrontier(hd.state, hd.world)[0];
      });
      await sleep(1500);
      const map = await q(() => window.__seen.frames.at(-1));
      ok(map.wash && map.after > 0, tag(`on the map the wash comes first, then names and marks (${JSON.stringify(map)})`));
      await q((i) => { window.__seen.frames.length = 0; window.__hd.startBattle(i); }, id);
      ok(await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battle && window.__hd.battle.t > 1, 40000), tag('a battle begins'));
      const red = (s) => (s ? Number(s.startsWith('#') ? parseInt(s.slice(1, 3), 16) : s.match(/\d+/)[0]) : 255);
      const fade = (await q(() => window.__seen.frames.filter((f) => f.scene === 'battle').map((f) => f.wash))).map(red);
      ok(fade[0] < 200 && fade.at(-1) === 255, tag(`the night goes as the field lights up (${fade[0]} to ${fade.at(-1)})`));
      ok(fade.every((v, i) => i === 0 || v >= fade[i - 1]), tag('evenly: never darker again'));
      await q(() => { window.__seen.frames.length = 0; window.__hd.winBattle(); });
      ok(await t.waitFor(() => { const c = document.querySelector('.results-card'); return !!c && c.getClientRects().length > 0; }, 20000), tag('won'));
      ok((await q(() => window.__seen.frames.filter((f) => f.wash).length)) === 0, tag('the victory is by day too'));
      await sleep(1200);
      await q(() => { window.__seen.frames.length = 0; [...document.querySelectorAll('.results-card button')].find((b) => /map|continue/i.test(b.textContent) && b.getClientRects().length).click(); });
      ok(await t.waitFor(() => window.__hd.scene === 'world', 15000), tag('back on the map'));
      await sleep(600);
      const back = (await q(() => window.__seen.frames.map((f) => f.wash))).map(red);
      ok(back.at(-1) < 200 && back.some((v) => v > 200 && v < 255), tag(`and the night comes back, not at one stroke (${[...new Set(back)].slice(0, 6).join(', ')})`));
    } finally { await close(t, tag); }
  };
  const parts = { clock, switch: sw, battle };
  for (const [name, fn] of Object.entries(parts)) if (!only || only === name) await fn();
}
