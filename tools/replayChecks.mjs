// "Watch your conquest" (PLAN-PHASE20 20A; DESIGN 5.9): the continent as it changed hands, played on the map from the Realm panel and the founding card. What is drawn is
// compared with the realm's own record, moment for moment; the controls are used as people use them (a mouse and keys, a finger); the game underneath stays as it was.
// Run by tools/check.mjs (`--only=replay`); REPLAY_ONLY=desktop|phone|sideways|narrow|still|founding|load runs one of its pages.
import { makeOpen } from './robustChecks.mjs';
import { hands } from './hands.mjs';

const INIT = 'window.__HD_TEST_NO_PACING = true; window.__HD_TEST_NO_BOON_MOMENTS = true;';
const PAGES = [
  { name: 'desktop', width: 1280, height: 720 },
  { name: 'phone', width: 390, height: 844, mobile: true },
  { name: 'sideways', width: 740, height: 360, mobile: true },
  { name: 'narrow', width: 320, height: 568, mobile: true, text: 'larger' },
  { name: 'still', width: 390, height: 844, mobile: true },
  { name: 'founding', width: 390, height: 844, mobile: true },
  { name: 'load', width: 390, height: 844, mobile: true },
];

/** In the page: `n` regions won over five days, the second of them lost again an hour ago. */
const STAGE = async (n) => {
  const { occupy } = await import(new URL('game/meta/frontierState.js', document.baseURI).href);
  const hd = window.__hd;
  Object.assign(hd.state.settings, { hints: false });
  hd.conquerRegions(n);
  const { ev } = hd.state.timeline;
  const now = Date.now();
  hd.state.timeline.at = now - 6 * 864e5;
  ev.forEach((e, i) => { e[0] = Math.round((5 * 86400 * (i + 1)) / ev.length); });
  if (n < 3) return ev.length;
  occupy(hd.state, hd.world, ev[1][1], 2, now - 36e5);
  return ev.length;
};

/** In the page: the story the realm's record tells, and from now on every picture of the map that is drawn: which moment, whose colours. */
const WATCH = async () => {
  const { replayScript } = await import(new URL('game/meta/timeline.js', document.baseURI).href);
  const hd = window.__hd;
  const { steps } = replayScript(hd.state, hd.world, Date.now());
  window.__steps = steps.map((s) => {
    const mine = (id) => s.owners[id] === 0;
    return { text: s.text, year: s.year, count: s.count, owners: s.owners.map((o, id) => (mine(id) || hd.world.regions[id].neighbors.some(mine) ? o : -1)) };
  });
  window.__drawn = [];
  if (!window.__terrainDraw) {
    const { terrain } = hd.renderer;
    window.__terrainDraw = terrain.draw;
    terrain.draw = function draw(ctx, camera, owners, ...rest) {
      const r = hd.replay;
      if (r && r.playing) {
        const last = window.__drawn[window.__drawn.length - 1];
        const said = ['year', 'text', 'count'].map((k) => document.querySelector(`.replay-${k}`).textContent);
        if (last && last.index === r.index) Object.assign(last, { owners: owners.join(), said }); else window.__drawn.push({ index: r.index, first: owners.join(), owners: owners.join(), said });
      }
      return window.__terrainDraw.call(this, ctx, camera, owners, ...rest);
    };
  }
  return steps.length;
};

/** In the page: what of the realm a look at its past must not touch. */
const REALM = () => { const s = window.__hd.state; return JSON.stringify([s.owner, s.timeline, s.occupation, s.conqueredAt]); };

/** In the page: how far what the moment shows reaches past its room, between the title and the panel (px, 0: all of it is in sight), and how much of the room it uses. */
const ROOM = () => {
  const { world, camera, replay } = window.__hd;
  const seen = window.__steps[replay.index].owners;
  const at = world.tiles.filter((t) => t.region >= 0 && seen[t.region] >= 0).map((t) => camera.worldToScreen(t.x, t.y));
  const [x0, x1, y0, y1] = [Math.min(...at.map((p) => p.x)), Math.max(...at.map((p) => p.x)), Math.min(...at.map((p) => p.y)), Math.max(...at.map((p) => p.y))];
  const top = document.querySelector('.replay-head').getBoundingClientRect().bottom;
  const bottom = document.querySelector('.replay-panel').getBoundingClientRect().top;
  return { past: Math.round(Math.max(0, -x0, x1 - innerWidth, top - y0, y1 - bottom)), land: [x0, y0, x1, y1].map(Math.round), room: [0, top, innerWidth, bottom].map(Math.round), used: Math.max((x1 - x0) / innerWidth, (y1 - y0) / (bottom - top)) };
};

