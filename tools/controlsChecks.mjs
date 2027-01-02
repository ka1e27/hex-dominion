// Every line of the Controls card (game/ui/controls.js: the "?" of a battle, "Controls" in Settings) tried with real input (PLAN-PHASE18 18O). Bulwark could not be cast by a tap or a
// click for three months, though the card said how: nobody had tried what the game itself tells its players to do.
// A line has its trial here under its own words, as they stand on the screen: a new line, or one that says something else than before, fails until somebody has tried it.
// Run by tools/check.mjs (`--only=controls`); CONTROLS_ONLY=mouse|touch runs one of its two pages, CONTROLS_LINE=<pattern> tries only the lines that match it.
import { makeOpen } from './robustChecks.mjs';
import { hands, SLOW, MOD } from './hands.mjs';

const near = (a, b, by) => Math.abs(a - b) <= by;

/**
 * The trials, in the order they are played: { at: 'map' | 'captain' | 'general' | 'two' (where: the map, a battle the Militia Captain leads, one a General leads, two battles at once),
 * line, try(g) -> [passed, what was seen] }. `g` is the page as a player sees and handles it (below).
 */
const MOUSE = [
  { at: 'map', line: 'Drag: the map to move it', try: (g) => g.dragsTheMap() },
  { at: 'map', line: 'Scroll: to zoom (or pinch a trackpad)', try: async (g) => {
    const at = { x: g.width * 0.6, y: g.height * 0.45 }; const seen = [];
    const ways = { 'the wheel': [() => g.wheel(at, -240), () => g.wheel(at, 240), 1.1, 99], 'a trackpad, twice as far apart': [() => g.trackpad(at, 2), () => g.trackpad(at, 0.5), 1.9, 2.1] };
    for (const [how, [closer, back, min, max]] of Object.entries(ways)) {
      const a = await g.view(at); await closer(); await g.sleep(700);
      const b = await g.view(at); await back(); await g.sleep(700);
      const c = await g.view(at); const kept = Math.hypot(b.under.x - a.under.x, b.under.y - a.under.y) * b.zoom;
      const by = b.zoom / a.zoom; const page = await g.q(() => window.visualViewport.scale);
      seen.push([by > min && by < max && near(c.zoom, a.zoom, a.zoom * 0.03) && kept < 6 && page === 1, `${how}: ${a.zoom.toFixed(1)}, ${b.zoom.toFixed(1)}, ${c.zoom.toFixed(1)} px a hex; the land under the pointer stays (${kept.toFixed(1)} px)`]);
    }
    return [seen.every(([held]) => held), seen.map(([, what]) => what).join('; ')];
  } },
  { at: 'map', line: 'Click: a glowing region to see what it offers', try: (g) => g.opensARegion() },
  { at: 'map', line: 'Regions button: a list of every region you can see, frontier first, for the keyboard and screen readers', try: async (g) => {
    await g.click('.hud-regions'); await g.sleep(700);
    const s = await g.q(async () => {
      const P = await import(new URL('game/meta/progression.js', document.baseURI).href); const hd = window.__hd;
      const rows = [...document.querySelectorAll('.regions-list .region-row')].filter((n) => n.getClientRects().length).map((n) => Number(n.dataset.region));
      const next = new Set(P.frontier(hd.state, hd.world)); const kinds = rows.map((id) => (next.has(id) ? 'next' : hd.state.owner[id] === 0 ? 'yours' : 'other'));
      return { rows: rows.length, next: next.size, yours: hd.state.owner.filter((o) => o === 0).length, kinds: kinds.filter((k, i) => k !== kinds[i - 1]).join(), named: [...document.querySelectorAll('.regions-list .region-row')].every((n) => (n.getAttribute('aria-label') || '').length > 20), focus: document.activeElement?.className || '' };
    });
    await g.key('Escape', 'Escape', 27); await g.sleep(400);
    return [s.kinds.startsWith('next') && s.rows >= s.next + s.yours && s.named && /region-row/.test(s.focus), JSON.stringify(s)];
  } },
  { at: 'map', line: 'M: mute or unmute the sound', try: async (g) => {
    const on = () => g.q(() => window.__hd.state.settings.sound);
    const a = await on(); await g.key('m', 'KeyM', 77, 'm'); await g.sleep(200);
    const b = await on(); const said = await g.news(); await g.key('m', 'KeyM', 77, 'm'); await g.sleep(200);
    return [a === true && b === false && await on() === true && /sound/i.test(said), `"${said}"`];
  } },
  { at: 'map', line: 'Tab: to the map, then arrow keys move a ring between regions or settlements; Enter opens a region (or selects a settlement of yours, or sends to another from your selection or the War Camp)', try: async (g) => {
    const tabs = await g.tabToTheMap();
    const at = () => g.q(() => window.__hd.mapCursor());
    const been = new Set([await at()]);
    for (const [k, vk] of [['ArrowRight', 39], ['ArrowDown', 40], ['ArrowLeft', 37], ['ArrowUp', 38]]) { await g.key(k, k, vk); await g.sleep(160); been.add(await at()); }
    await g.key('Enter', 'Enter', 13, '\r'); await g.sleep(700);
    const { name } = await g.regionCard(); const want = await g.q(() => window.__hd.world.regions[window.__hd.mapCursor()].name);
    await g.key('Escape', 'Escape', 27); await g.sleep(400);
    return [tabs > 0 && been.size > 1 && name === want && !(await g.regionCard()).name, `Tab ${tabs} times; the ring was on ${been.size} regions; Enter opened "${name}"`];
  } },
  { at: 'map', line: '[ and ]: on the map: the regions you can attack, one by one; + and - zoom; Shift with the arrows moves the map', try: async (g) => {
    await g.tabToTheMap();
    const at = () => g.q(() => window.__hd.mapCursor());
    const all = await g.q(async () => { const P = await import(new URL('game/meta/progression.js', document.baseURI).href); return P.attackableFrontier(window.__hd.state, window.__hd.world).sort((a, b) => a - b); });
    const been = [];
    for (let i = 0; i < all.length; i++) { await g.key(']', 'BracketRight', 221, ']'); await g.sleep(90); been.push(await at()); }
    await g.key('[', 'BracketLeft', 219, '['); await g.sleep(90);
    const back = await at();
    await g.sleep(700);
    const a = await g.view(); await g.key('+', 'Equal', 187, '+', MOD.shift); await g.sleep(700);
    const b = await g.view(); await g.key('-', 'Minus', 189, '-'); await g.sleep(700);
    const c = await g.view(); await g.key('ArrowRight', 'ArrowRight', 39, undefined, MOD.shift); await g.sleep(700);
    const d = await g.view();
    const moved = (d.x - c.x) * d.zoom;
    return [[...new Set(been)].sort((x, y) => x - y).join() === all.join() && back === been.at(-2) && b.zoom > a.zoom * 1.1 && c.zoom < b.zoom / 1.1 && near(moved, 90, 12) && await at() === back,
      `] visits ${new Set(been).size} of ${all.length}, [ goes back; ${a.zoom.toFixed(1)}, ${b.zoom.toFixed(1)}, ${c.zoom.toFixed(1)} px a hex; the map moves ${moved.toFixed(0)} px`];
  } },
  { at: 'captain', line: "G: your General's ability (the Militia Captain has none)", try: async (g) => {
    const alone = await g.q(() => document.querySelector('.battle-ability')?.getClientRects().length || 0);
    await g.key('g', 'KeyG', 71, 'g'); await g.sleep(300);
    const none = await g.q(() => !window.__hd.battle.abilityUsed);
    await g.goTo('general');
    await g.key('g', 'KeyG', 71, 'g'); await g.sleep(300);
    const s = await g.q(() => ({ used: window.__hd.battle.abilityUsed === true, shields: window.__hd.battle.sites.filter((x) => x.bulwarkUntil > window.__hd.battle.t).length }));
    return [alone === 0 && none && s.used && s.shields === g.own.length, `the Captain's battle shows ${alone} buttons and G does nothing; the Marshal's shields stand on ${s.shields} of ${g.own.length} settlements`];
  } },
  { at: 'general', line: 'Drag: from one of your settlements to any settlement to send troops', try: (g) => g.sends() },
  { at: 'general', line: '1 2 3 4: send 25 / 50 / 75 / 100% of a garrison (or use the bar)', try: async (g) => {
    const got = [];
    for (const [i, part] of [25, 50, 75, 100].entries()) {
      await g.calm(); await g.key(String(i + 1), `Digit${i + 1}`, 49 + i, String(i + 1)); await g.sleep(120);
      const lit = await g.sizeShown(); got.push([part, lit, (await g.drags()).part]);
    }
    const bar = await g.sizeBar();
    return [[...got, ...bar].every(([part, lit, sent]) => lit === part && near(sent, part, 1)), `keys: ${got.map((x) => x.join('/')).join(' ')}; bar: ${bar.map((x) => x.join('/')).join(' ')} (asked/shown/sent, in % of the garrison)`];
  } },
  { at: 'general', line: 'Click: your settlements to select several, then click a target', try: (g) => g.choosesSeveral() },
  { at: 'general', line: 'Shift-drag: to lasso your settlements', try: async (g) => {
    const own = g.own; const [a, b] = [own[0], own.slice().sort((x, y) => Math.hypot(x.x - own[0].x, x.y - own[0].y) - Math.hypot(y.x - own[0].x, y.y - own[0].y))[1]];
    const box = { x0: Math.min(a.x, b.x) - 16, y0: Math.min(a.y, b.y) - 16, x1: Math.max(a.x, b.x) + 16, y1: Math.max(a.y, b.y) + 16 };
    const inside = own.filter((s) => s.x >= box.x0 && s.x <= box.x1 && s.y >= box.y0 && s.y <= box.y1).map((s) => s.id).sort().join();
    await g.drag({ x: box.x0, y: box.y0 }, { x: box.x1, y: box.y1 }, { modifiers: MOD.shift }); await g.sleep(250);
    const got = await g.chosen();
    return [got === inside && inside.split(',').length >= 2, `chosen: ${got}; in the loop: ${inside}`];
  } },
  { at: 'general', line: 'A: select all your settlements', try: async (g) => {
    await g.key('a', 'KeyA', 65, 'a'); await g.sleep(200);
    const got = await g.chosen(); const all = g.own.map((s) => s.id).sort().join();
    return [got === all, `chosen: ${got} of ${all}`];
  } },
  { at: 'general', line: 'Ctrl-drag: a supply line (Alt-drag works too): a settlement keeps sending troops to a target on its own', try: async (g) => {
    await g.drag(g.me, g.foe, { modifiers: MOD.ctrl }); await g.sleep(250);
    const ctrl = await g.lines(); const sent = await g.keepsSending();
    await g.noLines();
    await g.drag(g.me, g.foe, { modifiers: MOD.alt }); await g.sleep(250);
    const alt = await g.lines();
    await g.drag(g.me, g.other, { modifiers: MOD.ctrl }); await g.sleep(250);
    const moved = await g.lines();
    return [ctrl === g.theLine && alt === g.theLine && sent >= 2 && moved === `${g.me.id}>${g.other.id}`, `Ctrl: ${ctrl}, ${sent} sends on its own; Alt: ${alt}; to another target: ${moved || 'none'}`];
  } },
  { at: 'general', line: 'Ctrl-drag again: onto the same target (or right-click the source) to end it', try: async (g) => {
    const seen = [];
    for (const end of [() => g.drag(g.me, g.foe, { modifiers: MOD.ctrl }), () => g.press(g.me, 70, 'right')]) {
      await g.drag(g.me, g.foe, { modifiers: MOD.ctrl }); await g.sleep(250); seen.push(await g.lines()); await end(); await g.sleep(250); seen.push(await g.lines());
    }
    return [seen.join('|') === `${g.theLine}||${g.theLine}|`, seen.map((x) => x || 'none').join(', ')];
  } },
  { at: 'general', line: 'Auto (S): switch on Auto, then plain drags and clicks make supply lines', try: (g) => g.auto(() => g.key('s', 'KeyS', 83, 's')) },
  { at: 'general', line: 'The arrow: green, solid, with a check and "Capture": you will take it. Red, dashed, with a cross: not enough troops. Grey dotted: no route, so take a closer settlement first', try: (g) => g.arrows() },
  { at: 'general', line: 'Q W E R T: Rally, Firestorm, Bulwark, Forced March, Levy (then click the target)', try: async (g) => {
    const out = [];
    for (const [id, k, vk, at] of [['rally', 'q', 81, g.foe], ['firestorm', 'w', 87, g.foe], ['bulwark', 'e', 69, g.me], ['march', 'r', 82, null], ['levy', 't', 84, null]]) {
      await g.key(k, `Key${k.toUpperCase()}`, vk, k); await g.sleep(150); if (at) await g.press(at); await g.sleep(250);
      out.push([id, await g.q((p) => window.__hd.battle.cooldowns[p] > window.__hd.battle.t, id)]);
    }
    return [out.every(([, used]) => used), out.map(([id, used]) => `${id} ${used ? 'cast' : 'NOT CAST'}`).join(', ')];
  } },
  { at: 'general', line: 'Space: pause', try: async (g) => {
    const seen = [['at once', ...await g.pauses(() => g.key(' ', 'Space', 32, ' '))]];
    // and right after a card that the mouse opened and closed: the button that had opened it got the focus back, and Space pressed that one instead (PLAN-PHASE18 18O)
    for (const [after, open, button] of [['after the "?" card', '.hd-help', 'Got it'], ['after "Keep fighting"', '.battle-retreat', 'Keep fighting']]) {
      const there = await g.click(open) && await g.shows('.modal-actions'); await g.sleep(400);
      const gone = await g.clickText('.modal-actions button', button) && await g.shows('.modal-actions', false); await g.sleep(400);
      seen.push([after, ...(there && gone ? await g.pauses(() => g.key(' ', 'Space', 32, ' ')) : [false, 'no such card'])]);
    }
    return [seen.every(([, yes]) => yes), seen.map(([after, , words]) => `${after}: ${words}`).join('; ')];
  } },
  { at: 'general', line: 'F: the speed of the battle, 1x, 2x or 3x (or its button)', try: (g) => g.speeds([() => g.key('f', 'KeyF', 70, 'f'), () => g.click('.battle-speed')]) },
  { at: 'general', line: 'Right-click / Esc: clear your selection or cancel a power', try: async (g) => {
    const seen = [];
    const ways = { 'right-click': () => g.press(g.empty, 70, 'right'), Esc: () => g.key('Escape', 'Escape', 27) };
    for (const [how, end] of Object.entries(ways)) {
      await g.press(g.me); await g.sleep(450); await g.press(g.other); await g.sleep(200);
      const two = (await g.chosen()).split(',').length; await end(); await g.sleep(200);
      const left = await g.chosen();
      await g.key('q', 'KeyQ', 81, 'q'); await g.sleep(200); const armed = await g.armed(); await end(); await g.sleep(200);
      seen.push([how, two === 2 && left === '' && armed === 'Rally' && await g.armed() === '']);
    }
    return [seen.every(([, done]) => done), seen.map(([how, done]) => `${how} ${done ? 'does both' : 'DOES NOT'}`).join(', ')];
  } },
  { at: 'general', line: 'Tab: to the map, then arrow keys move a ring between regions or settlements; Enter opens a region (or selects a settlement of yours, or sends to another from your selection or the War Camp)', try: async (g) => {
    const tabs = await g.tabToTheMap();
    const mine = await g.walk(true); await g.key('Enter', 'Enter', 13, '\r'); await g.sleep(300);
    const chosen = await g.chosen();
    const foe = await g.walk(false); await g.key('Enter', 'Enter', 13, '\r'); await g.sleep(300);
    const from = await g.marching();
    await g.calm();
    await g.key('Enter', 'Enter', 13, '\r'); await g.sleep(300);
    const camp = await g.marching(); const campId = g.own.find((s) => s.type === 'camp')?.id;
    return [tabs > 0 && chosen === String(mine) && from === `${mine}>${foe}` && camp === `${campId}>${foe}`, `Tab ${tabs} times; Enter chose ${chosen}, then sent ${from}; with nothing chosen ${camp} (the War Camp is ${campId})`];
  } },
  { at: 'two', line: 'Tab: on the map of a battle: to the next of your battles (Shift-Tab: the one before)', try: async (g) => {
    const at = () => g.q(() => { const l = window.__hd.battles.list(); return `${l.findIndex((r) => r.id === window.__hd.battles.focusedId) + 1} of ${l.length}`; });
    await g.q(() => window.__hd.renderer.canvas.focus());
    const seen = [await at()];
    for (const back of [true, false]) { await g.key('Tab', 'Tab', 9, undefined, back ? MOD.shift : 0); await g.sleep(900); seen.push(await at()); }
    return [seen.join() === '2 of 2,1 of 2,2 of 2', seen.join(', then ')];
  } },
];

