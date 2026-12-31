// The top lane (lead, 2026-10-04): every top-centre notice shares one column, each in its own slot, never overlapping; order: the leader banner, then event
// offers, then the rest (Deeds, contracts, Trophies, streak, Vendettas). A phone shows at most two (the rest wait). Run by tools/check.mjs (`--only=toplane`),
// desktop 1440x900 and a phone 390x844, seed 7. The stage is set with dev hooks (the notices themselves are the game's own: a leader line, a world event,
// a Vendetta, Deed / contract / streak toasts with their real classes). Then what hangs under the gold bar (tabs, the battles' rows) on four phones, a tablet
// and a desktop, whose window is made small as well: `hung`. TOPLANE_ONLY=768x1024 (or desktop, phone) runs one of them. Screenshots go to screenshots/phase8/ unless
// PHASE8_SHOTS=0.
import { mkdir } from 'node:fs/promises';
import { makeOpen, settledCentre, look } from './robustChecks.mjs';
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
    ok(await t.clickSel('.hud-btn[aria-label^="War Council"]'), tag('a press opens the War Council'));
    await sleep(500);
    const spoke = await q(() => { const hd = window.__hd; const f = hd.world.factions.find((x) => x.id > 1 && !x.absent); const r = hd.world.regions.find((x) => hd.state.owner[x.id] === f.id) || hd.world.regions[0]; return !!hd.services.speak('vendetta', f.id, r.id, `tl-${Date.now()}`); });
    await sleep(600);
    const held = await q(() => document.querySelector('.leader-banner').dataset.state);
    ok(spoke && held !== 'in', tag(`a line spoken over the open council waits (spoken ${spoke}, banner ${held})`));
    await t.clickSel('.council-close');
    ok(await t.waitFor(() => document.querySelector('.leader-banner').dataset.state === 'in' && !document.documentElement.hasAttribute('data-dialog'), 3000), tag('it is spoken once the council has closed'));
    ok(await t.clickSel('.hud-btn[aria-label^="War Council"]'), tag('the council again, with the banner up'));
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
    await t.waitFor((d) => !!document.querySelector(d), 4500, DECLINE);
    await look(t.page, sleep);
    const at = await settledCentre(rectOf, sleep, t.page); // (a notice that has not begun to slide in stands still as well)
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

    // An offer closed with its x and asked back by its envelope is the answer to a press, whoever speaks and whatever else has a button (on a phone it waited 3.6 s
    // for the rival, and the envelope stood there as if nobody had touched it). But it is no passing word: after a dialog it is there again.
    await q(() => {
      const hd = window.__hd; const { toasts, leaderBanner } = hd.services.ui; hd.state.settings.leaderVoices = false; leaderBanner.hide();
      for (const b of document.querySelectorAll('.toasts .toast-close')) b.click();
      for (const r of hd.state.frontier.incoming.splice(0)) toasts.dismissId(`raid-${r.id}`); // (the Vendetta from the start, which waited in the queue: with it there are three buttons for a phone's two places)
    });
    await sleep(1200);
    const OFFER = '.toast[data-id="world-event"]:not(.is-out)';
    const there = (sel, ms) => t.waitFor((s) => { const n = document.querySelector(s); return !!n && !n.hidden; }, ms, sel);
    await q(() => { const hd = window.__hd; hd.offerEvent('harvest'); hd.services.ui.toasts.update({ id: 'tl-go', type: 'warning', icon: 'sword', message: 'Raiders from Duskmere march on Winterborough: they strike in 12 s', duration: 60000, action: { label: 'Go', onClick() {} } }); });
    ok(await there(`${OFFER}.is-in`, 4000) && await t.clickSel(`${OFFER} .toast-close`) && await there('.hud-event-pip', 3000), tag('an offer is closed with its x: its envelope is there'));
    await sleep(500); // (a line that comes with a press on a notice waits)
    await q(() => { const hd = window.__hd; hd.services.ui.leaderBanner.update({ name: 'Gashrok', title: 'Khan', line: 'Your borders grow fat. We will see how they hold.', faction: hd.world.factions.find((x) => x.id > 1 && !x.absent), durationMs: 0 }); });
    await sleep(700);
    const lane0 = await q(LANE);
    ok(lane0.lane.includes('banner') && await t.clickSel('.hud-event-pip') && await there(OFFER, 900), tag(`a press on it while a rival speaks beside a raid's Go brings the offer back at once (${lane0.lane.join(', ')}, then ${(await q(LANE)).lane.join(', ')})`));
    await q(() => window.__hd.services.ui.leaderBanner.hide());
    ok(await t.clickSel('.hud-btn[aria-label^="War Council"]') && await t.waitFor((s) => !document.querySelector(s), 2000, OFFER), tag('a dialog opens: the offer steps back'));
    ok(await t.clickSel('.council-close') && await there(OFFER, 3000), tag(`and is there again once the dialog has closed (${JSON.stringify(await q(() => { const n = window.__hd.services.ui.toasts; return { council: !document.querySelector('.council-close')?.closest('[hidden]') && !!document.querySelector('.council-close')?.offsetParent, held: n.isHeld(), queued: n.queued(), lane: [...n.el.children].map((x) => x.dataset.id) }; }))})`));
    if (mobile) { // the smallest phone at Larger text: an offer joins the raid's notice while that still stands under the gap a rival's words have left; with the gap the two do not fit
      await q(() => window.__hd.setOption('textSize', 'larger'));
      await t.page.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 1, mobile });
      await sleep(900);
      const closed = await t.clickSel(`${OFFER} .toast-close`) && await there('.hud-event-pip', 3000);
      await sleep(500);
      await q(() => { const hd = window.__hd; hd.services.ui.leaderBanner.update({ name: 'Gashrok', title: 'Khan', line: 'Your borders grow fat. We will see how they hold.', faction: hd.world.factions.find((x) => x.id > 1 && !x.absent), durationMs: 0 }); });
      await sleep(900);
      await q(() => window.__hd.services.ui.leaderBanner.hide());
      await sleep(700);
      const again = await t.clickSel('.hud-event-pip') && await there(OFFER, 900);
      await sleep(700);
      const fit = await q(() => { const c = document.querySelector('.toasts'); const end = Math.min(innerHeight, c.getBoundingClientRect().bottom); return [...c.querySelectorAll('.toast:not(.is-out)')].map((n) => ({ id: n.dataset.id, below: Math.round(n.getBoundingClientRect().bottom - end) })); });
      ok(closed && again && fit.length === 2 && fit.every((n) => n.below <= 1), tag(`320x568 at Larger text: an offer beside a raid's notice, a rival having spoken: both are whole (${fit.map((n) => `${n.id} ${n.below > 0 ? `${n.below} px cut off` : 'whole'}`).join(', ')})`));
    }
    // What an accepted offer brought is the answer to a press, too, and the rival who grumbles about that same offer is still speaking then (a phone kept it back for 3.3 s).
    // (Without the raid's notice: beside a rival's words a phone has room for one.)
    if (mobile) {
      await q(() => window.__hd.setOption('textSize', 'default'));
      await t.page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
      await sleep(900);
    }
    await q(() => { const hd = window.__hd; hd.grantGold(1e7); hd.services.ui.toasts.dismissId('tl-go'); hd.services.ui.leaderBanner.update({ name: 'Gashrok', title: 'Khan', line: 'Feast while you can. Winter comes from the east.', faction: hd.world.factions.find((x) => x.id > 1 && !x.absent), durationMs: 0 }); });
    await sleep(700);
    ok(await there(`${OFFER}.is-in`, 2000) && await t.clickSel(`${OFFER} .toast-action:not(.toast-secondary)`), tag('a press on its button while a rival is speaking'));
    const said = await t.waitFor(() => [...document.querySelectorAll('.toast:not(.is-out) .toast-message')].some((n) => /Festival begins/.test(n.textContent)), 1500);
    ok(said && await q(() => window.__hd.services.ui.leaderBanner.isShowing()), tag(`what it brought is said at once, he is speaking still (${(await q(LANE)).lane.join(', ')})`));
    await q(() => { const hd = window.__hd; hd.services.ui.leaderBanner.hide(); const e = hd.state.worldEvents.pending; if (e) hd.services.events.answer(e.id, 'decline'); });
    // (what earlier parts of this scene left waiting would take a phone's two places for half a minute)
    const clearLane = () => t.waitFor(() => {
      const { toasts, leaderBanner } = window.__hd.services.ui;
      leaderBanner.hide();
      for (const b of document.querySelectorAll('.toasts > .toast:not(.is-out) .toast-close')) b.click();
      window.__clear = toasts.el.children.length || toasts.queued() ? 0 : (window.__clear || 0) + 1;
      return window.__clear > 4;
    }, 15000);
    // An offer made while a rival speaks waits for him on a phone, and its envelope brings it at once. Declined, or closed, before he has finished it is done with: the copy that
    // had waited came after him, and its buttons did nothing (PLAN-PHASE17 17AE). (Other news waits behind him, too: once that is there, all that waited is.)
    if (mobile) for (const [how, button] of [['declined', '.toast-secondary'], ['closed with its x', '.toast-close']]) {
      await clearLane();
      await q(() => { const hd = window.__hd; hd.services.ui.leaderBanner.update({ name: 'Gashrok', title: 'Khan', line: 'Feast while you can. Winter comes from the east.', faction: hd.world.factions.find((x) => x.id > 1 && !x.absent), durationMs: 0 }); });
      await sleep(700);
      await q(() => { window.__hd.offerEvent('merchant'); });
      const asked = await there('.hud-event-pip', 3000) && await t.clickSel('.hud-event-pip') && await there(`${OFFER}.is-in`, 2000);
      await look(t.page, sleep);
      const done = await t.clickSel(`${OFFER} ${button}`) && await t.waitFor((s) => !document.querySelector(s), 2000, OFFER);
      const speaking = await q(() => { const { toasts, leaderBanner } = window.__hd.services.ui; toasts.update({ id: 'tl-after', type: 'info', icon: 'star', message: 'News that waited for him', duration: 6000 }); const on = leaderBanner.isShowing(); leaderBanner.hide(); return on; });
      const all = await there('.toast[data-id="tl-after"]', 8000);
      await sleep(400);
      const back = await q((s) => document.querySelector(s)?.textContent || '', OFFER);
      ok(asked && done && speaking && all && !back, tag(`an offer made while a rival speaks, asked for by its envelope and ${how}, does not come back when he has finished (${back ? `"${back.slice(0, 60)}..." is there again` : JSON.stringify({ asked, done, speaking, all })})`));
      await q(() => { const hd = window.__hd; hd.services.ui.toasts.dismissId('tl-after'); const e = hd.state.worldEvents.pending; if (e) hd.services.events.answer(e.id, 'decline'); });
    }
    // The same for "A Boon awaits: tap the Boon chip", which a surrender brings while the neighbour speaks: it still came after the Boon had been taken (in the live version too).
    if (mobile) {
      await clearLane();
      await q(() => { const hd = window.__hd; window.__HD_TEST_NO_PACING = true; hd.services.ui.leaderBanner.update({ name: 'Gashrok', title: 'Khan', line: 'You will not keep it for long.', faction: hd.world.factions.find((x) => x.id > 1 && !x.absent), durationMs: 0 }); });
      await sleep(700);
      await q(() => { window.__hd.offerBoons(['engineers', 'bannermen', 'ironWill']); });
      await look(t.page, sleep);
      const waits = await q(() => window.__hd.services.ui.leaderBanner.isShowing() && !document.querySelector('.toast[data-id="boon-pending"]'));
      const chip = await t.clickSel('.hud-boon-chip') && await there('.boon-card', 3000);
      await look(t.page, sleep);
      const taken = await t.clickSel('.boon-card') && await t.waitFor(() => window.__hd.state.boons2.owned.length === 1 && !document.documentElement.hasAttribute('data-dialog'), 6000);
      const told = await t.waitFor(() => /Boon awaits/.test(document.querySelector('.toasts')?.textContent || ''), 2500);
      ok(waits && chip && taken && !told, tag(`a Boon taken by its chip while a rival speaks: no notice says afterwards that one awaits ${JSON.stringify({ waits, chip, taken, told })}`));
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
  add('card', document.querySelector('.region-card'));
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
  const hangs = async () => {
    let h = null;
    for (let i = 0, was = ''; i < 20; i++) { // once nothing moves any more: on a busy machine a notice is still coming in
      await q(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      h = await q(HUNG);
      const is = JSON.stringify(h);
      if (is === was) break;
      was = is;
      await sleep(120);
    }
    return height < 480 ? { ...h, bad: h.bad.filter((b) => !b.startsWith('battles over notice')) } : h;
  };
  /** An offer (the widest notice there is) that had been closed for later, and a rival's words, beside an open region's card, in a window of this size. */
  const offerBeside = async (w, h) => {
    await resize(w, h);
    await q((id) => window.__hd.selectRegion(id), (await free())[0]);
    await sleep(700);
    const opened = await t.clickSel('.hud-pip');
    await rivalSpeaks();
    await sleep(900);
    const lane = await hangs();
    ok(opened && ['card', 'notice', 'rival', 'battles'].every((k) => lane.kinds.includes(k)) && !lane.bad.length, tag(`${w}x${h}: an offer and a rival's words stand beside an open region's card (${lane.kinds.join(', ')}${lane.bad.length ? `; ${lane.bad.join('; ')}` : ''})`));
    await q(() => window.__hd.services.ui.leaderBanner.hide());
    ok(await t.clickSel('.toast[data-id="world-event"] .toast-close'), tag(`${w}x${h}: and the offer can be closed there`));
    await sleep(600);
  };
  const cancel = async (at) => { if (mobile) await t.page.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }); else { await t.page.mouse('mouseMoved', at.x, height - 40, 'left', 1); await t.page.mouse('mouseReleased', at.x, height - 40, 'left', 0); } };
  const notice = async (id, message, duration = 60000) => { // until it stands still, or waits for its turn
    await q((i, m, d) => window.__hd.services.ui.toasts.update({ id: i, type: 'info', icon: 'coin', message: m, duration: d }), id, message, duration);
    await t.waitFor((i) => { const n = document.querySelector(`.toast[data-id="${i}"]`); return n ? n.classList.contains('is-in') && !n.getAnimations().length : window.__hd.services.ui.toasts.has(i); }, 8000, id);
  };
  const raid = (id) => q((i) => window.__hd.services.ui.toasts.update({ id: i, type: 'warning', icon: 'sword', message: `Raiders from Duskmere march on Winterborough: they strike in 12 s (${i})`, duration: 60000, action: { label: 'Go', onClick() {} } }), id);
  const rivalSpeaks = () => q(() => { const hd = window.__hd; const f = hd.world.factions.find((x) => x.id > 1 && !x.absent); hd.services.ui.leaderBanner.update({ name: 'Gashrok', title: 'Khan', line: 'Your borders grow fat. We will see how they hold.', faction: f, durationMs: 0 }); });
  const emptied = async () => { // (those that wait come out as the others go)
    for (let i = 0; i < 12; i++) {
      await q(() => { for (const b of document.querySelectorAll('.toasts .toast-close')) b.click(); });
      await sleep(350);
      if (await q(() => !document.querySelector('.toasts > .toast') && !window.__hd.services.ui.toasts.queued())) return;
    }
  };
  const spot = (sel) => q((s) => { const n = document.querySelector(s); const r = n && n.getBoundingClientRect(); return r && { x: r.left + Math.min(40, r.width / 2), y: r.top + r.height / 2 }; }, sel);
  const NAME = '.region-card-name';
  /** It goes up from where it was, sooner or later (a busy machine takes its time). */
  const rises = (sel, was) => t.waitFor((s, y) => document.querySelector(s).getBoundingClientRect().top + document.querySelector(s).getBoundingClientRect().height / 2 < y - 20, 4000, sel, was.y);
  const middle = (sel) => q((s) => { const r = document.querySelector(s).getBoundingClientRect(); return (r.left + r.right) / 2; }, sel);
  const flameOut = () => q(() => { const s = window.__hd.state; s.streak = { ...s.streak, lastAt: (s.stats.playSec || 0) - 1e5 }; });
  const flameOn = () => q(() => { const s = window.__hd.state; s.streak = { ...s.streak, count: 4, lastAt: s.frontier.activeSec }; });
  const resize = (w, h) => t.page.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile });
  /** The regions that could be attacked now and are not being fought over. */
  const free = () => q(async () => { const P = await import(new URL('game/meta/progression.js', document.baseURI).href); const hd = window.__hd; return P.frontier(hd.state, hd.world).filter((r) => P.attackable(hd.state, hd.world, r) && !hd.battles.list().some((b) => b.regionId === r)); });
  const startBattles = async (n) => {
    const ids = (await free()).slice(0, n);
    for (const id of ids) {
      await q((r) => window.__hd.startBattle(r), id);
      if (!(await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 15000))) return false;
      await q(() => { for (const b of window.__hd.battles.list()) window.__hd.battles.setGate(b.id, () => true); }); // held still
      await sleep(400);
      await t.clickSel('.battle-topright button[aria-label^="Map"]');
      if (!(await t.waitFor(() => window.__hd.scene === 'world', 15000))) return false;
      await sleep(500);
    }
    return ids.length === n;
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
    ok(await startBattles(2), tag('two battles run while the map is up'));
    await sleep(TOASTS_DIGEST.windowMs);
    for (const size of ['normal', 'larger']) {
      await q((s) => window.__hd.setOption('textSize', s), size);
      await q(() => { for (const b of document.querySelectorAll('.toasts .toast-close')) b.click(); });
      await sleep(500);
      const alone = await hangs();
      if (height < 480 || width >= 768) { // the region's card stands beside them there
        await q(async () => { const P = await import(new URL('game/meta/progression.js', document.baseURI).href); const hd = window.__hd; hd.selectRegion(P.frontier(hd.state, hd.world).find((r) => P.attackable(hd.state, hd.world, r))); });
        await sleep(900);
        const beside = await hangs();
        ok(['challenge', 'flame', 'boon', 'battles', 'card'].every((k) => beside.kinds.includes(k)) && !beside.bad.length, tag(`${size} text: the tabs keep clear of an open region's card (${beside.kinds.join(', ')}${beside.bad.length ? `; ${beside.bad.join('; ')}` : ''})`));
        if (width >= 1000) { /* the bar ends at 80.6 px whatever stands in it (at 79 in Safari, which cuts a line's height to whole pixels), the card's place begins at 84 (app.css) */ const gap = await q(() => document.querySelector('.region-card').getBoundingClientRect().top - document.querySelector('.hud').getBoundingClientRect().bottom); ok(gap >= -1 && gap <= 5.5, tag(`${size} text: where no tab reaches over its place it starts right under the gold bar (${gap.toFixed(1)} px)`)); }
        if (width >= 768) { // and so do the news and a rival's words: the middle of a tablet is the card's
          await emptied();
          await raid('tl-go');
          await rivalSpeaks();
          await sleep(700);
          const lane = await hangs();
          const at = await middle('.toast[data-id="tl-go"]');
          ok(['card', 'notice', 'rival'].every((k) => lane.kinds.includes(k)) && !lane.bad.length && (width < 1000 || Math.abs(at - width / 2) <= 2), tag(`${size} text: a raid's notice and a rival's words stand beside the card${width < 1000 ? '' : ', in the middle of the screen as ever'}${lane.bad.length ? ` (${lane.bad.join('; ')})` : ` (${Math.round(at)} of ${width})`}`));
          await q(() => window.__hd.services.ui.leaderBanner.hide());
          await sleep(600);
        }
        const go = '.toast[data-id="tl-go"] .toast-action';
        const go1 = await spot(go);
        await q(() => window.__hd.selectRegion(null));
        await sleep(500);
        if (width >= 768) {
          const go2 = await spot(go);
          await emptied();
          await notice('tl-a', 'Greenreach prospers');
          const mid = await middle('.toast[data-id="tl-a"]');
          ok(go1 && go2 && Math.abs(go2.x - go1.x) <= 2 && Math.abs(mid - width / 2) <= 2, tag(`${size} text: as the card closes, the raid's Go stays where it is (${go1 && go2 ? Math.round(go2.x - go1.x) : '?'} px); the next news is in the middle again (${Math.round(mid)} of ${width})`));
          await emptied();
        }
      }
      ok(['challenge', 'flame', 'boon', 'battles'].every((k) => alone.kinds.includes(k)) && !alone.bad.length, tag(`${size} text: every tab and the battles' rows are on the screen, none over another (${alone.kinds.join(', ')}${alone.bad.length ? `; ${alone.bad.join('; ')}` : ''})`));
      await q(() => window.__hd.services.ui.toasts.update({ id: 'tl-go', type: 'warning', icon: 'swords', message: 'Raiders from Duskmere march on Winterborough: they strike in 12 s', duration: 60000, action: { label: 'Go', onClick() {} } }));
      await sleep(700);
      const news = await hangs();
      ok(news.kinds.includes('notice') && !news.bad.length && news.leave, tag(`${size} text: a notice starts under all of it, and Leave can be pressed${news.bad.length ? ` (${news.bad.join('; ')})` : ''}`));
      if (process.env.PHASE8_SHOTS !== '0') await t.page.screenshot(`${OUT}/toplane-${name}-03-tabs-${size}.png`);
      if (height < 480) { await q(() => window.__hd.services.ui.toasts.dismissId('tl-go')); continue; } // (sideways a rival's words and the news share the little there is: tools/sidewaysChecks.mjs)
      await rivalSpeaks();
      await sleep(700);
      const rival = await hangs();
      ok(rival.kinds.includes('rival') && !rival.bad.length, tag(`${size} text: a rival's words come between them${rival.bad.length ? ` (${rival.bad.join('; ')})` : ''}`));
      await q(() => { const u = window.__hd.services.ui; u.leaderBanner.hide(); u.toasts.dismissId('tl-go'); });
      await sleep(600);
    }
    await q(() => window.__hd.setOption('textSize', 'normal'));
    await sleep(400);
    if (!mobile) { // a small window: the card opens under the mouse, below the tabs that reach over its place now, and does not move from under it
      await resize(700, 500);
      const open = async () => { await q((id) => window.__hd.selectRegion(id), (await free())[0]); await sleep(700); return spot(NAME); };
      await flameOut();
      await sleep(400);
      await emptied(); // (the news that the streak is over would lie under the mouse, and hold still for it)
      const n1 = await open(); // no tab reaches over its place
      await q(() => window.__hd.selectRegion(null));
      await flameOn();
      await t.page.mouse('mouseMoved', n1.x, n1.y + 150, 'none', 0);
      await sleep(400);
      const n2 = await open();
      const opened = await hangs();
      ok(opened.kinds.includes('card') && !opened.bad.length && n2.y > n1.y + 20, tag(`700x500, a card that opens under the mouse starts below the tabs over its place (${opened.kinds.join(', ')}${opened.bad.length ? `; ${opened.bad.join('; ')}` : ''}; ${Math.round(n2.y - n1.y)} px lower)`));
      await flameOut();
      await sleep(600);
      const n3 = await spot(NAME);
      await t.page.mouse('mouseMoved', 60, 470, 'none', 0);
      ok(Math.abs(n3.y - n2.y) <= 2 && await rises(NAME, n2), tag(`700x500, the flame goes out: the card takes the room once the mouse has left it (${Math.round(n3.y - n2.y)}, then ${Math.round((await spot(NAME)).y - n2.y)} px)`));
      await q(() => window.__hd.selectRegion(null));
      await emptied();
      await notice('tl-x', 'Winterborough prospers');
      const X = '.toast[data-id="tl-x"] .toast-close';
      const x1 = await spot(X);
      await t.page.mouse('mouseMoved', x1.x, x1.y, 'none', 0);
      await open();
      const x2 = await spot(X);
      await t.page.mouse('mouseMoved', 60, 470, 'none', 0);
      const beside = await t.waitFor((s, x) => document.querySelector(s).getBoundingClientRect().left < x - 60, 4000, X, x1.x);
      const lane = await hangs();
      ok(Math.hypot(x2.x - x1.x, x2.y - x1.y) <= 2 && beside && !lane.bad.length, tag(`700x500, a card opens while the mouse is on a notice: that makes room once the mouse has left it (${Math.round(x2.x - x1.x)} px${lane.bad.length ? `; ${lane.bad.join('; ')}` : ''})`));
      await emptied();
      await q(() => window.__hd.selectRegion(null));
      await flameOn();
      await resize(width, height);
      await sleep(600);
    }
    // THE CLICK RULE, below the tabs: the flame goes out, or comes, under a press, and on a phone the tabs' second row with it. What is pressed stays where it is.
    // (No other notice may be up: one that runs out makes room between the look and the press.)
    for (const [what, sel] of [["a battle's row", '.tray-chip'], ["a notice's X", '.toast[data-id="tl-x"] .toast-close']]) {
      const news = what.includes('notice');
      const slid = [];
      let closed = 0;
      for (const change of [flameOut, flameOn]) {
        if (news) { await emptied(); await notice('tl-x', 'Winterborough prospers'); await sleep(700); }
        const was = await spot(sel);
        await down(was);
        await sleep(80);
        await change();
        await sleep(500);
        const is = await spot(sel);
        slid.push(is ? Math.round(is.y - was.y) : NaN);
        if (news) { await up(was); if (await t.waitFor(() => !document.querySelector('.toast[data-id="tl-x"]:not(.is-out)'), 3000)) closed += 1; } else await cancel(was);
        await sleep(600);
      }
      const after = await hangs();
      ok(slid.every((d) => Math.abs(d) <= 2) && (!news || closed === 2), tag(`${what} stays under the finger while the flame goes out and comes back (${slid.join(' and ')} px)${news ? `, and the press closes it (${closed} of 2)` : ''}`));
      ok(after.kinds.includes('flame') && !after.bad.length, tag(`and after that nothing lies over another${after.bad.length ? ` (${after.bad.join('; ')})` : ''}`));
    }
    // the same for a press on Leave, which then asks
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
    ok(await startBattles(2), tag('two battles of the realm run while the map is up'));
    await sleep(TOASTS_DIGEST.windowMs);
    const realm = await hangs();
    ok(['flame', 'envelope', 'boon', 'battles'].every((k) => realm.kinds.includes(k)) && !realm.bad.length, tag(`the realm's tabs and the battles' rows: none over another (${realm.kinds.join(', ')}${realm.bad.length ? `; ${realm.bad.join('; ')}` : ''})`));
    if (width === 1280) { // (the widest window in which the middle of the screen would not do)
      await offerBeside(1180, 720);
      await q(() => window.__hd.selectRegion(null));
      await resize(width, height);
      await sleep(500);
    }
    if (width === 768) { // the card opens, or closes, under a press on a notice
      const X = '.toast[data-id="tl-x"] .toast-close';
      for (const [what, id] of [['opens', (await free())[0]], ['closes', null]]) {
        await emptied();
        await notice('tl-x', 'Winterborough prospers');
        const was = await spot(X);
        await down(was);
        await sleep(80);
        await q((r) => window.__hd.selectRegion(r), id);
        await sleep(500);
        const is = await spot(X);
        await up(was);
        const closed = await t.waitFor(() => !document.querySelector('.toast[data-id="tl-x"]:not(.is-out)'), 3000);
        ok(is && Math.hypot(is.x - was.x, is.y - was.y) <= 2 && closed, tag(`a region's card ${what} under a press on a notice's X: it stays and closes (${is ? `${Math.round(is.x - was.x)},${Math.round(is.y - was.y)} px` : 'gone'}${closed ? '' : ', not closed'})`));
        await sleep(500);
      }
    }
    // a third one, and a region's card: on a phone held upright, and on one that unfolds (the card stands at the right there), the card lay over the rows
    if (width === 375 || width === 768) {
      const wide = width === 768;
      if (wide) await resize(673, 600); // (a small window: the card must be shorter there, too)
      ok(await startBattles(1), tag('a third battle'));
      const PRESSABLE = () => [...document.querySelectorAll('.tray-row > *')].filter((n) => { const r = n.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !e || !n.contains(e); }).length;
      const besideCard = async () => { // the worst of three cards
        const bad = [];
        let least = Infinity;
        for (const id of (await free()).slice(0, 3)) {
          await q((r) => window.__hd.selectRegion(r), id);
          await sleep(600);
          await emptied();
          const h = await hangs();
          if (!h.kinds.includes('card')) bad.push('no card');
          const under = await q(PRESSABLE);
          if (under) bad.push(`${under} of the rows' buttons cannot be pressed`);
          bad.push(...h.bad);
          least = Math.min(least, await q(() => document.querySelector('.region-card-body').clientHeight / parseFloat(getComputedStyle(document.documentElement).fontSize)));
        }
        return { bad: [...new Set(bad)], least };
      };
      if (wide) for (const at of [[width, height], [673, 600]]) await offerBeside(...at);
      const three = await besideCard();
      ok(!three.bad.length, tag(`${wide ? '673x600, ' : ''}three battles and a region's card: none over another, every row can be pressed${three.bad.length ? ` (${three.bad.join('; ')})` : ''}`));
      if (!wide) {
        await q(() => window.__hd.setOption('textSize', 'larger'));
        await sleep(400);
        const larger = await besideCard();
        ok(Math.min(three.least, larger.least) >= 7, tag(`and the card keeps room for its odds, at Larger text too (${three.least.toFixed(1)} and ${larger.least.toFixed(1)} lines of 16 px)`));
        await q(() => window.__hd.setOption('textSize', 'normal'));
        await sleep(400);
      }
      const n1 = await spot(NAME);
      await down(n1);
      await sleep(80);
      await q(() => { const b = window.__hd.battles; b.remove(b.list()[2].id); });
      await sleep(500);
      const n2 = await spot(NAME);
      await cancel(n1);
      ok(Math.abs(n2.y - n1.y) <= 2 && await rises(NAME, n1), tag(`${wide ? '673x600, ' : ''}a battle ends under a press on the card: it takes the room once the finger is up (${Math.round(n2.y - n1.y)}, then ${Math.round((await spot(NAME)).y - n1.y)} px)`));
      await q(() => window.__hd.selectRegion(null));
      if (wide) await resize(width, height);
      await sleep(500);
    }
    await q(() => { const hd = window.__hd; hd.services.events.answer(hd.state.worldEvents.pending.id, 'decline'); hd.state.boons2.pending = null; }); // only the flame stays
    await sleep(500);
    if (width === 375) { // it goes out under a press on the card, which starts right under the rows there
      await q((id) => window.__hd.selectRegion(id), (await free())[0]);
      await sleep(900);
      await emptied();
      const n1 = await spot(NAME);
      await down(n1);
      await sleep(80);
      await flameOut();
      await sleep(500);
      const n2 = await spot(NAME);
      await cancel(n1);
      ok(Math.abs(n2.y - n1.y) <= 2 && await rises(NAME, n1), tag(`the flame goes out under a press on the card: it follows the rows up once the finger is up (${Math.round(n2.y - n1.y)}, then ${Math.round((await spot(NAME)).y - n1.y)} px)`));
      await flameOn(); // the same after a tap on it. What a finger has touched stays `:hover` after it has gone (here: the mouse of a laptop with a touch screen lies there)
      await emptied(); // (the news that the streak is over lies over the card's name)
      const n3 = await t.waitFor((s, y) => document.querySelector(s).getBoundingClientRect().top > y, 4000, NAME, n1.y - 25) && await spot(NAME);
      await t.page.mouse('mouseMoved', n3.x, n3.y, 'none', 0);
      await down(n3);
      await sleep(40);
      await up(n3);
      await sleep(400);
      const touched = await q((s) => document.querySelector(s).matches(':hover'), NAME);
      await flameOut();
      ok(touched && await rises(NAME, n3), tag(`a card that has been tapped follows them up at once (${touched ? '' : 'the tap did not reach it, '}${Math.round((await spot(NAME)).y - n3.y)} px)`));
      await t.page.mouse('mouseMoved', width / 2, 2, 'none', 0);
      await emptied();
      await notice('tl-a', 'Greenreach prospers'); // a card that is a sheet at the bottom leaves the notices the whole width
      const news = await q(() => { const r = document.querySelector('.toast[data-id="tl-a"]').getBoundingClientRect(); return [(r.left + r.right) / 2, r.width]; });
      ok(Math.abs(news[0] - width / 2) <= 2 && news[1] > 150, tag(`a notice beside an open card keeps its place and its width (${news.map(Math.round).join(', ')} px)`));
      await emptied();
      await q(() => window.__hd.selectRegion(null));
      await flameOn();
      await sleep(500);
    }
    if (mobile) { // a touch screen has no hover: what is tapped says what it is, and that is an answer as well
      for (const what of ['two notices are', "a rival's words are"]) {
        await emptied();
        if (what.startsWith('two')) { await notice('tl-a', 'Greenreach prospers'); await notice('tl-b', 'Winterborough prospers'); } else await rivalSpeaks();
        await sleep(700);
        const flame = await spot('.hud-streak');
        await down(flame);
        await sleep(40);
        await up(flame);
        ok(await t.waitFor(() => !!document.querySelector('.toast[data-id="title-info"]:not(.is-out)'), 600), tag(`the flame, tapped while ${what} up, says at once what it is`));
        await q(() => window.__hd.services.ui.leaderBanner.hide());
        await sleep(600);
      }
      await emptied();
    }
    const ROW = () => { const r = document.querySelector('.tray-chip').getBoundingClientRect(); return { x: r.left + 40, y: r.top + r.height / 2, tabs: document.querySelector('.hud-tabs').getClientRects().length > 0 && !!document.querySelector('.hud-streak:not([hidden])') }; };
    const row = await q(ROW);
    await down(row);
    await sleep(80);
    await flameOut();
    await sleep(500);
    const still = await q(ROW);
    ok(row.tabs && !still.tabs && Math.abs(still.y - row.y) <= 2, tag(`a battle's row stays under the finger while the last tab goes (${Math.round(row.y)} -> ${Math.round(still.y)})`));
    await q(() => { // where the rows stand in every frame of the battle's scene
      const at = (window.__rowsAt = []); const until = performance.now() + 6000;
      const look = () => { const r = document.querySelector('.battle-tray').getBoundingClientRect(); if (window.__hd.scene === 'battle' && r.height && at[at.length - 1] !== Math.round(r.top)) at.push(Math.round(r.top)); if (performance.now() < until) requestAnimationFrame(look); };
      requestAnimationFrame(look);
    });
    await up(row);
    ok(await t.waitFor(() => window.__hd.scene === 'battle', 8000), tag('and the press opens its battle'));
    await sleep(900);
    const rowsAt = await q(() => window.__rowsAt);
    ok(rowsAt.length === 1, tag(`whose rows are in their place from its first frame on (${rowsAt.join(' then ')})`));

    // a battle that opens or closes under a press on a notice (the finger came down as "Attack" or "Map" was still at work)
    for (const [where, scene, go] of [['a battle closes', 'world', () => document.querySelector('.battle-topright button[aria-label^="Map"]').click()], ['a battle opens', 'battle', () => document.querySelector('.tray-chip').click()]]) {
      await emptied();
      if (scene === 'battle') await notice('tl-w', 'Greenreach prospers'); // (with two battles' rows a low screen shows one notice over a battle: the newer one goes, but not from under a finger)
      await notice('tl-x', 'Winterborough prospers');
      await sleep(700);
      const was = await spot('.toast[data-id="tl-x"] .toast-close');
      await down(was);
      await sleep(80);
      await q(go);
      const there = await t.waitFor((n) => window.__hd.scene === n, 8000, scene);
      await sleep(300);
      const is = await spot('.toast[data-id="tl-x"] .toast-close');
      await up(was);
      const closed = await t.waitFor(() => !document.querySelector('.toast[data-id="tl-x"]:not(.is-out)'), 3000);
      ok(there && is && Math.hypot(is.x - was.x, is.y - was.y) <= 2 && closed, tag(`${where} under a press on a notice's X: it stays and closes (${is ? `${Math.round(is.x - was.x)},${Math.round(is.y - was.y)} px` : 'gone'}${closed ? '' : ', not closed'})`));
      await sleep(700);
    }

    // the answer to a press comes at once, whatever else is up: a power refused "for 4 s" was said when those were over
    const up3 = () => q(() => [...document.querySelectorAll('.toasts > .toast:not(.is-out)')].map((n) => n.dataset.id));
    const room = width >= 768 && height >= 480;
    await emptied();
    await notice('tl-a', 'Greenreach prospers');
    await notice('tl-b', 'Winterborough prospers');
    await sleep(700);
    const others = await up3();
    ok(await t.clickSel('.power-btn.is-locked'), tag('a press on a power that is not unlocked'));
    const said = await t.waitFor(() => !!document.querySelector('.toast[data-id="refused"].is-in:not(.is-out)'), 600);
    const withIt = await up3();
    ok(said && withIt.length === others.length + (room ? 1 : 0), tag(`is answered at once, beside ${others.join(' and ')} (${withIt.join(', ')})`));
    ok(await t.clickSel('.battle-auto') && (await sleep(400), true) && await t.clickSel('.battle-auto'), tag('two presses on Auto'));
    await sleep(300);
    await t.waitFor(() => { const m = [...document.querySelectorAll('.toasts > .toast:not(.is-out)')].map((n) => n.querySelector('.toast-message').textContent).filter((x) => /^Auto/.test(x)); return m.length === 1 && /^Auto off/.test(m[0]); }, 3000); // (a busy machine gets to the second press late)
    const auto = await q(() => ({ says: [...document.querySelectorAll('.toasts > .toast:not(.is-out)')].map((n) => n.querySelector('.toast-message').textContent).filter((m) => /^Auto/.test(m)), old: window.__hd.services.ui.toasts.has('refused') }));
    ok(auto.says.length === 1 && /^Auto off/.test(auto.says[0]) && (room || !auto.old), tag(`one notice, and it says how it stands now (${JSON.stringify(auto.says)})${room ? '' : '; the answer before it does not come back'}`));
    ok(await t.waitFor(() => !['refused', 'auto'].some((id) => window.__hd.services.ui.toasts.has(id)), 20000) && await t.waitFor((n) => document.querySelectorAll('.toasts > .toast.is-in:not(.is-out)').length === n, 8000, others.length), tag('and then the news is there again'));
    if (!room) { // what asks for an answer against a clock comes before news that has waited longer
      await emptied();
      await raid('go-1');
      await raid('go-2');
      await notice('tl-a', 'Greenreach prospers');
      await raid('go-3');
      await sleep(600);
      const first = await up3();
      await q((id) => window.__hd.services.ui.toasts.dismissId(id), first[0]);
      await sleep(900);
      const next = await up3();
      ok(!first.includes('go-3') && !first.includes('tl-a') && !next.includes('tl-a'), tag(`a raid that waits comes before news that waits longer (${first.join(', ')}, then ${next.join(', ')})`));
    }

    if (!mobile) { // the mouse on its way to the lower one of two notices, as the upper one runs out
      await emptied();
      await notice('tl-a', 'Greenreach prospers', 1500);
      await notice('tl-b', 'Winterborough prospers');
      await sleep(700);
      const two = await q(() => [...document.querySelectorAll('.toasts > .toast')].map((n) => n.dataset.id).join());
      const x = '.toast[data-id="tl-b"] .toast-close';
      const was = await spot(x);
      await t.page.mouse('mouseMoved', was.x, was.y, 'none', 0);
      const gone = await t.waitFor(() => !document.querySelector('.toast[data-id="tl-a"]:not(.is-out)'), 5000);
      await sleep(700);
      const is = await spot(x);
      ok(two === 'tl-a,tl-b' && gone && Math.abs(is.y - was.y) <= 2, tag(`the notice under the mouse stays where it is as the one above it runs out (${Math.round(is.y - was.y)} px)`));
      await t.page.mouse('mouseMoved', width / 2, height - 60, 'none', 0);
      await sleep(600);
      const up1 = await spot(x);
      ok(up1.y < was.y - 20, tag(`and moves up once the mouse has left it (${Math.round(up1.y - was.y)} px)`));
      await rivalSpeaks();
      await sleep(700);
      const under = await spot(x);
      await t.page.mouse('mouseMoved', under.x, under.y, 'none', 0);
      await q(() => window.__hd.services.ui.leaderBanner.hide());
      await sleep(1200);
      const held2 = await spot(x);
      await t.page.mouse('mouseMoved', width / 2, height - 60, 'none', 0);
      await sleep(600);
      const up2 = await spot(x);
      ok(under.y > up1.y + 20 && Math.abs(held2.y - under.y) <= 2 && up2.y < under.y - 20, tag(`the same as a rival's words above it are over (${Math.round(under.y - up1.y)} px down, ${Math.round(held2.y - under.y)}, then ${Math.round(up2.y - under.y)})`));
      await t.page.mouse('mouseMoved', up2.x, up2.y, 'none', 0);
      const over = await q(async () => { window.__hd.services.openSettings(); while (!document.documentElement.hasAttribute('data-dialog')) await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame); return document.querySelectorAll('.toasts > .toast').length; });
      ok(over === 0, tag(`and none stays over a dialog that opens, the mouse on it or not (${over})`));
      await q(() => window.__hd.services.closeSettings());
    } else if (height >= 480) { // a finger that has touched one and gone holds nothing
      await emptied();
      await notice('tl-a', 'Greenreach prospers', 2500);
      await notice('tl-b', 'Winterborough prospers');
      await sleep(700);
      const x = '.toast[data-id="tl-b"] .toast-close';
      const was = await spot(x);
      const words = await spot('.toast[data-id="tl-b"] .toast-message');
      await down(words);
      await sleep(60);
      await up(words);
      const gone = await t.waitFor(() => !document.querySelector('.toast[data-id="tl-a"]'), 9000);
      const is = await spot(x);
      ok(gone && is.y < was.y - 20, tag(`a tap on a notice holds nothing: it moves up as the one above it runs out (${is ? Math.round(is.y - was.y) : '?'} px)`));
    }

    // the same when it was a notice's own button that was pressed, with more news waiting
    await q(() => document.querySelector('.battle-topright button[aria-label^="Map"]').click()); // (an offer waits for the map: PLAN-PHASE23 23E)
    ok(await t.waitFor(() => window.__hd.scene === 'world', 8000), tag('back on the map'));
    await emptied();
    await q(() => { const hd = window.__hd; hd.state.gold = 0; hd.offerEvent('harvest'); });
    for (const [id, words] of [['tl-a', 'Greenreach prospers'], ['tl-b', 'Winterborough prospers'], ['tl-c', 'Duskmere prospers']]) await notice(id, words);
    await sleep(700);
    ok(await t.clickSel('.toast[data-id="world-event"]:not(.is-out) .btn-primary'), tag('a festival is accepted without the gold for it'));
    ok(await t.waitFor(() => !!document.querySelector('.toast[data-id="harvest-short"]:not(.is-out)'), 900), tag(`what it costs is said at once (${(await up3()).join(', ')})`));
    await q(() => { const e = window.__hd.state.worldEvents.pending; if (e) window.__hd.services.events.answer(e.id, 'decline'); });
  } catch (e) {
    ok(false, tag(`unexpected error: ${e && e.stack}`));
  } finally {
    const errs = t.unexpected();
    ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs[0]}` : ''}`));
    allErrors.push(...errs.map((e) => `[toplane ${name}] ${e}`));
    await t.page.close();
  }
}

