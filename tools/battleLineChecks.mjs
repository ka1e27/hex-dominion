// The top of a battle's screen (PLAN-PHASE17 17R): its line (the region, the tug-of-war bar, the clock, and the fight's twist or boss on a row of its own), the
// buttons beside it, and what hangs under it: "Paused", the name of an ability and of a fallen champion, the other running battles, the news, a rival's words.
// Every line there can be is whole on every window at every text size; nothing lies over another; and a battle begins with each of its settlements clear of all
// of it, alone and with two others running. Run by tools/check.mjs (`--only=battleline`); BATTLELINE_ONLY=360x740|768x1024|1280x720 runs one of its three pages.
import { makeOpen, look } from './robustChecks.mjs';
import { overSnow, weakWords, wordContrast } from './contrast.mjs';

/** The longest thing each kind of battle writes under its clock (scenes/battleFeatures.js, scenes/battleThrone.js). */
const LINES = [
  { kind: 'blizzard', text: 'Blizzard: slow marches, fiercer Firestorm' },
  { kind: 'throne', text: 'The Champions are down: break the Gate', frac: 1 },
  { kind: 'usurper', text: 'The Usurper has fallen: take the keep!', tone: 'good' },
  { kind: 'borrow', text: 'The Usurper borrows the Rising in 12 s' },
];
const SHORT = { kind: 'siege', text: 'Siege: take the Gate first' };
const LONGEST_NAME = 'Brambleborough'; // of world/names.js
/** The windows each page is given: phones held upright; tablets; a desktop's, at and beside the widths where the line changes its place. */
const PAGES = [
  { width: 360, height: 740, mobile: true, seed: 23, sizes: [[360, 740], [320, 568], [375, 553], [412, 915], [400, 460]] },
  { width: 768, height: 1024, mobile: true, seed: 21, sizes: [[768, 1024], [641, 900], [820, 1180]] },
  { width: 1280, height: 720, mobile: false, seed: 21, sizes: [[1280, 720], [900, 700], [961, 700], [1024, 768], [1100, 700], [1101, 700]] },
];

/** In the page: the settlements that lie, with their roofs, under one of the battle's controls or off the screen, and where each stands. */
const SITES = () => {
  const hd = window.__hd;
  const boxes = [['line', '.battle-top'], ['buttons', '.battle-topright'], ['send bar', '.battle-sendrow'], ['powers', '.power-buttons'], ['battles', '.battle-tray']]
    .map(([what, sel]) => { const n = document.querySelector(sel); const r = n && n.getBoundingClientRect(); return r && r.width && r.height ? [what, r] : null; }).filter(Boolean);
  const hidden = [];
  const at = [];
  for (const s of hd.battle.sites) {
    const p = hd.screenPosOfSite(s.id);
    at.push([p.x, p.y]);
    const top = p.y - 0.5 * hd.camera.zoom;
    const under = boxes.find(([, r]) => p.x > r.left - 4 && p.x < r.right + 4 && p.y > r.top - 4 && top < r.bottom);
    if (under) hidden.push(`a ${s.type} under the ${under[0]}`);
    else if (p.x < 0 || top < 0 || p.x > innerWidth || p.y > innerHeight) hidden.push(`a ${s.type} off the screen`);
  }
  return { hidden, at, rows: boxes.some(([what]) => what === 'battles') };
};

/** In the page: does a settlement's picture (its flag a hex above its place, its number half a hex below, 0.7 to each side: `hidesSite` in scenes/battle.js) meet the other battles' rows? */
const MEETS = () => {
  const { camera, battle, screenPosOfSite } = window.__hd;
  const r = document.querySelector('.battle-tray').getBoundingClientRect();
  const z = camera.zoom;
  return battle.sites.some((s) => { const p = screenPosOfSite(s.id); return p.x + 0.7 * z > r.left && p.x - 0.7 * z < r.right && p.y + 0.5 * z > r.top && p.y - z < r.bottom; });
};

