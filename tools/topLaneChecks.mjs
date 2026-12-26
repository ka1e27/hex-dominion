// The top lane (lead, 2026-10-04): every top-centre notice shares one column, each in its own slot, never overlapping; order: the leader banner, then event
// offers, then the rest (Deeds, contracts, Trophies, streak, Vendettas). A phone shows at most two (the rest wait). Run by tools/check.mjs (`--only=toplane`),
// desktop 1440x900 and a phone 390x844, seed 7; what hangs under the gold bar in a challenge on three phones, a tablet and a small window. The stage is set with dev hooks (the notices themselves are the game's own: a leader line, a world event,
// a Vendetta, Deed / contract / streak toasts with their real classes). Screenshots go to screenshots/phase8/ unless PHASE8_SHOTS=0.
import { mkdir } from 'node:fs/promises';
import { makeOpen } from './robustChecks.mjs';
import { TOASTS_DIGEST } from '../game/scenes/timing.js';

const OUT = 'screenshots/phase8';

/** In the page: the top notices as layout boxes in #ui (the banner's card, every toast not leaving), top to bottom. */
const LANE = () => {
  const lane = [];
  const banner = document.querySelector('.leader-banner');
  const card = banner && banner.firstElementChild;
  if (banner && banner.dataset.state === 'in' && card && card.offsetHeight > 0) lane.push({ kind: 'banner', x: banner.offsetLeft + card.offsetLeft, y: banner.offsetTop + card.offsetTop, w: card.offsetWidth, h: card.offsetHeight });
  const col = document.querySelector('.toasts');
  for (const t of col.children) {
    if (t.classList.contains('is-out') || !t.offsetHeight) continue;
    const kind = t.classList.contains('is-event') ? 'event' : t.classList.contains('is-vendetta') ? 'vendetta' : t.classList.contains('is-deed') ? 'deed' : 'toast';
    lane.push({ kind, x: col.offsetLeft + t.offsetLeft, y: col.offsetTop + t.offsetTop, w: t.offsetWidth, h: t.offsetHeight });
  }
  const overlaps = [];
  for (let i = 0; i < lane.length; i++) for (let j = i + 1; j < lane.length; j++) {
    const a = lane[i]; const b = lane[j];
    if (a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5) overlaps.push(`${a.kind}/${b.kind}`);
  }
  return { lane: lane.sort((a, b) => a.y - b.y).map((x) => x.kind), overlaps, queued: window.__hd.services.ui.toasts.queued() };
};

