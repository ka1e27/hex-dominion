// Real-browser checks for the "▲ easier now" marks (PLAN-PHASE16 §16C, PLAN-PHASE17), run by tools/check.mjs (`--only=marks`; MARKS_ONLY=desktop|phone, MARKS_STEPS=1,6; 7 is on a page of its own), desktop
// 1440x900 and a 390x844 phone, seed 7. Dev hooks only set the stage (conquests, Army levels, gold) and read state; every purchase is a real press.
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
//   and no console errors
import { makeOpen, settledCentre } from './robustChecks.mjs';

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
    const g = bestFreeGeneral(st, hd.world, id, 'attack', Date.now());
    return [id, RANK[difficulty(st, hd.world, id, { commander: commanderFor(st, g ? g.id : null) }).label]];
  }));
  const easier = (a, b) => [...b].filter(([id, rk]) => a.has(id) && rk < a.get(id)).map(([id]) => id);
  for (let lv = 0; lv <= 40; lv += 1) {
    const base = structuredClone(hd.state);
    for (const u of ['recruitment', 'steel', 'armour']) base.upgrades[u] = Math.max(base.upgrades[u] || 0, lv);
    base.gold = 1e9;
    if (['train', 'heal', 'hire', 'legacy'].includes(mode)) {
      ensureRenown(base).points = 999; ensureLegacy(base).points = 99;
      if (mode === 'heal' || mode === 'hire') for (const g of base.generals.roster) wound(g, Date.now());
      const st = structuredClone(base); const [g] = st.generals.roster;
      const act = { train: () => train(st, g.id), heal: () => heal(st, g.id, Date.now()), hire: () => hireMercenary(st), legacy: () => buyLegacy(st, 'veteranCamp').ok };
      const flipped = act[mode]() ? easier(ranks(base), ranks(st)) : [];
      if (flipped.length) return { lv, id: g.id, name: mode === 'legacy' ? 'Veteran Camp' : g.name, flipped };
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

async function scenario(open, BASE, ok, sleep, allErrors, { width, height, mobile, name, panels }) {
  const t = await open(`${BASE}/index.html?dev=1&seed=7`, { width, height, mobile, init: INIT });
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
      const stage = await findStage(mode);
      ok(!!stage, tag(`${P.what} makes a frontier region easier somewhere (${stage && `Army level ${stage.lv}`})`));
      if (!stage) continue;
      await q(async (lv, ups, m) => {
        const hd = window.__hd; for (const u of ups) hd.state.upgrades[u] = Math.max(hd.state.upgrades[u] || 0, lv);
        const { ensureRenown } = await import(new URL('game/meta/renown.js', document.baseURI).href); const { ensureLegacy } = await import(new URL('game/meta/legacy.js', document.baseURI).href);
        const { wound } = await import(new URL('game/meta/generalsState.js', document.baseURI).href);
        ensureRenown(hd.state).points = 999; ensureLegacy(hd.state).points = 99; if (m === 'heal' || m === 'hire') for (const g of hd.state.generals.roster) wound(g, Date.now());
        window.__was = hd.state.generals.roster[0].level; window.__heads = hd.state.generals.roster.length;
        for (const b of document.querySelectorAll('.toasts .toast-close')) b.click();
      }, stage.lv, ARMY, mode);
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

/** In the page: nothing on the frontier reads Easy or Fair, and one region is a step of thinning (`short`) away from it. Returns that region, or null. */
const WALL = async (short) => {
  const hd = window.__hd; const { state, world } = hd;
  const imp = (p) => import(new URL(p, document.baseURI).href);
  const { difficulty, attackableFrontier } = await imp('game/meta/progression.js');
  const { bestFreeGeneral } = await imp('game/meta/generals.js');
  const { commanderFor } = await imp('game/meta/edicts.js');
  const card = (st, id) => { const g = bestFreeGeneral(st, world, id, 'attack', Date.now()); return difficulty(st, world, id, { commander: commanderFor(st, g ? g.id : null) }); };
  const good = (st, id) => { const d = card(st, id); return d.surrender || d.label === 'Easy' || d.label === 'Fair'; };
  window.__card = (id) => card(state, id).label;
  for (const u of ['recruitment', 'steel', 'armour', 'muster']) state.upgrades[u] = 0;
  for (let k = 0; k < 30; k++) { const id = attackableFrontier(state, world).find((i) => good(state, i)); if (id == null) break; hd.conquerRegion(id); }
  const ids = attackableFrontier(state, world);
  let best = null;
  for (const id of ids) for (let thin = 0.02; thin < 0.4; thin += 0.01) {
    const st = structuredClone(state); st.unrest = { idleSec: 0, target: id, thin: { [id]: thin }, toasted: true };
    if (good(st, id)) { if (!best || thin < best.thin) best = { id, thin }; break; }
  }
  if (!best) return null;
  state.unrest = { idleSec: short == null ? 80 : 95, target: short == null ? null : best.id, thin: short == null ? {} : { [best.id]: best.thin - short }, toasted: true };
  return { ...best, name: world.regions[best.id].name, label: card(state, best.id).label, other: ids.find((i) => i !== best.id) };
};

async function unrest(open, BASE, ok, sleep, allErrors, view) {
  const { name, mobile } = view;
  const tag = (m) => `marks ${name}: Unrest: ${m}`;
  const t = await open(`${BASE}/index.html?dev=1&seed=7`, { ...view, init: INIT });
  const q = (fn, ...a) => t.page.eval(fn, ...a);
  const told = (w) => t.waitFor((words) => [...document.querySelectorAll('.toasts > .toast')].some((n) => (n.dataset.message || '') === words), 20000, w);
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
    const at = await box();
    if (mobile) await t.page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
    else { await t.page.mouse('mouseMoved', at.x, at.y, 'none', 0); await t.page.mouse('mousePressed', at.x, at.y, 'left', 1); }
    const began = await t.waitFor(() => window.__hd.state.unrest.target != null, 16000);
    await sleep(500);
    const under = await box();
    const line = (await cardSays()).line;
    if (mobile) { await t.page.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: at.x, y: at.y - 200 }] }); await t.page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
    else { await t.page.mouse('mouseMoved', at.x - 700, at.y, 'left', 1); await t.page.mouse('mouseReleased', at.x - 700, at.y, 'left', 0); } // (let go elsewhere: no attack)
    ok(began && !line && Math.hypot(under.x - at.x, under.y - at.y) < 2, tag(`it falls into Unrest while a press is on Attack: nothing moves on its card (${Math.round(under.y - at.y)} px)`));
    ok(await t.waitFor(() => /its garrisons are thinning/.test(document.querySelector('.region-card-unrest').textContent) && !document.querySelector('.region-card-unrest').hidden, 3000), tag('and once that is over the card says so'));

    // thin enough: told, marked, and it stays
    const r = await q(WALL, 0.01);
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
    await sleep(21000);
    await q(() => window.__hd.winBattle());
    ok(await t.waitFor(() => !!document.querySelector('.results-card:not([hidden]) .btn-primary'), 15000), tag('it is won'));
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

export async function labelMarkChecks({ launch, BASE, ok, sleep, allErrors }) {
  console.log('\n== marks: "▲ easier now" after a Work, a War Council purchase, a Boon, a General trained or healed, a hire and a Legacy: one toast, gone 20 s later ==');
  const open = makeOpen(launch, sleep);
  const only = process.env.MARKS_ONLY;
  const pages = [{ width: 1440, height: 900, mobile: false, name: 'desktop', panels: ['train', 'legacy'] }, { width: 390, height: 844, mobile: true, name: 'phone', panels: ['heal', 'hire'] }];
  const steps = process.env.MARKS_STEPS ? process.env.MARKS_STEPS.split(',') : null;
  await Promise.all(pages.filter((p) => !only || only === p.name).flatMap((p) => [ // (each mostly waits for marks to go)
    ...(!steps || steps.some((s) => s !== '7') ? [scenario(open, BASE, ok, sleep, allErrors, p)] : []),
    ...(!steps || steps.includes('7') ? [unrest(open, BASE, ok, sleep, allErrors, p)] : []),
  ]));
}
