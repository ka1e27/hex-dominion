// Real-browser checks for Phase 9 (docs/PLAN-PHASE9.md): the Daily Challenge and the Scenarios, run by tools/check.mjs (`--only=challenges`).
// CHALLENGES_ONLY=desktop|resume|retry|panels|nogold|phone (one or several) runs those of its six pages alone.
// Real presses for what a player presses (Settings > Challenges, Play, Continue, Copy, Back, the tracker's Leave, the banner style); dev hooks only to set
// the stage (a realm with a conquest), to start and win battles fast, and to read state. Screenshots go to screenshots/phase9/ unless PHASE9_SHOTS=0.
//   Desktop (1440x900, mouse), "today" pinned to a capital Daily (?today=):
//   1. the hub opens from Settings > Challenges as a dialog; the Daily card names today's Daily and its goal
//   2. Play: the challenge runs on its own state (the container is in the sandbox), the tracker is on the HUD, the realm's save is not written
//   2b. with Settings open the challenge's clock and its gold both stand (its gold kept coming: PLAN-PHASE17 17I); closed, both run again
//   3. the Daily plays to completion through battles won with the dev hook (real presses on Continue); the result screen shows time, crowns, attempts, streak
//   4. the share line is shareText(shareData(result, record)) and has the plan's form; Copy puts it on the clipboard
//   5. today's reward: the realm gets exactly +1 Renown (saved at once) and nothing else changes in its save but the save bookkeeping
//   6. Back restores the realm: the parked state is unchanged but for that Renown
//   7. a scenario (The Gatekeeper) plays to completion; its stars are saved in the record (memory and storage); the realm is byte-identical before and after
//   8. the banner style: a locked style shows its rule and cannot be chosen; an unlocked one is chosen in Settings and flies on the map (render state + saved)
//   Desktop again, PLAN-PHASE17 17I: a scenario replaced from the hub mid-run counts as an attempt (it vanished uncounted); a reload mid-scenario
//   leaves it resumable, the hub opening on its card's Resume (built, never drawn), resumed where it stood; the record another tab wrote meanwhile is
//   not put back by this tab's next write (it was: a finished Daily lost).
//   Desktop again, PLAN-PHASE17 17J: a retreat counts as lost in a "Win n battles with at most m lost" Daily even when Retry follows (Retry dropped
//   the battle unapplied, so the goal could never fail); the loss that ends the Daily says so, and only that, in the question before it and on its card,
//   which offers no Retry (17AF): only the map, and the Daily's result card.
//   Desktop again, PLAN-PHASE17 17AF: inside Kingmaker, one battle in, no panel promises what only the realm can keep: no Bounty Board, no Treasury, no
//   Prosperity counted down to, a Realm panel of the challenge alone; an attack given up ends the streak, as it says; after its Leave the realm's own are
//   back, the board's first contracts too.
//   And in Hold the Line, a pure battle that pays no gold: no card, panel, notice or result card speaks of gold, a streak or a bounty, or sells anything for
//   it; its region given up in a raid says before and after that the loss ends the challenge, and offers no retaking. Nor does the Bandit Hold of Many Fronts.
//   Phone (390x844, touch): from the TITLE, the hub fits the screen, a past day plays as practice, a reload mid-run offers it again in the Calendar
//   (17I) and it resumes, the tracker's Leave (confirmed) returns to the title, the realm's save untouched; the abandoned run counts as an attempt.
//   No console errors anywhere.
import { mkdir } from 'node:fs/promises';
import { makeOpen } from './robustChecks.mjs';
import { dailySpec } from '../game/meta/daily.js';
import { DAILY } from '../game/config/challenges.js';

const OUT = 'screenshots/phase9';
const SAVE_KEY = 'hexdominion.v2';
const RECORD_KEY = 'hexdominion.v2.record';
const CHALLENGE_KEY = 'hexdominion.v2.challenge';
const CLOCK_MS = 45000; // how long 2 s of a challenge may take: a frame adds at most a quarter of a second, and a crowded machine can draw less than one a second

/** The first Daily from the epoch whose goal is `kind` (a capital Daily is short: a few battles). */
export function dailyWith(kind) {
  for (let d = DAILY.epoch; d < DAILY.epoch + 60; d++) {
    const m = d % 100;
    if (m < 1 || m > 28) continue; // simple: stay inside every month
    if (dailySpec(d).goal.kind === kind) return d;
  }
  return null;
}

/** Leaf paths where two JSON values differ. */
export function diffPaths(a, b, path = '', out = []) {
  if (a === b) return out;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) { out.push(path || '(root)'); return out; }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) diffPaths(a[k], b[k], path ? `${path}.${k}` : k, out);
  return out;
}