async function scenario(open, BASE, ok, sleep, allErrors, { width, height, mobile, name }) {
  const t = await open(`${BASE}/index.html?dev=1&seed=7`, { width, height, mobile });
  const q = (fn, ...a) => t.page.eval(fn, ...a);
  const tag = (s) => `toplane ${name}: ${s}`;
  const shot = async (n) => { if (process.env.PHASE8_SHOTS !== '0') { await t.page.screenshot(`${OUT}/toplane-${name}-${n}.png`); console.log(`  shot ${OUT}/toplane-${name}-${n}.png`); } };
  try {
    ok(await t.atTitle(), tag('boots'));
    ok(await t.clickText('button', 'New Realm'), tag('New Realm'));
    ok(await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('the world is up'));
    // (the rivals' own voices are off while the lane is staged: a first contact spoken as the mists part would take the banner's slot at a random moment)
    await q(() => { const hd = window.__hd; hd.hideDev(true); hd.state.settings.hints = false; hd.state.settings.leaderVoices = false; hd.conquerRegions(6); hd.grantGold(20000); });
    await sleep(1200 + TOASTS_DIGEST.windowMs); // the conquests' own news (a Deed) is on screen first: it now waits out the post-battle digest window (Phase 10A)
    // a toast first, then the leader speaks, then an event offer, a Vendetta, a Deed, a contract and a streak toast arrive
    await q(() => {
      const hd = window.__hd; const ui = hd.services.ui; const f = hd.world.factions.find((x) => x.id > 1 && !x.absent);
      ui.toasts.update({ id: 'tl-streak', type: 'info', icon: 'flame', message: 'Streak broken: 3 conquests in a row.', duration: 30000 });
      ui.leaderBanner.update({ name: 'Gashrok', title: 'Khan', line: 'Your borders grow fat. We will see how they hold.', faction: f, durationMs: 0 });
      hd.offerEvent('deserters');
      hd.vendetta(undefined, { sec: 600 });
      ui.toasts.update({ id: 'tl-deed', type: 'success', icon: 'trophy', className: 'is-deed', seal: 'trophy', message: 'Deed earned: Unstoppable (silver): Streak window +30 s', duration: 30000 });
      ui.toasts.update({ id: 'tl-contract', type: 'success', icon: 'bounty', seal: 'bounty', message: 'Contract fulfilled: take a typed region. +1 Renown', duration: 30000 });
    });
    await sleep(1200);
    const a = await q(LANE);
    ok(a.overlaps.length === 0, tag(`no two top notices overlap (${JSON.stringify(a.lane)}${a.overlaps.length ? `; overlapping ${a.overlaps.join(', ')}` : ''})`));
    ok(a.lane[0] === 'banner', tag('the leader banner leads the column'));
    const ev = a.lane.indexOf('event');
    ok(ev < 0 ? mobile : ev === 1, tag(`the event offer comes right after it (${ev})`));
    if (mobile) ok(a.lane.length <= 2 && a.queued > 0, tag(`a phone shows at most two notices, the rest wait (${a.lane.length} shown, ${a.queued} queued)`));
    else ok(a.lane.length >= 5, tag(`desktop shows them all (${a.lane.length})`));
    await shot('01-banner-and-toasts');
    // the banner leaves: the column closes up, a phone lets the next one out, still no overlap
    await q(() => window.__hd.services.ui.leaderBanner.hide());
    await sleep(1500);
    const b = await q(LANE);
    ok(b.overlaps.length === 0 && b.lane[0] !== 'banner', tag(`after the banner leaves: ${JSON.stringify(b.lane)}, no overlap`));
    ok(b.lane[0] === 'event', tag('the event offer now leads'));
    if (mobile) ok(b.lane.length === 2, tag(`a phone shows two (${b.lane.length})`));
    await shot('02-after-banner');
    // Phase 10B: no leader banner over a modal card. A line spoken while a dialog (the War Council here) is open waits behind it and is spoken once
    // the card has closed; a banner already showing leaves when a card opens.
    await q(() => { window.__hd.state.settings.leaderVoices = true; });
    ok(await t.clickSel('.hud-btn[aria-label="War Council"]'), tag('a press opens the War Council'));
    await sleep(500);
    const spoke = await q(() => { const hd = window.__hd; const f = hd.world.factions.find((x) => x.id > 1 && !x.absent); const r = hd.world.regions.find((x) => hd.state.owner[x.id] === f.id) || hd.world.regions[0]; return !!hd.services.speak('vendetta', f.id, r.id, `tl-${Date.now()}`); });
    await sleep(600);
    const held = await q(() => document.querySelector('.leader-banner').dataset.state);
    ok(spoke && held !== 'in', tag(`a line spoken over the open council waits (spoken ${spoke}, banner ${held})`));
    await t.clickSel('.council-close');
    ok(await t.waitFor(() => document.querySelector('.leader-banner').dataset.state === 'in' && !document.documentElement.hasAttribute('data-dialog'), 3000), tag('it is spoken once the council has closed'));
    ok(await t.clickSel('.hud-btn[aria-label="War Council"]'), tag('the council again, with the banner up'));
    ok(await t.waitFor(() => document.querySelector('.leader-banner').dataset.state !== 'in', 1500), tag('the banner leaves when a modal card opens'));
    await t.clickSel('.council-close');

    // Phase 15B (a real bug found by the --cpu=4 sweep): a leader line or a new toast that arrived while a finger was down on a toast's button pushed the
    // column down under it (a Duel's Decline slid 124 px and the decline was lost). Now the column holds still for the press: the line and the toast wait
    // until it is over. Staged: a Duel offer (voices off, so its own line does not speak), a held press on Decline, and meanwhile a line and a toast.
    await q(() => { const hd = window.__hd; hd.state.settings.leaderVoices = false; hd.services.ui.leaderBanner.hide(); for (const b of document.querySelectorAll('.toasts .toast-close')) b.click(); });
    await sleep(1200);
    const duel = await q(() => window.__hd.offerEvent('duel'));
    ok(!!duel, tag('15B: a Duel is offered'));
    const DECLINE = '.toast[data-id="world-event"]:not(.is-out) .toast-secondary';
    const rectOf = () => q((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, DECLINE);
    let at = null;
    for (let i = 0, prev = null; i < 30 && !at; i++) { await sleep(150); const c = await rectOf(); if (c && prev && Math.abs(c.x - prev.x) < 0.5 && Math.abs(c.y - prev.y) < 0.5) at = c; prev = c; }
    ok(!!at, tag('15B: the offer has settled'));
    await q(() => { window.__hd.state.settings.leaderVoices = true; }); // (a held line is dropped with voices off)
    if (at) {
      if (mobile) await t.page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at.x, y: at.y, id: 1 }] });
      else { await t.page.mouse('mouseMoved', at.x, at.y, 'none', 0); await t.page.mouse('mousePressed', at.x, at.y, 'left', 1); }
      await sleep(80);
      await q(() => {
        const hd = window.__hd; const ui = hd.services.ui; const f = hd.world.factions.find((x) => x.id > 1 && !x.absent);
        ui.leaderBanner.update({ name: 'Gashrok', title: 'Khan', line: 'A duel? My champion will break yours.', faction: f, durationMs: 6000 });
        ui.toasts.update({ id: 'tl-15b', type: 'info', icon: 'star', message: 'News that arrived mid-press', duration: 8000 });
      });
      await sleep(450);
      const mid = await rectOf();
      if (process.env.PHASE8_SHOTS !== '0') { await mkdir('screenshots/phase15', { recursive: true }); await t.page.screenshot(`screenshots/phase15/toplane-${name}-15b-mid-press.png`); }
      const midState = await q(() => ({ banner: document.querySelector('.leader-banner').dataset.state, news: !!document.querySelector('.toast[data-id="tl-15b"]') }));
      if (mobile) await t.page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      else await t.page.mouse('mouseReleased', at.x, at.y, 'left', 0);
      const moved = mid ? Math.hypot(mid.x - at.x, mid.y - at.y) : NaN;
      ok(mid && moved <= 2, tag(`15B: Decline holds still under the press while a line and a toast arrive (moved ${moved.toFixed(1)} px)`));
      ok(midState.banner !== 'in' && !midState.news, tag(`15B: the line and the toast wait for the press (banner ${midState.banner}, toast shown ${midState.news})`));
      ok(await t.waitFor(() => !window.__hd.state.worldEvents.pending, 2000), tag('15B: the release declines the Duel'));
      // (a phone shows one toast beside the banner: the news may wait its turn in the queue, but it is not lost)
      ok(await t.waitFor((m) => document.querySelector('.leader-banner').dataset.state === 'in' && (m ? window.__hd.services.ui.toasts.has('tl-15b') : !!document.querySelector('.toast[data-id="tl-15b"]')), 3000, mobile), tag(`15B: then the line is spoken and the toast ${mobile ? 'is shown or queued' : 'shows'} ${JSON.stringify(await q(() => ({ banner: document.querySelector('.leader-banner').dataset.state, toasts: [...document.querySelectorAll('.toasts > .toast')].map((n) => `${n.dataset.id}${n.className.includes('is-out') ? ' out' : ''}`), queued: window.__hd.services.ui.toasts.queued() })))}`));
    }
  } catch (e) {
    ok(false, tag(`unexpected error: ${e && e.stack}`));
  } finally {
    const errs = t.unexpected();
    ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs[0]}` : ''}`));
    allErrors.push(...errs.map((e) => `[toplane ${name}] ${e}`));
    await t.page.close();
  }
}