/**
 * A notice with a button does not move by itself (PLAN-PHASE19 19D): a rival's line, an offer or other news pushed "Decline" from under the finger that was on its way to it, and a
 * notice that ran out above it drew it up. All of it by the game's own means; the place of the button is read in every frame.
 */
async function still(open, BASE, ok, sleep, allErrors, { width, height, mobile }) {
  const t = await open(`${BASE}/index.html?dev=1&seed=7`, { width, height, mobile, init: 'window.__HD_TEST_NO_PACING = true;' });
  const q = (fn, ...a) => t.page.eval(fn, ...a);
  const tag = (s) => `toplane still ${width}x${height}: ${s}`;
  const up = (id) => t.waitFor((i) => { const n = document.querySelector(`.toast[data-id="${i}"].is-in:not(.is-out)`); return !!n && !n.getAnimations().length; }, 6000, id);
  const say = (id, more) => q((i, m) => window.__hd.services.ui.toasts.update({ id: i, type: 'info', icon: 'coin', message: `News: ${i}`, duration: 60000, ...m }), id, more || {});
  const go = (id) => q((i) => window.__hd.services.ui.toasts.update({ id: i, type: 'warning', icon: 'sword', message: 'Raiders from Duskmere march on Winterborough: they strike in 12 s', duration: 60000, action: { label: 'Go', onClick() { window.__went = i; } } }), id);
  const [SHORT, LONG] = ['No.', 'Your borders grow fat, and your towers are thin. We shall see to it.'];
  const line = (words = LONG) => q((l) => { const hd = window.__hd; hd.services.leaderLine({ name: 'Gashrok', title: 'Khan', line: l, faction: hd.world.factions.find((x) => x.id > 1 && !x.absent) }); }, words);
  const lane = () => q(LANE);
  /** How far the button of that notice goes from its place, at most, while `what` happens. */
  const strays = async (id, what) => {
    let last = '';
    for (let k = 0, same = 0; k < 40 && same < 4; k++) { const now = await q((i) => { const b = document.querySelector(`.toast[data-id="${i}"] .toast-action`); return b ? JSON.stringify(b.getBoundingClientRect()) : ''; }, id); same = now && now === last ? same + 1 : 0; last = now; await sleep(100); } // (a tab that has just come or gone above it)
    await q((i) => {
      const at = () => { const b = document.querySelector(`.toast[data-id="${i}"]:not(.is-out) .toast-action`); return b && b.getBoundingClientRect(); };
      const was = at();
      const w = window.__stray = { max: 0, on: true, why: '' };
      (function look() {
        const r = at();
        const by = r ? Math.hypot(r.x - was.x, r.y - was.y) : 0;
        if (!r) w.gone = true;
        else if (by > w.max) { w.max = by; const c = document.querySelector('.toasts'); w.why = `${Math.round(was.y)} to ${Math.round(r.y)}, pushed ${c.style.marginTop || 0}, ${[...c.children].map((n) => `${n.dataset.id}${n.classList.contains('is-out') ? ' (out)' : ''}`).join(' ')}, words ${document.querySelector('.leader-banner').dataset.state}`; }
        if (w.on) requestAnimationFrame(look); })();
    }, id);
    const out = await what();
    const w = await q(() => { window.__stray.on = false; return window.__stray; });
    return { by: `${Math.round(w.max)}${w.max > 1 ? ` px: ${w.why}` : ''}`, ok: w.max <= 1 && !w.gone, out };
  };
  const clear = async () => {
    await q(() => { const { toasts, leaderBanner } = window.__hd.services.ui; leaderBanner.hide(); const e = window.__hd.state.worldEvents.pending; if (e) window.__hd.services.events.answer(e.id, 'decline'); for (const id of ['world-event', 'st-go', 'st-go2', 'st-news', 'st-late']) toasts.dismissId(id); });
    return t.waitFor(() => { const { toasts, leaderBanner } = window.__hd.services.ui; leaderBanner.hide(); for (const n of toasts.el.children) if (!n.classList.contains('is-out')) toasts.dismissId(n.dataset.id); window.__quiet = !toasts.el.children.length && !toasts.queued() && leaderBanner.el.dataset.state === 'idle' ? (window.__quiet || 0) + 1 : 0; return window.__quiet > 8; }, 15000); // (a Deed may still be on its way)
  };
  try {
    ok(await t.atTitle() && await t.clickText('button', 'New Realm') && await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('the world is up'));
    await q(() => { const hd = window.__hd; hd.hideDev(true); hd.state.settings.hints = false; hd.conquerRegions(6); hd.state.stats.battlesWon = 6; });
    await sleep(900);
    ok(await clear(), tag('no notice is up'));

    // a rival speaks while an offer waits for its answer: under it, or (no room there) not now
    await q(() => { window.__hd.state.settings.leaderVoices = false; window.__hd.offerEvent('duel'); });
    ok(await up('world-event'), tag('a Duel is offered'));
    await q(() => { window.__hd.state.settings.leaderVoices = true; });
    const low = height < 480;
    for (const words of low ? [LONG, SHORT] : [LONG]) {
      const a = await strays('world-event', async () => { await line(words); await sleep(900); return lane(); });
      const end = await q(() => { const b = document.querySelector('.leader-banner'); return b.dataset.state === 'in' ? Math.round(b.firstElementChild.getBoundingClientRect().bottom) : 0; });
      ok(a.ok && !a.out.overlaps.length && a.out.lane.join() === (low && words === LONG ? 'event' : 'event,banner') && end <= height - 7, tag(`a rival speaks${low ? (words === LONG ? ', too long for the room that is left' : ', and his few words fit') : ''}: the offer's buttons stay where they are (moved ${a.by} px; ${a.out.lane.join(', ')}${a.out.overlaps.length ? `; over one another: ${a.out.overlaps.join(', ')}` : ''}; down to ${end} of ${height})`));
    }
    const b = await strays('world-event', async () => { const gone = await t.waitFor(() => document.querySelector('.leader-banner').dataset.state === 'idle', 9000); await sleep(200); return { gone }; });
    ok(b.out.gone && b.ok, tag(`and when the words have gone (moved ${b.by} px)`));
    ok(await t.clickSel('.toast[data-id="world-event"] .toast-secondary') && await t.waitFor(() => !window.__hd.state.worldEvents.pending, 3000), tag('Decline declines it'));

    // words that came before the notice stand above it; the next ones wait until those have gone
    if (!low) {
      await clear();
      await line(SHORT);
      await sleep(500);
      await go('st-go');
      await t.waitFor(() => !!document.querySelector('.toast[data-id="st-go"].is-in'), 9000);
      await sleep(400);
      const above = await lane();
      const c = await strays('st-go', async () => { await line(); await sleep(700); return { then: await lane() }; });
      ok(c.ok && !c.out.then.overlaps.length, tag(`a second rival speaks while the first one's words are above a raid's Go: that stays (moved ${c.by} px; ${above.lane.join(', ')}, then ${c.out.then.lane.join(', ')}${c.out.then.overlaps.length ? `; over one another: ${c.out.then.overlaps.join(', ')}` : ''})`));
    }

    // words under a notice make room for what joins that
    if (!low) {
      await clear();
      await go('st-go');
      await up('st-go');
      const f = await strays('st-go', async () => {
        await line(); await sleep(600);
        const one = await lane();
        await say('st-late', { now: true, message: 'The answer to a press, in so many words that they take two lines of a phone' }); await sleep(900);
        return { one, two: await lane() };
      });
      ok(f.ok && f.out.one.lane.join() === 'toast,banner' && f.out.two.lane.join() === 'toast,toast,banner' && !f.out.two.overlaps.length, tag(`what is said to a press comes between a raid's Go and a rival's words, which give way (moved ${f.by} px; ${f.out.one.lane.join(', ')}, then ${f.out.two.lane.join(', ')}${f.out.two.overlaps.length ? '; one over another' : ''})`));
    }

    // an offer while a raid's Go is up
    await clear();
    await q(() => { window.__hd.state.settings.leaderVoices = false; });
    await go('st-go');
    await up('st-go');
    const d = await strays('st-go', async () => { await q(() => window.__hd.offerEvent('merchant')); const there = await up('world-event'); return { there, ...await lane() }; });
    ok(d.out.there && d.ok && !d.out.overlaps.length, tag(`an offer comes under a raid's Go (moved ${d.by} px; ${d.out.lane.join(', ')})`));

    // news above a Go runs out, or steps back for something more urgent
    await clear();
    await say('st-news', { duration: 1500 });
    await up('st-news');
    await go('st-go');
    await up('st-go');
    const e = await strays('st-go', async () => { const left = await t.waitFor(() => !document.querySelector('.toast[data-id="st-news"]:not(.is-out)'), 5000); await sleep(700); return { left }; });
    ok(e.out.left && e.ok, tag(`news that runs out above a raid's Go leaves its room (moved ${e.by} px)`));
    const hidden = await q(() => { const n = document.querySelector('.toast.is-out'); return !n || getComputedStyle(n).visibility === 'hidden'; });
    ok(hidden, tag('and nothing of it can be reached with Tab'));
    const pressed = await t.clickSel('.toast[data-id="st-go"] .toast-action') && await t.waitFor(() => window.__went === 'st-go', 2000);
    ok(pressed && await t.waitFor(() => !document.querySelector('.toasts').children.length, 2000), tag('the press on Go arrives, and the room is given back'));

    // the player's own press on a notice closes up at once, as ever
    await clear();
    await say('st-news');
    await up('st-news');
    await go('st-go');
    await up('st-go');
    const y = () => q(() => document.querySelector('.toast[data-id="st-go"]').getBoundingClientRect().y);
    const y0 = await y();
    ok(await t.clickSel('.toast[data-id="st-news"] .toast-close') && await t.waitFor((was) => document.querySelector('.toast[data-id="st-go"]').getBoundingClientRect().y < was - 20, 1500, y0), tag(`news above it that the player closes: the Go comes up (${Math.round(y0 - await y())} px)`));

    if (mobile) { // two notices fit on a phone: news steps back for a second Go; with two of these a rival waits
      await clear();
      await say('st-news');
      await up('st-news');
      await go('st-go');
      await up('st-go');
      const g = await strays('st-go', async () => { await go('st-go2'); const there = await up('st-go2'); await sleep(400); return { there, ...await lane() }; });
      ok(g.ok && g.out.there && g.out.lane.join() === 'toast,toast' && g.out.queued === 1, tag(`news above a Go steps back for a second one: the first stays (moved ${g.by} px; ${g.out.lane.join(', ')}, ${g.out.queued} waiting)`));
      await q(() => { window.__hd.state.settings.leaderVoices = true; });
      const h = await strays('st-go2', async () => { await line(); await sleep(700); return lane(); });
      ok(h.ok && h.out.lane.join() === 'toast,toast', tag(`two buttons are up: a rival waits, and neither goes (moved ${h.by} px; ${h.out.lane.join(', ')})`));
      await q(() => { window.__hd.state.settings.leaderVoices = false; window.__hd.services.ui.toasts.dismissId('st-go2'); });
    }
    if (low) { // long news and a rival's words, for which there is no room together at Larger text: the words wait until the news has gone
      await q(() => { window.__hd.setOption('textSize', 'larger'); window.__hd.state.settings.leaderVoices = true; });
      await clear();
      await t.page.mouse('mouseMoved', 2, height - 2, 'none', 0); // (Safari's engine has a mouse for a finger here, and news stays while that lies on it)
      await say('st-news', { duration: 3500, message: '+2 Renown · Marshal Osric reaches level 4: choose a skill · Contract fulfilled: three battles won in a row pay 1,250 gold' });
      await up('st-news');
      await q(() => window.__hd.services.ui.leaderBanner.el.style.setProperty('--leader-banner-top', '40px')); // (where the last words stood, in a battle: they slide from there to their place)
      await sleep(500);
      await line();
      let over = '';
      let news = 0;
      let spoken = false;
      for (let k = 0; k < 90 && !spoken; k++) {
        const now = await lane();
        if (now.overlaps.length) over ||= now.overlaps.join(', ');
        if (now.lane.includes('toast')) news += 1;
        spoken = now.lane.includes('banner') && !now.lane.includes('toast');
        await sleep(80);
      }
      ok(news > 0 && !over && spoken, tag(`at Larger text long news and a rival's words have no room together: the words wait for it (${over ? `over one another: ${over}; ` : ''}${spoken ? 'and are spoken then' : 'NEVER SPOKEN'})`));
      await clear();
      await say('st-news', { message: 'A short one' });
      await up('st-news');
      await line(SHORT);
      await sleep(500);
      const both = (await lane()).lane.join();
      await line();
      await sleep(300);
      const then = await q(() => document.querySelector('.leader-line').textContent);
      ok(both === 'banner,toast' && then === SHORT, tag(`short news and few words have room together (${both}), and a second rival waits until the first has gone ("${then}")`));
      await q(() => { window.__hd.setOption('textSize', 'normal'); window.__hd.state.settings.leaderVoices = false; });
    }
    if (width === 320) { // a small phone at Larger text: the room that long news leaves is given up when an offer needs it
      await q(() => window.__hd.setOption('textSize', 'larger'));
      await clear();
      await t.page.mouse('mouseMoved', 2, height - 2, 'none', 0); // (Safari's engine has a mouse for a finger here: it lay on the news, which stays while one does)
      await say('st-news', { duration: 4000, message: 'The harvest is in, and the granaries of the realm are full to the roof. '.repeat(2) });
      await up('st-news');
      await go('st-go');
      const both = await up('st-go') && await q(() => !!document.querySelector('.toast[data-id="st-news"]:not(.is-out)'));
      await t.waitFor(() => !document.querySelector('.toast[data-id="st-news"]:not(.is-out)'), 9000);
      await sleep(600);
      const kept = await q(() => document.querySelectorAll('.toasts > .is-gone').length);
      await q(() => window.__hd.offerEvent('merchant'));
      const there = await up('world-event');
      await sleep(600);
      const fit = await q(() => { const c = document.querySelector('.toasts'); return { end: Math.round(c.getBoundingClientRect().bottom), scrolls: c.scrollHeight > c.clientHeight + 1, of: innerHeight }; });
      ok(both && kept === 1 && there && !fit.scrolls && fit.end <= fit.of - 7, tag(`at Larger text that room is given up when an offer needs it: both notices fit (${both ? '' : 'THE NEWS WAS GONE BEFORE THE RAID CAME; '}${kept} left its room; to ${fit.end} of ${fit.of}${fit.scrolls ? ', and it scrolls' : ''})`));
    }
  } catch (err) {
    ok(false, tag(`unexpected error: ${err && err.stack}`));
  } finally {
    const errs = t.unexpected();
    ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs[0]}` : ''}`));
    allErrors.push(...errs.map((x) => `[toplane still ${width}x${height}] ${x}`));
    await t.page.close();
  }
}