function helpers(t, sleep, name) {
  const q = (fn, ...a) => t.page.eval(fn, ...a);
  const shoot = process.env.PHASE9_SHOTS !== '0';
  const shot = async (n) => { if (shoot) { await t.page.screenshot(`${OUT}/${name}-${n}.png`); console.log(`  shot ${OUT}/${name}-${n}.png`); } };
  const shown = (sel) => q((s) => { const e = document.querySelector(s); return !!e && !e.hidden && !e.closest('[hidden]') && e.getClientRects().length > 0; }, sel);
  /** Wins battles until the result screen is up: the next region (the goal's target first), a dev win, a REAL press on Continue. */
  async function playOut(max = 16) {
    let battles = 0;
    for (let i = 0; i < max; i++) {
      if (await shown('.chr')) return battles;
      const id = await q(() => window.__hd.challengeNext());
      if (id == null) { await sleep(700); continue; }
      await q((r) => window.__hd.startBattle(r), id);
      if (!(await t.waitFor(() => window.__hd.scene === 'battle', 8000))) { await sleep(500); continue; }
      await sleep(700);
      await q(() => window.__hd.winBattle());
      if (!(await t.waitFor(() => { const c = document.querySelector('.results-card'); return !!c && !c.hidden && c.getClientRects().length > 0; }, 20000))) continue;
      await sleep(400);
      await t.clickSel('.results-action', 'Continue');
      battles += 1;
      await t.waitFor(() => window.__hd.scene === 'world' || (() => { const r = document.querySelector('.chr'); return !!r && !r.hidden; })(), 15000);
      await sleep(900);
    }
    return battles;
  }
  /** The words of the first `sel` that is shown, as they are read; '' when none is. */
  const read = (sel) => q((s) => { const e = [...document.querySelectorAll(s)].find((x) => !x.hidden && x.getClientRects().length > 0); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, sel);
  /** A region's card as it is read, without its perk: "+12% gold income" is a fact of the land, not an offer. */
  async function regionCard(id) {
    await q((i) => window.__hd.selectRegion(i), id);
    await sleep(700);
    const words = await read('.hd-dock');
    const perk = await read('.region-card-perk');
    await q(() => window.__hd.selectRegion(null));
    await sleep(300);
    return perk ? words.replace(perk, '') : words;
  }
  return { q, shot, shown, playOut, read, regionCard };
}

async function desktop(open, BASE, ok, sleep, allErrors) {
  const today = dailyWith('capital');
  const t = await open(`${BASE}/index.html?dev=1&seed=7&today=${today}`, { width: 1440, height: 900 });
  const { q, shot, shown, playOut } = helpers(t, sleep, 'desktop');
  const tag = (s) => `challenges desktop: ${s}`;
  const main = () => q((k) => localStorage.getItem(k), SAVE_KEY);
  try {
    ok(today != null, tag(`a capital Daily to play (${today})`));
    await t.page.send('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] }).catch(() => {});
    ok(await t.atTitle(), tag('boots'));
    ok(await t.clickText('button', 'New Realm'), tag('New Realm'));
    ok(await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('the world is up'));
    await q(() => { const hd = window.__hd; hd.state.settings.hints = false; hd.conquerRegions(2); hd.services.autosave.save(); });
    ok(await t.waitFor(() => !!window.__hd.challenge.kit, 15000), tag('the challenge kit loads after the boot'));
    ok(await q(() => window.__hd.challenge.unlocked()), tag('the Challenges are open after the first conquest'));

    // 1. Settings > Challenges
    ok(await t.clickSel('.hud .btn-icon[aria-label="Settings"]'), tag('a press on the gear'));
    ok(await t.waitFor(() => { const b = document.querySelector('.settings-challenges'); return !!b && !b.hidden && b.getClientRects().length > 0; }, 4000), tag('Settings shows Challenges'));
    ok(await t.clickSel('.settings-challenges'), tag('a press on Settings > Challenges'));
    ok(await t.waitFor(() => { const h = document.querySelector('.ch-hub'); return !!h && !h.hidden && h.getClientRects().length > 0; }, 8000), tag('the hub opens'));
    await sleep(300);
    const hub = await q(() => { const h = document.querySelector('.ch-hub'); return { role: h.getAttribute('role'), modal: h.getAttribute('aria-modal'), name: h.querySelector('.ch-daily-name').textContent, goal: h.querySelector('.ch-goal').textContent, focusIn: h.contains(document.activeElement), scen: h.querySelectorAll('.ch-scen').length, days: h.querySelectorAll('.ch-day').length }; });
    const spec = dailySpec(today);
    ok(hub.role === 'dialog' && hub.modal === 'true' && hub.focusIn, tag(`a modal dialog with focus inside (${hub.role}, ${hub.modal})`));
    ok(hub.name === spec.name, tag(`the Daily card names ${spec.name} ("${hub.name}")`));
    ok(/capital/i.test(hub.goal), tag(`its goal reads "${hub.goal}"`));
    ok(hub.scen === 6 && hub.days >= 4, tag(`6 scenarios and ${hub.days} calendar days listed`));
    await shot('01-hub-daily');
    for (const tab of ['scenarios', 'calendar', 'banners']) { await t.clickSel(`.ch-tab[data-tab="${tab}"]`); await sleep(250); await shot(`01-hub-${tab}`); }
    await t.clickSel('.ch-tab[data-tab="daily"]');
    await sleep(200);

    // 2. Play
    ok(await t.clickSel('.ch-play'), tag('a press on Play'));
    ok(await t.waitFor(() => window.__hd.challenge.active && window.__hd.scene === 'world' && !!window.__hd.state.challenge, 10000), tag('the Daily runs on its own state'));
    const before = await main(); // the realm was saved as it was parked
    const renownBefore = await q(() => (window.__hd.services.container.main().state.renown || {}).points || 0);
    ok(before === (await q(() => window.__hd.challenge.dev.parkSig)), tag("the realm's save is exactly the parked realm"));
    await sleep(1200);
    const inside = await q(() => ({ id: window.__hd.state.challenge.id, regions: window.__hd.world.regions.length, tracker: (() => { const g = document.querySelector('.gt'); return !!g && !g.hidden && g.getClientRects().length > 0 ? g.textContent : null; })() }));
    ok(inside.id === `daily:${today}` && inside.regions <= 13, tag(`a small continent (${inside.regions} regions), challenge ${inside.id}`));
    ok(!!inside.tracker && inside.tracker.includes(spec.name), tag(`the tracker is on the HUD ("${inside.tracker}")`));
    await shot('02-playing');

    // 2b. a challenge earns on its own clock (PLAN-PHASE17 17I): with Settings open its clock stood still and its gold kept coming
    const at = () => q(() => ({ sec: window.__hd.state.challenge.activeSec, gold: window.__hd.state.stats.goldEarned || 0 }));
    ok(await t.clickSel('.hud .btn-icon[aria-label="Settings"]'), tag('the gear, mid-Daily'));
    ok(await t.waitFor(() => document.documentElement.hasAttribute('data-dialog'), 4000), tag('Settings is open (a dialog)'));
    await sleep(300);
    const s0 = await at();
    await sleep(2500);
    const s1 = await at();
    ok(s1.sec === s0.sec && s1.gold === s0.gold, tag(`with Settings open the clock and the gold both stand (${s0.sec.toFixed(2)} -> ${s1.sec.toFixed(2)} s, ${s0.gold.toFixed(1)} -> ${s1.gold.toFixed(1)} gold)`));
    await t.page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await t.page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    ok(await t.waitFor(() => !document.documentElement.hasAttribute('data-dialog'), 4000), tag('Escape closes Settings'));
    const s2 = await at();
    await sleep(2000);
    const s3 = await at();
    ok(s3.sec > s2.sec + 1 && s3.gold > s2.gold, tag(`closed, both run again (${s2.sec.toFixed(2)} -> ${s3.sec.toFixed(2)} s, ${s2.gold.toFixed(1)} -> ${s3.gold.toFixed(1)} gold)`));

    // 3. play it out
    const n = await playOut(16);
    ok(await shown('.chr'), tag(`the result screen after ${n} battles won`));
    await sleep(500);
    const res = await q(() => ({ title: document.querySelector('.chr-title').textContent, stats: [...document.querySelectorAll('.chr-stats dt')].map((d) => [d.textContent, d.nextElementSibling.textContent]), share: (document.querySelector('.chr-share-text') || {}).textContent || null }));
    const stats = Object.fromEntries(res.stats);
    ok(/done/i.test(res.title), tag(`"${res.title}"`));
    ok(/^\d+:\d\d$/.test(stats.Time || '') && stats.Attempts === '1' && /\d/.test(stats.Crowns || '') && /1 day/.test(stats['Daily streak'] || ''), tag(`time, crowns, attempts, streak shown (${JSON.stringify(stats)})`));
    await shot('03-result');

    // 4. the share line
    const expect = await q(async () => {
      const kit = window.__hd.challenge.kit;
      const o = window.__hd.challenge.dev.lastOutcome;
      return kit.shareText(kit.shareData(o.result, window.__hd.challenge.record));
    });
    ok(res.share === expect, tag(`the share line is shareText(shareData(...)) ("${res.share}")`));
    ok(/^Hex Dominion Daily #\d+ · \d+:\d\d · (👑{1,3}|—) · 1st try [🗡️🛡️✖️]+$/u.test(res.share || ''), tag('it has the plan\'s form: "Hex Dominion Daily #N · mm:ss · 👑 · 1st try 🗡️..."'));
    ok((res.share || '').split(' · ')[1] === stats.Time, tag(`the share line's time is the result's time (${stats.Time})`)); // Phase 10B: 1:37 vs 1:38
    ok(await t.clickSel('.chr-copy'), tag('a press on Copy'));
    ok(await t.waitFor(() => /copied|select/i.test(document.querySelector('.chr-copy-msg').textContent), 3000), tag('Copy answers'));
    const clip = await q(async () => { try { return await navigator.clipboard.readText(); } catch { return null; } });
    ok(clip === null || clip === res.share, tag(`the clipboard holds the share line${clip === null ? ' (not readable headless: the message was checked)' : ''}`));

    // 5. the reward
    const after = await main();
    const renownAfter = await q(() => (window.__hd.services.container.main().state.renown || {}).points || 0);
    ok(renownAfter === renownBefore + 1, tag(`the realm got +1 Renown (${renownBefore} -> ${renownAfter})`));
    const d5 = diffPaths(JSON.parse(before), JSON.parse(after)).filter((p) => !/^(lastSeen|saveSeq)$/.test(p));
    ok(d5.length > 0 && d5.every((p) => p.startsWith('renown')), tag(`the realm's save changed only in its Renown (${d5.join(', ')})`));

    // 6. Back
    ok(await t.clickSel('.chr-back'), tag('a press on Back'));
    ok(await t.waitFor(() => !window.__hd.challenge.active && window.__hd.scene === 'world', 8000), tag('back on the realm\'s map'));
    const sigs = await q(() => ({ a: window.__hd.challenge.dev.parkSig, b: window.__hd.challenge.dev.unparkSig }));
    const d6 = diffPaths(JSON.parse(sigs.a), JSON.parse(sigs.b)).filter((p) => !/^(lastSeen|saveSeq)$/.test(p));
    ok(d6.every((p) => p.startsWith('renown')), tag(`the parked realm came back unchanged but for the Renown (${d6.join(', ') || 'nothing'})`));
    ok(await q(() => window.__hd.world.regions.length > 20 && !window.__hd.state.challenge), tag('the realm\'s own continent is back'));

    await scenarioAndBanner(t, { q, shot, shown, playOut, ok: (c, s) => ok(c, tag(s)), sleep, main });
  } catch (e) {
    ok(false, tag(`unexpected error: ${e && e.stack}`));
  } finally {
    const errs = t.unexpected();
    ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs[0]}` : ''}`));
    allErrors.push(...errs.map((e) => `[challenges desktop] ${e}`));
    await t.page.close();
  }
}

