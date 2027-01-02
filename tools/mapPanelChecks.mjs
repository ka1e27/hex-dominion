// Real-browser checks for the map's panels and presses (PLAN-PHASE17 17L; run by tools/check.mjs, `--only=panels`): three pages side by side, then two more, then the last two, seed 7
// (PANELS_ONLY=desktop,phone: those of the parts alone).
// Real clicks, taps and keys; dev hooks only set the stage and read state.
//   desktop  1. settings changed on the title are there after a reload, and nothing else of the save moved
//            2. M twice: the toast's icon goes with its words        3. Settings > Copy copies the realm of NOW
//            3b. Copy held while the "Copied" note beside it goes away: the press counts
//            3c. a double click marks no words of the gold bar, a card or a notice; the Codex's can be marked (17U)
//            4. "Press a key...": the x and the backdrop still close the dialog       5. the Codex's revisited hints put the Hints setting back
//            6. "Build..." on the lower of two empty fortification slots builds one Tower and goes back to the list
//            6a. Demolish held while its question would take itself back: the press counts
//            6b. what the Sabotage button says a step buys is what the card says once it is paid for, on a region where both steps move the words (17O)
//            7. a region whose battle is being fought never offers a surrender (nor takes one)
//            8. Accept Surrender by keyboard: focus goes to the map and the arrows work
//            9. the whole continent: "Found a Dynasty" points at the Realm button; the commander picked for a region does not follow its number to the next one
//   phone   10. a label tapped in a dialog explains itself there and then, over the dialog      11. a slow tap on a region opens its card
//           12. a scouted region's card is whole on a 390 x 844 screen, and as tall with the gold for a Sabotage as without it (17O)
//           13. on a phone Settings puts a region's card out of sight while it lies over it (18P);
//               on an iPhone the page does not zoom into a chosen box by itself, and Settings says that its browser may delete the realm; nowhere else is any of it (17U)
//               and the way out Settings names works: Copy here, Import in an empty copy of the game,
//               the results of the challenges with it (PLAN-PHASE17 17AD)
//           14. the map speaks of that week in time, to somebody who is there, and its button leads to the code; no browser that keeps what it stores says it (PLAN-PHASE18 18A)
//   defeat  15. an attack lost twice, on a phone: the defeat card and the region's card give the same odds of the same attack again, less than half and then a quarter of the card's (INTEL.defeat)
//               chance; still there after a reload, and gone once the army is clearly stronger (PLAN-PHASE18 18D)
//   hints   16. paced as the player has them (every other check skips their waits): "Build Works" waits for a quiet map and leads on inside the card of the region it points
//               at, to Build and to Barracks; a rival's card has the screen for itself; and the first war band is explained although that lesson still waits (PLAN-PHASE18 18K)
//   lessons 17. paced as the player has them: "Choose how much to send", left alone, leaves the battle to the player, and the next battle brings the next control; Rally's words
//               stay while it waits for its target. A hint nobody is there to read waits for somebody to come back (PLAN-PHASE18 18L); a war band explained in a battle is not
//               explained again on the map (18M)
//   calloff 18. an attack left before anybody marched, on a phone: it is asked about in those words and costs nothing, a region in Unrest goes on as it was; once a squad has
//               marched the same button is a retreat, and a defeat. A region lost says why, and advises a General only where none led (PLAN-PHASE23 23E)
//   smaller 19. "Lead a smaller army" on a phone: the switch, the card that follows it, the battle it begins, and the whole army after a defeat (PLAN-PHASE27 27E)
import { makeOpen } from './robustChecks.mjs';
import { INTEL } from '../game/config/intel.js';

async function begin(open, url, opts, sleep) {
  const t = await open(url, opts);
  const p = t.page;
  t.seen = (sel) => p.eval((s) => [...document.querySelectorAll(s)].some((e) => e.getClientRects().length > 0 && !e.closest('[hidden]')), sel);
  t.enter = async () => {
    await t.atTitle();
    await p.eval(() => { window.__HD_TEST_NO_BOON_MOMENTS = true; window.__HD_TEST_NO_PACING = true; });
    if (!await t.clickText('.title-btn', 'Continue')) await t.clickSel('.title-btn');
    return t.waitFor(() => window.__hd.scene === 'world', 15000);
  };
  /** A press near the left edge of `sel` held for `ms`, as when a timer changes the panel under it. */
  t.holdEdge = async (sel, ms) => {
    const at = await p.eval((s) => {
      const e = [...document.querySelectorAll(s)].find((x) => x.getClientRects().length); if (!e) return null;
      window.__down = null; addEventListener('pointerdown', (ev) => { window.__down = { on: e.contains(ev.target), copied: [...document.querySelectorAll('.settings-import-msg')].some((m) => m.textContent === 'Copied') }; }, { capture: true, once: true });
      const r = e.getBoundingClientRect(); return { x: r.left + 6, y: r.top + r.height / 2 };
    }, sel);
    if (!at) return {};
    await p.mouse('mouseMoved', at.x, at.y, 'none', 0);
    await p.mouse('mousePressed', at.x, at.y, 'left', 1);
    await sleep(ms);
    await p.mouse('mouseReleased', at.x, at.y, 'left', 0);
    await sleep(150);
    return p.eval(() => window.__down || {});
  };
  /** A double click in the middle of `sel`, as a browser takes it for one: it marks the word there, where words can be marked. Returns what is marked, or null with nothing to click. */
  t.marks = async (sel) => {
    const at = await p.eval((s) => { getSelection().removeAllRanges(); const e = [...document.querySelectorAll(s)].find((x) => x.getClientRects().length); if (!e) return null; const range = document.createRange(); range.selectNodeContents(e); const r = range.getClientRects()[0]; return { x: r.left + Math.min(r.width / 2, 20), y: r.top + r.height / 2 }; }, sel);
    if (!at) return null;
    await p.mouse('mouseMoved', at.x, at.y, 'none', 0);
    for (const clickCount of [1, 2]) for (const [type, buttons] of [['mousePressed', 1], ['mouseReleased', 0]]) await p.send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: 'left', buttons, clickCount });
    return p.eval(() => { const text = String(getSelection()).trim(); getSelection().removeAllRanges(); return text; });
  };
  t.key = async (key, code) => {
    const a = { key, code, windowsVirtualKeyCode: { Escape: 27, Tab: 9, Enter: 13, ArrowRight: 39, ArrowLeft: 37 }[key] || key.toUpperCase().charCodeAt(0) };
    await p.send('Input.dispatchKeyEvent', { type: 'keyDown', ...a, text: key === 'Enter' ? '\r' : key.length === 1 ? key : undefined });
    await sleep(40);
    await p.send('Input.dispatchKeyEvent', { type: 'keyUp', ...a });
    await sleep(120);
  };
  return t;
}

/** Is the notice about a week without a visit on the screen (18A)? */
const weekTold = () => [...document.querySelectorAll('.toast:not(.is-out)')].some((e) => /may delete your realm after a week/.test(e.textContent));
/** The stage for it: an hour played without a copy of the save code, nothing open, a hand on the mouse just now. In place of one of these, `but`: what must keep the notice away. */
const weekStage = async (but) => {
  const { state, services } = window.__hd;
  const { ui } = services;
  window.__hd.selectRegion(null);
  Object.assign(state.settings, { hints: false, leaderVoices: true });
  ui.leaderBanner.hide();
  for (const x of document.querySelectorAll('.toasts .toast-close')) x.click();
  state.stats.copiedSec = 0; // while the stage is set nothing is due
  state.stats.playSec = 0;
  await new Promise((r) => setTimeout(r, 700)); // (what was open has gone, the map stands still)
  window.__asEver?.();
  if (but === 'a card') window.__hd.selectRegion(0);
  if (but === 'a panel') document.querySelector('.hud-regions').click();
  if (but === 'another notice') ui.toasts.update({ message: 'Something else', duration: 60000 });
  if (but === 'a rival speaking') ui.leaderBanner.update({ line: 'Hold your ground.', name: 'A rival', color: '#c33', durationMs: 60000 });
  if (but === 'a hint') { state.tutorial = { seen: {}, done: false }; state.settings.hints = true; }
  if (but === 'a new system a moment ago') { window.__HD_TEST_NO_PACING = false; services.pacer.reset(); }
  if (but === 'a challenge on') {
    const was = Object.getOwnPropertyDescriptor(services.container, 'inSandbox');
    Object.defineProperty(services.container, 'inSandbox', { ...was, get: () => true });
    window.__asEver = () => { Object.defineProperty(services.container, 'inSandbox', was); window.__asEver = null; };
  }
  await new Promise((r) => setTimeout(r, but ? 700 : 0));
  state.stats.copiedSec = but === 'a copy an hour ago' ? 100 : 0;
  state.stats.playSec = 3700;
  if (but === 'a new system a moment ago') services.pacer.introduce('something new');
  const now = performance.now;
  if (but === 'nobody there') performance.now = () => now.call(performance) - 30000;
  window.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse' }));
  performance.now = now;
};

