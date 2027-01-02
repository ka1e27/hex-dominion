// The dialogs, overlays and banners that no other section opens (docs/PLAN-PHASE17.md 17T), run by tools/check.mjs (`--only=dialogs`), each with the longest words
// the game has for it, under the text audit (tools/textAuditChecks.mjs auditPanel): the four questions that are asked rarely ("Leave the challenge?" had its third
// button off a folded phone; the X of a lost Quick Conquest was out of reach), the two help windows (a list that scrolled inside a page that scrolled, and ran under
// its own button on a phone held sideways), the Quick Conquest overlay, every Duo's reveal and the Relic's claim (their words over any ground, no notice over them). Then the banners of a battle: how many lines, on the screen, over
// nothing that is pressed or read, and really to be read, with Reduce Motion too (there both were invisible for their whole life).
import { makeOpen } from './robustChecks.mjs';
import { auditPanel, holdMoments, threeAtATime } from './textAuditChecks.mjs';
import { overSnow, weakWords, wordContrast } from './contrast.mjs';

/** As the game asks them: scenes/title.js, app/challengeMode.js, scenes/world.js (with the longest region's name), ui/settings.js. */
const QUESTIONS = [
  ['Start a new realm?', 'Your current realm and its save will be overwritten. This cannot be undone.', [['Cancel', 'secondary'], ['New Realm', 'primary', true]]],
  ['Leave the challenge?', 'It counts as an attempt. Your realm waits exactly as you left it.', [['Keep playing', 'secondary'], ['Retry', 'secondary'], ['Leave', 'primary']]],
  ['The march on Brambleborough failed', 'Your commander was beaten back: attack it yourself, or come back stronger.', [['Back to the map', 'secondary'], ['Attack it', 'primary']]],
  ['Reset save?', 'This permanently deletes your realm — gold, upgrades, regions, everything. There is no undo.', [['Cancel', 'secondary'], ['Delete forever', 'danger']]],
];
/** The longest of each kind: scenes/battle.js (a Vendetta's Champion) and scenes/battleThrone.js. */
const BANNERS = [["Tharohelm's Barrow Knight has fallen!", 'pennant'], ['The Reaver Captain has fallen! The Gate stands alone', 'sword', 'throne'], ['The Gate falls! The Usurper reaches for borrowed power', 'crownChains', 'throne'], ['The Usurper takes the field!', 'crownChains', 'throne']];
/** What a battle's end can say at once (app/goals.js and main.js, merged by its digest) and the offer with the longest buttons (app/eventsLoop.js). */
const NOTICES = [
  { id: 'long-offer', className: 'is-event', type: 'info', icon: 'bell', message: 'Deserters: a band of the Ironclad Dominion lays down its arms at your border. 45 s to answer.', action: 'Muster everywhere', secondary: 'Thin their next raid' },
  { id: 'long-news', type: 'success', icon: 'bounty', seal: 'bounty', message: "Contract complete: Use Seraphine the Unbroken's ability in a won battle! +1.24K gold, +2 Renown, +150 XP · +3 Renown · Seraphine the Unbroken reaches level 7: a new skill to choose in Generals · Deed earned: Kingbreaker (silver)" },
];
/** [width, height, sizes]: folded, the smallest upright phone, a common one, two held sideways, a tablet. */
const SCREENS = [[280, 653], [320, 568], [360, 740], [592, 280], [740, 310], [768, 1024]];

