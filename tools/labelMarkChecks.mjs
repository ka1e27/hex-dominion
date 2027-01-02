// Real-browser checks for the "▲ easier now" marks (PLAN-PHASE16 §16C, PLAN-PHASE17), run by tools/check.mjs (`--only=marks`; MARKS_ONLY=desktop|phone, MARKS_STEPS=1,6; 7 to 11 are each on a page of their own), desktop
// 1440x900 and a 390x844 phone, seed 27 (8 too is on a page of its own). Dev hooks only set the stage (conquests, Army levels, gold) and read state; every purchase is a real press.
// The stage is FOUND, not assumed: a search in the page clones the save and tries every Work (or War Council upgrade) at rising Army levels
// until one flips a frontier label (or, for step 1, flips none), conquering one more region when this realm has none, so a retune of the
// numbers moves the stage, never the check.
//   1. a Work that makes nothing easier: its toast carries no "▲", and nothing is marked
//   2. a Work built next to a frontier region it makes easier: ONE toast, "<Work> built in <region> · ▲ <neighbour> is easier now", and the mark
//   3. the marks are gone 20 s later
//   4. a War Council purchase that makes a label easier: once the council closes, "▲ <region> is easier now", and the mark
//   5. a Boon picked in its draft (opened with a real press on the HUD's Boon chip) that makes a label easier: the same, once the draft closes
//   6. what a player spends in the Generals panel and the Realm panel (PLAN-PHASE18 18O): a General trained, a Legacy (desktop); a wounded General healed, a
//      mercenary hired while he is (phone): nothing over the open panel, the news and the mark once it closes, however long it stayed open
//   7. a region that Unrest has thinned until it can be fought (PLAN-PHASE19 19E): told, marked, and it stays so; the open card follows, but not under a press; the news that
//      comes in a battle has its mark on the map after it
//   8. a region that comes to offer its surrender (PLAN-PHASE19 19F): several upgrades bought in one visit to the council, the last of which brings it: one notice tells of all of
//      them, the surrender first although that region is marked already; the map writes "Surrenders" under it, its card too, and offers the choice: accept for one crown or fight for
//      more. A press on Fight begins the battle; while it runs nothing speaks of a surrender; won, it pays the crowns a surrender would not have. The next visit tells of itself alone
//  11. two regions yield for a battle won (PLAN-PHASE25 25D): two presses on Accept Surrender, the second one's notice says what the others wait for, the map writes their odds under them
//      again and their card says that it will surrender; a battle won and they yield. And a capital that has gathered against a great army says so on its card, all of it on the screen
//   and no console errors
import { makeOpen, settledCentre } from './robustChecks.mjs';
import { WORDS_INIT, wordsOf } from './canvasWords.mjs';

const INIT = 'window.__HD_TEST_NO_BOON_MOMENTS = true; window.__HD_TEST_NO_PACING = true;';
const ARMY = ['recruitment', 'steel', 'armour'];

/** In the page: the frontier labels as the map reads them (the card's default commander credited), and a search for a change that flips one. */
const SEARCH = async (mode) => {
  const hd = window.__hd;
  const imp = (p) => import(new URL(p, document.baseURI).href);
  const { difficulty, frontier } = await imp('game/meta/progression.js');
  const { buildWork, canBuild, workName } = await imp('game/meta/works.js');
  const { WORK_TYPES } = await imp('game/config/works.js');
  const { buy, UPGRADES } = await imp('game/meta/upgrades.js');
  const { bestFreeGeneral } = await imp('game/meta/generals.js');
  const { ensureBoons2 } = await imp('game/meta/boonsState.js');
  const { BOON_LIST } = await imp('game/config/boons.js');
  const { commanderFor } = await imp('game/meta/edicts.js');
  const { train, heal, hireMercenary, ensureRenown } = await imp('game/meta/renown.js');
  const { wound } = await imp('game/meta/generalsState.js');
  const { ensureLegacy, buyLegacy } = await imp('game/meta/legacy.js');
  const RANK = { Easy: 0, Fair: 1, Hard: 2, Deadly: 3 };
  const ranks = (st) => new Map(frontier(st, hd.world).map((id) => {
    const g = bestFreeGeneral(st, hd.world, id, Date.now());
    const d = difficulty(st, hd.world, id, { commander: commanderFor(st, g ? g.id : null) });
    return [id, d.surrender ? -1 : RANK[d.label]];
  }));
  // (a change that brings a surrender is told in words of its own: step 8 has that, no other step's stage does)
  const easier = (a, b) => { const ids = [...b].filter(([id, rk]) => a.has(id) && rk < a.get(id)).map(([id]) => id); return mode !== 'none' && ids.some((id) => b.get(id) < 0) ? [] : ids; };
  for (let lv = 0; lv <= 40; lv += 1) {
    const base = structuredClone(hd.state);
    for (const u of ['recruitment', 'steel', 'armour']) base.upgrades[u] = Math.max(base.upgrades[u] || 0, lv);
    base.gold = 1e9;
    if (['train', 'heal', 'hire', 'legacy'].includes(mode)) {
      ensureRenown(base).points = 999; ensureLegacy(base).points = 99;
      if (mode === 'heal' || mode === 'hire') for (const g of base.generals.roster) wound(g, Date.now());
      // (the army between two whole levels too, and from none at all, whatever earlier steps have bought: one of them stands close enough under some region's odds)
      for (let more = 0; more < 25; more += 1) {
        const levels = { recruitment: lv, steel: lv + (more % 5), armour: lv + Math.floor(more / 5) };
        const at = structuredClone(base); Object.assign(at.upgrades, levels);
        const st = structuredClone(at); const [g] = st.generals.roster;
        const act = { train: () => train(st, g.id), heal: () => heal(st, g.id, Date.now()), hire: () => hireMercenary(st), legacy: () => buyLegacy(st, 'veteranCamp').ok };
        const flipped = act[mode]() ? easier(ranks(at), ranks(st)) : [];
        if (flipped.length) return { lv, levels, id: g.id, name: mode === 'legacy' ? 'Veteran Camp' : g.name, flipped };
      }
      continue;
    }
    const before = ranks(base);
    if (mode === 'council') {
      for (const id of ['recruitment', 'steel', 'armour']) {
        const st = structuredClone(base);
        if (!buy(st, id)) continue;
        const flipped = easier(before, ranks(st));
        if (flipped.length) return { lv, id, name: UPGRADES[id].name, flipped };
      }
      continue;
    }
    if (mode === 'boon') {
      const owned = ensureBoons2(base).owned;
      const free = BOON_LIST.filter((b) => !owned.includes(b.id));
      for (const b of free) {
        const st = structuredClone(base);
        ensureBoons2(st).owned.push(b.id);
        const flipped = easier(before, ranks(st));
        if (flipped.length) return { lv, id: b.id, name: b.name, flipped, others: free.filter((x) => x.id !== b.id).slice(0, 2).map((x) => x.id) };
      }
      continue;
    }
    for (const r of hd.world.regions.filter((x) => base.owner[x.id] === 0)) {
      for (const type of WORK_TYPES) {
        const st = structuredClone(base);
        if (!canBuild(st, hd.world, r.id, type) || !buildWork(st, hd.world, r.id, type)) continue;
        const flipped = easier(before, ranks(st));
        if ((mode === 'flip') === (flipped.length > 0)) return { lv, region: r.id, regionName: r.name, type, work: workName(type), flipped };
      }
    }
  }
  return null;
};