async function desktop(open, BASE, ok, sleep, allErrors) {
  const URL0 = `${BASE}/index.html?dev=1&seed=7`;
  const t = await begin(open, URL0, { width: 1280, height: 800 }, sleep);
  const p = t.page;
  const say = (s) => `panels desktop: ${s}`;
  const settings = () => p.eval(() => { const s = window.__hd.state.settings; return { sound: s.sound, reduceMotion: s.reduceMotion, hints: s.hints }; });
  const toggle = (label) => p.eval((l) => { const r = [...document.querySelectorAll('.settings .settings-row')].find((e) => e.querySelector('.settings-row-label')?.textContent === l); r.querySelector('.settings-toggle').dataset.check = 'on'; }, label)
    .then(() => t.clickSel('.settings-toggle[data-check]')).then(() => p.eval(() => document.querySelectorAll('[data-check]').forEach((e) => delete e.dataset.check)));
  try {
    // --- 1. settings on the title
    ok(await t.enter(), say('the game starts'));
    await p.eval(() => { window.__hd.state.settings.hints = false; window.__hd.conquerRegions(1); window.__hd.services?.autosave?.save(); window.dispatchEvent(new Event('beforeunload')); });
    const stored = () => p.eval(() => { const s = JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => /"owner"/.test(localStorage.getItem(k))))); const { settings: st, ...rest } = s; return { settings: st, rest: JSON.stringify(rest) }; });
    await p.goto(URL0);
    await t.atTitle();
    const was = await stored();
    ok(await t.clickText('.title-btn', 'Settings'), say('Settings opens on the title'));
    await sleep(300);
    await toggle('Sound');
    await toggle('Reduce motion');
    const now = await stored();
    ok(now.settings.sound === false && now.settings.reduceMotion === true && now.rest === was.rest, say('a setting changed on the title goes into the save, and nothing else of the save moves'));
    await p.goto(URL0);
    await t.atTitle();
    const after = await settings();
    ok(after.sound === false && after.reduceMotion === true, say(`and is there after a reload (${JSON.stringify(after)})`));
    await p.eval(() => { const s = window.__hd.state.settings; s.sound = true; });
    ok(await t.enter(), say('Continue'));

    const forPhones = await p.eval(() => ({ line: document.querySelector('meta[name="viewport"]').content, note: (document.querySelector('.settings-forgets')?.textContent.match(/to your (.+) and import/) || [])[1] || '', safari: /^Apple/.test(navigator.vendor) }));
    ok(!/maximum-scale/.test(forPhones.line) && forPhones.note === (forPhones.safari ? 'Dock' : ''), say(`what only an iPhone needs is said to no other browser (${JSON.stringify(forPhones)})`)); // (Safari on a Mac forgets a realm too: there it is the Dock)

    // --- 2. M twice
    // (The page itself notes what the notice says, the moment it says it, and presses M for the second time while the notice stands: on a crowded machine whatever comes from here comes too late.
    // Where the page itself stood still until the notice's 2.2 s were nearly over, by its own clock, it is asked again.)
    let said = []; let late = true;
    for (let i = 0; i < 4 && late; i++) {
      await t.waitFor(() => !document.querySelector('.toast[data-id="sound-toggle"]'), 6000);
      await p.eval(async (src) => {
        const { icon } = await import(src);
        const shape = (name) => icon(name, 18).innerHTML;
        let was = null; let since = 0;
        window.__said = [];
        window.__late = false;
        window.__saidBy = new MutationObserver(() => {
          const n = document.querySelector('.toast[data-id="sound-toggle"]');
          if (n && !since) since = performance.now();
          const words = n?.querySelector('.toast-message').textContent; // (empty for a moment, so that a screen reader hears the new ones)
          if (!words || words === window.__said.at(-1)?.words) return;
          const got = n.querySelector('.icon, svg')?.innerHTML;
          window.__said.push({ words, icon: got === shape('sound-off') ? 'off' : got === shape('sound-on') ? 'on' : '?', same: n === was });
          was = n;
          if (window.__said.length === 1) {
            setTimeout(() => {
              window.__late = performance.now() - since > 1800;
              document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', code: 'KeyM', bubbles: true }));
            }, 200);
          }
        });
        window.__saidBy.observe(document.body, { subtree: true, childList: true, characterData: true });
      }, `${BASE}/game/ui/icons.js`);
      await t.key('m', 'KeyM');
      await t.waitFor(() => window.__said.length > 1, 8000);
      ({ said, late } = await p.eval(() => { window.__saidBy.disconnect(); return { said: window.__said, late: window.__late }; }));
    }
    ok(said.length === 2 && said[1].same && /^Sound off/.test(said[0].words) && said[0].icon === 'off' && said[1].words === 'Sound on' && said[1].icon === 'on', say(`M, then M again: the icon goes with the words (${JSON.stringify(said)})`));

    // --- 3. Copy, play on, Copy
    await p.eval(() => { window.__clip = []; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (x) => { window.__clip.push(x); } }, configurable: true }); });
    const gear = async () => { await t.clickSel('.hud .btn-icon[aria-label="Settings"]'); await t.waitFor(() => !document.querySelector('.settings').hidden); await sleep(200); };
    await gear();
    await t.key('m', 'KeyM');
    await sleep(200);
    const inDialog = await p.eval(() => ({ sound: window.__hd.state.settings.sound, waiting: window.__hd.services.ui.toasts.has('sound-toggle') }));
    ok(inDialog.sound === true && !inDialog.waiting, say(`M does nothing inside a dialog, and says nothing after it (${JSON.stringify(inDialog)})`));
    await t.clickSel('.settings-copy');
    await sleep(200);
    await t.key('Escape', 'Escape');
    await p.eval(() => { window.__hd.conquerRegions(2); window.__hd.grantGold(5000); });
    await sleep(600);
    await gear();
    const emptied = await p.eval(() => [...document.querySelectorAll('.settings textarea')].every((e) => !e.value));
    await t.clickSel('.settings-copy');
    await sleep(200);
    const copies = await p.eval(async (src) => {
      const { importCode } = await import(src);
      const owned = (s) => s.owner.filter((o) => o === 0).length;
      return { made: window.__clip.map((c) => owned(importCode(c))), now: owned(window.__hd.state) };
    }, `${BASE}/game/meta/save.js`);
    ok(copies.made.length === 2 && copies.made[1] === copies.now && copies.made[0] < copies.now && emptied, say(`Copy copies the realm as it is now (regions in the codes: ${copies.made.join(', then ')}; now ${copies.now})`));

    // --- 3b. the note goes after 2.5 s and the buttons beside it widen: not under a press
    let noted = false; let copied = 0;
    for (let i = 0; i < 4 && !noted; i++) { // (a crowded machine may press after the note has gone: once more)
      await t.waitFor(() => ![...document.querySelectorAll('.settings-import-msg')].some((e) => e.textContent), 4000);
      await t.clickSel('.settings-copy');
      await t.waitFor(() => [...document.querySelectorAll('.settings-import-msg')].some((e) => e.textContent === 'Copied'), 3000);
      await p.sleep([600, 300, 0, 0][i]); // (by the clock: in Safari's engine `sleep` is longer; and early, for there a press takes its time to come as well)
      const n = await p.eval(() => window.__clip.length);
      noted = !!(await t.holdEdge('.settings-copy', 2400)).copied;
      copied = await p.eval((k) => window.__clip.length - k, n);
    }
    ok(noted && copied === 1, say(`Copy held while its note was due to go: the press counts (${copied} copied${noted ? '' : ', the note had gone'})`));

    // --- 4. the key dialog while it waits for a key
    const keyDialog = () => t.seen('.keybind-modal');
    for (const how of ['the x', 'the backdrop']) {
      await t.clickSel('.settings button', 'keyboard');
      await t.waitFor(() => !!document.querySelector('.keybind-key'));
      await t.clickSel('.keybind-key');
      const waiting = await t.waitFor(() => !!document.querySelector('.keybind-key.is-waiting'), 3000);
      if (how === 'the x') await t.clickSel('.keybind-modal .modal-close');
      else { await p.mouse('mousePressed', 12, 400, 'left', 1); await p.mouse('mouseReleased', 12, 400, 'left', 0); }
      await sleep(250);
      const open1 = await keyDialog();
      ok(waiting && !open1, say(`${how} closes the keyboard dialog while a key is awaited`));
      if (open1) await t.clickSel('.keybind-modal .modal-actions button');
    }

    // --- 5. the Codex's revisited hints
    await t.clickSel('.settings-codex');
    await t.waitFor(() => !!document.querySelector('.codex-revisit')?.getClientRects().length);
    await t.clickSel('.codex-revisit');
    await sleep(150);
    const on = await settings();
    await t.clickSel('.codex-revisit');
    await sleep(150);
    const off = await settings();
    ok(on.hints === true && off.hints === false, say(`hints revisited, then not: Hints is what it was (${on.hints}, then ${off.hints})`));
    const inCodex = await t.marks('.codex-page-text p, .codex-page-text li');
    await t.key('Escape', 'Escape');
    await t.key('Escape', 'Escape');
    ok(await t.waitFor(() => !document.documentElement.hasAttribute('data-dialog'), 4000), say('every dialog is closed again'));

    // --- 3c. a double click (or a finger held, on a phone) on the game's own words
    await p.eval(async () => {
      const hd = window.__hd;
      const P = await import(new URL('game/meta/progression.js', document.baseURI).href);
      hd.services.ui.toasts.update({ id: 'words-probe', type: 'info', message: 'Harvest was rich this year', duration: 9000 });
      hd.selectRegion(P.frontier(hd.state, hd.world).find((r) => P.attackable(hd.state, hd.world, r)));
    });
    await sleep(900);
    const marked = [];
    for (const sel of ['.hud-gold-value', '.hud-income', '.region-card-name', '.region-card-rewards *', '.toast-message']) marked.push([sel, await t.marks(sel)]);
    ok(!!inCodex && marked.every(([, words]) => words === ''), say(`a double click marks no words of the bar, a card or a notice (${marked.map(([sel, words]) => `${sel}: ${words == null ? 'not there' : `"${words}"`}`).join(', ')}); in the Codex it does ("${inCodex}")`));
    await p.eval(() => { window.__hd.selectRegion(null); document.querySelector('.toast[data-id="words-probe"] .toast-close')?.click(); });
    await sleep(400);
    // --- 14. the week without a visit
    await p.eval(weekStage);
    ok(await t.waitFor(weekTold, 3000) === forPhones.safari, say(`a browser that ${forPhones.safari ? 'forgets says so on the map' : 'keeps what it stores never says that it forgets'}`));
    ok(t.unexpected().length === 0, say(`no unexpected console errors${t.unexpected().length ? `: ${t.unexpected()[0]}` : ''}`));
  } finally {
    allErrors.push(...t.unexpected());
    await p.close();
  }
}