async function screen(open, BASE, ok, sleep, allErrors, width, height) {
  const t = await open(`${BASE}/index.html?dev=1&seed=7`, { width, height, mobile: true });
  const q = (fn, ...a) => t.page.eval(fn, ...a);
  let size = 'normal';
  const tag = (s) => `dialogs ${width}x${height} ${size}: ${s}`;
  const audit = async (what, root) => {
    const a = await q(auditPanel, root);
    const bad = Object.keys(a).filter((k) => Array.isArray(a[k])).flatMap((k) => a[k].slice(0, 3).map((x) => `${k} ${x}`));
    // a finger that scrolls the one must not be caught by the other
    const nested = await q((s) => [...document.querySelectorAll(`${s}, ${s} *`)].filter((e) => /(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1).filter((e, i, all) => all.some((o) => o !== e && o.contains(e))).map((e) => `${e.className} ${e.scrollHeight - e.clientHeight} px`), root);
    if (nested.length) bad.push(`a list that scrolls in a page that scrolls: ${nested.join(', ')}`);
    // the X keeps its corner however many lines the title takes, and the title's words end before it (the audit reads the X as lying over them only from its middle on)
    const head = await q((s) => {
      const [panel, x, title] = [s, `${s} .modal-close`, `${s} .modal-title`].map((sel) => document.querySelector(sel));
      if (!x || !title) return null;
      const [p, b, g] = [panel.getBoundingClientRect(), x.getBoundingClientRect(), document.createRange()];
      g.selectNodeContents(title);
      const room = [...g.getClientRects()].filter((r) => r.width > 1 && r.bottom > b.top && r.top < b.bottom).map((r) => b.left - r.right);
      return { corner: Math.round(Math.max(b.top - p.top, p.right - b.right)), room: Math.round(Math.min(99, ...room)) };
    }, root);
    if (head && head.corner > 20) bad.push(`its X stands ${head.corner} px from its corner`);
    if (head && head.room < 0) bad.push(`its title runs ${-head.room} px under its X`);
    return ok(a.found > 0 && !bad.length, tag(`${what}: all ${a.texts} texts whole, all ${a.controls} controls free${a.found ? '' : ' (not shown)'}${bad.length ? `; ${bad.join(' | ')}` : ''}`));
  };
  const each = async (fn) => { for (size of ['normal', 'larger']) { await q((s) => window.__hd.setOption('textSize', s), size); await sleep(200); await fn(); } };
  try {
    ok(await t.atTitle() && await t.clickText('button', 'New Realm') && await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('the world is up'));
    await q(() => {
      const hd = window.__hd;
      hd.hideDev(true); hd.state.settings.hints = false; hd.state.settings.leaderVoices = false;
      hd.conquerRegions(4); hd.state.stats.battlesWon = 8;
      for (const k of ['rally', 'firestorm', 'bulwark', 'march', 'levy']) hd.state.upgrades[k] = 3;
    });
    await sleep(800);
    await each(async () => {
      for (const [title, body, actions] of QUESTIONS) {
        await q(async (head, text, buttons) => {
          const { createModal } = await import(new URL('game/ui/modal.js', document.baseURI).href);
          window.__question = createModal({ title: head, body: text, actions: buttons.map(([label, variant, hold]) => ({ label, variant, hold, onClick: () => {} })) });
          document.body.appendChild(window.__question.el);
        }, title, body, actions);
        await sleep(300);
        await audit(`"${title}"`, '.modal-panel');
        await q(() => window.__question.destroy());
      }
      for (const what of ['Keyboard controls', 'Controls']) { // by their own buttons in Settings
        await t.clickSel('.hud .btn-icon[aria-label="Settings"]');
        await t.waitFor(() => !!document.querySelector('.settings:not([hidden])'), 3000);
        await q((s) => { const b = [...document.querySelectorAll('.settings button')].find((e) => e.textContent.trim() === s); if (b) b.scrollIntoView({ block: 'center' }); }, what);
        const pressed = await t.clickText('.settings button', what);
        ok(pressed && await t.waitFor(() => !!document.querySelector('.modal-panel'), 3000), tag(`Settings > ${what} opens`));
        await sleep(300);
        // (a finger's list began under nineteen rows of keys, where the two stand one under the other; the mouse's order: tools/optionsControlChecks.mjs)
        if (what === 'Controls') ok(await q(() => document.querySelector('.hd-controls h3').textContent === 'Touch'), tag('opened with a finger, it begins with the list for touch'));
        await audit(`the window "${what}"`, '.modal-panel');
        await t.clickSel('.modal-close');
        await q(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))));
        await sleep(400); // (a press that begins before the picture without the window is part of the press before it: on a busy machine Settings stayed open, and held back every notice below)
        await t.clickSel('.settings-close');
        ok(await t.waitFor(() => !!document.querySelector('.settings[hidden]'), 3000), tag(`and both close again, one after the other`));
      }
      await q(() => { const o = window.__hd.services.ui.quick; o.update({ region: 'Brambleborough', commander: 'Bator of the Long Grass', progress: 0.6 }); o.el.hidden = false; });
      await sleep(150);
      await audit('Quick Conquest', '.quick-panel');
      await q(() => { window.__hd.services.ui.quick.el.hidden = true; });
      const duos = await q(async () => {
        const im = (path) => import(new URL(path, document.baseURI).href);
        const [B, S] = [await im('game/config/boons.js'), await im('game/meta/boonsState.js')];
        window.__duos = B.DUO_LIST.map((d) => ({ id: d.id, name: d.name, icon: d.icon, text: S.fillBoonText(d.text, d.mods || {}), parts: d.parts.map((id) => { const b = B.BOON_LIST.find((x) => x.id === id); return { name: b.name, icon: b.icon }; }) }));
        document.documentElement.classList.add('reduce-motion'); // (at once in its last frame)
        return window.__duos.map((d) => d.name);
      });
      if (size === 'normal') await q(holdMoments); // (once a page)
      for (const [i, name] of duos.entries()) {
        await q((k) => window.__hd.services.ui.duoReveal.play(window.__duos[k]), i);
        await sleep(120);
        await audit(`the Duo ${name}`, '.duo-card');
        await q(() => window.__hd.services.ui.duoReveal.skip());
        await sleep(60);
      }
      const relic = await q(async () => { // the Relic that says the most, first found in the region with the longest name
        const { RELIC_LIST } = await import(new URL('game/config/relics.js', document.baseURI).href);
        const r = [...RELIC_LIST].sort((a, b) => b.text.length - a.text.length)[0];
        window.__relic = { id: r.id, name: r.name, icon: r.icon, text: r.text.replace(/\{\w+\}/g, '2'), isNew: true, regionName: 'Brambleborough' };
        return r.name;
      });
      const moments = [['the Duo', '.duo-card', () => window.__hd.services.ui.duoReveal.play(window.__duos[0]), () => window.__hd.services.ui.duoReveal.skip()],
        [`the Relic ${relic}`, '.relic-claim-card', () => window.__hd.services.ui.relicClaim.play(window.__relic), () => window.__hd.services.ui.relicClaim.skip()]];
      for (const [what, sel, play, skip] of moments) {
        await q(play);
        await sleep(120);
        if (sel !== '.duo-card') await audit(what, sel);
        if (size === 'normal') { // (the colours do not know the text size) the words of both stand over the map, whatever it is: over snow they had 1.5 to 1
          const weak = weakWords(await overSnow(t.page, () => wordContrast(t.page, sel)));
          ok(!weak.length, tag(`${what}: every word can be read over snow${weak.length ? `; too weak: ${weak.join(' | ')}` : ''}`));
        }
        await q(skip);
        await sleep(60);
      }
      // both have the screen to themselves: a notice waits for their end like for a dialog's (one hid half of the Duo's name on a phone held sideways)
      const notice = (id, message) => q((i, m) => window.__hd.services.ui.toasts.update({ id: i, message: m, type: 'info', duration: 9000 }), id, message);
      const notices = () => q(() => [...document.querySelectorAll('.toast:not(.is-out)')].map((e) => e.dataset.id).filter((id) => /^probe/.test(id)));
      for (const [what, , play, skip] of moments) {
        await q(() => window.__hd.services.ui.toasts.destroy()); // (the Deeds of this realm's first conquests wait in line)
        await notice('probe-before', 'Deed earned: Unstoppable (silver): Streak window +30 s');
        const there = await t.waitFor(() => !!document.querySelector('.toast[data-id="probe-before"]'), 3000);
        await q(play);
        await sleep(120);
        await notice('probe-during', 'Contract done: 5 battles won without a retreat');
        await sleep(400); // (what a dialog had held back came out a quarter of a second after it closed: over the claim that follows a battle's result)
        const over = await notices();
        await q(skip);
        const back = await t.waitFor(() => ['before', 'during'].every((k) => !!document.querySelector(`.toast[data-id="probe-${k}"]`)), 4000);
        ok(there && !over.length && back, tag(`${what} has no notice over it (${there ? '' : 'none was up before; '}${over.length} while it plays${over.length ? `: ${over.join(', ')}` : ''}), and ${back ? 'both come out after it' : 'they do not come back'}`));
        await q(() => { for (const id of ['probe-before', 'probe-during']) window.__hd.services.ui.toasts.dismissId(id); });
        await sleep(400);
      }
      // two notices are the most a phone shows: the longest two stay on the screen (the lower one scrolls into view if they are higher than what is left of it)
      await q((list) => {
        const u = window.__hd.services.ui.toasts;
        u.destroy();
        for (const n of list) u.update({ ...n, duration: 60000, ...(n.action ? { action: { label: n.action, onClick() {} }, secondary: { label: n.secondary, onClick() {} } } : {}) });
      }, NOTICES);
      ok(await t.waitFor(() => document.querySelectorAll('.toast.is-in').length === 2, 3000), tag('two long notices are up'));
      await sleep(350);
      await audit('two long notices', '.toasts');
      const share = await q(() => { const n = document.querySelector('.toast.is-sealed'); return Math.round(100 * n.querySelector('.toast-message').getBoundingClientRect().width / n.getBoundingClientRect().width); });
      ok(share >= 60, tag(`the news with a seal has ${share} % of its width for its words (at least 60 %)`)); // (52 % on a folded phone, with the seal's picture twice: 14 lines)
      await q(() => window.__hd.services.ui.toasts.destroy());
      await q(() => document.documentElement.classList.remove('reduce-motion'));
    });
    // a battle that stands still
    await q(async () => {
      const P = await import(new URL('game/meta/progression.js', document.baseURI).href);
      const hd = window.__hd;
      const id = P.frontier(hd.state, hd.world).find((r) => P.attackable(hd.state, hd.world, r));
      hd.selectRegion(id); hd.startBattle(id);
    });
    ok(await t.waitFor(() => window.__hd.scene === 'battle' && window.__hd.battlePhase === 'live', 30000), tag('a battle'));
    await q(() => { for (const b of window.__hd.battles.list()) window.__hd.battles.setGate(b.id, () => true); });
    await sleep(500);
    await each(async () => {
      await q(() => document.documentElement.classList.add('reduce-motion'));
      for (const [text, iconName, variant] of [...BANNERS, ['Raise the Fallen', 'shield', 'ability']]) {
        const sel = `.battle-${variant === 'ability' ? 'ability' : 'champion'}-banner`;
        const most = variant === 'ability' ? 1 : width < 300 ? 5 : width < 360 ? 4 : 3;
        await q(async (words, ico, kind) => {
          const { icon } = await import(new URL('game/ui/icons.js', document.baseURI).href);
          const u = window.__hd.services.ui.battleHud;
          u.clearBanners();
          if (kind === 'ability') u.showAbilityBanner(words, icon(ico, 20)); else u.showChampionBanner(words, icon(ico, 22), kind);
        }, text, iconName, variant || null);
        await sleep(120); // (it is laid out under the battle's line in the next frame)
        const b = await q((s) => {
          const e = document.querySelector(s);
          const box = e.getBoundingClientRect();
          const css = getComputedStyle(e);
          const g = document.createRange();
          g.selectNodeContents(e.querySelector('span'));
          const lines = [...g.getClientRects()].filter((r) => r.width > 1);
          const R = Math.min(parseFloat(css.borderTopLeftRadius) || 0, box.width / 2, box.height / 2);
          let room = 99; // from the letters to the box's side, round corners and all
          for (const l of lines) for (const x of [l.left, l.right]) for (const y of [l.top + l.height * 0.25, l.bottom - l.height * 0.25]) {
            const [dx, dy] = [R - Math.min(x - box.left, box.right - x), R - Math.min(y - box.top, box.bottom - y)];
            room = Math.min(room, dx > 0 && dy > 0 ? R - Math.hypot(dx, dy) : Math.min(x - box.left, box.right - x, y - box.top, box.bottom - y));
          }
          const over = [['the battle\'s line', '.battle-top'], ['the buttons', '.battle-topright'], ['a power', '.power-item'], ['the send row', '.battle-sendrow > *']].flatMap(([n, other]) => [...document.querySelectorAll(other)].filter((o) => {
            const r = o.getBoundingClientRect();
            return Math.min(r.right, box.right) - Math.max(r.left, box.left) > 1 && Math.min(r.bottom, box.bottom) - Math.max(r.top, box.top) > 1;
          }).map(() => n));
          return { lines: lines.length, room, side: Math.min(box.left, innerWidth - box.right), over: [...new Set(over)], opacity: +css.opacity, share: Math.round(100 * box.width * box.height / innerWidth / innerHeight) };
        }, sel);
        const bad = [b.lines <= most ? '' : `at most ${most}`, b.side >= 8 ? '' : `${Math.round(b.side)} px from the screen's side`, b.room >= 3 ? '' : `its words ${b.room.toFixed(1)} px from its edge`, b.over.length ? `over ${b.over.join(' and ')}` : '', b.opacity > 0.9 ? '' : `opacity ${b.opacity}`].filter(Boolean);
        ok(!bad.length, tag(`the banner "${text}": ${b.lines} line${b.lines > 1 ? 's' : ''}, ${b.share} % of the screen${bad.length ? `; ${bad.join('; ')}` : ', over nothing'}`));
      }
      await q(() => { window.__hd.services.ui.battleHud.clearBanners(); document.documentElement.classList.remove('reduce-motion'); });
    });
    if (width === 360) for (const still of [false, true]) { // how long can they be read?
      const read = await q(async (on) => {
        document.documentElement.classList.toggle('reduce-motion', on);
        await new Promise((r) => setTimeout(r, 1800)); // the last one is gone
        const u = window.__hd.services.ui.battleHud;
        u.clearBanners();
        u.showChampionBanner('The Usurper takes the field!', null, 'throne');
        u.showAbilityBanner('Raise the Fallen', null);
        const all = ['champion', 'ability'].map((n) => ({ e: document.querySelector(`.battle-${n}-banner`), ms: 0 }));
        const start = performance.now();
        for (let last = start; last - start < 8000 && all.some((b) => !b.e.hidden);) {
          await new Promise((r) => setTimeout(r, 40));
          const now = performance.now();
          for (const b of all) if (!b.e.hidden && +getComputedStyle(b.e).opacity >= 0.8) b.ms += now - last;
          last = now;
        }
        document.documentElement.classList.remove('reduce-motion');
        return all.map((b) => (b.e.hidden ? b.ms / 1000 : NaN)); // (NaN: it never went)
      }, still);
      ok(read[0] >= 1.5 && read[1] >= 0.8, tag(`${still ? 'with' : 'without'} Reduce Motion the champion's banner can be read for ${read[0].toFixed(1)} s (at least 1.5) before it goes, an ability's for ${read[1].toFixed(1)} s (at least 0.8)`));
    }
    const errs = t.unexpected();
    ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs.slice(0, 2).join(' | ')}` : ''}`));
    allErrors.push(...errs.map((e) => `[dialogs ${width}x${height}] ${e}`));
  } catch (e) {
    ok(false, tag(`unexpected error: ${e && e.stack}`));
  } finally { await t.page.close(); }
}