/** In the page: conquers on until a rival's region borders the realm. */
const RIVAL_BORDER = async () => {
  const hd = window.__hd;
  const { frontier } = await import(new URL('game/meta/progression.js', document.baseURI).href);
  for (let n = 0; n < 12 && frontier(hd.state, hd.world).filter((id) => hd.world.factions[hd.state.owner[id]].personality !== 'passive').length < 2; n++) hd.conquerRegions(1);
};

async function scenario(open, BASE, ok, sleep, allErrors, { width, height, mobile, name, panels }) {
  const t = await open(`${BASE}/index.html?dev=1&seed=27`, { width, height, mobile, init: INIT });
  const q = (fn, ...a) => t.page.eval(fn, ...a);
  const tag = (s) => `marks ${name}: ${s}`;
  const press = async (x, y) => {
    if (mobile) {
      await t.page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
      await sleep(70);
      await t.page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await t.page.mouse('mouseMoved', x, y, 'none', 0);
      await t.page.mouse('mousePressed', x, y, 'left', 1);
      await sleep(80);
      await t.page.mouse('mouseReleased', x, y, 'left', 0);
    }
  };
  const escape = async () => {
    for (const type of ['keyDown', 'keyUp']) await t.page.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await sleep(200);
  };
  const names = (ids) => q((list) => list.map((id) => window.__hd.world.regions[id].name), ids);
  // a stage for `mode` in this realm, or after one more conquest (a new owned region brings new Work slots), up to four
  const findStage = async (mode) => {
    for (let k = 0; k <= 4; k++) {
      const found = await q(SEARCH, mode);
      if (found) return found;
      await q(() => window.__hd.conquerRegions(1));
      await sleep(600);
    }
    return null;
  };
  const marked = () => q(() => window.__hd.improvedRegions());
  const toasts = () => q(() => [...document.querySelectorAll('.toasts > .toast')].filter((n) => !n.classList.contains('is-out')).map((n) => n.dataset.message || n.textContent.trim()));
  /** Opens the owned region's card with a real press on the map and builds `work` in its first empty slot through the chooser. */
  const build = async (regionId, work) => {
    await q((id) => window.__hd.flyToRegion(id, undefined, 300), regionId);
    await sleep(1300);
    const pos = await q((id) => window.__hd.regionScreenPos(id), regionId);
    await press(pos.x, pos.y);
    ok(await t.waitFor(() => { const w = document.querySelector('.works-panel:not(.is-forts) .works-build'); return !!w && w.getClientRects().length > 0; }, 5000), tag(`the card of the owned region has Build... (${work})`));
    ok(await t.clickSel('.works-panel:not(.is-forts) .works-build'), tag('a press on Build...'));
    ok(await t.waitFor(() => document.querySelectorAll('.works-panel:not(.is-forts) .works-choice').length >= 5, 3000), tag('the chooser opens'));
    ok(await t.clickSel('.works-panel:not(.is-forts) .works-choice', work), tag(`a press on ${work}`));
    await sleep(700);
  };
  const steps = process.env.MARKS_STEPS ? process.env.MARKS_STEPS.split(',') : ['1', '2', '4', '5', '6']; // (3 is the end of 2)
  try {
    ok(await t.atTitle(), tag('boots'));
    ok(await t.clickText('button', 'New Realm'), tag('New Realm'));
    ok(await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('the world is up'));
    await q(() => { const hd = window.__hd; hd.hideDev(true); hd.state.settings.hints = false; hd.grantGold(1e6); });
    await sleep(2500);

    // 1. a Work that makes nothing easier
    const none = steps.includes('1') && await findStage('none');
    if (steps.includes('1')) ok(!!none, tag(`a Work that flips no label exists (${none && `${none.work} in ${none.regionName}`})`));
    if (none) {
      await q((lv, ups) => { for (const u of ups) window.__hd.state.upgrades[u] = Math.max(window.__hd.state.upgrades[u] || 0, lv); }, none.lv, ARMY);
      await build(none.region, none.work);
      const ts = await toasts();
      ok(ts.some((m) => m.startsWith(`${none.work} built in ${none.regionName}`)), tag(`its toast: ${JSON.stringify(ts)}`));
      ok(!ts.some((m) => m.includes('▲')), tag('no "▲" in any toast'));
      ok((await marked()).length === 0, tag('nothing is marked on the map'));
      await escape();
      await sleep(4800); // that toast runs out
    }

    // 2. a Work that makes a neighbour easier: one toast says both
    const flip = steps.includes('2') && await findStage('flip');
    if (steps.includes('2')) ok(!!flip, tag(`a Work that makes a frontier region easier exists (${flip && `${flip.work} in ${flip.regionName}`})`));
    if (flip) {
      await q((lv, ups) => { for (const u of ups) window.__hd.state.upgrades[u] = Math.max(window.__hd.state.upgrades[u] || 0, lv); }, flip.lv, ARMY);
      const want = await names(flip.flipped);
      await build(flip.region, flip.work);
      const ts = await toasts();
      const words = want.length === 1 ? `▲ ${want[0]} is easier now` : `▲ ${want[0]} and ${want.length - 1} more`;
      ok(ts.some((m) => m.startsWith(`${flip.work} built in ${flip.regionName} · ${words}`)), tag(`ONE toast says it: ${JSON.stringify(ts)}`));
      ok(ts.filter((m) => m.includes('▲')).length === 1, tag('the news is not a second toast'));
      const m = await marked();
      ok(flip.flipped.every((id) => m.includes(id)), tag(`the map marks ${want.join(', ')} (${JSON.stringify(m)})`));
      await escape();
      // 3. gone 20 s later
      ok(await t.waitFor(() => window.__hd.improvedRegions().length === 0, 26000), tag('the marks are gone 20 s later'));
    }

    // 4. a War Council purchase (Phase 16C): the toast once the council closes, and the mark
    const buyIt = steps.includes('4') && await findStage('council');
    if (steps.includes('4')) ok(!!buyIt, tag(`a War Council level that makes a frontier region easier exists (${buyIt && `${buyIt.name} at level ${buyIt.lv}`})`));
    if (buyIt) {
      await q((lv, ups) => { for (const u of ups) window.__hd.state.upgrades[u] = Math.max(window.__hd.state.upgrades[u] || 0, lv); }, buyIt.lv, ARMY);
      await q(() => window.__hd.grantGold(1e9)); // a high level costs more than the stage's first grant
      const want = await names(buyIt.flipped);
      await q(() => window.__hd.openCouncil());
      ok(await t.waitFor(() => { const c = document.querySelector('.council'); return !!c && !c.hidden; }, 4000), tag('the council is open'));
      const levelOf = () => q((id) => window.__hd.state.upgrades[id] || 0, buyIt.id);
      const had = await levelOf();
      const pos = await settledCentre(() => q((nm) => { // (on a phone the council slides up first)
        const card = [...document.querySelectorAll('.upgrade-card')].find((c) => c.querySelector('.upgrade-card-name')?.textContent.trim() === nm);
        const b = card && card.querySelector('.upgrade-card-buy');
        if (!b) return null;
        b.scrollIntoView({ block: 'center' });
        const r = b.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }, buyIt.name), sleep, t.page);
      ok(!!pos, tag(`the ${buyIt.name} card has a Buy button`));
      if (pos) await press(pos.x, pos.y);
      await sleep(500);
      ok(await levelOf() === had + 1, tag(`and a press on it buys (level ${had} -> ${await levelOf()})`));
      ok((await toasts()).length === 0, tag('no toast over the open council'));
      ok(await t.clickSel('.council-close'), tag('a press on Close'));
      ok(await t.waitFor((w) => [...document.querySelectorAll('.toasts > .toast')].some((n) => (n.dataset.message || n.textContent).includes(w)), 4000, `▲ ${want[0]}`), tag(`once it closes: "▲ ${want[0]} ..." (${JSON.stringify(await toasts())})`));
      const m = await marked();
      ok(buyIt.flipped.every((id) => m.includes(id)), tag(`the map marks ${want.join(', ')}`));
      ok(await t.waitFor(() => window.__hd.improvedRegions().length === 0, 26000), tag('those marks are gone 20 s later too'));
    }

    // 5. a Boon picked in its draft (PLAN-PHASE17): the same news once the draft closes
    const boon = steps.includes('5') && await findStage('boon');
    if (steps.includes('5')) ok(!!boon, tag(`a Boon that makes a frontier region easier exists (${boon && `${boon.name} at Army level ${boon.lv}`})`));
    if (boon) {
      await q((lv, ups) => { for (const u of ups) window.__hd.state.upgrades[u] = Math.max(window.__hd.state.upgrades[u] || 0, lv); }, boon.lv, ARMY);
      const want = await names(boon.flipped);
      await q((ids) => window.__hd.offerBoons(ids, 'battle'), [boon.id, ...boon.others]);
      ok(await t.waitFor(() => { const c = document.querySelector('.hud-boon-chip'); return !!c && !c.hidden && c.getClientRects().length > 0; }, 4000), tag('the HUD shows the Boon chip'));
      ok(await t.clickSel('.hud-boon-chip'), tag('a press on the Boon chip'));
      ok(await t.waitFor(() => { const d = document.querySelector('.boon-draft'); return !!d && !d.hidden && d.getClientRects().length > 0; }, 4000), tag('the draft opens'));
      await sleep(600);
      ok(await t.clickSel('.boon-card', boon.name), tag(`a press on ${boon.name}`));
      ok(await t.waitFor((id) => window.__hd.state.boons2.owned.includes(id), 4000, boon.id), tag(`${boon.name} is owned`));
      ok(await t.waitFor(() => { const d = document.querySelector('.boon-draft'); return !d || d.hidden; }, 8000), tag('the draft closes'));
      ok(await t.waitFor((w) => [...document.querySelectorAll('.toasts > .toast')].some((n) => (n.dataset.message || n.textContent).includes(w)), 4000, `▲ ${want[0]}`), tag(`then: "▲ ${want[0]} ..." (${JSON.stringify(await toasts())})`));
      ok(!(await toasts()).some((m) => /A Boon awaits/.test(m)), tag('and no stale "A Boon awaits" once it is chosen'));
      const m = await marked();
      ok(boon.flipped.every((id) => m.includes(id)), tag(`the map marks ${want.join(', ')}`));
    }

    // 6. what is bought in the Generals panel and the Realm panel
    const PANELS = {
      train: { what: 'a General trained', open: '.hud-generals', panel: '.generals', buy: (g) => `.general-card[data-id="${g.id}"] .general-train`, close: '.generals-close', stay: 22000,
        done: (id) => window.__hd.state.generals.roster.find((g) => g.id === id).level > window.__was },
      heal: { what: 'a wounded General healed', open: '.hud-generals', panel: '.generals', buy: (g) => `.general-card[data-id="${g.id}"] .general-heal`, close: '.generals-close',
        done: (id) => !window.__hd.state.generals.roster.find((g) => g.id === id).woundedUntil },
      hire: { what: 'a mercenary hired while the others are wounded', open: '.hud-generals', panel: '.generals', buy: () => '.generals-hire', close: '.generals-close',
        done: () => window.__hd.state.generals.roster.length > window.__heads },
      legacy: { what: 'a Legacy bought in the Realm panel', open: '.hud-btn[aria-label^="Realm"]', panel: '.realm', buy: () => '.realm .legacy-node[data-node="veteranCamp"] .legacy-buy', close: '.realm-close',
        done: () => window.__hd.state.generals.legacy.nodes.veteranCamp === true && window.__hd.state.generals.legacy.spent > 0 }, // (points only ever grow)
    };
    for (const mode of steps.includes('6') ? panels : []) {
      const P = PANELS[mode];
      ok(await t.waitFor(() => window.__hd.improvedRegions().length === 0, 26000), tag(`no mark is left (before ${P.what})`));
      // (the Marshal, who leads a young realm, is worth something against a rival's region only: config/meta.js freeFolk.generals)
      if (mode === 'train' || mode === 'heal') await q(RIVAL_BORDER);
      const stage = await findStage(mode);
      ok(!!stage, tag(`${P.what} makes a frontier region easier somewhere (${stage && `Army levels ${Object.values(stage.levels).join(', ')}`})`));
      if (!stage) continue;
      await q(async (levels, m) => {
        const hd = window.__hd; Object.assign(hd.state.upgrades, levels);
        const { ensureRenown } = await import(new URL('game/meta/renown.js', document.baseURI).href); const { ensureLegacy } = await import(new URL('game/meta/legacy.js', document.baseURI).href);
        const { wound } = await import(new URL('game/meta/generalsState.js', document.baseURI).href);
        ensureRenown(hd.state).points = 999; ensureLegacy(hd.state).points = 99; if (m === 'heal' || m === 'hire') for (const g of hd.state.generals.roster) wound(g, Date.now());
        window.__was = hd.state.generals.roster[0].level; window.__heads = hd.state.generals.roster.length;
        for (const b of document.querySelectorAll('.toasts .toast-close')) b.click();
      }, stage.levels, mode);
      const want = await names(stage.flipped);
      await sleep(600);
      ok(await t.clickSel(P.open), tag(`a press on ${P.panel === '.realm' ? 'Realm' : 'Generals'}`));
      ok(await t.waitFor((sel) => { const p = document.querySelector(sel); return !!p && !p.hidden && p.getClientRects().length > 0; }, 4000, P.panel), tag('the panel opens'));
      await sleep(500);
      ok(await t.clickSel(P.buy(stage)) && await t.waitFor(P.done, 3000, stage.id), tag(`a real press: ${P.what} (${stage.name})`));
      if (P.stay) await sleep(P.stay);
      ok(!(await toasts()).some((m) => m.includes('▲')), tag(`nothing about it over the open panel${P.stay ? `, ${P.stay / 1000} s on` : ''}`));
      ok(await t.clickSel(P.close), tag('a press on Close'));
      ok(await t.waitFor((w) => [...document.querySelectorAll('.toasts > .toast')].some((n) => (n.dataset.message || n.textContent).includes(w)), 4000, `▲ ${want[0]}`), tag(`once it closes: "▲ ${want[0]} ..." (${JSON.stringify(await toasts())})`));
      const m = await marked();
      ok(stage.flipped.every((id) => m.includes(id)), tag(`the map marks ${want.join(', ')} (${JSON.stringify(m)})`));
    }
  } catch (e) {
    ok(false, tag(`unexpected error: ${e && e.stack}`));
  } finally {
    const errs = t.unexpected();
    ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs[0]}` : ''}`));
    allErrors.push(...errs.map((e) => `[marks ${name}] ${e}`));
    await t.page.close();
  }
}