async function realm(open, BASE, ok, sleep, allErrors) {
  const t = await begin(open, `${BASE}/index.html?dev=1&seed=7`, { width: 1280, height: 800 }, sleep);
  const p = t.page;
  const say = (s) => `panels realm: ${s}`;
  try {
    ok(await t.enter(), say('the game starts'));
    await p.eval(() => {
      const hd = window.__hd;
      hd.state.settings.hints = false;
      hd.conquerRegions(3);
      window.__army = (n) => { const up = hd.state.upgrades; for (const k of ['recruitment', 'steel', 'armour', 'muster']) up[k] = (up[k] || 0) + n; };
    });
    await sleep(600);

    // --- 6. the lower of two empty fortification slots
    const home = await p.eval(() => { const hd = window.__hd; hd.grantGold(9000); const own = hd.state.owner.flatMap((o, i) => (o === 0 ? [i] : [])); hd.selectRegion(own[1]); return own[1]; });
    await sleep(500);
    const lower = await p.eval(() => { const b = [...document.querySelectorAll('.region-card .works-build')].filter((x) => x.getClientRects().length); const f = b.slice(-2); if (f.length < 2) return 0; f[1].dataset.check = 'fort'; return f.length; });
    await t.clickSel('[data-check="fort"]');
    await sleep(250);
    await t.clickSel('.works-choice', 'arrow tower');
    await sleep(500);
    const built = await p.eval((id) => ({ forts: (window.__hd.state.forts[id] || []).filter(Boolean).length, choosing: [...document.querySelectorAll('.works-back')].some((e) => e.getClientRects().length) }), home);
    ok(lower === 2 && built.forts === 1 && !built.choosing, say(`"Build..." on the lower empty slot: ${built.forts} fortification, and back at the list`));

    // --- 6a. "Demolish?" takes itself back after 6 s: not under a press on its button
    let asked = false;
    for (let i = 0; i < 4 && !asked; i++) { // (a crowded machine may press after the question has gone: once more)
      await t.clickSel('.works-more');
      await p.sleep(3000);
      asked = !!(await t.holdEdge('.works-demolish', 3600)).on;
    }
    const left = await p.eval((id) => (window.__hd.state.forts[id] || []).filter(Boolean).length, home);
    ok(asked && left === 0, say(`Demolish held while its question was due to go: the press counts (${left} fortifications left)`));

    // --- 6b. two Sabotage steps, each kept (the desktop and phone sections do it on the first region: "almost certain" before and after)
    const mark = await p.eval(async (base) => {
      const hd = window.__hd;
      const [P, G, W] = await Promise.all(['meta/progression.js', 'meta/generals.js', 'app/chanceWords.js'].map((f) => import(`${base}/game/${f}`)));
      const says = (id, n) => {
        const s = structuredClone(hd.state);
        s.intel[id] = { ...s.intel[id], scouted: true, sabotage: n };
        const commander = G.bestFreeGeneral(s, hd.world, id, Date.now())?.id ?? null; // the card counts its commander
        return W.chanceWords(P.difficulty(s, hd.world, id, { commander }).winChance);
      };
      for (let k = 0; k < 20; k++, window.__army(1)) {
        const id = P.frontier(hd.state, hd.world).find((i) => P.attackable(hd.state, hd.world, i) && new Set([0, 1, 2].map((n) => says(i, n))).size === 3);
        if (id == null) continue;
        hd.state.intel[id] = { ...hd.state.intel[id], scouted: true, sabotage: 0 };
        hd.grantGold(1e6);
        hd.selectRegion(id);
        return id;
      }
      return null;
    }, BASE);
    await sleep(700);
    const card = () => p.eval(() => ({ now: document.querySelector('.matchup-chance')?.textContent.trim(), then: document.querySelector('.intel-sabotage-hint')?.textContent.trim() }));
    const read = [await card()];
    for (const n of [1, 2]) {
      await t.waitFor(() => { const b = document.querySelector('.intel-sabotage-btn'); return !!b && !b.disabled; }, 4000);
      await t.clickSel('.intel-sabotage-btn');
      await t.waitFor(([i, k]) => window.__hd.state.intel[i]?.sabotage === k, 4000, [mark, n]);
      await sleep(700);
      read.push(await card());
    }
    const said = read.slice(0, 2).map((r) => (r.then || '').replace(/^(Chance then|Then \w+):/, 'Chance to win:'));
    ok(mark != null && said[0] === read[1].now && said[1] === read[2].now && new Set(read.map((r) => r.now)).size === 3,
      say(`Sabotage twice: the card says what the button promised (${read.map((r) => `"${r.now}"`).join(', ')}; promised ${said.map((r) => `"${r}"`).join(', ')})`));

    // --- 7. a surrender while its battle runs
    const target = await p.eval(async (src) => {
      const hd = window.__hd;
      const P = await import(src);
      window.__P = P;
      const fr = P.frontier(hd.state, hd.world).filter((id) => P.attackable(hd.state, hd.world, id)).sort((a, b) => P.difficulty(hd.state, hd.world, b).ratio - P.difficulty(hd.state, hd.world, a).ratio);
      hd.selectRegion(fr[0]);
      return fr[0];
    }, `${BASE}/game/meta/progression.js`);
    await sleep(400);
    await p.eval((id) => window.__hd.startBattle(id), target);
    ok(await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 15000), say('a battle starts'));
    await t.clickSel('.battle-hud button[aria-label*="map" i]');
    await t.waitFor(() => window.__hd.scene === 'world', 8000);
    const offer = await p.eval(async (id) => {
      const hd = window.__hd;
      window.__army(12);
      hd.state.stats.battlesWon = Math.max(3, hd.state.stats.battlesWon);
      const would = window.__P.difficulty(hd.state, hd.world, id).surrender;
      hd.state.intel[id] = { ...hd.state.intel[id], scouted: true, sabotage: 0 };
      hd.grantGold(1e7);
      hd.selectRegion(id);
      await new Promise((r) => setTimeout(r, 300));
      const words = document.querySelector('.region-card').innerText.replace(/\s+/g, ' ');
      const report = !!document.querySelector('.intel-report')?.getClientRects().length;
      const sold = !!document.querySelector('.intel-sabotage-btn')?.getClientRects().length;
      const owner = hd.state.owner[id];
      const conquered = hd.state.stats.regionsConquered;
      hd.surrender(id); // as from a card a moment old
      await new Promise((r) => setTimeout(r, 300));
      const res = { would, words, report, sold, taken: hd.state.owner[id] !== owner || hd.state.stats.regionsConquered !== conquered, battles: (hd.state.battles || []).length, scene: hd.scene };
      return res;
    }, target);
    ok(offer.would && !/surrender/i.test(offer.words) && /watch the battle/i.test(offer.words), say(`its people would surrender, but the card of a region under attack says "Watch the battle" ("${offer.words.slice(-90)}")`));
    ok(offer.report && !offer.sold, say('nor is a Sabotage sold there: the battle has begun, it would change nothing'));
    ok(!offer.taken && offer.battles === 1, say('and an old card\'s Accept Surrender takes nothing: the battle goes on'));
    ok(await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 10000), say('it opens the battle instead'));
    await p.eval(() => window.__hd.winBattle());
    await t.waitFor(() => { const c = document.querySelector('.results-card'); return !!c && !c.hidden; }, 30000);
    await sleep(700);
    await t.clickText('.results-action', 'Continue');
    ok(await t.waitFor(() => window.__hd.scene === 'world' && !(window.__hd.state.battles || []).length, 15000), say('won, and back on the map'));

    // --- 8. Accept Surrender by keyboard
    const weak = await p.eval(async () => {
      const hd = window.__hd;
      const P = window.__P;
      const yields = () => P.frontier(hd.state, hd.world).find((i) => P.attackable(hd.state, hd.world, i) && P.difficulty(hd.state, hd.world, i).surrender);
      let id; for (let k = 0; k < 20 && id == null; k++) { window.__army(3); id = yields(); } // (an army that some region yields to, whatever the strength formula says)
      if (id == null) return null;
      hd.selectRegion(id);
      await new Promise((r) => setTimeout(r, 700));
      [...document.querySelectorAll('.region-card button')].find((b) => /accept surrender/i.test(b.textContent) && b.getClientRects().length)?.focus();
      return { id, on: document.activeElement.textContent.trim() };
    });
    await t.key('Enter', 'Enter');
    await t.waitFor((id) => window.__hd.state.owner[id] === 0, 4000, weak?.id);
    const focus = await p.eval(() => document.activeElement.id || document.activeElement.tagName);
    const c0 = await p.eval(() => window.__hd.mapCursor());
    for (const k of ['ArrowRight', 'ArrowLeft', 'ArrowRight']) await t.key(k, k);
    const c1 = await p.eval(() => window.__hd.mapCursor());
    ok(/surrender/i.test(weak?.on || '') && focus === 'world' && c1 != null, say(`Accept Surrender by keyboard: focus goes to the map ("${weak?.on}" on region ${weak?.id}: ${focus}) and the arrows move its cursor (${c0} -> ${c1})`));

    // --- 9. the whole continent, then the next one
    const picked = await p.eval(async () => {
      const hd = window.__hd;
      const P = window.__P;
      const chosen = [];
      const border = () => hd.world.regions.map((r) => r.id).find((i) => !chosen.includes(i) && !passed.has(i) && hd.state.owner[i] !== 0 && P.attackable(hd.state, hd.world, i));
      const passed = new Set();
      for (let id = border(); id != null || chosen.length < hd.world.regions.length * 0.6; id = border()) { // (many, so that one of their numbers is on the next continent's border)
        if (id == null) { if (!hd.conquerRegions(2)) break; await new Promise((r) => setTimeout(r, 300)); if (border() == null) break; continue; }
        passed.add(id);
        hd.selectRegion(id);
        await new Promise((r) => setTimeout(r, 1300)); // (nobody looks through them faster; the shift guard would take the next region's price for a picture that is built again and again)
        const s = [...document.querySelectorAll('.region-card-commander-select')].find((x) => x.getClientRects().length);
        if (!s || ![...s.options].some((o) => o.value)) continue;
        s.value = '';
        s.dispatchEvent(new Event('change', { bubbles: true }));
        chosen.push(id);
      }
      hd.selectRegion(null);
      hd.state.settings.hints = true;
      hd.state.tutorial.done = false;
      hd.state.tutorial.seen = Object.fromEntries(['W0', 'W1', 'W2', 'W3', 'B1', 'B2', 'B3', 'M1', 'M2', 'M3', 'C1', 'V1', 'F4', 'R1', 'G2', 'Q1', 'H1', 'J1', 'L1', 'A1', 'D2'].map((k) => [k, true]));
      hd.completeRealm();
      return chosen;
    });
    const hint = await t.waitFor(() => { const c = document.querySelector('.coach-bubble'); return !!c && c.getClientRects().length > 0 && /Found a Dynasty/.test(c.textContent) && getComputedStyle(c).visibility !== 'hidden'; }, 15000);
    ok(hint, say('the whole continent is yours: the "Found a Dynasty" hint shows'));
    await p.eval(() => { window.__hd.state.settings.hints = false; window.__hd.foundDynasty(); });
    await t.waitFor(() => window.__hd.state.dynasty.level === 2 && window.__hd.scene === 'world', 15000);
    await sleep(1500);
    const carried = await p.eval(async (ids) => {
      const hd = window.__hd;
      const out = [];
      for (const id of window.__P.frontier(hd.state, hd.world)) {
        hd.selectRegion(id);
        await new Promise((r) => setTimeout(r, 120));
        const s = [...document.querySelectorAll('.region-card-commander-select')].find((x) => x.getClientRects().length);
        if (s && [...s.options].some((o) => o.value)) out.push({ id, same: ids.includes(id), general: !!s.value });
      }
      hd.selectRegion(null);
      return out;
    }, picked);
    ok(picked.length > 0 && carried.some((c) => c.same) && carried.every((c) => c.general), say(`the next continent: every card offers a free General, also where the old region of that number had the Militia Captain (${carried.filter((c) => c.same).length} of ${carried.length})`));
    ok(t.unexpected().length === 0, say(`no unexpected console errors${t.unexpected().length ? `: ${t.unexpected()[0]}` : ''}`));
  } finally {
    allErrors.push(...t.unexpected());
    await p.close();
  }
}

