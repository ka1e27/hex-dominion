// The rivals' own moves (PLAN-PHASE25 25C) in the running game, on a phone and on a desktop: the Legion's horn, the Horde's Riders, the Covenant's Eye. What is on the field is read
// from the picture itself (the ring round the target, the Eye over its settlement), what is said from the page. Run by tools/check.mjs (`--only=rivals`; RIVALS_ONLY=phone|desktop).
import { makeOpen } from './robustChecks.mjs';

/** In the page: how many of the canvas's pixels in a box round (x, y) look like `want` ('red' ring, 'white' of the Eye). Screen px. */
const COUNT = (x, y, r, want) => {
  const c = document.querySelector('canvas');
  const k = c.width / c.getBoundingClientRect().width;
  const s = document.createElement('canvas');
  const w = Math.round(r * 2);
  s.width = w; s.height = w;
  s.getContext('2d').drawImage(c, (x - r) * k, (y - r) * k, w * k, w * k, 0, 0, w, w);
  const d = s.getContext('2d').getImageData(0, 0, w, w).data;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) {
    const [R, G, B] = [d[i], d[i + 1], d[i + 2]];
    if (want === 'red' ? R > 170 && G < 120 && B < 120 : R > 205 && G > 195 && B > 205) n += 1;
  }
  return n;
};
/** In the page: a region of this rival that can be attacked now, with a few of its neighbours conquered for it. */
const REGION = (faction) => {
  const hd = window.__hd;
  hd.hideDev(true);
  hd.state.stats.battlesWon = 5;
  for (const k of 'W0 W1 W2 W3 B1 B2 B3 B4 B5 C1 C2 C3 P1 P2 P3 P4 P5 M1 M2 M3 G1 H1 J1 F1 F3 F4 V1 V2 V3 V4 V5 V6 V7'.split(' ')) hd.state.tutorial.seen[k] = true;
  for (let n = 0; n < 24; n++) {
    const r = hd.world.regions.filter((x) => hd.state.owner[x.id] === faction && !x.isCapital && x.type !== 'dragon' && x.twist !== 'holy' && x.tier >= 2 && x.neighbors.some((y) => hd.state.owner[y] === 0)).sort((a, b) => a.tier - b.tier)[0];
    if (r && n > 0) return r.id;
    hd.conquerRegions(1);
  }
  return null;
};
/** In the page: garrisons of yours that hold for a while, and one village of theirs in your hands. */
const HOLD = () => {
  const b = window.__hd.battle;
  const foe = b.arena.enemyFaction;
  const took = b.sites.filter((s) => s.owner === foe && s.type !== 'keep').sort((x, y) => y.id - x.id)[0];
  if (took && b.sites.every((s) => s.owner !== 0 || s.type === 'camp')) { took.owner = 0; took.troops = 40; }
  for (const s of b.sites) { if (s.owner === 0) s.troops = s.cap = 900; if (s.owner === foe) s.troops = Math.min(s.troops, 60); } // they cannot take one before the check is over
  if (b.enemy.move !== 'eye') b.move = { stage: 'wait', at: b.t + 4 };
};
const SITE = (id) => { const s = window.__hd.siteInfo().find((x) => x.id === id); return s ? { x: s.x, y: s.y, owner: s.owner } : null; };
const MOVE = () => { const b = window.__hd.battle; return b && b.move ? { ...b.move, t: b.t } : null; };
/** In the page: the hint's bubble is whole on the screen and does not lie on what it points at. */
const CLEAR = (x, y) => { const r = document.querySelector('.coach-bubble').getBoundingClientRect(); return r.width > 60 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && !(x > r.left - 14 && x < r.right + 14 && y > r.top - 14 && y < r.bottom + 14); };
const HINT = () => { const c = document.querySelector('.coach'); return c && !c.hidden && c.getClientRects().length ? c.innerText : ''; };