/** In the page: one upgrade to buy again and again until a region yields, with another one made easier on the way. */
const YIELD = async () => {
  const hd = window.__hd; const { world } = hd;
  const imp = (p) => import(new URL(p, document.baseURI).href);
  const { difficulty, frontier, attackable } = await imp('game/meta/progression.js');
  const { buy, UPGRADES } = await imp('game/meta/upgrades.js');
  const { bestFreeGeneral } = await imp('game/meta/generals.js');
  const { commanderFor } = await imp('game/meta/edicts.js');
  const RANK = { Easy: 0, Fair: 1, Hard: 2, Deadly: 3 };
  const read = (st) => new Map(frontier(st, world).map((id) => { const g = bestFreeGeneral(st, world, id, Date.now()); const d = difficulty(st, world, id, { commander: commanderFor(st, g ? g.id : null) }); return [id, d.surrender ? -1 : RANK[d.label]]; }));
  for (let lv = 0; lv <= 30; lv++) for (const id of ['steel', 'armour', 'recruitment']) {
    const st = structuredClone(hd.state); st.gold = 1e12;
    for (const u of ['recruitment', 'steel', 'armour']) st.upgrades[u] = lv;
    let was = read(st); if ([...was.values()].includes(-1)) return null; // (one yields already: another conquest first)
    const gained = new Set();
    for (let n = 1; n <= 12 && buy(st, id); n++) {
      const now = read(st);
      for (const [r, k] of now) if (k < was.get(r)) gained.add(r);
      const yields = [...now].filter(([, k]) => k === -1).map(([r]) => r);
      if (yields.length === 1 && attackable(st, world, yields[0]) && gained.size > 1) return { lv, id, upgrade: UPGRADES[id].name, n, region: yields[0], name: world.regions[yields[0]].name, more: gained.size - 1 };
      if (yields.length) break;
      was = now;
    }
  }
  return null;
};

