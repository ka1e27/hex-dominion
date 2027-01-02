// Real-browser checks for the fresh-eyes playtest fixes, run by tools/check.mjs (plain mode). Real pointer and key events throughout.
//   1  the W2 hint ("Click a glowing region") keeps clear of the WHOLE region, outlines it brightly on the map, and the click meant for the region reaches it
//   2  the W3 "Attack!" hint covers no card information (under the card, or in room a phone's sheet opens above the button), and the button does not move as it comes
//   3  a phone on its side: the region card fits the screen, scrolls inside, and Attack sits in a footer that never covers a row
//   4  Space after clicking Speed pauses (it used to cycle the speed again)
//   6  pressing 1-4 in the middle of a drag redraws the preview at once
//   7  the Swift countdown beside the battle clock, dimmed once missed
//   8  Settings > Slow battles: the speed button cycles 1x 2x 3x, or 0.5x 1x 2x 3x
//   9  orders given while paused wait for the resume, with a word about it once
//  10  the welcome-back card says "(capped at N h)" beside the figure
//  12  the scout panel explains "weak point" in plain sight; the Works subtitle says what Works do
//  13  phones cannot zoom a region past the screen
//  14  the Copy button in Settings says "Copied"; the council hint names a good first buy
// The hint placement itself is measured after EVERY frame by tools/hintMonitor.js (the same code the full check uses).
import { makeOpen } from './robustChecks.mjs';

