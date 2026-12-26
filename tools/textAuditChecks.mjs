// Phase 15B: the Large and Larger text audit (PLAN-PHASE15 §15B.2), run by tools/check.mjs (`--only=textaudit`). On a 360x740 and a 390x844 phone (touch) at
// Large and at Larger, and on two phones held sideways (PLAN-PHASE17 17Q) at the usual size and at Larger, every panel and dialog the checks can reach is
// opened and audited by auditPanel below: no text clipped or cut by an ellipsis, nothing off the screen that cannot be scrolled to, every control reachable and
// on top. The stage is set with dev hooks; the panels open by real presses where a player opens them (the HUD buttons, Settings rows, the Boon chip, the
// ceremony's Next). Shots: screenshots/phase15/ unless PHASE15_SHOTS=0.
// The region card, a battle with every power, the list of running battles, a challenge's line and result and the away report are audited at every text size and on a
// desktop too (cards below): the card was in nobody's list, and its Works were cut off (PLAN-PHASE17 17O); so were the powers' keys and levels and the regions' names
// in the list (17Q).
import { mkdir } from 'node:fs/promises';
import { makeOpen } from './robustChecks.mjs';

/** An absence with everything to tell, and a challenge's result with the longest of each part (tools/sidewaysChecks.mjs shows them too). */
export const AWAY = { timeAwaySec: 86400 * 2 + 3600 * 7, goldEarned: 1234567, capped: true, capHours: 26.4, prospered: [{ name: 'Hollowmere Crossing' }, { name: 'a' }, { name: 'b' }], awayLoss: true,
  away: 'War bands struck 4 times while you were away: 3 were beaten off, and Winterborough was lost to the Crimson Legion. Retake it from the map.' };
export const CHALLENGE_END = { met: true, title: 'Daily #87: done!', sub: "Topple the Crimson Legion's capital, Hollowmere Crossing", time: '1:12:34', crowns: 14, crownRating: 3, attempts: 12, streak: 31, extra: [['Gold', '12345']],
  stars: { n: 2, max: 3, marks: [{ text: 'Meet the goal', on: true }, { text: '85% of defenses unbroken', on: true }, { text: 'Fewer than 40 of your dead rise', on: false }] },
  share: `Hex Dominion Daily #87 · 1:12:34 · 👑👑👑 · 1st try ${'🗡️'.repeat(9)}🛡️✖️🛡️`, notes: ['A new best time for this Daily.', '+25 Renown for your realm (today’s reward).', 'New banner style: Ashen Bone. Choose it in Settings.'] };