async function scenarioAndBanner(t, { q, shot, shown, playOut, ok, sleep, main }) {
  // 7. a scenario: The Gatekeeper (always open)
  await sleep(1500);
  await q(() => window.__hd.challenge.openHub('scenarios'));
  ok(await t.waitFor(() => { const h = document.querySelector('.ch-hub'); return !!h && !h.hidden; }, 5000), 'the hub opens at the Scenarios');
  const locked = await q(() => [...document.querySelectorAll('.ch-scen.is-locked .ch-scen-blurb')].map((e) => e.textContent));
  ok(locked.length >= 1 && locked.every((s) => /opens once/i.test(s)), `locked scenarios say why (${locked.length}: "${locked[0]}")`);
  ok(await t.clickSel('.ch-scen-play[data-scenario="gatekeeper"]'), 'a press on Play The Gatekeeper');
  ok(await t.waitFor(() => window.__hd.challenge.active && window.__hd.scene === 'world' && window.__hd.state.challenge && window.__hd.state.challenge.id === 'gatekeeper', 10000), 'The Gatekeeper runs');
  const before = await main(); // saved as it was parked
  ok(before === (await q(() => window.__hd.challenge.dev.parkSig)), "the realm's save is exactly the parked realm");
  await sleep(1500);
  ok((await main()) === before, "the realm's save is not written while the scenario runs");
  const n = await playOut(8);
  ok(await shown('.chr'), `its result screen after ${n} battles won`);
  await sleep(400);
  const r = await q(() => ({ stars: document.querySelectorAll('.chr-star.is-on').length, marks: document.querySelectorAll('.chr-marks li').length, rec: window.__hd.challenge.record.scenarios.gatekeeper,
    stored: JSON.parse(localStorage.getItem('hexdominion.v2.record')).scenarios.gatekeeper, share: !!document.querySelector('.chr-share-text') }));
  ok(r.stars >= 1 && r.marks === 3 && !r.share, `stars on the result (${r.stars} of ${r.marks}), no share line for a scenario`);
  ok(r.rec && r.rec.stars === r.stars && r.stored && r.stored.stars === r.stars && r.stored.attempts === 1, `the stars are saved (memory ${r.rec && r.rec.stars}, storage ${r.stored && r.stored.stars})`);
  await shot('04-scenario-result');
  ok((await main()) === before, "the realm's save is still untouched");
  ok(await t.clickSel('.chr-back'), 'Back');
  ok(await t.waitFor(() => !window.__hd.challenge.active && window.__hd.scene === 'world', 8000), 'back on the realm');
  const sigs = await q(() => ({ a: window.__hd.challenge.dev.parkSig, b: window.__hd.challenge.dev.unparkSig }));
  ok(!!sigs.a && sigs.a === sigs.b, `the realm is byte-identical before and after (${sigs.a ? sigs.a.length : 0} bytes)`);
  ok(await q((k) => !localStorage.getItem(k), 'hexdominion.v2.challenge'), 'a finished challenge leaves no save to resume');

  // 8. banner styles
  // the stage, set in the record as stored: the game reads the stored record before every change (another tab may have written it, PLAN-PHASE17 17I)
  await q((k) => { const rec = window.__hd.challenge.record; if (!rec.banners.unlocked.includes('gilded')) rec.banners.unlocked.push('gilded'); localStorage.setItem(k, JSON.stringify(rec)); }, RECORD_KEY);
  ok(await t.clickSel('.hud .btn-icon[aria-label="Settings"]'), 'the gear');
  ok(await t.waitFor(() => { const s = document.querySelector('.settings-banner-section'); return !!s && !s.hidden; }, 4000), 'Settings shows the banner styles');
  const lockedRule = await q(() => { const b = document.querySelector('.settings .settings-banner[data-banner="frost"]'); return { dis: b.getAttribute('aria-disabled'), rule: b.querySelector('.settings-banner-rule').textContent }; });
  ok(lockedRule.dis === 'true' && /30-day/.test(lockedRule.rule), `a locked style shows its rule ("${lockedRule.rule}")`);
  await t.clickSel('.settings .settings-banner[data-banner="frost"]');
  await sleep(200);
  ok(await q(() => window.__hd.challenge.record.banners.selected !== 'frost'), 'a press on a locked style chooses nothing');
  ok(await t.clickSel('.settings .settings-banner[data-banner="gilded"]'), 'a press on Gilded');
  await sleep(300);
  const st = await q(async () => {
    const S = await import(new URL('game/render/sprites.js', document.baseURI).href);
    return { style: S.getBannerStyle(), checked: document.querySelector('.settings .settings-banner[data-banner="gilded"]').getAttribute('aria-checked'), stored: JSON.parse(localStorage.getItem('hexdominion.v2.record')).banners.selected };
  });
  ok(st.style === 'gilded' && st.checked === 'true' && st.stored === 'gilded', `the Gilded banner is chosen, drawn and saved (${JSON.stringify(st)})`);
  await shot('05-settings-banners');
  await q(() => { document.querySelector('.settings .settings-close').click(); });
  await sleep(300);
  // the home keep's flag, close up: a gold hem on the player's banners
  await q(() => { const hd = window.__hd; const home = hd.state.owner.findIndex((o) => o === 0); hd.flyToRegion(home, 160, 10); });
  await sleep(1200);
  await shot('06-gilded-flags');
}

