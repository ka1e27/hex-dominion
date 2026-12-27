// One real press on every control of every screen: which of them do nothing, and which effects are gone again by themselves a moment later?
//
//   npm start                                                  # in another terminal
//   node tools/pressall.mjs                                    # every screen on a desktop and a phone, about half an hour on four processors (--jobs=4)
//   node tools/pressall.mjs --only=raid,hub2 --device=phone    # some of them (--list names them all)
//   node tools/pressall.mjs --only=raid --all                  # with the first effect of every press
//   node tools/pressall.mjs --device=keys                      # without a mouse: each control takes the focus and gets Enter (Space, an arrow, a letter where that is its key)
//
// By hand, no part of the deploy: it asks no question it knows the answer to, it lists what a person should look at. It exists because the ✕ of a raid's notice
// did nothing for months (the countdown posted the notice again within a second, PLAN-PHASE17 17Y): every check that pressed it was content that it went.
//
// Each press starts from the same state of the screen. What changes by itself (clocks, gold, a battle's troops) is learned first and left out of the comparison.
//   NOTHING  0.28 s and 1.7 s after the press the page and the game's state are what they were (left out: a choice that was made already, such as a chosen tab,
//            and what the mouse has explained before the press)
//   UNDONE   something changed, and 1.7 s after the press it is back
//   STOPPED  the screen could not be set up, or the page failed
//   ERRORS   the page threw
// Exits with 1 when there is one of them.
if (!process.env.CHROME_PATH && process.platform === 'win32') process.env.CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const { launch } = await import('./cdp.js');
const flags = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=') || 'true']; }));
const BASE = flags.url || 'http://localhost:8080';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- in the page: what the screens are set up with (`k`) --------------------------------------------------------------------------------------
const KIT = () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn, ms = 15000) => { for (let t = 0; t < ms; t += 100) { if (fn()) return true; await wait(100); } return false; };
  const shown = (sel) => { const e = document.querySelector(sel); return !!e && !e.hidden && e.getClientRects().length > 0; };
  const get = (path) => import(new URL(`game/${path}`, document.baseURI).href);
  const press = (within, re) => { const b = [...document.querySelectorAll(`${within} button`)].find((x) => re.test(x.textContent)); if (b) b.click(); return !!b; };
  const hd = window.__hd;
  const own = () => hd.state.owner.flatMap((o, i) => (o === 0 ? [i] : []));
  /** The regions that can be attacked now, no capital. */
  const targets = async () => { const P = await get('meta/progression.js'); return P.frontier(hd.state, hd.world).filter((i) => P.attackable(hd.state, hd.world, i) && !hd.world.regions[i].isCapital); };
  const noRaids = () => { for (const r of hd.state.frontier.incoming.splice(0)) hd.services.ui.toasts.dismissId(`raid-${r.id}`); hd.state.frontier.cooldown = {}; };
  const renown = async (n) => (await get('meta/renownState.js')).earnRenown(hd.state, n, 'deed');
  const hub = async (tab) => { hd.challenge.openHub(); await until(() => document.querySelector('.ch-tab')); document.querySelectorAll('.ch-tab')[tab].click(); };
  const offer = async (kind) => { hd.services.ui.toasts.dismissId('world-event'); hd.offerEvent(kind); await wait(700); };
  const challenge = async () => { await hd.challenge.loadKit(); await hd.challenge.play('scenario', 'gatekeeper'); await until(() => hd.challenge.active && hd.scene === 'world'); await wait(1500); };
  const scroll = (sel, share) => { for (const e of document.querySelectorAll(`${sel} *`)) e.scrollTop = e.scrollHeight * share; };
  const ceremony = async (page) => {
    document.querySelector('.hud-btn[aria-label^="Realm"]').click(); await wait(300); press('.realm', /Found a Dynasty/); await wait(500);
    for (let p = 0; p < page; p++) { if (p === 2) document.querySelector('.edict-card')?.click(); document.querySelector('.ceremony-next')?.click(); await wait(200); }
    if (page === 2) document.querySelector('.edict-card')?.click();
  };
  const strong = (level, keys = ['steel', 'armour', 'muster', 'rally', 'firestorm', 'bulwark']) => { for (const u of keys) hd.state.upgrades[u] = level; };
  /** A battle at the frontier, held still (its gate), so that nothing but a press changes it. */
  const battle = async () => { hd.conquerRegions(6); strong(3); const id = (await targets())[0]; hd.selectRegion(id); hd.startBattle(id); await until(() => hd.battlePhase === 'live', 30000); for (const b of hd.battles.list()) hd.battles.setGate(b.id, () => true); };
  const over = async (how) => { await battle(); for (const b of hd.battles.list()) hd.battles.setGate(b.id, () => false); hd[how](); await until(() => shown('.results-card'), 30000); await wait(3500); };
  window.__kit = { wait, until, shown, get, press, own, targets, noRaids, renown, hub, offer, challenge, scroll, ceremony, strong, battle, over };
};