/** The word on the map under the region `id`. */
const wordUnder = async (page, id) => {
  const at = await page.eval((i) => { const r = window.__hd.world.regions[i]; return { name: r.name }; }, id);
  const words = await wordsOf(page);
  const over = words.find((w) => w.text === at.name);
  const chips = words.filter((w) => /^(Surrenders|Easy|Fair|Hard|Deadly)$/.test(w.text) && over && w.y > over.y && w.y < over.y + 40 && Math.abs(w.x - over.x) < 60);
  return chips.length ? chips.sort((a, b) => a.y - b.y)[0].text : null;
};

async function surrender(open, BASE, ok, sleep, allErrors, view) {
  const { name, mobile } = view;
  const tag = (m) => `marks ${name}: a surrender: ${m}`;
  const t = await open(`${BASE}/index.html?dev=1&seed=27`, { ...view, init: `${INIT} ${WORDS_INIT}` });
  const q = (fn, ...a) => t.page.eval(fn, ...a);
  const word = (id) => wordUnder(t.page, id);
  const card = () => q(() => { const c = document.querySelector('.region-card'); const seen = (e) => e && e.getClientRects().length > 0; return {
    chip: c.querySelector('.matchup-chip').textContent, buttons: [...c.querySelectorAll('.region-card-actions-row button')].filter(seen).map((b) => b.textContent.trim()),
    line: [...c.querySelectorAll('.region-card-crowns-label, .region-card-par')].filter(seen).map((e) => e.textContent).join(' | ') }; });
  try {
    ok(await t.atTitle() && await t.clickText('button', 'New Realm') && await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('a new realm'));
    await q(() => { const hd = window.__hd; hd.hideDev(true); hd.state.settings.hints = false; hd.state.settings.leaderVoices = false; hd.state.stats.battlesWon = 9; hd.conquerRegions(2); });
    await sleep(1500);
    let stage = null;
    for (let k = 0; k < 8 && !stage; k++) { stage = await q(YIELD); if (!stage) { await q(() => window.__hd.conquerRegions(1)); await sleep(600); } }
    ok(!!stage, tag(`${stage && `${stage.n} levels of ${stage.upgrade} from ${stage.lv} have ${stage.name} yield, and make ${stage.more} more easier on the way`}`));
    if (!stage) return;
    await q((s) => { const hd = window.__hd; for (const u of ['recruitment', 'steel', 'armour']) hd.state.upgrades[u] = s.lv; hd.grantGold(1e12); for (const b of document.querySelectorAll('.toasts .toast-close')) b.click(); }, stage);
    await t.waitFor(() => window.__hd.improvedRegions().length === 0, 26000);
    await q((id) => window.__hd.flyToRegion(id, 24, 300), stage.region);
    await sleep(1500);
    const was = await word(stage.region);
    ok(/^(Easy|Fair|Hard|Deadly)$/.test(was || ''), tag(`the map says "${was}" of ${stage.name}`));
    await q(() => window.__hd.openCouncil());
    await t.waitFor(() => { const c = document.querySelector('.council'); return !!c && !c.hidden; }, 4000);
    await q((id) => { const m = window.__hd.services.labelMarks; const b = m.before(); b.set(id, 9); m.after(b); }, stage.region); // (it wears the mark already: an earlier purchase of this visit made it Easy)
    const at = await settledCentre(() => q((nm) => {
      const b = [...document.querySelectorAll('.upgrade-card')].find((c) => c.querySelector('.upgrade-card-name')?.textContent.trim() === nm)?.querySelector('.upgrade-card-buy'); if (!b) return null;
      b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, stage.upgrade), sleep, t.page);
    for (let k = 0; at && k < stage.n; k++) { await t.press(at.x, at.y); await sleep(350); }
    const had = await q((id) => window.__hd.state.upgrades[id], stage.id);
    ok(had === stage.lv + stage.n, tag(`${stage.n} presses on Buy (level ${stage.lv} -> ${had})`));
    await t.clickSel('.council-close');
    const news = `▲ ${stage.name} would surrender to you now, ${stage.more} more ${stage.more === 1 ? 'is' : 'are'} easier`;
    const told = await t.waitFor((w) => [...document.querySelectorAll('.toasts > .toast')].some((n) => (n.dataset.message || n.textContent) === w), 4000, news);
    ok(told, tag(`one notice tells of the whole visit: "${news}" (${JSON.stringify(await q(() => [...document.querySelectorAll('.toasts > .toast')].map((n) => n.dataset.message || n.textContent)))})`));
    ok(await q((id) => window.__hd.improvedRegions().includes(id), stage.region), tag('it wears the mark'));
    const says = await word(stage.region);
    ok(says === 'Surrenders', tag(`and the map says "${says}" under its name`));

    // the choice on its card
    const pos = await q((id) => window.__hd.regionScreenPos(id), stage.region);
    await t.press(pos.x, pos.y);
    ok(await t.waitFor((n) => document.querySelector('.region-card-name')?.textContent.trim() === n && !document.querySelector('.region-card-dock, .hd-dock')?.hidden, 4000, stage.name), tag('a press on it opens its card'));
    await sleep(900);
    const c = await card();
    ok(c.chip === 'Surrenders' && c.buttons.join() === 'Accept Surrender,Fight', tag(`which says the same and offers both (${c.chip}: ${c.buttons.join(', ')})`));
    const boon = await q(async (id) => (await import(new URL('game/meta/boons.js', document.baseURI).href)).winBringsBoon(window.__hd.state, window.__hd.world, id, 'Easy'), stage.region); // (a capital, or a region with a type)
    ok(/^Surrender: 1 crown\. Fight: up to 3, \+\d+% bounty each(, and a Boon)?$/.test(c.line) && / and a Boon$/.test(c.line) === boon, tag(`and what each earns ("${c.line}")`));
    ok(await t.clickSel('.region-card-fight') && await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 20000), tag('a press on Fight: the battle begins'));
    await t.clickSel('.battle-hud button[aria-label*="map" i]');
    await t.waitFor(() => window.__hd.scene === 'world', 8000);
    const would = await q(async (id) => { // (its commander is in the battle, and who is free may not do: a stronger army does)
      const hd = window.__hd; const P = await import(new URL('game/meta/progression.js', document.baseURI).href);
      for (const u of ['recruitment', 'steel', 'armour']) hd.state.upgrades[u] += 12;
      hd.flyToRegion(id, 24, 0); hd.selectRegion(id);
      return P.difficulty(hd.state, hd.world, id).surrender;
    }, stage.region);
    await sleep(1500);
    const [busy, now] = [await card(), await word(stage.region)];
    ok(would && busy.buttons.join() === 'Watch the battle' && busy.chip !== 'Surrenders' && now !== 'Surrenders' && !/Surrender/.test(busy.line), tag(`while it runs nobody offers anything (card "${busy.chip}": ${busy.buttons.join(', ')}; map "${now}")`));
    await t.clickSel('.region-card-action:not([hidden])');
    await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 10000);
    await q(() => window.__hd.winBattle());
    ok(await t.waitFor(() => !!document.querySelector('.results-card:not([hidden]) .btn-primary'), 15000), tag('it is won'));
    await sleep(1500);
    await t.clickSel('.results-card .btn-primary');
    await t.waitFor(() => window.__hd.scene === 'world', 8000);
    const crowns = await q((id) => window.__hd.state.crowns[id], stage.region);
    ok(!!crowns && crowns.victory && crowns.swift && crowns.unbroken, tag(`and pays every crown of a quick, clean win (${JSON.stringify(crowns)})`));

    // the next visit to the council tells of itself alone, and not of a region that is yours by the time it closes
    await t.waitFor(() => window.__hd.improvedRegions().length === 0, 26000);
    await sleep(500);
    await q(() => { const hd = window.__hd; for (const b of document.querySelectorAll('.toasts .toast-close')) b.click(); hd.openCouncil(); });
    await sleep(700);
    const next = await q(async () => {
      const hd = window.__hd; const P = await import(new URL('game/meta/progression.js', document.baseURI).href);
      const [a, b] = P.frontier(hd.state, hd.world).filter((i) => !P.difficulty(hd.state, hd.world, i).surrender);
      const eased = (id) => { const m = hd.services.labelMarks; const was = m.before(); was.set(id, 9); m.after(was); };
      eased(a); hd.conquerRegion(a); eased(b);
      return hd.world.regions[b].name;
    });
    await sleep(400);
    await t.clickSel('.council-close');
    const said = await t.waitFor((w) => [...document.querySelectorAll('.toasts > .toast')].some((n) => (n.dataset.message || n.textContent) === w), 4000, `▲ ${next} is easier now`);
    ok(said, tag(`the next visit tells of itself alone: "▲ ${next} is easier now" (${JSON.stringify(await q(() => [...document.querySelectorAll('.toasts > .toast')].map((n) => n.dataset.message || n.textContent)))})`));
  } catch (e) {
    ok(false, tag(`unexpected error: ${e && e.stack}`));
  } finally {
    const errs = t.unexpected();
    ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs[0]}` : ''}`));
    allErrors.push(...errs.map((e) => `[marks ${name} surrender] ${e}`));
    await t.page.close();
  }
}