const TOUCH = [
  { at: 'map', line: 'Drag: the map to move it', try: (g) => g.dragsTheMap() },
  { at: 'map', line: 'Pinch: to zoom (two fingers also move the map)', try: async (g) => {
    const c = { x: g.width * 0.5, y: g.height * 0.45 }; const pair = (d, dx = 0) => [{ x: c.x - d + dx, y: c.y }, { x: c.x + d + dx, y: c.y }];
    const a = await g.view(); await g.twoFingers(pair(40), pair(90)); await g.sleep(700);
    const b = await g.view(); await g.twoFingers(pair(90), pair(40)); await g.sleep(700);
    const n = await g.view(); await g.twoFingers(pair(50, 60), pair(50, -60)); await g.sleep(700);
    const d = await g.view(); const moved = (d.x - n.x) * d.zoom;
    return [b.zoom > a.zoom * 1.5 && n.zoom < b.zoom / 1.5 && moved > 90 && near(d.zoom, n.zoom, n.zoom * 0.05), `${a.zoom.toFixed(1)}, ${b.zoom.toFixed(1)}, ${n.zoom.toFixed(1)} px a hex; side by side they move it ${moved.toFixed(0)} px`];
  } },
  { at: 'map', line: 'Tap: a glowing region to see what it offers', try: (g) => g.opensARegion() },
  { at: 'captain', line: "Ability: the button with your General's emblem (the Militia Captain has none)", try: async (g) => {
    const alone = await g.q(() => document.querySelector('.battle-ability')?.getClientRects().length || 0);
    await g.goTo('general');
    const emblem = await g.q(() => !!document.querySelector('.battle-ability svg'));
    await g.click('.battle-ability'); await g.sleep(300);
    const s = await g.q(() => ({ used: window.__hd.battle.abilityUsed === true, shields: window.__hd.battle.sites.filter((x) => x.bulwarkUntil > window.__hd.battle.t).length }));
    return [alone === 0 && emblem && s.used && s.shields === g.own.length, `the Captain's battle shows ${alone} buttons; the Marshal's shields stand on ${s.shields} of ${g.own.length} settlements`];
  } },
  { at: 'general', line: 'Drag: from one of your settlements to any settlement to send troops', try: (g) => g.sends() },
  { at: 'general', line: 'Size bar: tap 25 / 50 / 75 / 100% to choose how much to send', try: async (g) => {
    const bar = await g.sizeBar();
    return [bar.every(([part, lit, sent]) => lit === part && near(sent, part, 1)), `${bar.map((x) => x.join('/')).join(' ')} (asked/shown/sent, in % of the garrison)`];
  } },
  { at: 'general', line: 'Tap: your settlements to select several, then tap a target', try: (g) => g.choosesSeveral() },
  { at: 'general', line: 'Long-press, then drag: a supply line: a settlement keeps sending troops on its own', try: async (g) => {
    await g.drag(g.me, g.foe, { after: SLOW }); await g.sleep(250);
    const made = await g.lines(); const sent = await g.keepsSending();
    return [made === g.theLine && sent >= 2, `${made || 'none'}, ${sent} sends on its own`];
  } },
  { at: 'general', line: 'Long-press: a source that has a line, then let go (or repeat the drag) to end it', try: async (g) => {
    const seen = [];
    for (const end of [() => g.press(g.me, SLOW), () => g.drag(g.me, g.foe, { after: SLOW })]) {
      await g.drag(g.me, g.foe, { after: SLOW }); await g.sleep(250); seen.push(await g.lines()); await end(); await g.sleep(250); seen.push(await g.lines());
    }
    // what the finger is told while it holds still on such a source: "Let go to remove the supply line, or drag to redirect it"
    await g.drag(g.me, g.foe, { after: SLOW }); await g.sleep(250);
    await g.drag(g.me, g.other, { after: SLOW }); await g.sleep(250);
    const moved = await g.lines(); await g.noLines();
    return [seen.join('|') === `${g.theLine}||${g.theLine}|` && await g.chosen() === '' && moved === `${g.me.id}>${g.other.id}`, `${seen.map((x) => x || 'none').join(', ')}; dragged on to another target: ${moved || 'none'}`];
  } },
  { at: 'general', line: 'Auto: switch on Auto, then plain drags and taps make supply lines', try: (g) => g.auto(() => g.click('.battle-auto')) },
  { at: 'general', line: 'The arrow: green, solid, with a check: you will take it. Red, dashed, with a cross: not enough troops. Grey dotted: no route, so take a closer settlement first', try: (g) => g.arrows() },
  { at: 'general', line: 'Powers: tap a power, then tap the target (Firestorm: tap twice to fire)', try: async (g) => {
    const out = [];
    for (const [id, name, at, taps] of [['rally', 'Rally', g.foe, 1], ['firestorm', 'Firestorm', g.foe, 2], ['bulwark', 'Bulwark', g.me, 1], ['march', 'Forced March', null, 0], ['levy', 'Levy', null, 0]]) {
      await g.click(`.power-btn[aria-label^="${name}"]`); await g.sleep(250);
      for (let i = 0; i < taps; i++) { if (i) out.push([`${id} at the first tap`, !await g.cast(id)]); await g.press(at); await g.sleep(350); }
      out.push([id, await g.cast(id)]);
    }
    return [out.every(([, used]) => used), out.map(([id, used]) => `${id}: ${used ? 'as it says' : 'NOT'}`).join(', ')];
  } },
  { at: 'general', line: 'Pause and speed: the buttons at the top right', try: async (g) => {
    const p = await g.pauses(() => g.click('.battle-pause')); const s = await g.speeds([() => g.click('.battle-speed')]);
    const there = await g.q(() => ['.battle-pause', '.battle-speed'].every((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return (r.left + r.right) / 2 > innerWidth / 2 && r.bottom < innerHeight / 4; }));
    return [p[0] && s[0] && there, `${p[1]}; ${s[1]}; ${there ? 'at the top right' : 'NOT at the top right'}`];
  } },
  { at: 'general', line: 'Tap: an empty spot to clear your selection', try: async (g) => {
    await g.press(g.me); await g.sleep(450); await g.press(g.other); await g.sleep(200);
    const two = await g.chosen(); await g.press(g.empty); await g.sleep(200);
    const left = await g.chosen();
    return [two.split(',').length === 2 && left === '' && await g.marching() === '', `chosen: ${two}, then ${left || 'none'}`];
  } },
];

