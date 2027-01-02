// The continent is whole (PLAN-PHASE24 24G): the last region falls, by surrender and in battle, and the game says so and shows the way on. Every button of the card,
// a look at the Realm long before, a reload, Reduce Motion, the Dragon fought after it, and a challenge, which must stay quiet. Run by tools/check.mjs (`--only=whole`);
// WHOLE_ONLY=phone|desktop|narrow|still|dragon|challenge runs one page.
import { makeOpen } from './robustChecks.mjs';

const INIT = 'window.__HD_TEST_NO_PACING = true; window.__HD_TEST_NO_BOON_MOMENTS = true;';
const PAGES = [
  { name: 'phone', width: 390, height: 844, mobile: true, how: 'surrender' },
  { name: 'desktop', width: 1280, height: 720, how: 'battle' },
  { name: 'narrow', width: 320, height: 568, mobile: true, how: 'battle', text: 'larger' },
  { name: 'still', width: 844, height: 390, mobile: true, how: 'surrender' },
  { name: 'dragon', width: 390, height: 844, mobile: true },
  { name: 'challenge', width: 390, height: 844, mobile: true },
];

const NEXT = 'A new rival holds part of it: the Ashen Host, whose fallen rise again.'; // (the second dynasty)

/** In the page: everything but one region is the player's, and an army that region yields to. */
const STAGE = async () => {
  const hd = window.__hd;
  const s = hd.state;
  s.stats.battlesWon = 9;
  hd.hideDev(true);
  for (const u of ['recruitment', 'steel', 'armour', 'levy', 'firestorm']) s.upgrades[u] = 60;
  for (;;) {
    const left = hd.world.regions.filter((r) => s.owner[r.id] !== 0 && r.type !== 'dragon');
    if (left.length === 1) return { id: left[0].id, name: left[0].name, total: hd.world.regions.length };
    hd.conquerRegion(left.filter((r) => r.neighbors.some((n) => s.owner[n] === 0)).sort((a, b) => a.depth - b.depth || a.id - b.id)[0].id);
  }
};
const CARD = () => { const c = document.querySelector('.is-continent'); return c && c.getClientRects().length ? { words: c.querySelector('.continent-card').innerText.replace(/\s+/g, ' ').trim(), buttons: [...c.querySelectorAll('.modal-actions button')].map((b) => b.textContent) } : null; };
const WATCH = () => { const b = [...document.querySelectorAll('.is-continent .modal-actions button')][1]; const s = document.querySelector('.is-continent .keepsake-status'); const p = document.querySelector('.is-continent .modal-panel')?.getBoundingClientRect(); return b ? { words: b.textContent, busy: b.getAttribute('aria-busy') === 'true', said: s && !s.hidden ? s.textContent : '', whole: p.top >= 0 && p.bottom <= innerHeight } : null; };
const REALM_BUTTON = () => { const b = document.querySelector('.hud-realm'); return { label: b.getAttribute('aria-label'), dot: !b.querySelector('.hud-dot').hidden }; };