/** A press beside one of the map's panels (PLAN-PHASE23 23E): it closes the panel, on a button of the gold bar it does what that button does, and in a battle nothing. */
async function beside(open, BASE, ok, sleep, allErrors, width, height, mobile) {
  const t = await open(`${BASE}/index.html?dev=1&seed=7`, { width, height, mobile });
  const q = (fn, ...a) => t.page.eval(fn, ...a);
  const tag = (s) => `dialogs beside a panel, ${width}x${height}: ${s}`;
  const PANELS = ['generals', 'council', 'regions', 'realm', 'settings'];
  const shown = () => q((all) => all.filter((k) => !window.__hd.services.ui[k].el.hidden).join('+'), PANELS);
  const at = (k) => q((key) => { const r = document.querySelector(`.hud-${key}`).getBoundingClientRect(); const x = r.left + r.width / 2; const y = r.top + r.height / 2; const e = document.elementFromPoint(x, y); return { x, y, free: !e || !e.closest('#ui > .glass-panel:not(.hud)') }; }, k);
  const press = async (p) => { await sleep(900); await t.press(p.x, p.y); await sleep(350); }; // (0.9 s: a press of its own, not the second of a double one)
  const close = async () => { await q((all) => { for (const k of all) window.__hd.services.ui[k].el.hidden = true; }, PANELS); await sleep(100); };
  try {
    ok(await t.atTitle() && await t.clickText('button', 'New Realm') && await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('the world is up'));
    await q(() => { const hd = window.__hd; hd.hideDev(true); hd.state.settings.hints = false; hd.state.settings.leaderVoices = false; hd.conquerRegions(4); hd.state.stats.battlesWon = 8; });
    await sleep(1200);
    const wrong = [];
    let tried = 0;
    let slow = false;
    for (const [i, from] of PANELS.entries()) {
      const own = await at(from);
      const to = PANELS[(i + 1) % PANELS.length];
      await press(own);
      if (await shown() !== from) wrong.push(`${from} did not open (at its place: ${await q((x, y) => { const e = document.elementFromPoint(x, y); return e ? `${e.tagName}.${e.className} in ${e.closest('#ui > *')?.className} "${(e.closest('#ui > *')?.textContent || '').slice(0, 60)}"` : 'nothing'; }, own.x, own.y)})`);
      const gaps = await q((k) => { const r = window.__hd.services.ui[k].el.getBoundingClientRect(); return [Math.round(r.left), Math.round(innerWidth - r.right)]; }, from);
      if (width < 480 && Math.abs(gaps[0] - gaps[1]) > 1) wrong.push(`${from} stands ${gaps[0]} px from the left edge and ${gaps[1]} px from the right`); // PLAN-PHASE25 25B
      const next = await at(to); // (a panel may lie over the bar: Settings on an upright phone)
      if (next.free) {
        await press(next);
        const [now, focus] = [await shown(), await q((k) => !!document.activeElement.closest(`#ui > .${k}, #ui > .${k}-panel`) || window.__hd.services.ui[k].el.contains(document.activeElement), to)];
        tried += 1;
        if (now !== to) wrong.push(`from ${from} a press on ${to} shows "${now}"`);
        else if (!focus) wrong.push(`from ${from} to ${to}: the focus is not in it`);
        await q((k) => { const b = [...window.__hd.services.ui[k].el.querySelectorAll('button')].find((e) => e.getAttribute('aria-label') === 'Close'); b.click(); }, to);
        await sleep(150);
        const back = await q((k) => document.activeElement === document.querySelector(`.hud-${k}`), to);
        if (back !== mobile) wrong.push(`${to} closed: ${mobile ? 'its button has the focus not back' : 'its button kept the focus of a mouse press'}`);
      }
      await close();
      await press(own);
      const free = await at(from);
      if (free.free) {
        tried += 1;
        await press(free);
        if (await shown() !== '') wrong.push(`${from}'s own button, pressed again, leaves "${await shown()}"`);
      }
      await close();
      // a double tap on the button opens the panel, once (Safari's engine does one thing at a time: there the first try shows that it cannot press so fast, BURST_MS in game/ui/press.js)
      await sleep(900);
      if (!slow) {
        await q(() => { window.__downs = []; window.__downsOn ??= addEventListener('pointerdown', () => window.__downs.push(performance.now()), true) ?? true; });
        await t.press(own.x, own.y);
        await sleep(60);
        await t.press(own.x, own.y);
        await sleep(400);
        slow = await q(() => window.__downs[1] - window.__downs[0]) >= 390;
        if (!slow && await shown() !== from) wrong.push(`a double press on ${from}'s button leaves "${await shown()}"`);
      }
      if (slow) { await close(); await press(own); }
      // beside it, on the map: closed, and no region's card for that press
      const spot = await q(() => { for (let y = innerHeight - 6; y > 80; y -= 14) for (const x of [6, innerWidth / 2, innerWidth - 6]) if (document.elementFromPoint(x, y)?.className === 'dialog-beside') return { x, y }; return null; });
      if (spot) {
        tried += 1;
        await press(spot);
        const card = await q(() => window.__hd.services.ui.regionCard.dock.hidden);
        if (await shown() !== '' || !card) wrong.push(`a press beside ${from} leaves "${await shown()}"${card ? '' : ' and opens a region'}`);
      }
      await close();
    }
    ok(tried >= 11 && !wrong.length, tag(`${tried} presses beside the five panels: another button of the bar opens its panel, its own and the map only close it${slow ? ' (double presses not tried: too slow here)' : ''}${wrong.length ? `; ${wrong.slice(0, 4).join('; ')}` : ''}`));
    // a battle: only the X closes it (a stray tap would set the battle going again)
    const id = await q(() => { const hd = window.__hd; return hd.world.regions.find((r) => hd.state.owner[r.id] !== 0 && r.neighbors.some((n) => hd.state.owner[n] === 0)).id; });
    await q((i) => window.__hd.startBattle(i), id);
    await t.waitFor(() => window.__hd.battlePhase === 'live', 20000);
    await q(() => window.__hd.openSettings());
    await sleep(500);
    await press({ x: 4, y: height - 4 });
    ok(await shown() === 'settings', tag('in a battle a press beside Settings does nothing'));
    const errs = t.unexpected();
    ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs.slice(0, 2).join(' | ')}` : ''}`));
    allErrors.push(...errs.map((e) => `[dialogs beside ${width}x${height}] ${e}`));
  } catch (e) {
    ok(false, tag(`unexpected error: ${e && e.stack}`));
  } finally { await t.page.close(); }
}

export async function dialogChecks({ launch, BASE, ok, sleep, allErrors }) {
  console.log(`\n== the rare dialogs, the help windows, Quick Conquest, the Duos and a battle's banners, with their longest words, on ${SCREENS.map(([w, h]) => `${w}x${h}`).join(', ')} ==`);
  const open = makeOpen(launch, sleep);
  const only = process.env.DIALOGS_ONLY; // one screen of them while working on it: 360x740; or `beside`
  await threeAtATime([
    ...SCREENS.filter(([w, h]) => !only || only === `${w}x${h}`).map(([w, h]) => () => screen(open, BASE, ok, sleep, allErrors, w, h)),
    ...(!only || only === 'beside' ? [[360, 740, true], [844, 390, true], [1280, 800, false]] : []).map(([w, h, mobile]) => () => beside(open, BASE, ok, sleep, allErrors, w, h, mobile)),
  ]);
}