/** In the page: nothing on the frontier reads Easy or Fair, and one region is a step of thinning (`short`) away from it. Returns that region, or null. */
const WALL = async (short) => {
  const hd = window.__hd; const { state, world } = hd;
  const imp = (p) => import(new URL(p, document.baseURI).href);
  const { difficulty, attackableFrontier } = await imp('game/meta/progression.js');
  const { bestFreeGeneral } = await imp('game/meta/generals.js');
  const { commanderFor } = await imp('game/meta/edicts.js');
  const card = (st, id) => { const g = bestFreeGeneral(st, world, id, Date.now()); return difficulty(st, world, id, { commander: commanderFor(st, g ? g.id : null) }); };
  const good = (st, id) => { const d = card(st, id); return d.surrender || d.label === 'Easy' || d.label === 'Fair'; };
  window.__card = (id) => card(state, id).label;
  let best = null;
  let ids = [];
  for (window.__level ??= 0; window.__level < 9; window.__level++) { // an army that leaves a Hard region at the front (with none of the upgrades every one is Deadly, and thinned it reads Hard)
    for (const u of ['recruitment', 'steel', 'armour', 'muster']) state.upgrades[u] = window.__level;
    for (let k = 0; k < 30; k++) { const id = attackableFrontier(state, world).find((i) => good(state, i)); if (id == null) break; hd.conquerRegion(id); }
    ids = attackableFrontier(state, world);
    for (const id of ids) for (let thin = 0.02; thin < 0.4; thin += 0.01) {
      const st = structuredClone(state); st.unrest = { idleSec: 0, target: id, thin: { [id]: thin }, toasted: true };
      if (good(st, id)) { if (!best || thin < best.thin) best = { id, thin }; break; }
    }
    if (best) break;
  }
  if (!best) return null;
  state.unrest = { idleSec: short == null ? 80 : 95, target: short == null ? null : best.id, thin: short == null ? {} : { [best.id]: best.thin - short }, toasted: true };
  return { ...best, name: world.regions[best.id].name, label: card(state, best.id).label, other: ids.find((i) => i !== best.id) };
};

