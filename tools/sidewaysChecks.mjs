// A low, wide screen (PLAN-PHASE17 17Q), run by tools/check.mjs (`--only=sideways`): a phone held sideways, where the browser's own bars leave 280 to 340 px of
// height, with and without a notch, and a desktop window at 200 % zoom. What stands above and below the map elsewhere stands beside it here
// (game/styles/components/lowscreen.css), so this looks at WHERE things are: on the screen, clear of the notch, never over one another. Whether their words are
// whole is the text audit's part (`--only=textaudit`); game/tests/ui.lowscreen.test.js has the pure half. Shots: screenshots/sideways/ unless SIDEWAYS_SHOTS=0.
// SIDEWAYS_ONLY=740 (the width) runs one of the screens, SIDEWAYS_ONLY=larger all four at Larger text only, SIDEWAYS_ONLY=turned a phone turned in the middle of things.
import { mkdir } from 'node:fs/promises';
import { makeOpen } from './robustChecks.mjs';
import { AWAY, CHALLENGE_END, auditPanel } from './textAuditChecks.mjs';

const OUT = 'screenshots/sideways';
/** `upgrades`: how many of the War Council's first five are whole at once; `scrolls`: a long result card may. */
const VIEWS = [
  { name: '740x310', width: 740, height: 310, mobile: true, upgrades: 4 }, // an Android phone
  { name: '844x340 with a notch', width: 844, height: 340, mobile: true, upgrades: 5, notch: { left: 47, right: 47, bottom: 21, top: 0 } }, // an iPhone
  { name: '592x280', width: 592, height: 280, mobile: true, upgrades: 2, scrolls: true }, // a small phone
  { name: '720x450 with a mouse', width: 720, height: 450, mobile: false, upgrades: 5 }, // a desktop window at 200 % zoom
];
/** Only at Larger text: an iPhone SE or 8, the narrowest whose send row names the commander's ability. */
const NARROW = { name: '667x331', width: 667, height: 331, mobile: true };
const MAP = { hud: '.hud', card: '.hd-dock', banner: '.leader-banner[data-state="in"] > *', notice: '.toast:not(.is-out)', battles: '.battle-tray', hint: '.coach-bubble' };
const BATTLE = { line: '.battle-top', buttons: '.battle-topright', send: '.battle-sendrow > *', power: '.power-item', notice: '.toast:not(.is-out)', battles: '.battle-tray', skip: '.hd-skip', paused: '.battle-paused-tag', banner: '.battle-ability-banner, .battle-champion-banner', hint: '.coach-bubble' };

/** In the page: the boxes of what each selector shows, in px (only the part a column of notices that scrolls has in view). */
const boxesOf = (spec) => Object.entries(spec).flatMap(([kind, sel]) => [...document.querySelectorAll(sel)]
  .filter((e) => e.getClientRects().length && !e.closest('[hidden]') && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > 0.3)
  .map((e) => {
    const r = e.getBoundingClientRect(); const s = e.parentElement; const c = /auto|scroll/.test(getComputedStyle(s).overflowY) ? s.getBoundingClientRect() : { top: -Infinity, bottom: Infinity };
    return { kind, l: r.left, t: Math.max(r.top, c.top), r: r.right, b: Math.min(r.bottom, c.bottom) };
  })
  .filter((r) => r.r - r.l > 2 && r.b - r.t > 2));

/** In the page: what each result card must show, for every kind of battle's end. `long`: the longest names and numbers. */
const RESULTS = {
  'a first conquest': { result: 'victory', regionName: 'Valestead', bounty: 1230, crownBonus: 923, newIncome: 2.6, perk: { icon: 'stone', name: 'Stone Quarry', text: '' }, durationSec: 41, troopsLost: 0, troopsKilled: 312, crowns: { victory: true, swift: true, unbroken: true }, parSec: 136, bonusPct: 25, firstVictory: true },
  'a long conquest': { result: 'victory', regionName: 'Hollowmere Crossing', bounty: 123456, crownBonus: 98765, newIncome: 1234.5, perk: { icon: 'stone', name: 'Stone Quarry', text: '' }, durationSec: 754, troopsLost: 1234, troopsKilled: 23456, tideTook: 1234, crowns: { victory: true, swift: false, unbroken: false }, parSec: 136, bonusPct: 25 },
  'a defeat': { result: 'defeat', regionName: 'Hollowmere Crossing', durationSec: 41, tip: 'Rally sends troops from every settlement at once: save it for the final push on the keep, and never before the towers around it have fallen to you.' },
  'a raid beaten off': { result: 'defended', regionName: 'Hollowmere Crossing', reward: 1234, durationSec: 41, troopsLost: 10, troopsKilled: 312 },
  'a Duel won': { result: 'duelWon', regionName: 'Hollowmere Crossing', renown: 30, champion: 'Kael of the Crimson Legion', durationSec: 41, troopsLost: 10, troopsKilled: 312 },
};

/** An absence as most are (AWAY is one with everything to tell). */
const AWAY_USUAL = { timeAwaySec: 7200, goldEarned: 340, prospered: [{ name: 'Hollowmere Crossing' }], capped: true, capHours: 2 };

/** In the page: how well each button's sign reads over its own ground, were the map under it white (sand, cloud and snow come close). */
const onWhite = (sel) => {
  const rgba = (c) => c.match(/[\d.]+/g).map(Number);
  const over = ([r, g, b, a = 1], under) => [r, g, b].map((v, i) => v * a + under[i] * (1 - a));
  const lum = (c) => { const [r, g, b] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  return [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length && !e.closest('[hidden]')).map((e) => {
    const s = getComputedStyle(e); const tint = /gradient\((rgba?\([^)]*\))/.exec(s.backgroundImage);
    let ground = over(rgba(s.backgroundColor), [255, 255, 255]); if (tint) ground = over(rgba(tint[1]), ground);
    const [a, b] = [lum(over(rgba(s.color), ground)), lum(ground)];
    return { name: (e.getAttribute('aria-label') || e.textContent).trim().slice(0, 20), ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
  });
};

/** Pairs of different kinds (and two notices) that lie over one another by more than a hair. `free`: kinds that may. */
function overlaps(boxes, free = []) {
  const out = [];
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i]; const b = boxes[j];
    if ((a.kind === b.kind && a.kind !== 'notice') || free.includes(`${a.kind}/${b.kind}`)) continue;
    const w = Math.min(a.r, b.r) - Math.max(a.l, b.l); const h = Math.min(a.b, b.b) - Math.max(a.t, b.t);
    if (w > 1 && h > 1) out.push(`${a.kind} over ${b.kind} by ${Math.round(w)}x${Math.round(h)} px`);
  }
  return [...new Set(out)];
}

