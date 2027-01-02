// Real-browser checks for Phase 7, Boons and Relics (docs/PLAN-PHASE7.md; docs/briefs/phase7-hookup.md): run by tools/check.mjs (`--only=phase7`),
// desktop and phone, seed 27. Real presses wherever a press matters; dev hooks only to set the stage and to read state. Screenshots go to
// screenshots/phase7/ (the gallery) unless PHASE7_SHOTS=0.
//   1. a Relic on a frontier region: the glinting chest is drawn (its screen point is on the map), the region card shows the Relic line before you commit
//   2. Attack (a real press), win (dev hook), Continue (a real press): the Relic's claim moment, then the Boon draft with three framed cards
//   3. Reroll (a real press) costs 1 Renown and deals a new offer; the K1 hint line is on the first draft
//   4. a real press on a card takes it: owned, the draft closes, the map is reached
//   5. the claimed Relic is in the Reliquary (found, held), the Boon in the owned strip (Realm panel, a real press on its icon shows its line)
//   6. "Decide later" leaves an offer pending: the HUD's Boon chip; a press on the chip reopens it; a replaced offer shows the gentle note
//   7. a Duo via dev hooks (Scorched Earth owned, Engineers offered): the pick plays the Duo reveal; the Duo is in the strip
//   8. every rarity frame (Common, Rare, Legendary, Cursed) and the Champion's eye frame, shot; two Boons left: two cards, and a reroll that is refused with the reason
//   9. no console errors
//   A page of its own (`heldScenario`): a brand-new realm where the Boons wait their turn (one new thing at a time): two wins that each bring a Boon give two Boons.
import { mkdir } from 'node:fs/promises';
import { makeOpen, settledCentre, look } from './robustChecks.mjs';

const OUT = 'screenshots/phase7';