// auditPanel(rootSel), in the page. For every panel root matching `rootSel` it reports:
//   clipped:     a text run (measured by its own Range boxes, so a word that spills out of a narrow box counts) that is not wholly inside every ancestor
//                that clips (overflow other than visible). An ellipsis counts too: the text is not whole. A scrolling ancestor does not clip (it scrolls).
//                Round corners count: a badge at the rim of a round button that clips was cut in half (the powers' key letters and levels, 17Q).
//   over:        two texts of the same layer that lie over one another (a number over its label), as far as both are to be seen.
//   broken:      a word split over two lines (`overflow-wrap: anywhere` in a column narrower than the word: "Unbroke-n").
//   off:         a text run outside the screen with no scrolling ancestor to bring it in, or a scroller / the panel itself sticking out of the screen.
//   unreachable: a button (or link, input, tab, radio) that cannot be brought on screen by scrolling it into view.
//   cut:         such a control that is not wholly between the sides of the screen and of what clips it (the gear of a 320 px phone, half off the glass).
//   covered:     such a control on screen whose centre is covered by something else (elementFromPoint misses it).
//   pushed:      a box that only clips (overflow: hidden) was scrolled to bring a control into view: something hangs out of the list inside it, and the
//                box's own top (the region card's title) is pushed out of sight.
// The scroll positions it changes to reach controls are put back afterwards.
export function auditPanel(rootSel) {
  const W = innerWidth;
  const H = innerHeight;
  const TOL = 1.5;
  const vis = (e) => e.getClientRects().length > 0 && !e.closest('[hidden]') && getComputedStyle(e).visibility !== 'hidden';
  const srOnly = (e) => !!e.closest('.visually-hidden, .sr-only') || (() => { const s = getComputedStyle(e); return s.clip === 'rect(0px, 0px, 0px, 0px)' || s.clipPath === 'inset(50%)'; })();
  const label = (e) => {
    const cls = String(e.className && e.className.baseVal != null ? e.className.baseVal : e.className || '').trim().split(/\s+/).slice(0, 2).join('.');
    return `${e.tagName.toLowerCase()}${cls ? `.${cls}` : ''}`;
  };
  const roots = [...document.querySelectorAll(rootSel)].filter(vis);
  const out = { root: rootSel, found: roots.length, clipped: [], over: [], broken: [], off: [], unreachable: [], cut: [], covered: [], pushed: [], texts: 0, controls: 0 };
  if (!roots.length) return out;
  const isScroller = (a) => { const s = getComputedStyle(a); return /(auto|scroll)/.test(s.overflowY) || /(auto|scroll)/.test(s.overflowX); };
  /** Is the point outside the box's rounded corners (its padding box l..r, t..b)? */
  const inCorner = (x, y, l, t, r, b, s) => {
    const side = (x < (l + r) / 2 ? 'Left' : 'Right'); const end = (y < (t + b) / 2 ? 'Top' : 'Bottom'); const v = s[`border${end}${side}Radius`].split(' ')[0];
    const R = Math.min(/%$/.test(v) ? (r - l) * parseFloat(v) / 100 : parseFloat(v) - parseFloat(s[`border${side}Width`]), (r - l) / 2, (b - t) / 2);
    const dx = R - (side === 'Left' ? x - l : r - x); const dy = R - (end === 'Top' ? y - t : b - y);
    return R > 0 && dx > 0 && dy > 0 && Math.hypot(dx, dy) > R + TOL;
  };
  const runs = [];
  /** The lines of a text, without the empty top and bottom of their boxes, inside what clips them; and what they scroll with (null: nothing). */
  const seen = (e, rects) => {
    if (e.checkVisibility && !e.checkVisibility({ checkOpacity: true })) return [];
    let [l, t, r, b] = [-Infinity, -Infinity, Infinity, Infinity];
    let by = null;
    for (let a = e; a && a !== document.documentElement && a !== document.body; a = a.parentElement) {
      const s = getComputedStyle(a);
      if (isScroller(a)) { by = a; break; }
      if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
      const q = a.getBoundingClientRect();
      [l, t] = [Math.max(l, q.left + a.clientLeft), Math.max(t, q.top + a.clientTop)];
      [r, b] = [Math.min(r, q.left + a.clientLeft + a.clientWidth), Math.min(b, q.top + a.clientTop + a.clientHeight)];
    }
    return rects.map((q) => [Math.max(l, q.left), Math.max(t, q.top + q.height * 0.18), Math.min(r, q.right), Math.min(b, q.bottom - q.height * 0.18)]).filter((q) => q[2] > q[0] && q[3] > q[1]).map((q) => ({ r: q, by }));
  };
  /** Has it a ground of its own below `top`: a layer that lies over the other on purpose (a button that stays at the bottom, a badge)? */
  const layer = (e, top) => { for (let a = e; a && a !== top; a = a.parentElement) { const s = getComputedStyle(a); if (s.backgroundImage !== 'none' || +(s.backgroundColor.match(/[\d.]+/g)[3] ?? 1) > 0.5) return true; } return false; };
  const saved = [];
  const save = (a) => { if (!saved.some((x) => x.a === a)) saved.push({ a, top: a.scrollTop, left: a.scrollLeft }); };
  for (const root of roots) {
    const rr = root.getBoundingClientRect();
    if (rr.left < -TOL || rr.right > W + TOL || rr.top < -TOL || rr.bottom > H + TOL) out.off.push(`${label(root)} (the panel) ${Math.round(rr.left)},${Math.round(rr.top)}..${Math.round(rr.right)},${Math.round(rr.bottom)}`);
    // 1. text runs
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const txt = n.textContent.replace(/\s+/g, ' ').trim();
      const e = n.parentElement;
      if (!txt || !e || !vis(e) || srOnly(e) || e.closest('svg, canvas, style, script')) continue;
      if (+getComputedStyle(e).opacity === 0) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      const rects = [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5);
      if (!rects.length) continue;
      out.texts += 1;
      const box = rects.reduce((b, r) => ({ l: Math.min(b.l, r.left), t: Math.min(b.t, r.top), r: Math.max(b.r, r.right), b: Math.max(b.b, r.bottom) }), { l: Infinity, t: Infinity, r: -Infinity, b: -Infinity });
      const say = `"${txt.slice(0, 32)}" (${label(e)})`;
      let scrollerX = false;
      let scrollerY = false;
      let clip = null;
      for (let a = e; a && a !== document.documentElement && a !== document.body; a = a.parentElement) {
        const s = getComputedStyle(a);
        if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
        const ar = a.getBoundingClientRect();
        const cl = ar.left + a.clientLeft; const ct = ar.top + a.clientTop;
        const cr = cl + a.clientWidth; const cb = ct + a.clientHeight;
        const sx = /(auto|scroll)/.test(s.overflowX); const sy = /(auto|scroll)/.test(s.overflowY);
        // past a scroller, an axis is reachable by scrolling: what clips beyond it (the screen-sized #ui) clips the scroller, which is checked on its own
        const checkX = !scrollerX && !sx; const checkY = !scrollerY && !sy;
        if (sx) scrollerX = true;
        if (sy) scrollerY = true;
        // half a pixel too wide for the room inside, and the last letters give way to "..." ("BULWA..."): `clientWidth` is rounded, so by the box itself
        // (a button that lays out an icon and a label never shows dots: its label takes the padding)
        const dots = s.textOverflow === 'ellipsis' && !/flex|grid/.test(s.display) && box.r > ar.right - parseFloat(s.borderRightWidth) - parseFloat(s.paddingRight) + 0.05;
        if (checkX && (box.l < cl - TOL || box.r > cr + TOL || dots)) clip = clip || `${say} ${(box.r - box.l).toFixed(1)} px wide in ${label(a)} ${(ar.width).toFixed(1)} px${s.textOverflow === 'ellipsis' ? ' (ellipsis)' : ''}`;
        if (checkY && (box.t < ct - TOL || box.b > cb + TOL)) clip = clip || `${say} ${Math.round(box.b - box.t)} px tall in ${label(a)} ${Math.round(cb - ct)} px${/-webkit-box/.test(s.display) ? ' (line clamp)' : ''}`;
        // the ends of each line, a quarter of its height above and below its middle: where the letters are, not the empty corners of their box
        if (checkX && checkY && rects.some((q) => [q.left + 1, q.right - 1].some((x) => [-0.25, 0.25].some((d) => inCorner(x, (q.top + q.bottom) / 2 + d * q.height, cl, ct, cr, cb, s))))) clip = clip || `${say} cut by the round corner of ${label(a)}`;
      }
      if (clip) out.clipped.push(clip);
      for (const line of seen(e, rects)) runs.push({ e, txt, ...line });
      if (box.b - box.t > 1.5 * rects[0].height) for (const w of n.textContent.matchAll(/[^\s\-/\u2010-\u2015]{2,}/g)) {
        if (!/\p{L}/u.test(w[0])) continue; // a row of signs may go on in the next line (a share line's swords and shields)
        range.setStart(n, w.index); range.setEnd(n, w.index + w[0].length);
        const parts = [...range.getClientRects()].filter((q) => q.width > 0.5);
        if (parts.some((q) => q.top > parts[0].top + parts[0].height / 2)) out.broken.push(`"${w[0]}" in ${say}`);
      }
      if ((!scrollerX && (box.l < -TOL || box.r > W + TOL)) || (!scrollerY && (box.t < -TOL || box.b > H + TOL))) out.off.push(`${say} at ${Math.round(box.l)},${Math.round(box.t)}..${Math.round(box.r)},${Math.round(box.b)}`);
    }
    for (let i = 0; i < runs.length; i++) for (let j = i + 1; j < runs.length; j++) {
      const [p, q] = [runs[i], runs[j]];
      if (p.e === q.e || p.by !== q.by || Math.min(p.r[2], q.r[2]) - Math.max(p.r[0], q.r[0]) < 2 || Math.min(p.r[3], q.r[3]) - Math.max(p.r[1], q.r[1]) < 1.5) continue;
      let top = p.e;
      while (!top.contains(q.e)) top = top.parentElement;
      if (!layer(p.e, top) && !layer(q.e, top)) out.over.push(`"${p.txt.slice(0, 24)}" (${label(p.e)}) and "${q.txt.slice(0, 24)}" (${label(q.e)}) by ${Math.round(Math.min(p.r[2], q.r[2]) - Math.max(p.r[0], q.r[0]))} px`);
    }
    runs.length = 0;
    // the chosen words of a list (they are no text run of the page): the width it takes by itself with them, against the width it has
    for (const c of root.querySelectorAll('select')) {
      if (!vis(c) || !c.selectedOptions[0]) continue;
      out.texts += 1;
      const alone = c.cloneNode(false);
      alone.replaceChildren(Object.assign(document.createElement('option'), { textContent: c.selectedOptions[0].textContent }));
      alone.style.cssText = 'position: fixed; left: 0; top: 0; flex: none; width: auto; min-width: 0; max-width: none; visibility: hidden';
      c.parentElement.appendChild(alone);
      const need = alone.offsetWidth;
      alone.remove();
      if (need > c.offsetWidth + 1) out.clipped.push(`"${c.selectedOptions[0].textContent}" (${label(c)}) needs ${need} px of ${c.offsetWidth}`);
    }
    // scrollers inside the panel must themselves be on screen
    for (const a of root.querySelectorAll('*')) {
      if (!vis(a) || !isScroller(a)) continue;
      let nested = false;
      for (let p = a.parentElement; p && p !== document.body; p = p.parentElement) if (isScroller(p)) { nested = true; break; }
      if (nested) continue; // inside another scroller: reachable by scrolling that one
      const r = a.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      if (r.left < -TOL || r.right > W + TOL || r.top < -TOL || r.bottom > H + TOL) out.off.push(`${label(a)} (a scroller) ${Math.round(r.left)},${Math.round(r.top)}..${Math.round(r.right)},${Math.round(r.bottom)}`);
    }
    // 2. controls: scroll each into view, then it must be on screen and on top at its centre
    const CTL = 'button, [role="button"], a[href], input:not([type="hidden"]), select, textarea, [role="tab"], [role="radio"], [role="switch"], [role="checkbox"]';
    for (const c of root.querySelectorAll(CTL)) {
      if (!vis(c) || srOnly(c)) continue;
      const s = getComputedStyle(c);
      let r = c.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || +s.opacity === 0 || s.pointerEvents === 'none') continue;
      out.controls += 1;
      for (let a = c.parentElement; a && a !== document.body; a = a.parentElement) if (isScroller(a)) save(a);
      c.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      for (let a = c.parentElement; a && a !== document.body; a = a.parentElement) {
        if (isScroller(a) || !(a.scrollTop || a.scrollLeft)) continue;
        out.pushed.push(`${label(a)} by ${Math.round(a.scrollLeft)},${Math.round(a.scrollTop)} px`);
        a.scrollTop = 0; a.scrollLeft = 0;
      }
      r = c.getBoundingClientRect();
      const name = `${label(c)} "${(c.getAttribute('aria-label') || c.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 28)}"`;
      const vx = Math.max(0, Math.min(W, r.right)) - Math.max(0, r.left);
      const vy = Math.max(0, Math.min(H, r.bottom)) - Math.max(0, r.top);
      if (vx < Math.min(r.width, 24) * 0.9 || vy < Math.min(r.height, 24) * 0.9) { out.unreachable.push(`${name} at ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}`); continue; }
      let [L, R] = [0, W];
      for (let a = c.parentElement; a && a !== document.body; a = a.parentElement) {
        if (getComputedStyle(a).overflowX === 'visible') continue;
        const l = a.getBoundingClientRect().left + a.clientLeft;
        [L, R] = [Math.max(L, l), Math.min(R, l + a.clientWidth)];
      }
      if (r.left < L - TOL || r.right > R + TOL) out.cut.push(`${name} ${Math.round(r.left)}..${Math.round(r.right)} of ${Math.round(L)}..${Math.round(R)}`);
      const x = Math.max(1, Math.min(W - 1, r.left + r.width / 2));
      const y = Math.max(1, Math.min(H - 1, r.top + r.height / 2));
      const top = document.elementFromPoint(x, y);
      const lbl = c.id ? document.querySelector(`label[for="${c.id}"]`) : null;
      if (!top || !(top === c || c.contains(top) || (lbl && (top === lbl || lbl.contains(top))) || (c.tagName === 'INPUT' && top.closest('label') === c.closest('label')))) {
        out.covered.push(`${name} under ${top ? label(top) : 'nothing'} at ${Math.round(x)},${Math.round(y)}`);
      }
    }
  }
  for (const { a, top, left } of saved) { a.scrollTop = top; a.scrollLeft = left; }
  for (const k of ['clipped', 'over', 'broken', 'off', 'unreachable', 'cut', 'covered', 'pushed']) out[k] = [...new Set(out[k])];
  return out;
}