/** In the page: the gold bar, each tab under it, the battles' rows, the notices and a rival's words: what is off the screen, what lies over what, what a finger on Leave would press. */
const HUNG = () => {
  const parts = [];
  const add = (kind, n) => { if (n && n.getClientRects().length) { const r = n.getBoundingClientRect(); parts.push({ kind, l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) }); } };
  add('bar', document.querySelector('.hud'));
  for (const n of document.querySelector('.hud-tabs').children) add(n.classList.contains('gt') ? 'challenge' : n.classList.contains('hud-streak') ? 'flame' : n.classList.contains('hud-pip') ? 'envelope' : 'boon', n);
  add('battles', document.querySelector('.battle-tray'));
  for (const n of document.querySelectorAll('.toasts .toast:not(.is-out)')) add('notice', n);
  if (document.querySelector('.leader-banner').dataset.state === 'in') add('rival', document.querySelector('.leader-card'));
  const bad = parts.filter((p) => p.l < 0 || p.t < 0 || p.r > innerWidth || p.b > innerHeight).map((p) => `${p.kind} off the screen (${p.l},${p.t}..${p.r},${p.b})`);
  parts.forEach((a, i) => parts.slice(i + 1).forEach((b) => { const w = Math.min(a.r, b.r) - Math.max(a.l, b.l); const h = Math.min(a.b, b.b) - Math.max(a.t, b.t); if (w > 1 && h > 1) bad.push(`${a.kind} over ${b.kind} by ${w}x${h}`); }));
  const leave = document.querySelector('.gt-leave');
  const q = leave && leave.getClientRects().length ? leave.getBoundingClientRect() : null;
  const hit = q && document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
  return { kinds: parts.map((p) => p.kind), bad, leave: !!(hit && leave.contains(hit)), at: q && { x: q.left + q.width / 2, y: q.top + q.height / 2 } };
};

