// Real-browser regression checks for the robustness round (bug-hunt items 1-4; item 5, the service worker, is in tools/check.mjs deployChecks).
// Imported and run by tools/check.mjs (both the plain run and --base=...). Each scenario uses its own Chrome with a fresh profile and real pointer events
// where a click matters. The failures they guard against were found by an independent audit:
//   1. Attack on a region whose border is all mountains threw inside the battle scene and left a stale battle HUD on a frozen map (soft-lock).
//   2. A returning player's Welcome-back card (and negative gold) from the REPLACED realm appeared after New Realm; an untouched title tab "earned" gold too.
//      (PLAN-PHASE17 17I) A card made while a battle was saved was never shown: Continue went into the battle and every return from one skipped it.
//      (17J) A return to the tab while such a card waited on the map showed its own card, and the waiting one followed it: two cards, the later first.
//   3. A second tab showing only the title overwrote the save of the tab being played (progress and upgrades lost).
//   4. A saved battle that could not be resumed bricked Continue (and was re-saved forever).
//   5. (PLAN-PHASE17 17J) A retreat is a lost battle: Retry dropped the battle unapplied (the streak kept, the General unwounded) and, after a reload,
//      gave the retry to the Militia Captain; the retreat card said "No harm done."; a retreat confirmed under the pause waited unannounced; Pause then
//      Map held every battle and the realm on a map that cannot lift it.
//   7. (PLAN-PHASE17 17AA) Hours away were never paid: a background tab closed later, a machine asleep with the game in front, a "hidden" told on waking.
//   8. (PLAN-PHASE17 17AB) An iPhone or iPad up to iOS 16 stopped drawing the map after two looks around it: its caches held more canvases than Safari allows.
//   9. (PLAN-PHASE17 17AC) A browser that lost what was painted on its canvases (its graphics process was started again) showed an empty sea until the page was reloaded.
//  10. (PLAN-PHASE17 17AI) A map that nobody touches was drawn as often as the screen can, for as long as the game was open: it rests now, and any input wakes it.
//  11. (PLAN-PHASE17 17AJ) On an upright phone a chosen region lay under its own card: a new player's first one always, later those in the south of the land.
//
// Usage: await robustChecks({ launch, BASE, ok, sleep, allErrors })

/** Console errors the checks cause on purpose (the scene manager logs a scene that could not be entered). */
const EXPECTED = /^\[scene\] could not enter|battle resume failed|could not enter battle/;

/** Opens a fresh Chrome (own profile) on `url`; returns the page and the helpers every scenario uses. */
/**
 * Where an element IS once it has stopped moving: two looks 120 ms apart agree within 0.5 px (at most about 2 s), like a player who aims at a button
 * that has finished sliding in (a toast's or the results card's entrance). Phase 15B: on a slow page (--cpu) a press that landed mid-entrance moved
 * under the pointer and tripped the layout-shift guard. `look()` returns { x, y } or null.
 * With `page` it must also be there to be seen: a notice stands unseen at the start of its entrance until the page's next frame (up to a second in
 * Safari's engine on a busy machine), so it "stood still" before it had moved at all, and the press landed beside its button.
 */
export async function settledCentre(look, sleep, page) {
  const arrived = (at) => !page || page.eval((x, y) => {
    for (let n = document.elementFromPoint(x, y); n; n = n.parentElement) {
      if (Number(getComputedStyle(n).opacity) < 0.1) return false;
      if (n.getAnimations().some((a) => a.playState === 'running' && a.effect.getComputedTiming().endTime < Infinity)) return false; // (a pulse never ends)
    }
    return true;
  }, at.x, at.y);
  let prev = await look();
  for (let i = 0; i < 16 && prev; i++) {
    await sleep(120);
    const c = await look();
    if (!c) return null;
    if (Math.abs(c.x - prev.x) < 0.5 && Math.abs(c.y - prev.y) < 0.5 && (await arrived(c))) return c;
    prev = c;
  }
  return prev;
}

/**
 * A look at a card before its button is pressed: 0.5 s from when the page has drawn it, which takes a slow machine a while. A press that begins within the
 * first 0.3 s of a card that came up by itself, or a second one at the same place on something new, is taken for a press that was on its way
 * (game/ui/press.js): checks press as people do, once they have seen the card. `more`: ms on top.
 */
export async function look(page, sleep, more = 0) {
  await page.eval(() => new Promise((drawn) => { requestAnimationFrame(() => requestAnimationFrame(drawn)); }));
  await sleep(500 + more);
}

export function makeOpen(launch, sleep) {
  return async function open(url, { width = 1280, height = 800, mobile = false, init } = {}) {
    const page = await launch({ url: 'about:blank', width, height });
    const errors = [];
    page.on((method, params) => {
      if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails?.exception?.description || params.exceptionDetails?.text);
      else if (method === 'Runtime.consoleAPICalled' && params.type === 'error') errors.push(params.args.map((a) => a.value ?? a.description).join(' '));
    });
    // the real device size (the headless window never goes below about 500 px wide), with touch when it is a phone
    await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    if (mobile) await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    if (init) await page.send('Page.addScriptToEvaluateOnNewDocument', { source: init });
    await page.goto(url);
    const waitFor = async (fn, timeout = 20000, ...args) => {
      const t0 = Date.now();
      while (Date.now() - t0 < timeout) {
        try { if (await page.eval(fn, ...args)) return true; } catch { /* navigating */ }
        await sleep(100);
      }
      return false;
    };
    // a real press: a touch on a phone, a mouse press otherwise
    const press = async (x, y) => {
      if (mobile) {
        await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
        await sleep(70);
        await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        await page.mouse('mouseMoved', x, y, 'none', 0);
        await page.mouse('mousePressed', x, y, 'left', 1);
        await sleep(80);
        await page.mouse('mouseReleased', x, y, 'left', 0);
      }
    };

    const clickText = async (sel, text) => {
      const pos = await settledCentre(() => page.eval((s, t) => {
        const b = [...document.querySelectorAll(s)].find((e) => e.textContent.trim().toLowerCase() === t.toLowerCase() && e.getClientRects().length && !e.closest('[hidden]'));
        if (!b) return null;
        const r = b.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }, sel, text), sleep, page);
      if (!pos) return false;
      await press(pos.x, pos.y);
      return true;
    };
    // a real click on the first visible element matching a CSS selector (and, when given, containing the text), scrolled into view first
    const clickSel = async (sel, text) => {
      const pos = await settledCentre(() => page.eval(async (q, t) => {
        const els = [...document.querySelectorAll(q)].filter((e) => e.getClientRects().length && !e.closest('[hidden]') && (!t || e.textContent.toLowerCase().includes(t.toLowerCase())));
        const el = els[0];
        if (!el) return null;
        el.scrollIntoView({ block: 'center' });
        await new Promise((r) => setTimeout(r, 120));
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }, sel, text || null), sleep, page);
      if (!pos) return false;
      await press(pos.x, pos.y);
      return true;
    };
    const unexpected = () => errors.filter((e) => !EXPECTED.test(String(e)));
    return { page, errors, waitFor, press, clickText, clickSel, unexpected, atTitle: async () => {
        const there = await waitFor(() => !!window.__hd && window.__hd.scene === 'title', 30000);
        // the ?dev=1 panel sits over a phone's title buttons: real presses need the real layout
        if (there) await page.eval(() => window.__hd.hideDev(true)).catch(() => {});
        return there;
      } };
  };
}

/**
 * In the page, before its first script: counts what its canvases hold, and refuses new ones past `limitMb` as Safari does up to iOS 16 (`getContext` answers null). A canvas
 * that was only dropped counts for good: Safari's garbage collector left them for minutes. The page is also told of a sharp screen: the checks' own Safari engine has none.
 */
function countCanvases(limitMb) {
  const MB = 1048576;
  const bytes = new WeakMap();
  let held = 0; let peak = 0; let refused = 0;
  const note = (c) => { const b = c.width * c.height * 4; held += b - (bytes.get(c) || 0); bytes.set(c, b); peak = Math.max(peak, held); };
  for (const C of [window.HTMLCanvasElement, window.OffscreenCanvas].filter(Boolean)) {
    const get = C.prototype.getContext;
    C.prototype.getContext = function getContext(...a) {
      if (!bytes.has(this) && held + this.width * this.height * 4 > limitMb * MB) { refused += 1; return null; }
      const ctx = get.apply(this, a);
      if (ctx) note(this);
      return ctx;
    };
    for (const side of ['width', 'height']) {
      const d = Object.getOwnPropertyDescriptor(C.prototype, side);
      Object.defineProperty(C.prototype, side, { ...d, set(v) { d.set.call(this, v); if (bytes.has(this)) note(this); } });
    }
  }
  Object.defineProperty(window, 'devicePixelRatio', { get: () => 2 });
  window.__canvases = () => { const r = { held: Math.round(held / MB), peak: Math.round(peak / MB), refused }; peak = held; return r; };
}

/** In the page, before its first script: `__blank(told)` empties every canvas it has painted, as a new graphics process leaves them, and `told` sends the browser's events. */
function blankCanvases() {
  const all = new Set();
  for (const C of [window.HTMLCanvasElement, window.OffscreenCanvas].filter(Boolean)) {
    const get = C.prototype.getContext;
    C.prototype.getContext = function getContext(...a) { const ctx = get.apply(this, a); if (ctx) all.add(this); return ctx; };
  }
  window.__blank = (told) => {
    let n = 0;
    for (const c of all) {
      if (!(c.width > 0)) { all.delete(c); continue; }
      const ctx = c.getContext('2d');
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height); ctx.restore();
      n += 1;
    }
    if (told) for (const kind of ['contextlost', 'contextrestored']) for (const c of all) c.dispatchEvent(new Event(kind));
    return n;
  };
}

