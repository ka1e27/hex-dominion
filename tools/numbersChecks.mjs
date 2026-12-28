// The troop numbers of the map (PLAN-PHASE19 19A): a battle's settlements and squads, and a scouted region's garrisons. On every screen and at every text size they
// are large enough to read, whole on the screen and none over another, and what is said beside them ("holds", "falls, 9 short", "War Camp", a region's name) lies on none.
// Run by tools/check.mjs (`--only=numbers`); NUMBERS_ONLY=390x844|740x310|768x1024|1280x720 runs one of its four screens. Read off the canvas itself (tools/canvasWords.mjs).
import { makeOpen } from './robustChecks.mjs';
import { WORDS_INIT, wordsOf } from './canvasWords.mjs';

/** `low`: a phone held sideways, where not every battle has the room for numbers of that size (a number is as large as there is room for, never under what its settlement has). */
const PAGES = [
  { width: 390, height: 844, mobile: true, seed: 3 },
  { width: 740, height: 310, mobile: true, seed: 3, low: true },
  { width: 768, height: 1024, mobile: true, seed: 1 },
  { width: 1280, height: 720, mobile: false, seed: 1 },
];
const BATTLES = 5;
const [NORMAL, LARGER, SQUAD, LOW] = [11, 13.75, 10, 7.5]; // px (config/badges.js, config/options.js)
const NEAR = 0.2; // a still number is a picture made in advance, which is drawn a hair smaller or larger

const over = (a, b, slack = 0.5) => Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2) > slack && Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2) > slack;
const letters = (w) => ({ ...w, h: w.px * 0.72 }); // (digits are as high as capitals)
const isNumber = (w) => /^[\d.]+[KMBT]?$/.test(w.text) || w.text === '?';

