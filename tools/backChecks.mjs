// Coming back (PLAN-PHASE24 24H): a battle waits for its player, an unfinished challenge comes first and is not thrown away unasked, the Welcome card leads to the
// War Council when the gold buys much, and the map opens where the next battle can best be had, with how far the continent is on its bar.
// Run by tools/check.mjs (`--only=back`); BACK_ONLY=battle|low|desk|daily|scenario|welcome|map (a,b for several) runs single pages.
import { makeOpen } from './robustChecks.mjs';

const INIT = 'window.__HD_TEST_NO_PACING = true; window.__HD_TEST_NO_BOON_MOMENTS = true;';
const PHONE = { width: 390, height: 844, mobile: true };
const PAGES = [
  { name: 'battle', ...PHONE, play: battle },
  { name: 'low', width: 568, height: 320, mobile: true, play: battle },
  { name: 'desk', width: 1280, height: 720, play: battle },
  { name: 'daily', width: 320, height: 568, mobile: true, text: 'larger', play: daily },
  { name: 'scenario', width: 1280, height: 720, play: scenario },
  { name: 'welcome', width: 320, height: 568, mobile: true, text: 'larger', play: welcome },
  { name: 'map', width: 844, height: 390, mobile: true, play: map },
];

/** In the page: no picture for this long, as when the phone lies locked or another app is open. */
const AWAY = (ms) => { const a = performance.now(); while (performance.now() - a < ms); };
const FIGHT = () => {
  const pill = document.querySelector('.battle-paused-tag');
  const seen = (n) => !!n && n.getClientRects().length > 0;
  const go = document.querySelector('.battle-resume');
  const box = (n) => { const r = n.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
  const at = seen(go) ? (([l, t, r, b]) => document.elementFromPoint((l + r) / 2, (t + b) / 2))(box(go)) : null;
  return {
    t: window.__hd.battle ? window.__hd.battle.t : null, words: seen(pill) ? pill.querySelector('.battle-paused-words').textContent : '', go: seen(go), free: !!at && go.contains(at),
    whole: !seen(pill) || (([l, t, r, b]) => l >= 0 && t >= 0 && r <= innerWidth && b <= innerHeight)(box(pill)) && pill.scrollWidth <= pill.clientWidth + 1,
    high: seen(go) ? Math.round(go.getBoundingClientRect().height) : 0, hint: !document.querySelector('.coach').hidden && seen(document.querySelector('.coach-bubble')),
  };
};
const ASKED = () => { const m = document.querySelector('.modal-backdrop .modal-panel'); if (!m || !m.getClientRects().length) return null; const r = m.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { words: m.innerText.replace(/\s+/g, ' ').trim(), top: m.contains(e), buttons: [...m.querySelectorAll('.modal-actions button')].map((b) => b.textContent.trim()) }; };
const RUN = () => { const c = window.__hd.challenge && window.__hd.challenge.active ? window.__hd.state.challenge : null; return c ? { sec: c.activeSec, id: c.id, date: c.date } : null; };

/** A battle is left for another app, for a moment and for longer, and by closing the game. */
async function battle({ t, q, ok, tag, sleep, BASE }) {
  await q(async () => { const hd = window.__hd; hd.conquerRegions(3); const P = await import(new URL('game/meta/progression.js', document.baseURI).href);
    hd.startBattle(P.frontier(hd.state, hd.world).find((id) => !hd.world.regions[id].isCapital && P.attackable(hd.state, hd.world, id))); });
  ok(await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battle && window.__hd.battle.t > 1.5, 40000), tag('a battle runs'));
  await q(AWAY, 2500);
  await sleep(500);
  const glance = await q(FIGHT);
  ok(!glance.words, tag('a glance at something else (2.5 s): it goes on'));
  await q(AWAY, 5600);
  await sleep(500);
  const back = await q(FIGHT);
  await sleep(700);
  const still = await q(FIGHT);
  ok(back.words === 'Paused while you were away' && back.go && back.high >= 44, tag(`longer: "${back.words}", with a Resume button (${back.high} px)`));
  ok(still.t === back.t && back.t - glance.t < 0.6, tag(`not a second of it was played (${glance.t.toFixed(2)} → ${still.t.toFixed(2)})`));
  ok(back.free && back.whole && !still.hint, tag(`nothing lies over the button, it is whole on the screen, and no hint speaks meanwhile (${JSON.stringify(still)})`));
  ok(await t.clickSel('.battle-resume') && await t.waitFor((was) => window.__hd.battle.t > was + 0.5, 4000, still.t), tag('a press on Resume: it goes on'));
  ok(!(await q(FIGHT)).words, tag('and the words are gone'));
  ok(await t.clickSel('.battle-pause') && await t.waitFor(() => document.querySelector('.battle-paused-words')?.getClientRects().length > 0, 2000), tag('the player pauses'));
  const own = await q(FIGHT);
  ok(own.words === 'Paused' && !own.go, tag(`"${own.words}", as before`));
  await q(AWAY, 5600);
  await sleep(400);
  ok((await q(FIGHT)).words === 'Paused', tag('away with the battle paused: it is the player\'s own pause still'));
  await t.clickSel('.battle-pause');
  await sleep(400);
  const saved = (await q(FIGHT)).t;
  await q(() => window.__hd.services.autosave.save());
  await t.page.goto(`${BASE}/index.html?dev=1&seed=7`);
  ok(await t.atTitle() && await t.clickText('button', 'Continue') && await t.waitFor(() => window.__hd.scene === 'battle' && !!window.__hd.battle, 40000), tag('closed and opened again: Continue leads into the battle'));
  await sleep(1500);
  const again = await q(FIGHT);
  ok(again.words === 'Paused while you were away' && again.go && again.free && Math.abs(again.t - saved) < 1, tag(`and it waits (${again.t.toFixed(2)} s, saved at ${saved.toFixed(2)})`));
  if (t.view.mobile) ok(await t.clickSel('.battle-pause'), tag('a press on the small button'));
  else for (const type of ['keyDown', 'keyUp']) await t.page.send('Input.dispatchKeyEvent', { type, key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
  ok(await t.waitFor((was) => window.__hd.battle.t > was + 0.5 && !document.querySelector('.battle-paused-tag').getClientRects().length, 4000, again.t), tag('lifts it too'));
}

/** Plays a challenge for a few seconds and closes the game in the middle of it. */
async function leftInTheMiddle({ t, q, ok, tag, BASE }, start) {
  await q(async () => { const hd = window.__hd; hd.conquerRegions(3); hd.services.autosave.save(); await hd.challenge.loadKit(); });
  await start();
  ok(await t.waitFor(() => window.__hd.challenge.active && window.__hd.state.challenge && window.__hd.state.challenge.activeSec >= 6, 60000), tag('a run, six seconds long'));
  await t.page.goto(`${BASE}/index.html?dev=1&seed=7`);
  ok(await t.atTitle() && await t.waitFor(() => { const b = document.querySelector('.title-challenges'); return !!b && b.getClientRects().length > 0; }, 15000), tag('closed and opened again'));
}

async function daily(x) {
  const { t, q, ok, tag, sleep } = x;
  await leftInTheMiddle(x, () => q(async () => { await window.__hd.challenge.openHub(); document.querySelector('.ch-play').click(); }));
  const title = await q(() => { const b = document.querySelector('.title-challenges'); return { words: b.innerText.replace(/\s+/g, ' ').trim(), cut: b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1 }; });
  ok(/^Challenges Your Daily waits at 0:0\d$/.test(title.words) && !title.cut, tag(`the title says so: "${title.words}"`));
  await t.clickSel('.title-challenges');
  ok(await t.waitFor(() => !!document.querySelector('.ch-hub .ch-resume')?.getClientRects().length, 8000), tag('its page'));
  await sleep(400);
  const two = await q(() => ['.ch-resume', '.ch-play'].map((s) => { const b = document.querySelector(`.ch-hub ${s}`); return { words: b.textContent.trim(), gold: b.classList.contains('btn-primary'), top: b.getBoundingClientRect().top }; }));
  ok(two[0].gold && !two[1].gold && two[0].top < two[1].top && /^Resume Daily/.test(two[0].words) && two[1].words === 'Start over', tag(`Resume first and in gold, then "${two[1].words}"`));
  ok(await t.clickSel('.ch-hub .ch-play'), tag('a press on Start over'));
  await sleep(500);
  const ask = await q(ASKED);
  ok(!!ask && ask.top && /^Start over\? Your run of Daily #\d+ waits at 0:0\d\. A new run ends it, and it counts as a try\. Start anew Resume$/.test(ask.words) && !(await q(RUN)), tag(`asks first, over the page: "${ask && ask.words}"`));
  await t.clickSel('.modal-backdrop .modal-close, .modal-backdrop [aria-label="Close"]');
  await sleep(400);
  ok(!(await q(ASKED)) && !(await q(RUN)) && await q(() => !document.querySelector('.ch-hub').hidden), tag('closed: nothing has happened'));
  await t.clickSel('.ch-hub .ch-play');
  await sleep(500);
  ok(await t.clickText('.modal-backdrop button', 'Resume') && await t.waitFor(() => window.__hd.challenge.active && window.__hd.state.challenge && window.__hd.state.challenge.activeSec >= 5 && window.__hd.scene === 'world', 15000), tag('Resume in the question: the run goes on where it stood'));
  ok(await q(() => !Object.keys(window.__hd.challenge.record.daily).length), tag('and no try was counted'));
}

async function scenario(x) {
  const { t, q, ok, tag, sleep } = x;
  await leftInTheMiddle(x, () => q(() => window.__hd.challenge.play('scenario', 'gatekeeper')));
  ok(/ Your scenario waits at 0:0\d$/.test(await q(() => document.querySelector('.title-challenges').innerText.replace(/\s+/g, ' ').trim())), tag('the title says so'));
  await t.clickSel('.title-challenges');
  await t.waitFor(() => !!document.querySelector('.ch-hub .ch-resume')?.getClientRects().length, 8000);
  await t.clickSel('.ch-tab[data-tab="daily"]');
  await sleep(400);
  ok(await q(() => { const b = document.querySelector('.ch-hub .ch-play'); return b.classList.contains('btn-primary') && b.textContent.trim() === 'Play'; }), tag('the Daily itself is not begun: Play'));
  await t.clickSel('.ch-hub .ch-play');
  await sleep(500);
  const ask = await q(ASKED);
  ok(!!ask && /^Start another run\? Your run of The Gatekeeper waits at 0:0\d\./.test(ask.words), tag(`another run would end it, and it says so: "${ask && ask.words}"`));
  ok(await t.clickText('.modal-backdrop button', 'Start anew') && await t.waitFor(() => window.__hd.challenge.active && window.__hd.state.challenge && window.__hd.state.challenge.kind === 'daily' && window.__hd.scene === 'world', 15000), tag('Start anew: the Daily runs'));
  ok(await q(() => window.__hd.challenge.record.scenarios.gatekeeper.attempts === 1), tag('the run it ended counts as a try'));
  ok(await t.waitFor(() => window.__hd.state.challenge.activeSec >= 2, 30000), tag('two seconds of it'));
  await q(() => window.__hd.challenge.openHub());
  await sleep(500);
  await t.clickSel('.ch-hub .ch-play');
  await sleep(500);
  const mid = await q(ASKED);
  ok(!!mid && /^Start another run\? You are 0:0\d into Daily #\d+\./.test(mid.words) && mid.buttons.join() === 'Start anew,Keep playing', tag(`from within a run: "${mid && mid.words}"`));
  ok(await t.clickText('.modal-backdrop button', 'Keep playing') && await t.waitFor(() => document.querySelector('.ch-hub').hidden && !document.documentElement.hasAttribute('data-dialog'), 3000), tag('Keep playing leads back into it'));
}

async function welcome({ t, q, ok, tag, sleep }) {
  const CARD = () => { const c = document.querySelector('.welcome-card'); if (c.hidden) return null; const b = (s) => { const n = c.querySelector(s); return n.getClientRects().length ? { gold: n.classList.contains('btn-primary'), words: n.textContent.trim(), cut: n.scrollWidth > n.clientWidth + 1 } : null; };
    return { council: b('.welcome-council'), collect: b('.welcome-collect'), focus: document.activeElement.className, buys: c.querySelector('.welcome-buys').textContent }; };
  await q(() => { window.__hd.conquerRegions(3); window.__hd.state.gold = 0; });
  await sleep(2500);
  await q(async () => { // (upgrades so far ahead of the income that a minute of it buys a few levels at most)
    const hd = window.__hd; const imp = (p) => import(new URL(p, document.baseURI).href);
    const { levelsInReach } = await imp('game/app/bestValue.js'); const { incomePerSec } = await imp('game/meta/economy.js'); const { UPGRADES } = await imp('game/meta/upgrades.js');
    for (let lv = 30; lv < 400; lv += 5) {
      for (const u of Object.keys(UPGRADES)) hd.state.upgrades[u] = lv;
      hd.state.gold = incomePerSec(hd.state, hd.world) * 72;
      if (levelsInReach(hd.state, hd.world) < 5) break;
    }
    hd.state.gold = 0;
    hd.away(0.02);
  });
  await sleep(700);
  const small = await q(CARD);
  ok(!!small && !small.council && small.collect && small.collect.gold, tag(`gold that buys little (${small && small.buys}): Collect alone`));
  await t.clickSel('.welcome-collect');
  await q(() => { window.__hd.state.upgrades = {}; window.__hd.away(2); });
  await sleep(700);
  const much = await q(CARD);
  ok(!!much && much.council && much.council.gold && !much.council.cut && much.collect && !much.collect.gold && /welcome-council/.test(much.focus), tag(`two hours: "${much && much.council && much.council.words}" first, then Collect (${much && much.buys})`));
  ok(await t.clickSel('.welcome-council') && await t.waitFor(() => !document.querySelector('.council').hidden && document.querySelector('.welcome-card').hidden, 3000), tag('pressed: the War Council is open'));
  await sleep(1200);
  ok(await q(() => document.querySelector('.council-all').getClientRects().length > 0 && !document.querySelector('.hud-council .hud-dot').getClientRects().length), tag('with Buy all, and its button has no news any more'));
  await q(() => window.__hd.away(2));
  await sleep(700);
  const over = await q(CARD);
  ok(!!over && !over.council && over.collect.gold, tag('with the council open behind it: Collect, which leads back into it'));
  await t.clickSel('.welcome-collect');
}

async function map({ t, q, ok, tag, sleep, BASE }) {
  const BAR = async () => {
    const hd = window.__hd;
    const P = await import(new URL('game/meta/progression.js', document.baseURI).href);
    const ids = P.frontier(hd.state, hd.world).filter((id) => P.attackable(hd.state, hd.world, id));
    const best = ids.reduce((a, b) => (P.difficulty(hd.state, hd.world, b).ratio > P.difficulty(hd.state, hd.world, a).ratio ? b : a));
    const tiles = hd.world.regions[best]; const p = hd.camera.worldToScreen(tiles.centroid.x, tiles.centroid.y);
    const land = hd.world.regions.filter((r) => r.type !== 'dragon'); const held = land.filter((r) => hd.state.owner[r.id] === 0).length;
    const b = document.querySelector('.hud-regions');
    return { name: tiles.name, x: Math.round(p.x), y: Math.round(p.y), seen: p.x > 0 && p.x < innerWidth && p.y > 66 && p.y < innerHeight, want: `${held}/${land.length}`, says: b.querySelector('.hud-land').textContent, label: b.getAttribute('aria-label'), high: b.offsetHeight, other: document.querySelector('.hud-realm').offsetHeight };
  };
  for (const more of [5, 4, 4, 4]) {
    await q((n) => window.__hd.conquerRegions(n), more);
    await sleep(600);
    await q(() => window.__hd.services.autosave.save());
    await t.page.goto(`${BASE}/index.html?dev=1&seed=7`);
    ok(await t.atTitle() && await t.clickText('button', 'Continue') && await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('closed, opened, Continue'));
    await sleep(2200);
    const m = await q(BAR);
    ok(m.seen, tag(`the region that is taken most easily is in view: ${m.name} at ${m.x},${m.y}`));
    ok(m.says === m.want && m.label.startsWith(`Regions list, ${m.want.replace('/', ' of ')} yours`) && m.high === m.other, tag(`and the bar says ${m.says}: "${m.label}"`));
  }
}

export async function backChecks({ launch, BASE, ok, sleep, allErrors }) {
  console.log('\n== back: a battle waits, an unfinished challenge comes first, the gold leads to the War Council, the map opens where the next battle is ==');
  const open = makeOpen(launch, sleep);
  const only = process.env.BACK_ONLY;
  const page = async (view) => {
    const tag = (m) => `back ${view.name}: ${m}`;
    const t = await open(`${BASE}/index.html?dev=1&seed=7`, { ...view, init: INIT });
    t.view = view;
    const q = (fn, ...a) => t.page.eval(fn, ...a);
    try {
      ok(await t.atTitle() && await t.clickText('button', 'New Realm') && await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('a new realm'));
      await q((text) => { const hd = window.__hd; hd.hideDev(true); hd.state.settings.leaderVoices = false; hd.state.stats.battlesWon = 3; if (text) hd.setOption('textSize', text); }, view.text);
      await view.play({ t, q, ok, tag, sleep, BASE });
    } catch (err) {
      ok(false, tag(`unexpected error: ${err && err.message}`));
    } finally {
      const errors = t.unexpected();
      ok(errors.length === 0, tag(`no console errors${errors.length ? `: ${errors.slice(0, 2).join(' | ')}` : ''}`));
      allErrors.push(...errors);
      await t.page.close();
    }
  };
  const list = PAGES.filter((p) => !only || only.split(',').includes(p.name));
  for (let i = 0; i < list.length; i += 3) await Promise.all(list.slice(i, i + 3).map(page));
}