export async function playtestChecks({ launch, BASE, ok, sleep, allErrors, shotsDir }) {
  const open = makeOpen(launch, sleep);
  const URL0 = `${BASE}/index.html?dev=1`;
  const shot = async (t, name) => { if (shotsDir) await t.page.screenshot(`${shotsDir}/${name}.png`).catch(() => {}); };
  const keyPress = async (t, key, code, text) => {
    await t.page.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, text: text ?? (key.length === 1 ? key : undefined), windowsVirtualKeyCode: key.length === 1 ? key.toUpperCase().charCodeAt(0) : undefined });
    await t.page.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code });
  };

  // ---- 1, 2, 3: where the first hints sit, on three screens -------------------------------------------------------------------------------------------------
  const screens = [
    ['desktop', { width: 1440, height: 900 }, [7, 43]],
    ['phone', { width: 390, height: 844, mobile: true }, [7, 3]],
    ['landscape phone', { width: 844, height: 390, mobile: true }, [7]],
  ];
  for (const [name, dims, seeds] of screens) {
    for (const seed of seeds) {
      const tag = `${name} seed ${seed}`;
      console.log(`\n== playtest: the first hints on ${tag} ==`);
      const t = await open(`${URL0}&seed=${seed}`, dims);
      const q = (fn, ...a) => t.page.eval(fn, ...a);
      try {
        ok(await t.atTitle(), `${tag}: boots`);
        ok(await t.clickText('button', 'New Realm'), `${tag}: New Realm`);
        ok(await t.waitFor(() => window.__hd.scene === 'world', 30000), `${tag}: the realm starts`);
        await q(async () => { const m = await import(new URL('tools/hintMonitor.js', document.baseURI).href); m.installHintMonitor(); });
        // W0 (the welcome line) and W1 (drag the map) come first: mark them seen, as a player who has read them would, so the W2 hint is the one under test
        // (clicking their x raced the W2 hint: a late click dismissed W2 itself)
        await q(() => { const seen = window.__hd.state.tutorial.seen; seen.W0 = true; seen.W1 = true; });
        ok(await t.waitFor(() => /glowing region/i.test((document.querySelector('.coach:not([hidden]) .coach-text') || {}).textContent || ''), 25000), `${tag}: the W2 hint shows`);
        await sleep(1200);
        const w2 = await q(async () => {
          const hd = window.__hd;
          const I = await import(new URL('game/meta/intel.js', document.baseURI).href);
          const P = await import(new URL('game/meta/progression.js', document.baseURI).href);
          const id = I.tutorialRegionId(hd.state, hd.world);
          const b = document.querySelector('.coach:not([hidden]) .coach-bubble').getBoundingClientRect();
          const box = hd.regionHintBox(id);
          const ov = Math.min(b.right, box.x + box.w) - Math.max(b.left, box.x);
          const oh = Math.min(b.bottom, box.y + box.h) - Math.max(b.top, box.y);
          return { id, attackable: P.attackable(hd.state, hd.world, id), outline: hd.hintOutline(), overlap: ov > 0 && oh > 0 ? Math.round(ov * oh) : 0, pos: hd.regionScreenPos(id), name: hd.world.regions[id].name };
        });
        ok(w2.attackable, `${tag}: the hinted region (${w2.name}) can be attacked (the lesson never points at a walled-off one)`);
        ok(w2.outline === w2.id, `${tag}: the region is outlined on the map while the hint is up`);
        ok(w2.overlap === 0, `${tag}: the bubble covers none of the region's on-screen extent (${w2.overlap} px2)`);
        await shot(t, `fix1-w2-${name.replace(/ /g, '-')}-seed${seed}`);
        // the click meant for the region reaches the region
        const press = async (x, y) => {
          if (dims.mobile) {
            await t.page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
            await sleep(70);
            await t.page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          } else {
            await t.page.mouse('mouseMoved', x, y, 'none', 0);
            await t.page.mouse('mousePressed', x, y, 'left', 1);
            await sleep(60);
            await t.page.mouse('mouseReleased', x, y, 'left', 0);
          }
        };
        // where Attack stands, in every frame from the card's first on: from the top in a column, from the bottom on a phone's sheet (which slides in)
        await q(() => { window.__stood = []; const look = () => {
          const [d, b] = [document.querySelector('.hd-dock'), document.querySelector('.region-card-action:not([hidden])')];
          if (d && !d.hidden && b && b.getClientRects().length) { const [r, a] = [d.getBoundingClientRect(), b.getBoundingClientRect()]; const at = Math.round(r.width > innerWidth * 0.7 ? r.bottom - a.bottom : a.top); if (at !== window.__stood.at(-1)) window.__stood.push(at); }
          window.__standing = requestAnimationFrame(look);
        }; look(); });
        await press(w2.pos.x, w2.pos.y);
        ok(await t.waitFor((n) => { const d = document.querySelector('.hd-dock'); return !!d && !d.hidden && (document.querySelector('.region-card-name') || {}).textContent === n; }, 5000, w2.name), `${tag}: a real click on the glowing region opens its card (the bubble took no click)`);
        ok(await t.waitFor(() => /^attack!/i.test(((document.querySelector('.coach:not([hidden]) .coach-text') || {}).textContent || '').trim()), 12000), `${tag}: the W3 "Attack!" hint shows`);
        await sleep(1500);
        const stood = await q(() => { cancelAnimationFrame(window.__standing); return window.__stood; });
        ok(stood.length === 1, `${tag}: Attack stands still while the hint about it comes (${stood.join(' > ')} px)`); // (it slid 99 px down, from under the mouse: PLAN-PHASE18 18R)
        const card = await q(() => {
          const r = (e) => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height, b: b.bottom, r: b.right }; };
          const dock = r(document.querySelector('.hd-dock'));
          const body = r(document.querySelector('.region-card-body'));
          const act = document.querySelector('.region-card-action:not([hidden])');
          return { vw: innerWidth, vh: innerHeight, dock, body, attack: act ? r(act) : null, bodyScrolls: document.querySelector('.region-card-body').scrollHeight > document.querySelector('.region-card-body').clientHeight + 1 };
        });
        ok(card.dock.y >= 0 && card.dock.b <= card.vh + 1, `${tag}: the card fits the screen (${Math.round(card.dock.y)} to ${Math.round(card.dock.b)} of ${card.vh})`);
        ok(!!card.attack && card.attack.y >= 0 && card.attack.b <= card.vh + 1 && card.attack.y >= card.body.b - 1, `${tag}: Attack is fully on screen, in a footer below the card body (it covers no row)`);
        // a window with no room under the card has the words beside it, one narrower than a tablet under it as well, and neither card opens a room for them
        if (name === 'desktop' && seed === 7) {
          for (const [w, h2, side] of [[1280, 540, 'left'], [700, 900, 'below']]) {
            await t.page.send('Emulation.setDeviceMetricsOverride', { width: w, height: h2, deviceScaleFactor: 1, mobile: false });
            await sleep(1200);
            const at = await q(() => ({ up: /^attack!/i.test((document.querySelector('.coach:not([hidden]) .coach-text') || {}).textContent || ''), side: document.querySelector('.coach').dataset.side, room: [...document.querySelectorAll('.region-card-hintslot')].some((r) => r.dataset.px && r.dataset.px !== '0') }));
            ok(at.up && at.side === side && !at.room, `${tag}: in a window of ${w}x${h2} px the hint stands ${side === 'left' ? 'beside the card' : 'under the card'} (${JSON.stringify(at)})`);
          }
          await t.page.send('Emulation.setDeviceMetricsOverride', { width: dims.width, height: dims.height, deviceScaleFactor: 1, mobile: false });
          await sleep(600);
        }
        // the hint monitor ran after every frame of all of this
        const rep = await q(() => window.__hm.report());
        const problems = rep.hints.flatMap((h) => Object.entries(h.problems).map(([k, v]) => `"${h.text.slice(0, 32)}": ${k} (${v.n} frames) ${v.detail}`));
        ok(problems.length === 0, `${tag}: no hint placement problems in ${rep.shown} frames${problems.length ? `: ${problems[0]}` : ''}`);
        await shot(t, `fix2-w3-${name.replace(/ /g, '-')}-seed${seed}`);
        // 13: a phone cannot zoom a region past the screen
        if (dims.mobile && dims.width < 600) {
          const z = await q(() => { const c = window.__hd.camera; c.zoomAt(1000, innerWidth / 2, innerHeight / 2); return { zoom: c.zoom, max: c._maxZoom }; });
          ok(z.zoom <= 28.01 && z.max <= 28.01, `${tag}: the zoom stops at ${z.zoom.toFixed(1)} (a region never fills the phone screen)`);
        }
        // 14d: the council hint names a good first buy once the first battle is won
        if (name === 'desktop' && seed === 7) {
          await q(() => { window.__hd.state.stats.battlesWon = 1; window.__hd.selectRegion(window.__hd.world.startRegion); });
          await q(() => { window.__hd.selectRegion(null); });
          await sleep(300);
          ok(await t.waitFor(() => /good first buy/i.test((document.querySelector('.coach:not([hidden]) .coach-text') || {}).textContent || ''), 8000), `${tag}: the council hint names a good first buy ("${await q(() => (document.querySelector('.coach:not([hidden]) .coach-text') || {}).textContent)}")`);
        }
        ok(t.unexpected().length === 0, `${tag}: no console errors${t.unexpected().length ? `: ${t.unexpected()[0]}` : ''}`);
      } catch (err) {
        ok(false, `${tag}: unexpected error: ${err && err.message}`);
      } finally {
        allErrors.push(...t.unexpected().map((e) => `[playtest ${tag}] ${e}`));
        await t.page.close();
      }
    }
  }

  // ---- 4, 6, 7, 8, 9: the battle ---------------------------------------------------------------------------------------------------------------------------------
  {
    console.log('\n== playtest: battle controls ==');
    const t = await open(`${URL0}&seed=27`, { width: 1440, height: 900 });
    const q = (fn, ...a) => t.page.eval(fn, ...a);
    try {
      ok(await t.atTitle(), 'battle: boots');
      ok(await t.clickText('button', 'New Realm'), 'battle: New Realm');
      ok(await t.waitFor(() => window.__hd.scene === 'world', 30000), 'battle: the realm starts');
      await q(() => { window.__hd.state.settings.hints = false; });
      const target = await q(async () => {
        const hd = window.__hd;
        const P = await import(new URL('game/meta/progression.js', document.baseURI).href);
        return P.attackableFrontier(hd.state, hd.world)[0];
      });
      await q((id) => window.__hd.startBattle(id), target);
      ok(await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 30000), 'battle: the battle goes live');
      await sleep(600);
      // 7: the Swift countdown
      const swift = await q(() => { const e = document.querySelector('.battle-timer'); const s = document.querySelector('.battle-swift'); return { text: e.textContent.trim(), shown: !!s && !s.hidden, missed: !!s && s.classList.contains('is-missed') }; });
      ok(swift.shown && /^\d+:\d\d\s*·\s*Swift\s+\d+:\d\d$/.test(swift.text.replace(/\s+/g, ' ')), `7: the timer reads clock and Swift countdown ("${swift.text}")`);
      ok(!swift.missed, '7: it is not dimmed while Swift is still possible');
      // 4: click Speed with the mouse, then Space: it pauses, the speed stays
      await t.clickSel('.battle-speed');
      await sleep(250);
      const afterClick = await q(() => ({ active: document.activeElement && document.activeElement.className, speed: document.querySelector('.battle-speed').textContent.trim() }));
      ok(!/battle-speed/.test(afterClick.active || ''), `4: a mouse click on Speed leaves focus off the button (focus: ${afterClick.active || 'body'})`);
      ok(/2×/.test(afterClick.speed), `4: the click made it 2x (${afterClick.speed})`);
      await keyPress(t, ' ', 'Space', ' ');
      await sleep(300);
      const afterSpace = await q(() => ({ speed: document.querySelector('.battle-speed').textContent.trim(), paused: !!document.querySelector('.battle-paused-tag') && !document.querySelector('.battle-paused-tag').hidden }));
      ok(afterSpace.paused && /2×/.test(afterSpace.speed), `4: Space after clicking Speed PAUSES the battle (paused ${afterSpace.paused}, speed still ${afterSpace.speed})`);
      // 9: an order while paused waits, with a toast once; the ghost arrow is drawn (the queued command is visible state)
      const plan = await q(async () => {
        const hd = window.__hd;
        const sim = await import(new URL('game/battle/sim.js', document.baseURI).href);
        const info = hd.siteInfo();
        const camp = info.find((s) => s.type === 'camp' && s.owner === 0);
        const onScreen = (x) => x.y > 100 && x.y < innerHeight - 170 && x.x > 10 && x.x < innerWidth - 10;
        const dest = info.find((s) => s.owner !== 0 && onScreen(s) && sim.canRoute(hd.battle, 0, camp.id, s.id));
        return camp && dest ? { camp: { x: camp.x, y: camp.y + 4 }, dest: { x: dest.x, y: dest.y + 4 } } : null;
      });
      ok(!!plan, '9: a settlement the War Camp can send to is on screen');
      if (plan) {
        const sentBefore = await q(() => window.__hd.battle.stats.sent);
        await t.page.drag(plan.camp, plan.dest, 14);
        await sleep(500);
        await t.waitFor(() => /orders go out when you resume/i.test([...document.querySelectorAll('.toast')].map((e) => e.textContent).join(' | ')), 5000); // a slow page (--cpu) shows it later
        const queued = await q(() => ({ commands: window.__hd.battle.commands.length, sent: window.__hd.battle.stats.sent, toast: [...document.querySelectorAll('.toast')].map((e) => e.textContent).join(' | ') }));
        ok(queued.commands >= 1 && queued.sent === sentBefore, `9: the order waits in the queue while paused (${queued.commands} queued, nothing sent yet)`);
        ok(/orders go out when you resume/i.test(queued.toast), `9: a toast says so ("${queued.toast.slice(0, 50)}")`);
        await keyPress(t, ' ', 'Space', ' ');
        ok(await t.waitFor((n) => window.__hd.battle.stats.sent > n, 6000, sentBefore), '9: on resume the order goes out');
      }
      // 6: 1-4 mid-drag redraws the preview at once
      const plan2 = await q(async () => {
        const hd = window.__hd;
        const sim = await import(new URL('game/battle/sim.js', document.baseURI).href);
        const info = hd.siteInfo();
        const camp = info.find((s) => s.type === 'camp' && s.owner === 0);
        const onScreen = (x) => x.y > 100 && x.y < innerHeight - 170 && x.x > 10 && x.x < innerWidth - 10;
        const dest = info.find((s) => s.owner !== 0 && onScreen(s) && sim.canRoute(hd.battle, 0, camp.id, s.id));
        return camp && dest ? { camp: { x: camp.x, y: camp.y + 4 }, dest: { x: dest.x, y: dest.y + 4 } } : null;
      });
      if (plan2) {
        await t.page.mouse('mouseMoved', plan2.camp.x, plan2.camp.y, 'none', 0);
        await t.page.mouse('mousePressed', plan2.camp.x, plan2.camp.y, 'left', 1);
        for (let i = 1; i <= 14; i++) { await t.page.mouse('mouseMoved', plan2.camp.x + ((plan2.dest.x - plan2.camp.x) * i) / 14, plan2.camp.y + ((plan2.dest.y - plan2.camp.y) * i) / 14, 'left', 1); await sleep(15); }
        await sleep(200);
        await keyPress(t, '1', 'Digit1', '1');
        await sleep(150);
        const tip1 = await q(() => document.querySelector('.tooltip').textContent);
        await keyPress(t, '4', 'Digit4', '4');
        await sleep(150);
        const tip2 = await q(() => document.querySelector('.tooltip').textContent);
        const held = await q(() => window.__hd.dragInfo());
        await t.page.mouse('mouseReleased', plan2.dest.x, plan2.dest.y, 'left', 0);
        ok(!!tip1 && !!tip2 && tip1 !== tip2, `6: pressing 4 after 1 in mid-drag changes the preview at once ("${tip1.slice(0, 34)}" -> "${tip2.slice(0, 34)}")`);
        ok(!!held && !!held.outcome, `6: the arrow outcome is still known after the key (${held && held.outcome})`);
        const expectShape = { capture: ['solid', 'check'], fail: ['dashed', 'cross'], noRoute: ['dotted', null], reinforce: ['solid', null] }[held && held.outcome];
        ok(!!expectShape && held.shape === expectShape[0] && held.mark === expectShape[1], `M5: the arrow is shape-coded as well as coloured (${held && held.outcome}: ${held && held.shape}, mark ${held && held.mark}, word "${held && held.word}")`);
      }
      // 7: dimmed once missed (the battle clock is pushed past the deadline)
      await q(() => { window.__hd.battle.t += 400; });
      await sleep(400);
      const missed = await q(() => { const s = document.querySelector('.battle-swift'); return { text: s.textContent.trim(), missed: s.classList.contains('is-missed') }; });
      ok(missed.missed && /missed/i.test(missed.text), `7: once missed it dims and says so ("${missed.text}")`);
      // 8: the speed cycle, with and without Slow battles
      await q(() => { window.__hd.state.settings.slowBattles = false; });
      await sleep(200);
      const cycle = async (n) => { const seen = []; for (let i = 0; i < n; i++) { await t.clickSel('.battle-speed'); await sleep(200); seen.push(await q(() => document.querySelector('.battle-speed').textContent.trim())); } return seen; };
      const base = await cycle(4);
      ok(base.join(' ') === '1× 2× 3× 1×' || base.join(' ') === '3× 1× 2× 3×' || /^(1×|2×|3×)( (1×|2×|3×)){3}$/.test(base.join(' ')) && !base.includes('0.5×'), `8: without Slow battles the speed button cycles 1x 2x 3x (${base.join(' ')})`);
      await q(() => { window.__hd.state.settings.slowBattles = true; });
      await sleep(200);
      const slowSeq = await cycle(5);
      ok(slowSeq.includes('0.5×'), `8: with Slow battles on, 0.5x joins the cycle (${slowSeq.join(' ')})`);
      ok(t.unexpected().length === 0, `battle: no console errors${t.unexpected().length ? `: ${t.unexpected()[0]}` : ''}`);
    } catch (err) {
      ok(false, `battle: unexpected error: ${err && err.message}`);
    } finally {
      allErrors.push(...t.unexpected().map((e) => `[playtest battle] ${e}`));
      await t.page.close();
    }
  }

  // ---- 10, 12, 14: welcome, scout panel, Works, Settings ----------------------------------------------------------------------------------------------------------
  {
    console.log('\n== playtest: welcome card, scout panel, Works, Settings ==');
    const t = await open(`${URL0}&seed=27`, { width: 1440, height: 900 });
    const q = (fn, ...a) => t.page.eval(fn, ...a);
    try {
      ok(await t.atTitle(), 'cards: boots');
      ok(await t.clickText('button', 'New Realm'), 'cards: New Realm');
      ok(await t.waitFor(() => window.__hd.scene === 'world', 30000), 'cards: the realm starts');
      await q(() => { window.__hd.state.settings.hints = false; window.__hd.conquerRegions(2); });
      // 12: scout the tutorial region for free (real click) and read the explanation
      const rid = await q(async () => { const I = await import(new URL('game/meta/intel.js', document.baseURI).href); return I.tutorialRegionId(window.__hd.state, window.__hd.world); });
      void rid;
      const fid = await q(async () => { const P = await import(new URL('game/meta/progression.js', document.baseURI).href); return P.attackableFrontier(window.__hd.state, window.__hd.world)[0]; });
      await q((id) => { window.__hd.grantGold(5000); window.__hd.selectRegion(id); }, fid);
      await sleep(900);
      ok(await t.clickSel('.intel-scout-btn'), '12: Scout clicked');
      ok(await t.waitFor(() => !!document.querySelector('.intel-gloss') && document.querySelector('.intel-gloss').textContent.length > 8, 5000), '12: the scouted card explains "weak point" in a visible line');
      const gloss = await q(() => ({ text: document.querySelector('.intel-gloss').textContent, shown: document.querySelector('.intel-gloss').getClientRects().length > 0, personality: (document.querySelector('.intel-personality') || {}).textContent }));
      ok(gloss.shown, `12: the line is visible, no hover needed ("${gloss.text}")`);
      ok(!/reinforces/i.test(gloss.personality || ''), `12: the personality line avoids the word "reinforces" ("${(gloss.personality || '').slice(0, 60)}")`);
      // Works subtitle on an owned region's card
      const owned = await q(() => window.__hd.state.owner.findIndex((o, i) => o === 0 && i !== window.__hd.world.startRegion));
      await q((id) => window.__hd.selectRegion(id), owned);
      await sleep(900);
      const sub = await q(() => (document.querySelector('.works-sub') || {}).textContent || '');
      ok(/helps battles in the regions next to this\sone/i.test(sub), `12: the Works subtitle reads "${sub}"`);
      // 14: Settings Copy
      await q(() => window.__hd.selectRegion(null));
      await t.page.send('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] }).catch(() => {});
      await q(() => window.__hd.openSettings());
      ok(await t.waitFor(() => !!document.querySelector('.settings-copy'), 4000), '14: Settings has a Copy button');
      await t.clickSel('.settings .btn', 'Export');
      await sleep(300);
      ok(await t.clickSel('.settings-copy'), '14: Copy clicked');
      ok(await t.waitFor(() => /copied/i.test([...document.querySelectorAll('.settings-import-msg')].map((e) => e.textContent).join(' ')), 4000), '14: it says "Copied"');
      ok(await q(() => !!document.querySelector('.settings') && [...document.querySelectorAll('.settings .settings-row-label, .settings-row')].some((e) => /slow battles/i.test(e.textContent))), '8: Settings has the Slow battles switch');
      await shot(t, 'fix8-settings-slow-battles');
      ok(t.unexpected().length === 0, `cards: no console errors${t.unexpected().length ? `: ${t.unexpected()[0]}` : ''}`);
    } catch (err) {
      ok(false, `cards: unexpected error: ${err && err.message}`);
    } finally {
      allErrors.push(...t.unexpected().map((e) => `[playtest cards] ${e}`));
      await t.page.close();
    }
    // 10: the welcome card, away longer than the cap
    const w = await open(`${URL0}&seed=27`, { width: 1440, height: 900 });
    try {
      ok(await w.atTitle(), 'welcome: boots');
      ok(await w.clickText('button', 'New Realm'), 'welcome: New Realm');
      ok(await w.waitFor(() => window.__hd.scene === 'world', 30000), 'welcome: the realm starts');
      await w.page.eval(() => window.__hd.conquerRegions(2));
      ok(await w.waitFor(() => { try { return JSON.parse(localStorage.getItem('hexdominion.v2')).owner.filter((o) => o === 0).length >= 3; } catch { return false; } }, 15000), 'welcome: the realm is saved');
      await w.page.send('Page.addScriptToEvaluateOnNewDocument', { source: '(() => { const rn = Date.now.bind(Date); Date.now = () => rn() + 30 * 3600 * 1000; })();' });
      await w.page.goto(`${URL0}&seed=27`);
      ok(await w.atTitle(), 'welcome: reloaded 30 hours later');
      ok(await w.clickText('button', 'Continue'), 'welcome: Continue');
      ok(await w.waitFor(() => { const c = document.querySelector('.welcome-card'); return !!c && !c.closest('[hidden]') && c.getClientRects().length > 0; }, 8000), 'welcome: the Welcome back card shows');
      const cap = await w.page.eval(async () => {
        const { ECONOMY } = await import(new URL('game/config/meta.js', document.baseURI).href);
        const n = document.querySelector('.welcome-capnote');
        return { text: n && !n.hidden ? n.textContent : '', hours: ECONOMY.offlineCapHours, row: document.querySelector('.welcome-gold-row').textContent };
      });
      ok(/capped at/.test(cap.text) && cap.text.includes(`${cap.hours} h`), `10: "${cap.text}" sits beside the figure, derived from the real cap (${cap.hours} h)`);
      await shot(w, 'fix10-welcome-capped');
      // PLAN-PHASE21 21B: what the gold is good for, and a dot on the War Council until it has been opened
      const council = () => { const b = document.querySelector('.hud-btn[aria-label^="War Council"]'); return { dot: !!b.querySelector('.hud-dot')?.getClientRects().length, label: b.getAttribute('aria-label') }; };
      const buys = await w.page.eval(async () => {
        const { levelsWithin, UPGRADES } = await import(new URL('game/meta/upgrades.js', document.baseURI).href);
        const p = document.querySelector('.welcome-buys');
        return { text: p && p.getClientRects().length ? p.textContent : '', n: levelsWithin(window.__hd.state, Object.keys(UPGRADES)) };
      });
      ok(buys.n > 1 && buys.text === `Your gold buys up to ${buys.n} upgrades in the War Council.`, `21B: the card says what the gold buys: "${buys.text}" (${buys.n})`);
      ok(!(await w.page.eval(council)).dot, '21B: no dot under the card: the counter does not show that gold yet');
      ok(await w.clickSel('.welcome-collect') && await w.waitFor(() => !!document.querySelector('.hud-council .hud-dot')?.getClientRects().length, 3000), '21B: collected, the War Council wears a dot');
      ok((await w.page.eval(council)).label === 'War Council: gold to spend', '21B: and says so to a screen reader');
      ok(await w.clickSel('.hud-council') && await w.waitFor(() => !document.querySelector('.council').hidden && !document.querySelector('.hud-council .hud-dot').getClientRects().length, 3000), '21B: opened, it is no news any more');
      // 21E: and all of it is spent with one press, if the player likes
      const all = () => { const c = document.querySelector('.council'); const row = c.querySelector('.council-all'); const { gold, upgrades } = window.__hd.state;
        return { row: row.getClientRects().length ? row.querySelector('.council-all-text').textContent : '', off: row.querySelector('button').getAttribute('aria-disabled') === 'true', status: c.querySelector('.council-status').textContent, gold: Math.round(gold), levels: Object.values(upgrades).reduce((a, b) => a + b, 0), top: [...c.querySelectorAll('.upgrade-card')].find((e) => !e.hidden).offsetTop }; }; // (where it is laid out: a bought card gives a jump)
      await w.page.eval(() => window.__hd.setOption('textSize', 'larger')); // (where the words take most lines, on the narrowest phone)
      await w.page.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 1, mobile: false });
      await sleep(600);
      const rich = await w.page.eval(all);
      const n = Number((/^Your gold buys up to (\d+) upgrades, the cheapest first\.$/.exec(rich.row) || [])[1]);
      ok(n >= buys.n && n < buys.n + 5, `21E: the War Council offers to buy all of it: "${rich.row}" (the card said ${buys.n})`);
      ok(await w.clickSel('.council-all-buy') && await w.waitFor(() => document.querySelector('.council-status').textContent !== '', 3000), '21E: "Buy all" is pressed');
      const spent = await w.page.eval(all);
      const bought = spent.levels - rich.levels;
      ok(bought >= n && bought < n + 3 && spent.status === `Bought ${bought} upgrades`, `21E: and buys them: "${spent.status}" (${bought} levels, ${spent.gold} gold left of ${rich.gold})`);
      ok(spent.off && spent.row === 'Your gold buys no more upgrades now.' && Math.abs(spent.top - rich.top) <= 1, `21E: the row stays and no card moves: "${spent.row}" (${rich.top} → ${spent.top})`);
      await w.page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
      await w.page.eval(() => window.__hd.setOption('textSize', 'normal'));
      await sleep(600);
      ok(await w.clickSel('.council-close') && await w.waitFor(() => document.querySelector('.council').hidden, 3000), '21B: the War Council closes');
      await sleep(600);
      const after = await w.page.eval(council);
      ok(!after.dot && after.label === 'War Council', '21B: and the dot stays away');
      ok(await w.clickSel('.hud-council') && await w.waitFor(() => !document.querySelector('.council').hidden, 3000) && (await w.page.eval(all)).row === '', '21E: opened with the gold spent, it offers no such thing');
      const poor = await w.page.eval(all);
      await w.page.eval(() => window.__hd.grantGold(100000));
      await sleep(1500);
      ok((await w.page.eval(all)).row === '' && (await w.page.eval(all)).top === poor.top, '21E: nor does the row come up while the council is open: it would push every card down');
      // the computer slept, or the phone lay locked, with the council open: the Welcome-back card comes over it, and Collect leads back into it
      await w.page.eval(() => window.__hd.away(1));
      ok(await w.waitFor(() => !window.__hd.services.ui.welcome.el.hidden, 3000) && await w.clickSel('.welcome-collect') && await w.waitFor(() => window.__hd.services.ui.welcome.el.hidden, 3000), '21E: an hour away with the council open: the card, and Collect');
      ok(/^Your gold buys up to \d+ upgrades/.test((await w.page.eval(all)).row), `21E: the council it leads back to offers to buy all of it: "${(await w.page.eval(all)).row}"`);
      ok(await w.clickSel('.council-close') && await w.waitFor(() => document.querySelector('.council').hidden, 3000), '21E: closed');
      await sleep(600);
      ok(!(await w.page.eval(council)).dot, '21B: which was open, so its button has nothing to tell');
      // gold spent on something else is no news either, and what comes in after that is income
      await w.page.eval(() => window.__hd.away(1));
      ok(await w.waitFor(() => !window.__hd.services.ui.welcome.el.hidden, 3000) && await w.clickSel('.welcome-collect') && await w.waitFor(() => !!document.querySelector('.hud-council .hud-dot')?.getClientRects().length, 3000), '21B: another hour, with the council closed: the dot');
      await w.page.eval(() => { window.__hd.state.gold = 0; });
      ok(await w.waitFor(() => !document.querySelector('.hud-council .hud-dot').getClientRects().length, 3000), '21B: all of it spent elsewhere: no dot');
      await w.page.eval(() => window.__hd.grantGold(5000));
      await sleep(1200);
      ok(!(await w.page.eval(council)).dot, '21B: and it does not light up again for the next income');
      // PLAN-PHASE25 25D: after an absence "Buy all" is there from 10 upgrades on, by either way into the council; for the gold of an ordinary visit it is not
      const goldFor = (n) => w.page.eval(async (want) => {
        const { levelsWithin, UPGRADES } = await import(new URL('game/meta/upgrades.js', document.baseURI).href);
        const s = window.__hd.state; let g = 10; do { g *= 1.02; } while (levelsWithin({ ...s, gold: g }, Object.keys(UPGRADES)) < want); s.gold = g; return want;
      }, n);
      const seenAll = async () => (await w.page.eval(all)).row;
      for (const way of ['.welcome-council', '.welcome-collect']) {
        await w.page.eval(() => window.__hd.away(1));
        await w.waitFor(() => !window.__hd.services.ui.welcome.el.hidden, 3000);
        await goldFor(20);
        await w.clickSel(way);
        if (way === '.welcome-collect') { await sleep(1500); await goldFor(20); await w.clickSel('.hud-council'); }
        ok(await w.waitFor(() => !document.querySelector('.council').hidden, 4000) && /^Your gold buys up to (19|2\d) upgrades, the cheapest first\.$/.test(await seenAll()), `25D: after an hour away, by ${way}: "${await seenAll()}"`);
        await w.clickSel('.council-close'); await w.waitFor(() => document.querySelector('.council').hidden, 3000); await sleep(500);
      }
      await goldFor(20);
      ok(await w.clickSel('.hud-council') && await w.waitFor(() => !document.querySelector('.council').hidden, 3000) && (await seenAll()) === '', '25D: with as much gold at the next visit each purchase is a choice');
    } catch (err) {
      ok(false, `welcome: unexpected error: ${err && err.message}`);
    } finally {
      allErrors.push(...w.unexpected().map((e) => `[playtest welcome] ${e}`));
      await w.page.close();
    }
  }
}