async function unrest(open, BASE, ok, sleep, allErrors, view) {
  const { name, mobile } = view;
  const tag = (m) => `marks ${name}: Unrest: ${m}`;
  const t = await open(`${BASE}/index.html?dev=1&seed=27`, { ...view, init: INIT });
  const q = (fn, ...a) => t.page.eval(fn, ...a);
  const told = (w) => t.waitFor((words) => [...document.querySelectorAll('.toasts > .toast')].some((n) => (n.dataset.message || '') === words), 60000, w);
  const news = (r) => `▲ ${r.name} is easier now: Unrest has thinned its garrisons.`;
  const cardSays = () => q(() => { const c = document.querySelector('.region-card'); return { chip: (c.querySelector('.matchup-chip') || c.querySelector('.region-card-matchup')).textContent.trim(), line: c.querySelector('.region-card-unrest').hidden ? '' : c.querySelector('.region-card-unrest').textContent }; });
  try {
    ok(await t.atTitle() && await t.clickText('button', 'New Realm') && await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('a new realm'));
    await q(() => { const hd = window.__hd; hd.hideDev(true); hd.state.settings.hints = false; hd.state.settings.leaderVoices = false; hd.state.stats.battlesWon = 9; });
    await sleep(1500);
    // the line joins an open card, but not under a press
    const first = await q(WALL, null);
    ok(!!first && first.label === 'Hard', tag(`nothing reads Easy or Fair, and ${first && first.name} (Hard) could be thinned to it`));
    await q((id) => window.__hd.selectRegion(id), first.id);
    await sleep(1200);
    const box = () => q(() => { const r = document.querySelector('.region-card-action').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await q(() => new Promise((r) => { let n = 0; requestAnimationFrame(function f() { n += 1; if (n < 4) requestAnimationFrame(f); else r(); }); })); // (a busy machine has not even begun to slide the card in)
    const at = await settledCentre(box, sleep, t.page);
    if (mobile) await t.page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
    else { await t.page.mouse('mouseMoved', at.x, at.y, 'none', 0); await t.page.mouse('mousePressed', at.x, at.y, 'left', 1); }
    const began = await t.waitFor(() => window.__hd.state.unrest.target != null, 60000);
    await sleep(500);
    const under = await box();
    const line = (await cardSays()).line;
    if (mobile) { await t.page.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: at.x, y: at.y - 200 }] }); await t.page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
    else { await t.page.mouse('mouseMoved', at.x - 700, at.y, 'left', 1); await t.page.mouse('mouseReleased', at.x - 700, at.y, 'left', 0); } // (let go elsewhere: no attack)
    ok(began && !line && Math.hypot(under.x - at.x, under.y - at.y) < 2, tag(`it falls into Unrest while a press is on Attack: nothing moves on its card (${began ? '' : 'NO Unrest, '}${Math.round(under.x - at.x)}, ${Math.round(under.y - at.y)} px${line ? `, "${line}"` : ''})`));
    ok(await t.waitFor(() => /its garrisons are thinning/.test(document.querySelector('.region-card-unrest').textContent) && !document.querySelector('.region-card-unrest').hidden, 3000), tag('and once that is over the card says so'));

    // thin enough: told, marked, and it stays
    const r = await q(WALL, 0.01);
    await q((id) => window.__hd.selectRegion(id), r.id); // (the search may have gone past the region whose card was open)
    ok(await told(news(r)), tag(`thinned enough, it is told: "${news(r)}"`));
    ok(await q((id) => window.__hd.improvedRegions().includes(id) && window.__card(id) === 'Fair', r.id), tag('its label reads Fair and wears the mark'));
    ok(await t.waitFor(() => /Fair/.test(document.querySelector('.region-card-matchup').textContent) && /have thinned/.test(document.querySelector('.region-card-unrest').textContent), 3000), tag(`the open card too (${JSON.stringify(await cardSays())})`));
    const later = await q(async (id) => { const { tickUnrest } = await import(new URL('game/meta/unrest.js', document.baseURI).href); const seen = new Set(); let again = 0; for (let k = 0; k < 240; k++) { if (tickUnrest(window.__hd.state, window.__hd.world, 5, Date.now()).eased != null) again += 1; seen.add(window.__card(id)); } return { seen: [...seen], again }; }, r.id);
    ok(later.seen.join() === 'Fair' && !later.again, tag(`twenty minutes on it still reads Fair, and nothing is told twice (${later.seen.join()})`));

    // in a battle: the news there, the mark on the map after it
    ok(await t.waitFor(() => window.__hd.improvedRegions().length === 0, 26000), tag('the mark is gone 20 s later'));
    await q((id) => window.__hd.startBattle(id), r.other);
    ok(await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 30000), tag('a battle elsewhere'));
    const b = await q(WALL, 0.01);
    ok(!!b && await told(news(b)), tag(`the news comes in the battle: ${b && b.name}`));
    await q(() => { window.__hd.battle.sites.find((x) => x.type === 'camp').troops = 900; }); // (nobody fights here: left alone it was lost in Safari's engine, where the pause is longer, and the button pressed below was Retry)
    await sleep(21000);
    await q(() => window.__hd.winBattle());
    ok(await t.waitFor(() => /victory/i.test(document.querySelector('.results-card:not([hidden])')?.innerText || ''), 15000), tag('it is won'));
    await sleep(1500);
    await t.clickSel('.results-card .btn-primary');
    ok(await t.waitFor((id) => window.__hd.scene === 'world' && window.__hd.improvedRegions().includes(id), 8000, b.id), tag('and the map marks the region after it, though that was over 20 s ago'));
    ok(await t.waitFor(() => window.__hd.improvedRegions().length === 0, 26000), tag('that mark goes too, 20 s later'));
  } catch (e) {
    ok(false, tag(`unexpected error: ${e && e.stack}`));
  } finally {
    const errs = t.unexpected();
    ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs[0]}` : ''}`));
    allErrors.push(...errs.map((e) => `[marks ${name} unrest] ${e}`));
    await t.page.close();
  }
}

/** PLAN-PHASE25 25B: a region whose battle is being fought is left out of the news: its odds are those the army marched at. */
async function fought(open, BASE, ok, sleep, allErrors, view) {
  const { name } = view;
  const tag = (m) => `marks ${name}: a region being fought for: ${m}`;
  const t = await open(`${BASE}/index.html?dev=1&seed=27`, { ...view, init: INIT });
  const q = (fn, ...a) => t.page.eval(fn, ...a);
  try {
    ok(await t.atTitle() && await t.clickText('button', 'New Realm') && await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('a new realm'));
    await q(() => { const hd = window.__hd; hd.hideDev(true); hd.state.settings.hints = false; hd.state.settings.leaderVoices = false; hd.state.stats.battlesWon = 9; hd.conquerRegions(2); hd.state.gold = 0; });
    await sleep(1500);
    const ids = await q(() => { const hd = window.__hd; const hard = hd.world.regions.filter((r) => hd.state.owner[r.id] !== 0 && r.neighbors.some((n) => hd.state.owner[n] === 0) && r.type !== 'dragon'); return hard.map((r) => { hd.selectRegion(r.id); return [r.id, r.name]; }); });
    const words = await q((list) => list.map(([id]) => { window.__hd.selectRegion(id); return document.querySelector('.region-card-matchup').textContent; }), ids);
    const hard = ids.filter((_, i) => /Hard|Deadly/.test(words[i]));
    ok(hard.length >= 2, tag(`two regions are hard to take (${hard.map((x) => x[1]).join(', ')})`));
    const [id, its] = hard[0];
    await q((r) => window.__hd.startBattle(r), id);
    ok(await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 30000), tag(`the battle for ${its}`));
    await q(() => { for (const s of window.__hd.battle.sites) if (s.owner === 0) { s.troops = 900; s.cap = 900; } });
    ok(await t.clickSel('.battle-map') && await t.waitFor(() => window.__hd.scene === 'world', 12000), tag('a press on Map, and it goes on'));
    await q(() => { const hd = window.__hd; hd.state.gold = 1e8; hd.openCouncil(); });
    await sleep(900);
    await q(() => { const all = document.querySelector('.council-buymax'); if (!all.classList.contains('is-on')) all.click(); [...document.querySelectorAll('.upgrade-card-buy')].slice(0, 3).forEach((b) => b.click()); });
    await sleep(300);
    await t.clickSel('.council-close');
    const other = await t.waitFor(() => [...document.querySelectorAll('.toasts > .toast')].some((n) => /▲/.test(n.dataset.message || '')), 6000);
    const said = await q(() => [...document.querySelectorAll('.toasts > .toast')].map((n) => n.dataset.message).filter((m) => /▲/.test(m)).join(' | '));
    const marks = await q(() => window.__hd.improvedRegions());
    ok(other && marks.length > 0, tag(`a great purchase makes others easier, and it is told ("${said}", ${marks.length} marked)`));
    ok(!marks.includes(id) && !said.includes(its), tag(`${its} is neither named nor marked`));
  } catch (e) {
    ok(false, tag(`unexpected error: ${e && e.stack}`));
  } finally {
    const errs = t.unexpected();
    ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs[0]}` : ''}`));
    allErrors.push(...errs.map((e) => `[marks ${name} fought] ${e}`));
    await t.page.close();
  }
}

