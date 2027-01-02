// Phase 15B: the Large and Larger text audit (PLAN-PHASE15 §15B.2), run by tools/check.mjs (`--only=textaudit`). On a 360x740 and a 390x844 phone (touch) at
// Large and at Larger (the first at the usual size too), and on two phones held sideways (PLAN-PHASE17 17Q) at the usual size and at Larger, every panel and dialog the checks can reach is
// opened and audited by auditPanel below: no text clipped or cut by an ellipsis, nothing off the screen that cannot be scrolled to, every control reachable and
// on top. The stage is set with dev hooks; the panels open by real presses where a player opens them (the HUD buttons, Settings rows, the Boon chip, the
// ceremony's Next). Shots: screenshots/phase15/ unless PHASE15_SHOTS=0.
// The region card, a battle with every power, the list of running battles, a challenge's line and result and the away report are audited at every text size and on a
// desktop too (cards below): the card was in nobody's list, and its Works were cut off (PLAN-PHASE17 17O); so were the powers' keys and levels and the regions' names
// in the list (17Q).
import { mkdir } from 'node:fs/promises';
import { makeOpen } from './robustChecks.mjs';
import { overSnow, weakWords, wordContrast } from './contrast.mjs';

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
//   over:        two texts of the same layer that lie over one another (a number over its label), as far as both are to be seen; or a text under a button
//                or another box of the same panel ("Demolish Watchtower?" under its own Keep).
//   broken:      a word split over two lines (`overflow-wrap: anywhere` in a column narrower than the word: "Unbroke-n").
//   off:         a text run outside the screen with no scrolling ancestor to bring it in, or a scroller / the panel itself sticking out of the screen.
//   unreachable: a button (or link, input, tab, radio) that cannot be brought on screen by scrolling it into view.
//   cut:         such a control that is not wholly between the sides of the screen and of what clips it (the gear of a 320 px phone, half off the glass).
//   covered:     such a control on screen whose centre is covered by something else (elementFromPoint misses it).
//   small:       on a touch screen, such a control that a finger can hit over less than 44 px one way (what it reaches beyond its own box counts). Of that
//                reach a neighbour, or the end of a column of notices that scrolls, may take up to 8 px.
//   taken:       an edge of a control that answers to another one: the invisible 44 px square a small one gets for a finger lies over its visible neighbour (the ✕ of a
//                war band's notice had the last 5 px of its "Go", PLAN-PHASE18 18J).
//   spill:       a word that hangs out of its own button or tab (the chosen tab of the Challenges on every phone).
//   flush:       a word that touches the side of its own box (less than 2 px from the edge of the nearest ground or border it lies on).
//   dots:        a line that begins with the dot between two facts: it belongs to the end of the line before (a region's "Prosperity: newly held / · next in 29m", PLAN-PHASE18 18P).
//   tiny:        words smaller than 12 px on a phone, either way up (docs/DESIGN.md 7.5a; the stylesheets' `--fs-floor`).
//   unnamed:     a control without a name for a screen reader: no label, no title and no word that is shown (an icon alone).
//   corner:      a panel's close button that is not in the panel's top right corner (it had slipped into the next line of its header; a long title pushed it out).
//   sideways:    a panel (or a list in it) that is wider than its place, so it slides sideways under a finger, its right edge out of sight.
//   pushed:      a box that only clips (overflow: hidden) was scrolled to bring a control into view: something hangs out of the list inside it, and the
//                box's own top (the region card's title) is pushed out of sight.
//   unpainted:   a button with no ground of the game's: each browser gives it a grey of its own ("Play" in the list of challenges: 4.5 to 1 in Chrome, 1.5 to 1 in Safari).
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
  const out = { root: rootSel, found: roots.length, clipped: [], over: [], broken: [], off: [], unreachable: [], cut: [], covered: [], small: [], taken: [], spill: [], flush: [], tiny: [], unnamed: [], corner: [], pushed: [], unpainted: [], sideways: [], dots: [], texts: 0, controls: 0 };
  if (!roots.length) return out;
  const plain = document.body.appendChild(document.createElement('button'));
  const browsersOwn = getComputedStyle(plain).backgroundColor;
  plain.remove();
  const isScroller = (a) => { const s = getComputedStyle(a); return /(auto|scroll)/.test(s.overflowY) || /(auto|scroll)/.test(s.overflowX); };
  /** Is the point outside the box's rounded corners (its padding box l..r, t..b)? */
  const inCorner = (x, y, l, t, r, b, s) => {
    const side = (x < (l + r) / 2 ? 'Left' : 'Right'); const end = (y < (t + b) / 2 ? 'Top' : 'Bottom'); const v = s[`border${end}${side}Radius`].split(' ')[0];
    const R = Math.min(/%$/.test(v) ? (r - l) * parseFloat(v) / 100 : parseFloat(v) - parseFloat(s[`border${side}Width`]), (r - l) / 2, (b - t) / 2);
    const dx = R - (side === 'Left' ? x - l : r - x); const dy = R - (end === 'Top' ? y - t : b - y);
    return R > 0 && dx > 0 && dy > 0 && Math.hypot(dx, dy) > R + TOL;
  };
  const pen = document.createElement('canvas').getContext('2d');
  /** From where to where the letters themselves reach, of a text whose lines fill `box`: a line has room for accents and tails that these words may not have, and a browser rounds it. */
  const inkOf = (e, txt, box) => {
    const s = getComputedStyle(e); pen.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    const m = pen.measureText(s.textTransform === 'uppercase' ? txt.toUpperCase() : txt);
    return { t: box.t + Math.round(m.fontBoundingBoxAscent) - m.actualBoundingBoxAscent, b: box.b - Math.round(m.fontBoundingBoxDescent) + m.actualBoundingBoxDescent };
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
  let last = null; // where the text before ended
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
      const ink = inkOf(e, txt, box);
      let scrollerX = false;
      let scrollerY = false;
      let clip = null;
      for (let a = e; a && a !== document.documentElement && a !== document.body; a = a.parentElement) {
        const s = getComputedStyle(a);
        if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
        const ar = a.getBoundingClientRect();
        const cl = ar.left + a.clientLeft; const ct = ar.top + a.clientTop;
        const sx = /(auto|scroll)/.test(s.overflowX); const sy = /(auto|scroll)/.test(s.overflowY);
        const cr = cl + a.clientWidth; const cb = sx || sy ? ct + a.clientHeight : ar.bottom - parseFloat(s.borderBottomWidth); // (`clientHeight` is rounded)
        // past a scroller, an axis is reachable by scrolling: what clips beyond it (the screen-sized #ui) clips the scroller, which is checked on its own
        const checkX = !scrollerX && !sx; const checkY = !scrollerY && !sy;
        if (sx) scrollerX = true;
        if (sy) scrollerY = true;
        // half a pixel too wide for the room inside, and the last letters give way to "..." ("BULWA..."): `clientWidth` is rounded, so by the box itself
        // (a button that lays out an icon and a label never shows dots: its label takes the padding)
        const dots = s.textOverflow === 'ellipsis' && !/flex|grid/.test(s.display) && box.r > ar.right - parseFloat(s.borderRightWidth) - parseFloat(s.paddingRight) + 0.05;
        if (checkX && (box.l < cl - TOL || box.r > cr + TOL || dots)) clip = clip || `${say} ${(box.r - box.l).toFixed(1)} px wide in ${label(a)} ${(ar.width).toFixed(1)} px${s.textOverflow === 'ellipsis' ? ' (ellipsis)' : ''}`;
        if (checkY && (ink.t < ct - 0.5 || ink.b > cb + 0.5)) clip = clip || `${say} letters ${(ink.b - ink.t).toFixed(1)} px tall in ${label(a)} ${(cb - ct).toFixed(1)} px, ${(ink.t - ct).toFixed(1)} from its top${/-webkit-box/.test(s.display) ? ' (line clamp)' : ''}`;
        // the ends of each line, a quarter of its height above and below its middle: where the letters are, not the empty corners of their box
        if (checkX && checkY && rects.some((q) => [q.left + 1, q.right - 1].some((x) => [-0.25, 0.25].some((d) => inCorner(x, (q.top + q.bottom) / 2 + d * q.height, cl, ct, cr, cb, s))))) clip = clip || `${say} cut by the round corner of ${label(a)}`;
      }
      if (clip) out.clipped.push(clip);
      const px = parseFloat(getComputedStyle(e).fontSize);
      if ((W <= 640 || H <= 480) && px < 11.95) out.tiny.push(`${say} ${px.toFixed(1)} px`);
      const own = e.closest('button, [role="button"], [role="tab"], a[href]');
      if (own) {
        const b = own.getBoundingClientRect();
        const by = Math.max(b.left - box.l, box.r - b.right, b.top - box.t, box.b - b.bottom);
        if (by > 0.25 && !layer(e, own)) out.spill.push(`${say} by ${by.toFixed(1)} px`);
      }
      for (let a = e; a && a !== root.parentElement && !isScroller(a); a = a.parentElement) {
        const s = getComputedStyle(a);
        const seenAs = (c) => +(c.match(/[\d.]+/g)[3] ?? 1) > 0.04;
        if (s.backgroundClip === 'text') continue; // (the ground is the letters' own paint: the title, VICTORY)
        if (s.backgroundImage === 'none' && !seenAs(s.backgroundColor) && !(parseFloat(s.borderLeftWidth) && seenAs(s.borderLeftColor))) continue;
        const b = a.getBoundingClientRect();
        const room = Math.min(box.l - b.left, b.right - box.r);
        if (room < 2) out.flush.push(`${say} ${room.toFixed(1)} px from the side of ${label(a)}`);
        break;
      }
      for (const line of seen(e, rects)) runs.push({ e, txt, ...line });
      // the dot between two facts belongs to the end of a line, never to the beginning of the next
      const charAt = (i) => { range.setStart(n, i); range.setEnd(n, i + 1); return [...range.getClientRects()].find((q) => q.width > 0.5); };
      if (/[\p{L}\p{N}]/u.test(txt)) for (const d of n.textContent.matchAll(/·/g)) { // (not the ending's ornament of three dots)
        const [dot, before] = [charAt(d.index), n.textContent.slice(0, d.index).search(/\S\s*$/)];
        const p = before >= 0 ? charAt(before) : last;
        const next = dot && p && (/^vertical/.test(getComputedStyle(e).writingMode) ? dot.right <= p.left + p.width / 2 : p.bottom <= dot.top + dot.height / 2); // (written downwards, a battle's rule on a phone held sideways, the next line is the one to the left)
        if (next) out.dots.push(`"${txt.slice(Math.max(0, d.index - 18), d.index + 18)}" (${label(e)})`);
      }
      last = charAt(n.textContent.search(/\S\s*$/)) || last;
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
    for (const { e, txt, r, by } of runs) {
      if (getComputedStyle(e).pointerEvents === 'none') continue;
      const y = (r[1] + r[3]) / 2;
      const view = by ? by.getBoundingClientRect() : { left: 0, top: 0, right: W, bottom: H };
      for (const x of [r[0] + 2, (r[0] + r[2]) / 2, r[2] - 2]) {
        if (x < view.left || x > view.right || y < view.top || y > view.bottom) continue; // scrolled out of sight
        const c = document.elementFromPoint(x, y);
        if (!c || !root.contains(c) || c.contains(e) || e.contains(c)) continue;
        const b = c.getBoundingClientRect(); // (what a button reaches beyond its own box hides nothing)
        let top = c;
        let stays = false; // a head or a foot that stays while the rest scrolls under it
        while (!top.contains(e)) { stays = stays || /sticky|fixed/.test(getComputedStyle(top).position); top = top.parentElement; }
        if (!stays && x > b.left && x < b.right && y > b.top && y < b.bottom && layer(c, top)) { out.over.push(`"${txt.slice(0, 24)}" (${label(e)}) under ${label(c)}`); break; }
      }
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
    for (const a of [root, ...root.querySelectorAll('*')]) if (vis(a) && /(auto|scroll)/.test(getComputedStyle(a).overflowX) && a.scrollWidth > a.clientWidth) out.sideways.push(`${label(a)} ${a.scrollWidth} px wide in ${a.clientWidth}`);
    // 2. controls: scroll each into view, then it must be on screen and on top at its centre
    const CTL = 'button, [role="button"], a[href], input:not([type="hidden"]), select, textarea, [role="tab"], [role="radio"], [role="switch"], [role="checkbox"]';
    for (const c of root.querySelectorAll(CTL)) {
      if (!vis(c) || srOnly(c)) continue;
      const s = getComputedStyle(c);
      let r = c.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || +s.opacity === 0 || s.pointerEvents === 'none') continue;
      out.controls += 1;
      if (c.tagName === 'BUTTON' && s.backgroundImage === 'none' && s.backgroundColor === browsersOwn) out.unpainted.push(label(c));
      if (!(c.getAttribute('aria-label') || c.title || c.innerText || '').trim() && !(c.getAttribute('aria-labelledby') || '').split(' ').some((i) => i && document.getElementById(i)) && !(c.labels && c.labels.length)) out.unnamed.push(`${label(c)}${c.dataset.tab ? ` (${c.dataset.tab})` : ''}`);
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
      } else if (matchMedia('(pointer: coarse)').matches && Math.min(r.width, r.height) < 43.5 && !c.matches('.ch-day-btn')) { // (a week is seven days wide: 31 to 42 px each, and 60 high)
        c.scrollIntoView({ block: 'center', inline: 'nearest' });
        r = c.getBoundingClientRect();
        const [mx, my] = [r.left + r.width / 2, r.top + r.height / 2];
        const hit = (px, py) => { if (px < 0 || py < 0 || px >= W || py >= H) return true; const e = document.elementFromPoint(px, py); return !!e && (e === c || c.contains(e) || (c.tagName === 'INPUT' && !!c.closest('label') && c.closest('label').contains(e))); };
        const edge = []; // what lies just beyond its reach, each way
        const reach = (dx, dy) => { let n = 0; while (n < 44 && hit(mx + dx * (n + 1), my + dy * (n + 1))) n += 1; const e = document.elementFromPoint(mx + dx * (n + 1), my + dy * (n + 1)); edge.push(`${n} px to ${e ? label(e) : 'the edge'}`); return n; };
        const [w, h] = [reach(-1, 0) + reach(1, 0) + 1, reach(0, -1) + reach(0, 1) + 1];
        const laid = (side) => parseFloat(getComputedStyle(c, '::after')[side]) || 0; // the invisible square laid over a small button for a finger
        const made = Math.min(Math.max(r.width, laid('width')), Math.max(r.height, laid('height'))) > 43.5; // it is there: a neighbour may take some of it
        if (Math.min(w, h) < (made ? 35.5 : 43.5)) out.small.push(`${name} ${w}x${h} (left, right, up, down: ${edge.join(', ')})`);
      }
      const box = c.getBoundingClientRect(); // from each edge inwards: whose is it?
      for (const [side, dx, dy] of [['left', -1, 0], ['right', 1, 0], ['top', 0, -1], ['bottom', 0, 1]]) {
        let n = 0; let by = null;
        for (; n < 20; n += 1) {
          const [px, py] = [box.left + box.width / 2 + dx * (box.width / 2 - 0.5 - n), box.top + box.height / 2 + dy * (box.height / 2 - 0.5 - n)].map(Math.floor); // (whole pixels, as a press has: between two of them Safari's engine gives the next button's)
          const e = document.elementFromPoint(px, py); const o = e && e.closest(CTL);
          if (!o || o === c || o.contains(c) || c.contains(o)) break;
          const q = o.getBoundingClientRect();
          if (px > q.left && px < q.right && py > q.top && py < q.bottom) break; // (it is to be seen there: a button that stays while the list slides under it)
          by = o;
        }
        if (n > 1) out.taken.push(`${name}: ${n} px at the ${side} answer to ${label(by)} "${(by.getAttribute('aria-label') || by.textContent || '').trim().slice(0, 20)}"`);
      }
    }
  }
  for (const { a, top, left } of saved) { a.scrollTop = top; a.scrollLeft = left; }
  for (const root of roots) for (const x of root.querySelectorAll('.btn-icon[class*="-close"]')) {
    if (!vis(x)) continue;
    let box = x.parentElement; // the panel itself: the nearest box with a ground of its own
    while (box !== root && !layer(box, box.parentElement)) box = box.parentElement;
    const [p, r] = [box.getBoundingClientRect(), x.getBoundingClientRect()];
    if (p.right - r.right > 28 || p.right - r.right < 6 || r.top - p.top > 40) out.corner.push(`${label(x)} ${Math.round(p.right - r.right)} px from the right, ${Math.round(r.top - p.top)} px from the top`);
  }
  for (const k of Object.keys(out)) if (Array.isArray(out[k])) out[k] = [...new Set(out[k])];
  return out;
}