export async function wholeChecks({ launch, BASE, ok, sleep, allErrors }) {
  console.log('\n== whole: the last region of a continent falls: the map draws back, and a card says it is won and how to go on ==');
  const open = makeOpen(launch, sleep);
  const only = process.env.WHOLE_ONLY;
  /** The card is closed while the story still loads; then the Dragon's Lair is fought for, the game closed and opened again in the middle of that fight. */
  const dragon = async ({ t, q, tag }) => {
    const lair = await q(() => { const hd = window.__hd; const d = hd.world.regions.find((r) => r.type === 'dragon'); const was = hd.state.owner[d.id]; hd.completeRealm({ celebrate: true }); hd.state.owner[d.id] = was; return d.id; });
    ok(await t.waitFor(() => !!document.querySelector('.is-continent'), 15000), tag('every region but the Lair is held, and the card comes'));
    await sleep(600);
    let held = null;
    let free = false; // (it is asked for twice, game/app/later.js: the second time nothing holds it)
    t.page.on((m, p) => { if (m !== 'Fetch.requestPaused') return; if (free) t.page.send('Fetch.continueRequest', { requestId: p.requestId }); else held = p.requestId; });
    await t.page.send('Fetch.enable', { patterns: [{ urlPattern: '*scenes/replay.js*' }] });
    await t.clickText('.is-continent button', 'Watch your conquest');
    for (let i = 0; i < 60 && !held; i++) await sleep(100);
    const wait = await q(WATCH);
    ok(!!held && wait && wait.busy && /^Unrolling/.test(wait.words), tag(`while the story loads the card stays, its button says "${wait && wait.words}"`));
    await t.clickText('.is-continent button', 'Stay a while');
    await q((id) => window.__hd.startBattle(id), lair);
    ok(await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battle && window.__hd.battle.t > 1, 40000), tag('Stay a while, and the fight for the Lair begins'));
    free = true;
    await t.page.send('Fetch.continueRequest', { requestId: held });
    await t.waitFor(() => !!window.__hd.replay, 8000);
    const at = await q(() => window.__hd.battle.t);
    await sleep(1500);
    ok(await q((t0) => !!window.__hd.replay && !window.__hd.replay.playing && window.__hd.battle.t > t0 && !document.documentElement.hasAttribute('data-ending'), at), tag('the story arrives then, and does not play over the battle'));
    await t.page.send('Fetch.disable');
    await q(() => window.__hd.services.autosave.save());
    await t.page.goto(`${BASE}/index.html?dev=1&seed=7`);
    ok(await t.atTitle() && await t.clickText('button', 'Continue') && await t.waitFor(() => window.__hd.scene === 'battle' && !!window.__hd.battle, 40000), tag('closed and opened again: back in that fight'));
    await sleep(600);
    await t.clickSel('.battle-resume');
    await sleep(800);
    await q(() => window.__hd.loseBattle());
    await t.waitFor(() => { const c = document.querySelector('.results-card'); return !!c && !c.hidden; }, 20000);
    await sleep(1500);
    await q(() => [...document.querySelectorAll('.results-card button')].find((b) => /map|continue/i.test(b.textContent) && b.getClientRects().length).click());
    ok(await t.waitFor(() => window.__hd.scene === 'world', 10000), tag('lost, and back on the map'));
    await sleep(8000);
    ok(!(await q(CARD)), tag('the card does not come a second time'));
  };
  const page = async (view) => {
    const { name } = view;
    const tag = (m) => `whole ${name}: ${m}`;
    const t = await open(`${BASE}/index.html?dev=1&seed=7`, { ...view, init: INIT });
    const q = (fn, ...a) => t.page.eval(fn, ...a);
    try {
      ok(await t.atTitle() && await t.clickText('button', 'New Realm') && await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('a new realm'));
      await q(({ text, still }) => { const s = window.__hd.state.settings; s.leaderVoices = false; if (text) s.textSize = text; s.reduceMotion = still; }, { text: view.text, still: name === 'still' });
      if (name === 'dragon') { await dragon({ t, q, tag }); return; }
      if (name === 'challenge') {
        await q(async () => { const hd = window.__hd; hd.hideDev(true); hd.state.stats.battlesWon = 3; hd.conquerRegions(2); await hd.challenge.loadKit(); await hd.challenge.play('scenario', 'kingmaker'); });
        ok(await t.waitFor(() => !!window.__hd.services.inChallenge?.() && window.__hd.scene === 'world', 20000), tag('a scenario'));
        await sleep(2000);
        await q(() => window.__hd.completeRealm({ celebrate: true }));
        await sleep(6500);
        ok(!(await q(CARD)) && !(await q(REALM_BUTTON)).dot, tag('its little continent is whole, and nobody offers a dynasty'));
        return;
      }
      await t.clickSel('.hud-realm'); // a look at the Realm long before: the hint that speaks of Found a Dynasty was "seen" by it, and never came
      await t.waitFor(() => !document.querySelector('.realm').hidden, 4000);
      await sleep(400);
      await t.clickSel('.realm .modal-close, .realm [aria-label="Close"]');
      const last = await q(STAGE);
      await sleep(7000); // (the notices of two dozen conquests)
      ok(!(await q(REALM_BUTTON)).dot && !(await q(CARD)), tag(`one region is left (${last.name}): nothing is said yet`));
      if (view.how === 'surrender') {
        await q((id) => { window.__hd.selectRegion(id); }, last.id);
        await sleep(900);
        ok(await t.clickText('.region-card-action', 'Accept Surrender'), tag('a press on Accept Surrender'));
      } else {
        await q((id) => window.__hd.startBattle(id), last.id);
        await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 30000);
        await q(() => window.__hd.winBattle());
        await t.waitFor(() => { const b = document.querySelector('.results-card:not([hidden]) .btn-primary'); return !!b && b.getClientRects().length > 0; }, 20000);
        await sleep(1500);
        ok(await t.clickSel('.results-card .btn-primary'), tag('won in battle, a press on Continue'));
      }
      const from = Date.now();
      ok(await t.waitFor(() => !!document.querySelector('.is-continent'), 15000), tag(`the card comes, ${((Date.now() - from) / 1000).toFixed(1)} s later`));
      await sleep(600);
      const card = await q(CARD);
      const view1 = await q(() => { const { camera, world } = window.__hd; const b = world.bounds; return { w: (b.maxX - b.minX) * camera.zoom, h: (b.maxY - b.minY) * camera.zoom, W: innerWidth, H: innerHeight }; });
      ok(view1.w <= view1.W + 2 && view1.h <= view1.H + 2, tag(`the whole continent is in view (${Math.round(view1.w)} x ${Math.round(view1.h)} of ${view1.W} x ${view1.H})`));
      const facts = await q(async () => { const { legacyPointsForFounding } = await import(new URL('game/meta/legacy.js', document.baseURI).href); const { DYNASTY } = await import(new URL('game/config/meta.js', document.baseURI).href); const s = window.__hd.state; const lair = window.__hd.world.regions.find((r) => r.type === 'dragon' && s.owner[r.id] !== 0); return { stars: DYNASTY.starBase + s.dynasty.level, legacy: legacyPointsForFounding(s), lair: lair ? lair.name : null }; });
      ok(card.words.includes(`${facts.stars} more stars`) && card.words.includes(`${facts.legacy} Legacy point`) && (!facts.lair || card.words.includes(`the Dragon of ${facts.lair}`)), tag(`what it promises is what founding gives ("${card.words}")`));
      ok(card.words.includes(`to spend. ${NEXT}`), tag(`and it says what is new on the next continent ("${NEXT}")`)); // (PLAN-PHASE25 25D)
      if (process.env.WHOLE_SHOTS) await t.page.screenshot(`${process.env.WHOLE_SHOTS}/whole-${name}.png`);
      ok(card.buttons.join() === 'Stay a while,Watch your conquest,Found a Dynasty', tag(`its buttons: ${card.buttons.join(', ')}`));
      const box = await q(() => { const p = document.querySelector('.is-continent .modal-panel'); const r = p.getBoundingClientRect(); const cut = [...p.querySelectorAll('button, p, h2')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.left < -0.5 || b.right > innerWidth + 0.5 || e.scrollWidth > e.clientWidth + 1); }).map((e) => e.textContent); return { top: r.top, bottom: innerHeight - r.bottom, cut }; });
      ok(box.top >= 0 && box.bottom >= 0 && !box.cut.length, tag(`it is whole on the screen (${Math.round(box.top)} px above, ${Math.round(box.bottom)} px below${box.cut.length ? `, cut: ${box.cut.join(' | ')}` : ''})`));

      // the story, and the card again after it
      if (name === 'phone' || name === 'desktop') {
        if (name === 'phone') { // once without a network
          await t.page.send('Network.enable');
          await t.page.send('Network.setBlockedURLs', { urls: ['*scenes/replay.js*'] });
          await t.clickText('.is-continent button', 'Watch your conquest');
          await t.waitFor(() => !!document.querySelector('.is-continent .keepsake-status:not([hidden])'), 8000);
          const no = await q(WATCH);
          ok(no && !no.busy && no.words === 'Watch your conquest' && /could not be loaded/.test(no.said) && no.whole, tag(`offline the card stays and says so: "${no && no.said}"`));
          await t.page.send('Network.setBlockedURLs', { urls: [] });
          await sleep(500);
        }
        await t.clickText('.is-continent button', 'Watch your conquest');
        ok(await t.waitFor(() => !!window.__hd.replay?.playing, 20000) && !(await q(CARD)), tag('Watch your conquest plays the story'));
        await sleep(1500);
        await t.clickSel('.replay-close');
        ok(await t.waitFor(() => !window.__hd.replay.playing && !!document.querySelector('.is-continent'), 6000), tag('closed, the card is there again'));
        await sleep(600);
      }
      if (name === 'still') {
        await t.clickText('.is-continent button', 'Found a Dynasty');
        ok(await t.waitFor(() => !document.querySelector('.ceremony').hidden && !document.querySelector('.is-continent'), 4000), tag('Found a Dynasty: the ceremony, at once'));
        return;
      }
      // stay: the map, the hint where founding is, the dot
      await t.clickText('.is-continent button', 'Stay a while');
      ok(await t.waitFor(() => !document.querySelector('.is-continent') && !document.documentElement.hasAttribute('data-dialog'), 4000), tag('Stay a while: back on the map'));
      const b = await q(REALM_BUTTON);
      ok(b.dot && /dynasty/.test(b.label), tag(`the Realm button wears a dot ("${b.label}")`));
      await q(() => { const s = window.__hd.state.tutorial; for (const id of ['W0', 'W1', 'W2', 'W3', 'M1', 'M2', 'M3', 'F1', 'F4', 'V1', 'G1', 'R1', 'L1', 'Q1']) s.seen[id] = true; });
      ok(await t.waitFor(() => { const [c, ring, btn] = ['.coach', '.coach-ring', '.hud-realm'].map((x) => document.querySelector(x)); if (!c || !c.getClientRects().length || !ring.getClientRects().length || !/Found a Dynasty/.test(c.textContent)) return false; const [r, b] = [ring, btn].map((e) => e.getBoundingClientRect()); return r.left <= b.left && r.right >= b.right && r.top <= b.top && r.bottom >= b.bottom; }, 9000), tag('and the hint shows, its ring round that button, though the Realm was looked at long before'));
      await sleep(6000);
      ok(!(await q(CARD)), tag('the card does not come twice'));

      // opened again: no fanfare, the dot stays
      if (name === 'phone') {
        await q(() => window.__hd.save?.());
        await sleep(6000);
        await t.page.goto(`${BASE}/index.html?dev=1&seed=7`);
        ok(await t.atTitle() && await t.clickText('button', 'Continue') && await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('opened again'));
        await sleep(6500);
        ok((await q(REALM_BUTTON)).dot && !(await q(CARD)), tag('the dot is still there, and nothing is celebrated twice'));
      }
      // found
      await t.clickSel('.hud-realm');
      await sleep(900);
      const told = await q(() => document.querySelector('.dynasty-desc').textContent);
      ok(told.includes(`with tougher enemies. ${NEXT} Each star: `), tag(`the Realm panel says it beside the button too ("${told}")`));
      if (process.env.WHOLE_SHOTS) await t.page.screenshot(`${process.env.WHOLE_SHOTS}/realm-${name}.png`);
      ok(await t.clickText('button', 'Found a Dynasty') && await t.waitFor(() => !document.querySelector('.ceremony').hidden, 4000), tag('Realm > Found a Dynasty opens the ceremony'));
    } catch (e) {
      ok(false, tag(`unexpected error: ${e && e.stack}`));
    } finally {
      const errs = t.unexpected().filter((e) => name !== 'phone' || !/Failed to load|ERR_BLOCKED/.test(e)); // (the story fetched without a network)
      ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs[0]}` : ''}`));
      allErrors.push(...errs.map((e) => `[whole ${name}] ${e}`));
      await t.page.close();
    }
  };
  const pages = PAGES.filter((p) => !only || p.name === only);
  await Promise.all(pages.slice(0, 3).map(page)); // (each mostly waits)
  await Promise.all(pages.slice(3).map(page));
}