const OUT = 'screenshots/phase15';

/** The longest names the game can give (world/names.js, config/generals.js): a region to attack, one of the player's own, and the best General there is to send. */
const longNames = async () => {
  const im = (path) => import(new URL(path, document.baseURI).href);
  const [P, G] = [await im('game/meta/progression.js'), await im('game/meta/generals.js')];
  const { state, world } = window.__hd;
  const target = P.frontier(state, world).find((id) => P.attackable(state, world, id));
  world.regions[target].name = 'Brambleborough';
  world.regions[world.startRegion].name = 'Thistleborough';
  Object.assign(G.recruitChampion(state, 4), { name: 'Bator of the Long Grass', level: 10 });
  return target;
};

async function phone(open, BASE, ok, sleep, allErrors, width, height, sizes) {
  const name = `${width}x${height}`;
  const t = await open(`${BASE}/index.html?dev=1&seed=7`, { width, height, mobile: true });
  const q = (fn, ...a) => t.page.eval(fn, ...a);
  const shoot = process.env.PHASE15_SHOTS !== '0';
  let size = 'normal';
  const tag = (s) => `text audit ${name} ${size}: ${s}`;
  const shot = async (n) => { if (shoot) await t.page.screenshot(`${OUT}/text-${name}-${size}-${n}.png`); };
  const shown = (sel) => q((s) => { const e = document.querySelector(s); return !!e && !e.hidden && !e.closest('[hidden]') && e.getClientRects().length > 0; }, sel);
  const waitShown = (sel, ms = 5000) => t.waitFor((s) => { const e = document.querySelector(s); return !!e && !e.hidden && !e.closest('[hidden]') && e.getClientRects().length > 0; }, ms, sel);
  /** Audits one panel root and reports it: the text whole and on screen, every control reachable. */
  const audit = async (what, rootSel, shotName) => {
    await sleep(350);
    const a = await q(auditPanel, rootSel);
    if (!ok(a.found > 0, tag(`${what} is open`))) return a;
    const cut = [['clipped', a.clipped], ['over one another', a.over], ['broken', a.broken], ['off screen', a.off]].filter(([, list]) => list.length).map(([why, list]) => `; ${why}: ${list.slice(0, 4).join(' | ')}`);
    ok(!cut.length, tag(`${what}: all ${a.texts} texts whole and on screen${cut.join('')}`));
    const bad = ['unreachable', 'cut', 'covered', 'pushed'].filter((k) => a[k].length).map((k) => `; ${k}: ${a[k].slice(0, 4).join(' | ')}`);
    ok(!bad.length, tag(`${what}: all ${a.controls} controls reachable and whole${bad.join('')}`));
    if (shotName) await shot(shotName);
    return a;
  };
  /** A HUD-opened panel: a real press on its button, the audit, a real press on its close. */
  const panel = async (what, btnSel, rootSel, closeSel, shotName, inside) => {
    ok(await t.clickSel(btnSel), tag(`a press on ${what}`));
    if (!(await waitShown(rootSel))) { ok(false, tag(`${what} opens`)); return; }
    await audit(what, rootSel, shotName);
    if (height > width && /^\.(realm|generals|regions)$/.test(rootSel)) { // these three hang under the gold bar, which has two rows on a narrow phone
      const under = await q((s) => Math.round(document.querySelector(s).getBoundingClientRect().top - document.querySelector('.hud').getBoundingClientRect().bottom), rootSel);
      ok(under >= 0 && under <= 30, tag(`${what} starts ${under} px under the gold bar`));
    }
    if (inside) await inside();
    await t.clickSel(closeSel);
    await t.waitFor((s) => { const e = document.querySelector(s); return !e || e.hidden || !!e.closest('[hidden]'); }, 3000, rootSel);
    await sleep(250);
  };
  const SETTINGS = '.hud .btn-icon[aria-label="Settings"]';
  try {
    ok(await t.atTitle(), tag('boots'));
    for (size of sizes) { await q((s) => window.__hd.setOption('textSize', s), size); await audit('the title', '.title-screen', '00-title'); }
    await q(() => window.__hd.setOption('textSize', 'normal'));
    ok(await t.clickText('button', 'New Realm'), tag('New Realm'));
    ok(await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('the world is up'));
    await q(() => {
      const hd = window.__hd;
      hd.hideDev(true);
      hd.state.settings.hints = false;
      hd.state.settings.leaderVoices = false; // a rival's banner would come and go across the audits
      hd.conquerRegions(8);
      hd.state.stats.battlesWon = 8;
      hd.grantGold(5e6);
    });
    await q(longNames);
    await q(() => window.__hd.services.autosave.save());
    await t.waitFor(() => !!window.__hd.challenge.kit, 15000);
    await q(() => { const r = window.__hd.challenge.record; r.bestStreak = 365; localStorage.setItem('hexdominion.v2.record', JSON.stringify(r)); }); // the hub's title has a line of its own for it
    await sleep(1200);
    for (size of sizes) {
      await q((s) => window.__hd.setOption('textSize', s), size);
      await sleep(500);
      await audit('the gold bar', '.hud');
      await panel('Settings', SETTINGS, '.settings', '.settings-close', '01-settings');
      await panel('the Realm panel', '.hud-btn[aria-label="Realm stats"]', '.realm', '.realm-close', '02-realm');
      await panel('Generals', '.hud-generals', '.generals', '.generals-close', '03-generals');
      await panel('the War Council', '.hud-btn[aria-label="War Council"]', '.council', '.council-close', '04-council');
      await panel('Regions', '.hud-regions', '.regions', '.regions-close', '05-regions');
      // Settings > Codex: the list, then a topic page
      await panel('Settings (for the Codex)', SETTINGS, '.settings', '.settings-close', null, async () => {
        ok(await t.clickSel('.settings-codex'), tag('a press on Settings > Codex'));
        if (!(await waitShown('.codex', 8000))) { ok(false, tag('the Codex opens')); return; }
        await audit('the Codex list', '.codex', '06-codex-list');
        ok(await t.clickSel('.codex-topic[data-topic="rally"]'), tag('a press on a Codex topic'));
        await audit('a Codex page', '.codex', '07-codex-page');
        await t.clickSel('.codex-close');
        await sleep(300);
      });
      // Settings > Challenges: every tab of the hub
      await panel('Settings (for the Challenges)', SETTINGS, '.settings', '.settings-close', null, async () => {
        ok(await t.clickSel('.settings-challenges'), tag('a press on Settings > Challenges'));
        if (!(await waitShown('.ch-hub', 8000))) { ok(false, tag('the Challenges hub opens')); return; }
        for (const tab of ['daily', 'scenarios', 'calendar', 'banners']) {
          await t.clickSel(`.ch-tab[data-tab="${tab}"]`);
          await audit(`the Challenges hub (${tab})`, '.ch-hub', `08-hub-${tab}`);
        }
        await t.clickSel('.ch-close');
        await sleep(300);
      });
      await events();
      await boonsAndRelic();
      await battle();
    }
    // the founding ceremony (every page) and the ending: the realm completed at Dynasty VII with the Throne once toppled, so the ceremony shows its
    // Ascension picker and the Crown choice too
    await q(() => {
      const hd = window.__hd;
      hd.completeRealm();
      hd.state.dynasty.level = Math.max(7, hd.state.dynasty.level);
      hd.state.generals.crowned = { dynasty: 6, times: 1, year: 3, at: Date.now() };
      hd.crown.devForget();
    });
    // a toppled Throne not yet seen plays its ending by itself once the map is calm: let it start, skip it (ending() below plays it on purpose)
    if (await t.waitFor(() => window.__hd.crown.playing && !!window.__hd.crown.view && window.__hd.crown.view.playing, 15000)) await q(() => window.__hd.crown.view.skip()); // (the ending's module loads on first use)
    await t.waitFor(() => !window.__hd.crown.playing, 4000);
    await sleep(800);
    for (size of sizes) {
      await q((s) => window.__hd.setOption('textSize', s), size);
      await sleep(500);
      await ceremony();
      await ending();
    }
    const errs = t.unexpected();
    ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs.slice(0, 2).join(' | ')}` : ''}`));
    allErrors.push(...errs.map((e) => `[text audit ${name}] ${e}`));
  } catch (e) {
    ok(false, tag(`unexpected error: ${e && e.stack}`));
  } finally {
    await q(() => window.__hd.setOption('textSize', 'normal')).catch(() => {});
    await t.page.close();
  }

  /** World events: each offer's toast, the Merchant's deals, a Duel accepted (a real press), fought and won: its results card. */
  async function events() {
    for (const kind of ['merchant', 'deserters', 'harvest', 'plague', 'duel']) {
      const ev = await q((k) => window.__hd.offerEvent(k), kind);
      if (!ok(!!ev, tag(`a ${kind} event is offered`))) continue;
      if (!(await waitShown('.toast[data-id="world-event"]:not(.is-out)'))) { ok(false, tag(`the ${kind} toast shows`)); continue; }
      await sleep(500);
      await audit(`the ${kind} offer`, '.toasts', `09-event-${kind}`);
      if (kind === 'merchant') {
        ok(await t.clickSel('.toast[data-id="world-event"]:not(.is-out) .toast-action:not(.toast-secondary)'), tag('a press on See deals'));
        if (await waitShown('.is-merchant .modal-panel', 4000)) await audit("the Merchant's deals", '.is-merchant .modal-panel', '10-merchant');
        else ok(false, tag("the Merchant's deals open"));
        ok(await t.clickSel('.is-merchant .modal-actions button', 'Send it away'), tag('a press on Send it away'));
        await sleep(400);
      } else if (kind === 'duel') {
        ok(await t.clickSel('.toast[data-id="world-event"]:not(.is-out) .toast-action:not(.toast-secondary)'), tag('a press on Accept the duel'));
        if (!(await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 30000))) { ok(false, tag('the Duel is fought')); continue; }
        await sleep(800);
        await audit('the Duel battle HUD', '.battle-hud', '11-duel-hud');
        await q(() => window.__hd.winBattle());
        if (await waitShown('.results-card', 20000)) { await sleep(1400); await audit("the Duel's results card", '.results-card', '12-duel-won'); }
        else ok(false, tag("the Duel's results card"));
        await t.clickSel('.results-card .results-action');
        await t.waitFor(() => window.__hd.scene === 'world', 15000);
        await sleep(1200);
      } else {
        await q(() => { const ev2 = window.__hd.state.worldEvents.pending; if (ev2) window.__hd.events.answer(ev2.id, 'decline'); });
        await sleep(600);
      }
      await q(() => { for (const b of document.querySelectorAll('.toasts .toast-close')) b.click(); });
      await sleep(500);
    }
  }

  /** A battle with everything on screen (the ability, all five powers, a fresh power's level), the Retreat question, its victory card, then a defeat's. */
  async function battle() {
    const fight = async () => {
      const id = await q(async () => {
        const P = await import(new URL('game/meta/progression.js', document.baseURI).href);
        const hd = window.__hd;
        for (const k of ['rally', 'firestorm', 'bulwark', 'march', 'levy']) hd.state.upgrades[k] = 3;
        const next = P.frontier(hd.state, hd.world).find((r) => P.attackable(hd.state, hd.world, r));
        hd.selectRegion(next);
        hd.startBattle(next);
        return next;
      });
      const live = await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 30000);
      await sleep(700);
      return ok(id != null && live, tag('a region is fought for'));
    };
    if (!(await fight())) return;
    await audit('the battle HUD', '.battle-hud', '18-battle-hud');
    ok(await t.clickSel('.battle-hud .btn-danger, .battle-hud button[aria-label*="etreat"]'), tag('a press on Retreat'));
    if (await waitShown('.modal-panel', 3000)) await audit('the Retreat question', '.modal-panel', '19-retreat');
    else ok(false, tag('the Retreat question opens'));
    await t.clickSel('.modal-actions .btn-secondary');
    await sleep(400);
    await q(() => window.__hd.winBattle());
    if (await waitShown('.results-card', 20000)) { await sleep(1600); await audit('the victory card', '.results-card', '20-victory'); } else ok(false, tag('the victory card'));
    await t.clickSel('.results-card .results-action');
    if (await waitShown('.is-recruit .modal-panel', 1500)) { // a capital fell: its champion joins
      await audit('the card of a General who joins', '.is-recruit .modal-panel', '22-recruit');
      await t.clickSel('.is-recruit .modal-actions .btn');
    }
    ok(await t.waitFor(() => window.__hd.scene === 'world', 15000), tag('back on the map'));
    await sleep(1200);
    if (!(await fight())) return;
    await q(() => window.__hd.loseBattle());
    if (await waitShown('.results-card', 20000)) { await sleep(1200); await audit('the defeat card', '.results-card', '21-defeat'); } else ok(false, tag('the defeat card'));
    await t.clickSel('.results-card .btn-secondary');
    ok(await t.waitFor(() => window.__hd.scene === 'world', 15000), tag('back on the map after the defeat'));
    await sleep(900);
  }

  /** A Boon offer opened from the HUD chip (a real press), and a Relic's claim with the longest Relic text. */
  async function boonsAndRelic() {
    await q(() => window.__hd.offerBoons());
    if (await waitShown('.hud-boon-chip', 4000)) {
      ok(await t.clickSel('.hud-boon-chip'), tag('a press on the Boon chip'));
      if (await waitShown('.boon-draft', 4000)) { await sleep(700); await audit('the Boon draft', '.boon-draft', '13-boon-draft'); }
      else ok(false, tag('the Boon draft opens'));
      await t.clickSel('.boon-draft-close');
      await sleep(500);
    } else ok(false, tag('a Boon offer shows its chip'));
    await q(async () => {
      const R = await import(new URL('game/config/relics.js', document.baseURI).href);
      const r = [...R.RELIC_LIST].sort((a, b) => b.text.length - a.text.length)[0];
      const longest = [...window.__hd.world.regions].sort((a, b) => b.name.length - a.name.length)[0];
      window.__hd.services.ui.relicClaim.play({ id: r.id, name: r.name, icon: r.icon, text: r.text.replace(/\{\w+\}/g, '2'), isNew: true, regionName: longest.name });
    });
    if (await waitShown('.relic-claim', 3000)) await audit('the Relic claim', '.relic-claim', '14-relic-claim');
    else ok(false, tag('the Relic claim plays'));
    await q(() => window.__hd.services.ui.relicClaim.skip());
    await sleep(400);
  }

  /** Realm > Found a Dynasty (real presses), every ceremony page by Next (an Edict picked on its page), then "Not yet: close". */
  async function ceremony() {
    ok(await t.clickSel('.hud-btn[aria-label="Realm stats"]'), tag('a press on the Realm panel'));
    await waitShown('.realm');
    await waitShown('.dynasty-found-btn', 5000);
    const found = await t.clickSel('.dynasty-found-btn');
    ok(found, tag(`a press on Found a Dynasty${found ? '' : ` ${JSON.stringify(await q(() => ({ realm: !!document.querySelector('.realm:not([hidden])'), btn: !!document.querySelector('.dynasty-found-btn'), dialog: document.documentElement.hasAttribute('data-dialog'), modals: [...document.querySelectorAll('[aria-modal="true"]')].filter((d) => d.getClientRects().length).map((d) => String(d.className).slice(0, 40)) })))}`}`));
    if (!(await waitShown('.ceremony', 5000))) { ok(false, tag('the ceremony opens')); return; }
    const share = await q(() => document.querySelector('.ceremony-body').clientHeight / innerHeight);
    ok(share >= 0.5, tag(`the ceremony's page has ${Math.round(share * 100)} % of the screen's height (at least 50 %)`));
    for (let i = 0; i < 6; i++) {
      const page = await q(() => document.querySelector('.ceremony').dataset.page);
      await audit(`the ceremony (${page})`, '.ceremony', `15-ceremony-${page}`);
      if (page === 'found') {
        for (const pick of ['.crown-path.is-crown', '.crown-path.is-new']) if (await shown(pick)) { await t.clickSel(pick); await audit(`the ceremony (found, ${pick.slice(12)})`, '.ceremony'); }
        break;
      }
      if (page === 'edict' && await shown('.ceremony .edict-card')) await t.clickSel('.ceremony .edict-card');
      if (page === 'challenges' && await shown('.ascension-level[data-level="1"]')) { await t.clickSel('.ascension-level[data-level="1"]'); await audit('the ceremony (challenges, Ascension 1)', '.ceremony'); }
      ok(await t.clickSel('.ceremony-next'), tag(`Next from ${page}`));
      await sleep(400);
    }
    await t.clickSel('.ceremony-close');
    await t.waitFor(() => document.querySelector('.ceremony').hidden, 3000);
    await sleep(300);
    if (await shown('.realm')) await t.clickSel('.realm-close');
    await sleep(400);
  }

  /** The ending (a toppled Throne not yet seen on this device): the Chronicle scroll and the credits. */
  async function ending() {
    await q(() => { window.__hd.crown.devForget(); window.__hd.crown.playEnding(); });
    if (!(await t.waitFor(() => !!window.__hd.crown.view && window.__hd.crown.playing && window.__hd.crown.view.playing, 15000))) { ok(false, tag('the ending plays')); return; }
    await q(() => window.__hd.crown.view.go('chronicle'));
    await sleep(900);
    await audit('the ending (the Chronicle)', '.ending-scroll', '16-ending-chronicle');
    await q(() => window.__hd.crown.view.go('credits'));
    await sleep(900);
    await audit('the ending (the credits)', '.ending-credits', '17-ending-credits');
    await q(() => window.__hd.crown.view.skip());
    await t.waitFor(() => !window.__hd.crown.playing, 4000);
    await sleep(400);
  }
}