const OUT = 'screenshots/phase15';

/** Until the region's card has slid in: on a busy machine its first frame alone may take longer than any fixed wait. */
const slidIn = (q) => q(() => Promise.all(document.querySelector('.hd-dock').getAnimations().map((a) => a.finished.catch(() => {}))));
/** Four frames drawn: what measures itself after a change of size (the names under a battle's powers) does so a frame or two later, and Safari's engine without a graphics card draws only two in 320 ms. */
const drawn = (q) => q(() => new Promise((done) => { let n = 4; const frame = () => { n -= 1; if (n) requestAnimationFrame(frame); else done(); }; requestAnimationFrame(frame); }));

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

/** A realm in its 29th dynasty (17T): every Boon, Relic, Deed and trophy, most of the Legacy, every Challenge sworn, nine Generals with skills to choose and wounds,
 *  the longest names there are, gold in the hundreds of millions, a long life. All the other sections play the first hours. */
const lateRealm = async () => {
  const im = (path) => import(new URL(path, document.baseURI).href);
  const [{ DEEDS }, Deeds, { LEGACY_BRANCHES }, Legacy, { BOON_LIST }, { RELIC_LIST }, Boons, Roster, { EDICT_LIST, CHALLENGE_LIST }, Edicts, { GENERALS }] = await Promise.all(['game/config/deeds.js', 'game/meta/deeds.js', 'game/config/legacy.js', 'game/meta/legacy.js',
    'game/config/boons.js', 'game/config/relics.js', 'game/meta/boonsState.js', 'game/meta/generalsState.js', 'game/config/edicts.js', 'game/meta/edicts.js', 'game/config/generals.js'].map(im));
  const hd = window.__hd; const { state: s } = hd;
  hd.conquerRegions(20);
  const rival = hd.world.factions.findIndex((f, i) => i > 1 && f.capitalRegion >= 0 && s.owner[f.capitalRegion] === i);
  if (rival > 1) hd.conquerRegion(hd.world.factions[rival].capitalRegion); // (one Grudge is broken, the others are not)
  hd.grantGold(987654321);
  const deeds = Deeds.ensureDeeds(s);
  for (const d of DEEDS) { deeds.progress[d.key] = d.tiers.at(-1); deeds.earned[d.id] = d.tiers.length; }
  for (let f = 2; f <= 6; f += 1) deeds.progress[`capital:${f}`] = 1;
  deeds.news = [];
  const legacy = Legacy.ensureLegacy(s);
  legacy.points = 400;
  for (const b of LEGACY_BRANCHES) for (const n of b.nodes.slice(0, -2)) { legacy.nodes[n.id] = true; legacy.spent += n.cost; } // (the last two of each branch still to buy)
  Boons.ensureBoons2(s).owned = BOON_LIST.map((b) => b.id);
  Boons.ensureRelics(s).owned = RELIC_LIST.map((r) => r.id);
  Boons.ensureReliquary(s).found = RELIC_LIST.map((r) => r.id);
  for (let f = 2; f <= 6; f += 1) Roster.recruitChampion(s, f);
  for (let k = 0; k < 3; k += 1) Roster.addMercenary(s);
  const longest = (list) => [...list].sort((a, b) => b.length - a.length)[0];
  s.generals.roster.forEach((g, i) => {
    g.name = g.kind === 'marshal' ? `Marshal ${longest(GENERALS.names.marshal)}` : longest(GENERALS.names[g.kind] || [g.name]);
    Object.assign(g, { level: [10, 5, 9, 5, 10, 7, 5, 9, 5][i] || 5, xp: 120, skills: i % 2 ? [] : [0] });
    if (i % 3 === 1) g.woundedUntil = Date.now() + 5.5e6;
  });
  const edict = Edicts.ensureEdict(s);
  edict.id = [...EDICT_LIST].sort((a, b) => JSON.stringify(b).length - JSON.stringify(a).length)[0].id;
  edict.challenges = CHALLENGE_LIST.map((c) => c.id);
  s.trophies = { v: 1, 2: 3, 3: 12, 4: 1, 5: 2, 6: 4 };
  s.dynasty.level = 28;
  s.renown.points = 2500;
  for (const k of Object.keys(s.upgrades)) s.upgrades[k] = Math.max(s.upgrades[k] || 0, 12);
  Object.assign(s.stats, { battlesWon: 1234, playSec: 7654321, goldEarned: 9.87e11 });
};

