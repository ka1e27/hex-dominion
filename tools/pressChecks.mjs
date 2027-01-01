// Real-browser checks for the rules of a press (game/ui/press.js, PLAN-PHASE17 17L; run by tools/check.mjs, `--only=presses`): three pages side by side, seed 7
// (PRESSES_ONLY=map|battle|phone|guard runs one).
// Real clicks, taps and keys; dev hooks only set the stage and read state. "Double" is two presses at one place about a tenth of a second apart.
//   map      1. a double click on Festival, Hire (or Enter held), Train, Heal, a Boon's Reroll and a contract's Reroll pays once; a click of its own pays again
//            2. a panel the player opens answers at once, and what costs gold counts every click; Escape held closes one thing, not what lies under it too
//            3. a double click on the founding's Next turns one page
//            4. on the map it opens a card, attacks nobody, and does not close it again; nor does Enter held there attack, but pressed again it does, however soon
//            5. a button of the region's card, and a battle's chip in the tray, held while a war band's line or a battle's end would move them: the press counts
//   battle   6. a held key acts once (Space, a power, Enter's send)       7. a double click arms a power, and spends one use of an ability that has two
//            8. taps that go on after the last blow do not skip the victory; the Enter that comes as the result card opens does not press Continue
//            9. a double click on Continue: the Relic's moment plays, a key skips it, and the draft after it takes neither that key nor a click on its way;
//               an Escape on its way, or held, closes neither the draft nor the ending
//           10. the card of a Quick Conquest that was lost: a click on its way as it opens does not attack
//   phone   11. one tap low on the map opens the card under the finger and presses nothing on it; two taps leave it open
//           12. a double tap on Scout pays for the scout alone; so does a second tap for want of an answer, or just as it comes (a slow phone)
//           13. a double tap on Continue leaves the Boon to choose, also on a page that is busy between the two; a tap from before the result card came,
//               heard late, does not press it        14. on the founding's Next, or on Back, a double tap turns one page
//   guard    first of all, on an empty page: the shift guard that watches every page of every section reports a control's picture that is built again and again,
//            and not one that shows what a press elsewhere has changed
import { makeOpen, settledCentre } from './robustChecks.mjs';

async function begin(open, url, opts, sleep) {
  const t = await open(url, opts);
  const p = t.page;
  const { mobile = false } = opts;
  const touch = (type, touchPoints, when) => p.send('Input.dispatchTouchEvent', { type, touchPoints, ...(when ? { timestamp: when / 1000 } : {}) });
  const button = (type, at, buttons, when) => p.send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: 'left', buttons, clickCount: 1, timestamp: when / 1000 });
  const down = (x, y) => (mobile ? touch('touchStart', [{ x, y, id: 1 }]) : p.mouse('mousePressed', x, y, 'left', 1));
  const up = (x, y) => (mobile ? touch('touchEnd', []) : p.mouse('mouseReleased', x, y, 'left', 0));
  // A finger does not wait for the page: every event goes out at its own time, however busy that is.
  const presses = async (at, gaps) => {
    if (!mobile) await p.mouse('mouseMoved', at.x, at.y, 'none', 0);
    const sent = [];
    for (const gap of [...gaps, 0]) {
      sent.push(down(at.x, at.y));
      await sleep(40);
      sent.push(up(at.x, at.y));
      await sleep(gap);
    }
    await Promise.all(sent);
  };
  const ignored = (list) => p.eval((l) => { window.__shiftSkip = l; }, list); // what such a press lands on may still be sliding in or out: the shift guard looks away
  t.press = (at) => presses(at, []);
  /** A press the game must ignore. */
  t.stale = async (at) => { await ignored([true]); await presses(at, []); };
  /** The same, for one the page hears of only now (it was busy): the finger did it at `when` (Date.now()'s clock). */
  t.staleSince = async (at, when) => {
    await ignored([true]);
    if (mobile) { await touch('touchStart', [{ x: at.x, y: at.y, id: 1 }], when); await touch('touchEnd', [], when + 40); }
    else { await button('mousePressed', at, 1, when); await button('mouseReleased', at, 0, when + 40); }
  };
  /** Two presses, `gap` ms from one to the next. */
  t.double = async (at, gap = 150) => { await ignored([false, true]); await presses(at, [gap - 40]); await sleep(250); };
  /** The middle of the first visible `sel` (with this text), scrolled into view and at rest. */
  t.at = (sel, text = '') => settledCentre(() => p.eval((s, x) => {
    const e = [...document.querySelectorAll(s)].find((b) => b.getClientRects().length && !b.closest('[hidden]') && b.textContent.toLowerCase().includes(x));
    if (!e) return null;
    e.scrollIntoView({ block: 'nearest' });
    const r = e.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, sel, text.toLowerCase()), sleep, p);
  t.doubleOn = async (sel, text, gap) => { const at = await t.at(sel, text); if (at) await t.double(at, gap); return !!at; };
  t.pressOn = async (sel, text) => { const at = await t.at(sel, text); if (at) { await t.press(at); await sleep(250); } return !!at; };
  /** A key that goes down `n` times (the first press and its repeats, 33 ms apart; `first` ms before those start) before it comes up. */
  t.hold = async (key, code, vk, n = 1, first = 120, after = 150) => {
    const a = { key, code, windowsVirtualKeyCode: vk, text: key === 'Enter' ? '\r' : key.length === 1 ? key : undefined };
    for (let i = 0; i < n; i++) { await p.send('Input.dispatchKeyEvent', { type: 'keyDown', ...a, autoRepeat: i > 0 }); await sleep(i ? 33 : first); }
    await p.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk });
    await sleep(after);
  };
  t.enter = async (moments = false) => {
    await t.atTitle();
    await p.eval((m) => { window.__HD_TEST_NO_BOON_MOMENTS = !m; window.__HD_TEST_NO_PACING = true; }, moments);
    if (!await t.clickText('.title-btn', 'Continue')) await t.clickSel('.title-btn');
    const there = await t.waitFor(() => window.__hd.scene === 'world', 15000);
    await p.eval(async () => {
      const hd = window.__hd;
      hd.state.settings.hints = false;
      window.__P = await import(new URL('game/meta/progression.js', document.baseURI).href);
      window.__R = await import(new URL('game/meta/renownState.js', document.baseURI).href);
      window.__front = () => window.__P.frontier(hd.state, hd.world).filter((i) => window.__P.attackable(hd.state, hd.world, i));
      window.__own = () => hd.state.owner.flatMap((o, i) => (o === 0 ? [i] : []));
      window.__open = (sel) => { const e = document.querySelector(sel); return !!e && !e.closest('[hidden]') && e.getClientRects().length > 0; };
      /** The hardest frontier region that is no capital: a win there drafts a Boon (an Easy one does not). */
      window.__hard = () => window.__front().filter((i) => !hd.world.regions[i].isCapital).sort((a, b) => window.__P.difficulty(hd.state, hd.world, a).ratio - window.__P.difficulty(hd.state, hd.world, b).ratio)[0];
    });
    return there;
  };
  t.battle = async (id) => {
    await p.eval((i) => { window.__hd.selectRegion(i); window.__hd.startBattle(i); }, id);
    return t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 30000);
  };
  /** Opens the founding ceremony; the answer tells which page it is on. */
  t.founding = async () => {
    await p.eval(() => window.__hd.completeRealm());
    await sleep(500);
    await p.eval(async () => { window.__hd.selectRegion(null); document.querySelector('.hud-btn[aria-label^="Realm"]').click(); await new Promise((r) => setTimeout(r, 300)); [...document.querySelectorAll('.realm button')].find((x) => /Found a Dynasty/.test(x.textContent)).click(); });
    await sleep(700);
    return () => p.eval(() => document.querySelector('.ceremony').dataset.page);
  };
  t.isOpen = (sel) => p.eval((s) => window.__open(s), sel);
  t.opens = (sel, ms = 15000) => t.waitFor((s) => window.__open(s), ms, sel);
  return t;
}