/** One of the screens, opened, and what is asked of it again and again. `at`: how its lines begin. */
async function opened(open, BASE, ok, { name, width, height, mobile, notch }, at = '') {
  const t = await open(`${BASE}/index.html?dev=1&seed=7`, { width, height, mobile });
  if (notch) await t.page.send('Emulation.setSafeAreaInsetsOverride', { insets: notch });
  const q = (fn, ...a) => t.page.eval(fn, ...a);
  const tag = (s) => `sideways ${name}${at}: ${s}`;
  const shot = async (n) => { if (process.env.SIDEWAYS_SHOTS !== '0') await t.page.screenshot(`${OUT}/${width}x${height}${at.replace(/\W+/g, '-')}-${n}.png`); };
  const left = notch ? notch.left : 0; const right = width - (notch ? notch.right : 0);
  const foot = height - (notch ? notch.bottom : 0);
  /** What sticks out of the screen, or lies under the notch or the round corners, or (a battle's buttons, pressed again and again) under the home bar. */
  const outside = (boxes) => [...new Set(boxes.filter((b) => b.l < left - 1 || b.r > right + 1 || b.t < -1 || b.b > (['send', 'power', 'skip'].includes(b.kind) ? foot : height) + 1).map((b) => `${b.kind} at ${Math.round(b.l)},${Math.round(b.t)}..${Math.round(b.r)},${Math.round(b.b)}`))];
  /** Everything in `spec` on the screen and apart from the rest. */
  const placed = async (what, spec, free) => {
    let boxes; let bad;
    for (let i = 0; i < 5; i += 1) { // (on a busy machine a notice may still be on its way: what stands over another stays there)
      if (i) await sleep(300);
      boxes = await q(boxesOf, spec);
      bad = [...outside(boxes).map((x) => `outside: ${x}`), ...overlaps(boxes, free)];
      if (!bad.length) break;
    }
    ok(boxes.length > 0 && !bad.length, tag(`${what}: ${boxes.length} parts on the screen, none over another${bad.length ? `; ${bad.slice(0, 5).join(' | ')}` : ''}`));
    return boxes;
  };
  /** Each button of `sel` can be pressed where it stands: on the screen, on top at its centre. */
  const pressable = async (what, sel) => {
    const bad = await q((s) => { const bs = [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length && !e.closest('[hidden]')); if (!bs.length) return ['none is shown'];
      return bs.filter((b) => { const r = b.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !top || !(top === b || b.contains(top)); }).map((b) => (b.getAttribute('aria-label') || b.textContent).trim().slice(0, 30)); }, sel);
    ok(!bad.length, tag(`${what} can be pressed${bad.length ? `; not: ${bad.join(', ')}` : ''}`));
  };
  /** Its sign reads at 4.5:1 or better whatever the map holds under it. */
  const readable = async (what, sel) => {
    const all = await q(onWhite, sel); const faint = all.filter((b) => b.ratio < 4.5);
    ok(all.length > 0 && !faint.length, tag(`${what} read${all.length > 1 ? '' : 's'} over sand and cloud too (${all.length ? Math.min(...all.map((b) => b.ratio)).toFixed(1) : 'none shown'}:1 at worst)${faint.length ? `; not: ${faint.map((b) => `${b.name} ${b.ratio.toFixed(1)}:1`).join(', ')}` : ''}`));
  };
  /** Past the beginning: seven regions, five powers, gold; the regions that can be attacked next. */
  const grown = () => q(async () => {
    const P = await import(new URL('game/meta/progression.js', document.baseURI).href); const hd = window.__hd;
    hd.conquerRegions(7); hd.state.stats.battlesWon = 8; hd.grantGold(5e6);
    for (const k of ['rally', 'firestorm', 'bulwark', 'march', 'levy']) hd.state.upgrades[k] = 3;
    return P.frontier(hd.state, hd.world).filter((r) => P.attackable(hd.state, hd.world, r));
  });
  const live = () => t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 30000);
  /** The War Council's tabs, its hint where the best value is and Buy Max keep to one line with each tab chosen: a second one leaves the list a single upgrade.
   *  While its list scrolls the panel goes down to the screen's edge. */
  const councilLine = async () => {
    const [bad, tops, spare] = await q(async () => {
      const tabs = [...document.querySelectorAll('.council-tab')]; const out = []; const from = new Set(); let left = 0;
      for (const b of [...tabs, tabs[0]]) {
        b.click();
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const at = ['.council-tabs', '.council-bv-pointer', '.council-buymax'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return Math.round((r.top + r.bottom) / 2); });
        if (Math.max(...at) - Math.min(...at) > 3) out.push(`${b.textContent} ${at.join('/')}`);
        const list = document.querySelector('.council-list');
        from.add(Math.round(list.getBoundingClientRect().top));
        if (list.scrollHeight > list.clientHeight + 1) left = Math.max(left, Math.round(innerHeight - document.querySelector('.council').getBoundingClientRect().bottom));
      }
      return [out, [...from], left];
    });
    ok(!bad.length && tops.length === 1, tag(`the War Council's tabs, its hint and Buy Max are in one line, whichever tab is chosen (the list from ${tops.join(', ')} px)${bad.length ? `; not: ${bad.join(', ')}` : ''}`));
    ok(spare <= 8, tag(`where its list scrolls the War Council ends ${spare} px above the screen's edge (at most 8)`));
  };
  const done = async () => {
    const errs = t.unexpected();
    ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs[0]}` : ''}`));
    await t.page.close();
    return errs.map((e) => `[sideways ${name}${at}] ${e}`);
  };
  return { t, q, tag, shot, left, right, outside, placed, pressable, readable, grown, live, councilLine, done };
}