/** The region card: your own with every Work and fortification (plain, then under Dragonscale), both choosers, and one of each kind of region to take. */
async function cards(open, BASE, ok, sleep, allErrors, width, height, mobile) {
  const t = await open(`${BASE}/index.html?dev=1&seed=7`, { width, height, mobile });
  const q = (fn, ...a) => t.page.eval(fn, ...a);
  let size = 'normal';
  const tag = (s) => `region card ${width}x${height} ${size}: ${s}`;
  const audit = async (what, root = '.region-card') => {
    await sleep(320);
    await q(() => Promise.all(document.querySelector('.hd-dock').getAnimations().map((a) => a.finished.catch(() => {})))); // slid in: on a busy machine its first frame alone may take longer
    const a = await q(auditPanel, root);
    const bad = ['clipped', 'over', 'broken', 'off', 'unreachable', 'cut', 'covered', 'pushed'].flatMap((k) => a[k].slice(0, 3).map((x) => `${k} ${x}`));
    return ok(a.found > 0 && !bad.length, tag(`${what}: all ${a.texts} texts whole, all ${a.controls} controls free${a.found ? '' : ' (not shown)'}${bad.length ? `; ${bad.join(' | ')}` : ''}`));
  };
  const own = async (works, forts, dragonscale) => {
    await q((w, f, d) => {
      const s = window.__hd.state; const r = window.__hd.world.startRegion;
      s.boons.dragonscale = d; s.prosperity[r] = 3;
      s.works[r] = w.map(([type, level]) => ({ type, level })); s.forts[r] = f.map(([type, level]) => ({ type, level }));
      window.__hd.selectRegion(null);
    }, works, forts, dragonscale);
    await sleep(120);
    await q(() => window.__hd.selectRegion(window.__hd.world.startRegion));
  };
  try {
    ok(await t.atTitle() && await t.clickText('button', 'New Realm') && await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('the world is up'));
    await q(() => { const hd = window.__hd; hd.hideDev(true); hd.state.settings.hints = false; hd.state.settings.leaderVoices = false; hd.conquerRegions(4); hd.grantGold(5e6); });
    const target = await q(longNames);
    await sleep(1200);
    for (size of ['normal', 'large', 'larger']) {
      await q((s) => window.__hd.setOption('textSize', s), size);
      await sleep(300);
      await own([['stables', 2], ['watchtower', 1], ['barracks', 2]], [['tower', 2], ['hall', 2], ['beacon', 1]], false);
      await audit('your own region');
      if (size === 'normal') { // a real press on the "..." of the Arrow Tower asks, and buys nothing (it lay under the Upgrade button)
        const before = await q(() => JSON.stringify(window.__hd.state.forts[window.__hd.world.startRegion]));
        await q(() => { const b = document.querySelector('.works-panel.is-forts .works-more'); b.scrollIntoView({ block: 'center' }); });
        await sleep(200);
        await t.clickSel('.works-panel.is-forts .works-more');
        await sleep(250);
        const seen = await q(() => ({ asks: document.querySelector('.works-panel.is-forts .works-slot').dataset.confirm === '1', forts: JSON.stringify(window.__hd.state.forts[window.__hd.world.startRegion]) }));
        ok(seen.asks && seen.forts === before, tag(`"..." beside the Arrow Tower asks about demolishing it, and buys nothing (${seen.forts})`));
      }
      await own([['market', 2], ['shrine', 1]], [['walls', 1], ['tower', 1], ['hall', 1]], true);
      await audit('your own region under Dragonscale');
      for (const [what, sel] of [['Works', '.works-panel:not(.is-forts)'], ['Fortifications', '.works-panel.is-forts']]) {
        await own([], [], false);
        await sleep(200);
        await q((s) => document.querySelector(`${s} .works-build`).click(), sel);
        await audit(`the ${what} chooser`);
      }
      const others = await q(() => {
        const { world: w, state: s } = window.__hd; const seen = new Set(); const ids = [];
        for (const r of w.regions) for (const k of s.owner[r.id] === 0 ? [] : [`type ${r.type}`, `twist ${r.twist}`]) if (!seen.has(k)) { seen.add(k); if (!ids.includes(r.id)) ids.push(r.id); }
        return ids;
      });
      for (const id of [target, ...others]) { await q((i) => { window.__hd.selectRegion(null); window.__hd.selectRegion(i); }, id); await audit(id === target ? 'a region to attack, and who commands' : `region ${id}`); }
    }
    const fight = await q((r) => { // powers with a level of two digits
      const hd = window.__hd; const { state: s, world: w } = hd;
      for (const k of ['rally', 'firestorm', 'bulwark', 'march', 'levy']) s.upgrades[k] = 10;
      s.stats.battlesWon = 8; // enough for a battle to go on while you look at the map
      s.generals.roster.at(-1).name = 'Old Keelhook'; // the longest a General goes by in the list of battles
      hd.selectRegion(null);
      hd.startBattle(r);
      return w.regions[r].name;
    }, target);
    ok(await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 30000), tag(`a battle for ${fight} with every power`));
    const sizes = async (what, root) => { for (size of ['normal', 'large', 'larger']) { await q((s) => window.__hd.setOption('textSize', s), size); await audit(what, root); } };
    await sizes('the battle', '.battle-hud');
    ok(await t.clickSel('.battle-topright [aria-label*="ap"]') && await t.waitFor(() => window.__hd.scene === 'world', 15000), tag('back to the map'));
    await sizes('the list of running battles', '.battle-tray');
    await q(() => { window.__hd.state.generals.roster.at(-1).name = 'Bator of the Long Grass'; });
    ok(await t.waitFor(() => [...document.querySelector('.tray-commander').options].some((o) => o.textContent === 'Bator'), 3000), tag(`there a General goes by the name (${await q(() => [...document.querySelector('.tray-commander').options].map((o) => o.textContent).join(', '))})`));
    // what a challenge hangs in the HUD, its result, and the away report, each with the most it can say (17Q: they were in nobody's list either)
    await q(async (away, end) => {
      const hd = window.__hd; const im = (path) => import(new URL(path, document.baseURI).href);
      const [{ createChallengeResult }, { createGoalTracker }] = [await im('game/ui/challengeResult.js'), await im('game/ui/goalTracker.js')];
      const tracker = createGoalTracker(); hd.services.ui.hud.tabsEl.prepend(tracker.el);
      const card = createChallengeResult(); document.body.appendChild(card.el);
      window.__audit = { tracker: (on) => tracker.update({ visible: on, name: 'The Fallen Rise', time: '59:59', sec: 3599, line: '12:34 / 20:00 · 123456 gold', goal: 'Earn as much gold as you can in 20 minutes' }),
        away: (on) => { hd.services.ui.welcome.update(away); hd.services.ui.welcome.el.hidden = !on; }, end: (on) => (on ? card.open(end) : card.close()) };
    }, AWAY, CHALLENGE_END);
    for (const [what, root, show] of [["a challenge's line in the HUD", '.gt', 'tracker'], ['the away report', '.welcome-card', 'away'], ["a challenge's result", '.chr', 'end']]) {
      await q((k) => window.__audit[k](true), show);
      await sizes(what, root);
      await q((k) => window.__audit[k](false), show);
      await sleep(250);
    }
    const errs = t.unexpected();
    ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs.slice(0, 2).join(' | ')}` : ''}`));
    allErrors.push(...errs.map((e) => `[region card ${width}x${height}] ${e}`));
  } catch (e) {
    ok(false, tag(`unexpected error: ${e && e.stack}`));
  } finally { await t.page.close(); }
}