/** In the page: what of the battle's line is off the screen, outside its pill, cut, in more rows than it needs, or meets the buttons; and whether the five powers have one row. */
const LINE = () => {
  const top = document.querySelector('.battle-top');
  const T = top.getBoundingClientRect();
  const bad = [];
  for (const n of top.querySelectorAll('.battle-region-name, .territory-bar, .battle-clock, .battle-swift, .battle-feature-text, .battle-feature-bar')) {
    const r = n.getBoundingClientRect();
    if (!r.width) continue;
    const what = n.className.split(' ')[0];
    if (r.left < 0 || r.right > innerWidth) bad.push(`${what} off the screen (${Math.round(r.left)}..${Math.round(r.right)})`);
    else if (r.left < T.left + 2 || r.right > T.right - 2) bad.push(`${what} outside its pill (${Math.round(r.left)}..${Math.round(r.right)} of ${Math.round(T.left)}..${Math.round(T.right)})`);
    if (n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).overflowX !== 'visible') bad.push(`${what} cut`);
  }
  const words = document.querySelector('.battle-feature-text');
  if (words && words.getClientRects().length) {
    const all = document.createRange();
    all.selectNodeContents(words);
    const lines = new Set([...all.getClientRects()].map((r) => Math.round(r.top))).size;
    const cs = getComputedStyle(top);
    const bar = document.querySelector('.battle-feature-bar:not([hidden])');
    const room = parseFloat(cs.maxWidth) - 2 * parseFloat(cs.paddingLeft) - 2 - (bar ? bar.getBoundingClientRect().width + 8 : 0);
    words.style.whiteSpace = 'nowrap';
    const need = all.getBoundingClientRect().width;
    words.style.whiteSpace = '';
    if (lines > 1 && need < room - 1) bad.push(`its words take ${lines} rows, though ${Math.round(need)} px fit in the ${Math.round(room)} there are`);
  }
  const B = document.querySelector('.battle-topright').getBoundingClientRect();
  if (T.right > B.left && T.left < B.right && T.bottom > B.top && T.top < B.bottom) bad.push('the pill meets the buttons');
  const rows = new Set([...document.querySelectorAll('.power-item')].map((n) => Math.round(n.getBoundingClientRect().top))).size;
  if (rows !== 1) bad.push(`the powers take ${rows} rows`);
  return { bad, words: (document.querySelector('.battle-feature-text') || {}).textContent, bar: !!document.querySelector('.battle-feature-bar:not([hidden])') };
};

/** In the page: which of the things at the top of a battle's screen lies over another, or off the screen, or leaves a hole. (The name of an ability or of a fallen champion is gone after 3 s: the news does not make room for those two.) */
const HUNG = () => {
  const parts = [];
  for (const [what, sel] of [['line', '.battle-top'], ['buttons', '.battle-topright'], ['battles', '.battle-tray'], ['Paused', '.battle-paused-tag'], ['ability', '.battle-ability-banner'], ['champion', '.battle-champion-banner'], ['news', '.toasts .toast:not(.is-out)'], ['rival', '.leader-banner[data-state="in"] > *']]) {
    for (const n of document.querySelectorAll(sel)) { const r = n.getBoundingClientRect(); if (r.width > 1 && r.height > 1) parts.push({ what, l: r.left, t: r.top, r: r.right, b: r.bottom }); }
  }
  const brief = (p) => p.what === 'ability' || p.what === 'champion';
  const late = (p) => p.what === 'news' || p.what === 'rival';
  const bad = parts.filter((p) => p.l < 0 || p.t < 0 || p.r > innerWidth || p.b > innerHeight).map((p) => `${p.what} off the screen`);
  parts.forEach((a, i) => parts.slice(i + 1).forEach((b) => {
    const w = Math.min(a.r, b.r) - Math.max(a.l, b.l);
    const h = Math.min(a.b, b.b) - Math.max(a.t, b.t);
    if (w > 1 && h > 1 && !(brief(a) && late(b)) && !(late(a) && brief(b))) bad.push(`${a.what} over ${b.what} by ${Math.round(w)}x${Math.round(h)}`);
  }));
  const news = parts.find((p) => p.what === 'news');
  const gap = news ? news.t - Math.max(...parts.filter((p) => p !== news && !brief(p) && p.l < news.r && p.r > news.l && p.t < news.t).map((p) => p.b)) : 0;
  if (gap > 20) bad.push(`${Math.round(gap)} px of nothing over the news`);
  for (const [what, sel] of [['Paused', '.battle-paused-tag'], ['ability', '.battle-ability-banner'], ['champion', '.battle-champion-banner']]) { // they stand over the field, and take no press that is meant for it
    const r = [...document.querySelectorAll(`${sel} span`)].map((n) => n.getBoundingClientRect()).find((b) => b.width > 1);
    const got = r && document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
    if (got && got.closest(sel)) bad.push(`${what} takes the press on its words`);
  }
  return { bad, kinds: [...new Set(parts.map((p) => p.what))] };
};

