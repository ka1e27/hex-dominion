// What the guide (game/app/codexTopics.js) tells a player to do and no other section had tried with real input (PLAN-PHASE18 18O): Muster on a region's card, and Hold to confirm for
// a Demolish, a New Realm over a save and Reset (tools/optionsControlChecks.mjs holds Retreat): a tap does nothing, a held press does it, by finger, mouse and keyboard.
// A phone (touch) and a desktop (mouse; its New Realm and its Reset with the keyboard). Dev hooks only set the stage and read.
// Run by tools/check.mjs (`--only=guide`); GUIDE_ONLY=phone|desktop runs one of its two pages.
import { makeOpen, settledCentre } from './robustChecks.mjs';
import { hands, QUICK } from './hands.mjs';

const INIT = 'window.__HD_TEST_NO_PACING = true; window.__HD_TEST_NO_BOON_MOMENTS = true;';

async function told(open, BASE, ok, sleep, allErrors, { name, width, height, mobile }) {
  const t = await open(`${BASE}/index.html?dev=1&seed=7`, { width, height, mobile, init: INIT });
  const tag = (s) => `guide ${name}: ${s}`;
  const h = hands(t, { mobile, sleep }); const { q } = h;
  /** The middle of the first visible match (with `text`, when given), scrolled into view and at rest. */
  const place = (sel, text) => settledCentre(() => q((s, tx) => {
    const n = [...document.querySelectorAll(s)].find((e) => e.getClientRects().length && !e.closest('[hidden]') && (!tx || e.textContent.trim() === tx)); if (!n) return null;
    n.scrollIntoView({ block: 'nearest' }); const r = n.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, sel, text || null), sleep, t.page);
  const held = async (sel, text, ms) => { const at = await place(sel, text); if (at) await h.press(at, ms); return !!at; };
  /** Enter held on a button for `ms`, as a keyboard sends it: one press, then repeats, whatever has the focus by then. */
  const enterHeld = async (sel, text, ms) => {
    const there = await q((s, tx) => { const n = [...document.querySelectorAll(s)].find((e) => e.getClientRects().length && (!tx || e.textContent.trim() === tx)); if (n) n.focus(); return !!n && document.activeElement === n; }, sel, text || null);
    const e = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 };
    await t.page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...e, text: '\r' });
    for (let gone = 0; gone < ms; gone += 60) { await sleep(60); if (gone > 400) await t.page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...e, text: '\r', autoRepeat: true }); }
    await t.page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...e });
    return there;
  };
  const news = () => q(() => [...document.querySelectorAll('.toast:not(.is-out) .toast-message')].map((n) => n.textContent).join(' | '));
  const boot = async (what) => {
    ok(await t.atTitle(), tag(what));
    await sleep(600);
  };
  try {
    await boot('boots');
    const { ms, key } = await q(async () => ({ ms: (await import(new URL('game/config/options.js', document.baseURI).href)).HOLD_CONFIRM_MS, key: (await import(new URL('game/meta/save.js', document.baseURI).href)).SAVE_KEY }));
    ok(await t.clickText('button', 'New Realm') && await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('New Realm, with nothing to lose, starts at once'));
    await q(() => { const hd = window.__hd; hd.hideDev(true); hd.state.settings.hints = false; hd.state.settings.leaderVoices = false; hd.grantGold(1e6); hd.conquerRegions(3); });
    await sleep(2500);
    await q(() => { for (const b of document.querySelectorAll('.toasts .toast-close')) b.click(); });

    // 1. Muster: a region that lost most of its militia, one Renown, and it is full again
    const id = await q(() => {
      const hd = window.__hd; const n = hd.world.regions.find((r) => hd.state.owner[r.id] === 0 && r.id !== hd.world.startRegion).id;
      hd.state.militia[n] = { fill: 0.2, at: Date.now() }; hd.state.renown.points = 3; hd.flyToRegion(n, undefined, 300); return n;
    });
    await sleep(1200);
    await h.press(await q((n) => window.__hd.regionScreenPos(n), id));
    const row = () => q((n) => {
      const b = [...document.querySelectorAll('.region-card-muster')].find((x) => x.getClientRects().length); const { militia, renown } = window.__hd.state;
      return { text: b ? b.parentElement.textContent.replace(/\s+/g, ' ').trim() : '', off: b ? b.disabled : null, why: b ? b.title : '', fill: militia[n].fill, renown: renown.points };
    }, id);
    ok(await t.waitFor(() => [...document.querySelectorAll('.region-card-muster')].some((n) => n.getClientRects().length), 5000), tag('a press on a region of yours opens its card, with Muster on it'));
    const a = await row();
    ok(/^Militia 2\d%Muster · 1$/.test(a.text) && a.off === false, tag(`after losses it says how much is left, and what filling it costs ("${a.text}")`));
    ok(await held('.region-card-muster', null, QUICK), tag('a press on Muster'));
    await sleep(400);
    const b = await row();
    ok(b.fill === 1 && b.renown === a.renown - 1 && /^Militia 100%/.test(b.text) && b.off === true && /militia stands ready/.test(await news()), tag(`fills it at once for 1 Renown (${a.renown} to ${b.renown}); there is nothing more to fill ("${b.text}", "${b.why}"; "${await news()}")`));

    // 2. Hold to confirm, switched on in Settings: Demolish, for a Work and for a fortification
    ok(await t.clickSel('.hud .btn-icon[aria-label="Settings"]') && await t.waitFor(() => !!document.querySelector('.settings:not([hidden])'), 4000) && await t.clickSel('.settings-toggle[data-option="holdToConfirm"]'), tag('Settings > Hold to confirm'));
    ok(await q(() => window.__hd.options().holdToConfirm === true), tag('is on'));
    await t.clickSel('.settings-close'); await sleep(400);
    await q(async (n) => {
      const hd = window.__hd; const im = (p) => import(new URL(p, document.baseURI).href);
      (await im('game/meta/works.js')).buildWork(hd.state, hd.world, n, 'barracks'); (await im('game/meta/forts.js')).buildFort(hd.state, hd.world, n, 'tower');
      hd.selectRegion(n); hd.refreshCard();
    }, id);
    for (const [what, panel, count] of [['a Work', '.works-panel:not(.is-forts)', () => ((window.__hd.state.works || {})[window.__id] || []).length], ['a fortification', '.works-panel.is-forts', () => ((window.__hd.state.forts || {})[window.__id] || []).length]]) {
      await q((n) => { window.__id = n; }, id);
      const had = await q(count);
      ok(had === 1 && await t.clickSel(`${panel} .works-more`) && await t.waitFor((p) => [...document.querySelectorAll(`${p} .works-demolish`)].some((n) => n.getClientRects().length), 3000, panel), tag(`"…" on ${what} (${had}) asks before it is torn down`));
      await held(`${panel} .works-demolish`, null, QUICK); await sleep(400);
      ok(await q(count) === 1 && await q((p) => [...document.querySelectorAll(`${p} .works-demolish`)].some((n) => n.getClientRects().length), panel), tag('a tap on Demolish does not, and the question stays'));
      // (the question goes by itself after 6 s, and a slow engine has used them up by now: it is asked again for each hold)
      const again = async () => { await t.clickSel(`${panel} .works-keep`); await sleep(300); await t.clickSel(`${panel} .works-more`); return t.waitFor((p) => [...document.querySelectorAll(`${p} .works-demolish`)].some((n) => n.getClientRects().length), 3000, panel); };
      const asked = await again(); await held(`${panel} .works-demolish`, null, ms * 0.5); await sleep(400);
      ok(asked && await q(count) === 1, tag('nor does half a hold'));
      await again();
      const gold = await q(() => window.__hd.state.gold);
      await held(`${panel} .works-demolish`, null, ms + 350); await sleep(400);
      const [said, more] = [await news(), await q(() => window.__hd.state.gold) - gold]; // (the realm earns some meanwhile)
      ok(await q(count) === 0 && more >= Number(/\(\+([\d,]+) gold\)/.exec(said)?.[1].replace(/,/g, '')), tag(`a held one does, and pays the refund ("${said}": ${more.toFixed(1)} more)`));
      await q(() => { for (const x of document.querySelectorAll('.toasts .toast-close')) x.click(); });
    }

    // 3. a New Realm over a save, from the title
    await q(() => window.__hd.services.autosave.save());
    const saved = () => q((k) => { try { return JSON.parse(localStorage.getItem(k)).owner.filter((o) => o === 0).length; } catch { return null; } }, key);
    const before = await saved();
    await t.page.goto(`${BASE}/index.html?dev=1&seed=7`);
    await boot('a visit later: the title');
    ok(before > 1 && await t.clickText('.title-btn', 'New Realm') && await t.waitFor(() => !!document.querySelector('.modal-actions .is-hold'), 3000), tag(`New Realm asks first: there is a realm of ${before} regions to lose`));
    await sleep(500);
    await held('.modal-actions .is-hold', null, QUICK); await sleep(600);
    ok(await q(() => window.__hd.scene === 'title' && !!document.querySelector('.modal-actions .is-hold')) && await saved() === before, tag('a tap on its New Realm starts none'));
    if (mobile) await held('.modal-actions .is-hold', null, ms + 350); else await enterHeld('.modal-actions .is-hold', null, ms + 1500);
    ok(await t.waitFor(() => window.__hd.scene === 'world', 40000), tag(`a held ${mobile ? 'one' : 'Enter, let go long after,'} does`));
    await sleep(1500);
    ok(await q(() => window.__hd.state.owner.filter((o) => o === 0).length) === 1 && await q(() => window.__hd.scene === 'world' && !document.documentElement.hasAttribute('data-dialog')), tag('one region is yours again, and nothing else was pressed'));

    // 4. Reset
    await q(() => { window.__hd.hideDev(true); window.__hd.state.settings.hints = false; });
    ok(await t.clickSel('.hud .btn-icon[aria-label="Settings"]') && await t.waitFor(() => !!document.querySelector('.settings:not([hidden])'), 4000) && await t.clickSel('.settings-reset') && await t.waitFor(() => !!document.querySelector('.modal-actions .btn-danger.is-hold'), 3000), tag('Settings > Reset Save asks first'));
    await sleep(500);
    await held('.modal-actions .btn-danger', null, QUICK); await sleep(600);
    ok(await q((k) => window.__hd.scene === 'world' && !!document.querySelector('.modal-actions .btn-danger') && localStorage.getItem(k) !== null, key), tag('a tap on Delete forever deletes nothing'));
    if (mobile) await held('.modal-actions .btn-danger', null, ms + 350); else await enterHeld('.modal-actions .btn-danger', null, ms + 1500);
    ok(await t.waitFor(() => window.__hd.scene === 'title', 15000), tag(`a held ${mobile ? 'one' : 'Enter, let go long after,'} does`));
    await sleep(1200);
    const end = await q((k) => ({ scene: window.__hd.scene, save: localStorage.getItem(k), more: [...document.querySelectorAll('.title-btn')].filter((n) => n.getClientRects().length).map((n) => n.textContent.trim()).join(), dialog: document.documentElement.hasAttribute('data-dialog') }), key);
    ok(end.scene === 'title' && end.save === null && !/Continue/.test(end.more) && !end.dialog, tag(`and leaves nothing to continue (${end.more}), with nothing else pressed`));
  } catch (e) {
    ok(false, tag(`unexpected error: ${e && e.stack}`));
  } finally {
    const errs = t.unexpected();
    ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs[0]}` : ''}`));
    allErrors.push(...errs.map((e) => `[guide ${name}] ${e}`));
    await t.page.close();
  }
}

export async function guideChecks({ launch, BASE, ok, sleep, allErrors }) {
  console.log('\n== what the guide tells to do, tried: Muster, and Hold to confirm for Demolish, a New Realm and Reset ==');
  const open = makeOpen(launch, sleep);
  const only = process.env.GUIDE_ONLY;
  const pages = [{ name: 'phone', width: 390, height: 844, mobile: true }, { name: 'desktop', width: 1280, height: 720, mobile: false }];
  await Promise.all(pages.filter((p) => !only || only === p.name).map((p) => told(open, BASE, ok, sleep, allErrors, p)));
}