export async function robustChecks({ launch, BASE, ok, sleep, allErrors }) {
  console.log('\n== robustness: attack soft-lock, stale welcome, two tabs, unresumable battle, a retreat is a lost battle, a settlement that falls while it is selected, the hours away, the pictures the map keeps, those the browser loses, the map that nobody touches, a region beside its card, and another realm after a Reset ==');
  const URL0 = `${BASE}/index.html?dev=1`;
  const open = makeOpen(launch, sleep);
  const wants = (n) => !process.env.ROBUST_ONLY || process.env.ROBUST_ONLY.split(',').includes(String(n)); // ROBUST_ONLY=7: that part alone

  const visible = (sel) => (s) => { const e = document.querySelector(s); return !!e && !e.closest('[hidden]') && e.getClientRects().length > 0; };

  // ---- 1. Attack soft-lock ------------------------------------------------------------------------------------------------------------------------------
  if (wants(1)) {
    const t = await open(`${URL0}&seed=23`);
    try {
      ok(await t.atTitle(), 'robust 1: the game boots');
      // a frontier region the arena cannot be built for (mountains all along the border): the scan tries a few seeds and conquest counts
      const found = await t.page.eval(async () => {
        const hd = window.__hd;
        const A = await import(new URL('game/battle/arena.js', document.baseURI).href);
        const P = await import(new URL('game/meta/progression.js', document.baseURI).href);
        for (const seed of [3, 1, 2, 4, 5, 6, 8, 9, 10, 11, 12]) {
          hd.reseed(seed);
          await new Promise((r) => setTimeout(r, 700));
          for (let n = 0; n <= 2; n++) {
            if (n > 0) hd.conquerRegions(1);
            const fr = P.frontier(hd.state, hd.world);
            const bad = fr.filter((id) => !A.canBuildArena(hd.world, hd.state.owner, id));
            if (bad.length) return { seed, conquered: n, bad: bad[0], good: fr.find((id) => A.canBuildArena(hd.world, hd.state.owner, id)) ?? null };
          }
        }
        return null;
      });
      ok(!!found, `robust 1: a region the arena cannot be built for exists to test with${found ? ` (seed ${found.seed}, region ${found.bad})` : ''}`);
      if (found) {
        const { bad, good } = found;
        t.page.eval((id) => window.__hd.selectRegion(id), bad);
        await sleep(1200);
        const card = await t.page.eval(() => {
          const vis = (e) => !!e && !e.closest('[hidden]') && !e.hidden && e.getClientRects().length > 0;
          return {
            note: vis(document.querySelector('.region-card-blocked')) ? document.querySelector('.region-card-blocked').textContent.trim() : null,
            attack: vis(document.querySelector('.region-card-action')),
          };
        });
        ok(/no passable border/i.test(card.note || '') && !card.attack, `robust 1: the card of an unattackable region says "${card.note}" and offers no Attack button`);
        // the dev hook and the Attack handler share the guard: nothing starts, the world stays live
        await t.page.eval((id) => window.__hd.startBattle(id), bad);
        await sleep(800);
        let st = await t.page.eval(() => ({ scene: window.__hd.scene, hud: !!document.querySelector('.hud') && document.querySelector('.hud').getClientRects().length > 0, battleHud: !!document.querySelector('.battle-hud') && !document.querySelector('.battle-hud').hidden && document.querySelector('.battle-hud').getClientRects().length > 0 }));
        ok(st.scene === 'world' && st.hud && !st.battleHud, `robust 1: Attack on it starts nothing (scene ${st.scene}, no stale battle HUD)`);
        // and even when something DOES throw while entering the battle (a bug elsewhere), the player is put back on the map with a word, not left on a frozen one
        await t.page.eval((id) => window.__hd.goto.battle({ regionId: id }), bad);
        await sleep(900);
        await t.waitFor(() => /couldn.t start that battle/i.test([...document.querySelectorAll('.toast')].map((e) => e.textContent).join(' | ')), 6000); // a slow page (--cpu) posts it later
        st = await t.page.eval(() => ({
          scene: window.__hd.scene,
          hud: !!document.querySelector('.hud') && document.querySelector('.hud').getClientRects().length > 0,
          battleHud: !!document.querySelector('.battle-hud') && !document.querySelector('.battle-hud').hidden && document.querySelector('.battle-hud').getClientRects().length > 0,
          toast: [...document.querySelectorAll('.toast')].map((e) => e.textContent).join(' | '),
          battle: !!window.__hd.battle && window.__hd.battlePhase !== undefined && (window.__hd.state.battles || []).length > 0,
        }));
        ok(st.scene === 'world' && st.hud && !st.battleHud, `robust 1: a battle that throws on entry puts the player back on the map (scene ${st.scene}; the world HUD is up, the battle HUD is gone)`);
        ok(/couldn.t start that battle/i.test(st.toast), `robust 1: and a toast says so ("${st.toast.slice(0, 60)}")`);
        // the map still works afterwards: a real click on Attack of a valid frontier region starts a real battle
        if (good != null) {
          await t.page.eval((id) => window.__hd.selectRegion(id), good);
          await sleep(1000);
          ok(await t.clickText('.region-card-action', 'Attack') || await t.clickText('.region-card button', 'Attack'), 'robust 1: after the failure a real click on Attack of another region lands');
          ok(await t.waitFor(() => window.__hd.scene === 'battle', 12000), 'robust 1: ... and starts a battle (the game was not left in a broken state)');
        }
        ok(t.unexpected().length === 0, `robust 1: no unexpected console errors${t.unexpected().length ? `: ${t.unexpected()[0]}` : ''}`);
      }
    } catch (err) {
      ok(false, `robust 1: unexpected error: ${err && err.message}`);
    } finally {
      allErrors.push(...t.unexpected().map((e) => `[robust 1] ${e}`));
      await t.page.close();
    }
  }

  // ---- 2. a welcome belongs to the realm it was made for -------------------------------------------------------------------------------------------------
  if (wants(2)) {
    // A: a returning player (save on disk, 3 h away) presses NEW REALM instead of Continue
    const first = await open(`${URL0}&seed=27`);
    let savedOwned = 0;
    try {
      ok(await first.atTitle(), 'robust 2: boots');
      ok(await first.clickText('button', 'New Realm'), 'robust 2: New Realm clicked');
      ok(await first.waitFor(() => window.__hd.scene === 'world', 12000), 'robust 2: the first realm starts');
      await first.page.eval(() => { window.__hd.conquerRegions(2); window.__hd.grantGold(500); });
      ok(await first.waitFor(() => { try { const s = JSON.parse(localStorage.getItem('hexdominion.v2')); return s.owner.filter((o) => o === 0).length >= 3; } catch { return false; } }, 15000), 'robust 2: the realm is saved');
      savedOwned = await first.page.eval(() => JSON.parse(localStorage.getItem('hexdominion.v2')).owner.filter((o) => o === 0).length);
      const profile = first.page; // keep this Chrome: the same profile is reloaded "3 hours later"
      await profile.send('Page.addScriptToEvaluateOnNewDocument', { source: '(() => { const rn = Date.now.bind(Date); Date.now = () => rn() + 3 * 3600 * 1000; })();' });
      await profile.goto(`${URL0}&seed=27`);
      ok(await first.atTitle(), 'robust 2: reloaded 3 hours later: the title shows');
      ok(await first.waitFor(() => !!window.__hd.services && !!window.__hd.services.pendingWelcome, 4000), 'robust 2: (control) a welcome card was prepared for the resumed realm');
      ok(await first.clickText('button', 'New Realm'), 'robust 2: New Realm pressed instead of Continue (opens the confirmation)');
      await sleep(600);
      ok(await first.clickText('.modal button, [role=dialog] button', 'New Realm') || await first.clickText('button', 'New Realm'), 'robust 2: the confirmation is accepted');
      ok(await first.waitFor(() => window.__hd.scene === 'world', 12000), 'robust 2: the new realm starts');
      await sleep(2500);
      const w = await first.page.eval(() => ({
        gold: document.querySelector('.hud-gold-value') ? document.querySelector('.hud-gold-value').textContent : null,
        stateGold: window.__hd.state.gold,
        welcome: !!document.querySelector('.welcome-card') && !document.querySelector('.welcome-card').closest('[hidden]') && document.querySelector('.welcome-card').getClientRects().length > 0,
        pending: !!window.__hd.services.pendingWelcome,
        owned: window.__hd.state.owner.filter((o) => o === 0).length,
      }));
      ok(w.owned === 1, `robust 2: it really is a NEW realm (owns ${w.owned} region)`);
      ok(!w.welcome && !w.pending, 'robust 2: no Welcome-back card from the replaced realm (none shown, none pending)');
      ok(w.stateGold >= 0 && !/^[-−]/.test(String(w.gold || '')), `robust 2: gold is not negative (HUD "${w.gold}", state ${Math.round(w.stateGold)})`);
      // PLAN-PHASE17 17I: the new realm is SAVED. The autosave used to read the realm this tab had loaded as another tab's newer save: the
      // "open in another tab" banner at once, no write ever, and a reload brought back the old realm.
      const seedB = await first.page.eval(() => window.__hd.state.seed);
      ok(await first.waitFor((s) => { try { return JSON.parse(localStorage.getItem('hexdominion.v2')).seed === s; } catch { return false; } }, 12000, seedB),
        'robust 2A: the new realm is saved over the old one');
      ok(await first.page.eval(() => window.__hd.services.autosave.conflicted === false), 'robust 2A: and no two-tab conflict from the save this tab loaded itself');
      ok(first.unexpected().length === 0, `robust 2A: no console errors${first.unexpected().length ? `: ${first.unexpected()[0]}` : ''}`);
    } catch (err) {
      ok(false, `robust 2A: unexpected error: ${err && err.message}`);
    } finally {
      allErrors.push(...first.unexpected().map((e) => `[robust 2A] ${e}`));
      await first.page.close();
    }

    // B: a first-ever visit, the tab hidden for 10 minutes on the title, then New Realm: nothing was earned by an untouched realm
    const b = await open(`${URL0}&seed=27`);
    try {
      ok(await b.atTitle(), 'robust 2B: fresh profile boots to the title');
      const behind = () => b.page.eval(async () => {
        const { incomePerSec } = await import(new URL('game/meta/economy.js', document.baseURI).href);
        const { state, world, services } = window.__hd;
        return { gold: state.gold, perSec: incomePerSec(state, world), card: !!services.pendingWelcome };
      });
      const shown = await behind();
      await b.page.eval(() => { const rn = Date.now.bind(Date); Date.now = () => rn() + 10 * 60 * 1000; document.dispatchEvent(new Event('visibilitychange')); });
      await sleep(500);
      const later = await behind();
      const paidSec = (later.gold - shown.gold) / shown.perSec;
      ok(shown.perSec > 0 && paidSec < 60 && !later.card, `robust 2B: ten minutes away are nobody's income on the title of a first visit (paid ${paidSec.toFixed(1)} s, a card waits: ${later.card})`);
      ok(await b.clickText('button', 'New Realm'), 'robust 2B: New Realm clicked');
      ok(await b.waitFor(() => window.__hd.scene === 'world', 12000), 'robust 2B: the realm starts');
      await sleep(2000);
      const w = await b.page.eval(() => ({
        welcome: !!document.querySelector('.welcome-card') && !document.querySelector('.welcome-card').closest('[hidden]') && document.querySelector('.welcome-card').getClientRects().length > 0,
        gold: window.__hd.state.gold,
      }));
      ok(!w.welcome && w.gold >= 0 && w.gold < 100, `robust 2B: no welcome-back for an untouched realm and no gold for the time the title was open (gold ${Math.round(w.gold)})`);
    } catch (err) {
      ok(false, `robust 2B: unexpected error: ${err && err.message}`);
    } finally {
      allErrors.push(...b.unexpected().map((e) => `[robust 2B] ${e}`));
      await b.page.close();
    }

    // C (PLAN-PHASE17 17I): a returning player whose save holds a running battle. Continue resumes the battle first, and every return from a battle
    // skipped the Welcome-back card and left it waiting: never shown (the gold, the regions that prospered, a region lost while away, all unsaid), or shown
    // much later (a challenge's Leave re-shows a parked card) holding back gold since spent, below zero. It is shown once the map is back and calm, and an
    // absence during the battle adds to the card that waits instead of replacing it.
    const c = await open(`${URL0}&seed=27`);
    const cardUp = () => { const e = document.querySelector('.welcome-card'); return !!e && !e.closest('[hidden]') && e.getClientRects().length > 0; };
    try {
      ok(await c.atTitle(), 'robust 2C: boots');
      await c.page.eval(() => window.__hd.reseed(27));
      ok(await c.waitFor(() => window.__hd.scene === 'world', 12000), 'robust 2C: a session starts');
      await c.page.eval(() => { const id = window.__hd.world.regions.find((r) => r.tier === 1).id; window.__hd.startBattle(id); });
      ok(await c.waitFor(() => window.__hd.scene === 'battle', 12000), 'robust 2C: a battle starts');
      ok(await c.waitFor(() => { try { const s = JSON.parse(localStorage.getItem('hexdominion.v2')); return Array.isArray(s.battles) && s.battles.length > 0; } catch { return false; } }, 40000), 'robust 2C: the battle is in the save');
      await c.page.send('Page.addScriptToEvaluateOnNewDocument', { source: '(() => { const rn = Date.now.bind(Date); Date.now = () => rn() + 3 * 3600 * 1000; })();' });
      await c.page.goto(`${URL0}&seed=27`);
      ok(await c.atTitle(), 'robust 2C: reloaded 3 hours later: the title shows');
      ok(await c.waitFor(() => !!window.__hd.services && !!window.__hd.services.pendingWelcome, 4000), 'robust 2C: (control) a welcome card was prepared for the resumed realm');
      const first = await c.page.eval(() => ({ sec: window.__hd.services.pendingWelcome.timeAwaySec, gold: window.__hd.services.pendingWelcome.goldEarned }));
      ok(await c.clickText('button', 'Continue'), 'robust 2C: Continue');
      ok(await c.waitFor(() => window.__hd.scene === 'battle', 12000), 'robust 2C: Continue resumes the saved battle first');
      // the tab hidden for 10 minutes during the battle: that absence waits with the first one
      await sleep(1000);
      await c.page.eval(() => { const rn = Date.now.bind(Date); Date.now = () => rn() + 10 * 60 * 1000; document.dispatchEvent(new Event('visibilitychange')); });
      await c.waitFor((sec) => { const w = window.__hd.services.pendingWelcome; return !!w && w.timeAwaySec > sec; }, 3000, first.sec); // (the next frame sees it)
      const both = await c.page.eval(() => { const w = window.__hd.services.pendingWelcome; return w ? { sec: w.timeAwaySec, gold: w.goldEarned } : null; });
      ok(!!both && both.sec > first.sec + 590 && both.gold > first.gold, `robust 2C: an absence during the battle adds to the waiting card (${both ? Math.round(both.sec) : '-'} s away, the first absence ${Math.round(first.sec)} s)`);
      await sleep(800);
      await c.page.eval(() => window.__hd.winBattle());
      ok(await c.waitFor(() => { const r = document.querySelector('.results-card'); return !!r && !r.hidden && r.dataset.result === 'victory'; }, 20000), 'robust 2C: the battle is won');
      await sleep(1500);
      ok(await c.clickSel('.results-action', 'Continue'), "robust 2C: the results card's Continue");
      ok(await c.waitFor(() => window.__hd.scene === 'world', 12000), 'robust 2C: back on the map');
      ok(await c.waitFor(cardUp, 10000), 'robust 2C: the Welcome-back card is shown once the map is back');
      await sleep(1500); // any roll of the counter has ended
      const w = await c.page.eval(() => {
        const hud = (document.querySelector('.hud-gold-value') || {}).textContent || '';
        const m = /^(-?[\d.]+)\s*([KMBT]?)/.exec(hud); // the HUD's figure as a number ("13.1K" -> 13100)
        return {
          time: (document.querySelector('.welcome-time') || {}).textContent || '',
          card: (document.querySelector('.welcome-gold') || {}).textContent || '',
          pending: !!window.__hd.services.pendingWelcome,
          hud, hudN: m ? Number(m[1]) * { '': 1, K: 1e3, M: 1e6, B: 1e9, T: 1e12 }[m[2]] : NaN,
          gold: window.__hd.state.gold,
        };
      });
      ok(/^3h (9|1\d)m$/.test(w.time) && /[1-9]/.test(w.card) && !w.pending, `robust 2C: it tells both absences ("${w.time}", ${w.card} gold) and waits no more`);
      ok(w.gold >= 0 && Math.abs(w.hudN - w.gold) <= Math.max(50, w.gold * 0.03), `robust 2C: the counter shows the treasury, as it has since the map came back: no dip under a late card (HUD "${w.hud}", treasury ${Math.round(w.gold)})`);
      // another absence while the card is up (Collect not pressed): the open card takes it too, and the counter holds back only that absence's gold
      const g0 = await c.page.eval(() => window.__hd.state.gold);
      await c.page.eval(() => { const rn = Date.now.bind(Date); Date.now = () => rn() + 10 * 60 * 1000; document.dispatchEvent(new Event('visibilitychange')); });
      await sleep(1500);
      const w3 = await c.page.eval(() => {
        const hud = (document.querySelector('.hud-gold-value') || {}).textContent || '';
        const m = /^(-?[\d.]+)\s*([KMBT]?)/.exec(hud);
        return { time: (document.querySelector('.welcome-time') || {}).textContent || '', hud, hudN: m ? Number(m[1]) * { '': 1, K: 1e3, M: 1e6, B: 1e9, T: 1e12 }[m[2]] : NaN, gold: window.__hd.state.gold };
      });
      ok(/^3h (19|2\d)m$/.test(w3.time), `robust 2C: an absence while the card is up adds to it ("${w3.time}")`);
      ok(w3.gold > g0 + 100 && Math.abs(w3.hudN - g0) <= Math.max(50, g0 * 0.03), `robust 2C: and the counter holds back that absence's gold only (HUD "${w3.hud}", treasury ${Math.round(g0)} before it, ${Math.round(w3.gold)} now)`);
      ok(await c.clickText('.welcome-card button', 'Collect'), 'robust 2C: Collect');
      ok(await c.waitFor(() => { const e = document.querySelector('.welcome-card'); return !e || !!e.closest('[hidden]') || !e.getClientRects().length; }, 4000), 'robust 2C: the card goes');
      ok(await c.waitFor((g) => { const m = /^(-?[\d.]+)\s*([KMBT]?)/.exec((document.querySelector('.hud-gold-value') || {}).textContent || ''); const n = m ? Number(m[1]) * { '': 1, K: 1e3, M: 1e6, B: 1e9, T: 1e12 }[m[2]] : NaN; return Math.abs(n - window.__hd.state.gold) <= Math.max(50, window.__hd.state.gold * 0.03); }, 4000),
        'robust 2C: Collect brings the counter up to the treasury');
      // a parked card re-shown long after its gold was spent (a challenge's Leave stamps it for the realm again, then enters the map) holds back no more
      // than the treasury: the counter never reads below zero
      await c.page.eval(() => {
        const hd = window.__hd;
        hd.services.pendingWelcome = { timeAwaySec: 7200, goldEarned: hd.state.gold + 50000, prospered: [], capHours: 2, capped: false, away: '', awayLoss: false, epoch: hd.services.container.epoch };
        hd.goto.world({ freshRealm: true, newWorld: true });
      });
      ok(await c.waitFor(cardUp, 8000), 'robust 2C: (a card spent before it showed) it is shown on entering the map');
      await sleep(1500);
      const s = await c.page.eval(() => ({ hud: (document.querySelector('.hud-gold-value') || {}).textContent || '', gold: window.__hd.state.gold }));
      ok(!/^[-−]/.test(s.hud), `robust 2C: (a card spent before it showed) the counter is not negative while it is up (HUD "${s.hud}", treasury ${Math.round(s.gold)})`);
      ok(await c.clickText('.welcome-card button', 'Collect'), 'robust 2C: (a card spent before it showed) Collect');
      ok(c.unexpected().length === 0, `robust 2C: no console errors${c.unexpected().length ? `: ${c.unexpected()[0]}` : ''}`);
    } catch (err) {
      ok(false, `robust 2C: unexpected error: ${err && err.message}`);
    } finally {
      allErrors.push(...c.unexpected().map((e) => `[robust 2C] ${e}`));
      await c.page.close();
    }

    // D (PLAN-PHASE17 17J): a card waiting for a calm map (after a battle, with a panel open) and a return to the tab meanwhile. The return showed its own
    // card at once and left the waiting one, which came up after Collect: two cards, the later absence first. It is one card, telling both.
    const d = await open(`${URL0}&seed=27`);
    try {
      ok(await d.atTitle(), 'robust 2D: boots');
      await d.page.eval(() => window.__hd.reseed(27));
      ok(await d.waitFor(() => window.__hd.scene === 'world', 12000), 'robust 2D: a session starts');
      await d.page.eval(() => { const id = window.__hd.world.regions.find((r) => r.tier === 1).id; window.__hd.startBattle(id); });
      ok(await d.waitFor(() => window.__hd.scene === 'battle', 12000), 'robust 2D: a battle starts');
      await sleep(1000);
      // the tab hidden for 10 minutes during the battle: its card waits for the map
      await d.page.eval(() => { const rn = Date.now.bind(Date); Date.now = () => rn() + 10 * 60 * 1000; document.dispatchEvent(new Event('visibilitychange')); });
      ok(await d.waitFor(() => { const w = window.__hd.services.pendingWelcome; return !!w && w.timeAwaySec >= 590; }, 3000), 'robust 2D: (control) the absence during the battle waits for the map');
      await sleep(800);
      await d.page.eval(() => window.__hd.winBattle());
      ok(await d.waitFor(() => { const r = document.querySelector('.results-card'); return !!r && !r.hidden && r.dataset.result === 'victory'; }, 20000), 'robust 2D: the battle is won');
      await sleep(1500);
      ok(await d.clickSel('.results-action', 'Continue'), "robust 2D: the results card's Continue");
      // Settings opened the frame the map is back, before the waiting card's moment: the card waits on (nothing is shown over an open panel)
      ok(await d.page.eval(() => new Promise((res) => {
        const t0 = performance.now();
        const f = () => {
          if (window.__hd.scene === 'world') { window.__hd.services.openSettings(); res(true); return; }
          if (performance.now() - t0 > 12000) { res(false); return; }
          requestAnimationFrame(f);
        };
        f();
      })), 'robust 2D: back on the map, Settings opened at once');
      await sleep(3000); // longer than the waiting card's delay, the pull-back and the bounty's coins
      const before = await d.page.eval(() => ({ card: (() => { const e = document.querySelector('.welcome-card'); return !!e && !e.closest('[hidden]') && e.getClientRects().length > 0; })(), pending: !!window.__hd.services.pendingWelcome }));
      ok(!before.card && before.pending, `robust 2D: (control) with Settings open the card waits (shown: ${before.card}, waiting: ${before.pending})`);
      // the tab hidden for 10 minutes more: a card comes up at once, and it tells both absences
      await d.page.eval(() => { const rn = Date.now.bind(Date); Date.now = () => rn() + 10 * 60 * 1000; document.dispatchEvent(new Event('visibilitychange')); });
      ok(await d.waitFor(cardUp, 4000), 'robust 2D: the return shows a card');
      const w = await d.page.eval(() => ({ time: (document.querySelector('.welcome-time') || {}).textContent || '', pending: !!window.__hd.services.pendingWelcome }));
      ok(/^(19|2\d)m \d{1,2}s$/.test(w.time) && !w.pending, `robust 2D: one card tells both absences ("${w.time}", still waiting: ${w.pending})`);
      await d.page.eval(() => window.__hd.services.closeSettings());
      ok(await d.clickText('.welcome-card button', 'Collect'), 'robust 2D: Collect');
      ok(await d.waitFor(() => { const e = document.querySelector('.welcome-card'); return !e || !!e.closest('[hidden]') || !e.getClientRects().length; }, 4000), 'robust 2D: the card goes');
      await sleep(3000); // longer than a waiting card's delay after the coins
      ok(await d.page.eval(() => { const e = document.querySelector('.welcome-card'); return (!e || !!e.closest('[hidden]') || !e.getClientRects().length) && !window.__hd.services.pendingWelcome; }),
        'robust 2D: and no second card follows');
      ok(d.unexpected().length === 0, `robust 2D: no console errors${d.unexpected().length ? `: ${d.unexpected()[0]}` : ''}`);
    } catch (err) {
      ok(false, `robust 2D: unexpected error: ${err && err.message}`);
    } finally {
      allErrors.push(...d.unexpected().map((e) => `[robust 2D] ${e}`));
      await d.page.close();
    }
    void savedOwned;
  }

  // ---- 3. two tabs, one save -----------------------------------------------------------------------------------------------------------------------------
  if (wants(3)) {
    const a = await open(`${URL0}&seed=27`, { width: 1100, height: 700 });
    try {
      ok(await a.atTitle(), 'robust 3: tab A boots');
      await a.page.eval(() => window.__hd.reseed(27));
      ok(await a.waitFor(() => window.__hd.scene === 'world', 12000), 'robust 3: tab A is in a session');
      await a.page.eval(() => { window.__hd.grantGold(100000); window.__hd.conquerRegions(1); });
      const savedOwned = () => a.page.eval(() => { const s = JSON.parse(localStorage.getItem('hexdominion.v2')); return s.owner.filter((o) => o === 0).length; });
      ok(await a.waitFor(() => { try { return JSON.parse(localStorage.getItem('hexdominion.v2')).owner.filter((o) => o === 0).length >= 2; } catch { return false; } }, 15000), 'robust 3: tab A saved its first conquest');
      // "open the game in a second tab": an iframe on the same origin shares localStorage exactly like a second tab
      await a.page.eval((u) => { const f = document.createElement('iframe'); f.id = 'tabB'; f.src = u; f.style.cssText = 'position:fixed;left:0;top:0;width:300px;height:200px;opacity:0.01;z-index:-1'; document.body.appendChild(f); }, `${URL0}`);
      ok(await a.waitFor(() => { const w = document.getElementById('tabB').contentWindow; return !!w.__hd && w.__hd.scene === 'title'; }, 30000), 'robust 3: tab B boots from the save and sits on the title');
      // the player carries on in tab A: three more conquests and an upgrade
      await a.page.eval(async () => { const hd = window.__hd; hd.conquerRegions(3); const U = await import(new URL('game/meta/upgrades.js', document.baseURI).href); U.buyMax(hd.state, 'steel'); });
      ok(await a.waitFor(() => { try { return JSON.parse(localStorage.getItem('hexdominion.v2')).owner.filter((o) => o === 0).length >= 5; } catch { return false; } }, 15000), 'robust 3: tab A saved its further progress (5 regions)');
      // tab B is told at once (storage event) and shows the persistent banner with a Reload button
      ok(await a.waitFor(() => { const d = document.getElementById('tabB').contentDocument; const b = d.querySelector('.tab-banner'); return !!b && !!b.querySelector('button') && /another tab/i.test(b.textContent); }, 6000), 'robust 3: the idle tab B shows "open in another tab" with a Reload button');
      // tab B now starts a session from its stale copy (Continue) and has all the time in the world to autosave: it must not
      await a.page.eval(() => { const d = document.getElementById('tabB').contentDocument; [...d.querySelectorAll('button')].find((x) => /continue/i.test(x.textContent)).click(); });
      await sleep(900);
      const sceneB = await a.page.eval(() => document.getElementById('tabB').contentWindow.__hd.scene);
      await sleep(12000); // more than two autosave intervals in both tabs
      const owned = await savedOwned();
      const upg = await a.page.eval(() => JSON.parse(localStorage.getItem('hexdominion.v2')).upgrades.steel || 0);
      ok(owned >= 5 && upg >= 1, `robust 3: tab B (scene ${sceneB}) never overwrote tab A's progress: the save still has ${owned} regions and steel ${upg}`);
      // tab A is not disturbed: it keeps saving and shows no banner
      await a.page.eval(() => window.__hd.conquerRegions(1));
      ok(await a.waitFor(() => { try { return JSON.parse(localStorage.getItem('hexdominion.v2')).owner.filter((o) => o === 0).length >= 6; } catch { return false; } }, 15000), 'robust 3: tab A keeps saving (a 6th region reaches the save)');
      ok(await a.page.eval(() => !document.querySelector('.tab-banner')), 'robust 3: tab A shows no banner');
      // reloading A (the "Reload" button's effect) continues from the newest save
      await a.page.goto(`${URL0}`);
      ok(await a.atTitle(), 'robust 3: reload A');
      ok(await a.page.eval(() => window.__hd.state.owner.filter((o) => o === 0).length >= 6), 'robust 3: after a reload tab A has all its regions');
      ok(a.unexpected().length === 0, `robust 3: no console errors${a.unexpected().length ? `: ${a.unexpected()[0]}` : ''}`);
    } catch (err) {
      ok(false, `robust 3: unexpected error: ${err && err.message}`);
    } finally {
      allErrors.push(...a.unexpected().map((e) => `[robust 3] ${e}`));
      await a.page.close();
    }
  }

  // ---- 4. an unresumable battle never bricks Continue ---------------------------------------------------------------------------------------------------
  if (wants(4)) {
    const t = await open(`${URL0}&seed=27`);
    try {
      ok(await t.atTitle(), 'robust 4: boots');
      await t.page.eval(() => window.__hd.reseed(27));
      ok(await t.waitFor(() => window.__hd.scene === 'world', 12000), 'robust 4: a session starts');
      await t.page.eval(() => { const id = window.__hd.world.regions.find((r) => r.tier === 1).id; window.__hd.startBattle(id); });
      ok(await t.waitFor(() => window.__hd.scene === 'battle', 12000), 'robust 4: a battle starts');
      ok(await t.waitFor(() => { try { const s = JSON.parse(localStorage.getItem('hexdominion.v2')); return Array.isArray(s.battles) && !!s.battles[0] && s.battles[0].battle.version === 1; } catch { return false; } }, 40000), 'robust 4: the battle is in the save');
      const good = await t.page.eval(() => localStorage.getItem('hexdominion.v2'));
      // leave the game page (its pagehide autosave would overwrite what the next steps write), then edit the save
      const variants = [
        ['control (an untouched battle)', () => {}, 'resumes'],
        ['a save from before the battle manager (a single state.battle)', 'legacy', 'resumes'],
        ['arena missing', (b) => { delete b.arena; }, 'dropped'],
        ['empty object', () => ({}), 'dropped'],
        ['plausible shape, broken inside (arena tiles)', (b) => { b.arena.tiles = [1]; }, 'reverted'],
        ['plausible shape, broken inside (a null squad)', (b) => { b.squads = [null]; }, 'reverted'],
      ];
      for (const [name, edit, expect] of variants) {
        await t.page.goto(`${BASE}/package.json`);
        await sleep(400);
        const save = JSON.parse(good);
        if (edit === 'legacy') { save.battle = save.battles[0].battle; delete save.battles; } // ARCHITECTURE 10.2: migrates into a one-element state.battles
        else {
          const r = edit(save.battles[0].battle);
          if (r !== undefined) save.battles[0].battle = r;
        }
        await t.page.eval((s) => localStorage.setItem('hexdominion.v2', s), JSON.stringify(save));
        await t.page.goto(`${URL0}`);
        ok(await t.atTitle(), `robust 4 [${name}]: the title shows (the save loads)`);
        await sleep(1200); // Phase 15B: a few frames on the title with the saved battle loaded (the battle tray read a null squad there: a frame error each refresh)
        const clicked = await t.clickText('button', 'Continue');
        ok(clicked, `robust 4 [${name}]: Continue is offered and clicked`);
        // (the notice stays 5.2 s: it is read while it is up, not after the pause, which takes nearly as long in Safari's engine)
        const told = expect === 'reverted' && await t.waitFor(() => /couldn.t be resumed/i.test([...document.querySelectorAll('.toast')].map((e) => e.textContent).join(' | ')), 6000);
        await sleep(2800);
        const st = await t.page.eval(() => ({
          scene: window.__hd.scene,
          hasBattleState: (window.__hd.state.battles || []).length > 0,
          worldHud: !!document.querySelector('.hud') && document.querySelector('.hud').getClientRects().length > 0,
          toast: [...document.querySelectorAll('.toast')].map((e) => e.textContent).join(' | '),
        }));
        if (expect === 'resumes') ok(st.scene === 'battle' && st.hasBattleState, `robust 4 [${name}]: a real saved battle still resumes (scene ${st.scene})`);
        else {
          ok(st.scene === 'world' && st.worldHud && !st.hasBattleState, `robust 4 [${name}]: Continue lands on the map and the broken battle is cleared (scene ${st.scene})`);
          if (expect === 'reverted') ok(told, `robust 4 [${name}]: a toast explains it${told ? '' : ` (it says "${st.toast.slice(0, 70)}")`}`);
        }
      }
      // a battle for a region the player has meanwhile taken is dropped too (a ghost fight)
      await t.page.goto(`${BASE}/package.json`);
      await sleep(400);
      const owned = JSON.parse(good);
      owned.owner[owned.battles[0].battle.arena.regionId] = 0;
      await t.page.eval((s) => localStorage.setItem('hexdominion.v2', s), JSON.stringify(owned));
      await t.page.goto(`${URL0}`);
      ok(await t.atTitle(), 'robust 4 [region already owned]: the title shows');
      ok(await t.clickText('button', 'Continue'), 'robust 4 [region already owned]: Continue clicked');
      await sleep(2500);
      ok(await t.page.eval(() => window.__hd.scene === 'world' && !(window.__hd.state.battles || []).length), 'robust 4 [region already owned]: lands on the map with no ghost battle');
      // and the autosave does not write the dead battle back
      await sleep(6500);
      const stored = await t.page.eval(() => { const s = JSON.parse(localStorage.getItem('hexdominion.v2')); return !!s.battle || (Array.isArray(s.battles) && s.battles.length > 0); });
      ok(!stored, 'robust 4: the save no longer carries an unresumable battle after the next autosave');
    } catch (err) {
      ok(false, `robust 4: unexpected error: ${err && err.message}`);
    } finally {
      allErrors.push(...t.unexpected().map((e) => `[robust 4] ${e}`));
      await t.page.close();
    }
  }

  // ---- 5. a retreat is a lost battle (PLAN-PHASE17 17J) ------------------------------------------------------------------------------------------------
  if (wants(5)) {
    const c = await open(`${URL0}&seed=27`);
    try {
      ok(await c.atTitle(), 'robust 5: boots');
      await c.page.eval(() => window.__hd.reseed(27));
      ok(await c.waitFor(() => window.__hd.scene === 'world', 12000), 'robust 5: a session starts');
      // a streak of two quick conquests, a second General (a mercenary), a battle on record (the HUD offers Map from the second battle), no hints
      const setup = await c.page.eval(async () => {
        const hd = window.__hd;
        const gs = await import(new URL('game/meta/generalsState.js', location.href).href);
        gs.addMercenary(hd.state);
        hd.state.stats.battlesWon = Math.max(1, hd.state.stats.battlesWon);
        hd.state.settings.hints = false;
        const next = () => hd.world.regions.find((r) => hd.state.owner[r.id] !== 0 && r.type !== 'dragon' && !r.twist && r.neighbors.some((n) => hd.state.owner[n] === 0));
        for (let i = 0; i < 2; i++) hd.conquerRegion(next().id, { hooks: true });
        return { streak: hd.state.streak.count, generals: hd.state.generals.roster.length, target: next().id };
      });
      ok(setup.streak >= 2 && setup.generals >= 2, `robust 5: (control) a streak of ${setup.streak} and ${setup.generals} Generals`);
      await c.page.eval((id) => window.__hd.startBattle(id), setup.target);
      ok(await c.waitFor(() => window.__hd.scene === 'battle', 15000), 'robust 5: a battle starts');
      await c.page.eval(() => window.__hd.services.autosave.save({ force: true }));
      ok(await c.waitFor(() => { try { const s = JSON.parse(localStorage.getItem('hexdominion.v2')); return Array.isArray(s.battles) && s.battles.length > 0; } catch { return false; } }, 40000), 'robust 5: the battle is in the save');
      // reloaded and resumed: this tab no longer remembers who was sent, only the run does
      await c.page.goto(`${URL0}&seed=27`);
      ok(await c.atTitle(), 'robust 5: reloaded: the title shows');
      ok(await c.clickText('button', 'Continue'), 'robust 5: Continue');
      ok(await c.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 20000), 'robust 5: Continue resumes the battle');
      const cmd = await c.page.eval(() => { const r = window.__hd.battles.list()[0]; return r ? r.commander : null; });
      ok(!!cmd, `robust 5: (control) a General commands it (${cmd})`);
      await sleep(600);
      // it waits for its player (PLAN-PHASE24 24H): Resume, then Pause, then Retreat: the confirmation names the wound, and the retreat goes out at once
      ok(await c.page.eval(() => window.__hd.battles.paused === true), 'robust 5: the resumed battle waits');
      ok(await c.clickSel('.battle-resume'), 'robust 5: Resume');
      ok(await c.waitFor(() => window.__hd.battles.paused === false, 3000), 'robust 5: it runs');
      ok(await c.clickSel('.battle-pause'), 'robust 5: Pause');
      ok(await c.waitFor(() => window.__hd.battles.paused === true, 3000), 'robust 5: (control) the battles are paused');
      await c.page.eval(() => { window.__hd.battle.stats.sent += 1; }); // (somebody has marched: before that it is called off, and costs nothing)
      ok(await c.clickSel('.battle-retreat'), 'robust 5: Retreat');
      ok(await c.waitFor(() => /will be wounded, as in a defeat/.test((document.querySelector('.modal-panel') || {}).textContent || ''), 3000), "robust 5: the Retreat confirmation names the General's wound");
      ok(await c.clickSel('.modal-actions .btn-danger'), 'robust 5: the retreat confirmed');
      ok(await c.waitFor(() => { const r = document.querySelector('.results-card'); return !!r && !r.hidden && r.dataset.result === 'retreat'; }, 8000), 'robust 5: the retreat happens though the battle was paused');
      const card = await c.page.eval(() => document.querySelector('.results-card').textContent);
      ok(!/No harm done/i.test(card), 'robust 5: the retreat card does not say "No harm done."');
      await sleep(900);
      // Retry: the retreat is applied as a loss, then the retry goes to the General still free
      ok(await c.clickSel('.results-action', 'Retry'), 'robust 5: Retry');
      ok(await c.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live' && window.__hd.battles.list().length === 1 && !window.__hd.battles.list()[0].battle.result, 20000), 'robust 5: a new battle runs');
      const after = await c.page.eval((was) => {
        const hd = window.__hd;
        const g = hd.state.generals.roster.find((x) => x.id === was);
        return { streak: hd.state.streak.count, wounded: !!g && g.woundedUntil > Date.now(), commander: hd.battles.list()[0].commander };
      }, cmd);
      ok(after.streak === 0, `robust 5: the retreat ended the streak (count ${after.streak})`);
      ok(after.wounded, 'robust 5: the General who retreated is wounded');
      ok(!!after.commander && after.commander !== cmd, `robust 5: the retry goes to the General still free (${after.commander}), not the Militia Captain`);
      await sleep(600);
      // Pause, then Map: the battle goes on behind the map, and the realm with it
      ok(await c.clickSel('.battle-pause'), 'robust 5: Pause in the retry');
      ok(await c.waitFor(() => window.__hd.battles.paused === true, 3000), 'robust 5: (control) paused again');
      ok(await c.clickSel('.battle-map'), 'robust 5: Map');
      ok(await c.waitFor(() => window.__hd.scene === 'world', 10000), 'robust 5: on the map');
      const t0 = await c.page.eval(() => window.__hd.battles.list()[0].battle.t);
      await sleep(2000);
      const st = await c.page.eval(() => { const r = window.__hd.battles.list()[0]; return { paused: window.__hd.battles.paused, t: r ? r.battle.t : null }; });
      ok(!st.paused && st.t > t0 + 0.5, `robust 5: the battle goes on behind the map, unpaused (paused ${st.paused}, t ${t0.toFixed(1)} -> ${st.t == null ? '-' : st.t.toFixed(1)})`);
      ok(c.unexpected().length === 0, `robust 5: no console errors${c.unexpected().length ? `: ${c.unexpected()[0]}` : ''}`);
    } catch (err) {
      ok(false, `robust 5: unexpected error: ${err && err.message}`);
    } finally {
      allErrors.push(...c.unexpected().map((e) => `[robust 5] ${e}`));
      await c.page.close();
    }
  }

  // ---- 6. one of your settlements falls while it is selected, or while a send is drawn from it (PLAN-PHASE17 17W) -----------------------------------------
  if (wants(6)) {
    const c = await open(`${URL0}&seed=27`, { width: 1280, height: 720 });
    const q = (fn, ...a) => c.page.eval(fn, ...a);
    try {
      ok(await c.atTitle(), 'robust 6: boots');
      await q(() => window.__hd.reseed(27));
      ok(await c.waitFor(() => window.__hd.scene === 'world', 12000), 'robust 6: a session starts');
      await q(() => { const hd = window.__hd; hd.state.settings.hints = false; hd.conquerRegions(4); hd.startBattle(hd.challengeNext()); });
      ok(await c.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 20000), 'robust 6: a battle goes live');
      // a settlement in reach of theirs, in view: it is given to us, with a small garrison, as often as it is asked for
      const pick = await q(async () => {
        const { canRoute } = window.__sim = await import(new URL('game/battle/sim.js', document.baseURI).href);
        const hd = window.__hd;
        const seen = hd.siteInfo().filter((s) => s.x > 60 && s.x < innerWidth - 60 && s.y > 130 && s.y < innerHeight - 190);
        const pairs = [];
        for (const mine of seen.filter((s) => s.type !== 'camp' && s.type !== 'keep')) {
          const site = hd.battle.sites[mine.id];
          const was = site.owner;
          site.owner = 0;
          for (const foe of seen) if (foe.owner === hd.battle.arena.enemyFaction && foe.id !== mine.id && canRoute(hd.battle, foe.owner, foe.id, mine.id)) pairs.push({ mine, foe, far: Math.hypot(foe.x - mine.x, foe.y - mine.y) });
          site.owner = was;
        }
        return pairs.sort((a, b) => a.far - b.far)[0] || null;
      });
      ok(!!pick, `robust 6: (control) a ${pick && pick.mine.type} in reach of one of theirs`);
      const ours = () => q((id) => { Object.assign(window.__hd.battle.sites[id], { owner: 0, troops: 9, assault: null }); }, pick.mine.id);
      const attacked = () => q((p) => { const b = window.__hd.battle; b.sites[p.foe.id].troops = 300; window.__sim.issue(b, { type: 'send', owner: p.foe.owner, from: p.foe.id, to: p.mine.id, fraction: 0.5 }); }, pick);
      const fell = () => c.waitFor((id) => window.__hd.battle.sites[id].owner !== 0, 25000, pick.mine.id);
      const at = (s) => q((id) => { const p = window.__hd.siteInfo()[id]; return [p.x, p.y]; }, s.id);

      await ours();
      await c.press(...await at(pick.mine));
      ok(await c.waitFor((id) => window.__hd.selection().includes(id), 2000, pick.mine.id), 'robust 6: a click selects it');
      await attacked();
      ok(await fell(), 'robust 6: they take it');
      await sleep(150);
      ok((await q(() => window.__hd.selection())).length === 0, 'robust 6: it is selected no more');

      await ours();
      const [x0, y0] = await at(pick.mine);
      const [x1, y1] = await at(pick.foe);
      await c.page.mouse('mouseMoved', x0, y0, 'none', 0);
      await c.page.mouse('mousePressed', x0, y0, 'left', 1);
      for (let i = 1; i <= 8; i++) { await c.page.mouse('mouseMoved', x0 + (x1 - x0) * i / 8, y0 + (y1 - y0) * i / 8, 'left', 1); await sleep(16); }
      const drawn = () => q(() => { const e = document.querySelector('.tooltip:not(.is-note)'); const d = window.__hd.dragInfo(); return { outcome: d && d.outcome, says: e && !e.hidden ? e.textContent : '' }; });
      const held = await drawn();
      ok(!!held.outcome && /^Send \d/.test(held.says), `robust 6: (control) a send drawn from it to theirs is foretold ("${held.says}")`);
      await attacked();
      ok(await fell(), 'robust 6: they take it again, under the drag');
      await sleep(500);
      const gone = await drawn();
      ok(!gone.outcome && !gone.says, `robust 6: the arrow and its forecast end with it, and do not go on for its new owner (${gone.outcome || 'no outcome'}, "${gone.says}")`);
      const sent = await q(() => window.__hd.battle.stats.sent);
      await c.page.mouse('mouseReleased', x1, y1, 'left', 0);
      await sleep(300);
      ok(await q((n) => window.__hd.battle.stats.sent === n && !window.__hd.dragInfo(), sent), 'robust 6: letting go sends nothing');
      ok(c.unexpected().length === 0, `robust 6: no console errors${c.unexpected().length ? `: ${c.unexpected()[0]}` : ''}`);
    } catch (err) {
      ok(false, `robust 6: unexpected error: ${err && err.message}`);
    } finally {
      allErrors.push(...c.unexpected().map((e) => `[robust 6] ${e}`));
      await c.page.close();
    }
  }

  // ---- 7. the hours away are always paid (PLAN-PHASE17 17AA) ---------------------------------------------------------------------------------------------
  if (wants(7)) {
    const H = 3600 * 1000;
    const c = await open(`${URL0}&seed=27`);
    const q = (fn, ...a) => c.page.eval(fn, ...a);
    const card = () => { const e = document.querySelector('.welcome-card'); return e && !e.closest('[hidden]') && e.getClientRects().length ? document.querySelector('.welcome-time').textContent : ''; };
    const later = (ms) => { const rn = Date.now.bind(Date); Date.now = () => rn() + ms; };
    const facts = () => q(async () => {
      const { incomePerSec } = await import(new URL('game/meta/economy.js', document.baseURI).href);
      return { gold: window.__hd.state.gold, perSec: incomePerSec(window.__hd.state, window.__hd.world) };
    });
    const rate = async () => (await facts()).perSec;
    const stored = () => q(() => { const s = JSON.parse(localStorage.getItem('hexdominion.v2')); return { lastSeen: s.lastSeen, gold: s.gold }; });
    /** The card tells the absence, and the treasury has grown by its two hours at the least (the cap of a realm without a Treasury). */
    const told = async (before, re, hours, name) => {
      await c.waitFor((src) => { const e = document.querySelector('.welcome-card'); return !!e && !e.closest('[hidden]') && new RegExp(src).test(document.querySelector('.welcome-time').textContent); }, 5000, re.source);
      const says = await q(card);
      const now = await facts();
      const paid = (now.gold - before.gold) / before.perSec / 3600;
      ok(re.test(says) && paid > hours * 0.99, `robust 7: ${name} (the card: "${says}", paid ${paid.toFixed(2)} h)`);
      await look(c.page, sleep);
      if (says) await c.clickText('.welcome-card button', 'Collect');
      await c.waitFor(() => { const e = document.querySelector('.welcome-card'); return !e || !!e.closest('[hidden]') || !e.getClientRects().length; }, 4000);
    };
    try {
      ok(await c.atTitle(), 'robust 7: boots');
      await q(() => { window.__HD_TEST_NO_PACING = true; window.__hd.reseed(27); });
      ok(await c.waitFor(() => window.__hd.scene === 'world', 12000), 'robust 7: a session starts');
      await q(() => { window.__hd.state.settings.hints = false; window.__hd.conquerRegions(4); });
      await sleep(1500);

      let was = await facts();
      await q(later, 3 * H);
      await told(was, /^3h 0m$/, 2, 'a laptop that slept three hours with the game in front, without a word to the page');

      was = await facts();
      await q((ms) => {
        const rn = Date.now.bind(Date);
        Date.now = () => rn() + ms;
        const say = (v) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); };
        say('hidden');
        say('visible');
        delete document.visibilityState;
      }, 3 * H);
      await told(was, /^3h 0m$/, 2, 'a phone that says "hidden" only once it wakes');

      // paid once: ten seconds without a frame are ten seconds' income (they were not paid at all, and two seconds came on top of every absence)
      const paidFor = async (minute) => q((perSec, front) => new Promise((res) => {
        const rn = Date.now.bind(Date);
        const st = window.__hd.state;
        let ms = 0; let n = 0; let gold = 0; let from = 0;
        Date.now = () => rn() + ms;
        const step = () => {
          n += 1;
          if (n <= front) ms += 1900; // the page in front for a minute, frame by frame
          else if (n === front + 1) { gold = st.gold; from = Date.now(); ms += 10000; }
          else if (n > front + 5) { res((st.gold - gold) / perSec - (Date.now() - from) / 1000); return; }
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }), await rate(), minute ? 32 : 0);
      const short = await paidFor(false);
      ok(Math.abs(short) < 0.7, `robust 7: ten seconds without a frame are paid once (${short >= 0 ? '+' : ''}${short.toFixed(2)} s)`);

      // the tab goes to the background: no frame comes any more (the loop asks for one and gets none)
      await q(() => {
        window.requestAnimationFrame = () => 0;
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await sleep(300);
      was = await facts();
      const left = await stored();
      await q(later, 3 * H);
      await c.page.goto(`${BASE}/package.json`); // closed three hours later: the browser's own pagehide and beforeunload
      await sleep(400);
      const closed = await stored();
      ok(closed.gold - left.gold < was.perSec && closed.lastSeen - left.lastSeen < 1000, `robust 7: a background tab closed three hours later is saved as last seen when it was left (moved by ${((closed.lastSeen - left.lastSeen) / 60000).toFixed(1)} min, ${(closed.gold - left.gold).toFixed(1)} gold)`); // (one frame may still come)
      await c.page.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { const rn = Date.now.bind(Date); Date.now = () => rn() + ${9 * H + 60000}; })();` });
      await c.page.goto(`${URL0}&seed=27`);
      ok(await c.atTitle(), 'robust 7: opened again a minute after that');
      const front = await paidFor(true);
      ok(Math.abs(front) < 0.7, `robust 7: a title that was in front for a minute pays a short absence, not that minute again (${front >= 0 ? '+' : ''}${front.toFixed(2)} s)`);
      // and this tab stays unseen for three hours more, on the title
      await q(later, 3 * H);
      await sleep(300);
      ok(await c.clickText('button', 'Continue'), 'robust 7: three hours later, Continue');
      ok(await c.waitFor(() => window.__hd.scene === 'world', 12000), 'robust 7: the realm is back');
      await told(was, /^6h \dm$/, 4, 'both are told on one card and paid: the hours in the background, and those on the title');

      // a challenge earns on its own clock, and the realm waits: neither is paid for the time away
      await q(async () => { await window.__hd.challenge.loadKit(); await window.__hd.challenge.play('scenario', 'kingmaker'); });
      ok(await c.waitFor(() => window.__hd.services.inChallenge(), 12000), 'robust 7: a challenge starts');
      await sleep(1000);
      const golds = () => q(() => ({ here: window.__hd.state.gold, realm: window.__hd.services.container.main().state.gold }));
      const g0 = await golds();
      const perSec = await rate();
      await q(later, 3 * H);
      await sleep(1000);
      const g1 = await golds();
      ok(perSec > 0 && g1.here - g0.here < 60 * perSec && g1.realm === g0.realm && !(await q(card)), `robust 7: three hours away during a challenge pay neither it (${((g1.here - g0.here) / perSec).toFixed(1)} s) nor the realm, and show no card`);
      ok(c.unexpected().length === 0, `robust 7: no console errors${c.unexpected().length ? `: ${c.unexpected()[0]}` : ''}`);
    } catch (err) {
      ok(false, `robust 7: unexpected error: ${err && err.message}`);
    } finally {
      allErrors.push(...c.unexpected().map((e) => `[robust 7] ${e}`));
      await c.page.close();
    }
  }

  // ---- 8. The pictures the map keeps ---------------------------------------------------------------------------------------------------------------------
  if (wants(8)) {
    // `tight`: a page that may hold far too little for all it draws. Pictures are refused; each is left out for a frame, the game keeps less from then on, and no frame ever fails.
    const session = async (name, width, height, limit, tight = false) => {
      const c = await open(`${URL0}&seed=27`, { width, height, mobile: true, init: `window.__HD_TEST_NO_BOON_MOMENTS = true; window.__HD_TEST_NO_PACING = true; (${countCanvases})(${limit});` });
      const q = (fn, ...a) => c.page.eval(fn, ...a);
      const steps = [];
      const step = async (what) => { const r = await q(() => window.__canvases()); steps.push(`${what} ${r.peak}`); return r; };
      // looks at the whole continent, a view at a time
      const tour = (zoomOf) => q(async (f) => {
        const { camera, world } = window.__hd;
        const z = camera._minZoom + (camera._maxZoom - camera._minZoom) * f;
        const b = world.bounds;
        const frame = () => new Promise((r) => { requestAnimationFrame(r); });
        for (let y = b.minY; ; y += (camera.viewH / z) * 0.8) {
          for (let x = b.minX; ; x += (camera.viewW / z) * 0.8) {
            Object.assign(camera, { zoom: z, x: Math.min(x, b.maxX), y: Math.min(y, b.maxY) });
            await frame(); await frame();
            if (x >= b.maxX) break;
          }
          if (y >= b.maxY) break;
        }
      }, zoomOf);
      const battle = async () => {
        await q(async () => {
          const hd = window.__hd;
          const { frontier } = await import(new URL('game/meta/progression.js', document.baseURI).href);
          hd.startBattle(frontier(hd.state, hd.world).find((r) => hd.state.owner[r] !== 0 && !hd.world.regions[r].isCapital)); // (a capital's Champion would come with a card of its own)
        });
        if (!(await c.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 25000))) return false;
        await q(async () => { // two fingers zoom in and out while a squad marches
          const { issue, canRoute } = await import(new URL('game/battle/sim.js', document.baseURI).href);
          const { battle: b, camera } = window.__hd;
          const camp = b.sites.find((s) => s.owner === 0);
          const to = b.sites.find((s) => s.owner !== 0 && canRoute(b, 0, camp.id, s.id));
          if (to) issue(b, { type: 'send', owner: 0, from: camp.id, to: to.id, fraction: 0.5 });
          const z = camera.zoom;
          const lo = Math.max(camera._minZoom, z * 0.6); const hi = Math.min(camera._maxZoom, z * 1.7);
          for (let i = 0; i <= 60; i += 1) { camera.zoom = lo + (hi - lo) * (0.5 - 0.5 * Math.cos((i / 30) * Math.PI)); await new Promise((r) => { requestAnimationFrame(r); }); }
          camera.zoom = z;
          window.__hd.winBattle();
        });
        await c.waitFor(visible('.results-card'), 20000, '.results-card');
        await look(c.page, sleep);
        await c.clickText('.results-action', 'Continue');
        return c.waitFor(() => window.__hd.scene === 'world', 12000);
      };
      try {
        ok(await c.atTitle(), `robust 8, ${name}: the title`);
        await q(() => { window.__hd.reseed(27); window.__hd.state.settings.hints = false; });
        ok(await c.waitFor(() => window.__hd.scene === 'world', 12000), `robust 8, ${name}: a realm`);
        ok(await q(() => import(new URL('game/render/canvas.js', document.baseURI).href).then((m) => m.onHandheld(), () => false)), `robust 8, ${name}: the game knows that it runs on a phone or a tablet`);
        await q(() => window.__hd.conquerRegions(9));
        await sleep(1500);
        await c.waitFor(() => !window.__hd.camera.isMoving(), 8000); // the opening flight
        for (const f of tight ? [1] : [1, 0.5, 1]) { await tour(f); await step('a look around'); }
        for (let i = 0; i < (tight ? 1 : 2); i += 1) ok(await battle(), `robust 8, ${name}: a battle fought and left`);
        await step('a battle');
        await q(() => window.__hd.completeRealm());
        await sleep(2500);
        await tour(1);
        await step('the continent complete');
        await q(async () => { const { saveTapestry } = await import(new URL('game/scenes/worldImage.js', document.baseURI).href); await saveTapestry(window.__hd.state, window.__hd.world, Date.now()); });
        await step('the map saved');
        await q(() => window.__hd.reseed(8));
        await sleep(1500);
        await c.waitFor(() => !window.__hd.camera.isMoving(), 8000);
        await step('another continent');
        await q(() => { const { camera, world: { bounds: b } } = window.__hd; Object.assign(camera, { zoom: camera._minZoom, x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 }); });
        await sleep(2500);
        const end = await step('seen whole');
        const most = Math.max(...steps.map((s) => Number(s.match(/\d+$/)[0])));
        if (tight) ok(end.refused > 0 && most <= limit, `robust 8, ${name}: pictures were refused (${end.refused}; of ${limit} MB at most ${steps.join(', ')})`);
        else ok(end.refused === 0 && most < limit * 0.93, `robust 8, ${name}: no picture of the map is ever refused, nor near it (of ${limit} MB at most ${steps.join(', ')}; refused ${end.refused})`);
        if (!tight) ok(end.held < limit * 0.42, `robust 8, ${name}: a new continent seen whole keeps ${end.held} MB: nothing of the last one stays behind`);
        const drawn = await q(() => window.__hd.renderer.terrain.stats());
        ok(drawn.chunks > 20 && drawn.holes === 0 && !c.unexpected().length, `robust 8, ${name}: and the map is drawn, whole and without an error (${drawn.chunks} parts, ${drawn.holes} missing${c.unexpected().length ? `; ${c.unexpected()[0]}` : ''})`);
      } catch (err) {
        ok(false, `robust 8, ${name}: unexpected error: ${err && err.message}`);
      } finally {
        allErrors.push(...c.unexpected().slice(0, 3).map((e) => `[robust 8 ${name}] ${e}`));
        await c.page.close();
      }
    };
    await Promise.all([session('phone', 390, 844, 224), session('tablet', 768, 1024, 224), session('a page that may hold too little', 390, 844, 60, true)]);
  }
  // ---- 9. The pictures the browser loses -----------------------------------------------------------------------------------------------------------------
  if (wants(9)) {
    const c = await open(`${URL0}&seed=27`, { init: `window.__HD_TEST_NO_BOON_MOMENTS = true; window.__HD_TEST_NO_PACING = true; (${blankCanvases})();` });
    const q = (fn, ...a) => c.page.eval(fn, ...a);
    // the map in 64 x 40 points, and how much of the rival's seal and of the region card's icon is painted
    const look = () => q(() => {
      const small = Object.assign(document.createElement('canvas'), { width: 64, height: 40 });
      const x = small.getContext('2d', { willReadFrequently: true });
      const read = (from) => { x.clearRect(0, 0, 64, 40); x.drawImage(from, 0, 0, 64, 40); return x.getImageData(0, 0, 64, 40).data; };
      const share = (from) => (from ? Math.round(read(from).filter((v, i) => i % 4 === 3 && v > 60).length / 25.6) : 0);
      const map = [...read(window.__hd.renderer.canvas)];
      return { map, seal: share(document.querySelector('.leader-medal')), icon: share([...document.querySelectorAll('.region-card-feature-glyph')].find((e) => e.getClientRects().length)) };
    });
    const other = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if ([0, 1, 2].some((k) => Math.abs(a[i + k] - b[i + k]) > 40)) n += 1; return Math.round(n / 25.6); };
    try {
      ok(await c.atTitle(), 'robust 9: the title');
      await q(() => { window.__hd.reseed(27); window.__hd.state.settings.hints = false; });
      ok(await c.waitFor(() => window.__hd.scene === 'world', 12000), 'robust 9: a realm');
      const id = await q(async () => { // a region with an icon on its card
        const hd = window.__hd;
        const { frontier } = await import(new URL('game/meta/progression.js', document.baseURI).href);
        const find = () => frontier(hd.state, hd.world).find((r) => hd.world.regions[r].type || hd.world.regions[r].twist);
        for (let i = 0; i < 12 && find() === undefined; i += 1) hd.conquerRegions(1);
        const real = Date.now.bind(Date); let ahead = 0;
        Date.now = () => real() + ahead; // the machine sleeps: only the wall clock goes on
        window.__sleep = (ms) => { ahead += ms; };
        return find();
      });
      await sleep(1500);
      await c.waitFor(() => !window.__hd.camera.isMoving(), 8000);
      const healthy = await q(async () => { // the parts of the map in every size it is painted in: none is taken for lost
        const { losses } = await import(new URL('game/render/canvas.js', document.baseURI).href);
        const { camera, renderer } = window.__hd;
        const [z, x, y] = [camera.zoom, camera.x, camera.y];
        const frame = () => new Promise((r) => { requestAnimationFrame(r); });
        let looked = 0;
        for (let f = 0; f <= 1; f += 0.125) {
          camera.zoom = camera._minZoom + (camera._maxZoom - camera._minZoom) * f;
          for (let i = 0; i < 3; i += 1) await frame();
          looked += renderer.terrain.stats().chunks;
          window.__sleep(6000);
          await frame(); await frame();
        }
        Object.assign(camera, { zoom: z, x, y });
        return { losses: losses?.(), looked };
      });
      ok(healthy.losses === 0 && healthy.looked > 60, `robust 9: ${healthy.looked} looks at parts of the map in 9 sizes, and none of them is taken for lost (${healthy.losses})`);
      await q((r) => {
        window.__hd.selectRegion(r);
        window.__hd.services.ui.leaderBanner.update({ name: 'Gashrok', title: 'Khan', line: 'You are loud.', faction: { color: '#d8701c', emblem: 'sun' }, durationMs: 120000 });
      }, id);
      await c.waitFor(() => !window.__hd.camera.isMoving(), 8000);
      await sleep(2000);
      const before = await look();
      ok(before.seal > 60 && before.icon > 30, `robust 9: (control) a rival speaks and a region's card is open (the seal ${before.seal} % painted, the icon ${before.icon} %)`);
      const says = await q(() => 'oncontextlost' in document.createElement('canvas'));
      const ways = [['the machine slept, and the browser says nothing', false, 6000, 2500], says ? ['the browser says so', true, 0, 2500] : ['the browser says nothing, in the middle of the game', false, 0, 8000]];
      for (const [how, told, slept, wait] of ways) {
        const blanked = await q((t, ms) => { const n = window.__blank(t); window.__sleep(ms); return n; }, told, slept);
        await sleep(wait);
        let now = await look();
        for (let i = 0; i < 12 && !(now.seal === before.seal && now.icon === before.icon && other(before.map, now.map) <= 5); i += 1) { await sleep(500); now = await look(); } // (a machine with other work)
        const changed = other(before.map, now.map);
        ok(blanked > 40 && changed <= 5, `robust 9: ${blanked} canvases blank (${how}): the map is painted again (${changed} % of it looks different)`);
        ok(now.seal === before.seal && now.icon === before.icon, `robust 9: (${how}) and so are the rival's seal and the card's icon (${now.seal} %, ${now.icon} %)`);
      }
    } catch (err) {
      ok(false, `robust 9: unexpected error: ${err && err.message}`);
    } finally {
      allErrors.push(...c.unexpected().slice(0, 3).map((e) => `[robust 9] ${e}`));
      await c.page.close();
    }
  }
  // ---- 10. The map that nobody touches -------------------------------------------------------------------------------------------------------------------
  // The browser's frames are held against the ones the game drew, so a slow machine (whose every frame is a long one) proves less, but never fails.
  if (wants(10)) {
    const m = await open(`${URL0}&seed=27`, { width: 390, height: 844, mobile: true });
    const q = (fn, ...a) => m.page.eval(fn, ...a);
    /**
     * The frames of the next `ms`, the ones the game drew, and those of them it left out after `from`: when `does` was done, or a key, the mouse or a finger came
     * (`press`). The page writes them down by itself, for Safari's engine does one thing at a time (tools/webkit.js): a press would wait until the watch was over.
     */
    const watch = async (ms, does = '', press = null) => {
      await q((act) => {
        const { services, camera } = window.__hd;
        const all = []; const drawn = [];
        let from = Infinity;
        let on = true;
        const touched = () => { from = Math.min(from, performance.now()); };
        for (const type of ['keydown', 'pointermove', 'pointerdown']) window.addEventListener(type, touched, { capture: true, once: true });
        if (act === 'fly') camera.flyTo({ x: camera.x + 2, y: camera.y, zoom: camera.zoom }, 700);
        requestAnimationFrame(function each(now) {
          if (!on) return;
          all.push(now);
          if (services.time.nowMs === now) {
            drawn.push(now);
            if (act === 'wheel' && drawn.length === 1) document.getElementById('world').dispatchEvent(new WheelEvent('wheel', { clientX: 200, clientY: 520, deltaY: -40, bubbles: true, cancelable: true }));
            if (act && from === Infinity) from = now;
          }
          requestAnimationFrame(each);
        });
        window.__watched = () => {
          on = false;
          return { all: all.length, drawn: drawn.length, touched: Number.isFinite(from), left: all.filter((at) => at > from && !drawn.includes(at)).length, nearest: Math.min(...drawn.slice(1).map((at, i) => at - drawn[i])) };
        };
      }, does);
      if (press) { await sleep(300); await press(); }
      await sleep(ms);
      return q(() => window.__watched());
    };
    const untouched = async () => { await m.waitFor(() => !window.__hd.camera.isMoving(), 8000); await sleep(5600); };
    try {
      ok(await m.atTitle(), 'robust 10: the title');
      await sleep(5600);
      const title = await watch(1000);
      ok(title.nearest >= 22 && title.drawn >= 4, `robust 10: the title, left open, is drawn in ${title.drawn} of ${title.all} frames, none sooner than ${title.nearest.toFixed(1)} ms after the one before (22 or more)`);
      await q(() => { window.__hd.reseed(27); window.__hd.state.settings.hints = false; });
      ok(await m.waitFor(() => window.__hd.scene === 'world', 12000), 'robust 10: a realm');
      await untouched();
      const pace = await q(() => window.__hd.frameMs);
      const still = await watch(1500);
      ok(still.nearest >= 22 && still.drawn >= 4, `robust 10: a map nobody touches in ${still.drawn} of ${still.all}, none sooner than ${still.nearest.toFixed(1)} ms after the one before`);
      ok(await q(() => window.__hd.frameMs) === pace, `robust 10: and is not taken for a slow page (the pace stays ${pace.toFixed(1)} ms): its smoke and its carts stay`);
      // a window that changes its size empties the canvas: a frame left out just then is shown empty (the first pixel is the sea, or nothing)
      const size = (width) => m.page.send('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: true });
      await q(() => {
        const ctx = document.getElementById('world').getContext('2d');
        const seen = { sizes: new Set(), all: 0, empty: 0 };
        window.__shown = seen;
        requestAnimationFrame(function each() { // the game's own frame came before this one
          seen.sizes.add(innerWidth);
          seen.all += 1;
          if (!ctx.getImageData(2, 2, 1, 1).data[3]) seen.empty += 1;
          if (window.__shown) requestAnimationFrame(each);
        });
      });
      for (let i = 1; i <= 30; i += 1) { await size(390 + i); await sleep(16); }
      const sized = await q(() => { const { sizes, all, empty } = window.__shown; window.__shown = null; return { sizes: sizes.size, all, empty }; });
      ok(sized.sizes > 5 && sized.empty === 0, `robust 10: a map at rest is never shown empty while its window changes its size (${sized.empty} of ${sized.all} frames, ${sized.sizes} sizes)`);
      await size(390);
      await untouched();
      const presses = {
        'a key': async () => { for (const type of ['keyDown', 'keyUp']) await m.page.send('Input.dispatchKeyEvent', { type, key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16 }); },
        'the mouse': () => m.page.mouse('mouseMoved', 200, 520, 'none', 0),
        'a finger': () => m.press(195, 500),
      };
      for (const [what, press] of Object.entries(presses)) {
        const after = await watch(1100, '', press);
        ok(after.touched && after.left === 0, `robust 10: ${what} wakes it: from then on no frame is left out (${after.left})`);
        await q(() => window.__hd.selectRegion(null));
        await untouched();
      }
      const flight = await watch(700, 'fly');
      ok(flight.touched && flight.left === 0, `robust 10: nor on a flight of the camera (${flight.left})`);
      await untouched();
      const notch = await watch(700, 'wheel');
      ok(notch.touched && notch.left === 0, `robust 10: nor after a notch of the mouse wheel (${notch.left})`);
      ok(await q(async () => {
        const hd = window.__hd;
        const { frontier } = await import(new URL('game/meta/progression.js', document.baseURI).href);
        hd.startBattle(frontier(hd.state, hd.world)[0]);
        return true;
      }) && await m.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 15000), 'robust 10: a battle');
      await sleep(6000);
      const fight = await watch(800, 'look');
      ok(fight.touched && fight.left === 0, `robust 10: which is never at rest, though nobody touches it (${fight.left} frames left out)`);
    } catch (err) {
      ok(false, `robust 10: unexpected error: ${err && err.message}`);
    } finally {
      allErrors.push(...m.unexpected().slice(0, 3).map((e) => `[robust 10] ${e}`));
      await m.page.close();
    }
  }
  // ---- 11. A region and its card on an upright phone -----------------------------------------------------------------------------------------------------
  if (wants(11)) {
    const c = await open(`${URL0}&seed=27`, { width: 390, height: 664, mobile: true });
    const q = (fn, ...a) => c.page.eval(fn, ...a);
    const finger = (type, x, y) => c.page.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    /** A finger goes down at (x, y), moves by (dx, dy) and rests there: a map dragged so does not glide on when it is lifted. */
    const drag = async (x, y, dx, dy) => {
      await finger('touchStart', x, y);
      for (let i = 1; i <= 8; i += 1) { await finger('touchMove', x + (dx * i) / 8, y + (dy * i) / 8); await sleep(20); }
      await sleep(250);
    };
    /** Where the name of a region is, once the map has come to rest (it slides back within its limits after a flight), and where its card begins. */
    const at = (id) => q(async (r) => {
      const hd = window.__hd;
      const { regionLabelAnchors } = await import(new URL('game/scenes/worldLayers.js', document.baseURI).href);
      const a = regionLabelAnchors(hd.world)[r];
      const frame = () => new Promise((done) => { requestAnimationFrame(done); });
      let last = Infinity;
      for (let still = 0, i = 0; still < 6 && i < 400; i += 1) {
        await frame();
        still = !hd.camera.isMoving() && Math.abs(hd.camera.y - last) * hd.camera.zoom < 0.05 ? still + 1 : 0;
        last = hd.camera.y;
      }
      const p = hd.camera.worldToScreen(a.x, a.y);
      const dock = document.querySelector('.hd-dock');
      return { x: p.x, y: p.y, card: dock.hidden ? null : dock.getBoundingClientRect().top, past: hd.camera.y - hd.world.bounds.maxY };
    }, id);
    const clear = (p) => p.card !== null && p.y > 80 && p.y < p.card - 12;
    const said = (p) => `its name at ${Math.round(p.y)}, the card from ${Math.round(p.card)}`;
    const HINT = (re) => new RegExp(re).test(document.querySelector('.coach:not([hidden]) .coach-text')?.textContent || '');
    try {
      ok(await c.atTitle(), 'robust 11: the title on a phone');
      ok(await c.clickText('button', 'New Realm') && await c.waitFor(() => window.__hd.scene === 'world', 40000), 'robust 11: New Realm');
      const first = await q(async () => {
        const { tutorialRegionId } = await import(new URL('game/meta/intel.js', document.baseURI).href);
        window.__hd.state.tutorial.seen.W0 = true; window.__hd.state.tutorial.seen.W1 = true;
        return tutorialRegionId(window.__hd.state, window.__hd.world);
      });
      ok(await c.waitFor(HINT, 12000, 'glowing region'), 'robust 11: “Tap a glowing region”');
      const glows = await at(first);
      await c.press(glows.x, glows.y);
      const opened = await at(first);
      ok(clear(opened), `robust 11: a new player's first region stays in sight above its card (tapped at ${Math.round(glows.y)}; ${said(opened)})`);
      ok(await c.waitFor(HINT, 12000, '^Attack!'), 'robust 11: “Attack!” comes up in the card');
      await sleep(600);
      const lesson = await at(first);
      ok(lesson.card < opened.card - 60, `robust 11: (control) and the card grows for it (from ${Math.round(opened.card)} to ${Math.round(lesson.card)})`);
      ok(clear(lesson), `robust 11: the region is still in sight above it (${said(lesson)})`);

      const [south, ...rest] = await q(async () => {
        const hd = window.__hd;
        const { frontier } = await import(new URL('game/meta/progression.js', document.baseURI).href);
        const { regionLabelAnchors } = await import(new URL('game/scenes/worldLayers.js', document.baseURI).href);
        hd.selectRegion(null); hd.state.settings.hints = false; hd.state.tutorial.done = true; hd.state.settings.leaderVoices = false;
        hd.conquerRegions(6); hd.grantGold(1e5);
        const a = regionLabelAnchors(hd.world);
        return frontier(hd.state, hd.world).filter((r) => !hd.state.intel[r]?.scouted).sort((p, r) => a[r].y - a[p].y);
      });
      await sleep(4500);
      const show = async (id) => { // the player moves the map until the region is in the middle of the screen, as far as it goes, and taps its name
        await q(async (r) => {
          const { regionLabelAnchors } = await import(new URL('game/scenes/worldLayers.js', document.baseURI).href);
          const { camera, world } = window.__hd;
          const a = regionLabelAnchors(world)[r];
          camera.cancelFlight(); camera.x = a.x; camera.y = a.y;
          for (const b of document.querySelectorAll('.toasts .toast-close')) b.click();
        }, id);
        await sleep(400);
        const p = await at(id);
        await c.press(p.x, p.y);
        await sleep(500);
        return at(id);
      };
      const edge = await show(south);
      ok(clear(edge) && edge.past > 2.1, `robust 11: a region at the southern edge does not slide back under its card (${said(edge)}; the map ${edge.past.toFixed(1)} past the land)`);
      await q(() => window.__hd.selectRegion(null));
      await sleep(300);
      const closed = await at(south);
      ok(closed.past < 2.05, `robust 11: the card closed, the map comes back inside its limit (${closed.past.toFixed(2)} past the land)`);
      await c.page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }); // a longer phone, whose card has room to grow
      await sleep(400);
      const long = await show(south);
      ok(clear(long), `robust 11: nor on a longer phone (${said(long)})`);

      const other = await q(async (ids) => { // the one with the lowest card: scouted, it is a good deal higher
        const high = [];
        for (const id of ids) {
          window.__hd.selectRegion(id);
          await new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); });
          high.push([id, document.querySelector('.hd-dock').offsetHeight]);
        }
        window.__hd.selectRegion(null);
        return high.sort((p, r) => p[1] - r[1])[0][0];
      }, rest);
      const scout = () => q(() => { const b = [...document.querySelectorAll('.hd-dock button')].find((n) => /^Scout/.test(n.textContent.trim())); b?.click(); return !!b; });
      const before = await show(other);
      await drag(60, 110, 0, before.card - 70 - before.y); // its name just above the card
      const held = await at(other);
      ok(clear(held) && await scout(), `robust 11: a region is scouted while a finger rests on the map (${said(held)})`);
      await sleep(900);
      const waits = await at(other);
      ok(waits.y > waits.card, `robust 11: (control) its card grows over it (${said(waits)})`);
      const slid = Math.hypot(waits.x - held.x, waits.y - held.y);
      ok(slid < 1, `robust 11: the map does not move from under the finger (${slid.toFixed(1)} px)`);
      await finger('touchEnd');
      await sleep(500);
      const room = await at(other);
      ok(clear(room), `robust 11: the finger lifted, the region is in sight again (${said(room)})`);

      await q((id) => { window.__hd.selectRegion(null); delete window.__hd.state.intel[id]; }, other); // and once more, not scouted yet
      const near = await show(other);
      await drag(60, near.card - 14, 0, 40 - near.y);
      const left = await at(other);
      await finger('touchEnd');
      await sleep(300);
      const away = await at(other);
      ok(Math.abs(away.y - left.y) < 1, `robust 11: a map that was held still stays where the finger left it (${(away.y - left.y).toFixed(1)} px)`);
      ok(await scout() && away.y < 72, `robust 11: a region dragged out of sight (its name at ${Math.round(away.y)}) is scouted`);
      await sleep(900);
      const stays = await at(other);
      const moved = Math.hypot(stays.x - away.x, stays.y - away.y);
      ok(stays.card < away.card - 40 && moved < 1, `robust 11: its card grows (from ${Math.round(away.card)} to ${Math.round(stays.card)}), and the map stays where the player took it (${moved.toFixed(1)} px)`);
      const far = await q((id) => { const { camera } = window.__hd; window.__hd.selectRegion(null); camera.x += 600 / camera.zoom; window.__hd.selectRegion(id); return true; }, other) && await at(other); // as a panel does
      ok(clear(far) && far.x > 40 && far.x < 350, `robust 11: chosen in a panel while it is far off, it is brought into view (${Math.round(far.x)}, ${said(far)})`);

      // to another battle and back with the card still open: the map pulls back to the whole realm, where the region lies much lower than in the battle's view
      const live = () => c.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 20000);
      const home = () => c.waitFor(() => window.__hd.scene === 'world', 15000);
      await q(async (id) => {
        const hd = window.__hd;
        const { frontier, attackable } = await import(new URL('game/meta/progression.js', document.baseURI).href);
        hd.selectRegion(null);
        hd.state.stats.battlesWon = Math.max(1, hd.state.stats.battlesWon); // (the first battle of all has no way back to the map)
        hd.startBattle(frontier(hd.state, hd.world).find((r) => r !== id && attackable(hd.state, hd.world, r)));
      }, south);
      ok(await live() && await c.clickSel('.battle-map') && await home(), 'robust 11: a battle goes on while the player looks at the map');
      await sleep(1600);
      await q((id) => window.__hd.selectRegion(id), south);
      const open11 = await at(south);
      ok(clear(open11) && await c.clickSel('.tray-chip') && await live(), `robust 11: a card is open (${said(open11)}), and a row of the tray leads to the battle`);
      await q(async (r) => {
        const { regionLabelAnchors } = await import(new URL('game/scenes/worldLayers.js', document.baseURI).href);
        const { camera, world } = window.__hd;
        const a = regionLabelAnchors(world)[r];
        camera.cancelFlight(); camera.setBounds(null); camera.x = a.x; camera.y = a.y + (camera.viewH / 2 - 200) / camera.zoom; // the player looks at it from there, too
      }, south);
      ok(await c.clickSel('.battle-map') && await home(), 'robust 11: and back');
      const back = await at(south);
      ok(clear(back), `robust 11: the map does not fly on until the region is under its card (${said(back)})`);
    } catch (err) {
      ok(false, `robust 11: unexpected error: ${err && err.message}`);
    } finally {
      allErrors.push(...c.unexpected().slice(0, 3).map((e) => `[robust 11] ${e}`));
      await c.page.close();
    }

    // on a desktop the card stands at the side and hides no region of its own, but the arrow keys took the map's cursor under it
    const d = await open(`${URL0}&seed=27`, {});
    try {
      ok(await d.atTitle(), 'robust 11: the title on a desktop');
      await d.page.eval(() => { const hd = window.__hd; hd.reseed(27); hd.state.settings.hints = false; hd.state.tutorial.done = true; });
      await sleep(1500);
      await d.page.eval(() => window.__hd.conquerRegions(12));
      await sleep(4500);
      const spot = (cursor) => d.page.eval(async (keys) => {
        const hd = window.__hd;
        const { regionLabelAnchors } = await import(new URL('game/scenes/worldLayers.js', document.baseURI).href);
        const on = (id) => hd.camera.worldToScreen(regionLabelAnchors(hd.world)[id].x, regionLabelAnchors(hd.world)[id].y);
        const dock = document.querySelector('.hd-dock');
        if (keys) return { ...on(hd.mapCursor()), id: hd.mapCursor(), card: dock.hidden ? null : dock.getBoundingClientRect().left, map: [hd.camera.x, hd.camera.y] };
        const far = (r) => Math.hypot(on(r.id).x - innerWidth * 0.35, on(r.id).y - innerHeight / 2);
        const { id } = hd.world.regions.filter((r) => hd.state.owner[r.id] === 0).sort((p, r) => far(p) - far(r))[0];
        return { ...on(id), id };
      }, cursor);
      await d.page.eval(() => { for (const b of document.querySelectorAll('.toasts .toast-close')) b.click(); }); // the news of twelve conquests lies over the map
      await sleep(600);
      const mine = await spot(false);
      const keys = async (names, wait = 700) => {
        const spots = [];
        for (const key of names) {
          for (const type of ['keyDown', 'keyUp']) await d.page.send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: { Escape: 27, ArrowRight: 39, ArrowUp: 38, ArrowDown: 40 }[key] });
          await sleep(wait);
          spots.push(await spot(true));
        }
        return spots;
      };
      await d.press(mine.x, mine.y);
      await sleep(1200);
      const { card } = await spot(true);
      const [shut, ...free] = await keys(['Escape', 'ArrowRight', 'ArrowRight', 'ArrowRight']); // its card closed again, that place is the map's
      const still = free.every((p) => p.map.join() === shut.map.join());
      ok(shut.card === null && still && free.some((p) => p.x > card), `robust 11: with no card open the cursor goes on to where a card would be, and the map stays (at ${free.map((p) => Math.round(p.x)).join(', ')}; the card was from ${Math.round(card)}; ${still ? 'still' : 'moved'})`);
      await d.press(mine.x, mine.y);
      await sleep(1200);
      const seen = await keys(['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowRight']);
      ok(shut.id === mine.id && seen[0].id === free[0].id, `robust 11: a region clicked with the mouse, the arrow keys go on from it, not from where the cursor had been (region ${mine.id}: ${shut.id}, then ${free[0].id}; clicked again: ${seen[0].id})`);
      ok(new Set(seen.map((p) => p.id)).size > 2 && seen.every((p) => p.card > 700), `robust 11: (control) on they go with its card open (${new Set(seen.map((p) => p.id)).size} regions)`);
      const beside = (p) => p.x > 47 && p.x < p.card - 39 && p.y > 115 && p.y < 757; // 24 px inside what the bar, the card and the window leave free
      ok(seen.every(beside), `robust 11: the map's cursor never goes under the card (at ${seen.map((p) => Math.round(p.x)).join(', ')}; the card from ${Math.round(seen[0].card)})`);
      const there = await d.page.eval(async (from, to) => { // near enough that the next region lies under the card: there, and back again before the map has moved
        const { camera, world, selectRegion } = window.__hd;
        const { regionLabelAnchors } = await import(new URL('game/scenes/worldLayers.js', document.baseURI).href);
        const [a, b] = [from, to].map((id) => regionLabelAnchors(world)[id]);
        const map = document.getElementById('world');
        const frames = (n) => new Promise((done) => { requestAnimationFrame(function each() { n -= 1; if (n > 0) requestAnimationFrame(each); else done(); }); });
        const key = (name) => map.dispatchEvent(new KeyboardEvent('keydown', { key: name, code: name, bubbles: true, cancelable: true }));
        selectRegion(null); selectRegion(from);
        await frames(40);
        camera.cancelFlight();
        camera.zoom = Math.min(camera._maxZoom, 450 / (b.x - a.x));
        Object.assign(camera, { x: b.x - (888 - camera.viewW / 2) / camera.zoom, y: a.y - (436 - camera.viewH / 2) / camera.zoom });
        const at = () => Math.round(camera.worldToScreen(a.x, a.y).x);
        map.focus();
        await frames(2);
        key('ArrowRight');
        const seen = [window.__hd.mapCursor(), camera.isMoving()];
        key('ArrowLeft');
        return [...seen, window.__hd.mapCursor(), at()];
      }, mine.id, free[0].id);
      await sleep(1200);
      const rests = await spot(true);
      ok(there[0] === free[0].id && there[1] && there[2] === mine.id && there[3] > 47 && beside(rests), `robust 11: nor is it carried off when the keys come faster than the map follows (${there.join(', ')}, then at ${Math.round(rests.x)}, ${Math.round(rests.y)})`);
      const [left] = await keys(['Escape']);
      const misty = await d.page.eval(async () => { // a region that no one has seen yet
        const hd = window.__hd;
        const { revealed } = await import(new URL('game/meta/progression.js', document.baseURI).href);
        const { regionLabelAnchors } = await import(new URL('game/scenes/worldLayers.js', document.baseURI).href);
        const shown = revealed(hd.state, hd.world);
        const id = hd.world.regions.find((r) => !shown[r.id])?.id;
        const a = regionLabelAnchors(hd.world)[id];
        hd.camera.cancelFlight(); hd.camera.x = a.x; hd.camera.y = a.y;
        return id;
      });
      await sleep(400);
      const mist = await d.page.eval(async (id) => { const { regionLabelAnchors } = await import(new URL('game/scenes/worldLayers.js', document.baseURI).href); return window.__hd.camera.worldToScreen(regionLabelAnchors(window.__hd.world)[id].x, regionLabelAnchors(window.__hd.world)[id].y); }, misty);
      await d.press(mist.x, mist.y);
      await sleep(600);
      const locked = await d.page.eval(() => !document.querySelector('.hd-dock').hidden && document.querySelector('.region-card').textContent.includes('???'));
      const [after] = await keys(['Escape']);
      ok(locked && after.card === null && after.id === left.id, `robust 11: a click on the mists leaves the cursor where it was (region ${left.id}, then ${after.id}; clicked ${misty})`);
      const anew = () => d.page.eval(async () => { // another realm: the map has the focus, no key was pressed yet
        const hd = window.__hd;
        hd.reseed(8);
        await new Promise((done) => { setTimeout(done, 1500); });
        document.getElementById('world').blur(); document.getElementById('world').focus();
        return hd.mapCursor();
      });
      const start = await anew();
      const moved = (await keys(['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'])).map((p) => p.id).find((id) => id !== start);
      await d.page.eval((id) => { window.__hd.selectRegion(id); window.__hd.selectRegion(null); }, moved);
      const again = await anew();
      ok(moved >= 0 && again === start, `robust 11: in another realm the cursor starts anew (${again}, as at first ${start}; it had gone to ${moved})`);
    } catch (err) {
      ok(false, `robust 11: unexpected error on a desktop: ${err && err.message}`);
    } finally {
      allErrors.push(...d.unexpected().slice(0, 3).map((e) => `[robust 11] ${e}`));
      await d.page.close();
    }
  }

  // ---- 12. Another realm after a Reset, without a reload: nothing of the old one stands in it (PLAN-PHASE20 20D) ------------------------------------------
  // Its hints counted in the old realm's play time (none came for as long as that had been played), the "▲ easier now" marks went by the regions' numbers, and
  // a merchant's offer stayed on the screen, over the title too, with buttons that did nothing. A challenge is another realm as well (for a founding: phase5).
  if (wants(12)) {
    const t = await open(`${URL0}&seed=27`, { width: 390, height: 844, mobile: true });
    const hint = () => { const c = document.querySelector('.coach'); return !!c && !c.hidden && c.querySelector('.coach-text').textContent.trim().length > 0; };
    const words = () => t.page.eval(() => document.querySelector('.coach-text').textContent);
    try {
      ok(await t.atTitle() && await t.clickText('button', 'New Realm') && await t.waitFor(() => window.__hd.scene === 'world', 40000), 'robust 12: a realm begins');
      await t.page.eval(() => { const s = window.__hd.state; s.stats.playSec = 7200; s.stats.battlesWon = 9; s.tutorial.seen = { W0: true }; window.__hd.conquerRegions(6); });
      ok(await t.waitFor(hint, 20000), `robust 12: two hours in it shows a hint ("${await words()}")`);
      const notices = () => t.page.eval(() => [...document.querySelectorAll('.toasts > .toast:not(.is-out)')].map((n) => n.dataset.message));
      const news = () => t.page.eval(() => { // an offer, a line on the screen, two that are still being gathered, and one of the player's own
        const { toasts } = window.__hd.services.ui;
        const offer = window.__hd.offerEvent('merchant');
        toasts.update({ id: 'old-line', type: 'info', message: 'Old: a line', duration: 60000 });
        for (const id of ['old-a', 'old-b']) toasts.update({ id, type: 'success', message: `Old: ${id}`, duration: 60000, digest: true });
        toasts.update({ id: 'banner-x', type: 'success', message: 'The player\'s own', duration: 60000, stays: true });
        return !!offer && offer.kind;
      });
      /** What stands there of the realm that was left, over four seconds; and whether the player's own news is among it. */
      const over = async (own = true) => {
        const seen = new Set();
        for (let k = 0; k < 8; k++) { for (const m of await notices()) seen.add(m); await sleep(500); }
        return { old: [...seen].filter((m) => /^Old|merchant caravan/.test(m)), own: !own || [...seen].some((m) => m.includes('The player')) };
      };
      await t.page.eval(() => { window.__hd.state.settings.leaderVoices = false; });
      ok(await news() === 'merchant' && await t.waitFor(() => !!document.querySelector('.toast.is-event:not(.is-out) .toast-action'), 6000), 'robust 12: a merchant makes an offer');
      const goldDot = () => !!document.querySelector('.hud-council .hud-dot')?.getClientRects().length; // (PLAN-PHASE21 21B)
      // locked while a Relic's moment played: the card waits for its end (PLAN-PHASE22 22I: both were written over one another)
      const early = await t.page.eval(() => { const { ui } = window.__hd.services; ui.relicClaim.play({ name: 'Seer', text: 'A trial' }); window.__hd.away(1); return { card: !ui.welcome.el.hidden, claim: ui.relicClaim.playing }; });
      const both = () => { const { ui } = window.__hd.services; return !ui.welcome.el.hidden && ui.relicClaim.playing; };
      let over2 = early.card; for (let k = 0; k < 10 && !over2; k++) { over2 = await t.page.eval(both); await sleep(150); }
      ok(early.claim && !over2, 'robust 12: back from an hour away in the middle of a Relic\'s moment, the Welcome card is not under it');
      ok(await t.waitFor(() => !window.__hd.services.ui.welcome.el.hidden, 12000) && await t.clickSel('.welcome-collect') && await t.waitFor(goldDot, 4000), 'robust 12: back from an hour away, the gold waits for the War Council');
      await t.page.eval(async () => { await window.__hd.challenge.loadKit(); await window.__hd.challenge.play('scenario', 'gatekeeper'); });
      ok(await t.waitFor(() => window.__hd.challenge.active && window.__hd.scene === 'world', 15000), 'robust 12: a challenge begins');
      const rich = await t.page.eval(async () => { const hd = window.__hd; hd.grantGold(5000); const { levelsInReach } = await import(new URL('game/app/bestValue.js', document.baseURI).href); return levelsInReach(hd.state, hd.world); });
      await sleep(600);
      ok(rich > 0 && !await t.page.eval(goldDot), `robust 12: whose War Council knows nothing of that gold (${rich} levels in reach there)`);
      const inside = await over();
      ok(!inside.old.length && inside.own, `robust 12: nothing of the realm is said in it, but for the player's own news (${JSON.stringify(inside)})`);
      await t.page.eval(() => { // left while a rival speaks: one line waits behind the words, one is still being gathered
        const { services, world, challenge } = window.__hd;
        services.leaderLine({ faction: world.factions[2], name: 'A rival', title: 'The Tall', line: 'You will regret this.' });
        services.ui.toasts.update({ id: 'old-c', type: 'info', message: 'Old: behind the words', duration: 60000 });
        services.ui.toasts.update({ id: 'old-d', type: 'info', message: 'Old: gathered', duration: 60000, digest: true });
        challenge.leave();
      });
      ok(await t.waitFor(() => !window.__hd.challenge.active && window.__hd.scene === 'world', 15000), 'robust 12: and is left');
      const home = await over();
      ok(!home.old.length && home.own, `robust 12: what waited there to be said is not said at home (${JSON.stringify(home)})`);
      ok(await t.waitFor(() => { const p = document.querySelector('.hud-event-pip'); return !!p && !p.hidden && p.getClientRects().length > 0; }, 4000), 'robust 12: the merchant still waits: the envelope is there');
      ok(await t.clickSel('.hud-event-pip') && await t.waitFor(() => !!document.querySelector('.toast.is-event:not(.is-out) .toast-action'), 4000), 'robust 12: and brings the offer back');
      await t.page.eval(() => { for (const b of document.querySelectorAll('.toasts .toast-close')) b.click(); });
      await sleep(600);
      await news();
      await t.page.eval(() => window.__hd.services.openSettings());
      ok(await t.waitFor(() => !!document.querySelector('.settings:not([hidden]) .settings-reset'), 4000), 'robust 12: Settings are open');
      await t.page.eval(() => document.querySelector('.settings-reset').scrollIntoView({ block: 'center' }));
      await sleep(400);
      ok(await t.clickSel('.settings-reset') && await t.waitFor(() => !!document.querySelector('.modal-actions .btn-danger'), 4000), 'robust 12: Reset asks first');
      await sleep(500);
      const marked = await t.page.eval(async () => { // every region wears the mark, so whatever the next frontier is, it would too
        const { services, improvedRegions } = window.__hd;
        const before = services.labelMarks.before();
        for (const id of before.keys()) before.set(id, 9);
        services.labelMarks.after(before);
        return improvedRegions();
      });
      ok(marked.length > 0, `robust 12: ${marked.length} regions of the old realm wear the mark`);
      ok(await t.clickSel('.modal-actions .btn-danger') && await t.waitFor(() => window.__hd.scene === 'title', 8000), 'robust 12: Reset leads to the title');
      const title = await over(false);
      ok(!title.old.length, `robust 12: which says nothing of the old realm (${title.old.join(' | ')})`);
      ok(await t.clickText('button', 'New Realm') && await t.waitFor(() => window.__hd.scene === 'world', 40000), 'robust 12: and New Realm begins another');
      const late = await t.page.eval(() => window.__hd.improvedRegions());
      const fresh = await over(false);
      ok(!fresh.old.length, `robust 12: nor does the new one (${fresh.old.join(' | ')})`);
      const left = [...new Set(late.concat(await t.page.eval(() => window.__hd.improvedRegions())))];
      ok(left.length === 0, `robust 12: no region of the new one is marked as easier (${left.join(', ')})`);
      ok(await t.waitFor(hint, 15000), `robust 12: its first hint comes ("${await words()}")`);
    } catch (err) {
      ok(false, `robust 12: unexpected error: ${err && err.message}`);
    } finally {
      allErrors.push(...t.unexpected().slice(0, 3).map((e) => `[robust 12] ${e}`));
      await t.page.close();
    }
  }
}