async function map(open, BASE, ok, sleep, allErrors) {
  const t = await begin(open, `${BASE}/index.html?dev=1&seed=7`, { width: 1280, height: 800 }, sleep);
  const p = t.page;
  const say = (s) => `presses map: ${s}`;
  const spent = () => p.eval(() => window.__hd.state.renown.spent);
  try {
    ok(await t.enter(), say('the game starts'));
    await p.eval(() => { const hd = window.__hd; hd.conquerRegions(6); hd.grantGold(1e6); window.__R.earnRenown(hd.state, 90, 'deed'); });
    await sleep(900);

    // --- 1. what costs Renown is paid once
    await p.eval(() => window.__hd.selectRegion(window.__own()[1]));
    await sleep(500);
    const s0 = await spent();
    await t.doubleOn('.region-card-festival');
    const s1 = await spent();
    await sleep(800);
    await t.pressOn('.region-card-festival');
    const s2 = await spent();
    ok(s1 - s0 === 3 && s2 - s1 === 8, say(`a double click on Festival holds one, for 3 Renown, and a click of its own the next, for 8 (${s1 - s0}, ${s2 - s1})`));
    const generals = async () => { await p.eval(() => { window.__hd.selectRegion(null); document.querySelector('.hud-generals').click(); }); await sleep(500); };
    await generals();
    const roster = () => p.eval(() => { const g = window.__hd.state.generals.roster; return { n: g.length, levels: g.reduce((a, x) => a + x.level, 0) }; });
    const g0 = await roster();
    await p.eval(() => document.querySelector('.generals-hire').focus({ preventScroll: true }));
    await t.hold('Enter', 'Enter', 13, 12); // (a held key clicks on and on)
    const gk = await roster();
    await p.eval((n) => { window.__hd.state.generals.roster.length = n; document.querySelector('.generals-close').click(); }, g0.n);
    await sleep(500);
    await generals();
    await t.doubleOn('.generals-hire');
    const g1 = await roster();
    ok(gk.n === g0.n + 1 && g1.n === g0.n + 1, say(`Enter held on Hire, or a double click on it, hires one General (${g0.n} -> ${gk.n}; ${g0.n} -> ${g1.n})`));
    await sleep(500);
    const s3 = await spent();
    await t.doubleOn('.general-train');
    const g2 = await roster();
    await sleep(800);
    await t.doubleOn('.general-train'); // (the first level opened a skill to choose, and the button went down: now it stays under the pointer)
    const g3 = await roster();
    ok(g2.levels === g1.levels + 1 && g3.levels === g2.levels + 1 && await spent() - s3 === 6, say(`a double click on Train trains one level, and another one the next (${g1.levels} -> ${g2.levels} -> ${g3.levels}, ${await spent() - s3} Renown)`));
    // a neighbour that takes the place of what was pressed: the General is well, Heal goes, and Respec slides under the pointer
    await p.eval(() => { const g = window.__hd.state.generals.roster[0]; g.level = 5; g.skills = [0]; g.woundedUntil = Date.now() + 36e5; });
    await t.opens('.general-heal', 4000);
    const heal = await t.at('.general-heal');
    heal.x += await p.eval(() => [...document.querySelectorAll('.general-heal')].find((b) => b.getClientRects().length).offsetWidth / 2 - 5);
    const sh = await spent();
    await t.double(heal);
    const well = await p.eval(() => { const g = window.__hd.state.generals.roster[0]; return { wounded: !!g.woundedUntil, skills: g.skills.join() }; });
    ok(!well.wounded && well.skills === '0' && await spent() - sh === 2, say(`a double click near the edge of Heal heals, and does not press Respec, which slides there (${JSON.stringify(well)}, ${await spent() - sh} Renown)`));
    await p.eval(() => { document.querySelector('.generals-close').click(); window.__hd.offerBoons(['engineers', 'veterans', 'oathkeeper']); window.__hd.services.boons.openPending(); });
    await sleep(700);
    const offer = () => p.eval(() => { const b = window.__hd.state.boons2; return { choices: b.pending ? b.pending.choices.map((c) => c.id || c).join() : '', owned: b.owned.length }; });
    const s4 = await spent();
    const o0 = await offer();
    const at = await t.at('.boon-reroll');
    await t.double(at);
    const o1 = await offer();
    ok(o1.choices !== o0.choices && o1.owned === o0.owned && await spent() - s4 === 1, say(`a double click on Reroll pays 1 Renown and shows its offer (${o0.choices} -> ${o1.choices})`));
    await sleep(800);
    await t.press(at);
    await sleep(250);
    ok((await offer()).choices !== o1.choices, say('and a click of its own deals the next'));
    await p.eval(() => { document.querySelector('.boon-later').click(); document.querySelector('.hud-regions').click(); });
    await sleep(600);
    const contracts = () => p.eval(() => window.__hd.state.bounties.slots.map((c) => (c ? c.id : '-')).join());
    const c0 = await contracts();
    const s5 = await spent();
    ok(await t.doubleOn('.bounty-reroll') && await contracts() !== c0 && await spent() === s5, say(`a double click on a contract's free Reroll costs nothing (${await spent() - s5} Renown)`));
    await p.eval(() => document.querySelector('.regions-close').click());
    await sleep(700);

    // --- 2. what the player opens answers at once, and what costs gold counts every click
    const levels = () => p.eval(() => Object.values(window.__hd.state.upgrades).reduce((a, x) => a + (Number(x) || 0), 0));
    const council = await t.at('.hud-btn[aria-label^="War Council"]');
    await t.press(council);
    await sleep(500);
    const buy = await t.at('.upgrade-card-buy');
    await p.eval(() => document.querySelector('.council-close').click());
    await sleep(700);
    const l0 = await levels();
    await t.press(council);
    await sleep(120);
    await t.press(buy);
    await sleep(250);
    const l1 = await levels();
    for (let i = 0; i < 5; i++) { await t.press(buy); await sleep(110); }
    await sleep(250);
    const l2 = await levels();
    ok(l1 === l0 + 1 && l2 === l1 + 5, say(`an upgrade pressed 0.15 s after the War Council opened is bought, and five quick clicks buy five (${l0} -> ${l1} -> ${l2} levels)`));
    // Escape held: the building chooser in a region's card, the key list over Settings
    await p.eval(() => { document.querySelector('.council-close').click(); window.__hd.selectRegion(window.__own()[1]); });
    await sleep(600);
    await t.pressOn('.region-card .works-build');
    const layers = [await t.isOpen('.works-chooser')];
    await t.hold('Escape', 'Escape', 27, 20);
    layers.push(!await t.isOpen('.works-chooser') && await t.isOpen('.region-card'));
    await t.hold('Escape', 'Escape', 27);
    layers.push(!await t.isOpen('.region-card'));
    await p.eval(() => { [...document.querySelectorAll('button[aria-label*="Settings"]')].find((b) => b.getClientRects().length).click(); });
    await sleep(600);
    await p.eval(() => { [...document.querySelectorAll('.settings button')].find((b) => /keyboard/i.test(b.textContent)).click(); });
    await sleep(400);
    layers.push(await t.isOpen('.keybind'));
    await t.hold('Escape', 'Escape', 27, 20);
    layers.push(!await t.isOpen('.keybind') && await t.isOpen('.settings'));
    await t.hold('Escape', 'Escape', 27);
    layers.push(!await t.isOpen('.settings'));
    ok(layers.every(Boolean), say(`Escape held closes one thing: the building chooser, not the card it is in; the key list, not Settings; pressed again, those too (${layers})`));

    // --- 4. the map: a double click where the card's Attack button will be, and one where no card comes
    const spot = await p.eval(async () => {
      const hd = window.__hd;
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      for (const id of window.__front()) {
        hd.selectRegion(id);
        await wait(700);
        const b = document.querySelector('.region-card-action:not([hidden])').getBoundingClientRect();
        const to = { x: b.left + b.width / 2, y: b.top + b.height / 2 };
        hd.selectRegion(null);
        hd.flyToRegion(id, 24, 1);
        await wait(400);
        const q = hd.regionScreenPos(id);
        hd.camera.x += (q.x - to.x) / hd.camera.zoom;
        hd.camera.y += (q.y - to.y) / hd.camera.zoom;
        await wait(400);
        const z = hd.regionScreenPos(id);
        if (Math.hypot(z.x - to.x, z.y - to.y) < 6) return { id, name: hd.world.regions[id].name, x: z.x, y: z.y }; // (the map's edge may stop the camera on the way)
      }
      return null;
    });
    const shown = () => p.eval(() => ({ scene: window.__hd.scene, card: window.__open('.region-card') ? document.querySelector('.region-card-name').textContent : '', battles: window.__hd.battles.list().length }));
    if (spot) { await t.double(spot); await sleep(400); }
    const m = await shown();
    ok(!!spot && m.scene === 'world' && m.card === spot.name && m.battles === 0, say(`a double click on the map where Attack will be opens the card, and no battle (${JSON.stringify(m)})`));
    const open4 = spot && await p.eval(async (id) => {
      const hd = window.__hd;
      hd.selectRegion(null);
      hd.flyToRegion(id, 24, 1);
      await new Promise((r) => setTimeout(r, 500));
      return hd.regionScreenPos(id);
    }, spot.id);
    if (open4) { await t.double(open4); await sleep(600); }
    const m2 = await shown();
    ok(!!open4 && m2.card === spot.name, say(`one where no card comes opens it and leaves it open (${JSON.stringify(m2)})`));
    // and by keyboard: the card it opens takes the focus, on Attack
    await p.eval(() => {
      window.__enters = [];
      addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.repeat) { const k = { at: e.timeStamp, seen: 0 }; window.__enters.push(k); requestAnimationFrame(() => requestAnimationFrame(() => { k.seen = performance.now(); })); } }, true);
    });
    const cursor = async () => {
      await p.eval(() => { window.__hd.selectRegion(null); document.querySelector('#world').focus({ preventScroll: true }); });
      await sleep(500);
      await t.hold(']', 'BracketRight', 221);
      await sleep(700);
    };
    await cursor();
    await t.hold('Enter', 'Enter', 13, 30); // (a second and more: what has come under a finger counts for new presses after 0.7 s, never for this one)
    const m3 = await shown();
    ok(!!m3.card && m3.scene === 'world' && m3.battles === 0 && await p.eval(() => document.activeElement.classList.contains('region-card-action')), say(`Enter held on the map opens the card and attacks nobody (${JSON.stringify(m3)})`));
    await cursor();
    await p.eval(() => { window.__enters.length = 0; });
    await t.hold('Enter', 'Enter', 13, 1, 40, 0);
    await t.waitFor(() => window.__enters[0].seen > 0, 5000);
    if (await p.eval(() => window.__enters[0].seen - window.__enters[0].at > 350)) await sleep(350); // (a page that took so long to answer: nobody has read the card yet)
    await t.hold('Enter', 'Enter', 13, 1, 40, 0);
    const attacks = await t.waitFor(() => window.__hd.battles.list().length === 1, 8000);
    ok(attacks, say(`Enter there, and again ${await p.eval(() => Math.round(window.__enters[1].at - window.__enters[0].at))} ms later: the card opens, and the second one attacks`));
    await p.eval(() => { const hd = window.__hd; for (const x of [...hd.battles.list()]) hd.battles.remove(x.id); if (hd.scene !== 'world') hd.goto.world({}); });
    await t.waitFor(() => window.__hd.scene === 'world', 8000);
    await sleep(900);

    // --- 5. what comes and goes by itself waits for a press
    const raided = await p.eval(async () => {
      const hd = window.__hd;
      const F = await import(new URL('game/meta/frontier.js', document.baseURI).href);
      const own = [...new Set(F.borderingRivals(hd.state, hd.world).flatMap((r) => r.pairs.map((x) => x.to)))];
      hd.selectRegion(own[0]);
      return own.length ? own[0] : null;
    });
    await sleep(700);
    const build = await t.at('.region-card .works-build');
    await p.mouse('mouseMoved', build.x, build.y, 'none', 0);
    await p.mouse('mousePressed', build.x, build.y, 'left', 1);
    await sleep(100);
    const came = await p.eval((id) => !!window.__hd.raid(id, { sec: 60 }), raided);
    await sleep(1500);
    const quiet = await p.eval(() => !window.__open('.region-card-threat'));
    await p.mouse('mouseReleased', build.x, build.y, 'left', 0);
    await sleep(200);
    ok(came && quiet && await t.isOpen('.works-chooser'), say('"Build..." held while a war band is announced on its region: the card waits, and the press counts'));
    ok(await t.waitFor(() => window.__open('.region-card-threat'), 4000), say('then the card says that they come'));
    await p.eval(() => { const hd = window.__hd; hd.state.frontier.incoming.length = 0; hd.selectRegion(null); });

    const [a, b] = await p.eval(() => window.__front().slice(0, 2));
    for (const id of [a, b]) {
      await t.battle(id);
      await t.clickSel('.battle-hud button[aria-label*="map" i]');
      await t.waitFor(() => window.__hd.scene === 'world', 8000);
      await sleep(600);
    }
    const chips = await p.eval(() => { const c = [...document.querySelectorAll('.tray-chip')].filter((e) => e.getClientRects().length); const r = c[1] && c[1].getBoundingClientRect(); return { n: c.length, runs: window.__hd.battles.list().map((x) => x.id), at: r && { x: r.left + r.width / 2, y: r.top + r.height / 2 } }; });
    ok(chips.n === 2, say(`two battles go on, two chips in the tray (${chips.n})`));
    if (chips.at) {
      await p.mouse('mouseMoved', chips.at.x, chips.at.y, 'none', 0);
      await p.mouse('mousePressed', chips.at.x, chips.at.y, 'left', 1);
      await p.eval((id) => { window.__hd.battles.get(id).battle.result = 'win'; }, chips.runs[0]);
      await sleep(900);
      const during = await p.eval(() => ({ left: window.__hd.battles.list().length, chips: [...document.querySelectorAll('.tray-chip')].filter((e) => e.getClientRects().length).length }));
      await p.mouse('mouseReleased', chips.at.x, chips.at.y, 'left', 0);
      const went = await t.waitFor((id) => window.__hd.scene === 'battle' && window.__hd.battles.focusedId === id, 8000, chips.runs[1]);
      ok(during.left === 1 && during.chips === 2 && went, say(`the second chip held while the first battle ends: it stays under the finger (${during.chips} chips, ${during.left} battle), and the press leads to its battle`));
      ok(await t.waitFor(() => [...document.querySelectorAll('.tray-chip')].length === 1, 4000), say('then the chip of the battle that ended goes'));
    }
    await p.eval(() => { const hd = window.__hd; for (const r of [...hd.battles.list()]) hd.battles.remove(r.id); hd.goto.world({}); });
    await t.waitFor(() => window.__hd.scene === 'world', 8000);
    await sleep(800);

    // --- 3. the founding's pages (last: it needs the whole continent)
    const page = await t.founding();
    const p0 = await page();
    await t.doubleOn('.ceremony-next');
    const p1 = await page();
    await sleep(700);
    await t.pressOn('.ceremony-next');
    ok(p0 === 'summary' && p1 === 'legacy' && await page() === 'edict', say(`a double click on Next turns one page of the founding (${p0} -> ${p1}), a click of its own the next (${await page()})`));
    ok(t.unexpected().length === 0, say(`no unexpected console errors${t.unexpected().length ? `: ${t.unexpected()[0]}` : ''}`));
  } finally {
    allErrors.push(...t.unexpected());
    await p.close();
  }
}

