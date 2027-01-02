// A random player: real touches (or a mouse and keys) all over the running game, in an order nobody thought of, against rules that must hold at every moment.
//
//   npm start                                                    # in another terminal
//   node tools/randomPlayer.mjs                                  # twelve games of five minutes, three at a time: about twenty minutes on four processors
//   node tools/randomPlayer.mjs --seeds=7 --start=sea --device=phone --min=10 --out=/tmp/look --pics=50
//   node tools/randomPlayer.mjs --upset=0.2                      # one action in five is something that comes in between (UPSETS, PLAN-PHASE21 21A)
//
// By hand, no part of the deploy (PLAN-PHASE18 18G): no run is like another, the page's clock is a real one. The checks walk the ways somebody wrote down; this one finds the rest:
// an upright phone showed "Boug..." of every purchase in the War Council, because each check had read those words and none had looked at them.
//
// It presses what is to be seen (what it has pressed least comes first), taps and drags on the map and the field, pinches, scrolls, types the game's keys on a desktop, and sometimes
// presses twice. Now and then something happens that takes hours of play (EVENTS), about once a minute it finds its way back to the map, and every other minute the game is closed and opened.
//   ERROR   the page threw, or wrote an error to the console
//   RULE    NaN, undefined or [object Object] on the page; a number in the realm that is none; gold below zero; a page that is wider than its screen, or scrolled
//   TEXT    a fault of the text audit (tools/textAuditChecks.mjs auditPanel) on what is open just now, at one of the three text sizes
//   STUCK   60 s of pressing Close, Back, Map and the like did not lead back to the map
//   FROZEN  no picture for 6 s
//   UNSEEN  a dialog holds the game and cannot be seen or reached (an absence during the replay: PLAN-PHASE20 20D)
//   LEFT    a notice of the realm that was left stands in the next one
//   RELOAD  the realm is not the same after it was closed and opened
//   STOPPED the page did not answer, or the title let nobody in
// Each is told once a game, with a picture and what was done before it in `--out` (one JSON a game). Exits with 1 when there is one.
import { mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { auditPanel } from './textAuditChecks.mjs';

if (!process.env.CHROME_PATH && process.platform === 'win32') process.env.CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const { launch } = await import('./cdp.js');
const flags = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=') || 'true']; }));
const BASE = flags.url || 'http://localhost:8080';
const OUT = flags.out || join(tmpdir(), 'hd-random-player');
const MINUTES = Number(flags.min) || 5;
const UPSET = Number(flags.upset) || 0.01;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rngOf = (seed) => { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

const SIZES = { phone: [390, 844], small: [360, 640], sideways: [844, 390], tablet: [820, 1180], desktop: [1280, 800] };
/** The realms the games begin with: `js(fn)` runs in the page. */
const STARTS = {
  fresh: async () => {},
  early: (js) => js(() => { const hd = window.__hd; hd.conquerRegions(3); hd.grantGold(400); }),
  mid: (js) => js(() => { const hd = window.__hd; hd.conquerRegions(9); hd.grantGold(60000); }),
  strong: (js) => js(() => { const hd = window.__hd, s = hd.state; hd.conquerRegions(11); hd.grantGold(5e5); s.stats.battlesWon = 9; s.stats.yielded = 2; s.stats.yieldedAtWin = 9; for (const k of ['recruitment', 'steel', 'armour', 'muster', 'logistics', 'rally', 'firestorm', 'bulwark', 'march', 'levy']) s.upgrades[k] = 45; }), // after hours away: no region is a match (PLAN-PHASE27 27E)
  rich: (js) => js(() => { const hd = window.__hd; hd.conquerRegions(14); hd.grantGold(3e6); hd.advanceTenure(20); }),
  late: (js) => js(() => { const hd = window.__hd; hd.conquerRegions(26); hd.grantGold(4e7); hd.advanceTenure(40); hd.grantLegacy(4); }),
  whole: (js) => js(() => { const hd = window.__hd; hd.conquerRegions(20); hd.grantGold(2e7); hd.completeRealm(); }),
  dynasty: async (js) => {
    await js(() => window.__hd.completeRealm()); await sleep(800); await js(() => window.__hd.foundDynasty({ seed: 7001 })); await sleep(2500);
    await js(() => { const hd = window.__hd; hd.conquerRegions(8); hd.grantGold(4e5); hd.grantLegacy(3); });
  },
  sea: async (js) => { await js(() => window.__hd.seaRealm(1)); await sleep(3000); await js(() => { const hd = window.__hd; hd.conquerRegions(8); hd.grantGold(4e5); }); },
  challenge: async (js) => {
    await js(() => { const hd = window.__hd; hd.conquerRegions(3); hd.grantGold(3000); }); await sleep(1500);
    await js(async () => { const hd = window.__hd; await hd.challenge.loadKit(); await hd.challenge.play('scenario', ['gatekeeper', 'holdTheLine', 'dragonHunt', 'manyFronts'][Math.floor(Math.random() * 4)]); }); await sleep(2500);
  },
  crown: async (js) => { await js(() => window.__hd.crownRealm()); await sleep(3000); await js(() => { const hd = window.__hd; hd.conquerRegions(12); hd.grantGold(4e6); }); },
};
/** What hours of play bring: [how often, name, what]. */
const EVENTS = [
  [3, 'gold', () => window.__hd.grantGold(500 + window.__hd.state.gold * 0.4)],
  [2, 'Renown', async () => { const { earnRenown } = await import(new URL('game/meta/renownState.js', document.baseURI).href); earnRenown(window.__hd.state, 8, 'deed'); }],
  [3, 'a raid', () => { window.__hd.raid(null, { sec: 8 + Math.random() * 30 }); }],
  [2, 'an event of the world', () => { window.__hd.offerEvent(['duel', 'harvest', 'merchant', 'deserters', 'plague'][Math.floor(Math.random() * 5)]); }],
  [2, 'a Vendetta', () => { window.__hd.vendetta(undefined, { sec: 10 + Math.random() * 40 }); }],
  [3, 'a draft of Boons', () => { window.__hd.offerBoons('champion'); }],
  [2, 'a region more', () => { if (!window.__hd.battles.list().length) window.__hd.conquerRegions(1); }], // (it may be the very one that is fought over, which the game never gives away)
  [1, 'three hours of holding', () => { window.__hd.advanceTenure(3); }],
  [1, 'hours away', () => { window.__hd.away(0.5 + Math.random() * 8); }],
  [1, 'the Challenges', () => { if (!window.__hd.services.inChallenge()) window.__hd.challenge.openHub(); }],
  [1, 'the whole realm', () => { if (!window.__hd.services.inChallenge() && !window.__hd.battles.list().length) window.__hd.completeRealm({ celebrate: true }); }],
  [6, 'the battle won', () => { if (window.__hd.battlePhase === 'live') window.__hd.winBattle(); }],
  [2, 'the battle lost', () => { if (window.__hd.battlePhase === 'live') window.__hd.loseBattle(); }],
];
/** What comes in between, at any moment: the phone sleeps or is turned, the realm is another one. Those that need the page's own frame are done by `play` (upset). */
const UPSETS = [
  [4, 'a minute away', () => { window.__hd.away(0.02 + Math.random() * 0.05); }],
  [2, 'hours away', () => { window.__hd.away(0.5 + Math.random() * 8); }],
  [4, 'turned', null],
  [2, 'a Reset', async () => {
    window.__hd.openSettings(); const wait = (ms) => new Promise((r) => setTimeout(r, ms)); await wait(500);
    document.querySelector('.settings-reset')?.click(); await wait(400); document.querySelector('.modal-actions .btn-danger')?.click();
  }],
  [2, 'an import', async () => { // the realm as it was at the last one, or as it is
    const { exportCode } = await import(new URL('game/meta/save.js', document.baseURI).href); const hd = window.__hd; const now = exportCode(hd.services.container.main().state);
    hd.openSettings(); const wait = (ms) => new Promise((r) => setTimeout(r, ms)); await wait(500);
    const area = document.querySelector('.settings-code[aria-label="Save code to import"]'); if (!area) return;
    area.value = window.__code || now; window.__code = now; [...document.querySelectorAll('.settings button')].find((b) => b.textContent.trim() === 'Import')?.click();
  }],
  [2, 'a founding', () => { const hd = window.__hd; if (hd.services.inChallenge() || hd.battles.list().length) return; hd.completeRealm(); hd.foundDynasty({}); }],
  [2, 'a challenge', async () => { const hd = window.__hd; await hd.challenge.loadKit(); if (hd.services.inChallenge()) hd.challenge.leave(); else hd.challenge.play('scenario', ['gatekeeper', 'holdTheLine', 'manyFronts'][Math.floor(Math.random() * 3)]); }],
  [2, 'the replay', async () => { const hd = window.__hd; if (hd.scene !== 'world' || hd.services.inChallenge()) return; document.querySelector('.hud-btn[aria-label^="Realm"]')?.click(); await new Promise((r) => setTimeout(r, 500)); document.querySelector('.realm .keepsake-watch')?.click(); }],
  [1, 'the ending', async () => { const hd = window.__hd; if (hd.scene !== 'world' || hd.services.inChallenge() || !hd.world.crown) return; await hd.crown.load?.(); hd.crown.playEnding(); }],
  [2, 'an offer', () => { window.__hd.offerEvent(['duel', 'harvest', 'merchant', 'deserters'][Math.floor(Math.random() * 4)]); }],
  [1, 'a raid', () => { window.__hd.raid(null, { sec: 5 + Math.random() * 15 }); }],
];
/** What the player starts, by a button that is out of reach while the replay or the ending plays. */
const OWN_DOING = /Reset|import|founding|hallenge|replay|the ending/;
const KEYS = [['Escape', 'Escape', 27], [' ', 'Space', 32, ' '], ['Enter', 'Enter', 13, '\r'], ['Tab', 'Tab', 9], ['?', 'Slash', 191, '?'], ['ArrowLeft', 'ArrowLeft', 37], ['ArrowRight', 'ArrowRight', 39], ['ArrowUp', 'ArrowUp', 38], ['ArrowDown', 'ArrowDown', 40],
  ...'123'.split('').map((c) => [c, `Digit${c}`, c.charCodeAt(0), c]), ...'qwertyuasdfghjklzxcvbnm'.split('').map((c) => [c, `Key${c.toUpperCase()}`, c.toUpperCase().charCodeAt(0), c])];
/** What the text audit looks for, as its lists are called. */
const FAULTS = ['clipped', 'over', 'broken', 'off', 'sideways', 'spill', 'flush', 'tiny', 'unreachable', 'cut', 'covered', 'small', 'taken', 'unnamed', 'corner', 'pushed', 'unpainted'];
/** What may differ in a realm that was closed and opened: the save's own number and time, a counter nobody reads, the last tick's news of a battle, a Boon offer that nothing holds back any more. */
const MAY_DIFFER = /^\.(saveSeq|lastSeen|boons2\.pending\.unseen)$|^\.battles\.\d+\.battle\.events\b/;
const EARNED = /^\.(gold|stats\.goldEarned)$/; // while the page was loading

// ---- in the page -------------------------------------------------------------------------------------------------------------------------------------------
const KIT = () => {
  const hd = window.__hd;
  const visible = (e) => e.getClientRects().length > 0 && !e.closest('[hidden]') && getComputedStyle(e).visibility !== 'hidden';
  const w = { frames: 0 };
  window.__player = w;
  hd.hideDev(true);
  hd.afterFrame.push(() => { w.frames += 1; });
  const dialogs = () => [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].filter(visible);
  w.dialog = () => document.documentElement.hasAttribute('data-dialog');
  // the realm each notice was posted in
  const posted = new WeakMap(); const epoch = () => hd.services.container.epoch; let since = [epoch(), performance.now()];
  new MutationObserver((list) => { for (const m of list) for (const n of m.addedNodes) posted.set(n, epoch()); }).observe(document.querySelector('.toasts'), { childList: true });
  w.left = () => {
    if (since[0] !== epoch()) since = [epoch(), performance.now()];
    if (performance.now() - since[1] < 1500) return [];
    return [...document.querySelectorAll('.toasts > .toast:not(.is-out)')].filter((n) => posted.has(n) && posted.get(n) !== epoch() && !n._data?.stays && !n.classList.contains('is-deed')).map((n) => n.dataset.message);
  };
  /** What holds the game although nobody can see or reach it, or null. (A moment is no fault: the caller asks twice.) */
  w.unseen = () => {
    if (!w.dialog()) return null;
    const open = dialogs().filter((e) => !e.closest('[inert]')); const claims = ['.relic-claim', '.duo-reveal'].some((s) => [...document.querySelectorAll(s)].some(visible));
    const top = open.pop(); if (!top) return claims ? null : 'a dialog is said to be open, and there is none';
    for (let e = top, o = 1; e; e = e.parentElement) { o *= Number(getComputedStyle(e).opacity); if (o < 0.05) return `${top.className}: it cannot be seen`; }
    const r = top.getBoundingClientRect(); const [l, t, x1, y1] = [Math.max(0, r.left), Math.max(0, r.top), Math.min(innerWidth, r.right), Math.min(innerHeight, r.bottom)];
    for (const u of [0.1, 0.3, 0.5, 0.7, 0.9]) for (const v of [0.1, 0.3, 0.5, 0.7, 0.9]) { const hit = document.elementFromPoint(l + (x1 - l) * u, t + (y1 - t) * v); if (hit && (top.contains(hit) || hit.contains(top) && hit !== document.body && hit !== document.documentElement)) return null; }
    return `${top.className}: no point of it can be reached`;
  };
  w.where = () => `${hd.services.inChallenge() ? 'challenge ' : ''}${hd.scene}${hd.scene === 'battle' ? `/${hd.battlePhase}` : ''}${dialogs().length ? ` [${dialogs().map((e) => String(e.className).split(/\s+/)[0]).join(' > ')}]` : ''}`;
  /** Every control that can be pressed now, each with the points a finger would reach it at. */
  w.controls = () => [...document.querySelectorAll('button, [role="button"], [role="tab"], [role="switch"], [role="radio"], input:not([type="file"]), summary')].filter((e) => !e.closest('.devpanel') && !e.disabled && visible(e)).map((e) => {
    const r = e.getBoundingClientRect(); const [l, t, x1, y1] = [Math.max(1, r.left), Math.max(1, r.top), Math.min(innerWidth - 1, r.right), Math.min(innerHeight - 1, r.bottom)];
    const at = x1 - l < 4 || y1 - t < 4 ? [] : [[0.5, 0.5], [0.25, 0.4], [0.75, 0.6], [0.5, 0.15], [0.5, 0.85]].map(([u, v]) => [l + (x1 - l) * u, t + (y1 - t) * v]).filter(([x, y]) => { const hit = document.elementFromPoint(x, y); return hit && (e === hit || e.contains(hit)); });
    return { at, slider: e.type === 'range', kind: String(e.className).trim().split(/\s+/)[0], name: (e.getAttribute('aria-label') || e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 50), notice: !!e.closest('.toasts') };
  }).filter((c) => c.at.length);
  /** Where the settlements of a battle, or the regions that matter, are on the screen. */
  w.spots = () => {
    const on = (p) => p && p.x > 4 && p.y > 4 && p.x < innerWidth - 4 && p.y < innerHeight - 4; const out = { own: [], others: [], regions: [] };
    if (hd.scene === 'battle' && hd.battle) for (const s of hd.battle.sites) { const tile = hd.world.tiles[s.tile]; const p = tile && hd.camera.worldToScreen(tile.x, tile.y); if (on(p)) (s.owner === 0 ? out.own : out.others).push([p.x, p.y]); }
    if (hd.scene === 'world') for (const r of hd.world.regions) { const p = hd.regionScreenPos(r.id); if (on(p) && (hd.state.owner[r.id] === 0 || r.neighbors.some((n) => hd.state.owner[n] === 0))) out.regions.push([p.x, p.y]); }
    return out;
  };
  /** What a player would press to get back to the map, the plainest word first. */
  w.waysOut = () => {
    const plain = /^(✕|×|x|close|back|done|cancel|later|not now|decide later|continue|ok|got it|skip|keep playing|no|return|dismiss|leave it|stay|collect|retreat|yield|abandon it|give up|call it off)(\b|$)/; const other = /close|back|later|cancel|continue|skip|done|map|not now|next|enough/;
    const rank = (n) => (plain.test(n) ? 0 : n.length < 34 && !/buy|save the map/.test(n) && other.test(n) ? 1 : 9);
    const all = w.controls();
    if (!w.dialog() && hd.scene === 'title') return all.filter((c) => /continue|return|resume|new realm/i.test(c.name)).slice(0, 1);
    if (!w.dialog()) return hd.scene === 'battle' ? [/^map\b/i, /^resume/i, /^retreat/i].map((re) => all.find((c) => re.test(c.name))).filter(Boolean).slice(0, 1) : []; // (the first battles have no Map button)
    return all.map((c) => ({ ...c, rank: rank(c.name.toLowerCase()) })).filter((c) => c.rank < 9).sort((a, b) => a.rank - b.rank);
  };
  /** The panels to audit: the topmost dialog, or all that is open without one; none while something moves. */
  w.panels = () => {
    if (document.getAnimations().some((a) => a.playState === 'running' && a.effect && a.effect.getComputedTiming().endTime < Infinity)) return [];
    const shown = (list) => list.filter((s) => [...document.querySelectorAll(s)].some(visible));
    if (shown(['.relic-claim']).length) return ['.relic-claim'];
    const panels = ['.codex', '.boon-draft', '.results-card', '.realm', '.council', '.regions', '.generals', '.settings', '.region-card', '.ceremony', '.ch-hub', '.chr', '.welcome-card', '.modal-panel'];
    if (!w.dialog()) return shown([...panels, '.hud', '.battle-hud', '.toasts', '.battle-tray', '.coach', '.goal-tracker']);
    const top = dialogs().filter((e) => !e.closest('[inert]')).pop();
    return top ? panels.filter((s) => [...document.querySelectorAll(s)].some((e) => visible(e) && (e.contains(top) || top.contains(e)))) : [];
  };
  w.broken = () => {
    const out = []; const root = document.documentElement;
    const words = document.body.innerText.match(/.{0,40}(\bNaN\b|\bundefined\b|\[object|\bInfinity\b|\bnull\b|\+-|--\d).{0,40}/);
    if (words) out.push(`on the page: "${words[0].trim()}"`);
    const walk = (o, path, d) => { if (typeof o === 'number') { if (!Number.isFinite(o)) out.push(`${path} is ${o}`); } else if (o && typeof o === 'object' && d < 12) for (const k of Object.keys(o)) walk(o[k], `${path}.${k}`, d + 1); };
    walk(hd.state, 'state', 0);
    if (hd.state.gold < 0) out.push(`gold is ${hd.state.gold}`);
    if (root.scrollWidth > innerWidth + 1) out.push(`the page is ${root.scrollWidth} px wide on a screen of ${innerWidth}`);
    if (visualViewport.scale > 1.01) out.push(`the page itself is zoomed (${visualViewport.scale.toFixed(1)} times)`);
    if (root.scrollTop || root.scrollLeft || document.body.scrollTop) out.push('the page itself is scrolled');
    return out.slice(0, 4);
  };
};

// ---- one game ------------------------------------------------------------------------------------------------------------------------------------------------
async function play(seed, device, start) {
  const rnd = rngOf(seed); const pick = (a) => a[Math.floor(rnd() * a.length)]; const between = (a, b) => a + rnd() * (b - a);
  let [W, H] = SIZES[device]; const touch = device !== 'desktop'; const name = `${seed}-${device}-${start}`; const began = Date.now(); const at = () => ((Date.now() - began) / 1000).toFixed(1);
  const did = []; const say = (what) => { did.push(`${at()} ${what}`); if (did.length > 300) did.shift(); };
  const found = new Map(); const pressed = new Map(); const seen = new Map(); let actions = 0; let audits = 0;
  let page = null;
  for (let i = 0; !page && i < 4; i++) page = await launch({ url: 'about:blank', width: W, height: H }).catch(() => sleep(3000)); // (a busy machine: the browser took too long to start)
  if (!page) return { name, actions, found: [{ kind: 'STOPPED', what: 'the browser did not start' }], pressed: {}, seen: {} };
  const errors = [];
  page.on((m, p) => {
    if (m === 'Runtime.exceptionThrown') errors.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text);
    else if (m === 'Runtime.consoleAPICalled' && p.type === 'error') errors.push(p.args.map((a) => a.value ?? a.description).join(' '));
    else if (m === 'Page.javascriptDialogOpening') page.send('Page.handleJavaScriptDialog', { accept: false }).catch(() => {});
  });
  const js = (fn, ...a) => Promise.race([page.eval(fn, ...a), sleep(25000).then(() => { throw new Error('the page did not answer for 25 s'); })]);
  const until = async (fn, ms) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(100)) if (await js(fn).catch(() => false)) return true; return false; };
  const report = async (kind, what) => {
    const key = `${kind} ${what}`.replace(/\d[\d.,:KMBs]*/g, '#').slice(0, 160);
    if (found.has(key)) return;
    found.set(key, null);
    const where = await js(() => window.__player.where()).catch(() => 'nowhere'); const picture = join(OUT, `${name}-${found.size}.png`);
    await Promise.race([page.screenshot(picture), sleep(8000)]).catch(() => {});
    found.set(key, { kind, what, where, at: at(), picture, before: did.slice(-24) });
    console.log(`${name}, ${at()} s, ${where}: ${kind} ${String(what).split('\n')[0].slice(0, 300)}`);
  };
  const fingers = (type, points) => page.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id: id + 1 })) });
  const tap = async ([x, y], name = '') => {
    const ms = /\(press and hold\)/.test(name) && rnd() < 0.7 ? 1400 : between(40, 100); // (Settings' "hold to confirm": now and then it lets go too early)
    if (touch) { await fingers('touchStart', [[x, y]]); await sleep(ms); await fingers('touchEnd', []); return; }
    await page.mouse('mouseMoved', x, y, 'none', 0); await page.mouse('mousePressed', x, y, 'left', 1); await sleep(ms); await page.mouse('mouseReleased', x, y, 'left', 0);
  };
  const drag = async (a, b) => {
    if (!touch) { await page.drag({ x: a[0], y: a[1] }, { x: b[0], y: b[1] }, 8); return; }
    await fingers('touchStart', [a]);
    const [taken, inBetween] = UPSET > 0.05 ? [rnd() < UPSET / 2, rnd() < UPSET / 2] : []; // the phone takes the finger away (a call, its own gesture), or something comes in the middle of it
    for (let i = 1; i <= 8; i++) {
      if (i === 5 && taken) { say('  the finger is taken away'); await fingers('touchCancel', []); return; }
      if (i === 5 && inBetween) { say('  in the middle of it:'); await (rnd() < 0.5 ? upset() : happens()); }
      await sleep(between(20, 55)); await fingers('touchMove', [[a[0] + (b[0] - a[0]) * i / 8, a[1] + (b[1] - a[1]) * i / 8]]);
    }
    await fingers('touchEnd', []);
  };
  const pinch = async () => {
    const [x, y, out] = [between(0.3, 0.7) * W, between(0.3, 0.7) * H, rnd() < 0.5]; const two = (d) => [[x - d, y], [x + d, y]];
    if (!touch) { await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: out ? -240 : 240 }); return; }
    await fingers('touchStart', two(out ? 30 : 110));
    for (let i = 1; i <= 6; i++) { await sleep(30); await fingers('touchMove', two(out ? 30 + i * 13 : 110 - i * 13)); }
    await fingers('touchEnd', []);
  };
  const type = async ([key, code, vk, text]) => { for (const kind of ['keyDown', 'keyUp']) { await page.send('Input.dispatchKeyEvent', { type: kind, key, code, windowsVirtualKeyCode: vk, ...(text && kind === 'keyDown' ? { text } : {}) }); await sleep(30); } };
  const turn = async () => { [W, H] = [H, W]; await page.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: touch }); };
  const draw = (list) => { let k = rnd() * list.reduce((n, e) => n + e[0], 0); return list.find((x) => (k -= x[0]) < 0); };
  const upset = async () => { const e = draw(UPSETS); if (OWN_DOING.test(e[1]) && await js(() => document.documentElement.hasAttribute('data-ending'))) return; say(`! ${e[1]}`); if (e[1] === 'turned') await turn(); else await js(e[2]); };
  const happens = async () => { const e = draw(EVENTS); if (OWN_DOING.test(e[1]) && await js(() => document.documentElement.hasAttribute('data-ending'))) return; say(`* ${e[1]}`); await js(e[2]); };
  /** Loads the game, and enters it by the button `word` of the title. */
  const enter = async (query, word) => {
    await page.goto(`${BASE}/index.html?dev=1${query}`);
    if (!await until(() => !!window.__hd && window.__hd.scene === 'title' && !!document.querySelector('.title-btn:not([hidden])'), 60000)) throw new Error('no title after 60 s');
    await js(KIT); const realm = await js(() => JSON.stringify(window.__hd.state)); await sleep(700);
    const button = (await js(() => window.__player.controls())).find((c) => new RegExp(word, 'i').test(c.name));
    if (!button) throw new Error(`no "${word}" on the title`);
    await tap(button.at[0]);
    if (!await until(() => window.__hd.scene !== 'title', 40000)) throw new Error(`"${word}" did not lead into the game`);
    return JSON.parse(realm);
  };
  const flat = (o, path = '', out = {}) => { if (o && typeof o === 'object') { const ks = Object.keys(o); if (!ks.length) out[path] = Array.isArray(o) ? '[]' : '{}'; for (const k of ks) flat(o[k], `${path}.${k}`, out); } else out[path] = o; return out; };
  const closeAndOpen = async () => {
    // (the game stands still while it is looked at)
    const [where, text] = await js(async () => { window.requestAnimationFrame = () => 0; await new Promise((r) => setTimeout(r, 120)); return [window.__player.where(), JSON.stringify(window.__hd.state)]; });
    say(`closed and opened (${where})`);
    const is = await enter('', 'continue|return|resume');
    if (/^challenge/.test(where)) return; // (a challenge's realm is one of its own: the title shows the player's)
    const [a, b] = [flat(JSON.parse(text)), flat(is)];
    const off = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k] && !MAY_DIFFER.test(k) && !(EARNED.test(k) && b[k] > a[k]));
    if (off.length) await report('RELOAD', `${off.length} differ after ${where}: ${off.slice(0, 12).map((k) => `${k} ${JSON.stringify(a[k])} -> ${JSON.stringify(b[k])}`).join('; ')}`);
  };
  const home = async () => {
    let presses = 0;
    for (const t = Date.now(); Date.now() - t < 60000; await sleep(700)) {
      if (await js(() => window.__hd.scene === 'world' && !window.__player.dialog())) return;
      const ways = await js(() => window.__player.waysOut()); const way = ways[Math.floor(rnd() * Math.min(3, ways.length))];
      if (way) { say(`(back) "${way.name}"`); await tap(way.at[0], way.name); presses += 1; }
    }
    await report('STUCK', `no way back to the map in 60 s and ${presses} presses, of ${(await js(() => window.__player.controls())).map((c) => `"${c.name}"`).join(' ')}`);
  };
  /** One control of those on the screen: what was pressed least comes first, the guide's many pages and what would end or repeat the game last. */
  const press = async (where) => {
    const like = (c) => `${c.kind} ${c.name.replace(/\d[\d.,:KMBs]*/g, '#')}`; const guide = (c) => /^codex/.test(c.kind) || (/codex/.test(where) && !/^close/i.test(c.name));
    const list = (await js(() => window.__player.controls())).filter((c) => !/reset save|export|copy|import|save code|full ?screen/i.test(c.name) || rnd() < 0.05);
    const weight = (c) => (guide(c) ? 0.06 : /^(close|dismiss|back)\b/i.test(c.name) ? 0.6 : c.notice ? 0.8 : 1) / (1 + (pressed.get(like(c)) || 0));
    let k = rnd() * list.reduce((n, c) => n + weight(c), 0); const c = list.find((q) => (k -= weight(q)) < 0) || list[0];
    if (!c) { say(`nothing to press [${where}]`); await sleep(600); return; }
    const point = pick(c.at); pressed.set(like(c), (pressed.get(like(c)) || 0) + 1); say(`press ${c.kind} "${c.name}" [${where}]`);
    await tap(point);
    if (rnd() < 0.12) { await sleep(between(40, 200)); say('  and again'); await tap(point); }
    if (c.slider && rnd() < 0.5) await drag(point, [point[0] + between(-60, 60), point[1]]);
  };
  const onTheField = async () => {
    const { own, others } = await js(() => window.__player.spots()); const anywhere = [W * rnd(), H * rnd()]; const from = own.length ? pick(own) : anywhere; const to = others.length && rnd() < 0.8 ? pick(others) : own.length ? pick(own) : anywhere;
    if (rnd() < 0.75) { say(`send ${from.map(Math.round)} to ${to.map(Math.round)}`); await drag(from, to); } else { say(`tap ${to.map(Math.round)}`); await tap(to); }
  };
  const onTheMap = async () => {
    const { regions } = await js(() => window.__player.spots()); const q = rnd(); const anywhere = () => [W * rnd(), H * between(0.15, 0.85)];
    if (q < 0.6 && regions.length) { const [x, y] = pick(regions); say(`tap the region at ${Math.round(x)},${Math.round(y)}`); await tap([x + between(-6, 6), y + between(-6, 6)]); }
    else if (q < 0.75) { say('pan'); await drag(anywhere(), anywhere()); } else if (q < 0.85) { say('pinch'); await pinch(); } else { const p = anywhere(); say(`tap ${p.map(Math.round)}`); await tap(p); }
  };
  try {
    await page.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: touch });
    if (touch) await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await page.send('Page.setDownloadBehavior', { behavior: 'deny' }).catch(() => {});
    if (rnd() < 0.7) await page.send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__HD_TEST_NO_PACING = true;' }); // (new systems at once, not one after the other)
    await enter(`&seed=${seed}`, 'new realm'); await sleep(1500);
    const size = flags.text || (rnd() < 0.55 ? 'normal' : rnd() < 0.6 ? 'large' : 'larger'); say(`${size} text`);
    await js((v) => window.__hd.setOption('textSize', v), size); await STARTS[start](js); await sleep(1500);
    let frames = -1; let lastFrame = Date.now(); let nextHome = Date.now() + between(40, 70) * 1000; let nextLoad = Date.now() + between(60, 120) * 1000;
    while (Date.now() - began < MINUTES * 60000) {
      actions += 1;
      const now = await js(() => ({ where: window.__player.where(), scene: window.__hd.scene, dialog: window.__player.dialog(), frames: window.__player.frames }));
      seen.set(now.where, (seen.get(now.where) || 0) + 1);
      if (now.frames !== frames) { frames = now.frames; lastFrame = Date.now(); } else if (Date.now() - lastFrame > 6000) await report('FROZEN', 'no picture for 6 s');
      if (now.scene === 'title') { const b = (await js(() => window.__player.waysOut()))[0]; say(`on the title: "${b ? b.name : 'nothing'}"`); if (b) await tap(b.at[0]); await sleep(1500); continue; } // (after a Reset, perhaps with the Settings open)
      if (Date.now() > nextHome) { nextHome = Date.now() + between(40, 80) * 1000; await home(); continue; }
      if (Date.now() > nextLoad) { nextLoad = Date.now() + between(80, 160) * 1000; await closeAndOpen(); continue; }
      if (rnd() < UPSET) { await upset(); await sleep(between(100, 1500)); if (rnd() < 0.4) { await upset(); await sleep(between(50, 900)); } }
      const q = rnd(); const battle = now.scene === 'battle';
      if (q < (battle ? 0.06 : 0.035)) await happens();
      else if (!touch && q < 0.16) { const key = pick(KEYS); say(`key ${key[1]}`); await type(key); }
      else if (now.dialog || rnd() > (battle ? 0.6 : 0.45)) await press(now.where);
      else if (battle) await onTheField(); else await onTheMap();
      if (touch && now.dialog && rnd() < 0.15) { const x = between(0.3, 0.7) * W; say('scroll'); await drag([x, H * 0.7], [x, H * between(0.2, 0.5)]); }
      const rest = rnd(); await sleep(rest < 0.6 ? between(30, 150) : rest < 0.93 ? between(150, 500) : between(600, 2000));
      if (actions % 6 === 0) for (const what of await js(() => window.__player.broken())) await report('RULE', what);
      if (actions % 3 === 0) {
        for (const what of await js(() => window.__player.left())) await report('LEFT', what);
        const unseen = await js(() => window.__player.unseen());
        if (unseen) { await sleep(1500); if (await js(() => window.__player.unseen()) === unseen) await report('UNSEEN', unseen); }
      }
      if (flags.pics && actions % Number(flags.pics) === 0) await Promise.race([page.screenshot(join(OUT, `${name}-at-${String(actions).padStart(4, '0')}.png`)), sleep(6000)]).catch(() => {});
      if (actions % 5 === 0) {
        await sleep(300);
        for (const panel of await js(() => window.__player.panels())) {
          const audit = await js(auditPanel, panel); audits += 1;
          if (!(await js(() => window.__player.panels())).includes(panel)) continue; // (something came up over it meanwhile)
          for (const fault of FAULTS) for (const what of (audit[fault] || []).slice(0, 3)) if (!(panel === '.coach' && /covered|small/.test(fault) && /toast/.test(what))) await report('TEXT', `${panel} ${fault}: ${what}`); // (a notice lies over a hint for its few seconds)
        }
      }
      for (const e of errors.splice(0)) await report('ERROR', e);
    }
    await home();
  } catch (e) { await report('STOPPED', String(e.stack || e.message || e).split('\n').slice(0, 3).join(' ')); }
  for (const e of errors.splice(0)) await report('ERROR', e);
  const result = { name, actions, audits, sec: Math.round((Date.now() - began) / 1000), found: [...found.values()].filter(Boolean), pressed: Object.fromEntries(pressed), seen: Object.fromEntries(seen), did };
  await writeFile(join(OUT, `${name}.json`), JSON.stringify(result, null, 1));
  await Promise.race([page.close(), sleep(3000)]).catch(() => {});
  return result;
}

