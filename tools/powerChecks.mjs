// Every power of a battle, cast as people cast it (PLAN-PHASE18 18N): its button, then its target, with real taps on a phone, real clicks and the keyboard on a desktop, quick and slow.
// For three months Bulwark, which has no other target than a settlement of the player's own, could not be cast by a tap or a click at all: the press on that settlement called the
// power off, as the beginning of a drag from it does. No check had ever cast it.
// Run by tools/check.mjs (`--only=powers`); POWERS_ONLY=phone|desktop runs one of its two pages.
import { makeOpen } from './robustChecks.mjs';

const POWERS = ['rally', 'firestorm', 'bulwark', 'march', 'levy'];
const NAMES = { rally: 'Rally', firestorm: 'Firestorm', bulwark: 'Bulwark', march: 'Forced March', levy: 'Levy' };
const QUICK = 70; // ms a press takes
const SLOW = 700; // longer than the finger that means a supply line (game/input/pointer.js LONG_PRESS_MS)

async function powers(open, BASE, ok, sleep, allErrors, { name, width, height, mobile }) {
  const t = await open(`${BASE}/index.html?dev=1&seed=7`, { width, height, mobile, init: 'window.__HD_TEST_NO_PACING = true; window.__HD_TEST_NO_BOON_MOMENTS = true;' });
  const q = (fn, ...a) => t.page.eval(fn, ...a);
  const tag = (s) => `powers ${name}: ${s}`;
  const touch = (type, points) => t.page.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p, id) => ({ x: p.x, y: p.y, id: id + 1 })) });
  const press = async (at, ms = QUICK) => {
    if (mobile) { await touch('touchStart', [at]); await sleep(ms); await touch('touchEnd', []); return; }
    await t.page.mouse('mouseMoved', at.x, at.y, 'none', 0); await sleep(60);
    await t.page.mouse('mousePressed', at.x, at.y, 'left', 1); await sleep(ms);
    await t.page.mouse('mouseReleased', at.x, at.y, 'left', 0);
  };
  const drag = async (a, b) => {
    const at = (i) => ({ x: a.x + ((b.x - a.x) * i) / 8, y: a.y + ((b.y - a.y) * i) / 8 });
    if (!mobile) { await t.page.drag(a, b, 8); return; }
    await touch('touchStart', [a]);
    for (let i = 1; i <= 8; i++) { await sleep(30); await touch('touchMove', [at(i)]); }
    await touch('touchEnd', []);
  };
  const key = async (k, code, vk, text) => {
    for (const type of ['keyDown', 'keyUp']) { await t.page.send('Input.dispatchKeyEvent', { type, key: k, code, windowsVirtualKeyCode: vk, ...(text && type === 'keyDown' ? { text } : {}) }); await sleep(40); }
  };
  /** Everything ready again, no troops on the road, a hundred in every settlement; the rival sits still (nothing but what is pressed here happens in this battle). */
  const calm = async () => {
    await q(() => {
      const b = window.__hd.battle;
      b.ai.nextThink = 1e9; b.ai.memo = {}; b.squads = []; b.pending = [];
      for (const id of Object.keys(b.cooldowns)) b.cooldowns[id] = 0;
      for (const s of b.sites) { s.troops = 100; s.bulwarkUntil = 0; }
      b.effects.marchUntil = 0;
      for (const x of document.querySelectorAll('.toasts .toast-close')) x.click();
    });
    await sleep(350);
  };
  /** What a check asks: what each power still has to wait, which one is aimed, what marches where, which settlements stand under a shield, the news, the view. */
  const read = () => q((ids) => {
    const hd = window.__hd; const b = hd.battle; const { x, y, zoom } = hd.camera;
    return {
      wait: Object.fromEntries(ids.map((id) => [id, Math.max(0, b.cooldowns[id] - b.t)])),
      armed: [...document.querySelectorAll('.power-btn.is-armed, .battle-ability.is-armed')].map((n) => (n.getAttribute('aria-label') || n.textContent).split(/[,.]/)[0].trim()).join(', '),
      to: b.squads.map((s) => s.to), from: b.squads.map((s) => s.from), fire: b.pending.length,
      shield: b.sites.filter((s) => s.bulwarkUntil > b.t).map((s) => s.id), troops: b.sites.map((s) => s.troops), march: b.effects.marchUntil > b.t,
      news: [...document.querySelectorAll('.toast:not(.is-out) .toast-message')].map((n) => n.textContent).join(' | '), view: [x, y, zoom],
    };
  }, POWERS);
  const cast = (s, id) => s.wait[id] > 0;
  const moved = (a, b) => Math.hypot(a.view[0] - b.view[0], a.view[1] - b.view[1]) * a.view[2];
  /** Its settlements, clear of the controls and of one another (a finger's width), the player's and the others'. */
  const field = () => q(() => {
    const all = window.__hd.siteInfo().map((s) => ({ ...s, y: s.y + 4 }));
    const clear = (s) => { const n = document.elementFromPoint(s.x, s.y); return n && n.id === 'world' && !all.some((o) => o.id !== s.id && Math.hypot(o.x - s.x, o.y - s.y) < 30); };
    return { own: all.filter((s) => s.owner === 0), clear: all.filter(clear) };
  });
  const button = (id) => q((label) => {
    const n = [...document.querySelectorAll('.power-btn')].find((b) => (b.getAttribute('aria-label') || '').startsWith(label)); const r = n && n.getBoundingClientRect();
    return r && r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
  }, NAMES[id]);
  /** Presses a power's button; true once it waits for its target (or, for those without one, straight away). */
  const aim = async (id) => { await press(await button(id)); await sleep(350); return (await read()).armed.startsWith(NAMES[id]); };
  try {
    ok(await t.atTitle(), tag('boots'));
    ok(await t.clickText('button', 'New Realm'), tag('New Realm'));
    ok(await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('the world is up'));
    // (Reduce Motion: the view cuts to a battle instead of flying to it)
    await q(async () => {
      const hd = window.__hd; hd.hideDev(true); const s = hd.state.settings; s.hints = false; s.leaderVoices = false; s.reduceMotion = true; document.documentElement.classList.add('reduce-motion');
      hd.conquerRegions(3); hd.state.stats.battlesWon = 5; Object.assign(hd.state.upgrades, { rally: 3, firestorm: 3, bulwark: 3, march: 3, levy: 3 });
      const G = await import(new URL('game/meta/generalsState.js', document.baseURI).href); // an Outrider leads it, whose Raid waits for a target too
      G.recruitChampion(hd.state, 4); for (const g of hd.state.generals.roster) g.level = g.kind === 'amber' ? 5 : 1;
    });
    await sleep(1000);
    await q(() => { for (const b of document.querySelectorAll('.toasts .toast-close')) b.click(); window.__hd.startBattle(window.__hd.challengeNext()); });
    ok(await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 20000), tag('a battle is on'));
    await sleep(600);
    await calm();
    const { own, clear } = await field();
    const mine = clear.filter((s) => s.owner === 0);
    const [me, other] = mine;
    const foe = clear.find((s) => s.owner !== 0);
    ok(own.length >= 3 && mine.length >= 2 && !!foe, tag(`with settlements to aim at (${mine.length} of the ${own.length} of yours, ${clear.length - mine.length} others)`));

    // 1. Bulwark: only a settlement of the player's own can be its target
    for (const ms of [QUICK, SLOW]) {
      await calm();
      const aimed = await aim('bulwark');
      await press(me, ms); await sleep(350);
      const s = await read();
      ok(aimed && cast(s, 'bulwark') && s.shield.join() === String(me.id) && !s.armed, tag(`Bulwark, then a ${ms === SLOW ? 'slow ' : ''}press on a settlement of yours: it stands behind its shield (shielded: ${s.shield.join() || 'none'}; "${s.news}")`));
    }
    await calm();
    await aim('bulwark');
    await press(foe, SLOW); await sleep(350);
    const no = await read();
    ok(!cast(no, 'bulwark') && no.armed === 'Bulwark' && /protects your own/.test(no.news), tag(`on another's it says why not, and still waits for one of yours ("${no.news}")`));
    await press(other); await sleep(350);
    const yes = await read();
    ok(cast(yes, 'bulwark') && yes.shield.join() === String(other.id), tag('which it then shields'));

    // 2. Rally: to a settlement of the player's own (all the others come to its help) as to a rival's
    for (const [at, ms, what] of [[me, QUICK, 'a settlement of yours'], [other, SLOW, 'another of yours, slowly'], [foe, SLOW, "a rival's, slowly"]]) {
      await calm();
      const aimed = await aim('rally');
      await press(at, ms); await sleep(350);
      const s = await read();
      const others = own.filter((o) => o.id !== at.id).length;
      ok(aimed && cast(s, 'rally') && !s.armed && s.to.length > 0 && s.to.length <= others && s.to.every((id) => id === at.id) && !s.from.includes(at.id), tag(`Rally to ${what}: ${s.to.length} of your ${others} others send half there ("${s.news}")`));
    }
    await calm();
    await q((id) => { const b = window.__hd.battle; window.__theirs = b.sites.filter((s) => s.owner === 0 && s.id !== id).map((s) => s.id); for (const i of window.__theirs) b.sites[i].owner = 1; }, me.id);
    await aim('rally');
    await press(me); await sleep(350);
    const alone = await read();
    ok(!cast(alone, 'rally') && !alone.to.length && alone.armed === 'Rally' && /only settlement/.test(alone.news), tag(`with one settlement left there is nobody to call: it says so and is not spent ("${alone.news}")`));
    await press(foe); await sleep(350);
    const out = await read();
    ok(cast(out, 'rally') && out.to.join() === String(foe.id), tag('and can still go to another place'));
    await q(() => { for (const i of window.__theirs) window.__hd.battle.sites[i].owner = 0; });

    // 3. Firestorm: over a settlement of the player's own as well (whoever stands before it burns, it does not)
    await calm();
    const aimed = await aim('firestorm');
    await press(me); await sleep(350);
    if (mobile) {
      const s = await read();
      ok(aimed && !cast(s, 'firestorm') && s.armed === 'Firestorm' && /Tap again/.test(s.news), tag(`Firestorm: the first tap shows where it would fall ("${s.news}")`));
      await press(me, SLOW); await sleep(350);
    }
    const fire = await read();
    ok(aimed && cast(fire, 'firestorm') && !fire.armed, tag(`Firestorm: ${mobile ? 'the second' : 'a click'} on a settlement of yours lets it fall there ("${fire.news}")`));
    ok(await t.waitFor(() => window.__hd.battle.pending.length === 0, 6000), tag('it falls'));
    ok((await read()).troops[me.id] >= 100, tag('and burns nobody of yours'));

    // 4. Forced March and Levy have no target: the button is all
    await calm();
    await press(await button('march')); await sleep(350);
    await press(await button('levy')); await sleep(350);
    const both = await read();
    ok(cast(both, 'march') && both.march && cast(both, 'levy') && both.troops[me.id] >= 108 && !both.armed, tag(`Forced March and Levy at once (${Math.round(both.troops[me.id])} of 100 troops)`));

    // 5. a power that waits: a drag from a settlement of the player's sends troops and calls it off; one over open ground, or two fingers, move the view and leave it
    await calm();
    await aim('bulwark');
    const before = await read();
    await drag(me, foe); await sleep(400);
    const sent = await read();
    ok(sent.to.includes(foe.id) && !cast(sent, 'bulwark') && !sent.armed && /Power cancelled/.test(sent.news) && moved(before, sent) < 4, tag(`with Bulwark waiting, a drag from a settlement of yours sends troops instead, and says so (the view moved ${moved(before, sent).toFixed(1)} px; "${sent.news}")`));
    await calm();
    await aim('bulwark');
    const open2 = await q((near) => { // open ground: no settlement of the player's within reach of the finger, on the way or at its end
      const sites = window.__hd.siteInfo();
      for (let y = innerHeight * 0.3; y < innerHeight * 0.75; y += 14) for (let x = innerWidth * 0.12; x < innerWidth * 0.6; x += 14) if (document.elementFromPoint(x, y).id === 'world' && document.elementFromPoint(x + 60, y).id === 'world' && sites.every((s) => Math.hypot(s.x - x, s.y - y) > near)) return { x, y };
      return null;
    }, 62);
    const still = await read();
    if (open2) await drag(open2, { x: open2.x + 60, y: open2.y });
    await sleep(500);
    const panned = await read();
    ok(!!open2 && moved(still, panned) > 20 && panned.armed === 'Bulwark' && !panned.to.length, tag(`a drag over open ground moves the view (${moved(still, panned).toFixed(0)} px), and Bulwark still waits`));
    if (mobile) {
      const at = (await field()).clear.find((s) => s.owner === 0);
      const spread = (d) => [at, { x: at.x, y: at.y + 60 + d }];
      await touch('touchStart', [at]); await sleep(60); await touch('touchStart', spread(0));
      for (let d = 10; d <= 60; d += 10) { await sleep(40); await touch('touchMove', spread(d)); }
      await touch('touchEnd', []); await sleep(400);
      const wide = await read();
      ok(!!at && wide.view[2] !== panned.view[2] && wide.armed === 'Bulwark' && !wide.to.length, tag(`two fingers, the first on a settlement of yours, change its size (${panned.view[2].toFixed(0)} to ${wide.view[2].toFixed(0)} px a hex), and Bulwark still waits`));
    }
    const again = (await field()).clear.find((s) => s.owner === 0);
    await press(again); await sleep(350);
    const last = await read();
    ok(cast(last, 'bulwark') && last.shield.join() === String(again.id), tag('for the settlement that is pressed after that'));

    // 6. without a power: a slow press on a rival's settlement is a press like any other; a finger held on one of the player's means a supply line, as it did
    await calm();
    const now = (await field()).clear;
    const [a, b] = [now.find((s) => s.owner === 0), now.find((s) => s.owner !== 0)];
    if (a && b) { await press(a); await sleep(500); await press(b, SLOW); await sleep(350); }
    const slow = await read();
    ok(!!a && !!b && slow.to.join() === String(b.id), tag('a settlement chosen, then a slow press on another\'s: its troops go there'));
    if (mobile && a) {
      await calm();
      await touch('touchStart', [a]); await sleep(SLOW);
      const held = await q(() => window.__hd.supplyInfo().armed);
      await touch('touchEnd', []); await sleep(300);
      ok(held === a.id && await q(() => window.__hd.selection().length === 0), tag('a finger held on a settlement of yours makes ready for a supply line, and chooses nothing'));
    }

    // 7. a Raid by taps: it waits for its target like a power; one of the player's own calls it off, unspent
    if (mobile) {
      const raidButton = () => q(() => { const r = document.querySelector('.battle-ability').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      const spent = () => q(() => window.__hd.battle.abilityUsed === true);
      const seen = (await field()).clear;
      const [home, prey] = [seen.find((s) => s.owner === 0), seen.find((s) => s.owner !== 0)];
      await calm();
      await press(await raidButton()); await sleep(350);
      const waits = (await read()).armed;
      if (home) await press(home);
      await sleep(350);
      const off = await read();
      ok(/^Raid\b/.test(waits) && !!home && !off.armed && /Raid cancelled/.test(off.news) && !await spent(), tag(`the Raid's button, then a settlement of yours: called off, unspent, and it says so ("${waits}"; "${off.news}")`));
      await press(await raidButton()); await sleep(350);
      if (prey) await press(prey, SLOW);
      await sleep(350);
      const gone = await read();
      ok(!!prey && await spent() && !gone.armed && gone.to.length > 0 && gone.to.every((id) => id === prey.id), tag(`the button again, then a slow press on a rival's: the riders go there (${gone.to.length} squads)`));
    }

    // 8. the keyboard: a power's key, the arrows, Enter; and a Raid, which waits for its target like a power (the arrows threw there)
    if (!mobile) {
      const heard = () => q(() => window.__heard.splice(0).join(' '));
      await q(() => {
        window.__heard = [];
        for (const n of document.querySelectorAll('[aria-live="polite"]')) new MutationObserver(() => { const s = n.textContent.trim(); if (s) window.__heard.push(s); }).observe(n, { childList: true, characterData: true, subtree: true });
        window.__hd.renderer.canvas.focus();
      });
      /** The arrows, until the cursor is on a settlement that is the player's, or is not. */
      const walk = async (toMine) => {
        const words = [];
        for (let i = 0; i < 12; i++) {
          const [k, vk] = [['ArrowUp', 38], ['ArrowRight', 39], ['ArrowDown', 40], ['ArrowLeft', 37]][(i >> 1) % 4];
          await key(k, k, vk); await sleep(250);
          words.push(await heard());
          const is = await q(() => { const s = window.__hd.battle.sites[window.__hd.siteCursor()]; return s ? [s.id, s.owner === 0] : null; });
          if (is && is[1] === toMine && /Enter/.test(words.at(-1))) return { id: is[0], words };
        }
        return { id: null, words };
      };
      await calm();
      await key('e', 'KeyE', 69, 'e'); await sleep(300);
      const to = await walk(true);
      ok(to.id != null && /Enter uses Bulwark here/.test(to.words.at(-1)), tag(`E, then the arrows: "${to.words.at(-1)}"`));
      await key('Enter', 'Enter', 13, '\r'); await sleep(400);
      const s = await read();
      const said = await heard();
      ok(to.id != null && cast(s, 'bulwark') && s.shield.join() === String(to.id) && /Done\./.test(said), tag(`Enter shields it ("${said}")`));
      await calm();
      await key('e', 'KeyE', 69, 'e'); await sleep(300);
      const theirs = await walk(false);
      await heard();
      await key('Enter', 'Enter', 13, '\r'); await sleep(400);
      const refused = await read();
      const after = await heard();
      ok(theirs.id != null && !cast(refused, 'bulwark') && refused.armed === 'Bulwark' && /protects your own/.test(refused.news) && !after, tag(`Enter on another's: refused in words, still waiting, and no "Done." is read out ("${refused.news}"; "${after}")`));
      await key('Escape', 'Escape', 27); await sleep(300);
      ok(!(await read()).armed, tag('Esc calls it off'));
      await calm();
      await key('g', 'KeyG', 71, 'g'); await sleep(300);
      const waits = (await read()).armed;
      ok(/^Raid\b/.test(waits), tag(`G: the Outrider's Raid waits for its target ("${waits}")`));
      const thrown = t.errors.length;
      const raid = await walk(false);
      ok(raid.id != null && /Enter uses Raid here/.test(raid.words.at(-1)) && t.errors.length === thrown, tag(`the arrows find one, and say so ("${raid.words.at(-1)}"${t.errors.length > thrown ? `; ${String(t.errors.at(-1)).split('\n')[0]}` : ''})`));
      await key('Enter', 'Enter', 13, '\r'); await sleep(400);
      ok(await q((id) => window.__hd.battle.abilityUsed === true && window.__hd.battle.squads.some((x) => x.to === id), raid.id), tag('Enter sends it there'));
    }
  } catch (e) {
    ok(false, tag(`unexpected error: ${e && e.stack}`));
  } finally {
    const errs = t.unexpected();
    ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs[0]}` : ''}`));
    allErrors.push(...errs.map((e) => `[powers ${name}] ${e}`));
    await t.page.close();
  }
}

export async function powerChecks({ launch, BASE, ok, sleep, allErrors }) {
  console.log('\n== every power of a battle cast as people cast it: its button, then its target (a phone with taps, a desktop with clicks and keys) ==');
  const open = makeOpen(launch, sleep);
  const only = process.env.POWERS_ONLY;
  const pages = [{ name: 'phone', width: 390, height: 844, mobile: true }, { name: 'desktop', width: 1280, height: 720, mobile: false }];
  await Promise.all(pages.filter((p) => !only || only === p.name).map((p) => powers(open, BASE, ok, sleep, allErrors, p)));
}