async function scenario(open, BASE, ok, sleep, allErrors, { width, height, mobile, name }) {
  const t = await open(`${BASE}/index.html?dev=1&seed=27`, { width, height, mobile });
  const q = (fn, ...a) => t.page.eval(fn, ...a);
  const tag = (s) => `phase7 ${name}: ${s}`;
  const shoot = process.env.PHASE7_SHOTS !== '0';
  const shot = async (n) => { if (shoot) { await t.page.screenshot(`${OUT}/${name}-${n}.png`); console.log(`  shot ${OUT}/${name}-${n}.png`); } };
  const press = async (x, y, until) => { // (`until`: the mouse stays down until the page says so, 2 s at most)
    if (mobile) {
      await t.page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
      await sleep(80);
      await t.page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await t.page.mouse('mouseMoved', x, y, 'none', 0);
      await t.page.mouse('mousePressed', x, y, 'left', 1);
      await sleep(90);
      if (until) await t.waitFor(until, 2000);
      await t.page.mouse('mouseReleased', x, y, 'left', 0);
    }
  };
  const centre = (sel, txt) => q((s, tx) => {
    const e = [...document.querySelectorAll(s)].find((x) => x.getClientRects().length && !x.closest('[hidden]') && (!tx || x.textContent.includes(tx)));
    if (!e) return null;
    e.scrollIntoView({ block: 'nearest' });
    const r = e.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, sel, txt || null);
  const pressSel = async (sel, txt, until) => { const c2 = await settledCentre(() => centre(sel, txt), sleep, t.page); if (!c2) return false; await press(c2.x, c2.y, until); await sleep(250); return true; };
  const shown = (sel) => q((s) => { const e = document.querySelector(s); return !!e && !e.hidden && !e.closest('[hidden]') && e.getClientRects().length > 0; }, sel);
  const boons = () => q(() => JSON.parse(JSON.stringify(window.__hd.state.boons2)));
  const draftCards = () => q(() => [...document.querySelectorAll('.boon-draft .boon-card')].map((c) => ({ id: c.dataset.boon, frame: c.dataset.rarity, text: c.textContent })));

  try {
    ok(await t.atTitle(), tag('boots'));
    ok(await t.clickText('button', 'New Realm'), tag('New Realm'));
    ok(await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('the world is up'));
    await q(async () => {
      const hd = window.__hd;
      window.__HD_TEST_NO_BOON_MOMENTS = false; // this check is about them
      hd.hideDev(true);
      const { TUTORIAL_STEPS } = await import(new URL('game/scenes/timing.js', document.baseURI).href);
      // every step seen except K1 (the first draft's line), so no other hint stands in the way
      hd.state.tutorial.seen = Object.fromEntries(TUTORIAL_STEPS.filter((s) => s.id !== 'K1').map((s) => [s.id, true]));
      hd.state.settings.hints = true;
      hd.conquerRegions(2); // past the tutorial ring: Boons are unlocked from the next battle won
    });
    await sleep(900);

    // 1. a Relic on the frontier: the chest glints, the card says so before you commit
    const stage = await q(async () => {
      const hd = window.__hd;
      const { frontier, difficulty } = await import(new URL('game/meta/progression.js', document.baseURI).href);
      const ids = frontier(hd.state, hd.world).sort((a, b) => hd.world.regions[a].tier - hd.world.regions[b].tier || a - b);
      // a win that drafts (PLAN-PHASE7 gate): the card reads Fair or harder at attack time (an Easy win drafts nothing)
      // read with the commander the card credits (battle.js labelAtAttack); PLAN-PHASE11's softer early ladder can leave the whole second ring Easy,
      // so then the hardest non-capital region is staged (winBattle decides the fight either way)
      const { bestFreeGeneral } = await import(new URL('game/meta/generals.js', document.baseURI).href);
      const card = (id) => { const g = bestFreeGeneral(hd.state, hd.world, id, Date.now()); return difficulty(hd.state, hd.world, id, g ? { commander: g.id } : {}); };
      const soft = ids.filter((id) => !hd.world.regions[id].isCapital);
      const rid = soft.find((id) => card(id).label !== 'Easy') ?? soft.slice().sort((a, b) => card(a).ratio - card(b).ratio)[0] ?? ids[0];
      hd.placeRelic(rid, 'sundial');
      return { rid, placed: hd.state.relics.placed };
    });
    ok(stage.placed[stage.rid] === 'sundial', tag(`the Sundial lies in region ${stage.rid}`));
    await q((id) => window.__hd.flyToRegion(id, 40, 1), stage.rid);
    await sleep(900);
    const chest = await q(async (id) => {
      const hd = window.__hd;
      const { relicMarkPos } = await import(new URL('game/render/relicMarks.js', document.baseURI).href);
      const p = relicMarkPos(hd.camera, hd.world, id);
      return p && { ...p, onScreen: p.x > 0 && p.y > 0 && p.x < innerWidth && p.y < innerHeight, marks: hd.services.boons.relicMarks() };
    }, stage.rid);
    ok(!!chest && chest.onScreen && chest.marks.includes(stage.rid), tag(`the glinting chest is on the map (${chest && Math.round(chest.x)}, ${chest && Math.round(chest.y)})`));
    await shot('01-relic-glint');
    await q((id) => window.__hd.selectRegion(id), stage.rid);
    ok(await t.waitFor(() => { const l = document.querySelector('.region-card-relic'); return !!l && !l.hidden && /Relic: Sundial\./.test(l.textContent); }, 4000), tag('the region card shows "Relic: Sundial." before you commit'));
    await sleep(700);
    await shot('02-relic-card-line');

    // 2. Attack, win, Continue: the claim moment, then the draft
    ok(await pressSel('.region-card-action:not([hidden])'), tag('a press on Attack'));
    ok(await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 30000), tag('the battle is live'));
    await q(() => window.__hd.winBattle());
    ok(await t.waitFor(() => { const c = document.querySelector('.results-card'); return !!c && !c.hidden && c.dataset.result === 'victory'; }, 30000), tag('Victory'));
    await sleep(1600);
    // the claim is a timed veil (3.6 s on the page's clock, ui/relicClaim.js): its first and last visible frames are recorded in the page, so on a slow page
    // (--cpu) the shot never eats the time the press needs, and the press is proven to END it early (not the veil timing out on its own)
    await q(() => { window.__claimClick = null; addEventListener('click', (e) => { const c = document.querySelector('.relic-claim'); if (window.__claimClick == null && c && e.target instanceof Element && c.contains(e.target)) window.__claimClick = !c.hidden; }, true); });
    await q(() => { window.__claimAt = null; window.__claimEnd = null; const poll = () => { const c = document.querySelector('.relic-claim'); const on = !!c && !c.hidden; if (on && window.__claimAt == null) window.__claimAt = performance.now(); if (!on && window.__claimAt != null) { window.__claimEnd = performance.now(); return; } requestAnimationFrame(poll); }; poll(); });
    ok(await t.clickText('.results-action', 'Continue'), tag('a press on Continue'));
    ok(await t.waitFor(() => { const c = document.querySelector('.relic-claim'); return !!c && !c.hidden; }, 5000), tag('the Relic claim moment plays'));
    // at normal speed the shot waits for the art to land; a slow page presses at once (the state and the words are read after the press)
    await sleep(200);
    if (await q(() => window.__claimEnd == null && performance.now() - window.__claimAt < 700)) { await sleep(900); await shot('03-relic-claim'); }
    const pressAt = await q(() => performance.now() - window.__claimAt);
    // the press's click reached the claim while it was still up (its own click handler ends it at once): it skipped the moment, not the 3.6 s timer
    const cc = await centre('.relic-claim'); // the veil covers the screen and does not move: pressed at once (a settled aim would eat the clock on a slow page)
    if (cc) await press(cc.x, cc.y);
    ok(!!cc && await t.waitFor(() => window.__claimEnd != null && window.__claimClick != null, 4000) && await q(() => window.__claimClick === true),
      tag(`a press skips the claim moment (pressed ${Math.round(pressAt)} ms in, ended ${Math.round(await q(() => (window.__claimEnd ?? NaN) - window.__claimAt))} ms in, of 3600)`));
    const claimed = await q(() => ({ owned: window.__hd.state.relics.owned, found: window.__hd.state.generals.reliquary.found, text: document.querySelector('.relic-claim').textContent }));
    ok(claimed.owned.includes('sundial') && claimed.found.includes('sundial') && /Sundial/.test(claimed.text), tag('the Sundial is claimed for the dynasty and found for the Reliquary'));
    ok(await t.waitFor(() => { const d = document.querySelector('.boon-draft'); return !!d && !d.hidden; }, 5000), tag('the Boon draft follows the result card'));
    await sleep(900);
    const first = await draftCards();
    const b0 = await boons();
    ok(first.length === 3 && first.every((c) => c.id && ['common', 'rare', 'legendary', 'cursed'].includes(c.frame)), tag(`three framed cards (${first.map((c) => `${c.id}:${c.frame}`).join(', ')})`));
    ok(!!b0.pending && b0.pending.choices.join() === first.map((c) => c.id).join(), tag('the cards are the pending offer'));
    ok(await shown('.boon-draft-hint'), tag('the first draft carries the K1 hint line'));
    await shot('04-draft');

    // 3. Reroll: 1 Renown, a new offer
    const r0 = await q(async () => { const s = window.__hd.state; const m = await import(new URL('game/meta/renownState.js', document.baseURI).href); m.earnRenown(s, 3, 'deed'); window.__hd.services.boons.refreshDraft(); return m.renownPoints(s); });
    await sleep(200);
    ok(await pressSel('.boon-reroll'), tag('a press on Reroll'));
    await sleep(700);
    const second = await draftCards();
    const r1 = await q(async () => (await import(new URL('game/meta/renownState.js', document.baseURI).href)).renownPoints(window.__hd.state));
    ok(r1 === r0 - 1, tag(`the reroll cost 1 Renown (${r0} -> ${r1})`));
    ok(second.length === 3 && second.map((c) => c.id).join() !== first.map((c) => c.id).join(), tag(`a new offer (${second.map((c) => c.id).join(', ')})`));
    const priceText = await q(() => document.querySelector('.boon-reroll').textContent);
    ok(/Reroll/.test(priceText) && /1/.test(priceText), tag(`Reroll shows its Renown price ("${priceText.trim()}")`));

    // 4. a press on a card takes it
    const pickId = (second.find((c) => !['scorchedEarth', 'engineers'].includes(c.id)) || second[0]).id; // the Duo below needs both of its halves free
    // (every frame is looked at until the draft is gone: the card dims under the mouse, then lifts, and the other two fall away; the animation that dealt them held all three still, 18I)
    await q((id) => {
      const seen = window.__pick = { dims: 1, lifts: 1, others: 1 }; const draft = document.querySelector('.boon-draft');
      const look = () => {
        if (draft.hidden) return;
        for (const c of draft.querySelectorAll('.boon-card')) {
          const s = getComputedStyle(c); const scale = s.transform === 'none' ? 1 : new DOMMatrix(s.transform).a;
          if (c.dataset.boon !== id) seen.others = Math.min(seen.others, Number(s.opacity)); else { seen.dims = Math.min(seen.dims, Number(s.opacity)); seen.lifts = Math.max(seen.lifts, scale); }
        }
        requestAnimationFrame(look);
      };
      look();
    }, pickId);
    ok(await pressSel(`.boon-card[data-boon="${pickId}"]`, null, () => window.__pick.dims < 0.97), tag(`a press on ${pickId}`)); // (a press of 90 ms can lie between two frames of a busy machine: then no frame shows it)
    ok(await t.waitFor(() => { const d = document.querySelector('.boon-draft'); return !!d && d.hidden; }, 5000), tag('the draft closes after the pick'));
    const pick = await q(() => window.__pick);
    ok(pick.lifts > 1.02 && pick.others < 0.6, tag(`the chosen card lifted and the others fell away (${pick.lifts.toFixed(2)} times its size; the others down to ${pick.others.toFixed(2)})`));
    if (!mobile) ok(pick.dims < 0.97, tag(`it dimmed under the press (down to ${pick.dims.toFixed(2)})`)); // (an imitated finger never presses a control in Chrome)
    const b1 = await boons();
    ok(b1.owned.includes(pickId) && !b1.pending, tag(`${pickId} is owned; nothing pending`));
    ok(await t.waitFor(() => window.__hd.scene === 'world', 10000), tag('the map is reached'));
    await sleep(2600);

    // 5. the Realm panel: the owned strip and the Reliquary
    ok(await pressSel('.hud-btn[aria-label^="Realm"]'), tag('a press opens the Realm panel'));
    ok(await t.waitFor(() => { const r = document.querySelector('.realm'); return !!r && !r.hidden; }, 4000), tag('the Realm panel is open'));
    await sleep(500);
    const strip = await q(() => [...document.querySelectorAll('.boon-strip .boon-chip')].map((c) => c.getAttribute('aria-label')));
    ok(strip.length >= 2, tag(`the owned strip holds the Boon and the Relic (${strip.length} icons)`));
    ok(await pressSel('.boon-strip .boon-chip'), tag('a press on the first strip icon'));
    ok(await t.waitFor(() => { const d = document.querySelector('.boon-strip-detail'); return !!d && !d.hidden && d.textContent.length > 10; }, 2000), tag('its line shows under the strip'));
    await shot('05-boons-strip');
    const rel = await q(() => [...document.querySelectorAll('.reliquary-slot')].map((s) => ({ relic: s.dataset.relic, found: s.classList.contains('is-found'), owned: s.classList.contains('is-owned') })));
    // one slot per Relic in config (Phase 8 grew the pool), the Sundial found and held, every other slot unknown
    const relicTotal = await q(() => import(new URL('game/config/relics.js', document.baseURI).href).then((m) => m.RELIC_LIST.length));
    ok(rel.length === relicTotal && rel.some((s) => s.relic === 'sundial' && s.found && s.owned) && rel.filter((s) => !s.found).length === relicTotal - 1, tag(`the Reliquary: ${relicTotal} slots, the Sundial found and held, ${relicTotal - 1} unknown`));
    await q(() => { const s = document.querySelector('.reliquary'); if (s) s.scrollIntoView({ block: 'start' }); });
    await sleep(300);
    await shot('06-reliquary');
    await pressSel('.realm-close');
    await sleep(400);

    // 6. Decide later: the chip; the chip reopens; a replaced offer gets the note
    await q(() => { window.__hd.offerBoons('battle'); window.__hd.services.boons.openPending(); });
    ok(await t.waitFor(() => { const d = document.querySelector('.boon-draft'); return !!d && !d.hidden; }, 3000), tag('an offer opens'));
    await look(t.page, sleep);
    ok(await pressSel('.boon-later'), tag('a press on Later'));
    ok(await t.waitFor(() => { const c = document.querySelector('.hud-boon-chip'); return !!c && !c.hidden && c.getClientRects().length; }, 3000), tag('the "Boon pending" chip is on the HUD'));
    await sleep(400);
    await shot('07-pending-chip');
    // a new offer replaces the waiting one (as a second battle won would)
    await q(async () => { const m = await import(new URL('game/meta/boons.js', document.baseURI).href); m.offerBoons(window.__hd.state, window.__hd.world, 'battle'); });
    await sleep(600);
    ok(await pressSel('.hud-boon-chip'), tag('a press on the chip'));
    ok(await t.waitFor(() => { const d = document.querySelector('.boon-draft'); return !!d && !d.hidden; }, 3000), tag('the chip reopens the draft'));
    ok(await t.waitFor(() => { const n = document.querySelector('.boon-draft-note'); return !!n && !n.hidden && /missed/i.test(n.textContent); }, 2000), tag('the replaced offer shows the gentle note'));
    await sleep(600);
    await shot('08-missed-note');
    await pressSel('.boon-later');
    await sleep(300);

    // 7. a Duo: Scorched Earth owned, Engineers offered
    await q(() => { window.__hd.grantBoons(['scorchedEarth']); window.__hd.offerBoons(['engineers', 'tithe', 'phalanx']); window.__hd.services.boons.openPending(); });
    ok(await t.waitFor(() => { const c = document.querySelector('.boon-card[data-boon="engineers"]'); return !!c && !c.closest('[hidden]'); }, 3000), tag('Engineers is on offer'));
    ok(await q(() => /Fire Arrows/.test(document.querySelector('.boon-card[data-boon="engineers"]').textContent)), tag('its card says it completes Fire Arrows'));
    await sleep(500);
    ok(await pressSel('.boon-card[data-boon="engineers"]'), tag('a press on Engineers'));
    ok(await t.waitFor(() => { const d = document.querySelector('.duo-reveal'); return !!d && !d.hidden; }, 4000), tag('the Duo reveal plays'));
    await sleep(1500);
    ok(await q(() => /Fire Arrows/.test(document.querySelector('.duo-reveal').textContent)), tag('it names Fire Arrows'));
    await shot('09-duo-reveal');
    ok(await t.waitFor(() => document.querySelector('.duo-reveal').hidden, 6000), tag('the reveal ends by itself'));
    ok(await q(async () => { const m = await import(new URL('game/meta/boons.js', document.baseURI).href); return m.duoInfo(window.__hd.state).find((d) => d.id === 'fireArrows').active; }), tag('Fire Arrows is active'));

    // 8. the frames: one of each, and the Champion's eye
    const sets = [['hitAndRun', 'turncoats', 'warlordsMark'], ['fortuneFavours', 'bloodPrice', 'martyrsCrown']];
    for (let i = 0; i < sets.length; i++) {
      const set = sets[i];
      await q((s) => { window.__hd.offerBoons(s); window.__hd.services.boons.openPending(); }, set);
      ok(await t.waitFor((s) => [...document.querySelectorAll('.boon-draft:not([hidden]) .boon-card')].map((c) => c.dataset.boon).join() === s.join(), 3000, set), tag(`the offer ${set.join(', ')}`));
      await sleep(800);
      const fr = await draftCards();
      if (i === 0) ok(fr.map((c) => c.frame).join() === 'common,rare,legendary', tag('Common bronze, Rare silver-blue, Legendary gold frames'));
      else ok(fr.every((c) => c.frame === 'cursed') && await q(() => [...document.querySelectorAll('.boon-card .boon-card-warn')].every((w) => !w.hidden)), tag('Cursed crimson-violet frames with the warning mark'));
      await shot(i === 0 ? '10-frames-common-rare-legendary' : '11-frames-cursed');
      await pressSel('.boon-later');
      await sleep(300);
    }
    await q(() => { window.__hd.offerBoons(['kingslayer', 'siegecraft', 'secondWind'], 'champion'); window.__hd.services.boons.openPending(); });
    ok(await t.waitFor(() => { const d = document.querySelector('.boon-draft'); return !!d && !d.hidden && d.classList.contains('is-champion-eye'); }, 3000), tag("the Champion's eye frame"));
    await sleep(800);
    await shot('12-champions-eye');
    await pressSel('.boon-later');
    await sleep(400);
    // what a capital or the Dragon leaves says that it is a prize (PLAN-PHASE24 24J)
    await q(() => { window.__hd.offerBoons('capital'); window.__hd.services.boons.openPending(); });
    ok(await t.waitFor(() => { const d = document.querySelector('.boon-draft'); return !!d && !d.hidden && !d.classList.contains('is-champion-eye') && /A prize of the great battles: every card is Rare or better/.test(d.textContent); }, 3000), tag("a capital's draft says that every card is Rare or better"));
    await sleep(500);
    const prize = await draftCards();
    ok(prize.length === 3 && prize.every((c) => c.frame !== 'common'), tag(`and it is so (${prize.map((c) => c.frame).join(', ')})`));
    await shot('13-capital');
    await pressSel('.boon-later');
    await sleep(400);

    // 8b. a dynasty that owns nearly every Boon is offered two: no third card left over from the offer before (pressing it closed the draft), and no Renown taken for a
    // reroll that could only deal the same two again
    const had = await boons();
    const last = ['kingslayer', 'secondWind'];
    await q(async (two) => {
      const hd = window.__hd; const im = (path) => import(new URL(path, document.baseURI).href);
      (await im('game/meta/renownState.js')).earnRenown(hd.state, 5, 'deed');
      hd.grantBoons((await im('game/meta/boons.js')).allBoons().map((b) => b.id).filter((id) => !two.includes(id)));
      hd.offerBoons('battle'); hd.services.boons.openPending();
    }, last);
    const onTable = () => q(() => [...document.querySelectorAll('.boon-draft:not([hidden]) .boon-card')].filter((c) => c.getClientRects().length).map((c) => c.dataset.boon || 'an empty card').sort().join(', '));
    await sleep(800);
    ok(await onTable() === last.join(', '), tag(`two Boons are left: two cards (${await onTable()})`));
    await shot('13-two-left');
    const purse = () => q(async () => (await import(new URL('game/meta/renownState.js', document.baseURI).href)).renownPoints(window.__hd.state));
    const renown = await purse();
    await pressSel('.boon-reroll');
    ok(await purse() === renown && await q(() => { const b = document.querySelector('.boon-reroll'); return b.disabled && /could only deal these again/.test(b.getAttribute('aria-label')) && /the last ones left/.test(document.querySelector('.boon-draft-sub').textContent); }), tag('a reroll takes nothing, and the card says that these are the last ones left'));
    ok(await pressSel('.boon-card[data-boon="kingslayer"]') && await t.waitFor(() => document.querySelector('.boon-draft').hidden && window.__hd.state.boons2.owned.includes('kingslayer'), 4000), tag('a press takes one of the two'));
    await q((b) => { Object.assign(window.__hd.state.boons2, b); window.__hd.services.onBoonsChanged?.(); }, had);
    await sleep(400);

    // 9. in battle: Scorched Earth's ground burns and is drawn again after a reload (§7C); Warlord's Mark doubles every Nth squad (a small pop)
    await q(async () => {
      const hd = window.__hd;
      hd.grantBoons(['warlordsMark']);
      const { frontier } = await import(new URL('game/meta/progression.js', document.baseURI).href);
      const ids = frontier(hd.state, hd.world).sort((a, b) => hd.world.regions[a].tier - hd.world.regions[b].tier || a - b);
      hd.selectRegion(ids[0]);
    });
    await sleep(900);
    ok(await pressSel('.region-card-action:not([hidden])'), tag("a press on Attack (with Warlord's Mark and Scorched Earth)"));
    ok(await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 30000), tag('the battle is live'));
    ok(await q(() => !!(window.__hd.battle.player.boons && window.__hd.battle.player.boons.warlordEvery > 0 && window.__hd.battle.player.boons.scorchSec > 0)), tag('the battle carries the Boons (battle.player.boons)'));
    await q(async () => {
      const hd = window.__hd;
      const S = await import(new URL('game/battle/sim.js', document.baseURI).href);
      const b = hd.battle;
      b.player.powers = { ...(b.player.powers || {}), firestorm: Math.max(1, (b.player.powers || {}).firestorm || 0) };
      b.player.powersBlocked = undefined;
      const foe = b.sites.filter((s) => s.owner !== 0).sort((a, z) => z.troops - a.troops)[0];
      const tile = b.arena.tiles.find((x) => x.i === foe.tile);
      S.issue(b, { type: 'power', owner: 0, power: 'firestorm', target: { q: tile.q, r: tile.r } });
    });
    ok(await t.waitFor(() => (window.__hd.boonFxInfo()?.scorch || 0) > 0, 6000), tag("Scorched Earth's ground burns"));
    await q(() => window.__hd.services.battles.setPaused(true)); // hold the battle clock: the ground must still be burning after the reload
    await sleep(300);
    await shot('13-scorched-earth');
    // §7C: save, reload, Continue: the burning ground comes back from the battle's own record
    await q(() => { window.__hd.services.autosave.save(); });
    await t.page.goto(`${BASE}/index.html?dev=1&seed=27`);
    ok(await t.atTitle(), tag('reloaded'));
    await q(() => { window.__HD_TEST_NO_BOON_MOMENTS = false; });
    ok(await t.clickText('button', 'Continue'), tag('Continue'));
    ok(await t.waitFor(() => window.__hd.scene === 'world' || window.__hd.scene === 'battle', 30000), tag('the realm is back'));
    await sleep(1500);
    await q(() => { const hd = window.__hd; if (hd.scene !== 'battle') { const r = hd.battles.list()[0]; if (r) hd.services.switchToBattle(r.id); } });
    ok(await t.waitFor(() => window.__hd.scene === 'battle' && !!window.__hd.battle, 20000), tag('the saved battle is shown'));
    ok(await t.waitFor(() => (window.__hd.boonFxInfo()?.scorch || 0) > 0, 6000), tag('the scorched ground is drawn again after the reload'));
    await sleep(600);
    await shot('14-scorch-after-reload');
    ok(await t.waitFor(() => window.__hd.battlePhase === 'live', 20000), tag('the battle is live again'));
    await q(() => window.__hd.services.battles.setPaused(false)); // (it waits for its player, PLAN-PHASE24 24H: `back` presses the button)
    await q(async () => {
      const hd = window.__hd;
      const S = await import(new URL('game/battle/sim.js', document.baseURI).href);
      const R = await import(new URL('game/battle/routing.js', document.baseURI).href);
      const b = hd.battle;
      const camp = b.sites.find((s) => s.type === 'camp' && s.owner === 0);
      camp.troops = Math.max(camp.troops, 400);
      const tgt = b.sites.filter((s) => s.owner !== 0 && R.canRoute(b, 0, camp.id, s.id)).sort((a, z) => a.troops - z.troops)[0];
      const n = (b.player.boons.warlordEvery || 4) + 1;
      for (let i = 0; i < n; i++) S.issue(b, { type: 'send', owner: 0, from: camp.id, to: tgt.id, fraction: 0.1 });
    });
    const wm = await t.waitFor(() => (window.__hd.boonFxInfo()?.triggered?.warlordsMark || 0) > 0, 8000);
    const diag = wm ? '' : await q(() => { const b = window.__hd.battle; return JSON.stringify({ fx: b && b.boonFx, info: window.__hd.boonFxInfo(), boons: b && b.player.boons }); });
    ok(wm, tag(`Warlord's Mark fires (boonTriggered)${diag ? ` ${diag}` : ''}`));
    await sleep(250);
    ok(await q(() => (window.__hd.boonFxInfo()?.pops || 0) <= 6), tag('the pops stay few (6 at most)'));
    await shot('15-battle-boon-pop');

    const errs = t.unexpected();
    ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs[0]}` : ''}`));
    allErrors.push(...errs);
  } catch (e) {
    ok(false, tag(`scenario threw: ${e && e.message}`));
  }
  await t.page.close();
}