/** PLAN-PHASE24 24F: what the card says a win brings (the odds' share of the bounty, a Boon) is what the win pays and brings. */
async function odds(open, BASE, ok, sleep, allErrors, view) {
  const { name } = view;
  const tag = (m) => `marks ${name}: worse odds: ${m}`;
  const t = await open(`${BASE}/index.html?dev=1&seed=25`, { ...view, init: INIT });
  const q = (fn, ...a) => t.page.eval(fn, ...a);
  const gold = (words) => Number((/([\d.]+)(K?) (?:gold|bounty)/.exec(words) || [])[1]) * (/[\d.]K /.test(words) ? 1000 : 1);
  try {
    ok(await t.atTitle() && await t.clickText('button', 'New Realm') && await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('a new realm'));
    await q(() => { const hd = window.__hd; hd.hideDev(true); hd.state.settings.hints = false; hd.state.settings.leaderVoices = false; hd.state.stats.battlesWon = 9; hd.conquerRegions(8); });
    await sleep(1200);
    for (const label of ['Easy', 'Fair']) {
      const id = await q(async (want) => { // an army that makes one plain region of the border read just that
        const hd = window.__hd; const P = await import(new URL('game/meta/progression.js', document.baseURI).href);
        for (let lv = 0; lv < 30; lv++) {
          for (const u of ['recruitment', 'steel', 'armour']) hd.state.upgrades[u] = lv;
          const r = P.attackableFrontier(hd.state, hd.world).find((i) => !hd.world.regions[i].type && !hd.world.regions[i].isCapital && (({ label: l, surrender: y }) => l === want && !y)(P.difficulty(hd.state, hd.world, i)));
          if (r != null) { hd.flyToRegion(r, 24, 0); hd.selectRegion(r); return r; }
        }
        return null;
      }, label);
      ok(id != null, tag(`a region that reads ${label}`));
      if (id == null) continue;
      await sleep(1500);
      const card = await q(() => ({ chip: document.querySelector('.matchup-chip').textContent, win: document.querySelector('.matchup-win').hidden ? '' : document.querySelector('.matchup-win').textContent, bounty: [...document.querySelectorAll('.region-card-rewards .reward-line')].map((e) => e.textContent).find((x) => /^Bounty/.test(x)) }));
      ok(card.chip === label && card.win === (label === 'Fair' ? 'Fair odds: bounty doubled, and a Boon' : ''), tag(`its card says ${card.win ? `"${card.win}"` : 'nothing of more pay'} (${card.chip}, "${card.bounty}")`));
      ok(await t.clickSel('.region-card-action') && await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 30000), tag('a press on Attack'));
      await q(() => window.__hd.winBattle());
      ok(await t.waitFor(() => { const b = document.querySelector('.results-card:not([hidden]) .btn-primary'); return !!b && b.getClientRects().length > 0; }, 20000), tag('it is won'));
      await sleep(1500);
      const won = await q(() => ({ bounty: [...document.querySelectorAll('.results-stat')].map((e) => e.textContent).find((x) => /bounty/.test(x)), odds: document.querySelector('.results-odds')?.textContent || '' }));
      ok(Math.abs(gold(won.bounty) / gold(card.bounty) - 1) < 0.03 && won.odds === (label === 'Fair' ? 'Fair odds: bounty doubled' : ''), tag(`the victory card pays what was said, and says why ("${won.bounty}", "${won.odds}")`));
      const had = await q(() => window.__hd.state.gold);
      await t.clickSel('.results-card .btn-primary');
      ok(await t.waitFor((i) => window.__hd.scene === 'world' && window.__hd.state.owner[i] === 0, 15000, id), tag('Continue: the region is ours'));
      const got = await q((g) => ({ gold: window.__hd.state.gold - g, boon: !!window.__hd.state.boons2?.pending }), had);
      ok(got.gold > gold(won.bounty) * 0.98 && got.boon === (label === 'Fair'), tag(`the treasury has it (+${Math.round(got.gold)}), and ${got.boon ? 'a Boon waits' : 'no Boon comes'}`));
      await sleep(3000);
    }
  } catch (e) {
    ok(false, tag(`unexpected error: ${e && e.stack}`));
  } finally {
    const errs = t.unexpected();
    ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs[0]}` : ''}`));
    allErrors.push(...errs.map((e) => `[marks ${name} odds] ${e}`));
    await t.page.close();
  }
}