async function phone(open, BASE, ok, sleep, allErrors, width, height, sizes, late = false) {
  const name = `${late ? 'late realm ' : ''}${width}x${height}`;
  const t = await open(`${BASE}/index.html?dev=1&seed=27`, { width, height, mobile: true });
  const q = (fn, ...a) => t.page.eval(fn, ...a);
  const shoot = process.env.PHASE15_SHOTS !== '0';
  let size = 'normal';
  const tag = (s) => `text audit ${name} ${size}: ${s}`;
  const shot = async (n) => { if (shoot) await t.page.screenshot(`${OUT}/text-${name.replaceAll(' ', '-')}-${size}-${n}.png`); };
  const shown = (sel) => q((s) => { const e = document.querySelector(s); return !!e && !e.hidden && !e.closest('[hidden]') && e.getClientRects().length > 0; }, sel);
  const waitShown = (sel, ms = 5000) => t.waitFor((s) => { const e = document.querySelector(s); return !!e && !e.hidden && !e.closest('[hidden]') && e.getClientRects().length > 0; }, ms, sel);
  /** Audits one panel root and reports it: the text whole and on screen, every control reachable. */
  const audit = async (what, rootSel, shotName, wordsSel = rootSel) => {
    await Promise.all([sleep(350), drawn(q)]);
    const a = await q(auditPanel, rootSel);
    if (!ok(a.found > 0, tag(`${what} is open`))) return a;
    const cut = [['clipped', a.clipped], ['over one another', a.over], ['broken', a.broken], ['off screen', a.off], ['wider than its place', a.sideways], ['out of its button', a.spill], ['at the edge of its box', a.flush], ['a dot that begins a line', a.dots], ['too small', a.tiny]].filter(([, list]) => list.length).map(([why, list]) => `; ${why}: ${list.slice(0, 4).join(' | ')}`);
    ok(!cut.length, tag(`${what}: all ${a.texts} texts whole and on screen${cut.join('')}`));
    const bad = ['unreachable', 'cut', 'covered', 'small', 'taken', 'unnamed', 'corner', 'pushed', 'unpainted'].filter((k) => a[k].length).map((k) => `; ${k}: ${a[k].slice(0, 4).join(' | ')}`);
    ok(!bad.length, tag(`${what}: all ${a.controls} controls reachable and whole${bad.join('')}`));
    if (shotName) await shot(shotName);
    if (width === 360 && size === sizes[0]) { // colours are the same on every screen: once is enough. Over snow, the lightest ground that a panel, which lets a little of the map through, can stand on
      const weak = weakWords(await overSnow(t.page, () => wordContrast(t.page, wordsSel))); // (the names under a battle's powers stand straight on the map: they had 1.5 to 1)
      ok(!weak.length, tag(`${what}: over snow too every word stands out from what is behind it${weak.length ? `; too weak: ${weak.slice(0, 4).join(' | ')}` : ''}`));
    }
    return a;
  };
  /** A set of tabs, each chosen in turn (the first again at the end): none of them moves, nor what else stands by them (`beside`). The War Council's jumped by up to 260 px on an upright phone. */
  const still = async (what, sel, beside = '') => {
    const n = await q((s) => document.querySelectorAll(s).length, sel);
    const at = new Set();
    for (let i = 0; i <= n; i += 1) {
      at.add(await q(async (s, k, by) => {
        const all = [...document.querySelectorAll(s)];
        all[k].click();
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        return [...all, ...(by ? document.querySelectorAll(by) : [])].map((e, i2) => { const r = e.getBoundingClientRect(); return `${Math.round(r.left)},${Math.round(r.top)}${i2 < all.length ? ` ${Math.round(r.width)}x${Math.round(r.height)}` : ''}`; }).join(' ');
      }, sel, i % n, beside));
    }
    ok(n > 1 && at.size === 1, tag(`${what}: choosing one of the ${n} moves nothing${at.size > 1 ? ` (${[...at].join(' | ')})` : ''}`));
  };
  /** Rows of a label and its number: the number stands at the end of its line, beside the label or, where there is no room for both, under it. */
  const atEnd = async (what, row, num) => {
    const off = await q((r, n) => [...document.querySelectorAll(r)].filter((e) => e.getClientRects().length).map((e) => { const s = getComputedStyle(e); return Math.round(e.getBoundingClientRect().right - parseFloat(s.paddingRight) - parseFloat(s.borderRightWidth) - e.querySelector(n).getBoundingClientRect().right); }), row, num);
    ok(off.length >= 4 && off.every((x) => Math.abs(x) <= 1), tag(`${what}: each of the ${off.length} numbers stands at the end of its line${off.some((x) => Math.abs(x) > 1) ? ` (${off.join(', ')} px from it)` : ''}`));
  };
  /** A HUD-opened panel: a real press on its button, the audit, a real press on its close. */
  const panel = async (what, btnSel, rootSel, closeSel, shotName, inside) => {
    ok(await t.clickSel(btnSel), tag(`a press on ${what}`));
    if (!(await waitShown(rootSel))) { ok(false, tag(`${what} opens`)); return; }
    await audit(what, rootSel, shotName);
    if (width <= 640 && /^\.(realm|generals|regions)$/.test(rootSel)) { // on an upright phone these three hang under the gold bar, which has two rows on a narrow one (elsewhere they stand in the middle, over it)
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
    if (!late && width === 390) { // the first words of the game, at the widths phones have: "... on a living hex world. Real-", and "time battles. ..." on the next line
      for (const [w, s] of [[320, 'normal'], [360, 'normal'], [375, 'normal'], [390, 'normal'], [393, 'normal'], [430, 'normal'], [375, 'larger']]) {
        await t.page.send('Emulation.setDeviceMetricsOverride', { width: w, height, deviceScaleFactor: 1, mobile: true });
        await q((to) => { window.__hd.setOption('textSize', to); return document.fonts.ready.then(() => true); }, s);
        await sleep(200);
        const lines = await q(() => {
          const out = []; let y = null; const r = document.createRange(); const words = document.createTreeWalker(document.querySelector('.title-tagline'), NodeFilter.SHOW_TEXT);
          for (let n = words.nextNode(); n; n = words.nextNode()) for (let i = 0; i < n.length; i += 1) { r.setStart(n, i); r.setEnd(n, i + 1); const b = r.getClientRects()[0]; if (!b || !b.width) continue; if (y === null || Math.abs(b.top - y) > 4) { out.push(''); y = b.top; } out[out.length - 1] += n.data[i]; }
          return out.map((l) => l.trim());
        });
        const whole = s === 'normal' ? lines.length <= 3 && lines.every((l) => l.endsWith('.')) : lines.every((l) => l.includes(' ')) && lines.filter((l) => l.endsWith('.')).length === 3;
        ok(lines.length > 1 && whole, `text audit, the title ${w} px wide, ${s} text: ${s === 'normal' ? 'a line ends where a sentence ends' : 'no word stands on a line of its own, each sentence begins a line'} (${lines.join(' / ')})`);
      }
      await t.page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true });
    }
    if (!late) for (size of sizes) { await q((s) => window.__hd.setOption('textSize', s), size); await audit('the title', '.title-screen', '00-title'); }
    await q(() => window.__hd.setOption('textSize', 'normal'));
    ok(await t.clickText('button', 'New Realm'), tag('New Realm'));
    ok(await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('the world is up'));
    await q(() => {
      const hd = window.__hd;
      hd.hideDev(true);
      hd.state.settings.hints = false;
      hd.state.settings.leaderVoices = false; // a rival's banner would come and go across the audits
    });
    if (late) await q(lateRealm);
    else await q(() => { const hd = window.__hd; hd.conquerRegions(8); hd.state.stats.battlesWon = 8; hd.grantGold(5e6); });
    if (!late) await q(longNames);
    await q(() => window.__hd.services.autosave.save());
    await t.waitFor(() => !!window.__hd.challenge.kit, 15000);
    await q(() => { const r = window.__hd.challenge.record; r.bestStreak = 365; localStorage.setItem('hexdominion.v2.record', JSON.stringify(r)); }); // the hub's title has a line of its own for it
    await sleep(1200);
    for (size of sizes) {
      await q((s) => window.__hd.setOption('textSize', s), size);
      await sleep(500);
      await audit('the gold bar', '.hud');
      if (width < 360) { // on a row of their own the five buttons share its whole width: a finger does not take the wrong one
        const gaps = await q(() => { const b = [...document.querySelectorAll('.hud-actions > *')].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect()); return b.slice(1).map((r, i) => Math.round(r.left - b[i].right)); });
        ok(gaps.length >= 4 && Math.min(...gaps) >= 6, tag(`the gold bar's ${gaps.length + 1} buttons stand ${Math.min(...gaps)} px apart (at least 6)`));
      }
      if (!late) await panel('Settings', SETTINGS, '.settings', '.settings-close', '01-settings');
      await panel('the Realm panel', '.hud-realm', '.realm', '.realm-close', '02-realm', async () => {
        await atEnd('the Realm panel', '.realm-stat', '.realm-stat-value');
        await still("the Chronicle's tabs", '.chron-seg-btn');
        if (!late) return;
        const pitch = await q(() => { const at = [...document.querySelectorAll('.boon-strip-row .boon-chip')].map((e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); return Math.min(...at.flatMap(([x, y], i) => at.slice(i + 1).map((o) => Math.hypot(o[0] - x, o[1] - y)))); });
        ok(pitch >= 43.5, tag(`the Boon chips stand ${Math.round(pitch)} px apart, middle to middle (at least 44: a finger's width each)`));
        await q(() => { [...document.querySelectorAll('.boon-chip')].at(-1).click(); document.querySelectorAll('.reliquary-slot')[1].click(); });
        await audit('the Realm panel, a Boon and a Relic explained', '.realm', '02-realm-told');
      });
      await panel('Generals', '.hud-generals', '.generals', '.generals-close', '03-generals', late && (async () => {
        await q(() => document.querySelector('.general-skill-option').click());
        await audit('Generals, a skill to confirm', '.generals', '03-generals-skill');
      }));
      await panel('the War Council', '.hud-btn[aria-label^="War Council"]', '.council', '.council-close', '04-council', async () => {
        const list = await q(() => { const e = document.querySelector('.council-list'); return { h: e.clientHeight, all: e.scrollHeight <= e.clientHeight + 1, share: Math.round(100 * e.clientHeight / innerHeight) }; });
        if (height > width) ok(list.all || list.share >= 38, tag(`the War Council shows ${list.all ? 'all its upgrades' : `${list.h} px of its upgrades, ${list.share} % of the screen (at least 38 %)`}`)); // (held sideways: tools/sidewaysChecks.mjs)
        if (height > width) { // (one list there, two beside each other on a low screen)
          const ends = await q(() => [...document.querySelectorAll('.council-list .upgrade-card-buy')].filter((e) => e.getClientRects().length).map((e) => Math.round(e.closest('.upgrade-card').getBoundingClientRect().right - e.getBoundingClientRect().right)));
          ok(ends.length >= 5 && ends.every((d) => d >= 6 && d <= 20), tag(`the War Council's ${ends.length} prices stand at the right side of their cards, those under the words too (${[...new Set(ends)].join(', ')} px from it)`));
        }
        await still("the War Council's tabs", '.council-tab', '.council-buymax, .council-list');
        for (const [i, tab] of [[1, 'Realm'], [2, 'Powers']]) {
          await q((k) => document.querySelectorAll('.council-tab')[k].click(), i);
          await audit(`the War Council (${tab})`, '.council', `04-council-${tab}`);
        }
        // what a purchase says, whole and beside the prices: an upright phone showed "Boug..." of it, at every purchase (PLAN-PHASE18 18G). It is the longest name that is sold:
        // the late realm has sworn Iron Will, which sells no powers
        const [sold, name, tab] = late ? ['recruitment', 'Recruitment', 0] : ['march', 'Forced March', 2];
        await q((k) => document.querySelectorAll('.council-tab')[k].click(), tab);
        const own = await q((id) => { const s = window.__hd.state; const was = [s.upgrades[id], s.gold]; s.upgrades[id] = 1; s.gold = 1e5; return was; }, sold);
        for (const [what, max] of [['one level', false], ['as many levels as there is gold for', true]]) {
          if (max !== await q(() => document.querySelector('.council-buymax').getAttribute('aria-pressed') === 'true')) await t.clickSel('.council-buymax');
          await sleep(300); // (the prices follow)
          ok(await t.clickSel(`.upgrade-card:not([hidden]) .upgrade-card-buy[aria-label*="${name}"]`), tag(`${name}, ${what}`));
          await t.waitFor(() => +getComputedStyle(document.querySelector('.council-status')).opacity > 0.9, 2000); // (it fades in, and stays for 4 s: the first frames after a purchase are long ones on a busy machine)
          const said = await q(() => {
            const e = document.querySelector('.council-status'); const b = e.getBoundingClientRect(); const on = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
            const under = [...document.querySelectorAll('.council-list .upgrade-card-buy')].filter((x) => x.getClientRects().length).map((x) => x.getBoundingClientRect()).filter((r) => r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top).length;
            return { words: e.textContent, seen: +getComputedStyle(e).opacity > 0.9, under, through: !!on && on !== e && !e.contains(on) };
          });
          ok(new RegExp(max ? `^Bought ${name} \\+\\d\\d levels, now level \\d\\d$` : `^Bought ${name}, level 2$`).test(said.words) && said.seen && !said.under && said.through, tag(`it says so beside the prices, and a press goes through it ${JSON.stringify(said)}`));
          await audit(`the War Council says "${said.words}"`, '.council', max ? '04-council-said' : undefined, '.council-status'); // (the strip's own words: it lies over a card for its 4 s, over "Best value" as well, and lets a press through, so nothing tells the measuring that they are covered)
        }
        await t.clickSel('.council-buymax');
        await q((id, [level, gold]) => { window.__hd.state.upgrades[id] = level; window.__hd.state.gold = gold; }, sold, own);
      });
      await panel('Regions', '.hud-regions', '.regions', '.regions-close', '05-regions', async () => {
        const rows = await q(() => [...document.querySelectorAll('.region-row')].filter((e) => e.getClientRects().length && e.querySelector('.region-row-chance')).map((e) => { // (17AK)
          const words = (s) => { const r = document.createRange(); r.selectNodeContents(e.querySelector(s)); return [...r.getClientRects()].filter((b) => b.width > 0.5); };
          const line = words('.region-row-name'); const name = { width: Math.max(...line.map((b) => b.right)) - Math.min(...line.map((b) => b.left)) }; const says = words('.region-row-chance'); const [box, by] = ['.region-row-main', '.region-row-status'].map((s) => e.querySelector(s).getBoundingClientRect());
          return { what: `${e.querySelector('.region-row-name').textContent}, ${e.querySelector('.region-row-chance').textContent}`, lines: says.length, spare: Math.round(box.width - name.width), ragged: says.some((b) => Math.abs(b.right - by.right) > 1), over: Math.round(10 * (by.right - e.getBoundingClientRect().right + parseFloat(getComputedStyle(e).paddingRight) + parseFloat(getComputedStyle(e).borderRightWidth))) / 10 };
        }));
        const odd = rows.filter((r) => (r.lines > 1 && r.spare > 1) || r.ragged || r.over > 0.5);
        ok(rows.length > 0 && !odd.length, tag(`Regions: what stands beside a name takes two lines only where the name needs the room, and stays inside its row (${rows.filter((r) => r.lines > 1).length} of ${rows.length} take two)${odd.length ? `; not: ${JSON.stringify(odd.slice(0, 3))}` : ''}`));
        if (!(await shown('.rivals-strip .grudge-meter'))) { ok(late, tag('a rival is left to hold a Grudge')); return; }
        const m = await q(() => { const e = document.querySelector('.rivals-strip .grudge-meter'); const r = (s) => e.querySelector(s).getBoundingClientRect(); const [word, num, bar, all] = [r('.grudge-label'), r('.grudge-value'), r('.grudge-track'), e.getBoundingClientRect()]; return { line: Math.round(Math.abs(word.top - num.top)), end: Math.round(all.right - num.right), bar: Math.round(bar.width) }; });
        ok(m.line <= 2 && Math.abs(m.end) <= 1 && m.bar >= 60, tag(`a rival's Grudge has its number at the end of its line, and a bar of ${m.bar} px (${m.line} px lower, ${m.end} px from the end)`));
      });
      if (late) { // the panels that fill up as a realm grows, the region card and a battle: the rest is as it was in the first hour
        for (const [what, own] of [['your own region with all it can have', true], ['a region to attack', false]]) {
          const id = await q(async (mine) => {
            const P = await import(new URL('game/meta/progression.js', document.baseURI).href);
            const hd = window.__hd; const { state: s, world: w } = hd;
            const r = mine ? w.regions.filter((x) => s.owner[x.id] === 0).sort((a, b) => (b.feature ? 1 : 0) - (a.feature ? 1 : 0))[0].id : P.frontier(s, w).find((x) => P.attackable(s, w, x));
            if (mine) { s.prosperity[r] = 2; s.conqueredAt[r] = Date.now() - 3.2 * 3.6e6; } // "Prosperity II · +10% income · next in 4h 48m"
            hd.selectRegion(null); hd.selectRegion(r);
            return r;
          }, own);
          if (!ok(id != null, tag(`there is ${what}`))) continue;
          await sleep(320);
          await slidIn(q);
          await audit(what, '.region-card', own ? '23-region-own' : '24-region-attack');
          if (own) continue;
          const beside = await q(() => { const [a, b] = ['.intel-emblem', '.intel-emblem + span'].map((s) => document.querySelector(`.region-card ${s}`).getBoundingClientRect()); return a.right <= b.left && a.top >= b.top - 2 && a.bottom <= b.bottom + 2; });
          ok(beside, tag("the rival's emblem stands beside what is said of it, not on a line of its own"));
        }
        await q(() => window.__hd.selectRegion(null));
        await battle();
        continue;
      }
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
        await still("the Challenges' tabs", '.ch-tab');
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
      hd.completeRealm({ celebrate: true });
      hd.state.dynasty.level = Math.max(7, hd.state.dynasty.level);
      hd.state.generals.crowned = { dynasty: 6, times: 1, year: 3, at: Date.now() };
      hd.crown.devForget();
    });
    // a toppled Throne not yet seen plays its ending by itself once the map is calm: let it start, skip it (ending() below plays it on purpose)
    if (await t.waitFor(() => window.__hd.crown.playing && !!window.__hd.crown.view && window.__hd.crown.view.playing, 15000)) await q(() => window.__hd.crown.view.skip()); // (the ending's module loads on first use)
    await t.waitFor(() => !window.__hd.crown.playing, 4000);
    await sleep(800);
    const card = await waitShown('.is-continent', 12000); // the card of a continent that is whole (PLAN-PHASE24 24G): read in every size, then Stay a while
    ok(card, tag('the card of a whole continent comes'));
    for (size of sizes) {
      await q((s) => window.__hd.setOption('textSize', s), size);
      await sleep(500);
      if (!(await shown('.is-continent'))) continue;
      await audit('the card of a whole continent', '.is-continent', '15-continent');
      if (size !== sizes[sizes.length - 1]) continue;
      ok(await t.clickText('.is-continent button', 'Stay a while'), tag('a press on Stay a while'));
      await sleep(600);
    }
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

  /** World events: each offer's toast, the Merchant's deals, a Duel accepted (a real press), fought and won: its results card. Before them the notices of a war band and of a
   *  Vendetta, each with a "Go" beside its ✕. */
  async function events() {
    for (const [what, name] of [['raid', 'a war band'], ['vendetta', 'a Vendetta']]) {
      const was = await q((k) => { const hd = window.__hd; const grudges = JSON.stringify(hd.state.grudges || {}); if (k === 'raid') hd.raid(null, { sec: 90 }); else hd.vendetta(undefined, { sec: 90 }); return grudges; }, what);
      if (await waitShown('.toast[data-id^="raid-"]:not(.is-out) .toast-action')) { await sleep(500); await audit(`the notice of ${name}`, '.toasts', `09-notice-${what}`); } else ok(false, tag(`the notice of ${name} shows`));
      if (width < 360) { // beside them a long region's name left no room for "Go" and the ✕ (PLAN-PHASE18 18P)
        const at = await q(() => {
          const n = [...document.querySelectorAll('.toast:not(.is-out)')].find((e) => e.querySelector('.toast-action')); const [box, go, x, words] = [n, ...['.toast-action', '.toast-close', '.toast-message'].map((c) => n.querySelector(c))].map((e) => e.getBoundingClientRect());
          const m = n.querySelector('.toast-message'); const letters = document.createRange(); letters.selectNodeContents(m); // (a long name on a line below the ✕ may reach under it)
          const clear = parseFloat(getComputedStyle(m).paddingRight) >= x.width && [...letters.getClientRects()].every((l) => l.top >= x.bottom || l.right <= x.left);
          return { under: go.top >= words.bottom, wide: Math.round((100 * go.width) / box.width), corner: x.top - box.top < 10 && box.right - x.right < 10, clear };
        });
        ok(at.under && at.wide >= 60 && at.corner && at.clear, tag(`the notice of ${name}: its button under the words and nearly as wide as they are, its ✕ in the corner, clear of them ${JSON.stringify(at)}`));
      }
      await q((g) => { const { state, services } = window.__hd; for (const r of state.frontier.incoming.splice(0)) services.ui.toasts.dismissId(`raid-${r.id}`); state.frontier.cooldown = {}; if (state.grudges) Object.assign(state.grudges, JSON.parse(g)); }, was);
      await sleep(500);
    }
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
    if (await waitShown('.results-card', 20000)) {
      await sleep(1600);
      await audit('the victory card', '.results-card', '20-victory');
      const figures = await q(() => [...document.querySelectorAll('.results-stat span')].map((e) => { const r = document.createRange(); r.selectNodeContents(e); return { text: e.textContent, lines: new Set([...r.getClientRects()].map((b) => Math.round(b.top))).size }; }));
      const broken = figures.filter((f) => f.lines > 1);
      if (await q(() => innerWidth >= 360 && getComputedStyle(document.documentElement).fontSize === '16px')) ok(figures.length >= 4 && !broken.length, tag(`the victory card: each of its ${figures.length} figures on one line${broken.length ? ` (${broken.map((f) => f.text).join(' | ')})` : ''}`)); // PLAN-PHASE22 22D
    } else ok(false, tag('the victory card'));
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
    await q(async () => { // a cursed one, a legendary and a rare: every frame and glow there is, each with the longest words of its kind
      const { BOON_LIST } = await import(new URL('game/config/boons.js', document.baseURI).href);
      const longest = (fits) => BOON_LIST.filter(fits).sort((a, b) => b.text.length - a.text.length)[0].id;
      window.__hd.offerBoons([longest((b) => b.cursed), longest((b) => b.rarity === 'legendary'), longest((b) => b.rarity === 'rare' && !b.cursed)]);
    });
    if (await waitShown('.hud-boon-chip', 4000)) {
      ok(await t.clickSel('.hud-boon-chip'), tag('a press on the Boon chip'));
      if (await waitShown('.boon-draft', 4000)) { await sleep(700); await audit('the Boon draft', '.boon-draft', '13-boon-draft'); }
      else ok(false, tag('the Boon draft opens'));
      await t.clickSel('.boon-draft-close');
      await sleep(500);
    } else ok(false, tag('a Boon offer shows its chip'));
    await q(holdMoments);
    await q(async () => {
      const R = await import(new URL('game/config/relics.js', document.baseURI).href);
      const r = [...R.RELIC_LIST].sort((a, b) => b.text.length - a.text.length)[0];
      const longest = [...window.__hd.world.regions].sort((a, b) => b.name.length - a.name.length)[0];
      window.__hd.services.ui.relicClaim.play({ id: r.id, name: r.name, icon: r.icon, text: r.text.replace(/\{\w+\}/g, '2'), isNew: true, regionName: longest.name });
    });
    if (await waitShown('.relic-claim', 3000)) { await q(arrived, '.relic-claim'); await audit('the Relic claim', '.relic-claim', '14-relic-claim'); }
    else ok(false, tag('the Relic claim plays'));
    await q(() => window.__hd.services.ui.relicClaim.skip());
    await sleep(400);
  }

  /** Realm > Found a Dynasty (real presses), every ceremony page by Next (an Edict picked on its page), then "Not yet: close". */
  async function ceremony() {
    ok(await t.clickSel('.hud-realm'), tag('a press on the Realm panel'));
    await waitShown('.realm');
    await waitShown('.dynasty-found-btn', 5000);
    const found = await t.clickSel('.dynasty-found-btn');
    ok(found, tag(`a press on Found a Dynasty${found ? '' : ` ${JSON.stringify(await q(() => ({ realm: !!document.querySelector('.realm:not([hidden])'), btn: !!document.querySelector('.dynasty-found-btn'), dialog: document.documentElement.hasAttribute('data-dialog'), modals: [...document.querySelectorAll('[aria-modal="true"]')].filter((d) => d.getClientRects().length).map((d) => String(d.className).slice(0, 40)) })))}`}`));
    if (!(await waitShown('.ceremony', 5000))) { ok(false, tag('the ceremony opens')); return; }
    const page1 = await q(() => { const e = document.querySelector('.ceremony-body'); return { share: e.clientHeight / innerHeight, all: e.scrollHeight <= e.clientHeight + 1 }; });
    ok(page1.all || page1.share >= 0.5, tag(`the ceremony's page ${page1.all ? 'is shown whole' : `has ${Math.round(page1.share * 100)} % of the screen's height (at least 50 %)`}`));
    for (let i = 0; i < 6; i++) {
      const page = await q(() => document.querySelector('.ceremony').dataset.page);
      await audit(`the ceremony (${page})`, '.ceremony', `15-ceremony-${page}`);
      if (page === 'found') {
        for (const pick of ['.crown-path.is-crown', '.crown-path.is-new']) if (await shown(pick)) { await t.clickSel(pick); await audit(`the ceremony (found, ${pick.slice(12)})`, '.ceremony'); }
        break;
      }
      if (await shown('.ceremony-stat')) await atEnd(`the ceremony (${page})`, '.ceremony-stat', '.ceremony-stat-value');
      if (page === 'legacy' && await shown('.legacy-tab')) await still('the Legacy tabs', '.legacy-tab');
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

/** In the page: a Relic's claim and a Duo's reveal leave by themselves after 3 to 3.6 s. From here on they stay until they are skipped, however long it takes to measure them (on a busy machine the words had
 *  faded before their picture was taken). */
export const holdMoments = () => {
  for (const name of ['relicClaim', 'duoReveal']) {
    const moment = window.__hd.services.ui[name];
    const { play } = moment;
    moment.play = (d) => {
      const real = window.setTimeout;
      window.setTimeout = (fn, ms, ...a) => (ms >= 3000 ? 0 : real(fn, ms, ...a));
      try { play(d); } finally { window.setTimeout = real; }
    };
  }
};
/** In the page: what comes in under `sel` has arrived. */
export const arrived = (sel) => Promise.all(document.querySelector(sel).getAnimations({ subtree: true }).filter((a) => a.effect.getComputedTiming().endTime < Infinity).map((a) => a.finished.catch(() => {}))).then(() => true);

/** The region card: your own with every Work and fortification (plain, then under Dragonscale), both choosers, and one of each kind of region to take. */
async function cards(open, BASE, ok, sleep, allErrors, width, height, mobile) {
  const t = await open(`${BASE}/index.html?dev=1&seed=27`, { width, height, mobile });
  const q = (fn, ...a) => t.page.eval(fn, ...a);
  let size = 'normal';
  const tag = (s) => `region card ${width}x${height} ${size}: ${s}`;
  const audit = async (what, root = '.region-card') => {
    await Promise.all([sleep(320), drawn(q)]);
    await slidIn(q);
    const a = await q(auditPanel, root);
    const bad = Object.keys(a).filter((k) => Array.isArray(a[k])).flatMap((k) => a[k].slice(0, 3).map((x) => `${k} ${x}`));
    if (width === 360 && size === 'normal') bad.push(...weakWords(await overSnow(t.page, () => wordContrast(t.page, root))).slice(0, 4).map((x) => `too weak: ${x}`)); // (once: the colours are the same everywhere; over snow, the lightest ground there is)
    return ok(a.found > 0 && !bad.length, tag(`${what}: all ${a.texts} texts whole, all ${a.controls} controls free${a.found ? '' : ' (not shown)'}${bad.length ? `; ${bad.join(' | ')}` : ''}`));
  };
  const screen = (w, h) => t.page.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: true });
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
      await own([['watchtower', 3]], [], false);
      await sleep(200);
      const asks = await q(() => {
        const row = document.querySelector('.works-panel:not(.is-forts) .works-slot'); const box = (sel) => (sel ? row.querySelector(sel) : row).getBoundingClientRect(); const { height } = box();
        row.querySelector('.works-more').click();
        return { grown: Math.round(box().height - height), beside: box('.works-confirm-actions').top < box('.works-confirm-text').bottom - 2 };
      });
      if (size === 'normal' && width >= 360 && height > 480) ok(asks.beside, tag(`when it asks about demolishing, Keep and Demolish stand beside the question (its row grows by ${asks.grown} px)`)); // (under it that is 27 to 36 px)
      const ends = await q(() => { const row = document.querySelector('.works-slot[data-confirm="1"]'); const s = getComputedStyle(row); const r = row.getBoundingClientRect(); return Math.round(r.right - parseFloat(s.paddingRight) - parseFloat(s.borderRightWidth) - row.querySelector('.works-confirm-actions').getBoundingClientRect().right); });
      await audit('"Demolish Watchtower? Refund ..." and its two buttons');
      ok(Math.abs(ends) <= 1, tag(`Keep and Demolish stand at the end of their line (${ends} px from it)`));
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
    if (width === 740) { // and on a long phone held sideways, where the card is no wider and the letters are larger (PLAN-PHASE21 21F)
      await screen(932, 430);
      await sleep(400);
      await q((i) => { window.__hd.selectRegion(null); window.__hd.selectRegion(i); }, target);
      await audit('who commands, on a screen of 932 px');
      await screen(width, height);
      await sleep(400);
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
    const sizes = async (what, root, also) => { for (size of ['normal', 'large', 'larger']) { await q((s) => window.__hd.setOption('textSize', s), size); await audit(what, root); if (also) await also(); } };
    const upright = height > width && width < 640;
    const sendRow = async (w = width) => { // each line of it takes 60 px from the battle
      if (!upright) return;
      const row = await q(() => [...document.querySelectorAll('.battle-sendrow > *')].filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return Math.round((r.top + r.bottom) / 2); }));
      const most = w < 320 || (w < 344 && size === 'larger') ? 2 : 1;
      ok(row.length === 3 && new Set(row).size <= most, tag(`the ability, Auto and the four sizes take ${new Set(row).size} line${new Set(row).size > 1 ? 's' : ''}${w === width ? '' : ` on a screen of ${w} px`} (at most ${most})`));
    };
    await sizes('the battle', '.battle-hud', () => sendRow());
    if (width === 360) { // and on the narrowest that keeps them in one line at every size of text: the outer screen of a folding phone
      await screen(344, 882);
      await sizes('the battle on a screen of 344 px', '.battle-hud', () => sendRow(344));
      await screen(width, height);
      await sleep(400);
    }
    ok(await t.clickSel('.battle-topright [aria-label*="ap"]') && await t.waitFor(() => window.__hd.scene === 'world', 15000), tag('back to the map'));
    await sizes('the list of running battles', '.battle-tray', async () => { // two lines a battle: its name, then the sword, the bar and the clock
      if (width >= 360) return;
      const c = await q(() => { const e = document.querySelector('.tray-chip'); const r = (s) => { const b = e.querySelector(s).getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; }; return { h: e.getBoundingClientRect().height, name: r('.tray-chip-name'), sword: r('.tray-chip-icon'), bar: r('.tray-chip-bar'), clock: r('.tray-chip-clock') }; });
      const inLine = [c.sword, c.bar, c.clock].every((x, i, all) => x.t >= c.name.b - 1 && (!i || x.l >= all[i - 1].r));
      ok(c.h <= 62 && inLine && c.bar.r - c.bar.l >= 16, tag(`a battle's row is ${Math.round(c.h)} px high (at most 62), under its name the sword, a bar of ${Math.round(c.bar.r - c.bar.l)} px and the clock`));
    });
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
    // one of the player's own that a war band marches on: its "Go" was 42 px wide (PLAN-PHASE18 18N)
    const marched = await q(() => {
      const hd = window.__hd;
      for (const b of [...hd.battles.list()]) hd.battles.remove(b.id);
      hd.conquerRegions(4);
      const raid = hd.raid(null, { sec: 900 });
      if (raid) hd.selectRegion(raid.toRegionId);
      return !!raid;
    });
    await sleep(900);
    await q(() => { for (const b of document.querySelectorAll('.toasts .toast-close')) b.click(); });
    ok(marched && await t.waitFor(() => { const g = document.querySelector('.region-card-threat-btn'); return !!g && g.getClientRects().length > 0; }, 4000), tag('a war band marches on one of your regions'));
    await sizes('that region', '.region-card');
    const errs = t.unexpected();
    ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs.slice(0, 2).join(' | ')}` : ''}`));
    allErrors.push(...errs.map((e) => `[region card ${width}x${height}] ${e}`));
  } catch (e) {
    ok(false, tag(`unexpected error: ${e && e.stack}`));
  } finally { await t.page.close(); }
}