async function view(open, BASE, ok, sleep, allErrors, v) {
  const { width, height, mobile, upgrades, scrolls } = v;
  const { t, q, tag, shot, left, right, outside, placed, pressable, readable, grown, live, councilLine, done } = await opened(open, BASE, ok, v);
  const shown = (sel, ms) => t.waitFor((s) => [...document.querySelectorAll(s)].some((e) => e.getClientRects().length > 0 && !e.closest('[hidden]')), ms, sel);
  const says = (words) => t.waitFor((w) => ((document.querySelector('.coach:not([hidden]) .coach-text') || {}).textContent || '').includes(w), 25000, words);
  /** The hint that says `words` shows, stands clear of everything else, and covers no word of the region card it may point into. */
  const hinted = async (what, words, spec) => {
    const there = await says(words);
    await sleep(900);
    const parts = await placed(what, spec, ['card/hint']);
    const under = await q(() => {
      const hint = document.querySelector('.coach:not([hidden]) .coach-bubble'); const list = document.querySelector('.region-card-body'); if (!hint || !list || !list.getClientRects().length) return [];
      const b = hint.getBoundingClientRect(); const seen = list.getBoundingClientRect(); const out = []; const range = document.createRange();
      for (const w = document.createTreeWalker(document.querySelector('.region-card'), NodeFilter.SHOW_TEXT); w.nextNode();) {
        if (!w.currentNode.data.trim()) continue;
        range.selectNodeContents(w.currentNode);
        for (const r of range.getClientRects()) if (Math.min(r.right, b.right) - Math.max(r.left, b.left) > 2 && Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 2 && (!list.contains(w.currentNode) || (r.bottom > seen.top && r.top < seen.bottom))) { out.push(w.currentNode.data.trim()); break; }
      }
      return out;
    });
    ok(there && parts.some((b) => b.kind === 'hint') && !under.length, tag(`${what} says "${words}" and covers no words${under.length ? `; it does: ${under.join(' | ')}` : ''}`));
  };
  const mid = { x: width * 0.6, y: height * 0.6 };
  const fingers = (type, pts) => t.page.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ ...p, id: i + 1 })) });
  const drag = async (dx, dy, steps = 14) => {
    if (!mobile) { await t.page.drag(mid, { x: mid.x + dx, y: mid.y + dy }, steps); return; }
    await fingers('touchStart', [mid]);
    for (let i = 1; i <= steps; i++) { await fingers('touchMove', [{ x: mid.x + (dx * i) / steps, y: mid.y + (dy * i) / steps }]); await sleep(16); }
    await fingers('touchEnd', []);
  };
  /** The map zoomed in and out again: two fingers, or the wheel. */
  const pinch = async () => {
    const two = (d) => [{ x: mid.x - d, y: mid.y }, { x: mid.x + d, y: mid.y }];
    for (const apart of [130, 30]) {
      if (!mobile) for (let i = 0; i < 4; i++) { await t.page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', ...mid, deltaX: 0, deltaY: apart > 60 ? -120 : 120 }); await sleep(60); }
      else { await fingers('touchStart', two(60)); for (let i = 1; i <= 10; i++) { await fingers('touchMove', two(60 + ((apart - 60) * i) / 10)); await sleep(16); } await fingers('touchEnd', []); }
      await sleep(250);
    }
  };
  /** Hints on with only this one still to come; null: off. */
  const onlyHint = (id) => q(async (one) => {
    const { TUTORIAL_STEPS } = await import(new URL('game/scenes/timing.js', document.baseURI).href);
    const s = window.__hd.state; for (const step of TUTORIAL_STEPS) s.tutorial.seen[step.id] = step.id !== one;
    s.settings.hints = !!one;
  }, id);
  const closeNotices = async () => { await q(() => { for (const b of document.querySelectorAll('.toasts .toast-close')) b.click(); }); await sleep(500); };
  try {
    ok(await t.atTitle(), tag('boots'));
    await sleep(700);
    const TITLE = { logo: '.title-logo', tagline: '.title-tagline', buttons: '.title-btn', version: '.title-version' };
    await placed('the title', TITLE);
    await shot('01-title');
    ok(await t.clickText('button', 'New Realm') && await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('New Realm: the world is up'));

    // --- a new player's first minutes: each hint beside what it points at and over nothing else, by real presses, to the first victory
    const first = await q(async () => {
      const I = await import(new URL('game/meta/intel.js', document.baseURI).href); const hd = window.__hd;
      hd.hideDev(true); hd.state.settings.leaderVoices = false;
      hd.state.tutorial.seen.W0 = true; // the welcome line
      return I.tutorialRegionId(hd.state, hd.world);
    });
    /** How the region stands in the part of the map the HUD leaves free: `ok` is what the game itself calls in view (scenes/world.js frameForW2): its name, and 70 % of it. */
    const spotOf = () => q((id, box) => {
      const hd = window.__hd; const b = hd.world.regions[id].bbox; const p = hd.regionScreenPos(id); const a = hd.camera.worldToScreen(b.minX, b.minY); const z = hd.camera.worldToScreen(b.maxX, b.maxY);
      const part = (Math.max(0, Math.min(z.x, box.r) - Math.max(a.x, box.l)) * Math.max(0, Math.min(z.y, box.b) - Math.max(a.y, box.t))) / ((z.x - a.x) * (z.y - a.y));
      return { x: p.x, y: p.y, ok: p.x > box.l && p.x < box.r && p.y > box.t && p.y < box.b && part >= 0.7, say: `its name at ${Math.round(p.x)},${Math.round(p.y)}, ${Math.round(part * 100)} % of it in view` };
    }, first, { l: left + 16, r: right - 16, t: 66, b: height - 12 });
    const told = await says('move the map');
    const opens = await spotOf();
    ok(told && opens.ok, tag(`the realm opens with the region the first hints are about in view, clear of the HUD (${opens.say})`));
    await q(() => { // when the view sets out by itself: how long the map had stood still (in the game's own frames: a busy machine makes everything here late)
      const w = (window.__sets = { still: 0, after: [], n: 0 }); let was = null; let at = ''; // (`still` 0: not moved by hand yet, the realm's opening glide may still run; `n`: its flights since the hint began)
      const tick = (now) => {
        const c = window.__hd.camera; const f = c._flight; const here = `${c.x},${c.y},${c.zoom}`;
        if (f && f !== was && w.still) { w.after.push(Math.round(now - w.still)); w.flight = f; w.n += 1; } if (!f && at && here !== at) w.still = now; was = f; at = here; if (w.after.length < 8) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await drag(-width * 0.35, -height * 0.4); // as told: the region goes off the screen, and the pinch goes on while the next hint is due
    await sleep(500);
    await pinch();
    const sets = await t.waitFor(() => window.__sets.after.length > 0, 5000);
    // A flight that was cut short is made once more, and only once (HINT_PACE.frameRestSec). On a busy machine one was spent between the two gestures above, or arrived before the next one
    // came: the hint begins anew after a look into Settings, with two flights to make
    const anew = async () => {
      await q(() => { window.__sets.n = 0; });
      await t.clickSel('.hud .btn-icon[aria-label="Settings"]');
      await shown('.settings', 4000);
      await sleep(500);
      await t.clickSel('.settings-close');
    };
    let stopped = false; // its flight ended before its time
    for (let i = 0; i < 4 && !stopped; i++) {
      if (await t.waitFor(() => !!window.__hd.camera._flight, 3000)) {
        await drag(-width * 0.2, 0, 3);
        stopped = await q(() => { const f = window.__sets.flight; return window.__hd.camera._flight !== f && f.elapsed < f.ms; });
      } else { await drag(-width * 0.35, -height * 0.4); await anew(); }
    }
    if (await q(() => window.__sets.n) > 1) await anew();
    const after = await q(() => window.__sets.after);
    ok(sets && after[0] >= 480, tag(`the view sets out for the hinted region once the map has stood still for half a second, not between two gestures (after ${after[0]} ms)`));
    ok(stopped, tag('the next gesture stops it'));
    await hinted('the hint after all that', 'glowing region', MAP);
    let spot = await spotOf();
    for (let i = 0; i < 25 && !spot.ok; i++) { await sleep(200); spot = await spotOf(); } // (the view sets out for it again once the map has stood still; on a busy machine it arrives after the words)
    ok(spot.ok, tag(`its region is in view (${spot.say})`));
    await t.press(spot.x, spot.y);
    ok(await shown('.region-card', 4000), tag("a press on the glowing region opens its card"));
    await hinted('the hint at Attack', 'Attack!', MAP);
    await shot('02-first-hints');
    ok(await t.clickSel('.region-card-action') && await live(), tag('a press on Attack: the battle begins'));
    await hinted("the first battle's hint", 'Drag from your War Camp', BATTLE);
    await shot('03-first-battle');
    await q(() => window.__hd.winBattle());
    ok(await shown('.results-card', 15000), tag('the first victory'));
    await sleep(1200);
    await placed("the first victory's card", { card: '.results-card', button: '.results-action' }, ['card/button']);
    ok(await t.clickSel('.results-card .results-action') && await t.waitFor(() => window.__hd.scene === 'world', 15000), tag('a press on Continue: the map again'));

    await onlyHint(null);
    const ids = await grown();
    await sleep(3200); // the conquests' own news comes and goes
    await closeNotices();

    // --- the map: the region card at the right with its Attack button in view, and nothing that is said without being asked lies over it
    const west = await q((list) => { const { regions } = window.__hd.world; return [...list].sort((a, b) => regions[a].centroid.x - regions[b].centroid.x)[0]; }, ids); // the map's own border does not pull this one away from the edge
    await q((id, x) => { const hd = window.__hd; const c = hd.camera; const p = hd.regionScreenPos(id); c.x += (p.x - x) / c.zoom; c.y += (p.y - innerHeight / 2) / c.zoom; }, west, left + 40); // beside the notch, or the screen's edge
    await sleep(400);
    const edge = await q((id) => window.__hd.regionScreenPos(id), west);
    ok(Math.abs(edge.x - left - 40) < 4, tag(`a region stands at the edge of the map (${Math.round(edge.x)})`));
    await q((id) => window.__hd.selectRegion(id), west);
    await sleep(1100);
    const boxes = await placed('the map with a region card', MAP);
    const card = boxes.find((b) => b.kind === 'card');
    const at = await q((id) => window.__hd.regionScreenPos(id), west);
    ok(card && at && at.x >= left + 70 && at.x <= card.l - 70 && at.y > 60 && at.y < height, tag(`the chosen region comes out from the edge and stands beside its card (${at && Math.round(at.x)},${at && Math.round(at.y)}; the card from ${card && Math.round(card.l)})`));
    await pressable('Attack', '.region-card-action');
    ok(await q(() => !!window.__hd.raid(null, { sec: 600 })), tag('a band sets out'));
    await sleep(700);
    await placed('a raid is announced', MAP);
    await pressable('Go', '.toast:not(.is-out) .toast-action');
    await q(() => window.__hd.offerEvent('merchant'));
    await sleep(900);
    await placed('and a merchant calls', MAP);
    await pressable("the merchant's buttons", '.toast.is-event:not(.is-out) button');
    await shot('04-map-notices');
    const speaks = () => q(() => { const hd = window.__hd; const f = hd.world.factions.find((x) => x.id > 1 && !x.absent); hd.services.ui.leaderBanner.update({ name: 'Gashrok', title: 'Khan', line: 'Your borders grow fat. We will see how they hold.', faction: f, durationMs: 0 }); });
    // a rival's words push the raid's notice down, and it stays there when they end (its Go must not slide from under a finger); an offer above it pushed it off
    // the screen then, until the offer had gone
    ok(await t.clickSel('.toast.is-event:not(.is-out) .toast-close') && await shown('.hud-event-pip', 3000), tag('the offer is closed: its envelope is there'));
    await sleep(500); // (a line that comes with a press on a notice waits)
    await speaks();
    await sleep(900);
    await q(() => window.__hd.services.ui.leaderBanner.hide());
    await sleep(700);
    ok(await t.clickSel('.hud-event-pip') && await shown('.toast.is-event:not(.is-out)', 900), tag('a press on the envelope brings the offer back'));
    await sleep(700);
    await placed('and both notices are on the screen', MAP);
    const inLane = await q(() => { const n = document.querySelector('.toast.is-event:not(.is-out)').getBoundingClientRect(); const lane = document.querySelector('.toasts').getBoundingClientRect(); return [n.top - lane.top, lane.bottom - n.bottom].map(Math.round); });
    ok(Math.min(...inLane) >= -1, tag(`the offer whole (${inLane.join(' and ')} px inside their column)`));
    await q(() => document.querySelector('.toast:not(.is-event):not(.is-out) .toast-close').click()); // the offer alone: the highest notice there is
    await sleep(500);
    await speaks();
    await sleep(900);
    await placed('and a rival speaks', MAP, height < 300 ? ['banner/notice'] : []); // too low for both: the offer lies over the words while it is up
    await pressable('the notice beside the words', '.toast:not(.is-out) button');
    await shot('05-map-rival');
    await q(() => { const hd = window.__hd; hd.services.ui.leaderBanner.hide(); const ev = hd.state.worldEvents.pending; if (ev) hd.events.answer(ev.id, 'decline'); hd.state.frontier.incoming = []; });
    await sleep(700);
    await closeNotices();
    await speaks();
    await q(() => window.__hd.services.ui.toasts.update({ id: 'news', message: 'Steel II is ready in the War Council', duration: 9000 }));
    await sleep(700);
    const early = await q(() => document.querySelectorAll('.toast:not(.is-out)').length);
    await q(() => window.__hd.services.ui.leaderBanner.hide());
    ok(await shown('.toast:not(.is-out)', 4000) && early === 0, tag('news that comes while a rival speaks waits for the words to end'));
    await closeNotices();

    // --- a hint at one of the card's own buttons stands beside the card, not over what it says
    await q(() => window.__hd.selectRegion(null)); // it comes on the quiet map, where no card is open and its region is to be seen, and leads on inside the card of that region (PLAN-PHASE18 18K, 18L)
    const works = await q(() => window.__hd.hintFacts().worksRegion);
    await q((id) => window.__hd.flyToRegion(id), works);
    await sleep(900);
    await onlyHint('M3');
    ok(await t.waitFor(() => window.__hd.services.tutorial.current?.id === 'M3', 6000), tag('the hint about Works comes on the quiet map'));
    await q((id) => window.__hd.selectRegion(id), works);
    await hinted('the hint at Build', 'Tap Build', MAP);
    await pressable('Build, brought into view', '.works-panel:not(.is-forts) .works-slot[data-state="empty"] .works-build');
    await onlyHint(null);
    await q((id) => { document.querySelector('.region-card-body').scrollTop = 60; window.__hd.selectRegion(id); }, ids[0]);
    await sleep(300);
    ok(await q(() => document.querySelector('.region-card-body').scrollTop) === 0, tag("another region's card starts at its top"));
    await q(() => window.__hd.selectRegion(null));

    // --- the War Council shows more than a slice of its list
    ok(await t.clickSel('.hud-btn[aria-label^="War Council"]'), tag('a press on the War Council'));
    await sleep(600);
    const inFull = () => q(() => { const l = document.querySelector('.council-list').getBoundingClientRect(); const top = l.top; const bottom = Math.min(l.bottom, innerHeight); const on = (sel) => [...document.querySelectorAll(sel)].map((c) => c.getBoundingClientRect()).filter((r) => r.height && r.top >= top - 1 && r.bottom <= bottom + 1).length; return { cards: on('.council-list .upgrade-card'), all: on('.council-all') }; });
    const rich = await inFull();
    ok(rich.all === 1 && rich.cards >= upgrades - 1, tag(`with gold for hundreds the War Council shows "Buy all" and ${rich.cards} upgrades whole (at least ${upgrades - 1})`)); // it takes one upgrade's place, not a line of them (PLAN-PHASE21 21F)
    const much = await q(() => { const g = window.__hd.state.gold; window.__hd.state.gold = 100; return g; });
    await t.clickSel('.council-close');
    await sleep(400);
    ok(await t.clickSel('.hud-btn[aria-label^="War Council"]'), tag('a press on the War Council, with little gold'));
    await sleep(600);
    const seen = await inFull();
    ok(seen.all === 0 && seen.cards >= upgrades, tag(`the War Council shows ${seen.cards} upgrades whole (at least ${upgrades})`));
    await q((g) => { window.__hd.state.gold = g; }, much);
    await sleep(300);
    await councilLine();
    await placed('the War Council', { council: '.council' });
    ok(await t.clickSel('.council-list .upgrade-card-buy'), tag('a press on a price'));
    await sleep(350);
    const said = await q(() => { const e = document.querySelector('.council-status'); const c = document.querySelector('.council').getBoundingClientRect(); const b = e.getBoundingClientRect(); const top = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      return { words: e.textContent.trim(), inside: b.width > 20 && b.left >= c.left && b.right <= c.right && b.top >= c.top && b.bottom <= Math.min(c.bottom, innerHeight), through: top !== e && !e.contains(top) }; });
    ok(said.words && said.inside && said.through, tag(`what was bought is said inside the card, and a press goes through it ${JSON.stringify(said)}`));
    await shot('06-council');
    await t.clickSel('.council-close');
    await sleep(400);
    for (const [where, x, y] of [['top right', width - 4, 40 - 84], ['bottom left', 0, height - 6]]) { // (84: a finger's tooltip stands that far above it)
      await q((a, b) => window.__hd.services.ui.tooltip.update({ visible: true, text: 'Send 1.2K: you win here, 340 left', x: a, y: b }), x, y);
      await placed(`a tooltip at the ${where}`, { tooltip: '.tooltip' });
    }
    await q(() => window.__hd.services.ui.tooltip.update({ visible: false }));

    // --- the longest away report and a challenge's result: their buttons are in view at once, whatever there is to scroll
    const away = (data) => q((d) => { const w = window.__hd.services.ui.welcome; w.update(d); w.el.hidden = false; }, data);
    await away(AWAY_USUAL);
    await sleep(400);
    const rest = await q(() => { const e = document.querySelector('.welcome-card'); return e.scrollHeight - e.clientHeight; });
    ok(rest <= 1, tag(`the usual away report has nothing to scroll for${rest > 1 ? `; ${rest} px` : ''}`));
    await away(AWAY);
    await sleep(500);
    await placed('a long away report', { card: '.welcome-card', button: '.welcome-collect' }, ['card/button']);
    await pressable('Collect', '.welcome-collect');
    await q(() => { window.__hd.services.ui.welcome.el.hidden = true; });
    await q(async (d) => { const { createChallengeResult } = await import(new URL('game/ui/challengeResult.js', document.baseURI).href); const card = createChallengeResult(); document.body.appendChild(card.el); card.open(d); }, CHALLENGE_END);
    await sleep(500);
    await placed("a challenge's result", { card: '.chr:not([hidden])', button: '.chr:not([hidden]) .chr-actions .btn' }, ['card/button']);
    await pressable('Retry and Back', '.chr:not([hidden]) .chr-actions .btn');
    const clear = await q(() => { const c = document.querySelector('.chr:not([hidden])'); return Math.round(c.querySelector('.chr-actions').getBoundingClientRect().top - c.querySelector('.chr-stats').getBoundingClientRect().bottom); });
    ok(clear >= 0, tag(`its numbers are in view at once (${clear} px clear of the buttons)`));
    await shot('11-challenge-result');
    await q(() => document.querySelector('.chr:not([hidden]) .chr-copy').focus());
    await sleep(200);
    await pressable('Copy, once the keyboard is on it', '.chr:not([hidden]) .chr-copy');
    await q(() => { const card = document.querySelector('.chr:not([hidden])'); card.hidden = true; setTimeout(() => card.remove(), 100); }); // closed first: an open dialog holds the game
    await sleep(300);

    // --- a Boon draft: three cards side by side with the two buttons under them, nothing to scroll for (the three with the most to say)
    await q(() => window.__hd.offerBoons(['martyrsCrown', 'fortuneFavours', 'scorchedEarth']));
    await sleep(500);
    ok(await t.clickSel('.hud-boon-chip'), tag('a press on the Boon chip'));
    await sleep(1100);
    const draft = await placed('the Boon draft', { boon: '.boon-card', buttons: '.boon-draft-actions' });
    ok(draft.filter((b) => b.kind === 'boon').length === 3 && new Set(draft.filter((b) => b.kind === 'boon').map((b) => Math.round(b.t))).size === 1, tag('its three cards stand side by side'));
    await pressable('every choice of the draft', '.boon-card, .boon-draft-actions button');
    await shot('07-boons');
    await t.clickSel('.boon-draft-close');
    await sleep(500);

    // --- the battle: its controls at the edges, everything between them the battle's
    await q((id) => window.__hd.startBattle(id), ids[0]);
    ok(await live(), tag('a battle with five powers begins'));
    await q(() => { for (const b of window.__hd.battles.list()) window.__hd.battles.setGate(b.id, () => true); }); // it stands still: on a slow machine it was lost before the press on Pause
    await sleep(900);
    const parts = await placed('the battle', BATTLE);
    const of = (...kinds) => parts.filter((b) => kinds.includes(b.kind));
    const field = { l: left, t: Math.max(...of('line', 'buttons').map((b) => b.b)), r: Math.min(...of('power').map((b) => b.l)), b: Math.min(...of('send').map((b) => b.t)) };
    ok(of('power').length === 5 && field.b - field.t >= height * 0.55, tag(`the battle has ${Math.round(field.b - field.t)} of the screen's ${height} px of height to itself (at least 55 %)`));
    ok(right - field.r <= (height < 300 ? 122 : 72), tag(`the powers take ${Math.round(right - field.r)} px of the right edge (at most ${height < 300 ? 122 : 72}: what the battle's framing leaves them)`));
    const sites = await q(() => { const hd = window.__hd; return hd.battle.sites.map((s) => hd.screenPosOfSite(s.id)); });
    const hid = sites.filter((s) => !s || s.x < field.l + 8 || s.x > field.r - 8 || s.y < field.t || s.y > field.b);
    ok(sites.length > 2 && !hid.length, tag(`all ${sites.length} settlements stand clear of the controls${hid.length ? `; not: ${hid.map((s) => s && `${Math.round(s.x)},${Math.round(s.y)}`).join(' | ')} (free: ${Object.values(field).map(Math.round)})` : ''}`));
    await pressable('every control of the battle', '.battle-topright button, .battle-sendrow button, .power-btn');
    await readable("the battle's buttons", '.battle-topright button');
    const words = await q(auditPanel, '.battle-hud');
    ok(!words.clipped.length && !words.broken.length, tag(`the battle's ${words.texts} words are whole, the powers' keys and levels too${words.clipped.length || words.broken.length ? `; ${[...words.clipped, ...words.broken].slice(0, 4).join(' | ')}` : ''}`));
    await shot('08-battle');
    await onlyHint('P1');
    await hinted('the hint at Firestorm', 'Firestorm', BATTLE);
    await onlyHint(null);
    if (!mobile) { // the arrow keys go from settlement to settlement: the map stays while they are in view, and brings one out from under the powers
      const cursor = () => q(() => { const hd = window.__hd; const c = hd.camera; const id = hd.siteCursor(); const p = id >= 0 ? hd.screenPosOfSite(id) : { x: 0 }; return { id, x: Math.round(p.x), cam: [c.x, c.y, c.zoom].map((n) => n.toFixed(2)).join() }; });
      const arrow = async (key, code) => { for (const type of ['keyDown', 'keyUp']) await t.page.send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: code }); await sleep(350); return cursor(); };
      await q(() => document.querySelector('#world').focus({ preventScroll: true }));
      const from = (await cursor()).cam;
      const tour = [];
      for (const [key, code] of [['ArrowUp', 38], ['ArrowRight', 39], ['ArrowRight', 39], ['ArrowRight', 39], ['ArrowDown', 40], ['ArrowLeft', 37], ['ArrowLeft', 37], ['ArrowDown', 40]]) tour.push(await arrow(key, code));
      const visited = new Set(tour.map((s) => s.id)).size;
      ok(visited >= 3 && tour.every((s) => s.cam === from), tag(`the arrow keys visit ${visited} settlements and the map stays where it is`));
      await q((edge) => { const hd = window.__hd; const c = hd.camera; const xs = hd.battle.sites.map((s) => hd.screenPosOfSite(s.id).x); c.x -= (edge - Math.max(...xs)) / c.zoom; }, right - 40);
      await sleep(200);
      for (let i = 0; i < 3; i++) await arrow('ArrowLeft', 37); // (the walk above may have ended at the last one on the right)
      const found = [];
      for (let i = 0; i < 6; i++) found.push(await arrow('ArrowRight', 39));
      ok(new Set(found.map((s) => s.cam)).size > 1 && found.every((s) => s.x <= field.r), tag(`and one under the powers is brought out (${found.map((s) => s.x).join(', ')}; the powers from ${Math.round(field.r)})`));
    }

    await q(() => window.__hd.services.ui.battleHud.showAbilityBanner('Shield Wall'));
    await sleep(500);
    await placed('an ability is called', BATTLE);
    await sleep(1700);
    await q(() => window.__hd.services.ui.battleHud.showChampionBanner('Kael the Unyielding’s champion has fallen!'));
    await sleep(700);
    await placed('a champion falls', BATTLE);
    await sleep(2300);
    ok(await t.clickSel('.battle-topright [aria-label="Pause"]'), tag('a press on Pause'));
    await sleep(400);
    ok((await placed('the battle paused', BATTLE)).some((b) => b.kind === 'paused'), tag('it says so'));
    await t.clickSel('.battle-topright [aria-label="Resume"]');
    await sleep(300);

    // --- a second battle and a raid: their rows and their news never take the send row or the powers
    ok(await t.clickSel('.battle-topright [aria-label*="ap"]') && await t.waitFor(() => window.__hd.scene === 'world', 15000), tag('back to the map, the battle goes on'));
    await q(() => { const hd = window.__hd; hd.battles.setGate(hd.battles.list()[0].id, () => true); }); // it stands still: its end must not come in the middle of what follows
    await sleep(900);
    await closeNotices();
    ok(await q(() => !!window.__hd.raid(null, { sec: 600 })), tag('a band sets out meanwhile'));
    await sleep(700);
    await placed('a battle elsewhere and a raid', MAP);
    await q((id) => window.__hd.selectRegion(id), ids[1]);
    await sleep(1100);
    await placed("a battle elsewhere, a raid and the next region's card", MAP);
    await q((id) => window.__hd.startBattle(id), ids[1]);
    ok(await live(), tag('a second battle begins'));
    await sleep(900);
    const news = ['notice/battles']; // too low for both: the news lies over the battles' rows while it is up
    const both = await placed('two battles and a raid', BATTLE, news);
    const rows = both.find((b) => b.kind === 'battles');
    const lane = both.filter((b) => b.kind === 'battles' || b.kind === 'notice');
    const under = await q(() => { const hd = window.__hd; return hd.battle.sites.map((s) => hd.screenPosOfSite(s.id)); }).then((all) => all.filter((s) => !s || (s.x < rows.r && s.y > rows.t && s.y < rows.b)));
    ok(rows && lane.length > 1 && !under.length, tag(`no settlement of the second battle lies under the battles' rows, which stay (the news over them goes by itself)${under.length ? `; ${under.length} do` : ''}`));
    const beside = (Math.min(...both.filter((b) => b.kind === 'power').map((b) => b.l)) - rows.r) / (right - left);
    ok(beside >= 0.42, tag(`between those rows and the powers the battle has ${Math.round(beside * 100)} % of the width (at least 42 %)`));
    const raid = both.find((b) => b.kind === 'notice');
    ok(raid.r - raid.l <= 302, tag(`the news is ${Math.round(raid.r - raid.l)} px wide over a battle (at most 300)`));
    const sunk = [];
    for (const [what, show, wait] of [['an ability', () => window.__hd.services.ui.battleHud.showAbilityBanner('Shield Wall'), 1700], ['a champion’s fall', () => window.__hd.services.ui.battleHud.showChampionBanner('Kael the Unyielding’s champion has fallen!'), 2300]]) {
      await q(show);
      await sleep(600);
      let banner;
      for (let i = 0; i < 8 && !banner; i += 1) { if (i) await sleep(100); banner = (await q(boxesOf, BATTLE)).find((b) => b.kind === 'banner'); } // (a busy machine shows it late)
      if (!banner || banner.b > height * 0.5) sunk.push(`${what} ${banner ? `down to ${Math.round(banner.b)}` : 'not shown'}`);
      await sleep(wait);
    }
    ok(!sunk.length, tag(`what is said about it stands at the top, not over the middle${sunk.length ? `; ${sunk.join(', ')}` : ''}`));
    await pressable("the raid's Go", '.toast:not(.is-out) .toast-action');
    await shot('09-two-battles');
    await q(() => window.__hd.services.ui.toasts.update({ id: 'news', message: 'Steel II is ready in the War Council', duration: 20000 }));
    await sleep(600);
    const many = async (what) => (await placed(what, BATTLE, news)).filter((b) => b.kind === 'notice').length;
    const one = await many('and more news');
    ok(one === 1, tag(`${one} at once under two battles' rows`));
    ok(await t.clickSel('.battle-auto') && await t.waitFor(() => !!document.querySelector('.toast[data-id="auto"].is-in:not(.is-out)'), 600), tag('but the answer to a press comes at once'));
    /** How much of a notice shows in the column, 0 to 1. */
    const shows = (id) => q((i) => { const n = document.querySelector(`.toast[data-id="${i}"]:not(.is-out)`); if (!n) return 0; const r = n.getBoundingClientRect(); const c = n.parentElement.getBoundingClientRect(); return (Math.min(r.bottom, c.bottom) - Math.max(r.top, c.top)) / r.height; }, id);
    await sleep(300);
    const answer = await many('the answer beside the raid');
    const whole = await shows('auto');
    ok(answer === 2 && whole > 0.98 && await t.clickSel('.battle-auto'), tag(`whole (${Math.round(whole * 100)} %), beside the raid's Go, which stays`));
    await q(() => { for (const id of ['news', 'auto']) window.__hd.services.ui.toasts.dismissId(id); });
    await sleep(600);
    // THE CLICK RULE: with a finger on Go the battle's line grows (a flood, a Gate): the notice makes room only once the finger is up; and it never closes up
    // over a gap while its button is there
    const go = () => q(() => { const b = document.querySelector('.toast:not(.is-out) .toast-action'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    const same = (a, b) => !!a && !!b && Math.abs(a.x - b.x) < 1.5 && Math.abs(a.y - b.y) < 1.5;
    const line = (px) => q((n) => { document.querySelector('.battle-top').style.paddingBottom = n ? `${n}px` : ''; }, px);
    const g1 = await go();
    if (mobile) await t.page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...g1, id: 1 }] }); else { await t.page.mouse('mouseMoved', g1.x, g1.y, 'none', 0); await t.page.mouse('mousePressed', g1.x, g1.y, 'left', 1); }
    await line(36);
    await sleep(400);
    const g2 = await go();
    if (mobile) await t.page.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }); else { await t.page.mouse('mouseMoved', field.l + 4, height - 4, 'left', 1); await t.page.mouse('mouseReleased', field.l + 4, height - 4, 'left', 0); }
    ok(same(g1, g2), tag("the raid's Go stays under a finger while the battle's line grows"));
    await sleep(500);
    await placed('once the finger is up', BATTLE, news);
    const g3 = await go();
    await line(0);
    await q(() => { const hd = window.__hd; hd.battles.remove(hd.battles.list().find((r) => r.id !== hd.battles.focusedId).id); });
    ok(await t.waitFor(() => !document.querySelector('.battle-tray').getClientRects().length, 4000), tag('the battle elsewhere is over'));
    await sleep(500);
    ok(same(g3, await go()), tag('Go does not slide up into the gap'));
    await q(() => { window.__hd.state.frontier.incoming = []; });
    await closeNotices();
    await q(() => { for (const [id, message] of [['news-a', 'Steel II is ready in the War Council'], ['news-b', 'A Boon awaits: tap the Boon chip to choose it.']]) window.__hd.services.ui.toasts.update({ id, message, duration: 60000 }); });
    await sleep(600);
    const few = await many('one battle and two notices');
    ok(few === (height < 300 ? 1 : 2), tag(`${few} at once over a single battle`));
    // a merchant's offer filled the lane of the lowest screens: it waits for the map now (PLAN-PHASE23 23E), and the answer to a press is read whole
    await q(() => { const hd = window.__hd; for (const id of ['news-a', 'news-b']) hd.services.ui.toasts.dismissId(id); hd.offerEvent('merchant'); });
    await sleep(800);
    const offer = () => q(() => { const n = document.querySelector('.toast[data-id="world-event"].is-in:not(.is-out)'); return n && Math.round(n.getBoundingClientRect().top); });
    const o1 = await offer();
    await t.clickSel('.battle-auto');
    await sleep(700);
    const whole2 = await shows('auto');
    await t.clickSel('.battle-auto');
    await q(() => window.__hd.services.ui.toasts.dismissId('auto'));
    await sleep(700);
    const o2 = await offer();
    ok(o1 === null && o2 === null && whole2 > 0.98 && await q(() => window.__hd.state.worldEvents.pending?.kind === 'merchant'), tag(`a merchant's offer waits for the map, and the answer to a press is read whole (${Math.round(whole2 * 100)} %)`));
    await q(() => { const hd = window.__hd; hd.services.events.answer(hd.state.worldEvents.pending.id, 'decline'); });
    await sleep(500);
    if (!mobile) { // the answer to a press takes the place of the one that the mouse is not on, and nothing slides
      await q(() => { for (const [id, message] of [['news-a', 'Steel II is ready in the War Council'], ['news-b', 'A Boon awaits: tap the Boon chip to choose it.']]) window.__hd.services.ui.toasts.update({ id, message, duration: 60000 }); });
      await sleep(600);
      const b1 = await q(() => { const r = document.querySelector('.toast[data-id="news-b"] .toast-close').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      await t.page.mouse('mouseMoved', b1.x, b1.y, 'none', 0);
      await sleep(100);
      for (const type of ['keyDown', 'keyUp']) await t.page.send('Input.dispatchKeyEvent', { type, key: 's', code: 'KeyS', windowsVirtualKeyCode: 83 });
      await sleep(700);
      const now = await q(() => ({ up: [...document.querySelectorAll('.toasts > .toast:not(.is-out)')].map((n) => n.dataset.id).join(), at: (() => { const e = document.querySelector('.toast[data-id="news-b"] .toast-close'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })() }));
      ok(now.up === 'news-b,auto' && same(b1, now.at), tag(`the answer to a key leaves the notice under the mouse alone (${now.up}; ${now.at ? Math.round(now.at.y - b1.y) : '?'} px)`));
      for (const type of ['keyDown', 'keyUp']) await t.page.send('Input.dispatchKeyEvent', { type, key: 's', code: 'KeyS', windowsVirtualKeyCode: 83 });
      // but what asks for an answer against a clock does not wait for a mouse that lies on the last plain one
      const raids = (id, at) => q((i, m) => { const u = window.__hd.services.ui.toasts; u.dismissId('auto'); u.update({ id: i, type: 'warning', icon: 'sword', message: m, duration: 60000, action: { label: 'Go', onClick() {} } }); }, id, `Raiders march on ${at}: they strike in 0:30`);
      await raids('go-a', 'Winterborough');
      await sleep(500);
      await raids('go-b', 'Duskmere');
      ok(await t.waitFor(() => !!document.querySelector('.toast[data-id="go-b"].is-in:not(.is-out)'), 700), tag('a second raid is announced at once beside the first, the mouse on a plain notice'));
      await t.page.mouse('mouseMoved', field.l + 4, height - 4, 'none', 0);
      await sleep(400);
    }
    await q(() => { for (const id of ['news-a', 'news-b', 'auto', 'go-a', 'go-b']) window.__hd.services.ui.toasts.dismissId(id); });
    await sleep(600);
    if (!mobile) { // nor does a plain notice while the mouse is on it
      await line(36);
      await q(() => window.__hd.services.ui.toasts.update({ id: 'news', message: 'Steel II is ready in the War Council', duration: 60000 }));
      await sleep(600);
      const cross = () => q(() => { const r = document.querySelector('.toast[data-id="news"] .toast-close').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      const n1 = await cross();
      await t.page.mouse('mouseMoved', n1.x, n1.y, 'none', 0);
      await line(0);
      await sleep(400);
      const n2 = await cross();
      await t.page.mouse('mouseMoved', field.l + 4, height - 4, 'none', 0);
      await sleep(400);
      const n3 = await cross();
      ok(same(n1, n2) && n3.y < n1.y - 20, tag(`a notice stays under the mouse, and moves up once that has left (${Math.round(n2.y - n1.y)}, then ${Math.round(n3.y - n1.y)} px)`));
      await closeNotices();
    }
    await q(() => window.__hd.winBattle());
    const skips = await t.waitFor(() => { const e = document.querySelector('.hd-skip'); return !!e && e.getClientRects().length > 0 && +getComputedStyle(e).opacity > 0.9; }, 6000);
    const skip = skips && (await placed('the victory plays', BATTLE, news)).find((b) => b.kind === 'skip');
    ok(!!skip && skip.l > left + (right - left) * 0.6, tag(`Skip shows, beside the powers and not over the middle, where the victory plays (${skip ? `from ${Math.round(skip.l)}` : 'not shown'})`));
    await readable('Skip', '.hd-skip');
    await t.waitFor(() => { const e = document.querySelector('.results-card'); return !!e && e.getClientRects().length > 0; }, 15000);
    await sleep(1200);

    // --- however it ends, the card is on the screen and its buttons with it
    const bad = [];
    for (const [what, data] of Object.entries(RESULTS)) {
      await q((d) => { const r = window.__hd.services.ui.results; r.el.hidden = true; r.update(d); r.el.hidden = false; }, data);
      await t.waitFor(() => { const e = document.querySelector('.results-card'); return e.getClientRects().length > 0 && +getComputedStyle(e).opacity > 0.9; }, 5000); // (it fades in, on a busy machine late)
      await sleep(150);
      const b = await q(boxesOf, { card: '.results-card', button: '.results-action' });
      const out = outside(b);
      const more = await q(() => { const e = document.querySelector('.results-scroll') || document.querySelector('.results-card'); const at = e.scrollTop; e.scrollTop = 999; return { at, px: e.scrollHeight - e.clientHeight }; });
      if (more.px > 1 && !scrolls) out.push(`${more.px} px to scroll`);
      if (more.at) out.push('it starts scrolled down, where the last one was left');
      if (b.length < 2 || out.length) bad.push(`${what}: ${out.join(', ') || 'not shown'}`);
    }
    await shot('10-result');
    ok(!bad.length, tag(`the card of ${Object.keys(RESULTS).length} kinds of ending is on the screen, its buttons in view${scrolls ? '' : ', nothing to scroll for'}${bad.length ? `; ${bad.join(' | ')}` : ''}`));
    await q(() => { window.__hd.services.ui.results.el.hidden = true; });

    // --- the title of a returning player: four buttons
    await t.page.goto(`${BASE}/index.html?dev=1&seed=7`);
    ok(await t.atTitle(), tag('the next day'));
    await sleep(700);
    const four = (list) => list.filter((b) => b.kind === 'buttons').length === 4;
    ok(four(await placed("a returning player's title", TITLE)), tag('Continue, Challenges, New Realm and Settings are there'));
    if (height < 300) { // the lowest screen there is (an iPhone SE of 2016 with Safari's bars), at Larger text
      await t.page.send('Emulation.setDeviceMetricsOverride', { width: 568, height: 232, deviceScaleFactor: 1, mobile, screenWidth: 568, screenHeight: 232 });
      await q(() => window.__hd.setOption('textSize', 'larger'));
      await sleep(400);
      const low = await q(boxesOf, TITLE);
      const over = [...overlaps(low), ...low.filter((b) => b.t < 0 || b.b > 232 || b.l < 0 || b.r > 568).map((b) => `${b.kind} off the screen`)];
      ok(four(low) && !over.length, tag(`on a 568x232 phone at Larger text too${over.length ? `; ${over.join(' | ')}` : ''}`));
    }
  } catch (e) {
    ok(false, tag(`unexpected error: ${e && e.stack}`));
  } finally {
    allErrors.push(...await done());
  }
}

/** The same screens at Larger text, where everything is a quarter higher and wider: what stood apart by a hair meets here. */
async function larger(open, BASE, ok, sleep, allErrors, v) {
  const { t, q, tag, shot, placed, pressable, grown, live, councilLine, done } = await opened(open, BASE, ok, v, ', Larger text');
  try {
    ok(await t.atTitle(), tag('boots'));
    await q(() => window.__hd.setOption('textSize', 'larger'));
    ok(await t.clickText('button', 'New Realm') && await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('New Realm: the world is up'));
    await q(() => { const hd = window.__hd; hd.state.settings.hints = false; hd.state.settings.leaderVoices = false; });
    const ids = await grown();
    await sleep(3200);
    await q(() => { for (const b of document.querySelectorAll('.toasts .toast-close')) b.click(); });
    const room = await q(() => Math.min(...[...document.querySelectorAll('.hud-btn')].filter((b) => b.querySelector('.hud-btn-label').getClientRects().length).map((b) => { const r = b.getBoundingClientRect(); return Math.min(b.firstElementChild.getBoundingClientRect().left - r.left, r.right - b.querySelector('.hud-btn-label').getBoundingClientRect().right) - 1; }), 99));
    if (room < 99) ok(room >= 5, tag(`beside the words of the gold bar's buttons are ${room.toFixed(1)} px (at least 5)`)); // (the smallest phone has icons only)
    // the longest report, a challenge's end, the draft with the most to say: their buttons are in view, whatever there is to scroll
    await q((d) => { const w = window.__hd.services.ui.welcome; w.update(d); w.el.hidden = false; }, AWAY);
    await sleep(500);
    await placed('a long away report', { card: '.welcome-card', button: '.welcome-collect' }, ['card/button']);
    await pressable('Collect', '.welcome-collect');
    await q(() => { window.__hd.services.ui.welcome.el.hidden = true; });
    await q(() => window.__hd.offerBoons(['martyrsCrown', 'fortuneFavours', 'scorchedEarth']));
    await sleep(500);
    ok(await t.clickSel('.hud-boon-chip'), tag('a press on the Boon chip'));
    await sleep(1100);
    await placed('the Boon draft', { panel: '.boon-draft-panel', title: '.boon-draft-title', buttons: '.boon-draft-actions' }, ['panel/title', 'panel/buttons']);
    await pressable('Later and Reroll', '.boon-draft-actions button');
    await shot('01-boons');
    await t.clickSel('.boon-draft-close');
    await sleep(500);
    ok(await t.clickSel('.hud-btn[aria-label^="War Council"]'), tag('a press on the War Council'));
    await sleep(600);
    await placed('the War Council', { council: '.council', hud: '.hud' });
    await councilLine();
    await t.clickSel('.council-close');
    await sleep(400);
    // the map with all it can have, then a battle with all it can have
    await q((id) => window.__hd.startBattle(id), ids[0]);
    ok(await live(), tag('a battle begins'));
    await q(() => { const hd = window.__hd; hd.battles.setGate(hd.battles.list()[0].id, () => true); });
    await sleep(700);
    await placed('the battle', BATTLE);
    await pressable('every control of the battle', '.battle-topright button, .battle-sendrow button, .power-btn');
    await q((a) => { const hud = window.__hd.services.ui.battleHud; const { update } = hud; hud.update = (d) => update({ ...d, ability: a }); window.__plain = () => { hud.update = update; }; }, { kind: 'captain', name: 'Raise the Fallen', desc: '', ready: false, left: 0, uses: 1, used: 1 });
    await sleep(500);
    await placed("the commander's ability, at its longest", BATTLE);
    await q(() => window.__plain());
    ok(await t.clickSel('.battle-topright [aria-label^="Map"]') && await t.waitFor(() => window.__hd.scene === 'world', 15000), tag('back to the map, the battle goes on'));
    await q((id) => { const hd = window.__hd; hd.raid(null, { sec: 600 }); hd.selectRegion(id); }, ids[1]);
    await sleep(1200);
    await placed("a battle elsewhere, a raid and a region's card", MAP, ['notice/battles']);
    await pressable('Attack', '.region-card-action');
    await shot('02-map');
    await q((id) => window.__hd.startBattle(id), ids[1]);
    ok(await live(), tag('a second battle begins'));
    await sleep(900);
    await placed('two battles and a raid', BATTLE, ['notice/battles']);
    await pressable('every control of the second battle', '.battle-topright button, .battle-sendrow button, .power-btn');
    await shot('03-two-battles');
    await q(() => window.__hd.winBattle());
    await t.waitFor(() => { const e = document.querySelector('.results-card'); return !!e && e.getClientRects().length > 0; }, 20000);
    await sleep(1200);
    await q((d) => { const r = window.__hd.services.ui.results; r.el.hidden = true; r.update(d); r.el.hidden = false; }, RESULTS['a long conquest']);
    await sleep(300);
    await placed("a long conquest's card", { card: '.results-card', button: '.results-action' }, ['card/button']);
    await pressable('its buttons', '.results-action');
    await shot('04-result');
  } catch (e) {
    ok(false, tag(`unexpected error: ${e && e.stack}`));
  } finally {
    allErrors.push(...await done());
  }
}

/**
 * A phone turned in the middle of things, and turned back: sideways everything stands on the screen and apart (as above), upright again everything stands where it
 * stood, and what the player was looking at (the chosen region, the battle, the hinted region) stays in view both ways.
 */
async function turned(open, BASE, ok, sleep, allErrors) {
  const UP = [390, 750]; const SIDE = [844, 340];
  const t = await open(`${BASE}/index.html?dev=1&seed=5`, { width: UP[0], height: UP[1], mobile: true }); // seed 5: the first hint's region stands at the side of the wide view
  const q = (fn, ...a) => t.page.eval(fn, ...a);
  const tag = (s) => `sideways, a phone turned: ${s}`;
  const turn = async ([width, height]) => { await t.page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true, screenWidth: width, screenHeight: height }); await sleep(1300); };
  const regionAt = (id) => q((i) => window.__hd.regionScreenPos(i), id);
  const sitesOff = (top, left, right, bottom) => q((a, b, c, d) => { const hd = window.__hd; return hd.battle.sites.map((s) => hd.screenPosOfSite(s.id)).filter((p) => !p || p.x < b || p.x > c || p.y < a || p.y > d).length; }, top, left, right, bottom);
  /** Turned and turned back at this moment. `side`, `up`: what must hold in each position. */
  const both = async (what, spec, { free, side, up } = {}) => {
    const before = await q(boxesOf, spec);
    if (up) await up('before');
    await turn(SIDE);
    const boxes = await q(boxesOf, spec);
    const bad = [...new Set(boxes.filter((b) => b.l < -1 || b.r > SIDE[0] + 1 || b.t < -1 || b.b > SIDE[1] + 1).map((b) => `${b.kind} at ${Math.round(b.l)},${Math.round(b.t)}..${Math.round(b.r)},${Math.round(b.b)}`)), ...overlaps(boxes, free)];
    ok(boxes.length >= before.length && !bad.length, tag(`${what}, turned sideways: ${boxes.length} parts on the screen, none over another${bad.length ? `; ${bad.slice(0, 5).join(' | ')}` : ''}`));
    if (side) await side();
    if (process.env.SIDEWAYS_SHOTS !== '0') await t.page.screenshot(`${OUT}/turned-${what.replace(/\W+/g, '-')}.png`);
    await turn(UP);
    const after = await q(boxesOf, spec);
    const moved = before.filter((b, i) => { const a = after[i]; return !a || a.kind !== b.kind || ['l', 't', 'r', 'b'].some((k) => Math.abs(a[k] - b[k]) > 1.5); });
    ok(before.length === after.length && !moved.length, tag(`${what}, turned back: everything stands where it stood${moved.length ? `; not: ${moved.map((b) => `${b.kind} from ${Math.round(b.l)},${Math.round(b.t)}..${Math.round(b.r)},${Math.round(b.b)} to ${JSON.stringify(after[before.indexOf(b)] || null)}`).slice(0, 4).join(' | ')}` : ''}`));
    if (up) await up('after');
  };
  try {
    ok(await t.atTitle(), tag('boots'));
    await sleep(700);
    await both('the title', { logo: '.title-logo', tagline: '.title-tagline', buttons: '.title-btn', version: '.title-version' });
    await turn(SIDE);
    ok(await t.clickText('button', 'New Realm') && await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('New Realm, sideways: the world is up'));
    const first = await q(async () => { const I = await import(new URL('game/meta/intel.js', document.baseURI).href); const hd = window.__hd; hd.hideDev(true); hd.state.settings.leaderVoices = false; hd.state.tutorial.seen.W0 = true; hd.state.tutorial.seen.W1 = true; return I.tutorialRegionId(hd.state, hd.world); });
    const hint = async (what) => {
      const up = await t.waitFor(() => { const e = document.querySelector('.coach:not([hidden]) .coach-text'); return !!e && /glowing region/.test(e.textContent); }, 6000);
      const p = await regionAt(first);
      ok(up, tag(`${what}: "Tap a glowing region" points at its region (${Math.round(p.x)},${Math.round(p.y)})`));
    };
    await hint('the first hint');
    await turn(UP);
    await hint('turned upright');
    await turn(SIDE);
    await hint('and sideways again');
    await turn(UP);
    const ids = await q(async () => {
      const P = await import(new URL('game/meta/progression.js', document.baseURI).href); const hd = window.__hd;
      hd.state.settings.hints = false; hd.conquerRegions(7); hd.state.stats.battlesWon = 8; hd.grantGold(5e6);
      for (const k of ['rally', 'firestorm', 'bulwark', 'march', 'levy']) hd.state.upgrades[k] = 3;
      return P.frontier(hd.state, hd.world).filter((r) => P.attackable(hd.state, hd.world, r));
    });
    await sleep(3200);
    await q(() => { for (const b of document.querySelectorAll('.toasts .toast-close')) b.click(); });
    await q((id) => window.__hd.selectRegion(id), ids[0]);
    await sleep(900);
    const seen = async (where) => { const p = await regionAt(ids[0]); const card = await q(() => { const r = document.querySelector('.hd-dock').getBoundingClientRect(); return { l: r.left, t: r.top }; }); const w = await q(() => [innerWidth, innerHeight]);
      ok(p.x > 24 && p.y > 66 && (w[0] > w[1] ? p.x < card.l - 24 && p.y < w[1] - 24 : p.x < w[0] - 24 && p.y < card.t - 24), tag(`the chosen region is in view, clear of its card (${where}: ${Math.round(p.x)},${Math.round(p.y)}; the card from ${Math.round(card.l)},${Math.round(card.t)})`)); };
    await both('a region card', MAP, { side: () => seen('sideways'), up: (when) => seen(`upright, ${when}`) });
    await q(() => { const hd = window.__hd; hd.selectRegion(null); hd.raid(null, { sec: 900 }); hd.offerEvent('merchant'); });
    await sleep(900);
    await both('a raid and an offer', MAP);
    await q(() => { const hd = window.__hd; const ev = hd.state.worldEvents.pending; if (ev) hd.events.answer(ev.id, 'decline'); hd.state.frontier.incoming = []; for (const b of document.querySelectorAll('.toasts .toast-close')) b.click(); });
    ok(await t.clickSel('.hud-btn[aria-label^="War Council"]'), tag('the War Council'));
    await sleep(600);
    await both('the War Council', { council: '.council', hud: '.hud' });
    await t.clickSel('.council-close');
    await sleep(400);
    await q((id) => window.__hd.startBattle(id), ids[0]);
    ok(await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 30000), tag('a battle'));
    await q(() => { const hd = window.__hd; hd.battles.setGate(hd.battles.list()[0].id, () => true); });
    await sleep(900);
    const all = (top, foot, edge) => async () => { const [w, h] = await q(() => [innerWidth, innerHeight]); const off = await sitesOff(top, 8, w - edge, h - foot); ok(off === 0, tag(`every settlement of the battle is in view, ${w}x${h}${off ? `; ${off} not` : ''}`)); };
    await both('a battle', BATTLE, { side: all(56, 56, 66), up: all(100, 170, 8) });
    await q(() => { const hd = window.__hd; for (const r of hd.battles.list()) hd.battles.setGate(r.id, null); hd.winBattle(); });
    await t.waitFor(() => { const e = document.querySelector('.results-card'); return !!e && e.getClientRects().length > 0; }, 15000);
    await sleep(1500);
    await both('the victory card', { card: '.results-card', button: '.results-action' }, { free: ['card/button'] });
  } catch (e) {
    ok(false, tag(`unexpected error: ${e && e.stack}`));
  } finally {
    const errs = t.unexpected();
    ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs[0]}` : ''}`));
    allErrors.push(...errs.map((e) => `[sideways turned] ${e}`));
    await t.page.close();
  }
}