const seeds = String(flags.seeds || '1-12').split(',').flatMap((p) => { const [a, b] = p.split('-').map(Number); return Array.from({ length: (b ?? a) - a + 1 }, (_, i) => a + i); });
const devices = (flags.device || 'phone,small,phone,sideways,phone,desktop,tablet').split(','); const starts = (flags.start || Object.keys(STARTS).join(',')).split(',');
const unknown = [...devices.filter((d) => !SIZES[d]), ...starts.filter((s) => !STARTS[s])];
if (unknown.length) { console.error(`unknown: ${unknown.join(', ')} (devices: ${Object.keys(SIZES).join(' ')}; starts: ${Object.keys(STARTS).join(' ')})`); process.exit(2); }
await mkdir(OUT, { recursive: true });
const games = seeds.map((s, i) => [s, devices[i % devices.length], starts[i % starts.length]]); const done = [];
await Promise.all(Array.from({ length: Number(flags.jobs) || 3 }, async () => { while (games.length) done.push(await play(...games.shift())); }));
const kinds = (field) => new Set(done.flatMap((g) => Object.keys(g[field]))).size; const wrong = done.reduce((n, g) => n + g.found.length, 0);
console.log(`\n${done.reduce((n, g) => n + g.actions, 0)} actions in ${done.length} games: ${kinds('pressed')} different controls, ${kinds('seen')} places, ${done.reduce((n, g) => n + (g.audits || 0), 0)} panels read; ${wrong} to look at (${OUT})`);
process.exit(wrong ? 1 : 0);