/** Held upright at Large and Larger; held sideways (17Q) at the size most people have too: there it is the height that is short, whatever the text. */
const PHONES = [[360, 740, ['large', 'larger']], [390, 844, ['large', 'larger']], [740, 310, ['normal', 'larger']], [844, 340, ['normal', 'larger']]];
/** The narrowest (17S): an older iPhone SE, a phone whose whole display is zoomed, a window at 400 % zoom; and a folded one. */
const NARROW = [320, 568];
const FOLDED = [280, 653];

export async function textAuditChecks({ launch, BASE, ok, sleep, allErrors }) {
  console.log('\n== text audit: Large and Larger text on a 360x740 and a 390x844 phone, both held sideways, a 320x568 and a folded 280x653 one: every panel and dialog ==');
  await mkdir(OUT, { recursive: true });
  const open = makeOpen(launch, sleep);
  const only = process.env.TEXTAUDIT_ONLY; // a quick look while working on one of them: cards, upright, sideways, narrow
  if (!only || only === 'cards') for (const views of [[[1440, 900, false], [390, 844, true]], [[360, 740, true], [740, 310, true]]]) await Promise.all(views.map((v) => cards(open, BASE, ok, sleep, allErrors, ...v)));
  for (const [upright, name] of [[true, 'upright'], [false, 'sideways']]) {
    if (!only || only === name) await Promise.all(PHONES.filter(([w, h]) => (h > w) === upright).map((v) => phone(open, BASE, ok, sleep, allErrors, ...v)));
  }
  if (!only || only === 'narrow') {
    await Promise.all([phone(open, BASE, ok, sleep, allErrors, ...NARROW, ['normal', 'larger']), cards(open, BASE, ok, sleep, allErrors, ...NARROW, true),
      phone(open, BASE, ok, sleep, allErrors, ...FOLDED, ['normal', 'larger'])]);
  }
}