/** Held upright at Large and Larger, the narrower one at the size most people have too (17AK: two faults were to be seen there and nowhere else). Held sideways (17Q) at
 *  that size and at Larger: there it is the height that is short, whatever the text. */
const PHONES = [[360, 740, ['normal', 'large', 'larger']], [390, 844, ['large', 'larger']], [740, 310, ['normal', 'larger']], [844, 340, ['normal', 'larger']]];
/** The narrowest (17S): an older iPhone SE, a phone whose whole display is zoomed, a window at 400 % zoom; and a folded one. */
const NARROW = [320, 568];
const FOLDED = [280, 653];
/** A realm in its 29th dynasty (17T): where its long numbers and full lists have the least room, upright, held sideways and on a tablet. */
const LATE = [[...FOLDED, ['normal', 'larger']], [...NARROW, ['normal', 'larger']], [360, 740, ['normal', 'larger']], [740, 310, ['normal', 'larger']], [768, 1024, ['larger']]];

/** Runs the jobs, three at a time: each has a page of its own, and a CI runner has four processors. */
export async function threeAtATime(jobs) {
  const rest = [...jobs];
  await Promise.all([1, 2, 3].map(async () => { for (let job = rest.shift(); job; job = rest.shift()) await job(); }));
}

export async function textAuditChecks({ launch, BASE, ok, sleep, allErrors }) {
  console.log('\n== text audit: Large and Larger text on a 360x740 and a 390x844 phone, both held sideways, a 320x568 and a folded 280x653 one: every panel and dialog; then a realm in its 29th dynasty ==');
  await mkdir(OUT, { recursive: true });
  const open = makeOpen(launch, sleep);
  const only = process.env.TEXTAUDIT_ONLY; // a quick look while working on one of them: cards, upright, sideways (or one phone: 360x740), narrow (or one page of it: narrow-phone, narrow-cards, narrow-folded, narrow-foldedcards), late (or late-360x740)
  const wants = (...names) => !only || names.includes(only);
  const page = (v, late) => () => phone(open, BASE, ok, sleep, allErrors, ...v, late);
  const card = (...v) => () => cards(open, BASE, ok, sleep, allErrors, ...v);
  const both = ['normal', 'larger'];
  await threeAtATime([ // the longest first
    ...PHONES.filter(([w, h]) => wants(h > w ? 'upright' : 'sideways', `${w}x${h}`)).map((v) => page(v)),
    ...[[NARROW, 'narrow-phone'], [FOLDED, 'narrow-folded']].filter(([, name]) => wants('narrow', name)).map(([v]) => page([...v, both])),
    ...LATE.filter(([w, h]) => wants('late', `late-${w}x${h}`)).map((v) => page(v, true)),
    ...[[1440, 900, false], [390, 844, true], [360, 740, true], [740, 310, true]].filter(() => wants('cards')).map((v) => card(...v)),
    ...[[NARROW, 'narrow-cards'], [FOLDED, 'narrow-foldedcards']].filter(([, name]) => wants('narrow', name)).map(([v]) => card(...v, true)),
  ]);
}