async function battleLine(open, BASE, ok, sleep, allErrors, { width, height, mobile, seed, sizes }) {
  const t = await open(`${BASE}/index.html?dev=1&seed=${seed}`, { width, height, mobile, init: 'window.__HD_TEST_NO_PACING = true; window.__HD_TEST_NO_BOON_MOMENTS = true;' });
  const q = (fn, ...a) => t.page.eval(fn, ...a);
  const tag = (s) => `battle line ${width}x${height}: ${s}`;
  const resize = async (w, h) => { await t.page.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile }); await sleep(250); };
  const text = async (size) => { await q((s) => window.__hd.setOption('textSize', s), size); await sleep(250); };
  const frames = () => q(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const free = (n) => q(async (k) => { const P = await import(new URL('game/meta/progression.js', document.baseURI).href); const hd = window.__hd; return P.frontier(hd.state, hd.world).filter((r) => P.attackable(hd.state, hd.world, r) && !hd.battles.list().some((b) => b.regionId === r)).slice(0, k); }, n);
  const live = async (id, press) => { // held still from its first moment on; `press`: begun as a player does it, whose press on Attack is hardly over when the battle is framed
    if (press) {
      await q((r) => window.__hd.selectRegion(r), id);
      await look(t.page, sleep);
      if (!(await t.clickText('.region-card button', 'Attack'))) return false;
    } else await q((r) => window.__hd.startBattle(r), id);
    const up = await t.waitFor((r) => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live' && window.__hd.battle && window.__hd.battle.arena.regionId === r, 20000, id);
    await q(() => { for (const b of window.__hd.battles.list()) window.__hd.battles.setGate(b.id, () => true); });
    return up;
  };
  const toMap = async (remove) => {
    await q((r) => { document.querySelector('.battle-topright button[aria-label^="Map"]').click(); if (r != null) { const b = window.__hd.battles; b.remove(b.list().find((x) => x.regionId === r).id); } }, remove);
    await t.waitFor(() => window.__hd.scene === 'world', 15000);
    await sleep(250);
  };
  /** Begins a battle in each of these regions, one after the other: the first look at it shows every settlement, and it is the look its window keeps. */
  const begins = async (ids, rows) => {
    const bad = [];
    let most = 0;
    let shown = 0;
    let small = 1;
    for (const [i, id] of ids.entries()) {
      await text(i % 2 ? 'larger' : 'normal');
      if (!(await live(id, rows))) { bad.push(`region ${id} did not begin`); continue; }
      let a = await q(SITES);
      for (let k = 0, was = ''; k < 20 && JSON.stringify(a.at) !== was; k++) { was = JSON.stringify(a.at); await sleep(100); a = await q(SITES); }
      await q(() => window.dispatchEvent(new Event('resize')));
      await frames();
      const b = await q(SITES);
      shown += a.at.length;
      most = Math.max(most, ...a.at.map((p, k) => Math.hypot(p[0] - b.at[k][0], p[1] - b.at[k][1])));
      if (rows) {
        const [counted, there] = await q(() => [Math.round(window.__counted), Math.round(document.querySelector('.battle-tray').getBoundingClientRect().height)]);
        if (counted !== there) bad.push(`region ${id}: framed for ${counted} px of rows, and there are ${there}`);
        // the same battle as if the others' rows were not there (the view gets to its place with the next picture: until then the zoom is held between two limits, and says nothing)
        const zoom = () => q(async () => {
          window.dispatchEvent(new Event('resize'));
          do await new Promise((r) => requestAnimationFrame(r)); while (window.__hd.camera.isMoving());
          return window.__hd.camera.zoom;
        });
        const beside = await zoom();
        await q(() => { const sv = window.__hd.services; window.__rows = sv.battleRows; sv.battleRows = () => null; });
        const alone = await zoom();
        const met = await q(MEETS);
        await q(() => { window.__hd.services.battleRows = window.__rows; });
        await zoom();
        small = Math.min(small, beside / alone);
        if (!met && beside < alone * 0.99) bad.push(`region ${id}: smaller for rows that cover nothing (${(beside / alone).toFixed(2)})`);
      }
      if (a.rows !== rows) bad.push(`region ${id}: ${a.rows ? 'rows' : 'no rows'}`);
      if (a.hidden.length) bad.push(`region ${id}${i % 2 ? ' at Larger text' : ''}: ${a.hidden.join(', ')}`);
      await toMap(id);
    }
    return { bad, most, shown, small, battles: ids.length };
  };
  try {
    ok(await t.atTitle(), tag('boots'));
    ok(await t.clickText('button', 'New Realm'), tag('New Realm'));
    ok(await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('the world is up'));
    // (Reduce Motion: the view cuts to a battle instead of flying to it)
    await q(() => { const hd = window.__hd; hd.hideDev(true); const s = hd.state.settings; s.hints = false; s.leaderVoices = false; s.reduceMotion = true; document.documentElement.classList.add('reduce-motion'); hd.conquerRegions(14); hd.state.stats.battlesWon = 14; });
    await sleep(1200);

    // 1. every settlement in view as a battle begins: alone, and with two others running
    const one = await begins(await free(6), false);
    ok(one.battles === 6 && !one.bad.length, tag(`${one.battles} battles begin with every settlement clear of the controls (${one.shown} settlements${one.bad.length ? `; ${one.bad.join('; ')}` : ''})`));
    const [a, b] = await free(2);
    await text('normal');
    for (const id of [a, b]) { await live(id); await toMap(); }
    await q(() => { // how much of the rows the view was framed for: what the scene was told first, after the press that began the battle
      const sv = window.__hd.services;
      const real = sv.battleRows;
      window.addEventListener('pointerdown', () => { window.__counted = null; }, true);
      sv.battleRows = () => { const r = real(); if (window.__counted == null) window.__counted = r ? r.height : 0; return r; };
    });
    if (width > 960) await resize(961, 700); // (where the rows come nearest to a battle on a desktop)
    const three = await begins(await free(6), true);
    ok(three.battles >= 4 && !three.bad.length, tag(`and ${three.battles} more, clear of two other battles' rows as well (${three.shown} settlements${three.bad.length ? `; ${three.bad.join('; ')}` : ''})`));
    ok(three.small >= (width > 960 ? 0.95 : 0.6), tag(`which take little of its size (${three.small.toFixed(2)} of what it has without them)`));
    await resize(width, height);
    ok(Math.max(one.most, three.most) <= 1, tag(`each is framed for the controls it has from the start (setting the window's size again moves nothing: ${Math.max(one.most, three.most).toFixed(1)} px)`));

    // 2. every line whole, on every window at every text size (the battle's own updates would write theirs back)
    const [c] = await free(1);
    if (!mobile) await q(() => { Object.assign(window.__hd.state.upgrades, { rally: 10, firestorm: 3, bulwark: 3, march: 3, levy: 0 }); });
    ok(await live(c), tag('a battle beside two others'));
    if (!mobile) { // the names, levels and keys of the powers, one of them still locked, against the lightest map there is (a phone's: tools/textAuditChecks.mjs)
      const weak = weakWords(await overSnow(t.page, () => wordContrast(t.page, '.battle-hud')));
      ok(!weak.length, tag(`over snow too every word on the battle's controls stands out from what is behind it${weak.length ? `; too weak: ${weak.slice(0, 6).join(' | ')}` : ''}`));
    }
    await q(() => { const hud = window.__hd.services.ui.battleHud; const { update } = hud; hud.update = (d) => update(d.feature !== undefined && window.__line !== undefined ? { ...d, feature: window.__line } : d); });
    const say = async (line) => { await q((l) => { window.__line = l; window.__hd.services.ui.battleHud.update({ feature: l }); }, line); await frames(); };
    for (const [w, h] of sizes) {
      await resize(w, h);
      const bad = [];
      let seen = 0;
      for (const size of ['normal', 'large', 'larger']) {
        await text(size);
        for (const line of [...LINES, SHORT]) {
          await say(line);
          const r = await q(LINE);
          if (r.words === line.text && r.bar === (line.frac != null)) seen += 1;
          if (r.bad.length) bad.push(`${size} "${line.text}": ${r.bad.join(', ')}`);
        }
      }
      ok(seen === 15 && !bad.length, tag(`${w}x${h}: every line is whole and in its pill, and the powers have one row, at every text size (${seen} of 15 seen${bad.length ? `; ${bad.slice(0, 4).join('; ')}` : ''})`));
    }

    // 3. what hangs under it lies over nothing, in a battle that is paused
    await resize(width, height);
    await text('normal');
    ok(await t.clickSel('.battle-topright button[aria-label^="Pause"]') && await t.waitFor(() => !!document.querySelector('.battle-paused-tag:not([hidden])'), 2000), tag('a press on Pause says so'));
    const hung = async (w, h) => {
      await resize(w, h);
      const bad = [];
      const kinds = new Set();
      for (const size of ['normal', 'larger']) {
        await text(size);
        for (const line of [null, SHORT, LINES[1]]) {
          await say(line);
          await q(() => { const { ui } = window.__hd.services; ui.battleHud.clearBanners(); ui.battleHud.showChampionBanner("Gashrok's champion has fallen!"); ui.battleHud.showAbilityBanner('Last Stand'); });
          await sleep(200);
          const banners = await q(HUNG);
          await q(() => { const { ui } = window.__hd.services; ui.battleHud.clearBanners(); document.querySelector('.battle-ability-banner').hidden = true; ui.toasts.update({ id: 'bl-news', type: 'info', icon: 'coin', message: 'Greenreach prospers', duration: 60000 }); });
          await sleep(450);
          const news = await q(HUNG);
          await q(() => { const hd = window.__hd; const f = hd.world.factions.find((x) => x.id > 1 && !x.absent); hd.services.ui.leaderBanner.update({ name: 'Gashrok', title: 'Khan', line: 'Your borders grow fat. We will see how they hold.', faction: f, durationMs: 0 }); });
          await sleep(450);
          const rival = await q(HUNG);
          await q(() => { const { ui } = window.__hd.services; ui.leaderBanner.hide(); ui.toasts.dismissId('bl-news'); });
          await sleep(350);
          for (const x of [banners, news, rival]) { for (const k of x.kinds) kinds.add(k); if (x.bad.length) bad.push(`${size}, ${line ? `"${line.text}"` : 'no line'}: ${x.bad.join(', ')}`); }
        }
      }
      return { n: kinds.size, said: bad.length ? `; ${[...new Set(bad)].slice(0, 5).join('; ')}` : '' };
    };
    for (const [w, h] of sizes) {
      const r = await hung(w, h);
      ok(r.n === 8 && !r.said, tag(`${w}x${h}: "Paused", an ability, a champion, the battles, the news and a rival's words: none lies over another (${r.n} of 8 kinds seen${r.said})`));
    }
    await say(null);

    // 4. on a phone the other battles are one line: each of them whole, to switch to, and the Delegate of the one that is watched
    if (width < 641) {
      for (const [w, h] of sizes) {
        await resize(w, h);
        const bad = [];
        for (const size of ['normal', 'large', 'larger']) {
          await text(size);
          const r = await q((name) => {
            const shown = [...document.querySelectorAll('.tray-row > *')].filter((n) => n.getClientRects().length);
            const boxes = shown.map((n) => n.getBoundingClientRect());
            const names = [...document.querySelectorAll('.tray-chip-name')].filter((n) => n.getClientRects().length);
            const cut = names.filter((n) => { const words = n.firstChild; const was = words.data; words.data = name; const range = document.createRange(); range.selectNodeContents(n); const over = range.getBoundingClientRect().right - n.getBoundingClientRect().right; words.data = was; return over > 1; }).length; // (in place, as the game writes: the press guard reports words that are replaced)
            return {
              what: shown.map((n) => `${n.closest('.is-focused') ? 'watched' : 'other'} ${n.classList.contains('tray-chip') ? 'battle' : 'delegate'}`).sort().join(', '),
              least: Math.round(Math.min(...boxes.map((x) => Math.min(x.width, x.height)))),
              high: Math.round(Math.max(...boxes.map((x) => x.bottom)) - Math.min(...boxes.map((x) => x.top))),
              off: boxes.some((x) => x.left < 0 || x.right > innerWidth), cut,
            };
          }, LONGEST_NAME);
          if (r.what !== 'other battle, other battle, watched delegate' || r.least < 44 || r.high > 60 || r.off || (r.cut && w >= 320)) bad.push(`${size}: ${JSON.stringify(r)}`);
        }
        ok(!bad.length, tag(`${w}x${h}: the two other battles and the watched one's Delegate stand in one line, each at least 44 px, the longest name whole${bad.length ? ` (${bad.join('; ')})` : ''}`));
      }
      await text('normal');
      await resize(width, height);
      const watched = await q(() => window.__hd.battles.focusedId);
      const auto = () => q((id) => window.__hd.battles.get(id).auto, watched);
      const before = await auto();
      ok(await t.clickSel('.tray-row.is-focused .tray-auto'), tag('a press on Delegate'));
      const on = await auto();
      ok(!before && on && await t.clickSel('.tray-row.is-focused .tray-auto') && !(await auto()), tag(`hands the watched battle to its commander, and a second one takes it back (${before}, ${on}, ${await auto()})`));
    }
    // (with the rows gone nothing else holds the news and a rival's words down)
    await q(() => { const b = window.__hd.battles; for (const r of b.list()) if (r.id !== b.focusedId) b.remove(r.id); });
    const alone = await hung(width, height);
    ok(alone.n === 7 && !alone.said, tag(`and the same in the only battle there is (${alone.n} of 7 kinds seen${alone.said})`));
    await say(null);

    // 5. a raid arrives while a battle is watched, and its row comes up over the view: that makes room, but not under a finger, and not once it was moved by hand
    if (width < 641) {
      await resize(width, height);
      await text('normal');
      await toMap();
      const clear = () => q(() => { const b = window.__hd.battles; for (const r of b.list()) b.remove(r.id); for (const x of document.querySelectorAll('.toasts .toast-close')) x.click(); });
      await clear();
      let best = null; // the battle that reaches highest
      for (const id of await free(5)) {
        await live(id);
        const y = await q(() => { const hd = window.__hd; const end = document.querySelector('.battle-top').getBoundingClientRect().bottom; return Math.min(...hd.battle.sites.map((s) => hd.screenPosOfSite(s.id)).filter((p) => p.x < innerWidth * 0.6).map((p) => p.y)) - end; });
        if (!best || y < best.y) best = { id, y };
        await toMap(id);
      }
      const to = await q(async () => { const F = await import(new URL('game/meta/frontier.js', document.baseURI).href); const hd = window.__hd; return F.borderingRivals(hd.state, hd.world).flatMap((r) => r.pairs).map((x) => x.to).find((r) => r !== hd.world.startRegion) ?? null; });
      const far = (a1, b1) => Math.round(Math.max(...a1.at.map((x, k) => Math.hypot(x[0] - b1.at[k][0], x[1] - b1.at[k][1]))));
      for (const how of ['nothing is pressed', 'a finger is down', 'the view was moved by hand']) {
        await live(best.id);
        await sleep(300);
        const at = { x: width * 0.94, y: height * 0.6 }; // (no settlement there: a finger that moves here moves the view)
        if (how.startsWith('the view')) await q(() => window.__hd.camera.panBy(0, 12));
        await sleep(200);
        const was = await q(SITES);
        if (how.startsWith('a finger')) await t.page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...at, id: 1 }] });
        await q((r) => window.__hd.raid(r, { sec: 1, first: true }), to);
        const came = await t.waitFor(() => window.__hd.battles.list().length === 2, 9000);
        await q(() => { for (const b of window.__hd.battles.list()) window.__hd.battles.setGate(b.id, () => true); });
        await sleep(1500);
        const is = await q(SITES);
        const d = far(was, is);
        if (how.startsWith('nothing')) ok(came && is.rows && d > 10 && !is.hidden.length, tag(`a raid arrives while a battle is watched: the view makes room for its row (${d} px${is.hidden.length ? `; ${is.hidden.join(', ')}` : ''})`));
        else if (how.startsWith('the view')) ok(came && is.rows && d <= 2, tag(`but not once ${how} (${d} px)`));
        else {
          await t.page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          await sleep(1500);
          const then = await q(SITES);
          ok(came && !is.rows && d <= 2 && then.rows && far(was, then) > 10 && !then.hidden.length, tag(`while ${how} the row waits and the view stays; both come once it has gone (${d}, then ${far(was, then)} px${then.hidden.length ? `; ${then.hidden.join(', ')}` : ''})`));
        }
        await toMap(best.id);
        await clear();
        await sleep(300);
      }
    }
  } catch (e) {
    ok(false, tag(`unexpected error: ${e && e.stack}`));
  } finally {
    const errs = t.unexpected();
    ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs[0]}` : ''}`));
    allErrors.push(...errs.map((e) => `[battle line ${width}x${height}] ${e}`));
    await t.page.close();
  }
}

export async function battleLineChecks({ launch, BASE, ok, sleep, allErrors }) {
  console.log("\n== the top of a battle's screen: its line, what hangs under it, and every settlement clear of it (a phone, a tablet, a desktop) ==");
  const open = makeOpen(launch, sleep);
  const only = process.env.BATTLELINE_ONLY;
  await Promise.all(PAGES.filter((p) => !only || only === `${p.width}x${p.height}`).map((p) => battleLine(open, BASE, ok, sleep, allErrors, p)));
}