// ---- the screens -------------------------------------------------------------------------------------------------------------------------------
// prep: once a page; open: before every press (the game's state has been put back by then). `toasts`: the notices themselves are pressed (elsewhere they are
// closed first). `still`: what `prep` set up stays as it is (a battle, a result card): no state is put back. `card`: nor is a dialog closed, it is what is pressed.
// `title`: the title, with a realm saved.
const rich = async (hd) => { hd.conquerRegions(6); hd.grantGold(1e7); };
const offer = (kind) => ({ prep: rich, open: (hd, k, a) => k.offer(a), arg: kind, toasts: true });
const hub = (tab) => ({ prep: (hd) => hd.conquerRegions(4), open: (hd, k, a) => k.hub(a), arg: tab });
const council = (tab) => ({ prep: rich, open: (hd, k, a) => { hd.openCouncil(); document.querySelectorAll('.council-tab')[a].click(); }, arg: tab });
const founding = (page) => ({ prep: (hd) => hd.completeRealm(), open: (hd, k, a) => k.ceremony(a), arg: page });
const SCENES = {
  title: { title: true, prep: (hd) => { hd.conquerRegions(4); hd.services.autosave.save(); } },
  hud: { prep: (hd) => { hd.conquerRegions(9); hd.grantGold(1e7); hd.offerBoons(['engineers', 'hoard', 'oathkeeper']); } },
  chips: { prep: async (hd, k) => { hd.conquerRegions(6); hd.offerBoons(['engineers', 'hoard', 'oathkeeper']); hd.offerEvent('duel'); await k.wait(900); document.querySelector('.toast.is-event .toast-close').click(); hd.state.streak = { ...hd.state.streak, count: 4, lastAt: hd.state.frontier.activeSec }; } },
  unscouted: { prep: (hd) => { hd.conquerRegions(4); hd.grantGold(1e7); }, open: async (hd, k) => hd.selectRegion((await k.targets())[0]) },
  scouted: { prep: async (hd, k) => { hd.conquerRegions(4); hd.grantGold(1e7); const id = (await k.targets())[0]; hd.state.intel[id] = { ...hd.state.intel[id], scouted: true, sabotage: 0 }; }, open: async (hd, k) => hd.selectRegion((await k.targets())[0]) },
  easy: { prep: (hd, k) => { hd.conquerRegions(6); hd.grantGold(1e7); k.strong(12, ['recruitment', 'steel', 'armour', 'muster']); }, open: async (hd, k) => hd.selectRegion((await k.targets())[0]) },
  owned: { prep: async (hd, k) => { hd.conquerRegions(6); hd.grantGold(1e7); hd.advanceTenure(30); await k.renown(40); }, open: (hd, k) => hd.selectRegion(k.own()[1]) },
  built: { prep: (hd, k) => { hd.conquerRegions(6); hd.grantGold(1e7); const id = k.own()[1]; hd.state.works[id] = [{ type: 'stables', level: 2 }, { type: 'watchtower', level: 1 }]; hd.state.forts[id] = [{ type: 'tower', level: 2 }]; }, open: (hd, k) => hd.selectRegion(k.own()[1]) },
  capital: { prep: rich, open: async (hd, k) => { hd.selectRegion(hd.world.regions.find((r) => r.isCapital && hd.state.owner[r.id] !== 0).id); await k.wait(500); } },
  far: { prep: (hd) => { hd.conquerRegions(2); hd.revealMap(); }, open: async (hd, k) => { hd.selectRegion(hd.world.regions.reduce((a, r) => (r.tier > a.tier && !r.isCapital ? r : a)).id); await k.wait(500); } },
  threat: { prep: rich, open: async (hd, k) => { k.noRaids(); const r = hd.raid(null, { sec: 60 }); await k.wait(300); hd.selectRegion(r.toRegionId); await k.wait(500); } },
  occupied: { prep: async (hd, k) => { hd.conquerRegions(6); hd.grantGold(1e7); const F = await k.get('meta/frontier.js'); const r = F.borderingRivals(hd.state, hd.world)[0]; window.__occupied = r.pairs[0].to; F.occupy(hd.state, hd.world, window.__occupied, r.faction, Date.now()); }, open: async (hd, k) => { hd.selectRegion(window.__occupied); await k.wait(500); } },
  council0: council(0), council1: council(1), council2: council(2),
  generals: { prep: async (hd, k) => { hd.conquerRegions(9); hd.grantGold(1e7); await k.renown(60); const g = hd.state.generals.roster[0]; if (g) { g.level = 6; g.skills = [0]; g.woundedUntil = Date.now() + 6e5; } }, open: () => document.querySelector('.hud-generals').click() },
  realm: { prep: (hd) => { hd.conquerRegions(9); hd.grantGold(1e7); hd.offerBoons(['engineers', 'hoard', 'oathkeeper']); }, open: () => document.querySelector('.hud-btn[aria-label^="Realm"]').click() },
  chronicle: { prep: (hd) => { hd.conquerRegions(9); hd.grantGold(1e7); }, open: async (hd, k) => { document.querySelector('.hud-btn[aria-label^="Realm"]').click(); await k.wait(250); k.scroll('.realm', 1); await k.wait(150); } },
  regions: { prep: (hd) => { hd.conquerRegions(9); hd.grantGold(1e7); }, open: async (hd, k) => { document.querySelector('.hud-regions').click(); await k.wait(200); k.scroll('.regions', 0); } },
  settings: { prep: (hd) => hd.conquerRegions(4), open: (hd) => hd.openSettings() },
  settingsMid: { prep: (hd) => hd.conquerRegions(4), open: async (hd, k) => { hd.openSettings(); await k.wait(150); k.scroll('.settings', 1 / 2.4); await k.wait(150); } },
  settingsEnd: { prep: (hd) => hd.conquerRegions(4), open: async (hd, k) => { hd.openSettings(); await k.wait(150); k.scroll('.settings', 1); await k.wait(150); } },
  codex: { prep: (hd) => hd.conquerRegions(4), open: async (hd, k) => { document.querySelector('.codex-close')?.click(); hd.openSettings(); await k.wait(250); [...document.querySelectorAll('.settings button')].find((b) => /codex/i.test(b.textContent + b.className)).click(); await k.until(() => k.shown('.codex-close')); } },
  draft: { prep: async (hd, k) => { hd.conquerRegions(4); await k.renown(40); hd.offerBoons(['engineers', 'hoard', 'oathkeeper']); }, open: (hd) => hd.services.boons.openPending() },
  draftLast: { prep: async (hd, k) => { // two Boons are left, after an offer of three
    hd.conquerRegions(4); await k.renown(40); hd.offerBoons(['engineers', 'hoard', 'oathkeeper']); hd.services.boons.openPending(); await k.wait(300); document.querySelector('.boon-later').click();
    hd.grantBoons((await k.get('meta/boons.js')).allBoons().map((b) => b.id).filter((id) => id !== 'kingslayer' && id !== 'secondWind')); hd.offerBoons('battle');
  }, open: (hd) => hd.services.boons.openPending() },
  founding0: founding(0), founding1: founding(1), founding2: founding(2), founding3: founding(3),
  hub0: hub(0), hub1: hub(1), hub2: hub(2), hub3: hub(3),
  chMap: { prep: async (hd, k) => { hd.conquerRegions(3); await k.challenge(); } },
  chCard: { prep: async (hd, k) => { hd.conquerRegions(3); await k.challenge(); }, open: async (hd, k) => { hd.selectRegion(hd.challengeNext()); await k.wait(500); } },
  chResult: { still: true, card: true, prep: async (hd, k) => {
    hd.conquerRegions(3); await k.challenge();
    for (let n = 0; n < 24 && !k.shown('.chr'); n++) {
      const id = hd.challengeNext(); if (id == null) { await k.wait(600); continue; }
      hd.startBattle(id); await k.until(() => hd.scene === 'battle'); await k.wait(600); hd.winBattle(); await k.until(() => k.shown('.results-card'), 20000); await k.wait(700);
      k.press('.results-card', /Continue/); await k.until(() => hd.scene === 'world' || k.shown('.chr')); await k.wait(700);
    }
    if (!k.shown('.chr')) throw new Error('the challenge did not end');
  } },
  battle: { still: true, prep: (hd, k) => k.battle() },
  defense: { still: true, prep: async (hd, k) => { hd.conquerRegions(6); k.strong(3); k.noRaids(); hd.raid(null, { sec: 5 }); await k.wait(900); document.querySelector('.toast .toast-action').click(); await k.until(() => hd.scene === 'battle' && hd.battlePhase === 'live', 40000); for (const b of hd.battles.list()) hd.battles.setGate(b.id, () => true); } },
  victory: { still: true, prep: (hd, k) => k.over('winBattle') }, defeat: { still: true, prep: (hd, k) => k.over('loseBattle') },
  tray: { still: true, prep: async (hd, k) => {
    hd.conquerRegions(6); hd.grantGold(1e7);
    for (const id of (await k.targets()).slice(0, 2)) {
      hd.startBattle(id); await k.until(() => hd.battlePhase === 'live'); for (const b of hd.battles.list()) hd.battles.setGate(b.id, () => true);
      document.querySelector('.battle-topright button[aria-label^="Map"]').click(); await k.until(() => hd.scene === 'world'); await k.wait(500);
    }
  } },
  raid: { prep: rich, open: async (hd, k) => { k.noRaids(); hd.raid(null, { sec: 60 }); await k.wait(700); }, toasts: true },
  vendetta: { prep: rich, open: async (hd, k) => { k.noRaids(); hd.vendetta(undefined, { sec: 60 }); await k.wait(700); }, toasts: true },
  duel: offer('duel'), harvest: offer('harvest'), merchant: offer('merchant'), deserters: offer('deserters'), plague: offer('plague'),
};