async function card(open, BASE, ok, sleep, allErrors, { name, width, height, mobile, trials }) {
  const t = await open(`${BASE}/index.html?dev=1&seed=7`, { width, height, mobile, init: 'window.__HD_TEST_NO_PACING = true; window.__HD_TEST_NO_BOON_MOMENTS = true;' });
  const tag = (s) => `controls ${name}: ${s}`;
  const h = hands(t, { mobile, sleep });
  const { q } = h;
  const tried = new Set(trials.map((x) => x.line));
  /** The card on the screen, once `open` has opened it: this player's list, which comes first; every line of it must have its trial, and every trial its line. */
  const readCard = async (from, open, opener) => {
    await open();
    const there = await t.waitFor(() => !!document.querySelector('.controls-modal .hd-controls-col')?.getClientRects().length, 4000);
    const { head, lines } = await q(() => {
      const c = document.querySelector('.controls-modal .hd-controls-col');
      return c ? { head: c.querySelector('h3').textContent, lines: [...c.querySelectorAll('p')].map((p) => { const k = p.querySelector('b').textContent; return `${k}: ${p.textContent.slice(k.length).trim()}`; }) } : { head: '', lines: [] };
    });
    ok(there && head === (mobile ? 'Touch' : 'Mouse and keyboard') && lines.length === trials.filter((x, i) => trials.findIndex((y) => y.line === x.line) === i).length, tag(`the card opens from ${from} and begins with "${head}": ${lines.length} lines`));
    for (const l of lines) if (!tried.has(l)) ok(false, tag(`no trial for the line "${l}": try it here, with real input`));
    for (const l of tried) if (!lines.includes(l)) ok(false, tag(`the card has no line "${l}" any more: its trial must follow the card`));
    await t.clickText('.controls-modal .modal-actions button', 'Got it');
    ok(await t.waitFor(() => !document.querySelector('.controls-modal'), 3000), tag('"Got it" closes it'));
    await sleep(400);
    if (!opener) return;
    if (mobile) {
      const back = () => q((sel) => !!document.activeElement?.matches(sel), opener);
      ok(await back(), tag('closed with a finger, it gives the focus back to its button (a screen reader goes on from there)'));
      // Safari gives a pressed button no focus (PLAN-PHASE18 18Q): the same once more as there
      await q(() => { document.activeElement.blur(); addEventListener('mousedown', window.__noFocus = (e) => { if (e.target.closest?.('button')) e.preventDefault(); }, true); });
      await open(); await t.waitFor(() => !!document.querySelector('.controls-modal'), 4000); await sleep(400);
      await t.clickText('.controls-modal .modal-actions button', 'Got it'); await t.waitFor(() => !document.querySelector('.controls-modal'), 3000); await sleep(400);
      ok(await back(), tag('and where a press gives a button no focus, as on an iPhone, too'));
      await q(() => { removeEventListener('mousedown', window.__noFocus, true); document.activeElement?.blur(); });
      return;
    }
    // a mouse's press leaves the keyboard's focus on nothing (main.js), a card it opened as well; Tab goes on from that button all the same
    // (in Chrome: Safari's engine starts at the top once nothing has the focus, whatever a page does, PLAN-PHASE18 18R)
    const knows = !process.argv.includes('--engine=webkit');
    const on = await q(() => document.activeElement?.tagName); if (knows) { await h.key('Tab', 'Tab', 9); await sleep(150); }
    const [now, next] = await q((sel) => {
      const all = [...document.querySelectorAll('button, select, input, [tabindex="0"]')].filter((e) => e.getClientRects().length && !e.disabled && !e.closest('[inert]')); const name = (e) => e && (e.getAttribute('aria-label') || e.id || e.tagName);
      return [name(document.activeElement), name(all[all.findIndex((e) => e.matches(sel)) + 1])];
    }, opener);
    await q(() => document.activeElement.blur());
    ok(on === 'BODY' && (now === next || !knows), tag(`closed with the mouse, it leaves the focus on ${on === 'BODY' ? 'nothing' : on}${knows ? `, and Tab goes on from there ("${now}"${now === next ? '' : `, not "${next}"`})` : ''}`));
  };
  const g = {
    ...h, sleep, width, height,
    click: (sel) => t.clickSel(sel),
    clickText: (sel, text) => t.clickText(sel, text),
    shows: (sel, yes = true) => t.waitFor((s, want) => !!document.querySelector(s)?.getClientRects().length === want, 4000, sel, yes),
    view: (at) => q((p) => { const c = window.__hd.camera; const under = p ? c.screenToWorld(p.x, p.y) : null; return { x: c.x, y: c.y, zoom: c.zoom, under: under && { x: under.x, y: under.y } }; }, at || null),
    /** The region's card, if it is on the screen (closed, it keeps the words it had). */
    regionCard: () => q(() => {
      const c = [...document.querySelectorAll('.region-card')].find((n) => n.getClientRects().length); if (!c) return { name: '', offer: '' };
      return { name: c.querySelector('.region-card-name').textContent, offer: [...c.querySelectorAll('.region-card-action')].filter((b) => b.getClientRects().length && !b.disabled).map((b) => b.textContent.trim()).join() };
    }),
    news: () => q(() => [...document.querySelectorAll('.toast:not(.is-out) .toast-message')].map((n) => n.textContent).join(' | ')),
    chosen: () => q(() => window.__hd.selection().sort().join()),
    lines: () => q(() => window.__hd.supplyInfo().lines.map((l) => `${l.from}>${l.to}`).join()),
    marching: () => q(() => [...new Set(window.__hd.battle.squads.map((s) => `${s.from}>${s.to}`))].sort().join()),
    armed: () => q(() => [...document.querySelectorAll('.power-btn.is-armed, .battle-ability.is-armed')].map((n) => n.getAttribute('aria-label').split(/[,.(]/)[0].trim()).join()),
    cast: (id) => q((p) => window.__hd.battle.cooldowns[p] > window.__hd.battle.t, id),
    sizeShown: () => q(() => Number(/\d+/.exec(document.querySelector('.send-fraction-btn[aria-pressed="true"]')?.getAttribute('aria-label') || '0')?.[0])),
    async noLines() { await q(() => { window.__hd.battle.supply = []; }); },
    /** How many a drag sends, and what part of the garrison that was (in %: it grows while a slow machine drags). */
    async drags() {
      let before;
      for (let i = 0; i < 3; i += 1) { // (a busy machine may hold the finger still so long that it means a supply line: once more, then)
        before = await q(() => window.__hd.battle.stats.sent); await h.drag(g.me, g.foe); await sleep(250);
        if (!mobile || i === 2 || !await q(() => window.__hd.battle.supply.length)) break;
        await g.noLines(); await h.calm();
      }
      const [sent, left] = await q((b, id) => [window.__hd.battle.stats.sent - b, window.__hd.battle.sites.find((x) => x.id === id).troops], before, g.me.id);
      return { sent: Math.round(sent), part: Math.round((100 * sent) / (sent + left)) };
    },
    async sendsOnce() { return (await g.drags()).sent; },
    async sizeBar() {
      const out = [];
      for (const part of [25, 50, 75, 100]) { await h.calm(); await g.click(`.send-fraction-btn[aria-label="Send ${part}%"]`); await sleep(120); out.push([part, await g.sizeShown(), (await g.drags()).part]); }
      return out;
    },
    /** Runs `fn` with the battle at three times its speed (nothing here depends on how fast it goes). */
    async fast(fn) { await q(() => window.__hd.battles.setSpeed(3)); try { return await fn(); } finally { await q(() => window.__hd.battles.setSpeed(1)); } },
    /** How often a line sends on its own, up to twice. */
    keepsSending: () => g.fast(async () => {
      const count = () => q(() => window.__hd.battle.stats.sent);
      let n = 0; let was = await count();
      for (let i = 0; i < 40 && n < 2; i++) { await sleep(150); const now = await count(); if (now > was) { n += 1; was = now; } }
      return n;
    }),
    /** Presses Tab from the first button until the map has the focus: how many times; 0 when it never gets there. */
    async tabToTheMap() {
      await q(() => { [...document.querySelectorAll('button')].find((b) => b.getClientRects().length).focus(); });
      for (let i = 1; i <= 30; i++) { await h.key('Tab', 'Tab', 9); await sleep(80); if (await q(() => document.activeElement?.id === 'world')) return i; }
      return 0;
    },
    /** The arrows, until the ring stands on a settlement that is the player's, or is not. */
    async walk(mine) {
      for (let i = 0; i < 14; i++) {
        const [k, vk] = [['ArrowUp', 38], ['ArrowRight', 39], ['ArrowDown', 40], ['ArrowLeft', 37]][(i >> 1) % 4];
        await h.key(k, k, vk); await sleep(140);
        const [id, own] = await q(() => { const s = window.__hd.battle.sites[window.__hd.siteCursor()]; return s ? [s.id, s.owner === 0] : [null, null]; });
        if (id != null && own === mine) return id;
      }
      return null;
    },
    async dragsTheMap() {
      const at = { x: width * 0.6, y: height * 0.5 };
      const a = await g.view(); await h.drag(at, { x: at.x - 130, y: at.y - 80 }); await sleep(900);
      const b = await g.view(); const [dx, dy] = [(b.x - a.x) * b.zoom, (b.y - a.y) * b.zoom];
      return [dx > 100 && dy > 55 && near(a.zoom, b.zoom, 0.01), `130 to the left and 80 up: the land goes ${dx.toFixed(0)} and ${dy.toFixed(0)} px with it`];
    },
    async opensARegion() {
      const id = await q(() => { const n = window.__hd.challengeNext(); window.__hd.flyToRegion(n, undefined, 300); return n; }); await sleep(900);
      const [at, want] = await q((n) => [window.__hd.regionScreenPos(n), window.__hd.world.regions[n].name], id);
      await h.press(at); await sleep(700);
      const s = await g.regionCard();
      await q(() => { document.querySelector('.region-card-close')?.click(); }); await sleep(400);
      return [s.name === want && /Attack|Surrender/.test(s.offer), `the card of "${s.name}" offers "${s.offer}" (pressed: "${want}")`];
    },
    async sends() {
      const sent = await g.sendsOnce(); const m = await g.marching();
      return [m === g.theLine && sent > 0, `${sent} of 100 march ${m}`];
    },
    async choosesSeveral() {
      await h.press(g.me); await sleep(450); await h.press(g.other); await sleep(300);
      const two = await g.chosen(); await h.press(g.foe); await sleep(300);
      const m = await g.marching(); const want = [g.me, g.other].map((s) => `${s.id}>${g.foe.id}`).sort().join();
      return [two === [g.me.id, g.other.id].sort().join() && m === want && await g.chosen() === '', `chosen: ${two}; then march ${m}`];
    },
    /** Auto: a plain drag and a press on a chosen settlement's target make lines; off again, a drag sends once. */
    async auto(toggle) {
      const on = () => q(() => window.__hd.supplyInfo().auto);
      const a = await on(); await toggle(); await sleep(250); const b = await on();
      await h.drag(g.me, g.foe); await sleep(250); const dragged = await g.lines(); await g.noLines(); await sleep(300);
      await h.press(g.other); await sleep(300); await h.press(g.foe); await sleep(300); const pressed = await g.lines(); await g.noLines();
      await toggle(); await sleep(250); const c = await on(); await h.calm();
      const sent = await g.sendsOnce(); const left = await g.lines();
      return [!a && b && !c && dragged === g.theLine && pressed === `${g.other.id}>${g.foe.id}` && sent > 0 && left === '', `a drag: ${dragged || 'none'}, a press: ${pressed || 'none'}; off again: ${left || 'none'}, ${sent} sent`];
    },
    async pauses(toggle) {
      const clock = () => q(() => window.__hd.battle.t);
      await toggle(); await sleep(200); const a = await clock(); await sleep(500); const b = await clock();
      const [said, card] = await q(() => [!!document.querySelector('.battle-paused-tag:not([hidden])')?.getClientRects().length, document.documentElement.hasAttribute('data-dialog')]); // (a card stops the clock too)
      await toggle(); await sleep(200); const c = await clock(); await sleep(500); const d = await clock();
      return [a === b && said && !card && d > c + 0.3, `the clock stands (${(b - a).toFixed(1)} s in half a second)${card ? ' because A CARD OPENED' : said ? '' : ' and NOTHING SAYS Paused'}, then runs (${(d - c).toFixed(1)} s)`];
    },
    /** Every way to change the speed goes through 1x, 2x, 3x and back, and the battle's clock keeps to it. */
    async speeds(ways) {
      const words = () => q(() => document.querySelector('.battle-speed').textContent.trim());
      const oneLook = async () => { const [a, ta] = [await q(() => window.__hd.battle.t), Date.now()]; await sleep(700); const b = await q(() => window.__hd.battle.t); return (b - a) / ((Date.now() - ta) / 1000); };
      const pace = async (want) => { // (a machine that is busy for a moment runs a battle slower than its speed says, never faster: up to four looks)
        let best = 0;
        for (let k = 0; k < 4; k++) { const p = await oneLook(); if (Math.abs(p - want) < Math.abs(best - want)) best = p; if (near(best, want, 0.35)) break; }
        return best;
      };
      const out = [];
      for (const way of ways) for (const want of [2, 3, 1]) { await way(); await sleep(200); out.push([want, await words(), await pace(want)]); }
      return [out.every(([want, w, p]) => w === `${want}×` && near(p, want, 0.35)), out.map(([, w, p]) => `${w}: ${p.toFixed(1)}`).join(', ')];
    },
    /** The three arrows while the hand holds them, and whether what the first two say comes true. */
    async arrows() {
      const look = () => q(() => { const d = window.__hd.dragInfo(); const tip = document.querySelector('.tooltip'); return d && { ...d, tip: tip && !tip.hidden ? tip.textContent : '' }; });
      const hue = (c) => { const n = parseInt(String(c).replace('#', ''), 16); const [r, gr, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; return Math.max(r, gr, b) - Math.min(r, gr, b) < 40 ? 'grey' : gr > r && gr > b ? 'green' : r > gr && r > b ? 'red' : 'other'; };
      const seen = {};
      await g.key('4', 'Digit4', 52, '4'); // (all of a garrison goes)
      await g.click('.send-fraction-btn[aria-label="Send 100%"]');
      for (const [what, troops] of [['yes', 20], ['no', 400]]) {
        await h.calm(); await q((id, n) => { window.__hd.battle.sites[id].troops = n; }, g.foe.id, troops);
        const d = await h.drag(g.me, g.foe, { onHold: look }); await sleep(300);
        await g.fast(() => t.waitFor(() => window.__hd.battle.squads.length === 0, 15000));
        seen[what] = { ...d, hue: d && hue(d.color), taken: await q((id) => window.__hd.battle.sites[id].owner === 0, g.foe.id) };
        await q((id, was) => { window.__hd.battle.sites[id].owner = was; }, g.foe.id, g.foe.owner);
      }
      // the others all belong to the rival now: what lies behind a settlement of theirs has no route
      const far = await q(async (from, clear) => {
        const m = await import(new URL('game/battle/sim.js', document.baseURI).href); const b = window.__hd.battle;
        window.__was = b.sites.map((s) => s.owner); for (const s of b.sites) if (s.owner !== 0) s.owner = 1;
        return clear.find((s) => s.owner !== 0 && !m.canRoute(b, 0, from, s.id)) || null;
      }, g.me.id, g.clear);
      if (far) { await h.calm(); const d = await h.drag(g.me, far, { onHold: look }); await sleep(300); seen.never = { ...d, hue: d && hue(d.color), sent: await g.marching() }; }
      await q(() => { for (const [i, o] of window.__was.entries()) window.__hd.battle.sites[i].owner = o; });
      const say = (s) => (s ? `${s.hue} ${s.shape} ${s.mark || 'no mark'} "${s.word}" ("${s.tip}")` : 'none');
      const { yes, no, never } = seen;
      return [yes.hue === 'green' && yes.shape === 'solid' && yes.mark === 'check' && yes.word === 'Capture' && /capture/.test(yes.tip) && yes.taken
        && no.hue === 'red' && no.shape === 'dashed' && no.mark === 'cross' && !no.taken
        && !!never && never.hue === 'grey' && never.shape === 'dotted' && /route/i.test(never.tip) && never.sent === '',
      `${say(yes)}: ${yes.taken ? 'taken' : 'NOT TAKEN'}; ${say(no)}: ${no.taken ? 'TAKEN' : 'not taken'}; ${say(never)}: ${never ? never.sent || 'nobody marches' : 'no such settlement on the screen'}`];
    },
    /** Into the battle a trial needs: one the Militia Captain leads; one the Marshal leads; the Marshal's and a second beside it. */
    async goTo(where) {
      if (g.where === where) return;
      const [before, leader, n] = [g.where, where === 'general' ? 'the Marshal' : 'the Captain', where === 'two' ? 2 : 1];
      g.where = where;
      if (before) {
        await t.clickSel('.battle-map'); await t.waitFor(() => window.__hd.scene === 'world', 12000); await sleep(400);
        if (where === 'general') await q(() => { for (const r of window.__hd.battles.list()) window.__hd.battles.remove(r.id); });
      }
      await q(async (marshal) => {
        const hd = window.__hd; for (const b of document.querySelectorAll('.toasts .toast-close')) b.click();
        const { attackableFrontier, playerBattleStats, enemyBattleStats } = await import(new URL('game/meta/progression.js', document.baseURI).href);
        const { buildArena } = await import(new URL('game/battle/arena.js', document.baseURI).href);
        const count = (id) => { try { const all = buildArena(hd.world, hd.state.owner, id, playerBattleStats(hd.state, hd.world, id), enemyBattleStats(hd.world, hd.state, id)).sites; const own = all.filter((s) => s.owner === 0).length; return [own, all.length - own]; } catch { return [0, 0]; } };
        const few = new Map(attackableFrontier(hd.state, hd.world).map((id) => [id, count(id)[0] < 3 || count(id)[1] < 4])); // (the War Camp alone is too little to handle; and something of theirs must lie behind something else)
        const fights = () => [...document.querySelectorAll('.region-card-action')].some((n) => n.getClientRects().length && n.textContent.trim() === 'Attack');
        for (const id of attackableFrontier(hd.state, hd.world).sort((x, y) => few.get(x) - few.get(y) || hd.world.regions[x].tier - hd.world.regions[y].tier || x - y)) { // (one that does not surrender)
          hd.selectRegion(id); await new Promise((r) => { setTimeout(r, 300); }); if (fights()) break;
        }
        const pick = document.querySelector('.region-card-commander-select'); pick.value = marshal ? 'marshal' : ''; pick.dispatchEvent(new Event('change', { bubbles: true }));
      }, where === 'general');
      await sleep(900); await t.clickText('.region-card-action', 'Attack');
      ok(await t.waitFor((k) => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live' && window.__hd.battles.list().length === k, 20000, n), tag(`a battle that ${leader} leads is on${n > 1 ? `, beside another (${n})` : ''}`));
      await sleep(600); await h.calm();
      if (where === 'two') return;
      const { own, clear } = await h.field(); const mine = clear.filter((s) => s.owner === 0);
      const reach = await q(async (from) => { const m = await import(new URL('game/battle/sim.js', document.baseURI).href); return window.__hd.battle.sites.filter((s) => s.owner !== 0 && m.canRoute(window.__hd.battle, 0, from, s.id)).map((s) => s.id); }, mine[0]?.id ?? 0);
      const foe = clear.filter((s) => reach.includes(s.id)).sort((a, b) => (a.type === 'keep') - (b.type === 'keep') || Math.hypot(a.x - mine[0].x, a.y - mine[0].y) - Math.hypot(b.x - mine[0].x, b.y - mine[0].y))[0]; // (with the keep the battle would be over)
      if (!g.helped) { g.helped = true; await readCard('a battle\'s "?"', () => t.clickSel('.hd-help'), '.hd-help'); await h.calm(); }
      Object.assign(g, { own, clear, me: mine[0], other: mine[1], foe, theLine: `${mine[0]?.id}>${foe?.id}`, empty: await h.openGround(62, 0) });
      ok(mine.length >= 2 && !!foe && !!g.empty, tag(`with settlements to handle (${mine.length} of ${own.length} of yours, ${clear.length - mine.length} others)`));
    },
  };
  try {
    ok(await t.atTitle(), tag('boots'));
    ok(await t.clickText('button', 'New Realm'), tag('New Realm'));
    ok(await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('the world is up'));
    await q(() => {
      const hd = window.__hd; hd.hideDev(true); const s = hd.state.settings; s.hints = false; s.leaderVoices = false;
      hd.conquerRegions(3); hd.state.stats.battlesWon = 5; Object.assign(hd.state.upgrades, { rally: 3, firestorm: 3, bulwark: 3, march: 3, levy: 3 });
    });
    await sleep(2500);
    await q(() => { for (const b of document.querySelectorAll('.toasts .toast-close')) b.click(); });
    await readCard('Settings', async () => { await t.clickSel('.hud .btn-icon[aria-label="Settings"]'); await t.waitFor(() => !!document.querySelector('.settings:not([hidden])'), 3000); await t.clickSel('.settings-controls'); });
    await t.clickSel('.settings-close'); await sleep(400);
    const wanted = new RegExp(process.env.CONTROLS_LINE || '');
    for (const x of trials.filter(({ line }) => wanted.test(line))) {
      if (x.at !== 'map' && g.where === undefined) await q(() => { window.__hd.state.settings.reduceMotion = true; document.documentElement.classList.add('reduce-motion'); }); // the view cuts to a battle instead of flying to it
      if (x.at !== 'map') { await g.goTo(x.at); await h.calm(); await q(() => { window.__hd.battle.supply = []; window.__hd.battle.abilityUsed = false; }); await h.key('Escape', 'Escape', 27); }
      let out;
      try { out = await x.try(g); } catch (e) { out = [false, String(e && e.stack).slice(0, 400)]; }
      ok(out[0], tag(`${x.line} [${out[1]}]`));
    }
  } catch (e) {
    ok(false, tag(`unexpected error: ${e && e.stack}`));
  } finally {
    const errs = t.unexpected();
    ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs[0]}` : ''}`));
    allErrors.push(...errs.map((e) => `[controls ${name}] ${e}`));
    await t.page.close();
  }
}

export async function controlsCardChecks({ launch, BASE, ok, sleep, allErrors }) {
  console.log('\n== every line of the Controls card tried with real input (a mouse and a keyboard, a touch screen) ==');
  const open = makeOpen(launch, sleep);
  const only = process.env.CONTROLS_ONLY;
  const pages = [{ name: 'mouse', width: 1280, height: 720, mobile: false, trials: MOUSE }, { name: 'touch', width: 390, height: 844, mobile: true, trials: TOUCH }];
  await Promise.all(pages.filter((p) => !only || only === p.name).map((p) => card(open, BASE, ok, sleep, allErrors, p)));
}