async function phone(open, BASE, ok, sleep, allErrors) {
  // the page takes this browser for an iPhone's: what it asks to find out is answered as Safari answers there
  const init = `{ const asks = CSS.supports.bind(CSS); CSS.supports = (...a) => a[0] === '-webkit-touch-callout' || asks(...a);
    Object.defineProperty(Navigator.prototype, 'vendor', { get: () => 'Apple Computer, Inc.' }); Object.defineProperty(Navigator.prototype, 'standalone', { get: () => false }); }`;
  const t = await begin(open, `${BASE}/index.html?dev=1&seed=7`, { width: 390, height: 844, mobile: true, init }, sleep);
  const p = t.page;
  const say = (s) => `panels phone: ${s}`;
  const touch = async (x, y, hold = 70) => {
    await p.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
    await sleep(hold);
    await p.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  try {
    await t.atTitle();
    const firstTitle = await t.seen('.title-bring');
    ok(await t.enter(), say('the game starts'));
    await p.eval(() => { window.__hd.state.settings.hints = false; window.__hd.conquerRegions(3); window.__hd.grantGold(500); });
    await sleep(1500);
    // --- 10. "Best value" in the War Council
    await t.clickSel('.hud-btn[aria-label^="War Council"]');
    await t.waitFor(() => !!document.querySelector('.upgrade-card-tag')?.getClientRects().length, 5000);
    await sleep(400);
    const note = () => p.eval(() => {
      const e = document.querySelector('.tooltip.is-note');
      if (!e || !e.getClientRects().length) return null;
      const r = e.getBoundingClientRect();
      const under = document.querySelector('.council').getBoundingClientRect();
      return { text: e.textContent, x: r.left, y: r.top, w: r.width, h: r.height, inView: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, onCouncil: r.top < under.bottom && r.bottom > under.top, above: Number(getComputedStyle(e).zIndex) > 40 };
    });
    const tag = await p.eval(() => { const e = [...document.querySelectorAll('.upgrade-card-tag')].find((x) => x.getClientRects().length); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, title: e.title }; });
    const elsewhere = { x: tag.x, y: tag.y + (tag.y + 160 < 844 ? 160 : -160) };
    await touch(tag.x, tag.y);
    await sleep(250);
    const n1 = await note();
    ok(n1 && n1.text === tag.title && n1.inView && n1.onCouncil && n1.above && Math.abs(n1.y + n1.h - tag.y) < 60, say(`a label tapped in a dialog says what it means at the finger ("${n1 && n1.text}")`));
    const say1 = await p.eval(() => document.getElementById('a11y-live')?.textContent);
    ok(say1 === tag.title, say('and a screen reader hears it'));
    await touch(elsewhere.x, elsewhere.y);
    await sleep(200);
    ok(!(await note()) || (await note()).text !== tag.title, say('the next tap puts it away'));
    // --- 14. a finger on a control: the browser's own box over it (blue, with sharp corners, or grey) is no part of the game (PLAN-PHASE18 18I)
    const boxes = await p.eval(() => (CSS.supports('-webkit-tap-highlight-color', 'transparent') ? [...document.querySelectorAll('*')].filter((e) => getComputedStyle(e).getPropertyValue('-webkit-tap-highlight-color') !== 'rgba(0, 0, 0, 0)').length : 0));
    ok(boxes === 0, say(`no box of the browser's own lies over what a finger touches (${boxes} elements would get one)`));
    // the control shows the press itself. (Held by the mouse: a real finger sets `:active` as well, the one Chrome imitates does not.)
    const tab = await p.eval(() => { const r = document.querySelectorAll('.council-tab')[1].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    const chosen = () => p.eval(() => document.querySelector('.council-tab[aria-selected="true"]').textContent);
    const tabWas = await chosen();
    await p.mouse('mouseMoved', tab.x, tab.y, 'none', 0);
    await p.mouse('mousePressed', tab.x, tab.y, 'left', 1);
    const felt = await t.waitFor(() => Number(getComputedStyle(document.querySelectorAll('.council-tab')[1]).opacity) < 0.9, 3000);
    await p.mouse('mouseMoved', tab.x, tab.y + 260, 'left', 1); // (it slides off, so nothing is chosen)
    await p.mouse('mouseReleased', tab.x, tab.y + 260, 'left', 0);
    const free = await t.waitFor(() => Number(getComputedStyle(document.querySelectorAll('.council-tab')[1]).opacity) === 1, 3000);
    ok(felt && free && await chosen() === tabWas, say(`a pressed control dims, and is as before when the press slides off (${felt ? 'dims' : 'no sign'}, ${free ? 'as before' : 'stays dim'})`));
    await touch(tag.x, tag.y);
    await sleep(150);
    await t.clickSel('.council-close');
    await sleep(1200);
    const late = await p.eval(() => [...document.querySelectorAll('.toast')].map((e) => e.textContent));
    ok(!(await note()) && !late.some((x) => x.includes(tag.title)), say('and it does not come back as a toast when the dialog closes'));
    // --- 13. Settings over an open region's card: a strip of the card's gold button showed under it (PLAN-PHASE18 18P). The card is there again as Settings closes
    const card = () => { const e = document.querySelector('.region-card'); return e.getClientRects().length > 0 && getComputedStyle(e).visibility === 'visible'; };
    await p.eval(() => window.__hd.selectRegion(window.__hd.world.startRegion));
    const cards = [await t.waitFor(card, 4000)];
    await t.clickSel('.hud .btn-icon[aria-label="Settings"]');
    await t.waitFor(() => !document.querySelector('.settings').hidden, 4000);
    cards.push(await p.eval(card));
    await t.clickSel('.settings-close');
    cards.push(await t.waitFor(card, 4000));
    ok(cards.join() === 'true,false,true', say(`a region's card is out of sight while Settings lies over it, and back when it closes (${cards.map((c) => (c ? 'shown' : 'hidden')).join(', ')})`));
    await p.eval(() => window.__hd.selectRegion(null));
    // what only an iPhone needs
    const line = await p.eval(() => document.querySelector('meta[name="viewport"]').content);
    ok(/,maximum-scale=1$/.test(line) && !/user-scalable/.test(line), say(`an iPhone is told not to zoom into a chosen box by itself (${line})`));
    await t.clickSel('.hud .btn-icon[aria-label="Settings"]');
    await t.waitFor(() => !document.querySelector('.settings').hidden, 4000);
    const forgets = await p.eval(() => { const e = document.querySelector('.settings-forgets'); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); const box = document.querySelector('.settings-body').getBoundingClientRect(); return { words: e.textContent, whole: r.left >= box.left && r.right <= box.right && r.top >= box.top && r.bottom <= box.bottom && e.scrollWidth <= e.clientWidth }; });
    ok(forgets && forgets.whole && /may delete your realm after a week/.test(forgets.words) && /Home Screen/.test(forgets.words), say(`Settings says that an iPhone's browser may delete the realm, and what helps (${JSON.stringify(forgets)})`));
    // the way out it names: the code copied here opens the same realm in an empty copy of the game, which is what one on the Home Screen begins as (and that one has no such note)
    // What was won in the challenges comes along (PLAN-PHASE17 17AD): it is stored beside the realm, and the code held the realm only.
    const RECORD = 'hexdominion.v2.record';
    const day = { attempts: 1, first: { met: true, sec: 600, crowns: 4 }, best: { met: true, sec: 600, crowns: 4 }, onDay: true };
    const stars = (n) => ({ attempts: 1, stars: n, first: null, best: { met: true, sec: 90, crowns: 1, stars: n, gold: 0, risen: 0, goal: 'x' } });
    await p.eval((k, r) => localStorage.setItem(k, r), RECORD, JSON.stringify({ v: 1, daily: { 20261001: day, 20261002: day }, scenarios: { gatekeeper: stars(3) }, banners: { unlocked: ['plain', 'ashenBone'], selected: 'ashenBone' }, rewarded: [20261002], bestStreak: 2 }));
    await p.eval(() => { window.__clip = []; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (x) => { window.__clip.push(x); } }, configurable: true }); });
    await t.clickSel('.settings-copy');
    await sleep(200);
    const realmOf = () => { const s = window.__hd.state; return JSON.stringify([s.seed, s.owner, s.crowns, s.upgrades, s.conqueredAt, s.dynasty]); };
    const [code, was] = [await p.eval(() => window.__clip[0]), await p.eval(realmOf)];
    const home = await begin(open, `${BASE}/index.html?dev=1&seed=11`, { width: 390, height: 844, mobile: true, init: init.replace("'standalone', { get: () => false }", "'standalone', { get: () => true }") }, sleep);
    try {
      await home.atTitle();
      const before = await home.page.eval(() => ({ saves: Object.keys(localStorage).filter((k) => /"owner"/.test(localStorage.getItem(k))).length, note: !!document.querySelector('.settings-forgets') }));
      const bring = await home.page.eval(() => { const e = document.querySelector('.title-bring'); return e && e.getClientRects().length ? e.textContent : ''; });
      ok(/save code in Settings/.test(bring) && !firstTitle, say(`its title says how the realm comes along ("${bring}"), the browser's does not`));
      const imported = async () => {
        await sleep(400);
        await home.page.eval((c) => { const e = document.querySelector('textarea.settings-code:not([readonly])'); e.value = c; e.scrollIntoView({ block: 'center' }); }, code);
        await sleep(200);
        await home.clickText('.settings button', 'Import');
        return home.waitFor(() => window.__hd.scene === 'world' && document.querySelector('.settings').hidden, 15000);
      };
      /** The challenges' results as they are stored, and the banner that flies. */
      const won = () => home.page.eval(async (k) => {
        const S = await import(new URL('game/render/sprites.js', document.baseURI).href); const r = JSON.parse(localStorage.getItem(k)) || { daily: {}, scenarios: {} };
        return { days: Object.keys(r.daily).length, stars: Object.values(r.scenarios).reduce((n, x) => n + x.stars, 0), streak: r.bestStreak, flies: S.getBannerStyle() };
      }, RECORD);
      await home.clickText('.title-btn', 'Settings');
      const there = await imported();
      const now = await home.page.eval(realmOf);
      const came = await won();
      ok(before.saves === 0 && !before.note && there && now === was, say(`the code opens the same realm in an empty copy of the game (${before.saves} saves before, ${there ? 'the map is up' : 'no map'}, ${now === was ? 'the same realm' : 'another realm'}${before.note ? ', and that copy too says it forgets' : ''})`));
      ok(came.days === 2 && came.stars === 3 && came.streak === 2 && came.flies === 'ashenBone', say(`and with it what was won in the challenges: days, stars, the banner (${JSON.stringify(came)})`));
      // where some were won meanwhile, the code takes none of them away
      await home.page.eval((k, r) => localStorage.setItem(k, r), RECORD, JSON.stringify({ v: 1, daily: { 20261003: day }, scenarios: { dragonHunt: stars(1) }, banners: { unlocked: ['plain'], selected: 'plain' }, rewarded: [], bestStreak: 1 }));
      await sleep(600);
      await home.clickSel('.hud .btn-icon[aria-label="Settings"]');
      await home.waitFor(() => !document.querySelector('.settings').hidden, 4000);
      const again = await imported() && await won();
      ok(again.days === 3 && again.stars === 4 && again.streak === 3, say(`an import where others were won keeps both (${JSON.stringify(again)})`));
      await home.page.goto(`${BASE}/index.html?dev=1&seed=11`);
      await home.atTitle();
      ok(!await home.seen('.title-bring'), say('and once the realm is there, its title says nothing more of it'));
    } finally {
      allErrors.push(...home.unexpected());
      await home.page.close();
    }
    await t.clickSel('.settings-close');
    await sleep(400);
    // on the map a toast still does it
    const chip = await p.eval(() => { const e = [...document.querySelectorAll('.hud [title]')].find((x) => x.getClientRects().length && x.title && !x.closest('button, a, [role="button"]')); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, title: e.title }; });
    if (chip) {
      await touch(chip.x, chip.y);
      ok(await t.waitFor((w) => [...document.querySelectorAll('.toast-message')].some((e) => e.textContent.startsWith(w)), 3000, chip.title.slice(0, 20)), say(`on the map a toast says it ("${chip.title.slice(0, 20)}...")`)); // (a countdown in it may tick)
    }
    // --- 11. a slow tap
    const id = await p.eval(async (src) => { const P = await import(src); const hd = window.__hd; const i = P.frontier(hd.state, hd.world)[0]; hd.flyToRegion(i, undefined, 200); return i; }, `${BASE}/game/meta/progression.js`);
    await sleep(900);
    for (const hold of [80, 700]) {
      const at = await p.eval((i) => window.__hd.regionScreenPos(i), id);
      await touch(at.x, at.y, hold);
      ok(await t.waitFor(() => { const e = document.querySelector('.region-card'); return !!e && e.getClientRects().length > 0 && !e.closest('[hidden]'); }, 3000), say(`a finger held ${hold} ms on a region opens its card`));
      await p.eval(() => window.__hd.selectRegion(null));
      await sleep(400);
    }
    // --- 12. a scouted region's card is whole on this screen, and as tall with the gold for a Sabotage as without: its line is in the button
    // (at a region that is a fight: an Easy one sells no Sabotage, PLAN-PHASE24 24J)
    const scouted = [];
    for (const gold of [1e6, 1]) {
      scouted.push(await p.eval(async ([base, g]) => {
        const hd = window.__hd;
        const P = await import(`${base}/game/meta/progression.js`);
        const i = P.frontier(hd.state, hd.world).filter((r) => P.attackable(hd.state, hd.world, r) && !hd.world.regions[r].isCapital && !hd.world.regions[r].type)
          .map((r) => [r, P.difficulty(hd.state, hd.world, r).ratio]).sort((a, b) => a[1] - b[1])[0][0];
        hd.selectRegion(null);
        hd.state.gold = g;
        hd.state.intel[i] = { scouted: true, sabotage: 0 };
        hd.selectRegion(i);
        await new Promise((r) => setTimeout(r, 600));
        const body = document.querySelector('.region-card-body');
        return { line: document.querySelector('.intel-sabotage-btn').textContent, tall: body.scrollHeight, hidden: body.scrollHeight - body.clientHeight };
      }, [BASE, gold]));
    }
    ok(/Chance then: /.test(scouted[0].line) && /Need .+ more gold/.test(scouted[1].line) && scouted[0].tall === scouted[1].tall && scouted.every((c) => c.hidden <= 1),
      say(`a scouted region's card fits, with the gold for a Sabotage or without (${scouted.map((c) => `"${c.line}": ${c.tall} px, ${c.hidden} to scroll`).join('; ')})`));
    // --- 14. the week without a visit is spoken of in time
    const spoken = [];
    for (const but of ['a copy an hour ago', 'nobody there', 'a card', 'a panel', 'another notice', 'a rival speaking', 'a hint', 'a challenge on']) {
      await p.eval(weekStage, but);
      if (await t.waitFor(weekTold, 1200) || await p.eval(() => window.__hd.state.stats.copiedSec > 100)) spoken.push(but); // (a notice that waits behind a panel counts as told, too)
      if (but === 'a panel') await t.clickSel('.regions-close');
    }
    ok(!spoken.length, say(`nothing is said of the week with a copy an hour ago, nobody there, in a challenge, or while something else speaks or is open${spoken.length ? `; it was with ${spoken.join(', ')}` : ''}`));
    // as the game is paced: behind what else is new, and on a map that has been quiet for six seconds
    await p.eval(weekStage, 'a new system a moment ago');
    const early = [await t.waitFor(weekTold, 7000)];
    await p.eval(async () => { window.__hd.selectRegion(0); await new Promise((r) => setTimeout(r, 300)); window.__hd.selectRegion(null); window.__hd.state.stats.playSec += 200; window.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse' })); });
    early.push(await t.waitFor(weekTold, 3500));
    const came = await t.waitFor(weekTold, 7000);
    const behind = await p.eval(() => { const free = window.__hd.services.pacer.ready('the next new thing'); window.__HD_TEST_NO_PACING = true; return !free; });
    ok(!early.includes(true) && came && behind, say(`it waits its turn among what is new, and for a quiet map; then the map says that the browser may delete the realm, and what is new next waits behind it${early.includes(true) ? ` (too early: ${early})` : ''}${behind ? '' : ' (it does not)'}`));
    await sleep(400);
    const week = await p.eval(() => { const { stats } = window.__hd.state; const since = stats.playSec - stats.copiedSec; const e = [...document.querySelectorAll('.toast:not(.is-out)')].pop(); const r = e.getBoundingClientRect(); const b = e.querySelector('.toast-action').getBoundingClientRect(); return { whole: r.left >= 0 && r.right <= innerWidth && e.scrollWidth <= e.clientWidth, x: b.left + b.width / 2, y: b.top + b.height / 2, big: b.height >= 44 && b.width >= 44, label: e.querySelector('.toast-action').textContent, told: since < 60 }; });
    await touch(week.x, week.y);
    const at = await t.waitFor(() => !document.querySelector('.settings').hidden, 4000) && await sleep(300).then(() => p.eval(() => {
      const box = document.querySelector('.settings-body').getBoundingClientRect(); const b = document.querySelector('.settings-copy'); const r = b.getBoundingClientRect();
      return { code: document.querySelector('textarea.settings-code[readonly]').value.length, inView: r.top >= box.top && r.bottom <= box.bottom, focus: document.activeElement === b, x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }));
    await p.eval(() => { window.__hd.state.stats.copiedSec = 5; }); // (what the button of the panel does is asked next)
    ok(week.told && week.whole && week.big && at && at.code > 1000 && at.inView && at.focus, say(`"${week.label}" leads to the save code, made and ready to copy (${JSON.stringify({ week, at })})`));
    await touch(at.x, at.y);
    await sleep(300);
    const copy = await p.eval(async (src) => { const { importCode } = await import(src); const s = importCode(window.__clip.at(-1)).stats; return { copied: Math.round(s.copiedSec), played: Math.round(s.playSec), again: Math.round(window.__hd.state.stats.copiedSec) }; }, `${BASE}/game/meta/save.js`);
    ok(copy.played > 3600 && copy.copied === copy.played && copy.again === copy.played, say(`and the copy knows that it was made (${JSON.stringify(copy)})`));
    await t.clickSel('.settings-close');
    await t.clickSel('.hud .btn-icon[aria-label="Settings"]');
    await sleep(300);
    const plain = await p.eval(() => ({ code: document.querySelector('textarea.settings-code[readonly]').value, focus: document.activeElement.classList.contains('settings-copy') }));
    ok(plain.code === '' && !plain.focus, say('Settings opened by its own button begins at the top, as ever'));
    await t.clickSel('.settings-close');
    // held sideways there is room for a few lines: what is said of the code stands over its button, not above the edge (the focus alone scrolls to the button)
    await p.send('Emulation.setDeviceMetricsOverride', { width: 740, height: 340, deviceScaleFactor: 1, mobile: true });
    await sleep(600);
    await p.eval(weekStage);
    await t.waitFor(weekTold, 3000);
    await sleep(400);
    const button = await p.eval(() => { const r = document.querySelector('.toast:not(.is-out) .toast-action')?.getBoundingClientRect(); return r && { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    if (button) await touch(button.x, button.y);
    const low = button && await t.waitFor(() => !document.querySelector('.settings').hidden, 4000) && await sleep(300).then(() => p.eval(() => {
      const box = document.querySelector('.settings-body').getBoundingClientRect(); const copy = document.querySelector('.settings-copy');
      return [copy.closest('section').querySelector('h3'), document.querySelector('.settings-forgets'), copy].map((e) => { const r = e.getBoundingClientRect(); return r.top >= box.top && r.bottom <= box.bottom; });
    }));
    ok(low && low.every(Boolean), say(`on a phone held sideways the code's heading and what is said of it are in sight with the button (${JSON.stringify(low)})`));
    await t.clickSel('.settings-close');
    // the narrowest phones: the button under the words, not a word a line beside it
    await p.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 1, mobile: true });
    await sleep(600);
    await p.eval(weekStage);
    await t.waitFor(weekTold, 3000);
    await sleep(400);
    const slim = await p.eval(() => { const e = document.querySelector('.toast:not(.is-out)'); if (!e) return null; const [words, b, x] = ['.toast-message', '.toast-action', '.toast-close'].map((s) => e.querySelector(s).getBoundingClientRect()); return { under: b.top >= words.bottom, words: Math.round(words.width), of: Math.round(e.clientWidth), button: Math.round(b.width), closeAbove: x.bottom <= b.top }; });
    ok(slim && slim.under && slim.closeAbove && slim.words > slim.of * 0.75, say(`on a phone 320 px wide its button stands under the words (${JSON.stringify(slim)})`));
    ok(t.unexpected().length === 0, say(`no unexpected console errors${t.unexpected().length ? `: ${t.unexpected()[0]}` : ''}`));
  } finally {
    allErrors.push(...t.unexpected());
    await p.close();
  }
}

async function defeat(open, BASE, ok, sleep, allErrors) {
  const url = `${BASE}/index.html?dev=1&seed=7`;
  const t = await begin(open, url, { width: 390, height: 844, mobile: true }, sleep);
  const p = t.page;
  const say = (s) => `panels defeat: ${s}`;
  // what the page has to say, worked out from its state: the chance on the card with nobody but the Captain left to lead, and `share` of it in words
  const odds = (id, share) => p.eval(async ([base, i, part]) => {
    const [P, W] = await Promise.all(['meta/progression.js', 'app/chanceWords.js'].map((f) => import(`${base}/game/${f}`)));
    return W.chanceWords(P.difficulty(window.__hd.state, window.__hd.world, i, { commander: null }).winChance * part);
  }, [BASE, id, share]);
  const said = (sel) => p.eval((s) => {
    const e = [...document.querySelectorAll(s)].find((x) => x.getClientRects().length); if (!e) return null;
    const r = e.getBoundingClientRect(); const box = e.closest('.region-card, .results-card'); const buttons = [...box.querySelectorAll('.btn')].filter((b) => b.getClientRects().length).map((b) => b.getBoundingClientRect());
    return { text: e.textContent, whole: e.scrollWidth <= e.clientWidth + 1 && r.left >= 0 && r.right <= innerWidth, inView: buttons.every((b) => b.bottom <= innerHeight && b.top >= 0) && buttons.length > 0 };
  }, sel);
  const card = async (id) => { await p.eval((i) => { window.__hd.selectRegion(null); window.__hd.selectRegion(i); }, id); await sleep(600); return said('.region-card .matchup-beat-you'); };
  /** From the first moment of the battle to its defeat card. */
  const lose = async () => {
    if (!await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live' && !window.__hd.battle?.result, 15000)) return null;
    await p.eval(() => window.__hd.loseBattle());
    await t.waitFor(() => !!document.querySelector('.results-card')?.getClientRects().length, 15000);
    await sleep(700);
    return said('.results-again');
  };
  try {
    ok(await t.enter(), say('the game starts'));
    const id = await p.eval(async (base) => {
      const hd = window.__hd;
      Object.assign(hd.state.settings, { hints: false, leaderVoices: false });
      hd.conquerRegions(4);
      hd.state.stats.battlesWon = 4;
      const P = await import(`${base}/game/meta/progression.js`);
      const off = (i) => { const d = P.difficulty(hd.state, hd.world, i, { commander: null }); return d.surrender ? 9 : Math.abs(d.winChance - 0.6); };
      const best = () => P.attackableFrontier(hd.state, hd.world).sort((a, b) => off(a) - off(b))[0];
      for (let k = 0; k < 30 && off(best()) > 0.12; k++) for (const u of ['recruitment', 'steel']) hd.state.upgrades[u] = (hd.state.upgrades[u] || 0) + 1;
      return best(); // (a fight, with a chance that has room for words under it)
    }, BASE);
    await sleep(1200);
    ok(await card(id) === null, say('a region nobody lost to says nothing of a defeat'));
    await t.clickSel('.region-card .btn', 'Attack');
    const first = await lose();
    const { weight, fade, tellBelow } = INTEL.defeat;
    const once = `Chance to win the same way again: ${await odds(id, 1 / (1 + weight))}`;
    ok(first && first.text === once && first.whole && first.inView, say(`lost: the defeat card says "${first && first.text}" (want "${once}", its General resting), whole, over both buttons`));
    await t.clickSel('.results-action', 'Retry');
    const second = await lose();
    const twice = await odds(id, 1 / (1 + 2 * weight));
    ok(second && second.text === `Chance to win the same way again: ${twice}`, say(`lost again: "${second && second.text}" (want ${twice})`));
    await t.clickSel('.results-action', 'Back to Map');
    await t.waitFor(() => window.__hd.scene === 'world', 10000);
    await sleep(900);
    const line = `It beat you. The same way again: ${twice}`;
    const onMap = await card(id);
    ok(onMap && onMap.text === line && onMap.whole && onMap.inView, say(`the region's card says "${onMap && onMap.text}" (want "${line}"), whole, its buttons in view`));
    await p.eval(() => window.__hd.save?.());
    await p.goto(url);
    ok(await t.enter(), say('opened again'));
    await sleep(900);
    const later = await card(id);
    ok(later && later.text === line, say(`and still does after a reload: "${later && later.text}"`));
    // the army grows, a level at a time: the odds only ever rise, and the line goes at the growth the law gives for two defeats, or a little later: the first had its General, and so a stronger army
    const grown = [];
    for (let i = 0; i < 12; i += 1) {
      const now = await card(id);
      grown.push(await p.eval(async ([base, r, text]) => {
        const hd = window.__hd;
        const P = await import(`${base}/game/meta/progression.js`);
        const G = await import(`${base}/game/meta/generals.js`);
        const d = P.difficulty(hd.state, hd.world, r, { commander: G.bestFreeGeneral(hd.state, hd.world, r, Date.now())?.id ?? null });
        const growth = d.power / hd.state.intel[r].beatenAt.at(-1);
        for (const k of ['steel', 'armour']) hd.state.upgrades[k] = (hd.state.upgrades[k] || 0) + 1;
        return { growth: +growth.toFixed(2), text };
      }, [BASE, id, now && now.text]));
      if (!now) break;
    }
    const gone = grown.at(-1);
    const before = grown.at(-2);
    const due = 1 + (2 * weight / (1 / tellBelow - 1) - 1) / fade;
    ok(gone.text === null && gone.growth >= due - 0.01 && before.growth < due + 0.15 && new Set(grown.map((g) => g.text)).size >= 3, say(`it goes as the army grows (due at x${due.toFixed(2)}): ${grown.map((g) => `x${g.growth} ${g.text ? g.text.split(': ')[1] : 'nothing'}`).join(', ')}`));
    ok(t.unexpected().length === 0, say(`no unexpected console errors${t.unexpected().length ? `: ${t.unexpected()[0]}` : ''}`));
  } finally {
    allErrors.push(...t.unexpected());
    await p.close();
  }
}

/** "Lead a smaller army" (PLAN-PHASE27 27E), played on a phone: the switch, the card that follows it, the battle it begins, the defeat card, and the whole army then. */
async function smaller(open, BASE, ok, sleep, allErrors) {
  const t = await begin(open, `${BASE}/index.html?dev=1&seed=31`, { width: 390, height: 844, mobile: true }, sleep);
  const p = t.page;
  const say = (s) => `panels smaller: ${s}`;
  const card = () => p.eval(() => {
    const el = document.querySelector('.region-card'), b = el.querySelector('.matchup-smaller');
    return { on: b.getClientRects().length ? b.getAttribute('aria-pressed') : null, high: Math.round(b.getBoundingClientRect().height), chip: el.querySelector('.matchup-chip').textContent, sub: b.querySelector('.matchup-smaller-sub').textContent,
      win: el.querySelector('.matchup-win').textContent, bounty: (el.innerText.match(/Bounty ([\d.]+[KMB]?) gold/) || [])[1], quick: !!el.querySelector('.region-card-quick')?.getClientRects().length };
  });
  try {
    ok(await t.enter(), say('the game starts'));
    const ids = await p.eval(async (base) => {
      const hd = window.__hd, s = hd.state;
      Object.assign(s.settings, { hints: false, leaderVoices: false });
      hd.conquerRegions(6);
      Object.assign(s.stats, { battlesWon: 5, yielded: 2, yieldedAtWin: 5 });
      Object.assign(s.upgrades, { recruitment: 22, steel: 22, armour: 20, muster: 16, logistics: 8, rally: 8, firestorm: 8 });
      const { frontier, smallerArmy, attackable } = await import(`${base}/game/meta/progression.js`);
      const can = frontier(s, hd.world).filter((i) => attackable(s, hd.world, i));
      return { yes: can.find((i) => smallerArmy(s, hd.world, i)), no: can.find((i) => !smallerArmy(s, hd.world, i)) };
    }, BASE);
    await sleep(1500);
    await p.eval((i) => window.__hd.selectRegion(i), ids.no);
    await sleep(500);
    ok((await card()).on === null, say('a region that is no such easy prey has no switch'));
    await p.eval((i) => window.__hd.selectRegion(i), ids.yes);
    await sleep(500);
    const off = await card();
    ok(off.on === 'false' && off.chip === 'Easy' && /bounty doubled/.test(off.sub) && off.high >= 44, say(`the switch says what it brings: ${JSON.stringify(off)}`));
    await t.clickSel('.matchup-smaller');
    await sleep(400);
    const on = await card();
    ok(on.on === 'true' && on.chip === 'Fair' && /Fair odds: bounty doubled/.test(on.win) && on.bounty !== off.bounty && !on.quick, say(`switched on the card tells that fight: ${JSON.stringify(on)}`));
    await p.eval((i) => window.__hd.selectRegion(i), ids.no);
    await sleep(300);
    await p.eval((i) => window.__hd.selectRegion(i), ids.yes);
    await sleep(500);
    ok((await card()).on === 'false', say('another card looked at: it is off again'));
    await t.clickSel('.matchup-smaller');
    await sleep(400);
    await t.clickSel('.region-card-action');
    ok(await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 20000), say('Attack begins it'));
    const run = () => p.eval(() => { const r = window.__hd.state.battles[0]; return { share: r.share ?? null, label: r.labelAtAttack, camp: Math.round(r.battle.player.campTroops) }; });
    const small = await run();
    ok(small.share > 0 && small.share < 1 && small.label === 'Fair', say(`with a part of the army: ${JSON.stringify(small)}`));
    await p.eval(() => window.__hd.loseBattle());
    await t.waitFor(() => !!document.querySelector('.results-card')?.getClientRects().length, 8000);
    await sleep(900);
    const lost = await p.eval(() => document.querySelector('.results-card').innerText.replace(/\s+/g, ' '));
    ok(/With your whole army: almost certain/.test(lost), say(`lost, the card says what all of them could do: "${lost}"`));
    await t.clickSel('.results-action', 'Whole army');
    await t.waitFor(() => window.__hd.battlePhase === 'live' && window.__hd.state.battles.length === 1, 10000);
    await sleep(500);
    const all = await run();
    ok(all.share === null && all.label === 'Easy' && all.camp > small.camp, say(`and brings them: ${JSON.stringify(all)}`));
  } finally {
    allErrors.push(...t.unexpected());
    await p.close();
  }
}

async function calloff(open, BASE, ok, sleep, allErrors) {
  const t = await begin(open, `${BASE}/index.html?dev=1&seed=7`, { width: 390, height: 844, mobile: true }, sleep);
  const p = t.page;
  const say = (s) => `panels calloff: ${s}`;
  const realm = () => p.eval(() => {
    const s = window.__hd.state;
    return JSON.stringify({ lost: s.stats.battlesLost, streak: s.streak.count, wounded: s.generals.roster.filter((g) => g.woundedUntil > 0).length, unrest: s.unrest.target, thin: !!s.unrest.thin[s.unrest.target], beat: Object.keys(s.intel || {}).filter((k) => s.intel[k].beatenAt) });
  });
  const retreat = async () => {
    await t.clickSel('.battle-retreat');
    await t.waitFor(() => !!document.querySelector('.modal-actions .btn-danger'), 5000);
    const asks = await p.eval(() => [document.querySelector('.modal-panel')?.querySelector('h2, .modal-title')?.textContent, document.querySelector('.modal-actions .btn-danger')?.textContent]);
    await sleep(500);
    await t.clickSel('.modal-actions .btn-danger');
    return asks;
  };
  const live = () => t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 20000);
  try {
    ok(await t.enter(), say('the game starts'));
    const id = await p.eval(async (base) => {
      const hd = window.__hd;
      Object.assign(hd.state.settings, { hints: false, leaderVoices: false });
      hd.conquerRegions(7); // (nothing easy is left at the border: one easy neighbour ends any Unrest)
      hd.state.stats.battlesWon = 8;
      const { attackableFrontier, difficulty } = await import(`${base}/game/meta/progression.js`);
      const region = attackableFrontier(hd.state, hd.world).sort((a, b) => difficulty(hd.state, hd.world, a).winChance - difficulty(hd.state, hd.world, b).winChance)[0]; // (one that is easy already is in no Unrest)
      hd.state.unrest = { idleSec: 400, target: region, thin: { [region]: 0.2 }, toasted: true };
      return region;
    }, BASE);
    await sleep(900);
    const before = await realm();
    await p.eval((i) => window.__hd.startBattle(i), id);
    ok(await live(), say('a battle in a region that is in Unrest'));
    const during = JSON.parse(await realm()).unrest;
    await sleep(1500);
    const asks = await retreat();
    ok(await t.waitFor(() => window.__hd.scene === 'world' && window.__hd.state.battles.length === 0, 8000) && /^Call the attack off/.test(asks[0] || ''), say(`nobody has marched: "${asks.join('" / "')}", and back on the map`));
    await sleep(700);
    const after = await realm();
    ok(after === before && during === null, say(`it cost nothing, and the region goes on thinning (${after}, in between ${during})`));
    await p.eval((i) => window.__hd.startBattle(i), id);
    await live();
    await p.eval(async (base) => {
      const { issue, canRoute } = await import(`${base}/game/battle/sim.js`);
      const b = window.__hd.battle;
      const camp = b.sites.find((s) => s.type === 'camp');
      issue(b, { type: 'send', owner: 0, from: [camp.id], to: b.sites.find((s) => s.owner !== 0 && canRoute(b, 0, camp.id, s.id)).id, fraction: 0.5 });
    }, BASE);
    await sleep(900);
    const asksNow = await retreat();
    ok(await t.waitFor(() => !!document.querySelector('.results-card')?.getClientRects().length, 8000), say('a squad has marched: the same button ends in a defeat card'));
    const fought = JSON.parse(await realm());
    ok(!/^Call/.test(asksNow[0] || '') && fought.lost === JSON.parse(before).lost + 1 && fought.unrest === null, say(`and it asks "${asksNow.join('" / "')}"; battles lost ${fought.lost}, the region calm`));
    await sleep(700);
    await t.clickSel('.results-action', 'Back to Map');
    await t.waitFor(() => window.__hd.scene === 'world', 10000);
    // a region lost: twice the troops against it, every power used
    await p.eval(() => { window.__hd.conquerRegions(7); });
    await sleep(1500);
    for (const led of [false, true]) {
      const own = await p.eval(() => { const hd = window.__hd; const r = hd.world.regions.filter((x) => hd.state.owner[x.id] === 0 && x.neighbors.some((n) => hd.state.owner[n] > 1)).at(-1); if (r) hd.raid(r.id, { sec: 1 }); return r ? r.id : null; });
      ok(own !== null && await t.waitFor(() => window.__hd.battles.list().some((b) => b.kind === 'defense'), 25000), say(`a war band comes${led ? ', and a General leads the defense' : ''}`));
      await p.eval((lead) => { const hd = window.__hd; const run = hd.battles.list().find((b) => b.kind === 'defense'); run.commander = lead ? hd.state.generals.roster[0].id : null; hd.services.switchToBattle(run.id); }, led);
      await live();
      await sleep(900);
      await p.eval(() => { const b = window.__hd.battle; for (const k of Object.keys(b.cooldowns)) b.cooldowns[k] = b.t + 5; const mine = b.arena.sites.filter((s) => s.owner === 0).reduce((n, s) => n + s.troops, 0); b.arena.sites.find((s) => s.owner !== 0).troops += mine * 2; window.__hd.loseBattle(); });
      await t.waitFor(() => !!document.querySelector('.results-card')?.getClientRects().length, 15000);
      await sleep(700);
      const words = await p.eval(() => document.querySelector('.results-card').textContent);
      const why = (words.match(/They were more: .*? troops against your .*?\. Fortifications[^.]*\./) || [''])[0];
      ok(why !== '' && /General would lead/.test(why) === !led, say(`lost${led ? ' under a General' : ''}: "${why || words.slice(0, 160)}"`));
      await t.clickSel('.results-action', 'Back to Map');
      await t.waitFor(() => window.__hd.scene === 'world', 10000);
      await sleep(900);
    }
    ok(t.unexpected().length === 0, say(`no unexpected console errors${t.unexpected().length ? `: ${t.unexpected()[0]}` : ''}`));
  } finally {
    allErrors.push(...t.unexpected());
    await p.close();
  }
}

async function hints(open, BASE, ok, sleep, allErrors) {
  const t = await begin(open, `${BASE}/index.html?dev=1&seed=7`, { width: 390, height: 844, mobile: true }, sleep);
  const p = t.page;
  const say = (s) => `panels hints: ${s}`;
  const words = () => { const c = document.querySelector('.coach'); return c.hidden ? '' : c.querySelector('.coach-text').textContent; };
  const says = (start, ms) => t.waitFor((w) => { const c = document.querySelector('.coach'); return !c.hidden && c.querySelector('.coach-text').textContent.startsWith(w); }, ms, start);
  const tap = async (at) => { for (const [type, touchPoints] of [['touchStart', [at]], ['touchEnd', []]]) { await p.send('Input.dispatchTouchEvent', { type, touchPoints }); await sleep(60); } };
  try {
    ok(await t.enter(), say('the game starts'));
    // six regions, and two lessons left: Works, whose turn it is among the new systems, and the war band's (an older game has two of these)
    await p.eval(() => { const hd = window.__hd; hd.state.settings.hints = false; hd.state.settings.leaderVoices = false; hd.conquerRegions(6); hd.grantGold(9000); });
    await sleep(3000);
    const id = await p.eval(async () => {
      const hd = window.__hd; const { TUTORIAL_STEPS } = await import(new URL('game/scenes/timing.js', document.baseURI).href);
      for (const b of document.querySelectorAll('.toasts .toast-close')) b.click();
      hd.services.pacer.introduce('works');
      hd.state.tutorial = { seen: Object.fromEntries(TUTORIAL_STEPS.filter((s) => !['M3', 'F1', 'F2'].includes(s.id)).map((s) => [s.id, true])), done: false };
      window.__HD_TEST_NO_PACING = false;
      const works = hd.hintFacts().worksRegion;
      hd.state.settings.hints = true;
      hd.selectRegion(works); // (somebody is busy with the map until now)
      await new Promise((r) => setTimeout(r, 400));
      hd.selectRegion(null);
      return works;
    });
    const early = await says('Build Works', 4500);
    ok(!early && await says('Build Works', 6000), say(`"Build Works in your regions" waits for a quiet map${early ? '; it did not' : ''}`));
    await tap(await p.eval((i) => window.__hd.regionScreenPos(i), id));
    const build = await says('Tap Build', 4000);
    ok(build, say(`the region it points at, opened by a tap: it says "Tap Build" (it says "${await p.eval(words)}")`));
    await sleep(500);
    const at = await p.eval(() => { const r = document.querySelector('.works-panel:not(.is-forts) .works-slot[data-state="empty"] .works-build').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await tap(at);
    ok(await says('Pick Barracks', 4000), say(`Build, tapped: it says "Pick Barracks" (it says "${await p.eval(words)}")`));
    await p.eval(() => { const hd = window.__hd; hd.selectRegion(hd.world.regions.find((r) => hd.state.owner[r.id] !== 0 && r.neighbors.some((n) => hd.state.owner[n] === 0)).id); });
    await sleep(1500);
    const bare = [await p.eval(words)];
    bare.push(await p.eval(async () => { window.__HD_TEST_NO_PACING = true; await new Promise((r) => setTimeout(r, 600)); const now = window.__hd.services.tutorial.current; window.__HD_TEST_NO_PACING = false; return now ? now.id : ''; }));
    ok(!bare.some(Boolean), say(`a rival's card has the screen for itself, under the switch that skips the waits as well (${JSON.stringify(bare)})`));
    // the Festival's words on its card are few: the region's name and whose it is stay in sight
    const feast = await p.eval(async (base) => {
      const hd = window.__hd; const wait = async (is) => { for (let i = 0; i < 40 && !is(); i += 1) await new Promise((r) => setTimeout(r, 100)); return is(); };
      const { earnRenown } = await import(`${base}/game/meta/renownState.js`);
      const { seen } = hd.state.tutorial; const says = (w) => () => { const c = document.querySelector('.coach'); return !c.hidden && c.querySelector('.coach-text').textContent.startsWith(w); };
      earnRenown(hd.state, 20, 'deed'); hd.state.tutorial.seen = { ...Object.fromEntries(Object.keys(seen).map((k) => [k, true])), M3: true, F1: true, F2: true, R1: false }; window.__HD_TEST_NO_PACING = true;
      hd.selectRegion(null); await wait(() => hd.services.tutorial.current?.id === 'R1' && hd.hintFacts().festivalRegion >= 0);
      hd.selectRegion(hd.hintFacts().festivalRegion); const there = await wait(says('Tap Festival')); await new Promise((r) => setTimeout(r, 300));
      const b = document.querySelector('.coach-bubble').getBoundingClientRect(); const over = ['.region-card-name', '.region-card .owner-chip'].filter((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return !r || (Math.min(r.right, b.right) > Math.max(r.left, b.left) && Math.min(r.bottom, b.bottom) > Math.max(r.top, b.top)); });
      hd.state.tutorial.seen = seen; window.__HD_TEST_NO_PACING = false;
      return { there, over };
    }, BASE);
    ok(feast.there && !feast.over.length, say(`the Festival's words on its card leave the region's name and whose it is in sight (${JSON.stringify(feast)})`));
    // the lesson has its turn again once its region is in view, and nobody follows it: a war band comes
    await p.eval(async () => { const hd = window.__hd; hd.selectRegion(null); await new Promise((r) => setTimeout(r, 900)); const at = hd.regionScreenPos(hd.hintFacts().worksRegion); hd.camera.panBy(innerWidth / 2 - at.x, innerHeight / 2 - at.y); });
    const back = await says('Build Works', 9000);
    await p.eval(() => window.__hd.raid(null, { sec: 90 }));
    ok(back && await says('A war band is coming!', 6000), say(`a war band's hint does not wait behind it (it says "${await p.eval(words)}")`));
    // and the player looks at another part of the map: the lesson's region is not on the screen, and what is due there has its turn (18L)
    const gone = await p.eval(async () => {
      const hd = window.__hd; const { camera } = hd; const works = hd.hintFacts().worksRegion; const until = async (is) => { for (let i = 0; i < 50 && !is(); i += 1) await new Promise((r) => setTimeout(r, 100)); return is(); };
      hd.state.tutorial.seen.F1 = true; hd.state.tutorial.seen.F2 = true;
      const lesson = await until(() => hd.services.tutorial.current?.id === 'M3');
      delete hd.state.tutorial.seen.J1; hd.state.stats.playSec += 152;
      await new Promise((r) => setTimeout(r, 600));
      const waits = hd.services.tutorial.current?.id === 'M3';
      const at = hd.regionScreenPos(works); camera.panBy(at.x < innerWidth / 2 ? -innerWidth : innerWidth, 0);
      await new Promise((r) => setTimeout(r, 300));
      const now = hd.regionScreenPos(works);
      return { lesson, waits, away: now.x < 0 || now.x > innerWidth };
    });
    ok(gone.lesson && gone.waits && gone.away && await says('New: Challenges', 4000), say(`its region out of view, it gives its turn to the next lesson (it says "${await p.eval(words)}"; ${JSON.stringify(gone)})`));
    ok(t.unexpected().length === 0, say(`no unexpected console errors${t.unexpected().length ? `: ${t.unexpected()[0]}` : ''}`));
  } finally {
    allErrors.push(...t.unexpected());
    await p.close();
  }
}

async function lessons(open, BASE, ok, sleep, allErrors) {
  const url = `${BASE}/index.html?dev=1&seed=7`;
  const words = () => { const c = document.querySelector('.coach'); return c.hidden ? '' : c.querySelector('.coach-text').textContent; };
  const says = (t, start, ms) => t.waitFor((w) => { const c = document.querySelector('.coach'); return !c.hidden && c.querySelector('.coach-text').textContent.startsWith(w); }, ms, start);
  const quiet = (t, ms) => t.waitFor(() => document.querySelector('.coach').hidden, ms);
  /** A few regions, the player's own pace, and only these steps left to teach, some with a part of their time gone. */
  const stage = (t, left, sec) => t.page.eval(async ([ids, gone]) => {
    const { TUTORIAL_STEPS } = await import(new URL('game/scenes/timing.js', document.baseURI).href);
    for (const b of document.querySelectorAll('.toasts .toast-close')) b.click();
    window.__hd.state.tutorial = { seen: Object.fromEntries(TUTORIAL_STEPS.filter((s) => !ids.includes(s.id)).map((s) => [s.id, true])), done: false, sec: gone };
    window.__HD_TEST_NO_PACING = false;
  }, [left, sec]);
  const begun = async (t, regions) => {
    const there = await t.enter();
    await t.page.eval((n) => { const hd = window.__hd; hd.hideDev(true); hd.state.settings.hints = false; hd.state.settings.leaderVoices = false; hd.conquerRegions(n); hd.state.stats.battlesWon = 3; }, regions);
    await sleep(3000);
    return there;
  };

  const battles = async () => {
    const t = await begin(open, url, { width: 390, height: 844, mobile: true }, sleep);
    const p = t.page;
    const say = (s) => `panels lessons: ${s}`;
    const attack = async () => { await p.eval(() => { const hd = window.__hd; hd.startBattle(hd.challengeNext()); }); return t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 15000); };
    try {
      ok(await begun(t, 6), say('the game starts')); // (six: a war band needs a rival on the border)
      await stage(t, ['B2', 'C3'], { B2: 23 });
      await p.eval(() => { window.__hd.state.settings.hints = true; });
      ok(await attack() && await says(t, 'Choose how much to send', 5000), say('a battle that is not the first: how much to send'));
      const from = Date.now();
      const left = await quiet(t, 6000);
      let other = '';
      while (left && !other && Date.now() - from < 13000) { await sleep(400); other = await p.eval(words); }
      ok(left && !other, say(`left alone it leaves the battle to the player, and no other lesson takes its place${left ? other && ` ("${other}")` : `: still there after 6 s, with 2 of its 25 s left ("${await p.eval(words)}")`}`));
      await p.eval(() => window.__hd.winBattle());
      ok(await t.waitFor(() => [...document.querySelectorAll('.results-action')].some((b) => b.getClientRects().length && !b.disabled), 20000), say('the battle is won'));
      await sleep(900);
      await t.clickSel('.results-action');
      await t.waitFor(() => window.__hd.scene === 'world', 15000);
      await sleep(800);
      ok(await attack() && await says(t, 'Tap pause to stop the battle', 14000), say(`the next battle brings the next control (it says "${await p.eval(words)}")`));
      // Rally has two steps: its time stands still while it waits for its target
      await stage(t, ['B5'], { B5: 5 });
      await p.eval(() => window.__hd.services.battles.setSpeed(3));
      const rally = await says(t, 'Rally: every settlement', 12000);
      await t.clickSel('.power-btn');
      const aims = await says(t, 'Now pick where everyone goes', 3000);
      await p.eval(() => { window.__hd.state.tutorial.sec.B5 = 24.5; });
      await sleep(2500);
      const still = await p.eval(words);
      await t.clickSel('.power-btn'); // (put away again)
      const gone = await t.waitFor(() => { const c = document.querySelector('.coach'); return c.hidden || !/^(Now pick|Rally: )/.test(c.querySelector('.coach-text').textContent); }, 4000); // ("Stuck?" may come next: a slow engine needs a minute of the battle to get here)
      ok(rally && aims && /^Now pick/.test(still) && gone, say(`Rally's words stay while it waits for its target, and end like any other's when it does not ("${still}")`));
      // a war band is explained once: read in the battle, it is not told again on the map while that war band is still coming (18M)
      await p.eval(() => window.__hd.services.battles.setSpeed(1));
      await stage(t, ['F1', 'F2'], { F1: 9, F2: 9 });
      await p.eval(() => window.__hd.raid(null, { sec: 90 }));
      const told = await says(t, 'A war band is coming!', 5000);
      const over = await t.waitFor(() => { const c = document.querySelector('.coach'); return c.hidden || !/^A war band/.test(c.querySelector('.coach-text').textContent); }, 6000); // ("Stuck?" may come next, as above)
      ok(told && over && await p.eval(() => window.__hd.battlePhase === 'live'), say(`a war band comes during a battle: its hint says so there, and ends (it says "${await p.eval(words)}")`));
      await t.clickSel('.battle-map');
      const map = await t.waitFor(() => window.__hd.scene === 'world' && !!document.querySelector('.toast .toast-action'), 8000);
      let again = '';
      for (let i = 0; map && !again && i < 15; i += 1) { await sleep(300); again = await p.eval(words); }
      ok(map && !again && await p.eval(() => window.__hd.state.frontier.incoming.length === 1), say(`back on the map the war band is still coming, and the hint is not told a second time ("${again}")`));
      ok(t.unexpected().length === 0, say(`no unexpected console errors${t.unexpected().length ? `: ${t.unexpected()[0]}` : ''}`));
    } finally {
      allErrors.push(...t.unexpected());
      await p.close();
    }
  };

  const away = async () => {
    const t = await begin(open, url, { width: 1280, height: 720 }, sleep);
    const p = t.page;
    const say = (s) => `panels lessons, nobody there: ${s}`;
    const read = () => !!window.__hd.state.tutorial.seen.V1;
    try {
      ok(await begun(t, 6), say('the game starts'));
      await p.eval(async () => { const hd = window.__hd; const { frontier } = await import(new URL('game/meta/progression.js', document.baseURI).href); for (let k = 0; k < 12 && !frontier(hd.state, hd.world).some((i) => hd.world.regions[i].type || hd.world.regions[i].twist); k++) hd.conquerRegions(1); }); // (the hint needs such a region at the border)
      await stage(t, ['V1'], { V1: 7 });
      await sleep(18500); // (the last press was the title's: 20 s ago somebody is no longer there)
      await p.eval(() => { const hd = window.__hd; hd.services.pacer.introduce('variety'); hd.state.settings.hints = true; });
      const came = await says(t, 'Some regions hold a treasure', 12000);
      await sleep(11000);
      ok(came && await says(t, 'Some regions hold a treasure', 100) && !await p.eval(read), say(`a hint waits on a map that nobody touches, however long (it says "${await p.eval(words)}")`));
      await p.mouse('mouseMoved', 700, 600, 'none', 0);
      ok(await t.waitFor(read, 12000) && await quiet(t, 4000), say('the mouse moves: its last 3 s run, and it has been read'));
      ok(t.unexpected().length === 0, say(`no unexpected console errors${t.unexpected().length ? `: ${t.unexpected()[0]}` : ''}`));
    } finally {
      allErrors.push(...t.unexpected());
      await p.close();
    }
  };

  /** The War Camp has fallen and the enemy has no road to what is left (PLAN-PHASE24 24G): nothing would happen by itself, and nobody said so. */
  const last = async () => {
    const t = await begin(open, url, { width: 390, height: 844, mobile: true }, sleep);
    const p = t.page;
    const say = (s) => `panels lessons, the last settlement: ${s}`;
    try {
      ok(await begun(t, 9), say('the game starts'));
      await stage(t, ['V7'], {});
      const id = await p.eval(async () => { // a region with a settlement of the player's own on its border that the enemy has no road to
        const from = (m) => import(new URL(`game/${m}`, document.baseURI).href);
        const [A, P, S, R] = await Promise.all(['battle/arena.js', 'meta/progression.js', 'battle/sim.js', 'battle/routing.js'].map(from));
        const { state, world } = window.__hd;
        // the camp falls, and every settlement the enemy then has a road to
        window.__fall = (b) => {
          const foe = b.arena.enemyFaction;
          for (const x of b.sites) if (x.type === 'camp') x.owner = foe;
          for (let more = true; more;) { const x = b.sites.find((o) => o.owner === 0 && b.sites.some((f) => f.owner !== 0 && R.routeFor(b, f.owner, f.id, o.id))); more = !!x; if (x) x.owner = foe; }
          return R.holdout(b);
        };
        for (const i of P.attackableFrontier(state, world)) {
          const [me, foe] = [P.playerBattleStats(state, world, i, {}), P.enemyBattleStats(world, state, i)];
          const b = S.createBattle(A.buildArena(world, state.owner, i, me, foe, {}), me, foe);
          if (window.__fall(b)) return i;
        }
        return null;
      });
      await p.eval((i) => { const hd = window.__hd; hd.state.settings.hints = true; hd.startBattle(i); }, id);
      ok(id != null && await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 15000), say(`a battle at region ${id}`));
      await sleep(1500);
      const early = await p.eval(words);
      await p.eval(() => { window.__fall(window.__hd.battle); });
      const came = await says(t, 'Your War Camp has fallen', 5000);
      await sleep(400);
      const at = await p.eval(async () => {
        const { holdout } = await import(new URL('game/battle/routing.js', document.baseURI).href);
        const site = holdout(window.__hd.battle); const spot = window.__hd.siteInfo().find((x) => x.id === site.id);
        const box = (q) => { const r = document.querySelector(q).getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) }; };
        return { spot: { x: Math.round(spot.x), y: Math.round(spot.y) }, ring: box('.coach-ring'), words: box('.coach-bubble'), flag: box('.battle-retreat') };
      });
      if (process.env.PANELS_SHOT) await p.screenshot(process.env.PANELS_SHOT);
      const [{ x, y }, g, w] = [at.spot, at.ring, at.words];
      ok(!early && came && x > g.l && x < g.r && y > g.t && y < g.b, say(`the camp falls: the hint stands at what is left ("${await p.eval(words)}", ${JSON.stringify(at)})`));
      ok(w.l >= 0 && w.r <= 390 && w.t >= 0 && w.b <= 844 && (w.t >= at.flag.b || w.r <= at.flag.l), say('on the screen, and clear of the Retreat button it speaks of'));
      ok(await quiet(t, 16000), say('it has its time and goes'));
      ok(t.unexpected().length === 0, say(`no unexpected console errors${t.unexpected().length ? `: ${t.unexpected()[0]}` : ''}`));
    } finally {
      allErrors.push(...t.unexpected());
      await p.close();
    }
  };
  await Promise.all([battles(), away(), last()]);
}

export async function mapPanelChecks({ launch, BASE, ok, sleep, allErrors }) {
  console.log('\n== panels: the map\'s panels and presses, desktop and phone ==');
  const open = makeOpen(launch, sleep);
  const only = process.env.PANELS_ONLY ? process.env.PANELS_ONLY.split(',') : null;
  const wanted = (parts) => parts.filter((part) => !only || only.includes(part.name)).map((part) => part(open, BASE, ok, sleep, allErrors));
  await Promise.all(wanted([desktop, realm, phone]));
  await Promise.all(wanted([defeat, hints, calloff, smaller]));
  await Promise.all(wanted([lessons]));
}