async function numbers(open, BASE, ok, sleep, allErrors, { width, height, mobile, seed, low }) {
  const t = await open(`${BASE}/index.html?dev=1&seed=${seed}`, { width, height, mobile, init: `window.__HD_TEST_NO_PACING = true; window.__HD_TEST_NO_BOON_MOMENTS = true; ${WORDS_INIT}` });
  const q = (fn, ...a) => t.page.eval(fn, ...a);
  const tag = (s) => `numbers ${width}x${height}: ${s}`;
  const text = async (size) => { await q((s) => window.__hd.setOption('textSize', s), size); await sleep(200); };
  const whole = (w) => w.x - w.w / 2 >= 0 && w.x + w.w / 2 <= width;
  const free = (n) => q(async (k) => { const P = await import(new URL('game/meta/progression.js', document.baseURI).href); const hd = window.__hd; return P.frontier(hd.state, hd.world).filter((r) => P.attackable(hd.state, hd.world, r)).slice(0, k); }, n);
  const live = async (id) => { // held still from its first moment on
    await q((r) => window.__hd.startBattle(r), id);
    const up = await t.waitFor((r) => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live' && window.__hd.battle && window.__hd.battle.arena.regionId === r, 20000, id);
    await hold(true);
    let was = '';
    for (let k = 0; k < 30; k++) { const now = JSON.stringify(await q(() => window.__hd.battle.sites.map((s) => window.__hd.screenPosOfSite(s.id)))); if (now === was) break; was = now; await sleep(100); }
    return up;
  };
  const hold = (on) => q((h) => { for (const b of window.__hd.battles.list()) window.__hd.battles.setGate(b.id, h ? () => true : null); }, on);
  const toMap = async () => {
    await q(() => { const hd = window.__hd; const id = hd.battles.focusedId; document.querySelector('.battle-topright button[aria-label^="Map"]').click(); hd.battles.remove(id); });
    await t.waitFor(() => window.__hd.scene === 'world', 15000);
    await sleep(250);
  };
  /** One frame of the battle: each settlement with its number, the numbers of the squads, and all other words. */
  const read = async () => {
    const sites = await q(async () => { const { troopLabel } = await import(new URL('game/render/sprites.js', document.baseURI).href); const hd = window.__hd; return hd.battle.sites.map((s) => ({ type: s.type, label: troopLabel(Math.floor(s.troops)), zoom: hd.camera.zoom, ...hd.screenPosOfSite(s.id) })); });
    const words = (await wordsOf(t.page)).map(letters);
    const left = words.filter(isNumber);
    const found = sites.map((s) => {
      const near = left.filter((w) => (w.text === s.label || w.text === '?') && Math.abs(w.x - s.x) < s.zoom * 1.5 && Math.abs(w.y - s.y) < s.zoom * 1.2).sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0];
      if (near) left.splice(left.indexOf(near), 1);
      return near || null;
    });
    return { sites, found, squads: left, words: words.filter((w) => !isNumber(w)) };
  };
  /** What is wrong with the settlements' numbers of this frame, and how large the smallest is. */
  const judge = (r) => {
    const bad = [];
    r.found.forEach((w, i) => {
      if (!w) { bad.push(`no number at a ${r.sites[i].type} of ${r.sites[i].label}`); return; }
      if (!whole(w)) bad.push(`${w.text} cut at the edge (${Math.round(w.x - w.w / 2)}..${Math.round(w.x + w.w / 2)})`);
      for (const o of r.found.slice(i + 1)) if (o && over(w, o)) bad.push(`${w.text} over ${o.text}`);
      for (const o of r.words) if (over(w, o)) bad.push(`"${o.text}" over ${w.text}`);
    });
    return { bad, px: Math.min(...r.found.filter(Boolean).map((w) => w.px)) };
  };
  try {
    ok(await t.atTitle(), tag('boots'));
    ok(await t.clickText('button', 'New Realm'), tag('New Realm'));
    ok(await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('the world is up'));
    await q(() => { const hd = window.__hd; hd.hideDev(true); const s = hd.state.settings; s.hints = false; s.leaderVoices = false; s.reduceMotion = true; document.documentElement.classList.add('reduce-motion'); });

    // 1. the first battle: the camp has its name beside its number, on the screen, over no other number
    const [first] = await free(1);
    ok(await live(first), tag('the first battle'));
    await sleep(1200); // (the camp comes down with its number)
    const r1 = await read();
    const camp = r1.words.find((w) => w.text === 'War Camp');
    const j1 = judge(r1);
    ok(camp && whole(camp) && !j1.bad.length && j1.px >= (low ? LOW : NORMAL) - NEAR, tag(`the first battle's numbers (${j1.px.toFixed(1)} px) and the camp's name can be read${j1.bad.length ? `: ${j1.bad.join('; ')}` : ''}`));
    await toMap();

    // 2. later ones, at both ends of Settings > Text size
    await q(() => { const hd = window.__hd; hd.conquerRegions(14); hd.state.stats.battlesWon = 14; });
    await sleep(1200);
    const bad = [];
    const px = { normal: [], larger: [] };
    let seen = 0;
    const ids = await free(BATTLES);
    for (const id of ids) {
      if (!(await live(id))) { bad.push(`region ${id} did not begin`); continue; }
      for (const size of ['normal', 'larger']) {
        await text(size);
        const r = await read();
        const j = judge(r);
        seen += r.found.filter(Boolean).length;
        px[size].push(j.px);
        for (const b of j.bad) bad.push(`region ${id}, ${size}: ${b}`);
      }
      await text('normal');
      if (id !== ids.at(-1)) await toMap();
    }
    const list = (a) => a.map((n) => n.toFixed(1)).join(', ');
    ok(ids.length === BATTLES && seen > BATTLES * 2 * 4 && !bad.length, tag(`${ids.length} battles: every settlement's number stands at it, whole and under nothing (${seen} numbers${bad.length ? `; ${bad.slice(0, 5).join('; ')}` : ''})`));
    const enough = (a, want) => a.every((n) => n >= (low ? LOW : want) - NEAR) && a.filter((n) => n >= want - NEAR).length > a.length / 2;
    ok(enough(px.normal, NORMAL), tag(`${low ? `most are ${NORMAL} px or more, none under ${LOW}` : `none is smaller than ${NORMAL} px`} (the smallest of each: ${list(px.normal)})`));
    ok(low ? enough(px.larger, NORMAL) : enough(px.larger, LARGER), tag(`and at Text size Larger ${low ? 'no smaller' : `none is smaller than ${LARGER} px`} (${list(px.larger)})`));

    // a settlement at the very edge of the screen (the outermost of a battle on an upright phone; here the view is moved by hand, which it can be there)
    if (height > width) {
      const was = await q(() => { const hd = window.__hd; const at = (s) => hd.screenPosOfSite(s.id).x; const s = hd.battle.sites.reduce((a, b) => (at(b) < at(a) ? b : a)); hd.camera.panBy(4 - at(s), 0); const n = s.troops; s.troops = 1234; return { id: s.id, n }; });
      await sleep(300);
      const r = await read();
      const i = await q((id) => window.__hd.battle.sites.findIndex((s) => s.id === id), was.id);
      const it = r.found[i];
      ok(Math.abs(r.sites[i].x - 4) < 3 && it && it.x - it.w / 2 >= 5, tag(`at the edge of the screen a settlement's number is whole (${it ? `${it.text}: ${Math.round(it.x - it.w / 2)}..${Math.round(it.x + it.w / 2)}` : 'none'}, its settlement at ${Math.round(r.sites[i].x)})`));
      await q((w) => { window.__hd.battle.sites.find((s) => s.id === w.id).troops = w.n; }, was);
    }

    // 3. the fight: squads on the roads, and what the chips say of a settlement they march on
    const sent = await q(async () => {
      const S = await import(new URL('game/battle/squads.js', document.baseURI).href);
      const { PLAYER_OWNER, FREE_FOLK_OWNER } = await import(new URL('game/battle/owner.js', document.baseURI).href);
      const b = window.__hd.battle;
      const target = b.sites.find((s) => s.owner === PLAYER_OWNER);
      let n = 0;
      for (const s of b.sites.filter((x) => x.owner !== PLAYER_OWNER && x.owner !== FREE_FOLK_OWNER)) { s.troops = Math.max(s.troops, 40); if (n < 3 && S.sendFromSite(b, s.id, target.id, 0.6)) n++; }
      return { n };
    });
    await hold(false);
    await t.waitFor(() => window.__hd.battle.squads.some((s) => s.seg > 0), 6000);
    await sleep(300);
    await hold(true);
    await sleep(200);
    const r3 = await read();
    const said = r3.words.filter((w) => /holds|falls/.test(w.text));
    const j3 = judge(r3);
    ok(sent.n > 0 && r3.squads.length > 0 && r3.squads.every((w) => w.px >= SQUAD - NEAR), tag(`the count under each marching squad is at least ${SQUAD} px (${r3.squads.map((w) => `${w.text} at ${w.px.toFixed(1)}`).join(', ')})`));
    ok(said.length > 0 && said.every((w) => whole(w) && w.px >= NORMAL - NEAR) && !j3.bad.length, tag(`what is said of the settlement they march on is whole and over no number (${said.map((w) => `"${w.text}" at ${w.px.toFixed(1)}`).join(', ')}${j3.bad.length ? `; ${j3.bad.join('; ')}` : ''})`));
    // ... and two of them storm it: one number for both, clear of the settlement's own and of what is said beside it
    await q(() => {
      const b = window.__hd.battle;
      const [sq] = b.squads;
      b.squads = [23.4, 18.2].map((count, i) => ({ ...structuredClone(sq), id: sq.id + i * 1000, count, state: 'assault', seg: sq.path.length, prog: 0, lane: null }));
      b.sites[sq.to].assault = { owner: sq.owner, squads: b.squads.map((x) => x.id) };
    });
    await sleep(200);
    const r4 = await read();
    const j4 = judge(r4);
    const [one] = r4.squads;
    const hidden = one ? [...r4.found.filter(Boolean), ...r4.words].filter((o) => over(one, o)).map((o) => o.text) : [];
    ok(r4.squads.length === 1 && one.text === '42' && one.px >= SQUAD - NEAR && whole(one) && !hidden.length && !j4.bad.length, tag(`two squads that storm a settlement show one number, and it is free (${r4.squads.map((w) => `${w.text} at ${w.px.toFixed(1)}`).join(', ')}${hidden.length ? `; over ${hidden.join(', ')}` : ''}${j4.bad.length ? `; ${j4.bad.join('; ')}` : ''})`));
    await toMap();

    // 4. on the map: the garrisons of the scouted region that is looked at, and of every other scouted one
    const id = await q(async () => {
      const P = await import(new URL('game/meta/progression.js', document.baseURI).href);
      const { state, world } = window.__hd;
      state.gold = 1e9;
      const r = P.frontier(state, world).find((i) => P.attackable(state, world, i) && world.regions[i].settlements.length > 2);
      window.__hd.selectRegion(r);
      return r;
    });
    await sleep(700);
    if (await q(() => !!document.querySelector('.intel-scout-btn'))) await t.clickSel('.intel-scout-btn'); // (next to a Watchtower they are scouted already)
    /** The numbers on the map, those of the chosen region, the names of regions, and which name lies on which number. */
    const onMap = async () => {
      const all = (await wordsOf(t.page)).map(letters);
      const region = await q(async (i) => {
        const I = await import(new URL('game/meta/intel.js', document.baseURI).href);
        const { troopLabel } = await import(new URL('game/render/sprites.js', document.baseURI).href);
        const { state, world, camera } = window.__hd;
        return { name: world.regions[i].name, names: world.regions.map((r) => r.name), zoom: camera.zoom, sites: I.scoutReport(state, world, i).sites.map((s) => ({ label: troopLabel(s.garrison), ...camera.worldToScreen(s.x, s.y) })) };
      }, id);
      const garrisons = all.filter(isNumber);
      const its = region.sites.map((s) => garrisons.find((w) => w.text === s.label && Math.abs(w.x - s.x) < region.zoom && Math.abs(w.y - s.y) < region.zoom * 1.2 + 6)).filter(Boolean);
      const names = all.filter((w) => region.names.includes(w.text));
      const lies = (list) => list.flatMap((g) => names.filter((n) => over(g, n, 1)).map((n) => `"${n.text}" over ${g.text}`));
      return { zoom: region.zoom, garrisons, its, whole: its.length === region.sites.length && names.some((n) => n.text === region.name), names: names.length, onIts: lies(its), onAny: lies(garrisons) };
    };
    const say = (list) => list.map((g) => `${g.text} at ${g.px.toFixed(1)}`).join(', ');
    await q((i) => window.__hd.flyToRegion(i, 6.5, 0), id);
    await sleep(1500);
    const far = await onMap();
    ok(far.whole && !far.onIts.length, tag(`as far out as the map goes the scouted region that is looked at has all its numbers, and no name lies on them (${say(far.its)}; ${far.zoom.toFixed(1)} px a hex${far.onIts.length ? `; ${far.onIts.join('; ')}` : ''})`));
    await q((i) => window.__hd.flyToRegion(i, 11.5, 0), id);
    await sleep(1500);
    const near = await onMap();
    ok(near.whole && near.its.every((g) => g.px >= NORMAL - NEAR), tag(`where the battles are chosen they can be read (${say(near.its)}; ${near.zoom.toFixed(1)} px a hex)`));
    const readable = near.garrisons.filter((g) => g.px >= NORMAL - NEAR).length;
    const least = Math.min(...near.garrisons.map((g) => g.px)); // (two settlements side by side: their region's numbers are as large as there is room for)
    ok(readable >= near.garrisons.length * 0.6 && least >= LOW - NEAR && !near.onAny.length, tag(`and so can those of the other scouted regions (${readable} of ${near.garrisons.length} numbers at ${NORMAL} px or more, the smallest ${least.toFixed(1)}), and no name lies on one (${near.names} names${near.onAny.length ? `; ${near.onAny.join('; ')}` : ''})`));

    // 5. a war band on its way over a scouted region: its strength stands on none of the garrisons' numbers
    const on = [];
    let places = 0;
    for (const target of await q(() => { const { state, world } = window.__hd; return world.regions.filter((r) => state.owner[r.id] === 0 && r.neighbors.some((n) => state.owner[n] > 0)).slice(0, 5).map((r) => r.id); })) {
      const from = await q((i) => { const f = window.__hd.state.frontier; f.incoming = []; window.__hd.raid(i, { sec: 1000 }); const r = f.incoming[0]; if (!r) return null; r.strength = 77777; return r.fromRegionId; }, target);
      if (from == null) continue;
      await q((i) => window.__hd.flyToRegion(i, 11.5, 0), from);
      await sleep(400);
      for (const k of [0.05, 0.25, 0.45, 0.65]) {
        await q((p) => { const f = window.__hd.state.frontier; const [r] = f.incoming; r.announcedAt = f.activeSec - p * 1000; r.arriveAt = r.announcedAt + 1000; }, k);
        await sleep(100);
        const all = (await wordsOf(t.page)).map(letters);
        const band = all.find((w) => w.text === '77.8K');
        if (!band) continue;
        places++;
        for (const g of all) if (g !== band && isNumber(g) && over({ ...band, w: band.w + 10, h: 15 }, g)) on.push(`${from}>${target} at ${k}: over ${g.text}`);
      }
    }
    await q(() => { window.__hd.state.frontier.incoming = []; });
    ok(places >= 8 && !on.length, tag(`the strength of a war band on its way stands on no garrison's number (${places} places${on.length ? `; ${on.length} of them on one: ${on.slice(0, 3).join('; ')}` : ''})`));
  } catch (e) {
    ok(false, tag(`unexpected error: ${e && e.stack}`));
  } finally {
    const errs = t.unexpected();
    ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs[0]}` : ''}`));
    allErrors.push(...errs.map((e) => `[numbers ${width}x${height}] ${e}`));
    await t.page.close();
  }
}

export async function numbersChecks({ launch, BASE, ok, sleep, allErrors }) {
  console.log('\n== the troop numbers of the map: large enough, whole, and nothing over them (a phone upright and sideways, a tablet, a desktop) ==');
  const open = makeOpen(launch, sleep);
  const only = process.env.NUMBERS_ONLY;
  const pages = PAGES.filter((p) => !only || only === `${p.width}x${p.height}`);
  for (let i = 0; i < pages.length; i += 2) await Promise.all(pages.slice(i, i + 2).map((p) => numbers(open, BASE, ok, sleep, allErrors, p)));
}