/**
 * The first Boon of a realm waits behind the system that was introduced last (game/app/pacer.js). A quick player wins the next battle meanwhile, and that win's
 * offer took the place of the first, which nobody had seen: no card, no chip, no word (PLAN-PHASE17 17Z). Both come now, one after the other.
 */
async function heldScenario(open, BASE, ok, sleep, allErrors, { width, height, mobile, name }) {
  const t = await open(`${BASE}/index.html?dev=1&seed=27`, { width, height, mobile });
  const q = (fn, ...a) => t.page.eval(fn, ...a);
  const tag = (s) => `phase7 ${name}, the first Boons: ${s}`;
  const offered = () => q(() => {
    const seen = (e) => !!e && !e.hidden && e.getClientRects().length > 0;
    return {
      draft: [...document.querySelectorAll('.boon-draft:not([hidden]) .boon-card')].filter(seen).map((c) => c.dataset.boon), chip: seen(document.querySelector('.hud-boon-chip')),
      note: [...document.querySelectorAll('.boon-draft-note')].filter(seen).map((e) => e.textContent).join(' '), toasts: [...document.querySelectorAll('.toast')].map((e) => e.textContent.trim()).filter((x) => /Boon/.test(x)),
      owned: window.__hd.state.boons2.owned.slice(),
    };
  });
  try {
    ok(await t.atTitle() && await t.clickText('button', 'New Realm') && await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('a new realm'));
    await q(() => {
      const hd = window.__hd;
      window.__HD_TEST_NO_BOON_MOMENTS = false; window.__HD_TEST_NO_PACING = false; // as a player has them
      hd.hideDev(true);
      hd.state.settings.hints = false;
      hd.conquerRegions(2); // Boons are unlocked from the next battle won
      hd.state.frontier.activeSec = 0; // (the first raid's own quiet time is far off)
      hd.services.pacer.reset();
      hd.services.pacer.introduce('something new'); // a moment ago (a name of the check's own: what the realm knows already starts no wait)
    });
    await sleep(700);
    ok(await q(() => !window.__hd.services.pacer.ready('boons')), tag('(control) the Boons have to wait their turn'));
    for (const n of ['first', 'second']) {
      await q(async () => {
        const hd = window.__hd;
        const P = await import(new URL('game/meta/progression.js', document.baseURI).href);
        const id = P.attackableFrontier(hd.state, hd.world).find((x) => !hd.world.regions[x].type && !hd.world.regions[x].isCapital && !hd.state.relics.placed[x]);
        hd.startBattle(id);
      });
      ok(await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 30000), tag(`the ${n} battle is live`));
      await q(() => { window.__hd.battles.list()[0].labelAtAttack = 'Fair'; window.__hd.winBattle(); }); // (a first ring often reads Easy, which brings no Boon)
      await t.waitFor(() => { const c = document.querySelector('.results-card'); return !!c && !c.hidden && c.dataset.result === 'victory'; }, 30000);
      await look(t.page, sleep, 900);
      await t.clickText('.results-action', 'Continue');
      ok(await t.waitFor(() => window.__hd.scene === 'world' && !!window.__hd.state.boons2.pending, 12000), tag(`the ${n} win leads to the map, with an offer made`));
      await sleep(900);
      const o = await offered();
      ok(!o.draft.length && !o.chip && !o.toasts.length, tag(`it waits its turn: no card, no chip, no word (${JSON.stringify(o)})`));
    }
    // the wait goes by, as often as it takes: the streak, the Deeds and the Bounty Board may have their turn first
    await q(async () => { for (let i = 0; i < 12 && !window.__hd.services.pacer.known('boons'); i++) { window.__hd.state.stats.playSec += 200; await new Promise((r) => setTimeout(r, 250)); } });
    for (const [n, word] of [['the second win’s', 'A Boon awaits'], ['the first win’s', 'Another Boon awaits']]) {
      ok(await t.waitFor(() => { const c = document.querySelector('.hud-boon-chip'); return !!c && !c.hidden && c.getClientRects().length > 0; }, 6000), tag(`${n} Boon has its chip`));
      // (on a phone the word waits while a rival speaks, and behind the two notices that are up already)
      const told = await t.waitFor((w) => [...document.querySelectorAll('.toast')].some((e) => e.textContent.trim().startsWith(w)), 15000, word);
      const o = await offered();
      ok(told && o.toasts.length === 1, tag(`and one word: ${o.toasts.join(' | ') || 'none'}`));
      await look(t.page, sleep);
      await t.clickSel('.hud-boon-chip');
      ok(await t.waitFor(() => { const d = document.querySelector('.boon-draft'); return !!d && !d.hidden; }, 4000), tag('a press on the chip opens it'));
      await look(t.page, sleep, 500);
      const d = await offered();
      ok(d.draft.length === 3 && !d.note && d.draft.every((id) => !d.owned.includes(id)), tag(`three cards, and no word of a missed pick (${d.draft.join(', ')}${d.note ? `; ${d.note}` : ''})`));
      await t.clickSel(`.boon-card[data-boon="${d.draft[0]}"]`);
      ok(await t.waitFor((id) => document.querySelector('.boon-draft').hidden && window.__hd.state.boons2.owned.includes(id), 6000, d.draft[0]), tag(`a press takes ${d.draft[0]}`));
    }
    await sleep(900);
    const end = await offered();
    ok(end.owned.length === 2 && !end.chip && !end.draft.length, tag(`two wins, two Boons, nothing left over (${end.owned.join(', ')})`));
    const errs = t.unexpected();
    ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs[0]}` : ''}`));
    allErrors.push(...errs);
  } catch (e) {
    ok(false, tag(`scenario threw: ${e && e.message}`));
  }
  await t.page.close();
}

export async function phase7Checks({ launch, BASE, ok, sleep, allErrors }) {
  console.log('\n== phase7: Relic glint and card line, claim, the Boon draft (reroll, pick), the pending chip, a Duo, the frames, the Reliquary ==');
  await mkdir(OUT, { recursive: true });
  const open = makeOpen(launch, sleep);
  const only = process.env.PHASE7_ONLY || '';
  const DESKTOP = { width: 1440, height: 900, mobile: false, name: 'desktop' }; const PHONE = { width: 390, height: 844, mobile: true, name: 'phone' };
  if (!only || only === 'desktop') await scenario(open, BASE, ok, sleep, allErrors, DESKTOP);
  if (!only || only === 'phone') await scenario(open, BASE, ok, sleep, allErrors, PHONE);
  for (const dev of [DESKTOP, PHONE]) if (!only || only === dev.name || only === 'held') await heldScenario(open, BASE, ok, sleep, allErrors, dev);
}