async function phone(open, BASE, ok, sleep, allErrors) {
  const t = await open(`${BASE}/index.html?dev=1&seed=7`, { width: 390, height: 844, mobile: true });
  const { q, shot, shown } = helpers(t, sleep, 'phone');
  const tag = (s) => `challenges phone: ${s}`;
  try {
    ok(await t.atTitle(), tag('boots'));
    ok(await t.clickText('button', 'New Realm'), tag('New Realm'));
    ok(await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('the world is up'));
    await q(() => { const hd = window.__hd; hd.state.settings.hints = false; hd.conquerRegions(1); hd.services.autosave.save(); });
    await t.page.goto(`${BASE}/index.html?dev=1&seed=7`);
    ok(await t.atTitle(), tag('reloaded to the title'));
    ok(await t.waitFor(() => { const b = document.querySelector('.title-challenges'); return !!b && !b.hidden && b.getClientRects().length > 0; }, 15000), tag('the title offers Challenges'));
    const before = await q((k) => localStorage.getItem(k), SAVE_KEY);
    ok(await t.clickSel('.title-challenges'), tag('a touch on Challenges'));
    ok(await t.waitFor(() => { const h = document.querySelector('.ch-hub'); return !!h && !h.hidden && h.getClientRects().length > 0; }, 8000), tag('the hub opens over the title'));
    await sleep(300);
    const fits = () => q(() => { const r = document.querySelector('.ch-hub').getBoundingClientRect(); const over = [...document.querySelectorAll('.ch-hub *')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().right > innerWidth + 0.5).length; return { l: r.left, r: r.right, w: innerWidth, over, doc: document.documentElement.scrollWidth }; });
    let f = await fits();
    ok(f.l >= 0 && f.r <= f.w && f.over === 0 && f.doc <= f.w, tag(`the Daily fits 390 px (${Math.round(f.l)}..${Math.round(f.r)}, ${f.over} overflowing)`));
    await shot('01-hub-daily');
    ok(await t.clickSel('.ch-tab[data-tab="calendar"]'), tag('the Calendar tab'));
    await sleep(250);
    f = await fits();
    ok(f.over === 0, tag(`the calendar fits (${f.over} overflowing)`));
    await shot('02-calendar');
    const past = await q(() => { const b = [...document.querySelectorAll('.ch-day:not(.is-today) .ch-day-btn')][0]; return b ? Number(b.dataset.date) : null; });
    ok(past != null, tag(`a past day to practise (${past})`));
    ok(await t.clickSel(`.ch-day-btn[data-date="${past}"]`), tag('a touch on it'));
    ok(await t.waitFor(() => window.__hd.challenge.active && window.__hd.scene === 'world' && !!window.__hd.state.challenge, 10000), tag('the practice Daily runs'));
    ok(await q(() => window.__hd.state.challenge.practice === true), tag('it is practice'));
    ok(await t.waitFor(() => window.__hd.state.challenge.activeSec >= 2, CLOCK_MS), tag('the active-play clock runs'));
    // a reload mid-run (PLAN-PHASE17 17I): another day's Daily was offered nowhere, and the next Play counted it as a failed attempt
    ok(await t.waitFor((k) => { try { return JSON.parse(localStorage.getItem(k)).challenge.activeSec >= 2; } catch { return false; } }, CLOCK_MS, CHALLENGE_KEY), tag('the run is saved past 2 s'));
    await t.page.goto(`${BASE}/index.html?dev=1&seed=7`);
    ok(await t.atTitle(), tag('reloaded mid-run, to the title'));
    ok(await t.waitFor(() => { const b = document.querySelector('.title-challenges'); return !!b && !b.hidden && b.getClientRects().length > 0; }, 15000), tag('the title offers Challenges'));
    ok(await t.clickSel('.title-challenges'), tag('a touch on Challenges'));
    ok(await t.waitFor(() => { const b = document.querySelector('.ch-hub .ch-panel:not([hidden]) .ch-resume'); return !!b && b.getClientRects().length > 0; }, 8000), tag('the hub opens where the Resume is'));
    const resumeAt = await q(() => { const b = document.querySelector('.ch-hub .ch-panel:not([hidden]) .ch-resume'); return { tab: document.querySelector('.ch-tab[aria-selected="true"]').dataset.tab, label: b.textContent }; });
    ok(resumeAt.tab === 'calendar' && /^Resume Daily #\d+ \(\d+:\d\d\)$/.test(resumeAt.label.trim()), tag(`in the Calendar: "${resumeAt.label.trim()}" (${resumeAt.tab})`));
    f = await fits();
    ok(f.over === 0, tag(`it fits (${f.over} overflowing)`));
    await shot('02b-calendar-resume');
    ok(await t.clickSel('.ch-hub .ch-panel:not([hidden]) .ch-resume'), tag('a touch on Resume'));
    ok(await t.waitFor((d) => { const c = window.__hd.challenge.active && window.__hd.state.challenge; return !!c && c.date === d && c.practice === true && c.activeSec >= 2 && window.__hd.scene === 'world'; }, 10000, past), tag('the practice Daily resumes where it stood'));
    ok(await q((d) => !window.__hd.challenge.record.daily[d], past), tag('a reload is no attempt'));
    await sleep(300);
    ok(await shown('.gt'), tag('the tracker is on the phone HUD'));
    await shot('03-playing');
    ok(await t.clickSel('.gt-leave'), tag("a touch on the tracker's Leave"));
    ok(await t.waitFor(() => !!document.querySelector('.modal-panel'), 3000), tag('it asks first'));
    await shot('04-leave-confirm');
    ok(await t.clickSel('.modal-actions button', 'Leave'), tag('Leave'));
    ok(await t.waitFor(() => !window.__hd.challenge.active && window.__hd.scene === 'title', 8000), tag('back on the title, where it was opened'));
    const after = await q((k) => localStorage.getItem(k), SAVE_KEY);
    ok(after === before, tag("the realm's save is byte-identical"));
    const att = await q((d) => (window.__hd.challenge.record.daily[d] || {}).attempts || 0, past);
    ok(att === 1, tag(`the abandoned practice run counted as an attempt (${att})`));
    ok(await q(() => window.__hd.challenge.dev.parkSig === window.__hd.challenge.dev.unparkSig), tag('the parked realm came back unchanged'));
  } catch (e) {
    ok(false, tag(`unexpected error: ${e && e.stack}`));
  } finally {
    const errs = t.unexpected();
    ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs[0]}` : ''}`));
    allErrors.push(...errs.map((e) => `[challenges phone] ${e}`));
    await t.page.close();
  }
}

/** PLAN-PHASE17 17I, desktop: a run replaced from the hub counts; a reload leaves a scenario resumable; another tab's record is not put back. */
async function replaceResumeTwoTabs(open, BASE, ok, sleep, allErrors) {
  const t = await open(`${BASE}/index.html?dev=1&seed=7`, { width: 1440, height: 900 });
  const { q, shot, shown } = helpers(t, sleep, 'desktop-17i');
  const tag = (s) => `challenges 17I: ${s}`;
  const hubUp = () => { const h = document.querySelector('.ch-hub'); return !!h && !h.hidden && h.getClientRects().length > 0; };
  const stored = () => q((k) => JSON.parse(localStorage.getItem(k) || 'null'), RECORD_KEY);
  try {
    ok(await t.atTitle(), tag('boots'));
    ok(await t.clickText('button', 'New Realm'), tag('New Realm'));
    ok(await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('the world is up'));
    await q(() => { const hd = window.__hd; hd.state.settings.hints = false; hd.conquerRegions(2); hd.services.autosave.save(); });
    ok(await t.waitFor(() => !!window.__hd.challenge.kit, 15000), tag('the kit loads'));
    await q(() => window.__hd.challenge.openHub('scenarios'));
    ok(await t.waitFor(hubUp, 5000), tag('the hub'));
    ok(await t.clickSel('.ch-scen-play[data-scenario="gatekeeper"]'), tag('a press on Play The Gatekeeper'));
    ok(await t.waitFor(() => { const c = window.__hd.challenge.active && window.__hd.state.challenge; return !!c && c.id === 'gatekeeper' && c.activeSec >= 2; }, CLOCK_MS), tag('it runs, its clock past 2 s'));

    // 1. Settings > Challenges > Play, mid-run: the run it replaces counts, as on Retry and Leave
    ok(await t.clickSel('.hud .btn-icon[aria-label="Settings"]'), tag('the gear, mid-run'));
    ok(await t.waitFor(() => { const b = document.querySelector('.settings-challenges'); return !!b && !b.hidden && b.getClientRects().length > 0; }, 4000), tag('Settings offers the Challenges inside one'));
    ok(await t.clickSel('.settings-challenges'), tag('a press on Settings > Challenges'));
    ok(await t.waitFor(hubUp, 5000), tag('the hub, mid-run'));
    if (!(await shown('.ch-scen-play[data-scenario="gatekeeper"]'))) await t.clickSel('.ch-tab[data-tab="scenarios"]');
    ok(await t.clickSel('.ch-scen-play[data-scenario="gatekeeper"]'), tag('a press on Play The Gatekeeper again'));
    ok(await t.waitFor(() => { const m = document.querySelector('.is-over-hub'); return !!m && /Start over\?/.test(m.textContent) && m.getClientRects().length > 0; }, 4000), tag('it asks first (PLAN-PHASE24 24H)'));
    ok(await t.clickSel('.is-over-hub button', 'Start anew'), tag('a press on Start anew'));
    ok(await t.waitFor(() => { const c = window.__hd.challenge.active && window.__hd.state.challenge; return !!c && c.id === 'gatekeeper' && c.activeSec < 1.5 && window.__hd.scene === 'world'; }, 10000), tag('a fresh run'));
    const r1 = await q(() => window.__hd.challenge.record.scenarios.gatekeeper || null);
    const s1 = ((await stored()) || { scenarios: {} }).scenarios.gatekeeper || null;
    ok(!!r1 && r1.attempts === 1 && !!r1.first && r1.first.met === false && !!s1 && s1.attempts === 1,
      tag(`the run it replaced counted as an attempt, unfinished (memory ${r1 && r1.attempts}, stored ${s1 && s1.attempts})`));

    // 2. a reload mid-scenario: the hub opens on its card's Resume, and it resumes where it stood
    ok(await t.waitFor((k) => { try { return JSON.parse(localStorage.getItem(k)).challenge.activeSec >= 2; } catch { return false; } }, CLOCK_MS, CHALLENGE_KEY), tag('the run is saved past 2 s'));
    await t.page.goto(`${BASE}/index.html?dev=1&seed=7`);
    ok(await t.atTitle(), tag('reloaded mid-run, to the title'));
    ok(await t.waitFor(() => { const b = document.querySelector('.title-challenges'); return !!b && !b.hidden && b.getClientRects().length > 0; }, 15000), tag('the title offers Challenges'));
    ok(await t.clickSel('.title-challenges'), tag('a press on Challenges'));
    ok(await t.waitFor(() => { const b = document.querySelector('.ch-hub .ch-panel:not([hidden]) .ch-scen[data-scenario="gatekeeper"] .ch-resume'); return !!b && b.getClientRects().length > 0; }, 8000), tag('the hub opens on the scenario\'s Resume'));
    const lab = await q(() => document.querySelector('.ch-scen[data-scenario="gatekeeper"] .ch-resume').textContent.trim());
    ok(/^Resume The Gatekeeper \(\d+:\d\d\)$/.test(lab), tag(`"${lab}"`));
    ok(await q(() => (window.__hd.challenge.record.scenarios.gatekeeper || {}).attempts === 1), tag('a reload is no attempt'));
    await shot('17i-resume');
    ok(await t.clickSel('.ch-scen[data-scenario="gatekeeper"] .ch-resume'), tag('a press on Resume'));
    ok(await t.waitFor(() => { const c = window.__hd.challenge.active && window.__hd.state.challenge; return !!c && c.id === 'gatekeeper' && c.activeSec >= 2 && window.__hd.scene === 'world'; }, 10000), tag('it resumes where it stood'));

    // 3. another tab writes the record meanwhile (it finished a Daily): this tab's next write keeps it
    const other = await q((k) => {
      const r = JSON.parse(localStorage.getItem(k));
      r.daily['20261001'] = { attempts: 2, first: { met: true, sec: 600, crowns: 3, rating: 1 }, best: { met: true, sec: 540, crowns: 3, rating: 1 }, onDay: true };
      r.rewarded = [20261001, ...(r.rewarded || [])];
      localStorage.setItem(k, JSON.stringify(r));
      return r.daily['20261001'];
    }, RECORD_KEY);
    ok(await t.clickSel('.gt-leave'), tag("a press on the tracker's Leave"));
    ok(await t.waitFor(() => !!document.querySelector('.modal-panel'), 3000), tag('it asks first'));
    ok(await t.clickSel('.modal-actions button', 'Leave'), tag('Leave'));
    ok(await t.waitFor(() => !window.__hd.challenge.active && window.__hd.scene === 'title', 8000), tag('back on the title'));
    const s3 = await stored();
    ok(!!s3 && JSON.stringify(s3.daily['20261001']) === JSON.stringify(other) && s3.rewarded.includes(20261001),
      tag(`the other tab's Daily is still in the record (${s3 && s3.daily['20261001'] ? 'kept' : 'lost'})`));
    ok(!!s3 && s3.scenarios.gatekeeper && s3.scenarios.gatekeeper.attempts === 2, tag(`and this tab's leave counted (${s3 && s3.scenarios.gatekeeper && s3.scenarios.gatekeeper.attempts} attempts)`));
  } catch (e) {
    ok(false, tag(`unexpected error: ${e && e.stack}`));
  } finally {
    const errs = t.unexpected();
    ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs[0]}` : ''}`));
    allErrors.push(...errs.map((e) => `[challenges 17I] ${e}`));
    await t.page.close();
  }
}