async function battle(open, BASE, ok, sleep, allErrors) {
  const t = await begin(open, `${BASE}/index.html?dev=1&seed=7`, { width: 1280, height: 800 }, sleep);
  const p = t.page;
  const say = (s) => `presses battle: ${s}`;
  const armed = () => p.eval(() => [...document.querySelectorAll('.power-btn.is-armed')].map((e) => e.getAttribute('aria-label').split(',')[0]).join());
  try {
    ok(await t.enter(true), say('the game starts'));
    const id = await p.eval(() => {
      const hd = window.__hd;
      hd.conquerRegions(4);
      for (const k of ['rally', 'firestorm', 'bulwark']) hd.state.upgrades[k] = Math.max(1, hd.state.upgrades[k] || 0);
      const hard = window.__hard();
      hd.placeRelic(hard, 'hornOfAges');
      return hard;
    });
    ok(await t.battle(id), say('a battle starts'));
    await sleep(500);

    // --- 6. held keys
    await p.eval(() => { document.querySelector('#world').focus({ preventScroll: true }); window.__flips = 0; new MutationObserver((l) => { window.__flips += l.length; }).observe(document.querySelector('.battle-pause'), { attributes: true, attributeFilter: ['aria-label'] }); });
    await t.hold(' ', 'Space', 32, 12);
    const flips = await p.eval(() => window.__flips);
    ok(flips === 1, say(`Space held: the pause changes once (${flips})`));
    await t.hold('w', 'KeyW', 87, 12);
    ok(await armed() === 'Firestorm', say(`W held: Firestorm waits for its target ("${await armed()}")`));
    await t.hold('Escape', 'Escape', 27);
    // the send is only given while the battle stands still: the orders can be counted
    await p.eval(() => { document.querySelector('#world').focus({ preventScroll: true }); });
    let on = null;
    for (let i = 0; i < 14; i++) {
      await t.hold('ArrowRight', 'ArrowRight', 39);
      on = await p.eval(() => { const hd = window.__hd; const c = hd.siteCursor(); return c >= 0 ? hd.battle.sites[c].owner : null; });
      if (on !== 0 && on != null) break;
      if (i % 4 === 3) await t.hold('ArrowUp', 'ArrowUp', 38);
    }
    const q0 = await p.eval(() => window.__hd.battle.commands.length);
    await t.hold('Enter', 'Enter', 13, 12);
    const q1 = await p.eval(() => window.__hd.battle.commands.length);
    ok(on !== 0 && on != null && q1 - q0 === 1, say(`Enter held on a settlement of theirs gives one order (${q0} -> ${q1})`));
    await t.hold(' ', 'Space', 32);

    // --- 7. double clicks on what a battle has
    await t.doubleOn('.power-btn[aria-label^="Firestorm"]');
    ok(await armed() === 'Firestorm', say(`a double click on Firestorm arms it ("${await armed()}")`));
    await sleep(500);
    await t.pressOn('.power-btn[aria-label^="Firestorm"]');
    ok(await armed() === '', say('and a click of its own calls it off'));
    await p.eval(() => { const b = window.__hd.battle; b.player.ability = { ...(b.player.ability || {}), id: 'shieldWall', uses: 2 }; });
    await sleep(300);
    await t.doubleOn('.battle-ability');
    const used = await p.eval(() => window.__hd.battle.abilityCount || 0);
    ok(used === 1, say(`a double click on an ability with two uses spends one (${used})`));
    const mine = await p.eval(() => { const s = window.__hd.siteInfo().find((x) => x.type === 'camp'); return { x: s.x, y: s.y }; });
    await t.double(mine);
    ok(await p.eval(() => window.__hd.selection().length === 1), say('a double click on a settlement of yours selects it'));

    // --- 8. the end of the battle
    await p.eval(() => { window.__card = 0; const f = () => { if (!window.__card && window.__open('.results-card')) window.__card = performance.now(); requestAnimationFrame(f); }; f(); window.__end = performance.now(); window.__hd.winBattle(); });
    for (const wait of [120, 260]) { await sleep(wait); await t.press({ x: 60, y: 420 }); }
    // and one that a busy page hears of only when the scene can be skipped
    const endAt = await p.eval(async () => { await new Promise((r) => setTimeout(r, 760 - (performance.now() - window.__end))); return Date.now() - (performance.now() - window.__end); });
    await t.staleSince({ x: 60, y: 420 }, endAt + 500);
    const late = await p.eval(() => ({ ms: Math.round(performance.now() - window.__end), on: !document.querySelector('.hd-skip').hidden }));
    ok(late.on || late.ms > 1000, say(`a tap of 0.5 s after the last blow, heard 0.3 s late, does not skip the victory (${JSON.stringify(late)})`)); // (the scene is over after about a second)
    await t.opens('.results-card', 30000);
    const scene = await p.eval(() => Math.round(window.__card - window.__end));
    ok(scene >= 700, say(`taps that go on after the last blow leave the victory its scene (the card came after ${scene} ms)`));
    await t.hold('Enter', 'Enter', 13);
    ok(await t.isOpen('.results-card') && await p.eval(() => window.__hd.scene === 'battle' && !window.__open('.relic-claim')), say('Enter as the card opens does not press Continue'));

    // --- 9. Continue, the Relic, the Boon
    await sleep(900);
    const boons = () => p.eval(() => { const b = window.__hd.state.boons2; return { owned: b.owned.join(), waits: !!b.pending }; });
    const b0 = await boons();
    await t.doubleOn('.results-action', 'Continue');
    ok(await t.isOpen('.relic-claim'), say("a double click on Continue: the Relic's moment plays"));
    await sleep(900);
    await t.hold('Enter', 'Enter', 13, 12);
    ok(!await t.isOpen('.relic-claim') && await t.isOpen('.boon-draft') && (await boons()).owned === b0.owned, say('Enter ends it, and held on it takes no Boon of the draft that follows'));
    await p.eval(() => { document.querySelector('.boon-later').click(); });
    await t.waitFor(() => window.__hd.scene === 'world', 15000);
    await sleep(1500);
    // the draft again, by itself: Escape is down already, or comes as it opens
    const again = () => p.eval(() => { window.__hd.state.boons2.pending = null; window.__hd.offerBoons(['engineers', 'veterans', 'pathfinder']); window.__hd.services.boons.openPending(); });
    const stays = [];
    const escape = t.hold('Escape', 'Escape', 27, 25, 300);
    await sleep(100);
    await again();
    await escape;
    stays.push(await t.isOpen('.boon-draft'));
    await p.eval(() => { if (window.__open('.boon-draft')) document.querySelector('.boon-later').click(); });
    await sleep(700);
    await again();
    await sleep(60);
    await t.hold('Escape', 'Escape', 27, 1, 40);
    stays.push(await t.isOpen('.boon-draft'));
    await sleep(700);
    await t.hold('Escape', 'Escape', 27);
    ok(stays.every(Boolean) && !await t.isOpen('.boon-draft'), say(`Escape held as the draft opens, or on its way, does not close it (${stays}); one of its own does`));
    // the ending, which plays once: it comes up by itself as soon as the map is calm
    await p.eval(async () => { await window.__hd.crown.load(); window.__ended = null; window.__hd.crown.playEnding().then((r) => { window.__ended = r; }); });
    await sleep(60);
    await t.hold('Escape', 'Escape', 27, 1, 40);
    await sleep(500);
    const plays = await p.eval(() => window.__open('.ending') && !window.__ended);
    await t.hold('Escape', 'Escape', 27);
    ok(plays && await t.waitFor(() => !window.__open('.ending') && window.__ended && window.__ended.skipped, 4000), say('nor does it skip the ending as that begins; one of its own does'));
    await sleep(900);
    // and a click already on its way
    await again();
    await sleep(60);
    const card = await p.eval(() => { const r = document.querySelector('.boon-card').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await t.stale(card);
    await sleep(900);
    const b1 = await boons();
    ok(b1.owned === b0.owned && b1.waits, say('a click that was on its way as the draft opened takes no Boon'));
    await t.press(card);
    await sleep(900);
    ok((await boons()).owned.split(',').includes('engineers'), say(`a click meant for it does (${(await boons()).owned})`));

    // --- 10. a Quick Conquest that is lost: its card comes about a second after the press (the loss is staged: the rules' own march would win)
    await p.eval(() => {
      const hd = window.__hd;
      hd.services.quick.cardData = () => ({ can: true, reason: '', label: 'Quick Conquest' });
      hd.services.quick.start = (regionId, commander, { onDone }) => { window.__lost = () => onDone({ won: false, regionId, streakEnded: 0, bounties: [] }, { regionId, region: hd.world.regions[regionId].name }); return { ok: true }; };
      hd.selectRegion(window.__front()[0]);
    });
    await sleep(700);
    const sent = await t.pressOn('.region-card-quick');
    await p.eval(() => window.__lost());
    await sleep(60);
    const attack = await p.eval(() => { const r = document.querySelector('.is-quick-loss .btn-primary').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await t.stale(attack);
    await sleep(600);
    ok(sent && await t.isOpen('.is-quick-loss') && await p.eval(() => !window.__hd.battles.list().length), say('a click that was on its way as "The march failed" opens attacks nobody'));
    await t.press(attack);
    ok(await t.waitFor(() => window.__hd.battles.list().length === 1, 8000), say('a click meant for "Attack it" does'));
    ok(t.unexpected().length === 0, say(`no unexpected console errors${t.unexpected().length ? `: ${t.unexpected()[0]}` : ''}`));
  } finally {
    allErrors.push(...t.unexpected());
    await p.close();
  }
}

async function phone(open, BASE, ok, sleep, allErrors) {
  const t = await begin(open, `${BASE}/index.html?dev=1&seed=7`, { width: 390, height: 844, mobile: true }, sleep);
  const p = t.page;
  const say = (s) => `presses phone: ${s}`;
  try {
    ok(await t.enter(true), say('the game starts'));
    await p.eval(() => { window.__hd.conquerRegions(5); window.__hd.grantGold(5000); });
    await sleep(1200);

    // --- 11. taps low on the map, where the card's buttons will be
    const shut = () => p.eval(async () => {
      const hd = window.__hd;
      const what = { scene: hd.scene, card: window.__open('.region-card'), hits: window.__hits.splice(0) };
      hd.selectRegion(null);
      await new Promise((r) => setTimeout(r, 250));
      return what;
    });
    await p.eval(() => {
      window.__hits = []; // the card's own controls that a click got through to
      document.querySelector('.region-card').addEventListener('click', (e) => { const c = e.target.closest('button, select'); if (c) window.__hits.push((c.getAttribute('aria-label') || c.textContent).trim().slice(0, 30)); }, true);
    });
    for (const taps of [1, 2]) {
      let opened = 0;
      const bad = [];
      for (let k = 0; k < 12; k++) {
        const s = await p.eval(async (i) => {
          const hd = window.__hd;
          const ids = window.__front();
          const id = ids[i % ids.length];
          hd.flyToRegion(id, 16, 1);
          await new Promise((r) => setTimeout(r, 280));
          const q = hd.regionScreenPos(id);
          hd.camera.y += (q.y - innerHeight * [0.93, 0.88, 0.8, 0.76][i % 4]) / hd.camera.zoom;
          hd.camera.x += (q.x - innerWidth * [0.5, 0.25, 0.75][i % 3]) / hd.camera.zoom;
          await new Promise((r) => setTimeout(r, 220));
          const z = hd.regionScreenPos(id);
          return { x: Math.max(8, Math.min(innerWidth - 8, z.x)), y: Math.max(200, Math.min(innerHeight - 8, z.y)) };
        }, k);
        if (taps === 2) await t.double(s); else await t.press(s);
        await sleep(500);
        const r = await shut();
        if (r.card) opened++;
        if (r.hits.length || r.scene !== 'world') bad.push(`"${r.hits.join('", "')}" at (${Math.round(s.x)}, ${Math.round(s.y)})`);
        if (r.scene !== 'world') break;
      }
      ok(opened === 12 && !bad.length, say(`${taps === 1 ? 'one tap' : 'a double tap'} low on the map opens the card (${opened} of 12) and presses nothing on it${bad.length ? `: ${bad.join('; ')}` : ''}`));
    }

    // --- 12. Scout, and Sabotage in its place: a double tap, and a second tap for want of an answer on a phone that is busy
    const scout = async (words, second) => {
      const id = await p.eval(async () => {
        const hd = window.__hd;
        hd.grantGold(3e4);
        // (the nearest that is a fight: an Easy one sells no Sabotage, PLAN-PHASE24 24J)
        const i = window.__front().filter((r) => !hd.world.regions[r].isCapital && !(hd.state.intel || {})[r] && !/Easy/.test(window.__P.difficulty(hd.state, hd.world, r).label)).sort((x, y) => hd.world.regions[x].tier - hd.world.regions[y].tier)[0];
        hd.selectRegion(i);
        await new Promise((r) => setTimeout(r, 700));
        window.__g = hd.state.gold;
        return i;
      });
      await second(await t.at('.region-card button', 'Scout'));
      const r = await p.eval((i) => ({
        paid: Math.round(window.__g - window.__hd.state.gold), of: (window.__hd.state.intel || {})[i] || null,
        now: [...document.querySelectorAll('.region-card button')].filter((x) => x.getClientRects().length && !x.disabled).map((x) => x.textContent.replace(/\s+/g, ' ').trim()).filter((x) => /sabotage/i.test(x)).join(),
      }), id);
      ok(!!r.of && !(r.of.sabotage > 0) && /sabotage/i.test(r.now), say(`${words} on Scout pays for the scout alone (${r.paid} gold, ${JSON.stringify(r.of)}); "${r.now}" waits`));
      await p.eval(async () => { window.__hd.selectRegion(null); await new Promise((r) => setTimeout(r, 300)); });
    };
    const busyFor = (ms) => p.eval((n) => addEventListener('click', () => { const t0 = performance.now(); while (performance.now() - t0 < n); requestAnimationFrame(() => requestAnimationFrame(() => { window.__shown = Date.now(); })); }, { once: true }), ms);
    await scout('a double tap', (at) => t.double(at));
    await scout('a second tap for want of an answer, the page busy for 1.2 s,', async (at) => { await busyFor(1200); await t.double(at, 900); await sleep(400); });
    await scout('a second tap just as the answer comes', async (at) => {
      await busyFor(600);
      await t.press(at);
      await t.waitFor(() => window.__shown > Date.now() - 5000, 5000);
      await sleep(500);
      await t.staleSince(at, await p.eval(() => window.__shown) + 150);
      await sleep(250);
    });

    // --- 13. Continue, and the Boon in its place
    for (const [gap, busy, words] of [[150, 0, 'a double tap on Continue'], [150, 600, 'the same with the page busy for 0.6 s'], [900, 1200, 'a second tap for want of an answer, the page busy for 1.2 s']]) {
      const at = await p.eval(() => { window.__hd.state.boons2.pending = null; return window.__hard(); });
      const live = await t.battle(at);
      await p.eval(() => window.__hd.winBattle());
      await t.opens('.results-card', 30000);
      await sleep(1600);
      const owned = await p.eval(() => window.__hd.state.boons2.owned.length);
      if (busy) await p.eval((ms) => addEventListener('click', () => { const t0 = performance.now(); while (performance.now() - t0 < ms); }, { once: true }), busy);
      await t.doubleOn('.results-action', 'Continue', gap);
      await t.waitFor((n) => window.__open('.boon-draft') || window.__hd.state.boons2.owned.length > n, 8000, owned);
      await sleep(400);
      const b = await p.eval(() => ({ owned: window.__hd.state.boons2.owned.length, waits: !!window.__hd.state.boons2.pending, open: window.__open('.boon-draft') }));
      ok(live && b.owned === owned && b.waits && b.open, say(`${words}: the Boon is left to choose (${JSON.stringify(b)})`));
      await p.eval(() => { const later = document.querySelector('.boon-later'); if (window.__open('.boon-draft')) later.click(); });
      await t.waitFor(() => window.__hd.scene === 'world', 15000);
      await sleep(900);
    }

    // a tap of the battle's last moment that a busy page hears of only when its card is there
    await t.battle(await p.eval(() => { window.__hd.state.boons2.pending = null; window.__card = 0; const f = () => { if (window.__open('.results-card')) window.__card = Date.now(); else requestAnimationFrame(f); }; f(); return window.__hard(); }));
    await p.eval(() => window.__hd.winBattle());
    await t.waitFor(() => window.__card > 0, 30000);
    await sleep(900);
    await t.staleSince(await t.at('.results-action', 'Continue'), await p.eval(() => window.__card) - 100);
    await sleep(700);
    ok(await t.isOpen('.results-card') && await p.eval(() => window.__hd.scene === 'battle'), say('a tap from before the result card came, heard only once it is there, does not press Continue'));
    await t.pressOn('.results-action', 'Continue');
    ok(await t.opens('.boon-draft', 8000), say('one meant for it does'));
    await p.eval(() => document.querySelector('.boon-later').click());
    await t.waitFor(() => window.__hd.scene === 'world', 15000);
    await sleep(900);

    // --- 14. the founding's pages again: on a phone Next and Back stay under the finger from page to page
    const page = await t.founding();
    const pages = [await page()];
    for (const [sel, double] of [['.ceremony-next', true], ['.ceremony-next', false], ['.ceremony-back', true]]) {
      await (double ? t.doubleOn(sel) : t.pressOn(sel));
      pages.push(await page());
      await sleep(700);
    }
    ok(pages.join() === 'summary,legacy,edict,legacy', say(`a double tap on the founding's Next, or on Back, turns one page (${pages.join(' -> ')})`));
    ok(t.unexpected().length === 0, say(`no unexpected console errors${t.unexpected().length ? `: ${t.unexpected()[0]}` : ''}`));
  } finally {
    allErrors.push(...t.unexpected());
    await p.close();
  }
}

/** The shift guard's rule on pictures (tools/hintMonitor.js installShiftGuard), PLAN-PHASE17 17X and 17AF. */
async function guard(open, BASE, ok) {
  const t = await open(`${BASE}/package.json`);
  const said = await t.page.eval(async () => {
    window.__hdShift = null; // what it finds here is this check's own
    const picture = (name) => `<svg viewBox="0 0 9 9" width="9" height="9" class="${name}"></svg>`;
    const button = (name) => { const b = document.createElement('button'); b.className = name; b.innerHTML = `<span>${picture('a')}</span>`; document.body.append(b); return b; };
    const paint = (b, name) => { b.firstChild.innerHTML = picture(name); };
    const wait = () => new Promise((r) => { setTimeout(r, 40); });
    const [elsewhere, another, same, sameAlone, anotherAlone] = ['elsewhere', 'another', 'same', 'sameAlone', 'anotherAlone'].map(button);
    for (let i = 0; i < 6; i++) {
      for (const type of ['pointerdown', 'pointerup']) elsewhere.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 9 }));
      paint(another, i % 2 ? 'a' : 'b');
      paint(same, 'a');
      await wait();
    }
    for (let i = 0; i < 6; i++) { paint(sameAlone, 'a'); paint(anotherAlone, `n${i}`); await wait(); }
    return window.__shiftLog.map((v) => `${v.kind}: ${/^button\.(\w+)/.exec(v.el)[1]}`);
  });
  for (const [name, what] of [['same', 'the same picture built again at every press'], ['sameAlone', 'the same, with no press at all'], ['anotherAlone', 'another one each time, with no press at all']]) {
    ok(said.includes(`its picture is built again and again: ${name}`), `presses guard: it reports ${what}`);
  }
  ok(!said.some((v) => /: another$/.test(v)), 'presses guard: and not another one that each press elsewhere brings');
  await t.page.close();
}

export async function pressChecks({ launch, BASE, ok, sleep, allErrors }) {
  console.log('\n== presses (PLAN-PHASE17 17L): a press acts only on what was there when it began ==');
  const open = makeOpen(launch, sleep);
  const run = (name, fn) => fn(open, BASE, ok, sleep, allErrors).catch((err) => ok(false, `presses ${name}: ran to the end (${String(err && err.stack ? err.stack : err).slice(0, 300)})`));
  const only = process.env.PRESSES_ONLY; // map, battle, phone or guard: that page alone
  if (!only || only === 'guard') await run('guard', guard); // (the three below run side by side and are about time: it goes first)
  await Promise.all(Object.entries({ map, battle, phone }).filter(([name]) => !only || name === only).map(([name, fn]) => run(name, fn)));
}