/** Step 11: after two surrenders the others wait to see a battle won; a capital that has gathered. */
async function waiting(open, BASE, ok, sleep, allErrors, view) {
  const { name } = view;
  const tag = (m) => `marks ${name} 11: ${m}`;
  const t = await open(`${BASE}/index.html?dev=1&seed=27`, { ...view, init: `${INIT} ${WORDS_INIT}` });
  const q = (fn, arg) => t.page.eval(fn, arg);
  const list = (key) => q(async (k) => {
    const hd = window.__hd; const P = await import(new URL('game/meta/progression.js', document.baseURI).href);
    return P.frontier(hd.state, hd.world).filter((id) => P.difficulty(hd.state, hd.world, id)[k]).map((id) => ({ id, name: hd.world.regions[id].name }));
  }, key);
  const show = async (r) => {
    await q((id) => { window.__hd.selectRegion(null); window.__hd.flyToRegion(id, 24, 0); window.__hd.selectRegion(id); }, r.id);
    await sleep(1000);
    for (let was = null, k = 0; k < 20; k++) { const top = await q(() => document.querySelector('.region-card').getBoundingClientRect().top); if (top === was) break; was = top; await sleep(150); } // (it has slid in)
    return q(() => {
      const el = document.querySelector('.region-card'); const box = el.getBoundingClientRect();
      const line = (s) => { const n = el.querySelector(s); return n && !n.hidden ? n.textContent : ''; };
      const buttons = [...el.querySelectorAll('.region-card-action, .region-card-fight')].filter((b) => b.getClientRects().length).map((b) => { const r = b.getBoundingClientRect(); return { text: b.textContent.trim(), seen: r.top >= 0 && r.bottom <= innerHeight && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('button') === b }; });
      return { chip: line('.matchup-chip'), waits: line('.matchup-waits'), gathered: line('.matchup-gathered'), buttons: buttons.map((b) => b.text), seen: buttons.every((b) => b.seen), top: Math.round(box.top), height: Math.round(box.height) };
    });
  };
  try {
    ok(await t.atTitle() && await t.clickText('button', 'New Realm') && await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('a new realm'));
    await q(() => { const hd = window.__hd; hd.hideDev(true); hd.state.settings.hints = false; hd.state.settings.leaderVoices = false; hd.state.stats.battlesWon = 9; for (const u of ['recruitment', 'steel', 'armour', 'muster']) hd.state.upgrades[u] = 120; hd.conquerRegions(5); });
    await sleep(1500);
    const first = await list('surrender');
    ok(first.length >= 4, tag(`${first.length} regions offer their surrender`));
    const said = [];
    for (let k = 0; k < 2; k++) {
      const [r] = await list('surrender');
      await q(() => { for (const b of document.querySelectorAll('.toasts .toast-close')) b.click(); });
      const c = await show(r);
      ok(c.chip === 'Surrenders' && !c.waits && await t.clickText('.region-card-action', 'Accept Surrender') && await t.waitFor((id) => window.__hd.state.owner[id] === 0, 4000, r.id), tag(`${r.name} says "${c.chip}"; accepted`));
      await sleep(700);
      said.push(await q((n) => [...document.querySelectorAll('.toasts > .toast')].map((e) => e.dataset.message || e.textContent).find((m) => m.startsWith(`${n} surrendered!`)) || '', r.name));
      await sleep(1500);
    }
    ok(/ gold$/.test(said[0]) && / gold\. Win a battle, and more will\.$/.test(said[1]), tag(`the second notice says what the others wait for (${JSON.stringify(said)})`));
    const [off, held] = [await list('surrender'), await list('waits')];
    ok(off.length === 0 && held.length > 0, tag(`nobody yields now, ${held.length} wait`));
    const c = await show(held[0]);
    const under = await wordUnder(t.page, held[0].id);
    ok(under === 'Easy', tag(`the map says "${under}" under ${held[0].name}`));
    ok(c.chip === 'Easy' && c.waits === 'It will surrender once you win another battle' && c.buttons.join() === 'Attack' && c.seen, tag(`${held[0].name}'s card: "${c.chip}", "${c.waits}" (${c.buttons.join(', ')}${c.seen ? ' in sight' : ' hidden'}, ${c.height} px high)`));
    if (process.env.MARKS_SHOTS) await t.page.screenshot(`${process.env.MARKS_SHOTS}/waits-${name}.png`);
    ok(await t.clickSel('.region-card-action') && await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 30000), tag('a press on Attack'));
    await t.clickSel('.battle-hud button[aria-label*="map" i]');
    await t.waitFor(() => window.__hd.scene === 'world', 8000);
    const own = (await list('waits')).some((r) => r.id === held[0].id);
    const busy = await show(held[0]);
    ok(own && busy.buttons.join() === 'Watch the battle' && !busy.waits, tag(`while it is fought for it waits for no other battle ("${busy.waits}", ${busy.buttons.join(', ')})`));
    await t.clickSel('.region-card-action');
    await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 10000);
    await q(() => window.__hd.winBattle());
    ok(await t.waitFor(() => { const b = document.querySelector('.results-card:not([hidden]) .btn-primary'); return !!b && b.getClientRects().length > 0; }, 20000), tag('it is won'));
    await sleep(1500);
    await t.clickSel('.results-card .btn-primary');
    await t.waitFor(() => window.__hd.scene === 'world', 15000);
    await sleep(2500);
    const again = await list('surrender');
    ok(again.length > 0 && (await list('waits')).length === 0, tag(`and ${again.length} yield again`));
    const c2 = await show(again[0]);
    ok(c2.chip === 'Surrenders' && !c2.waits, tag(`${again[0].name} says "${c2.chip}"`));

    // a capital against a great army
    const cap = await q(() => {
      const hd = window.__hd; const r = hd.world.regions.find((x) => x.isCapital && x.faction > 1);
      for (const x of hd.world.regions) if (x.id !== r.id && !x.isCapital && x.tier <= r.tier) hd.state.owner[x.id] = 0;
      return { id: r.id, name: r.name };
    });
    const c3 = await show(cap);
    ok(/^It has gathered against your great army: \d+(\.\d)?× its usual troops$/.test(c3.gathered) && !c3.waits && c3.chip === 'Easy' && c3.seen, tag(`${cap.name}'s card: "${c3.chip}", "${c3.gathered}" (${c3.buttons.join(', ')}${c3.seen ? ' in sight' : ' hidden'}, ${c3.height} px high)`));
    if (process.env.MARKS_SHOTS) await t.page.screenshot(`${process.env.MARKS_SHOTS}/gathered-${name}.png`);
  } catch (e) {
    ok(false, tag(`unexpected error: ${e && e.stack}`));
  } finally {
    const errs = t.unexpected();
    ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs[0]}` : ''}`));
    allErrors.push(...errs.map((e) => `[marks ${name} waiting] ${e}`));
    await t.page.close();
  }
}

export async function labelMarkChecks({ launch, BASE, ok, sleep, allErrors }) {
  console.log('\n== marks: "▲ easier now" after a Work, a War Council purchase, a Boon, a General trained or healed, a hire and a Legacy: one toast, gone 20 s later ==');
  const open = makeOpen(launch, sleep);
  const only = process.env.MARKS_ONLY;
  const pages = [{ width: 1440, height: 900, mobile: false, name: 'desktop', panels: ['train', 'legacy'] }, { width: 390, height: 844, mobile: true, name: 'phone', panels: ['heal', 'hire'] }];
  const steps = process.env.MARKS_STEPS ? process.env.MARKS_STEPS.split(',') : null;
  await Promise.all(pages.filter((p) => !only || only === p.name).flatMap((p) => [ // (each mostly waits for marks to go)
    ...(!steps || steps.some((s) => !['7', '8', '9', '10', '11'].includes(s)) ? [scenario(open, BASE, ok, sleep, allErrors, p)] : []),
    ...(!steps || steps.includes('7') ? [unrest(open, BASE, ok, sleep, allErrors, p)] : []),
    ...(!steps || steps.includes('8') ? [surrender(open, BASE, ok, sleep, allErrors, p)] : []),
    ...(!steps || steps.includes('9') ? [odds(open, BASE, ok, sleep, allErrors, p)] : []),
    ...(!steps || steps.includes('10') ? [fought(open, BASE, ok, sleep, allErrors, p)] : []),
    ...(!steps || steps.includes('11') ? [waiting(open, BASE, ok, sleep, allErrors, p)] : []),
  ]));
}