export async function topLaneChecks({ launch, BASE, ok, sleep, allErrors }) {
  console.log('\n== top lane: the leader banner, event offers, Vendettas, Deeds, contracts and streak toasts share one column (desktop, phone) ==');
  await mkdir(OUT, { recursive: true });
  const open = makeOpen(launch, sleep);
  const only = process.env.TOPLANE_ONLY;
  for (const view of [{ width: 1440, height: 900, mobile: false, name: 'desktop' }, { width: 390, height: 844, mobile: true, name: 'phone' }]) if (!only || only === view.name) await scenario(open, BASE, ok, sleep, allErrors, view);
  await Promise.all([[390, 844, true], [740, 310, true], [1280, 720, false], [320, 568, true]].map(([width, height, mobile]) => ({ width, height, mobile })).filter((v) => !only || only === 'still' || only === `still-${v.width}`).map((v) => still(open, BASE, ok, sleep, allErrors, v)));
  for (const three of [[[390, 844, true], [360, 740, true], [740, 310, true]], [[768, 1024, true], [1280, 720, false], [375, 553, true]]]) {
    await Promise.all(three.map(([width, height, mobile]) => ({ width, height, mobile, name: `${width}x${height}` })).filter((v) => !only || only === v.name).map((v) => hung(open, BASE, ok, sleep, allErrors, v)));
  }
}
