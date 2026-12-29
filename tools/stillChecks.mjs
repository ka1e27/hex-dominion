// With Reduce Motion the pulses stand still (PLAN-PHASE20 20B; DESIGN 7.5a "Motion"): a battle that is held, with everything in it that pulses, waves or flows by itself, is the
// same picture a second later, dot for dot, and so is the map with its ambient life off. Without Reduce Motion both do change: the check sees what it is for.
// Run by tools/check.mjs (`--only=still`); STILL_ONLY=battle|map runs one of its two pages.
import { makeOpen } from './robustChecks.mjs';
import { hands } from './hands.mjs';

/** In the page: two pictures of the map 0.7 s apart, five times over: in how many places (of 24 px) they differ, and where the first few are. */
const CHANGES = async () => {
  const c = document.querySelector('#world');
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const look = async () => { await frame(); return ctx.getImageData(0, 0, c.width, c.height).data; };
  const places = new Set();
  const first = await look();
  for (let i = 0; i < 5; i++) {
    await new Promise((r) => setTimeout(r, 310 + 90 * i)); // (no even steps: a pulse could be at the same place each time)
    const now = await look();
    for (let p = 0; p < now.length; p += 4) {
      if (Math.abs(now[p] - first[p]) + Math.abs(now[p + 1] - first[p + 1]) + Math.abs(now[p + 2] - first[p + 2]) > 2) places.add(`${Math.floor(((p / 4) % c.width) / 24)},${Math.floor(p / 4 / c.width / 24)}`);
    }
  }
  return { n: places.size, at: [...places].slice(0, 6).map((k) => k.split(',').map((v) => v * 24 + 12)) };
};

export async function stillChecks({ launch, BASE, ok, sleep, allErrors }) {
  const open = makeOpen(launch, sleep);
  const only = process.env.STILL_ONLY;
  if (only && !['battle', 'map'].includes(only)) ok(false, `still: "${only}" is none of its parts (battle, map)`);
  for (const what of ['battle', 'map']) {
    if (only && only !== what) continue;
    const t = await open(`${BASE}/index.html?dev=1&seed=7`, { width: 1280, height: 720, init: 'window.__HD_TEST_NO_PACING = true; window.__HD_TEST_NO_BOON_MOMENTS = true;' });
    const q = (fn, ...a) => t.page.eval(fn, ...a);
    const { key } = hands(t, { sleep });
    const tag = `still ${what}`;
    const still = (on) => q((v) => { window.__hd.state.settings.reduceMotion = v; }, on);
    try {
      ok(await t.atTitle(), `${tag}: the game opens`);
      await t.clickText('button', 'New Realm');
      ok(await t.waitFor(() => window.__hd.scene === 'world', 40000), `${tag}: a new realm`);
      await still(true);
      await sleep(500);
      if (what === 'battle') {
        await q(async () => { const { tutorialRegionId } = await import(new URL('game/meta/intel.js', document.baseURI).href); window.__hd.startBattle(tutorialRegionId(window.__hd.state, window.__hd.world)); });
        ok(await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 25000), `${tag}: a battle is on`);
        // a rival's squads on the road to a settlement of ours, two storming it, and it holds or falls
        const sent = await q(async () => {
          const S = await import(new URL('game/battle/squads.js', document.baseURI).href);
          const { PLAYER_OWNER } = await import(new URL('game/battle/owner.js', document.baseURI).href);
          const b = window.__hd.battle;
          b.ai.nextThink = 1e9;
          const target = b.sites.find((s) => s.owner === PLAYER_OWNER);
          const from = b.sites.find((s) => s.owner !== PLAYER_OWNER && s.owner >= 0);
          from.troops = 60;
          target.troops = 4; // it will fall: that word pulses
          return !!S.sendFromSite(b, from.id, target.id, 0.6);
        });
        await t.waitFor(() => window.__hd.battle.squads.some((s) => s.seg > 1), 8000);
        await q(() => {
          for (const b of window.__hd.battles.list()) window.__hd.battles.setGate(b.id, () => true);
          const b = window.__hd.battle;
          const sq = b.squads.find((s) => s.owner !== 0);
          const storm = { ...structuredClone(sq), id: sq.id + 1000, state: 'assault', seg: sq.path.length, prog: 0, lane: null };
          b.squads.push(storm);
          b.sites[sq.to].assault = { owner: sq.owner, squads: [storm.id] };
          window.__hd.renderer.units.draw = () => {}; // (they march on the spot while the battle is held: men, not pulses)
        });
        // the keyboard's cursor, all of ours chosen, a power aimed
        await q(() => document.querySelector('#world').focus({ preventScroll: true }));
        await key('ArrowRight', 'ArrowRight', 39);
        await key('a', 'KeyA', 65, 'a');
        const stage = await q(() => ({ squads: window.__hd.battle.squads.length, chosen: window.__hd.selection().length, threats: Object.keys(window.__hd.threatInfo() || {}).length, hand: !!window.__hd.tutorialArrow() }));
        ok(sent && stage.squads >= 2 && stage.chosen >= 1 && stage.hand, `${tag}: a march, a storm, a choice and the first lesson's arrow are on show (${JSON.stringify(stage)})`);
      } else await q(() => { const hd = window.__hd; hd.setOption('effects', 'minimal'); hd.renderer.ambient.setEnabled(false); hd.renderer.fx.spawn = () => {}; }); // (smoke and caravans, and the gold that rises now and then, are no pulses)
      // the ground is painted sharper in the first moments, dust settles; on a slow machine later than on another. That ends, a pulse does not: one of a few looks sees nothing move
      await sleep(3500);
      let a = await q(CHANGES);
      for (let i = 0; i < 4 && a.n > 0; i++) a = await q(CHANGES);
      ok(a.n === 0, `${tag}: with Reduce Motion the picture stands still${a.n ? ` (it changes in ${a.n} places, as at ${a.at.map((p) => p.join(',')).join(' ')})` : ''}`);
      if (what === 'battle') {
        await key('q', 'KeyQ', 81, 'q');
        await sleep(400);
        const armed = await q(() => !!document.querySelector('.power-btn.is-armed'));
        const b = await q(CHANGES);
        ok(armed && b.n === 0, `${tag}: and with a power aimed too${b.n ? ` (it changes in ${b.n} places, as at ${b.at.map((p) => p.join(',')).join(' ')})` : ''}${armed ? '' : ' (no power is armed)'}`);
      }
      await still(false);
      await sleep(400);
      const c = await q(CHANGES);
      ok(c.n > 8, `${tag}: without it the same picture lives (${c.n} places)`);
    } catch (err) {
      ok(false, `${tag}: unexpected error: ${err && err.stack}`);
    } finally {
      const errs = t.unexpected();
      ok(errs.length === 0, `${tag}: no console errors${errs.length ? `: ${errs[0]}` : ''}`);
      allErrors.push(...errs.map((e) => `[${tag}] ${e}`));
      await t.page.close();
    }
  }
}