// ---- in the page: what can be pressed, and what a press has changed ----------------------------------------------------------------------------------
const list = (toasts) => {
  const out = [];
  for (const e of document.querySelectorAll('button, [role="button"], [role="tab"], [role="switch"], [role="radio"], a[href], input, summary')) { // (a drop-down list opens a window of the browser's)
    if (e.closest('.devpanel') || (toasts ? !e.closest('.toasts') : e.closest('.toasts')) || e.disabled) continue;
    const r = e.getBoundingClientRect(); const x = r.left + r.width / 2; const y = r.top + r.height / 2;
    if (!(r.width > 0) || x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
    const hit = document.elementFromPoint(x, y);
    if (!hit || !(e === hit || e.contains(hit))) continue;
    const name = (e.getAttribute('aria-label') || e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    const first = String(e.className).trim().split(/\s+/)[0];
    const is = (a) => e.getAttribute(a) === 'true';
    const chosen = is('aria-selected') || (e.getAttribute('role') === 'radio' && is('aria-checked')) || (is('aria-pressed') && document.querySelectorAll(`.${first}[aria-pressed]`).length > 1);
    const told = is('aria-disabled') && !!e.querySelector('.settings-banner-rule'); // a banner still to be earned: what it takes is written on it
    out.push({ x, y, chosen: chosen || told, grey: is('aria-disabled'), key: `${e.tagName.toLowerCase()}.${first} "${name}"`, like: `${e.tagName}.${first}|${name.replace(/\d[\d.,:KMBs]*/g, '#')}` });
  }
  return out;
};
const HOOK = () => {
  const plain = (s) => String(s || '').replace(/\d[\d.,:]*/g, '#');
  const look = () => {
    const hd = window.__hd; const state = {}; const page = {};
    const walk = (o, p, d) => { if (o && typeof o === 'object' && d < 9) { const ks = Object.keys(o); if (!ks.length) state[p] = Array.isArray(o) ? '[]' : '{}'; for (const q of ks) walk(o[q], `${p}.${q}`, d + 1); } else state[p] = o; };
    walk(hd.state, 'state', 0);
    for (const e of document.querySelectorAll('body *')) {
      if (e.tagName === 'SCRIPT' || e.tagName === 'STYLE' || e.closest('.devpanel') || !e.getClientRects().length) continue;
      const words = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data.trim()).join(' ');
      const says = ['aria-pressed', 'aria-selected', 'aria-checked', 'aria-expanded', 'aria-label', 'data-state', 'data-page'].map((a) => e.getAttribute(a) || '');
      // numbers run on by themselves (a notice that comes back has counted down meanwhile): only what is chosen or typed is compared with its numbers
      const exact = says.slice(0, 3).includes('true') ? `${says[4]} ${e.textContent}` : '';
      const key = `<${e.tagName.toLowerCase()} ${typeof e.className === 'string' ? e.className : ''}> "${plain(words).slice(0, 60)}" ${says.map(plain).join('|')} ${'value' in e ? `${e.value}${e.checked ?? ''}` : ''} ${exact}`;
      page[key] = (page[key] || 0) + 1;
      if (e.scrollTop) state[`scroll ${e.tagName}.${e.className}`] = Math.round(e.scrollTop / 20);
    }
    const root = document.documentElement; const c = hd.camera || {}; const { input, ...data } = root.dataset; // (`input`: whether the last thing used was a key; the Escape that closes a dialog counts)
    return { state, page, one: { scene: hd.scene, root: `${root.className} ${JSON.stringify(data)}`, camera: [c.x, c.y, c.zoom].map((v) => Math.round(v * 2)).join() } };
  };
  const own = { state: new Set(), page: new Set(), one: new Set() }; let was = null;
  const each = (a, b, fn) => { for (const part of ['state', 'page', 'one']) for (const q of new Set([...Object.keys(a[part]), ...Object.keys(b[part])])) if (a[part][q] !== b[part][q]) fn(part, q, a[part][q], b[part][q]); };
  window.__press = {
    mark() { was = look(); },
    learn() { const is = look(); each(was, is, (part, q) => own[part].add(q)); was = is; }, // what changed without a press
    diff() { const out = []; each(was, look(), (part, q, a, b) => { if (!own[part].has(q)) out.push(part === 'page' ? `${(a || 0) < (b || 0) ? '+' : '-'} ${q.trim()}` : `${q}: ${a} -> ${b}`); }); return out.slice(0, 5).map((s) => s.slice(0, 150)); },
    keep() { this.saved = JSON.stringify(window.__hd.state); },
    back() { const { state } = window.__hd; const s = JSON.parse(this.saved); for (const q of Object.keys(state)) if (!(q in s)) delete state[q]; Object.assign(state, s); },
  };
};
const where = () => { const hd = window.__hd; return `${hd.services.inChallenge() ? 'a challenge: ' : ''}${hd.scene}`; };

// ---- one screen on one device ---------------------------------------------------------------------------------------------------------------------
async function run(name, device, from, found) {
  const S = SCENES[name]; const phone = device === 'phone'; const keys = device === 'keys'; const [width, height] = phone ? [390, 844] : [1280, 800];
  let page = null;
  for (let i = 0; !page && i < 4; i++) page = await launch({ url: 'about:blank', width, height }).catch(() => sleep(3000)); // (a busy machine: the browser took too long to start)
  if (!page) { found.push('  STOPPED  the browser did not start'); return { count: 0, found }; } // the other screens go on
  const errors = []; let opened = 0; let count = 0; let next = -1;
  const fine = new Set(); // the names of controls that answered: another of the same name may well say the same words again (a Relic not found yet)
  page.on((m, p) => {
    if (m === 'Runtime.exceptionThrown') errors.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text);
    else if (m === 'Runtime.consoleAPICalled' && p.type === 'error') errors.push(p.args.map((a) => a.value ?? a.description).join(' '));
    else if (m === 'Page.downloadWillBegin' || m === 'Page.windowOpen') opened += 1; // a file saved or a page opened is an effect
    else if (m === 'Page.javascriptDialogOpening') { opened += 1; page.send('Page.handleJavaScriptDialog', { accept: false }).catch(() => {}); }
  });
  const js = (fn, arg) => page.eval(new Function(`return Promise.resolve((${fn})(window.__hd, window.__kit, ${JSON.stringify(arg ?? null)})).then(() => null);`));
  const until = async (fn, ms, what) => { for (const t0 = Date.now(); Date.now() - t0 < ms; await sleep(100)) if (await page.eval(fn).catch(() => false)) return; throw new Error(`no ${what} after ${ms / 1000} s`); };
  const press = async (c) => {
    if (keys) { // the control takes the focus, then its own key: Space for a box to tick, an arrow for a slider, a letter for a line of text, Enter for the rest
      const [key, code, vk, text] = await page.eval((x, y) => {
        const e = document.elementFromPoint(x, y).closest('button, [role="button"], [role="tab"], [role="switch"], [role="radio"], a[href], input, summary'); e.focus();
        return e.tagName !== 'INPUT' ? ['Enter', 'Enter', 13, '\r'] : /checkbox|radio/.test(e.type) ? [' ', 'Space', 32, ' '] : e.type === 'range' ? (e.value === e.max ? ['ArrowLeft', 'ArrowLeft', 37] : ['ArrowRight', 'ArrowRight', 39]) : ['x', 'KeyX', 88, 'x'];
      }, c.x, c.y);
      await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk, ...(text ? { text } : {}) }); await sleep(40);
      await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk });
      return;
    }
    if (phone) { await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: c.x, y: c.y, id: 1 }] }); await sleep(60); await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); return; }
    await page.mouse('mousePressed', c.x, c.y, 'left', 1); await sleep(40); await page.mouse('mouseReleased', c.x, c.y, 'left', 0);
  };
  const boot = async (query) => {
    await page.goto(`${BASE}/index.html?dev=1${query}`);
    await until(() => !!window.__hd && window.__hd.scene === 'title' && !!document.querySelector('.title-btn:not([hidden])'), 60000, 'title');
    await page.eval(KIT); await page.eval(HOOK); await page.eval(() => window.__hd.hideDev(true));
  };
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: phone });
    if (phone) await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await page.send('Page.setDownloadBehavior', { behavior: 'deny' }).catch(() => {});
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__HD_TEST_NO_BOON_MOMENTS = true; window.__HD_TEST_NO_PACING = true;' });
    await boot('&seed=7');
    await page.eval(() => document.querySelector('.title-btn:not([hidden])').click());
    await until(() => window.__hd.scene === 'world', 60000, 'map');
    await page.eval(() => { const s = window.__hd.state.settings; s.hints = false; s.leaderVoices = false; });
    await js(S.prep, S.arg);
    if (S.title) { await sleep(500); await boot(''); await sleep(3000); } else if (!S.still) await sleep(6500); // (what a conquest has to say comes first)
    const start = await page.eval(where);
    await page.eval(() => window.__press.keep());
    const open = async () => {
      for (let i = 0; i < 6 && !S.card && await page.eval(() => document.documentElement.hasAttribute('data-dialog')); i++) {
        for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await sleep(120);
      }
      await page.eval(() => { for (const b of document.querySelectorAll('.toasts .toast:not(.is-out) .toast-close')) b.click(); });
      if (!S.still && !S.title) {
        await page.eval(() => { window.__press.back(); for (const e of document.querySelectorAll('.council, .realm, .regions, .generals')) e.hidden = true; });
        if (S.open) await js(S.open, S.arg);
        await sleep(500);
        await page.eval(() => { for (const e of document.querySelectorAll('.works-back, .works-keep, .general-skill-keep')) if (e.getClientRects().length) e.click(); }); // a choice the last press opened
      }
      if (!phone) await page.mouse('mouseMoved', 2, height - 2, 'none', 0);
      await sleep(350);
    };
    await open();
    for (let i = 0; i < 2; i++) { await page.eval(() => window.__press.mark()); await sleep(1800); await page.eval(() => window.__press.learn()); }
    const controls = await page.eval(list, !!S.toasts); count = controls.length;
    for (let n = from; n < count; n++) {
      const c = controls[n];
      if (n > from) await open();
      const now = await page.eval(list, !!S.toasts); const it = now.find((q) => q.key === c.key) || now.find((q) => q.like === c.like);
      if (!it) { if (flags.all) found.push(`  gone     ${c.key}`); continue; } // (an earlier press took it away: a switch that stays)
      opened = 0;
      let tip = false;
      if (!phone && !keys) { // what the mouse alone does is no effect of the press; but where it shows what the thing is, that is the answer
        await page.eval(() => window.__press.mark()); await page.mouse('mouseMoved', it.x, it.y, 'none', 0); await sleep(350);
        tip = (await page.eval(() => window.__press.diff())).length > 0;
      }
      await page.eval(() => window.__press.mark());
      await press(it);
      await sleep(280); const soon = await page.eval(() => window.__press.diff()).catch(() => ['the page was left']);
      await sleep(1450); const later = await page.eval(() => window.__press.diff()).catch(() => ['the page was left']);
      if (flags.all) found.push(`  ${it.key}: ${opened ? 'something opened' : `${soon[0] || 'nothing'} | later: ${later[0] || 'nothing'}`}`);
      const tag = `${it.grey ? '(greyed) ' : ''}${it.key}`;
      const well = opened || later.length > 0 || ((it.chosen || tip) && !soon.length);
      if (well) fine.add(it.key);
      else if (soon.length || !fine.has(it.key)) found.push(soon.length ? `  UNDONE   ${tag}: ${soon[0]}` : `  NOTHING  ${tag}`);
      const is = await page.eval(where).catch(() => 'nowhere');
      if (is !== start) { if (flags.all) found.push(`  (${it.key} led to ${is})`); next = n + 1; break; } // a fresh page for the rest
    }
  } catch (e) { found.push(`  STOPPED  ${String(e.message || e).split('\n')[0].slice(0, 200)}`); }
  if (errors.length) found.push(`  ERRORS   ${errors.slice(0, 2).join(' | ').slice(0, 300)}`);
  await page.close();
  return next > 0 && next < count ? run(name, device, next, found) : { count, found };
}

if (flags.list) { console.log(Object.keys(SCENES).join(' ')); process.exit(0); }
const names = flags.only ? flags.only.split(',') : Object.keys(SCENES);
const unknown = names.filter((n) => !SCENES[n]);
if (unknown.length) { console.error(`no such screen: ${unknown.join(', ')} (--list names them)`); process.exit(2); }
const jobs = names.flatMap((n) => (flags.device || 'desktop,phone').split(',').map((d) => [n, d]));
let presses = 0; let screens = 0; let wrong = 0;
await Promise.all(Array.from({ length: Number(flags.jobs) || 3 }, async () => {
  while (jobs.length) {
    const [n, d] = jobs.shift(); const { count, found } = await run(n, d, 0, []);
    presses += count; screens += 1; wrong += found.filter((f) => /^ {2}(NOTHING|UNDONE|STOPPED|ERRORS) /.test(f)).length;
    console.log(`${n} ${d === 'keys' ? 'by its keys' : `on a ${d}`}: ${count} controls${found.length ? `\n${found.join('\n')}` : ''}`);
  }
}));
console.log(`\n${presses} controls of ${screens} screens pressed, ${wrong} to look at`);
process.exit(wrong ? 1 : 0);