/** In the page: what does not fit: words cut, controls off the screen or too small for a finger. */
const FIT = () => {
  const out = [];
  for (const e of document.querySelectorAll('.replay-title, .replay-close, .replay-year, .replay-count, .replay-text, .replay-play, .replay-bar')) {
    const r = e.getBoundingClientRect();
    const say = (what) => out.push(`${e.className.split(' ').pop()} ${what}`);
    if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight) say('is off the screen');
    if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth) say('is cut');
    if (e.matches('button') && (r.width < 40 || r.height < 40)) say(`is ${Math.round(r.width)}x${Math.round(r.height)} px`);
    if (e.textContent && parseFloat(getComputedStyle(e).fontSize) < 12) say(`is written in ${getComputedStyle(e).fontSize}`);
  }
  return out;
};

export async function replayChecks({ launch, BASE, ok, sleep, allErrors }) {
  const open = makeOpen(launch, sleep);
  const only = process.env.REPLAY_ONLY;
  const pages = PAGES.filter((p) => !only || only.split(',').includes(p.name));
  if (!pages.length) ok(false, `replay: "${only}" is none of its parts (${PAGES.map((p) => p.name).join(', ')})`);
  for (const size of pages) {
    const { name, width, height, mobile = false } = size;
    const tag = `replay ${name}`;
    const t = await open(`${BASE}/index.html?dev=1&seed=7`, { width, height, mobile, init: INIT });
    const q = (fn, ...a) => t.page.eval(fn, ...a);
    const { press, drag, key } = hands(t, { mobile, sleep });
    const space = () => key(' ', 'Space', 32, ' ');
    const escape = () => key('Escape', 'Escape', 27);
    const at = () => q(() => { const r = window.__hd.replay; return r && { playing: r.playing, index: r.index, running: r.running, done: r.done }; });
    const openRealm = async () => { await t.clickSel('.hud-btn[aria-label^="Realm"]'); return t.waitFor(() => { const e = document.querySelector('.realm'); return !!e && !e.hidden; }, 6000); };
    const turn = (on) => t.page.send('Emulation.setDeviceMetricsOverride', { width: on ? height : width, height: on ? width : height, deviceScaleFactor: 1, mobile: true });
    const button = () => q(() => { const b = document.querySelector('.realm .keepsake-watch'); return !!b && !b.hidden && b.getClientRects().length > 0 && b.textContent.trim(); });
    const begins = () => t.waitFor(() => !!window.__hd.replay && window.__hd.replay.playing && !document.querySelector('.replay').hidden, 10000);
    const moment = (i, ms = 40000) => t.waitFor((n) => window.__hd.replay.index >= n || window.__hd.replay.done, ms, i);
    /** Waits until the camera has come to rest. */
    const rest = async () => {
      await q(() => { window.__cam = null; });
      await sleep(250);
      return t.waitFor(() => { const { x, y, zoom } = window.__hd.camera; const now = [x, y, zoom]; const was = window.__cam; window.__cam = now; return !!was && now.every((v, k) => Math.abs(v - was[k]) < 0.002); }, 12000);
    };
    /** Stops at moment `i` (the story stands still) and waits for the camera. */
    const standAt = async (i) => {
      await q((n) => { const bar = document.querySelector('.replay-bar'); if (window.__hd.replay.running) document.querySelector('.replay-play').click(); bar.value = String(n); bar.dispatchEvent(new Event('input')); bar.dispatchEvent(new Event('change')); }, i);
      await rest();
    };
    const inRoom = async (steps, where) => {
      for (const i of [0, steps >> 1, steps - 1]) {
        await standAt(i);
        const r = await q(ROOM);
        ok(r.past < 1 && r.used > 0.5, `${tag}: ${where}moment ${i + 1} of ${steps} lies between the title and the panel (${JSON.stringify(r)})`);
      }
    };
    try {
      ok(await t.atTitle(), `${tag}: the game opens`);
      await t.clickText('button', 'New Realm');
      ok(await t.waitFor(() => window.__hd.scene === 'world', 40000), `${tag}: a new realm`);
      await q((text, still) => { const hd = window.__hd; if (text) hd.setOption('textSize', text); hd.state.settings.reduceMotion = still; }, size.text || '', name === 'still');

      if (name === 'phone') {
        await q(STAGE, 2);
        ok(await openRealm(), `${tag}: the Realm panel opens`);
        ok((await button()) === false, `${tag}: with two conquests there is nothing to watch yet`);
        await q(() => document.querySelector('.realm .modal-close, .realm [aria-label="Close"]').click());
        await sleep(400);
      }
      await q(STAGE, 14);
      const steps = await q(WATCH);

      if (name === 'founding') {
        await q(() => window.__hd.conquerRegions(9999));
        const all = await q(WATCH);
        await openRealm();
        await sleep(1300); // the panel's button wakes with its next look at the realm
        await t.clickSel('.dynasty-found-btn');
        ok(await t.waitFor(() => { const b = document.querySelector('.ceremony:not([hidden]) .keepsake-watch'); return !!b && !b.hidden; }, 6000), `${tag}: the founding card offers it too`);
        await t.clickSel('.ceremony .keepsake-watch');
        ok(await begins(), `${tag}: and it plays from there`);
        await standAt(all - 1);
        ok(await q((n) => window.__steps[n - 1].count === document.querySelector('.replay-count').textContent && window.__steps[n - 1].owners.every((o) => o === 0), all), `${tag}: up to the whole continent`);
        await space();
        ok(await t.waitFor(() => window.__hd.replay.done && /Watch again/.test(document.querySelector('.replay-play').getAttribute('aria-label')), 8000), `${tag}: it ends`);
        await t.clickSel('.replay-close');
        ok(await t.waitFor(() => !window.__hd.replay.playing && !document.querySelector('.ceremony').hidden, 4000), `${tag}: closed, the founding card is there as before`);
        ok(await q(() => window.__hd.state.dynasty.level === 1), `${tag}: and nothing was founded`);
        continue;
      }

      ok(await openRealm(), `${tag}: the Realm panel opens`);
      ok((await button()) === 'Watch your conquest', `${tag}: the panel offers "Watch your conquest"`);

      if (name === 'load') {
        await t.page.send('Network.enable');
        await t.page.send('Network.setBlockedURLs', { urls: ['*scenes/replay.js*'] });
        await t.clickSel('.realm .keepsake-watch');
        ok(await t.waitFor(() => { const s = document.querySelector('.realm .keepsake-watch-status'); return !!s && !s.hidden && s.textContent.length > 10; }, 8000), `${tag}: when its module cannot be fetched the panel says so`);
        ok(await q(() => { const b = document.querySelector('.realm .keepsake-watch'); return b.getAttribute('aria-disabled') === 'false' && b.getAttribute('aria-busy') === 'false' && !document.documentElement.hasAttribute('data-ending'); }), `${tag}: the button is ready again, the game is there`);
        await t.page.send('Network.setBlockedURLs', { urls: [] });
        await sleep(500);
        await t.clickSel('.realm .keepsake-watch');
        ok(await begins(), `${tag}: the next press plays it`);
        ok(await q(() => { const s = document.querySelector('.realm .keepsake-watch-status'); return s.hidden || !s.textContent; }), `${tag}: and the old message is gone`);
        await t.clickSel('.replay-close');
        ok(await t.waitFor(() => !window.__hd.replay.playing, 4000), `${tag}: closed`);
        continue;
      }

      ok(await rest(), `${tag}: the map has come to rest`);
      const before = await q(REALM);
      const camera = await q(() => { const { x, y, zoom } = window.__hd.camera; return [x, y, zoom]; });
      if (mobile) await t.clickSel('.realm .keepsake-watch');
      else { await q(() => { const b = document.querySelector('.realm .keepsake-watch'); b.scrollIntoView({ block: 'center' }); b.focus(); }); await key('Enter', 'Enter', 13, '\r'); }
      ok(await begins(), `${tag}: ${mobile ? 'a tap' : 'Enter'} plays it`);
      const up = await q(() => ({ ui: getComputedStyle(document.querySelector('#ui')).visibility, focus: document.querySelector('.replay').contains(document.activeElement), title: document.querySelector('.replay-title').textContent, index: window.__hd.replay.index }));
      ok(up.ui === 'hidden' && up.focus && up.index === 0, `${tag}: the game's own controls step aside, the focus is in it, it begins at the beginning (${JSON.stringify(up)})`);

      if (name === 'desktop' || name === 'phone') {
        // the whole story, untouched but for a press on the map
        ok(await moment(steps - 1), `${tag}: it reaches its last moment by itself`);
        ok(await t.waitFor(() => window.__hd.replay.done, 8000), `${tag}: and ends`);
        await press({ x: width / 2, y: height / 2 });
        ok((await at()).done, `${tag}: a press on the picture at the end does not begin it again`);
        const seen = await q(() => {
          const wrong = window.__drawn.flatMap((d) => { const s = window.__steps[d.index]; const say = [];
            if (d.owners !== s.owners.join()) say.push(`moment ${d.index}: colours ${d.owners} for ${s.owners.join()}`);
            if (d.index < window.__steps.length - 1 && d.said.join() !== [s.year, s.text, s.count].join()) say.push(`moment ${d.index}: "${d.said.join()}"`);
            return say; });
          return { wrong, order: window.__drawn.map((d) => d.index).join(), end: document.querySelector('.replay-text').textContent, label: document.querySelector('.replay-play').getAttribute('aria-label') };
        });
        ok(seen.order === Array.from({ length: steps }, (_, i) => i).join(), `${tag}: every moment is shown once and in order (${seen.order})`);
        ok(seen.wrong.length === 0, `${tag}: the map wears the colours of the moment, the panel its words${seen.wrong.length ? `: ${seen.wrong.slice(0, 3).join('; ')}` : ''}`);
        ok(/so it stands/.test(seen.end) && seen.label === 'Watch again', `${tag}: it ends with today ("${seen.end}", ${seen.label})`);
        ok(await q(() => { const s = [...document.querySelectorAll('.replay [role="status"]')].map((e) => e.textContent).join(); return s.includes('so it stands'); }), `${tag}: the end is read out`);
        // once more, and stopped
        if (mobile) await t.clickSel('.replay-play'); else await space();
        ok(await t.waitFor(() => window.__hd.replay.running && window.__hd.replay.index <= 1, 4000), `${tag}: "Watch again" begins again`);
        await press({ x: width / 2, y: height / 2 });
        ok(!(await at()).running, `${tag}: a press on the picture holds it`);
        if (mobile) await press({ x: width / 2, y: height / 2 }); else await space();
        ok((await at()).running && !(await q(() => !!window.__hd.services.ui.regionCard.dock.offsetParent)), `${tag}: ${mobile ? 'another' : 'Space, with the mouse still there,'} lets it go on, and no region's card opened under it`);
        await moment(1);
        if (mobile) await t.clickSel('.replay-play'); else await space();
        const stopped = await at();
        await sleep(2200);
        const later = await at();
        ok(!stopped.running && !later.running && later.index === stopped.index, `${tag}: ${mobile ? 'the button' : 'Space'} holds it (${JSON.stringify([stopped, later])})`);
      }
      if (name === 'desktop') {
        await t.clickSel('.replay-play');
        ok((await at()).running, `${tag}: a click on the button lets it go on`);
        await space();
        ok(!(await at()).running, `${tag}: and Space holds it all the same`);
        await q(() => document.querySelector('.replay-play').focus());
        const was = (await at()).index;
        await key('Tab', 'Tab', 9);
        ok(await q(() => document.activeElement.classList.contains('replay-bar')), `${tag}: Tab leads to the bar`);
        await key('ArrowRight', 'ArrowRight', 39);
        await key('ArrowRight', 'ArrowRight', 39);
        await sleep(200);
        ok((await at()).index === was + 2, `${tag}: the arrow keys step through it (${was} to ${(await at()).index})`);
        await key('End', 'End', 35);
        await sleep(200);
        ok((await at()).index === steps - 1, `${tag}: End goes to today`);
      }
      if (name === 'phone') {
        await t.clickSel('.replay-play'); // it runs while the finger takes the bar
        const bar = await q(() => { const r = document.querySelector('.replay-bar').getBoundingClientRect(); return { x: r.left, y: r.top + r.height / 2, w: r.width }; });
        ok(await q(() => getComputedStyle(document.querySelector('.replay-bar')).touchAction) === 'none', `${tag}: the bar keeps a finger however steeply it sets off (the page's rule for sliders took that from it)`);
        const held = await drag({ x: bar.x + 14, y: bar.y }, { x: bar.x + bar.w * 0.6, y: bar.y }, { onHold: async () => { const a = await at(); await sleep(2000); return [a, await at()]; } });
        ok(held[0].index > steps * 0.35 && held[0].index < steps * 0.85 && held[1].index === held[0].index, `${tag}: a finger on the bar goes to the moment under it, and the story waits (${JSON.stringify(held)})`);
        ok(await t.waitFor((n) => window.__hd.replay.running && window.__hd.replay.index > n, 5000, held[1].index), `${tag}: let go, it goes on from there`);
      }
      ok((await q(FIT)).length === 0, `${tag}: all of it fits (${(await q(FIT)).join('; ')})`);
      if (name === 'still') {
        await standAt(2);
        const look = () => q(() => { const { x, y, zoom } = window.__hd.camera; const c = document.querySelector('#world'); return { cam: [x, y, zoom].join(), sum: c.getContext('2d').getImageData(0, 0, c.width, c.height).data.reduce((a, v, i) => (a + v * (i % 251)) % 1e9, 0) }; });
        await sleep(1500); // the ground is painted sharper in the first moments
        const a = await look(); await sleep(900); const b = await look();
        ok(a.sum === b.sum, `${tag}: with Reduce Motion a moment is a picture that stands still`);
        await t.clickSel('.replay-play');
        const seen = await q(() => new Promise((done) => { const cams = new Set(); const from = window.__hd.replay.index; const t0 = performance.now(); const tick = () => { const { x, y, zoom } = window.__hd.camera; cams.add([x, y, zoom].join()); if (performance.now() - t0 > 4000) done({ cams: cams.size, moved: window.__hd.replay.index - from }); else requestAnimationFrame(tick); }; tick(); }));
        ok(seen.moved >= 2 && seen.cams === 1, `${tag}: the moments follow each other and the camera does not move (${JSON.stringify(seen)})`);
        const flowed = await q(() => window.__drawn.filter((d) => d.first !== d.owners).map((d) => d.index));
        ok(flowed.length === 0, `${tag}: a region wears its new colour at once, nothing flows (${flowed.join()})`);
        await turn(true);
        const cams = await q(() => new Promise((done) => { const seen = new Set(); const t0 = performance.now(); const tick = () => { const { x, y, zoom } = window.__hd.camera; seen.add([x, y, zoom].join()); if (performance.now() - t0 > 1200) done(seen.size); else requestAnimationFrame(tick); }; tick(); }));
        const r = await q(ROOM);
        ok(r.past < 1 && cams <= 2, `${tag}: the phone turned, all of it is in sight and the camera did not glide there (${JSON.stringify(r)}, ${cams} places)`);
        await turn(false);
      } else await inRoom(steps, '');
      if (name === 'phone') {
        await turn(true);
        await rest();
        const r = await q(ROOM);
        ok(r.past < 1 && r.used > 0.5, `${tag}: the phone turned, the moment it stood at lies in its new room (${JSON.stringify(r)})`);
        await inRoom(steps, 'the phone turned, ');
        ok((await q(FIT)).length === 0, `${tag}: turned, all of it fits (${(await q(FIT)).join('; ')})`);
        await turn(false);
        await sleep(900);
      }

      if (mobile) await t.clickSel('.replay-close'); else await escape();
      ok(await t.waitFor(() => !window.__hd.replay.playing && document.querySelector('.replay').hidden, 4000), `${tag}: ${mobile ? 'the ✕' : 'Escape'} closes it`);
      await sleep(400);
      const after = await q(() => { const { x, y, zoom } = window.__hd.camera; return { cam: [x, y, zoom], realm: !document.querySelector('.realm').hidden, ui: getComputedStyle(document.querySelector('#ui')).visibility, focus: document.activeElement.className }; });
      ok(after.realm && after.ui === 'visible', `${tag}: the Realm panel is open as before`);
      ok(after.cam.every((v, i) => Math.abs(v - camera[i]) < 0.01), `${tag}: the map stands where it stood (${after.cam.map((v) => v.toFixed(2))} and ${camera.map((v) => v.toFixed(2))})`);
      if (!mobile) ok(/keepsake-watch/.test(after.focus), `${tag}: the focus is on the button that opened it ("${after.focus}")`);
      const now = await q(REALM);
      const k = [...before].findIndex((c, i) => now[i] !== c);
      ok(now === before, `${tag}: the realm is as it was${now === before ? '' : `: "...${before.slice(Math.max(0, k - 60), k + 60)}..." became "...${now.slice(Math.max(0, k - 60), k + 60)}..."`}`);

      if (name === 'phone') { // an absence while it plays: the Welcome-back card must wait, not lie unseen over everything (PLAN-PHASE20 20D)
        await t.clickSel('.realm .keepsake-watch');
        ok(await begins(), `${tag}: it plays once more`);
        // two fingers on its map zoomed the page itself, which stayed so when it was closed: the buttons lay off the screen (PLAN-PHASE21 21D)
        const spread = async (y) => {
          const fingers = (type, d) => t.page.send('Input.dispatchTouchEvent', { type, touchPoints: d ? [{ x: width / 2 - d, y, id: 1 }, { x: width / 2 + d, y, id: 2 }] : [] });
          await fingers('touchStart', 30);
          for (let d = 40; d <= 110; d += 10) { await fingers('touchMove', d); await sleep(20); }
          await fingers('touchEnd');
          await sleep(300);
          const scale = await q(() => visualViewport.scale);
          await t.page.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
          return scale;
        };
        const onMap = await spread(height / 2);
        ok(onMap === 1, `${tag}: two fingers on its map do not zoom the page (${onMap.toFixed(2)})`);
        await q(() => window.__hd.away(0.05));
        await sleep(500);
        ok(await q(() => window.__hd.replay.playing && window.__hd.services.ui.welcome.el.hidden), `${tag}: back from an absence, the replay goes on and no card lies unseen over it`);
        await t.clickSel('.replay-close');
        ok(await t.waitFor(() => !window.__hd.replay.playing, 4000), `${tag}: its ✕ still answers`);
        await sleep(400);
        await t.clickSel('.realm .modal-close, .realm [aria-label="Close"]');
        ok(await t.waitFor(() => { const e = window.__hd.services.ui.welcome.el; return !e.hidden && getComputedStyle(e).visibility === 'visible'; }, 8000), `${tag}: the map is back, and with it the Welcome-back card`);
        await sleep(600);
        const beside = await spread(height - 90); // (the map is inert under a card: the fingers land on the page's body)
        ok(beside === 1, `${tag}: nor do two fingers beside that card (${beside.toFixed(2)})`);
        await t.clickSel('.welcome-card .welcome-collect');
        ok(await t.waitFor(() => window.__hd.services.ui.welcome.el.hidden && !document.documentElement.hasAttribute('data-dialog'), 6000), `${tag}: which a press collects`);
      }
    } catch (err) {
      ok(false, `${tag}: unexpected error: ${err && err.stack}`);
    } finally {
      const errs = t.unexpected().filter((e) => name !== 'load' || !/Failed to load|ERR_BLOCKED/.test(e));
      ok(errs.length === 0, `${tag}: no console errors${errs.length ? `: ${errs[0]}` : ''}`);
      allErrors.push(...errs.map((e) => `[${tag}] ${e}`));
      await t.page.close();
    }
  }
}