export async function rivalChecks({ launch, BASE, ok, sleep, allErrors }) {
  console.log('\n== rivals: the Legion charges, the Covenant\'s Eye follows, the Horde rides: seen, said and answered ==');
  const open = makeOpen(launch, sleep);
  const only = process.env.RIVALS_ONLY;

  const one = async (view, faction) => {
    const name = { 2: 'the Charge', 3: 'the Eye', 4: 'the Riders' }[faction];
    const tag = (s) => `rivals ${view.name}, ${name}: ${s}`;
    const t = await open(`${BASE}/index.html?dev=1&seed=7&hour=12`, view.size);
    const q = (fn, ...a) => t.page.eval(fn, ...a);
    try {
      ok(await t.atTitle() && await t.clickText('button', 'New Realm') && await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('a new realm'));
      await sleep(900);
      const id = await q(REGION, faction);
      ok(id != null, tag('a region of theirs on the frontier'));
      await sleep(600);
      await q((i) => window.__hd.startBattle(i), id);
      ok(await t.waitFor(() => window.__hd.battlePhase === 'live', 25000), tag('the battle'));
      await q(HOLD);
      if (faction === 3) {
        ok(await t.waitFor(() => window.__hd.battle.move?.stage === 'rests', 5000), tag('it rests'));
        await sleep(1600);
        const m = await q(MOVE);
        const at = await q(SITE, m.site);
        const info = await q(() => window.__hd.rivalsInfo());
        ok(info.eye && info.eye.open === 1, tag('open'));
        const white = await q(COUNT, at.x, at.y - 45, 40, 'white');
        ok(white > 20, tag(`drawn over its settlement (${white} bright pixels)`));
        ok(await t.waitFor(() => /^The Eye:/.test((document.querySelector('.coach:not([hidden])') || {}).innerText || ''), 15000), tag('the hint'));
        await sleep(700);
        ok(await q(CLEAR, at.x, at.y), tag('its bubble is whole and beside the settlement'));
        // most of the men march on another settlement of theirs: it follows
        const to = await q(async () => {
          const { canRoute } = await import(new URL('game/battle/routing.js', document.baseURI).href);
          const b = window.__hd.battle;
          const foe = b.arena.enemyFaction;
          const pairs = b.sites.filter((s) => s.owner === 0).flatMap((s) => b.sites.filter((x) => x.owner === foe && x.id !== b.move.site && canRoute(b, 0, s.id, x.id)).map((x) => [s, x]));
          if (!pairs.length) return null;
          const [camp, goal] = pairs[0];
          goal.troops = 400;
          b.move.at = b.t + 1.5; // its next look (the first is ten seconds after the opening grace)
          b.commands.push({ type: 'send', owner: 0, from: [camp.id], to: goal.id, fraction: 0.5 });
          return goal.id;
        });
        ok(to != null, tag('a settlement of theirs to march on'));
        ok(await t.waitFor((g) => window.__hd.battle.move?.stage === 'glides' && window.__hd.battle.move.to === g, 20000, to), tag('it turns to the largest march'));
        ok(await t.waitFor((g) => window.__hd.battle.move?.stage === 'rests' && window.__hd.battle.move.site === g, 6000, to), tag('and rests there'));
        const where = await q(() => window.__hd.rivalsInfo().eye);
        const site = await q((g) => { const s = window.__hd.battle.sites[g]; return { def: s.eyeDef }; }, to);
        ok(site.def > 1 && where.open === 1, tag(`its walls hold ×${site.def}`));
        await q((g) => { const s = window.__hd.battle.sites[g]; s.owner = 0; s.troops = 50; s.assault = null; }, to);
        ok(await t.waitFor(() => window.__hd.battle.move?.stage === 'blind', 4000), tag('the settlement falls: it is blind'));
        ok(await t.waitFor(() => window.__hd.rivalsInfo().eye.open === 0, 4000), tag('and closes'));
      } else {
        ok(await t.waitFor(() => window.__hd.battle.move?.stage === 'called', 45000), tag('the call'));
        await sleep(450);
        const m = await q(MOVE);
        ok(m && m.stage === 'called', tag('it stands for seconds before they leave'));
        const at = await q(SITE, m.to[0]);
        ok(at.owner === 0, tag('at a settlement of yours'));
        const red = await q(COUNT, at.x, at.y, 46, 'red');
        ok(red > 25, tag(`a red ring round it (${red} red pixels)`));
        const hint = faction === 2 ? /^The Charge:/ : /^Riders:/;
        ok(await t.waitFor((re) => new RegExp(re).test((document.querySelector('.coach:not([hidden])') || {}).innerText || ''), 3000, hint.source), tag(`the hint ("${(await q(HINT)).slice(0, 40)}...")`));
        if (faction === 2) ok(await q(CLEAR, at.x, at.y), tag('its bubble is whole and beside the settlement'));
        ok(await t.waitFor(() => window.__hd.battle.move?.stage === 'wait', 9000), tag('they leave'));
        const gone = await q((foe) => window.__hd.battle.squads.filter((s) => s.owner === foe).map((s) => ({ to: s.to, k: s.speedMult ?? 1 })), faction);
        ok(gone.length > 0 && gone.some((s) => m.to.includes(s.to)) && (faction === 2 || gone.some((s) => s.k > 1)), tag(`${gone.length} squads on the road`));
      }
      const said = await q(() => window.__hd.rivalsInfo().calls);
      ok(said > 0, tag('told'));
    } finally {
      const errs = t.unexpected();
      ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs.slice(0, 3).join(' | ')}` : ''}`));
      allErrors.push(...errs);
      await t.page.close();
    }
  };

  const views = [{ name: 'phone', size: { width: 390, height: 844, mobile: true } }, { name: 'desktop', size: { width: 1280, height: 720 } }].filter((v) => !only || only === v.name);
  for (const v of views) await Promise.all([2, 3, 4].map((f) => one(v, f)));
}