/** PLAN-PHASE17 17J: Retry after a retreat applies it, so it counts in a "wins" Daily; 17AF: the one that ends the Daily offers no Retry and leads to its result. */
async function retryCountsInDaily(open, BASE, ok, sleep, allErrors) {
  const day = dailyWith('wins');
  const t = await open(`${BASE}/index.html?dev=1&seed=7&today=${day}`, { width: 1440, height: 900 });
  const { q, read } = helpers(t, sleep, 'desktop-17j');
  const tag = (s) => `challenges 17J: ${s}`;
  const resultUp = () => { const c = document.querySelector('.results-card'); return !!c && !c.hidden && c.dataset.result === 'retreat'; };
  try {
    const goal = day != null ? dailySpec(day).goal : null;
    ok(!!goal && goal.max >= 0, tag(`a "wins" Daily to play (${day}: win ${goal && goal.n}, at most ${goal && goal.max} lost)`));
    ok(await t.atTitle(), tag('boots'));
    ok(await t.clickText('button', 'New Realm'), tag('New Realm'));
    ok(await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('the world is up'));
    await q(() => { const hd = window.__hd; hd.state.settings.hints = false; hd.conquerRegions(2); hd.services.autosave.save(); });
    ok(await t.waitFor(() => !!window.__hd.challenge.kit, 15000), tag('the kit loads'));
    await q(() => window.__hd.challenge.openHub('daily'));
    ok(await t.waitFor(() => { const b = document.querySelector('.ch-play'); return !!b && !b.hidden && b.getClientRects().length > 0; }, 5000), tag('the hub offers Play'));
    ok(await t.clickSel('.ch-play'), tag('a press on Play'));
    ok(await t.waitFor(() => window.__hd.challenge.active && window.__hd.scene === 'world' && !!window.__hd.state.challenge, 10000), tag('the Daily runs'));
    // one retreat more than the goal allows, each followed by a real press on Retry; the last one, which ends the Daily, has none
    const card = () => q(() => ({ words: document.querySelector('.results-tip').textContent, buttons: [...document.querySelectorAll('.results-action')].map((b) => b.textContent.trim()).join(', ') }));
    for (let i = 1; i <= goal.max + 1; i++) {
      if (i === 1) {
        const id = await q(() => window.__hd.challengeNext());
        await q((r) => window.__hd.startBattle(r), id);
      }
      ok(await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live' && window.__hd.battles.list().length === 1, 20000), tag(`battle ${i} runs`));
      await sleep(500);
      const last = i > goal.max;
      await q(() => { const s = window.__hd.state; s.streak = { v: 1, count: 2, lastAt: s.frontier.activeSec, best: 2 }; }); // (two in a row: there is a streak to end)
      await q(() => { window.__hd.battle.stats.sent += 1; }); // (somebody has marched: before that it is called off, and costs nothing)
      ok(await t.clickSel('.battle-retreat'), tag(`retreat ${i}: a press on Retreat`));
      ok(await t.waitFor(() => !!document.querySelector('.modal-panel'), 3000), tag(`retreat ${i}: it asks`));
      await sleep(400);
      const ask = await read('.modal-panel');
      ok(/That loss ends the challenge\./.test(ask) === last, tag(`retreat ${i}: the question ${last ? 'says that it ends the challenge' : 'speaks of no end'} ("${ask}")`));
      ok(/will be wounded/.test(ask) === !last && /ends your conquest streak/.test(ask) === !last, tag(`retreat ${i}: it ${last ? 'names that end alone, no wound and no streak' : 'names the wound and the streak'}`));
      ok(await t.clickSel('.modal-actions button', 'Retreat'), tag(`retreat ${i}: Retreat`));
      ok(await t.waitFor(resultUp, 10000), tag(`retreat ${i}: its card`));
      await sleep(700);
      const c = await card();
      ok(/That loss ends the challenge\./.test(c.words) === last, tag(`retreat ${i}: its card ${last ? 'says that this loss ends the challenge' : 'speaks of no end'} ("${c.words}")`));
      ok(c.buttons === (last ? 'Back to Map' : 'Back to Map, Retry'), tag(`retreat ${i}: it offers "${c.buttons}"`));
      ok(await t.clickSel('.results-action', last ? 'Back to Map' : 'Retry'), tag(`retreat ${i}: a press on ${last ? 'Back to Map' : 'Retry'}`));
      await sleep(400);
      const lost = await q(() => window.__hd.state.challenge.log.filter((e) => e.r === 'l').length);
      ok(lost === i, tag(`retreat ${i} is in the Daily's log as lost (${lost})`));
    }
    ok(await t.waitFor(() => window.__hd.scene === 'world', 10000), tag('the retreat that ended the Daily leads to the map'));
    ok(await t.waitFor(() => { const r = document.querySelector('.chr'); return !!r && !r.hidden && r.getClientRects().length > 0; }, 10000), tag('the Daily\'s result card is up'));
    const out = await q(() => { const o = window.__hd.challenge.dev.lastOutcome; return { met: o && o.result.met, battles: window.__hd.battles.list().length }; });
    ok(out.met === false && out.battles === 0, tag(`the Daily is failed, and no battle runs (met ${out.met}, ${out.battles} battles)`));
    ok(await t.clickSel('.chr-back'), tag('a press on Back'));
    ok(await t.waitFor(() => !window.__hd.challenge.active && window.__hd.scene === 'world', 8000), tag("back on the realm's map"));
  } catch (e) {
    ok(false, tag(`unexpected error: ${e && e.stack}`));
  } finally {
    const errs = t.unexpected();
    ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs[0]}` : ''}`));
    allErrors.push(...errs.map((e) => `[challenges 17J] ${e}`));
    await t.page.close();
  }
}