/**
 * What hangs under the gold bar (PLAN-PHASE17 17Q): a challenge's line, the streak's flame, a Boon left for later, an offer that was closed (the realm's: a challenge
 * has none). On a phone they had one row, and two quick conquests pushed the challenge's Leave button off the screen; a notice came over them, and over the
 * battles' rows.
 */
async function hung(open, BASE, ok, sleep, allErrors, { width, height, mobile, name }) {
  const t = await open(`${BASE}/index.html?dev=1&seed=7`, { width, height, mobile, init: 'window.__HD_TEST_NO_PACING = true; window.__HD_TEST_NO_BOON_MOMENTS = true;' });
  const q = (fn, ...a) => t.page.eval(fn, ...a);
  const tag = (s) => `toplane ${name}: ${s}`;
  const down = async (at) => { if (mobile) await t.page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at.x, y: at.y, id: 1 }] }); else { await t.page.mouse('mouseMoved', at.x, at.y, 'none', 0); await t.page.mouse('mousePressed', at.x, at.y, 'left', 1); } };
  const up = async (at) => { if (mobile) await t.page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await t.page.mouse('mouseReleased', at.x, at.y, 'left', 0); };
  // (a low screen has no room for the battles' rows and the news: the news lies over them while it is up)
  const hangs = async () => { const h = await q(HUNG); return height < 480 ? { ...h, bad: h.bad.filter((b) => !b.startsWith('battles over notice')) } : h; };
  const flameOut = () => q(() => { const s = window.__hd.state; s.streak = { ...s.streak, lastAt: (s.stats.playSec || 0) - 1e5 }; });
  const twoBattles = async () => {
    const ids = await q(async () => { const P = await import(new URL('game/meta/progression.js', document.baseURI).href); const hd = window.__hd; return P.frontier(hd.state, hd.world).filter((r) => P.attackable(hd.state, hd.world, r)).slice(0, 2); });
    for (const id of ids) {
      await q((r) => window.__hd.startBattle(r), id);
      if (!(await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 15000))) return false;
      await q(() => { for (const b of window.__hd.battles.list()) window.__hd.battles.setGate(b.id, () => true); }); // held still
      await sleep(400);
      await t.clickSel('.battle-topright button[aria-label^="Map"]');
      if (!(await t.waitFor(() => window.__hd.scene === 'world', 15000))) return false;
      await sleep(500);
    }
    return ids.length === 2;
  };
  try {
    ok(await t.atTitle(), tag('boots'));
    ok(await t.clickText('button', 'New Realm'), tag('New Realm'));
    ok(await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('the world is up'));
    await q(() => { const hd = window.__hd; hd.state.settings.hints = false; hd.state.settings.leaderVoices = false; hd.conquerRegions(2); });
    ok(await t.waitFor(() => !!window.__hd.challenge.kit, 15000), tag('the challenges are open'));
    await q(() => window.__hd.challenge.play('scenario', 'kingmaker'));
    ok(await t.waitFor(() => window.__hd.challenge.active && window.__hd.scene === 'world' && !!window.__hd.state.challenge, 15000), tag('Kingmaker begins'));
    await q(() => { const hd = window.__hd; hd.state.settings.hints = false; hd.state.settings.leaderVoices = false; hd.state.stats.battlesWon = 8; hd.conquerRegions(4); hd.grantGold(123456); hd.offerBoons(['engineers', 'drillmasters', 'scorchedEarth']); });
    await sleep(700);
    ok(await twoBattles(), tag('two battles run while the map is up'));
    await sleep(TOASTS_DIGEST.windowMs);
    for (const size of ['normal', 'larger']) {
      await q((s) => window.__hd.setOption('textSize', s), size);
      await q(() => { for (const b of document.querySelectorAll('.toasts .toast-close')) b.click(); });
      await sleep(500);
      const alone = await hangs();
      ok(['challenge', 'flame', 'boon', 'battles'].every((k) => alone.kinds.includes(k)) && !alone.bad.length, tag(`${size} text: every tab and the battles' rows are on the screen, none over another (${alone.kinds.join(', ')}${alone.bad.length ? `; ${alone.bad.join('; ')}` : ''})`));
      await q(() => window.__hd.services.ui.toasts.update({ id: 'tl-go', type: 'warning', icon: 'swords', message: 'Raiders from Duskmere march on Winterborough: they strike in 12 s', duration: 60000, action: { label: 'Go', onClick() {} } }));
      await sleep(700);
      const news = await hangs();
      ok(news.kinds.includes('notice') && !news.bad.length && news.leave, tag(`${size} text: a notice starts under all of it, and Leave can be pressed${news.bad.length ? ` (${news.bad.join('; ')})` : ''}`));
      if (process.env.PHASE8_SHOTS !== '0') await t.page.screenshot(`${OUT}/toplane-${name}-03-tabs-${size}.png`);
      if (height < 480) { await q(() => window.__hd.services.ui.toasts.dismissId('tl-go')); continue; } // (sideways a rival's words and the news share the little there is: tools/sidewaysChecks.mjs)
      await q(() => { const hd = window.__hd; const f = hd.world.factions.find((x) => x.id > 1 && !x.absent); hd.services.ui.leaderBanner.update({ name: 'Gashrok', title: 'Khan', line: 'Your borders grow fat. We will see how they hold.', faction: f, durationMs: 0 }); });
      await sleep(700);
      const rival = await hangs();
      ok(rival.kinds.includes('rival') && !rival.bad.length, tag(`${size} text: a rival's words come between them${rival.bad.length ? ` (${rival.bad.join('; ')})` : ''}`));
      await q(() => { const u = window.__hd.services.ui; u.leaderBanner.hide(); u.toasts.dismissId('tl-go'); });
      await sleep(600);
    }
    await q(() => window.__hd.setOption('textSize', 'normal'));
    await sleep(400);
    // THE CLICK RULE: the flame goes out under a press on Leave, and Leave stays where it is
    const at = (await q(HUNG)).at;
    await down(at);
    await sleep(80);
    await flameOut();
    await sleep(500);
    const held = await q(HUNG);
    await up(at);
    ok(!held.kinds.includes('flame') && held.at && Math.hypot(held.at.x - at.x, held.at.y - at.y) <= 2, tag(`Leave stays under the finger while the flame goes out (${Math.round(at.x)},${Math.round(at.y)} -> ${held.at ? `${Math.round(held.at.x)},${Math.round(held.at.y)}` : 'gone'})`));
    ok(await t.waitFor(() => /leave/i.test((document.querySelector('.modal-panel') || {}).textContent || ''), 3000), tag('and asks before it ends the challenge'));
    await q(() => window.__hd.challenge.leave({ silent: true }));
    for (const b of ['Escape']) { await t.page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: b, code: b, windowsVirtualKeyCode: 27 }); await t.page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: b, code: b, windowsVirtualKeyCode: 27 }); }
    ok(await t.waitFor(() => !window.__hd.challenge.active && window.__hd.scene === 'world' && !document.documentElement.hasAttribute('data-dialog'), 15000), tag('back in the realm'));

    // and the battles' rows, which step up when the last tab goes: not from under a finger
    await q(() => { const hd = window.__hd; hd.state.stats.battlesWon = 8; hd.conquerRegions(3); hd.offerEvent('deserters'); hd.offerBoons(['engineers', 'drillmasters', 'scorchedEarth']); });
    await sleep(900);
    ok(await t.clickSel('.toast[data-id="world-event"] .toast-close'), tag('an offer is closed for later'));
    ok(await twoBattles(), tag('two battles of the realm run while the map is up'));
    await sleep(TOASTS_DIGEST.windowMs);
    const realm = await hangs();
    ok(['flame', 'envelope', 'boon', 'battles'].every((k) => realm.kinds.includes(k)) && !realm.bad.length, tag(`the realm's tabs and the battles' rows: none over another (${realm.kinds.join(', ')}${realm.bad.length ? `; ${realm.bad.join('; ')}` : ''})`));
    await q(() => { const hd = window.__hd; hd.services.events.answer(hd.state.worldEvents.pending.id, 'decline'); hd.state.boons2.pending = null; }); // only the flame stays
    await sleep(500);
    const ROW = () => { const r = document.querySelector('.tray-chip').getBoundingClientRect(); return { x: r.left + 40, y: r.top + r.height / 2, tabs: document.querySelector('.hud-tabs').getClientRects().length > 0 && !!document.querySelector('.hud-streak:not([hidden])') }; };
    const row = await q(ROW);
    await down(row);
    await sleep(80);
    await flameOut();
    await sleep(500);
    const still = await q(ROW);
    ok(row.tabs && !still.tabs && Math.abs(still.y - row.y) <= 2, tag(`a battle's row stays under the finger while the last tab goes (${Math.round(row.y)} -> ${Math.round(still.y)})`));
    await up(row);
    ok(await t.waitFor(() => window.__hd.scene === 'battle', 8000), tag('and the press opens its battle'));
  } catch (e) {
    ok(false, tag(`unexpected error: ${e && e.stack}`));
  } finally {
    const errs = t.unexpected();
    ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs[0]}` : ''}`));
    allErrors.push(...errs.map((e) => `[toplane ${name}] ${e}`));
    await t.page.close();
  }
}

export async function topLaneChecks({ launch, BASE, ok, sleep, allErrors }) {
  console.log('\n== top lane: the leader banner, event offers, Vendettas, Deeds, contracts and streak toasts share one column (desktop, phone) ==');
  await mkdir(OUT, { recursive: true });
  const open = makeOpen(launch, sleep);
  await scenario(open, BASE, ok, sleep, allErrors, { width: 1440, height: 900, mobile: false, name: 'desktop' });
  await scenario(open, BASE, ok, sleep, allErrors, { width: 390, height: 844, mobile: true, name: 'phone' });
  await Promise.all([[390, 844, true], [360, 740, true], [740, 310, true]].map(([width, height, mobile]) => hung(open, BASE, ok, sleep, allErrors, { width, height, mobile, name: `${width}x${height}` })));
  await Promise.all([[768, 1024, true], [1280, 720, false]].map(([width, height, mobile]) => hung(open, BASE, ok, sleep, allErrors, { width, height, mobile, name: `${width}x${height}` })));
}