export async function sidewaysChecks({ launch, BASE, ok, sleep, allErrors }) {
  console.log('\n== a low, wide screen: phones held sideways (one with a notch), a desktop window at 200 % zoom ==');
  await mkdir(OUT, { recursive: true });
  const open = makeOpen(launch, sleep);
  const noNotch = process.argv.includes('--engine=webkit'); // (tools/webkit.js has none to offer)
  if (noNotch) console.log('  without the iPhone: this engine knows no notch');
  const [screens, narrow] = [VIEWS, [...VIEWS, NARROW]].map((list) => list.filter((v) => !(noNotch && v.notch)));
  const views = screens.filter((v) => !process.env.SIDEWAYS_ONLY || String(v.width) === process.env.SIDEWAYS_ONLY);
  const jobs = [];
  if (!process.env.SIDEWAYS_ONLY || process.env.SIDEWAYS_ONLY === 'turned') jobs.push(() => turned(open, BASE, ok, sleep, allErrors));
  for (const v of views) jobs.push(() => view(open, BASE, ok, sleep, allErrors, v));
  for (const v of !process.env.SIDEWAYS_ONLY || process.env.SIDEWAYS_ONLY === 'larger' ? narrow : narrow.filter((x) => String(x.width) === process.env.SIDEWAYS_ONLY)) jobs.push(() => larger(open, BASE, ok, sleep, allErrors, v));
  await Promise.all([0, 1].map(async () => { while (jobs.length) await jobs.shift()(); })); // two pages at a time
}