/** PLAN-PHASE17 17AF: what the panels say inside a challenge, and again in the realm once it is left. Real presses on the HUD and on the panels' own close buttons. */
async function panelsInside(open, BASE, ok, sleep, allErrors) {
  const t = await open(`${BASE}/index.html?dev=1&seed=7`, { width: 1440, height: 900 });
  const { q, shot, read, regionCard } = helpers(t, sleep, 'desktop-17af');
  const tag = (s) => `challenges 17AF: ${s}`;
  /** The words of a panel as they are read (what is hidden is left out), after a press on its HUD button; closed again by its own ✕. */
  const panel = async (name, tab) => {
    const cls = { Realm: 'realm', 'War Council': 'council', Regions: 'regions' }[name];
    ok(await (name === 'Regions' ? t.clickSel('.hud-regions') : t.clickText('.hud-btn', name)), tag(`a press on ${name}`)); // (Regions says how far the continent is, "Regions3/8")
    ok(await t.waitFor((c) => { const e = document.querySelector(`.${c}-close`); return !!e && e.getClientRects().length > 0; }, 4000, cls), tag(`${name} is open`));
    if (tab) ok(await t.clickSel('.council-tab', tab), tag(`its tab ${tab}`));
    await sleep(300);
    const words = await q((c) => document.querySelector(`.${c}-close`).closest('.glass-panel').innerText.replace(/\s+/g, ' '), cls);
    await shot(`17af-${cls}-${(await q(() => window.__hd.challenge.active)) ? 'challenge' : 'realm'}`);
    ok(await t.clickSel(`.${cls}-close`), tag(`${name}'s ✕`));
    ok(await t.waitFor(() => !document.documentElement.hasAttribute('data-dialog'), 4000), tag('it is closed'));
    return words;
  };
  const home = async () => {
    await q(() => { const hd = window.__hd; hd.selectRegion(hd.world.startRegion); });
    await sleep(500);
    const line = await q(() => document.querySelector('.region-card-prosperity').innerText.replace(/\s+/g, ' '));
    const slots = await q(() => [...document.querySelectorAll('.hd-dock *')].filter((e) => !e.children.length && e.getClientRects().length > 0 && / in \d/.test(e.textContent)).map((e) => e.textContent.trim()));
    await q(() => window.__hd.selectRegion(null));
    return { line, slots };
  };
  const FOR_EVER = /kept forever|every dynasty|across dynasties|Trophy wall|Found a Dynasty|This dynasty|All time/i;
  try {
    ok(await t.atTitle(), tag('boots'));
    ok(await t.clickText('button', 'New Realm'), tag('New Realm'));
    ok(await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('the world is up'));
    await q(() => { const hd = window.__hd; hd.state.settings.hints = false; hd.state.settings.leaderVoices = false; hd.conquerRegions(2); hd.services.autosave.save(); });
    ok(await t.waitFor(() => !!window.__hd.challenge.kit, 15000), tag('the kit loads'));
    await q(() => window.__hd.challenge.play('scenario', 'kingmaker'));
    ok(await t.waitFor(() => window.__hd.challenge.active && window.__hd.scene === 'world' && !!window.__hd.state.challenge, 10000), tag('Kingmaker runs'));
    await sleep(600);
    await q(() => window.__hd.startBattle(window.__hd.challengeNext()));
    ok(await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 20000), tag('its first battle runs'));
    await q(() => window.__hd.winBattle());
    ok(await t.waitFor(() => { const c = document.querySelector('.results-card'); return !!c && !c.hidden && c.getClientRects().length > 0; }, 20000), tag('won'));
    await sleep(500);
    await q(() => { const { fx } = window.__hd.renderer; const { spawn } = fx; window.__fx = []; fx.spawn = (kind, ...a) => { window.__fx.push(kind); return spawn(kind, ...a); }; });
    ok(await t.clickSel('.results-action', 'Continue'), tag('Continue'));
    ok(await t.waitFor(() => window.__hd.scene === 'world', 15000), tag('back on its map'));
    await sleep(900);
    ok((await q(() => window.__fx.filter((k) => k === 'coins').length)) === 1, tag('the bounty\'s coins fly to the purse'));

    const front = await regionCard(await q(() => window.__hd.challengeNext()));
    ok(/Income \+\S+\/s Bounty \S+ gold/.test(front), tag(`a region there pays income and a bounty, but not for ever ("${front}")`));
    const realm = await panel('Realm');
    ok(/You are playing a challenge\. Your realm waits untouched/.test(realm) && /This challenge Crowns \d+ \/ \d+ Regions held \d+ \/ \d+/i.test(realm), tag(`the Realm panel is the challenge's ("${realm.slice(0, 110)}…")`));
    ok(!FOR_EVER.test(realm), tag(`and says of nothing that it is kept for ever (${(FOR_EVER.exec(realm) || ['nothing'])[0]})`));
    ok(!/first Boon/i.test(realm), tag('nor that a win brings a Boon'));
    const regions = await panel('Regions');
    ok(/frontier/i.test(regions) && !/Bounty Board|contract/i.test(regions), tag('Regions has no Bounty Board'));
    const council = await panel('War Council', 'Realm');
    ok(/Taxes/.test(council) && !/Treasury|offline/.test(council), tag(`the War Council sells no Treasury ("${council.slice(-120)}")`));
    // PLAN-PHASE21 21E: "Buy all" there buys what is on that list
    const reach = await q(async () => { const hd = window.__hd; hd.grantGold(60000); const { levelsInReach } = await import(new URL('game/app/bestValue.js', document.baseURI).href); return { there: levelsInReach(hd.state, hd.world, { challenge: true }), withTreasury: levelsInReach(hd.state, hd.world) }; });
    ok(await t.clickText('.hud-btn', 'War Council') && await t.waitFor(() => !document.querySelector('.council').hidden, 4000), tag('the War Council again, with gold to spend'));
    const all = await read('.council-all');
    ok(reach.there < reach.withTreasury && all.includes(`up to ${reach.there} upgrades`), tag(`it offers to buy all that it sells ("${all}"; ${reach.withTreasury} with the Treasury)`));
    ok(await t.clickSel('.council-all-buy') && await t.waitFor(() => document.querySelector('.council-all-buy').getAttribute('aria-disabled') === 'true', 4000), tag('"Buy all"'));
    const bought = await q(() => window.__hd.state.upgrades);
    ok(!bought.treasury && bought.taxes > 3, tag(`and no Treasury is bought unseen (${JSON.stringify(bought)})`));
    ok(await t.clickSel('.council-close') && await t.waitFor(() => !document.documentElement.hasAttribute('data-dialog'), 4000), tag('it is closed again'));
    const card = await home();
    ok(/^Prosperity: newly held/.test(card.line) && !/next in/.test(card.line) && !card.slots.length, tag(`a region's card counts down to no Prosperity ("${card.line}", ${card.slots.length} slots that say when)`));

    // two conquests in a row, then an attack given up: the streak ends there as in the realm (the question said so, and it went on, and every later bounty with it)
    const flame = () => q(() => { const c = document.querySelector('.hud-streak'); return !c || c.hidden || !c.getClientRects().length ? '' : c.querySelector('.hud-streak-text').textContent; });
    await q(() => window.__hd.conquerRegions(1));
    ok(await t.waitFor(() => { const c = document.querySelector('.hud-streak'); return !!c && !c.hidden && c.getClientRects().length > 0; }, 4000) && /^×1\.1 · 2$/.test(await flame()), tag(`the streak's flame burns ("${await flame()}")`));
    await q(() => window.__hd.startBattle(window.__hd.challengeNext()));
    ok(await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 20000), tag('an attack runs'));
    await sleep(500);
    await q(() => { window.__hd.battle.stats.sent += 1; }); // (somebody has marched: before that it is called off, and costs nothing)
    ok(await t.clickSel('.battle-retreat'), tag('a press on its Retreat'));
    ok(await t.waitFor(() => !!document.querySelector('.modal-panel'), 3000), tag('it asks'));
    await sleep(400);
    const costs = await read('.modal-panel');
    ok(/Retreating ends your conquest streak\. \(2 in a row, bounty ×1\.1\)/.test(costs), tag(`and names the streak it ends ("${costs}")`));
    ok(await t.clickSel('.modal-actions button', 'Retreat'), tag('Retreat'));
    ok(await t.waitFor(() => { const c = document.querySelector('.results-card'); return !!c && !c.hidden && c.getClientRects().length > 0; }, 20000), tag('its card'));
    await sleep(700);
    ok(await t.clickSel('.results-action', 'Back to Map'), tag('Back to Map'));
    ok(await t.waitFor(() => window.__hd.scene === 'world', 15000), tag('the map'));
    await sleep(500);
    const streak = await q(() => window.__hd.state.streak.count);
    ok(streak === 0 && (await flame()) === '', tag(`the streak is over, and its flame out (${streak}, "${await flame()}")`));

    ok(await t.clickSel('.gt-leave'), tag("the tracker's Leave"));
    ok(await t.waitFor(() => !!document.querySelector('.modal-panel'), 3000), tag('it asks first'));
    ok(await t.clickSel('.modal-actions button', 'Leave'), tag('Leave'));
    ok(await t.waitFor(() => !window.__hd.challenge.active && window.__hd.scene === 'world', 10000), tag("the realm's map"));
    await sleep(1500);
    const mine = await panel('Realm');
    ok(/Deeds are kept forever/i.test(mine) && /This dynasty/i.test(mine) && /Found a Dynasty/i.test(mine) && !/challenge\./i.test(mine), tag("back in the realm its panel is the realm's"));
    const board = await panel('Regions');
    ok(/Bounty Board/i.test(board), tag('with its Bounty Board'));
    const shop = await panel('War Council', 'Realm');
    ok(/Treasury/.test(shop) && /offline cap/.test(shop), tag('and the Treasury is for sale'));
    const own = await home();
    ok(/next in \d/.test(own.line) && own.slots.length >= 2, tag(`its regions prosper with time ("${own.line}")`));
  } catch (e) {
    ok(false, tag(`unexpected error: ${e && e.stack}`));
  } finally {
    const errs = t.unexpected();
    ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs[0]}` : ''}`));
    allErrors.push(...errs.map((e) => `[challenges 17AF] ${e}`));
    await t.page.close();
  }
}

/**
 * PLAN-PHASE17 17AF: a scenario that pays no gold (Hold the Line). Its cards offered buildings, scouting and upgrades nobody there can ever pay for and promised
 * "+0.0/s forever", "0 gold", "+25% bounty each"; and a region lost in a raid was to be "retaken", though that loss had ended the challenge.
 */
async function withoutGold(open, BASE, ok, sleep, allErrors) {
  const t = await open(`${BASE}/index.html?dev=1&seed=7`, { width: 1440, height: 900 });
  const { q, shot, read, regionCard } = helpers(t, sleep, 'desktop-17af');
  const tag = (s) => `challenges 17AF, no gold: ${s}`;
  const cardUp = () => t.waitFor(() => { const c = document.querySelector('.results-card'); return !!c && !c.hidden && c.getClientRects().length > 0; }, 20000);
  const GOLD = /gold|bounty|income|reward|forever|prosperity|festival|works|fortif|build|scout|sabotage|\+\s?\d+%/i;
  const says = (w) => (GOLD.exec(w) || ['nothing'])[0];
  try {
    ok(await t.atTitle(), tag('boots'));
    ok(await t.clickText('button', 'New Realm'), tag('New Realm'));
    ok(await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('the world is up'));
    await q(() => { const hd = window.__hd; hd.state.settings.hints = false; hd.state.settings.leaderVoices = false; hd.conquerRegions(2); hd.services.autosave.save(); });
    ok(await t.waitFor(() => !!window.__hd.challenge.kit, 15000), tag('the kit loads'));
    await sleep(700);
    const theirs = await q(() => window.__hd.challengeNext());
    const before = await regionCard(theirs);
    ok(/Income \+\S+ forever/.test(before) && /Bounty \S+ gold/.test(before) && /Scout/.test(before), tag(`a card of the realm speaks of gold ("${before.slice(0, 160)}…")`));

    const runs = (id) => t.waitFor((i) => window.__hd.challenge.active && window.__hd.scene === 'world' && !!window.__hd.state.challenge && window.__hd.state.challenge.id === i, 10000, id);
    await q(() => window.__hd.challenge.play('scenario', 'manyFronts'));
    ok(await runs('manyFronts'), tag('Many Fronts runs'));
    await sleep(900);
    const camp = await q(() => window.__hd.world.regions.find((r) => r.type === 'bandit').id);
    const hold = await regionCard(camp);
    ok(/Bandit Hold/.test(hold) && /\+2 Renown/.test(hold) && !GOLD.test(hold), tag(`its Bandit Hold promises Renown and no bounty (it says ${says(hold)}: "${hold}")`));
    await q((i) => { window.__hd.state.owner[i] = 0; }, camp);
    const taken = await regionCard(camp);
    ok(/Bandit Hold/.test(taken) && /Its Renown is yours/.test(taken) && !GOLD.test(taken), tag(`nor, once it is taken, that one was paid (it says ${says(taken)}: "${taken}")`));

    await q(() => window.__hd.challenge.play('scenario', 'holdTheLine'));
    ok(await runs('holdTheLine'), tag('Hold the Line runs'));
    await sleep(900);
    const next = await q(() => window.__hd.challengeNext());
    const front = await regionCard(next);
    ok(/Attack/.test(front) && /Crowns/i.test(front) && !GOLD.test(front), tag(`the card of a region to attack speaks of the battle alone (it says ${says(front)}: "${front}")`));
    await q((i) => { window.__hd.state.intel[i] = { scouted: true, sabotage: 0 }; }, next); // (as a Monastery or the Seer's Lens would have scouted it)
    const known = await regionCard(next);
    ok(/Weak point/.test(known) && !GOLD.test(known), tag(`a scouted one shows its report, no Sabotage (it says ${says(known)}: "${known}")`));
    const own = await regionCard(await q(() => window.__hd.world.startRegion));
    ok(own.length > 0 && !GOLD.test(own), tag(`and an own region's offers nothing that costs gold or brings it (it says ${says(own)}: "${own}")`));
    const purse = await q(() => { const { state } = window.__hd; const was = state.gold; state.gold = 60000; return was; }); // (nor would gold that came from anywhere buy anything there)
    ok(await t.clickText('.hud-btn', 'War Council'), tag('a press on War Council'));
    await sleep(400);
    ok((await read('.council-all')) === '', tag('it offers to buy nothing at once (PLAN-PHASE21 21E)'));
    await q((was) => { window.__hd.state.gold = was; }, purse);
    for (const tab of ['Army', 'Powers', 'Realm']) {
      ok(await t.clickSel('.council-tab', tab), tag(`its tab ${tab}`));
      await sleep(150);
      const note = await read('.council-notice');
      ok(note === 'This challenge pays no gold: your army fights as it stands.', tag(`${tab} says why nothing there can be bought ("${note}")`));
      ok(!/best value/i.test(await read('.council')), tag(`${tab} recommends nothing to buy`));
    }
    await shot('17af-council-no-gold');
    ok(await t.clickSel('.council-close'), tag('closed'));
    await sleep(400);
    ok(await t.clickText('.hud-btn', 'Realm'), tag('a press on Realm'));
    await sleep(400);
    const story = await read('.realm');
    ok(/This challenge/i.test(story) && !/Trophy wall/i.test(story), tag(`no Trophy wall there, though a rival has been met ("${story.slice(0, 120)}…")`));
    ok(await t.clickSel('.realm-close'), tag('closed'));
    await sleep(400);

    // an attack may be lost there, so its Retreat speaks of no end; given up, then lost with a bad trade: no card's tip says to buy anything; then won
    const live = () => t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 20000);
    await q((i) => window.__hd.startBattle(i), next);
    ok(await live(), tag('an attack runs'));
    await sleep(500);
    await q(() => { window.__hd.battle.stats.sent += 1; }); // (somebody has marched: before that it is called off, and costs nothing)
    ok(await t.clickSel('.battle-retreat'), tag('a press on its Retreat'));
    ok(await t.waitFor(() => !!document.querySelector('.modal-panel'), 3000), tag('it asks'));
    await sleep(400);
    const q1 = await read('.modal-panel');
    ok(/Retreat\?/.test(q1) && !/challenge/i.test(q1), tag(`and speaks of no end of the challenge ("${q1}")`));
    ok(await t.clickSel('.modal-actions button', 'Retreat'), tag('Retreat'));
    for (const how of ['given up', 'lost']) {
      ok(await cardUp(), tag(`${how}: its card`));
      await sleep(700);
      const c = await read('.results-card');
      ok(!/War Council|gold|upgrade|challenge/i.test(c) && /Retry/.test(c), tag(`${how}: no advice to buy, and it can be tried again ("${c}")`));
      ok(await t.clickSel('.results-action', 'Retry'), tag('Retry'));
      await sleep(900);
      ok(await live(), tag('the attack runs again'));
      if (how === 'given up') await q(() => { const hd = window.__hd; Object.assign(hd.battle.stats, { sent: 60, captured: 1, lost: 60, killed: 10 }); hd.loseBattle(); });
    }
    await q(() => window.__hd.winBattle());
    ok(await cardUp(), tag('won'));
    await sleep(700);
    const won = await read('.results-card');
    ok(/VICTORY/i.test(won) && /killed/.test(won) && !GOLD.test(won), tag(`the victory card counts no gold (it says ${says(won)}: "${won}")`));
    await shot('17af-victory-no-gold');
    await q(() => { const { fx } = window.__hd.renderer; const { spawn } = fx; window.__fx = []; fx.spawn = (kind, ...a) => { window.__fx.push(kind); return spawn(kind, ...a); }; });
    ok(await t.clickSel('.results-action', 'Continue'), tag('Continue'));
    ok(await t.waitFor(() => window.__hd.scene === 'world', 15000), tag('back on its map'));
    await sleep(900);
    const flown = await q(() => window.__fx.filter((k) => k === 'coins').length);
    ok(flown === 0, tag(`and no coins fly to a purse that gets none (${flown})`));

    // a region that surrenders, the second conquest in a row: no "+0 gold", no flame, and the next Retreat names no streak (all a streak does is raise bounties)
    const yields = await q(async (src) => {
      const { difficulty } = await import(src);
      const { state, world } = window.__hd;
      return world.regions.find((r) => state.owner[r.id] !== 0 && r.neighbors.some((n) => state.owner[n] === 0) && difficulty(state, world, r.id).surrender)?.id ?? null;
    }, `${BASE}/game/meta/progression.js`);
    ok(yields != null, tag(`a region there would surrender (${yields})`));
    await q((i) => window.__hd.selectRegion(i), yields);
    await sleep(700);
    ok(await t.clickText('.region-card button', 'Accept Surrender'), tag('a press on Accept Surrender'));
    ok(await t.waitFor(() => [...document.querySelectorAll('.toast-message')].some((e) => /surrendered!/.test(e.textContent)), 4000), tag('it is told'));
    const told = await q(() => [...document.querySelectorAll('.toast-message')].map((e) => e.textContent).find((x) => /surrendered!/.test(x)));
    ok(/^\S.* surrendered!$/.test(told), tag(`with no word of gold ("${told}")`));
    await sleep(1200);
    const row = await q(() => { const c = document.querySelector('.hud-streak'); return { count: window.__hd.state.streak.count, flame: !!c && !c.hidden && c.getClientRects().length > 0 }; });
    ok(row.count === 2 && !row.flame, tag(`two in a row, and no flame that promises more bounty (${JSON.stringify(row)})`));
    await q(() => window.__hd.startBattle(window.__hd.challengeNext()));
    ok(await live(), tag('one more attack'));
    await sleep(500);
    await q(() => { window.__hd.battle.stats.sent += 1; }); // (somebody has marched: before that it is called off, and costs nothing)
    ok(await t.clickSel('.battle-retreat'), tag('a press on its Retreat'));
    ok(await t.waitFor(() => !!document.querySelector('.modal-panel'), 3000), tag('it asks'));
    await sleep(400);
    const q2 = await read('.modal-panel');
    ok(/Retreat\?/.test(q2) && !/streak|bounty/i.test(q2), tag(`and speaks of no streak ("${q2}")`));
    ok(await t.clickSel('.modal-actions button', 'Retreat'), tag('Retreat'));
    ok(await cardUp(), tag('its card'));
    await sleep(700);
    ok(await t.clickSel('.results-action', 'Back to Map'), tag('Back to Map'));
    ok(await t.waitFor(() => window.__hd.scene === 'world', 15000), tag('back on its map'));
    await sleep(500);

    await q(() => { const c = window.__hd.state.challenge; c.activeSec = Math.max(c.activeSec, 29); }); // its first raid, due at 0:30
    ok(await t.waitFor(() => window.__hd.battles.list().some((b) => b.kind === 'defense'), 40000), tag('the first raid is here'));
    await sleep(500);
    ok(await t.clickSel('.tray-row'), tag('a press on its row'));
    ok(await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 12000), tag('the defense is watched'));
    await sleep(500);
    ok(await t.clickSel('.battle-retreat'), tag('a press on Retreat'));
    ok(await t.waitFor(() => !!document.querySelector('.modal-panel'), 3000), tag('it asks first'));
    await sleep(400);
    const ask = await read('.modal-panel');
    ok(/falls to .+\. That loss ends the challenge\./.test(ask) && !/retake/i.test(ask), tag(`and says what it costs ("${ask}")`));
    ok(await t.clickSel('.modal-actions button', 'Abandon it'), tag('Abandon it'));
    ok(await cardUp(), tag('its card'));
    await sleep(700);
    const lost = await read('.results-card');
    ok(/is occupied by .+\. That loss ends the challenge\./.test(lost) && !/retake|income|prosperity/i.test(lost), tag(`says the same, and nothing of retaking it ("${lost}")`));
    await shot('17af-region-lost-no-gold');
    ok(await t.clickSel('.results-action', 'Back to Map'), tag('Back to Map'));
    ok(await t.waitFor(() => { const r = document.querySelector('.chr'); return !!r && !r.hidden && r.getClientRects().length > 0; }, 12000), tag("the challenge's own result card is up"));
    ok((await q(() => window.__hd.challenge.dev.lastOutcome.result.met)) === false, tag('and the challenge is lost'));
    await sleep(500);
    ok(await t.clickSel('.chr-back'), tag('a press on Back'));
    ok(await t.waitFor(() => !window.__hd.challenge.active && window.__hd.scene === 'world', 10000), tag("the realm's map"));
    await sleep(1200);
    const after = await regionCard(theirs);
    ok(after === before, tag('its card says every word as before'));
    ok(await t.clickText('.hud-btn', 'War Council'), tag('War Council again'));
    await sleep(500);
    ok((await read('.council-notice')) === '', tag('it sells again'));
  } catch (e) {
    ok(false, tag(`unexpected error: ${e && e.stack}`));
  } finally {
    const errs = t.unexpected();
    ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs[0]}` : ''}`));
    allErrors.push(...errs.map((e) => `[challenges 17AF, no gold] ${e}`));
    await t.page.close();
  }
}

export async function challengeChecks({ launch, BASE, ok, sleep, allErrors }) {
  console.log("\n== challenges: the hub, a Daily to completion, the share line, a scenario's stars, the realm untouched, banner styles, the phone ==");
  await mkdir(OUT, { recursive: true });
  const open = makeOpen(launch, sleep);
  const parts = { desktop, resume: replaceResumeTwoTabs, retry: retryCountsInDaily, panels: panelsInside, nogold: withoutGold, phone };
  const only = process.env.CHALLENGES_ONLY ? process.env.CHALLENGES_ONLY.split(',') : Object.keys(parts); // CHALLENGES_ONLY=panels,nogold: those parts alone
  for (const [name, part] of Object.entries(parts)) if (only.includes(name)) await part(open, BASE, ok, sleep, allErrors);
}
