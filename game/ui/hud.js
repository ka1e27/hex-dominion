// Top HUD bar (DESIGN §7.5, ARCHITECTURE §8). Browser only; no game-logic
// imports — receives plain data and fires callbacks.
import { h, setText } from './dom.js';
import { icon } from './icons.js';
import { shortNumber, formatRate } from './format.js';

const ROLL_MS = 700;
const FLASH_MS = 650;
// A jump is "large" (gets the strong flash, not just the small pulse) when
// it's at least this fraction of the gold the player already had — a
// relative threshold reads correctly whether it's minute 1 (bounty 90 on a
// base of 0) or hour 10 (a huge conquest bounty on a large treasury).
const BIG_JUMP_RATIO = 0.05;

/**
 * @param {{ onCouncil?: () => void, onRealm?: () => void, onRegions?: () => void, onSettings?: () => void }} [callbacks]
 * @returns {{ el: HTMLElement, update(data: { gold: number, incomePerSec: number, dynastyStars?: number, pulse?: boolean, quiet?: boolean }): void, destroy(): void }}
 *   `pulse` forces the big flash; `quiet` (idle drift) suppresses every pulse/flash and re-aims a
 *   running roll instead of restarting it.
 */
export function createHud({ onCouncil, onRealm, onRegions, onSettings, onGenerals, onEventReopen, onBoonReopen } = {}) {
  let displayedGold = 0;
  let lastTargetGold = 0;
  let rafId = null;

  const goldValueEl = h('span.hud-gold-value.nums', {}, '0');
  const goldIconEl = h('span.hud-gold-icon', {}, icon('coin', 26));
  const incomeEl = h('span.hud-income.nums', {}, '+0/s');
  // The Treasury, for a screen reader: "Treasury: 1.2K gold, +3.5 per second". The rolling numbers are hidden from it (they change every frame); the plain
  // sentence below only changes when the TARGET changes, and is deliberately NOT a live region (gold ticks all the time).
  const goldSrEl = h('span.visually-hidden', {}, '0 gold');
  const incomeSrEl = h('span.visually-hidden', {}, '0 per second');
  goldValueEl.setAttribute('aria-hidden', 'true');
  incomeEl.setAttribute('aria-hidden', 'true');
  const renownSlot = h('span.hud-renown-slot');
  const sublineEl = h('span.hud-subline', {}, incomeEl, renownSlot);
  const goldBlockEl = h('div.hud-gold-block', { role: 'group', 'aria-label': 'Treasury' },
    goldIconEl,
    h('div.hud-gold-text', {}, goldValueEl, sublineEl, goldSrEl, incomeSrEl));
  const starsCountEl = h('span.hud-stars-count.nums', {}, '0');
  const starsEl = h('div.hud-stars.pill', { hidden: true }, icon('star', 14), starsCountEl);
  // Renown (DESIGN 10.12): a laurel beside the gold; a plain sentence for a screen reader (not live: it changes rarely and the deed's toast says it)
  const renownValueEl = h('span.hud-renown-value.nums', { 'aria-hidden': 'true' }, '0');
  const renownSrEl = h('span.visually-hidden', {}, '0 Renown');
  const renownEl = h('div.hud-renown', { role: 'group', 'aria-label': 'Renown', title: 'Renown: earned by crowns, defenses won, retakes and toppled capitals; spent on Festivals and Generals' },
    icon('laurel', 18), renownValueEl, renownSrEl);
  renownEl.hidden = true;
  renownSlot.appendChild(renownEl); // under the gold, beside the income
  // How many letters stand in that line. Where the bar has little room, hud.css sets them as large as fits beside the buttons, so no number ever moves a button.
  let letters = 0;
  function countLetters() {
    const n = incomeEl.textContent.length + (renownEl.hidden ? 0 : renownValueEl.textContent.length);
    if (n === letters) return;
    letters = n;
    sublineEl.style.setProperty('--letters', String(n));
  }
  // the Generals (DESIGN 10.11): a dot when a skill waits to be chosen
  const generalsDot = h('span.hud-dot', { 'aria-hidden': 'true' });
  generalsDot.hidden = true;
  const generalsBtn = h('button.btn.btn-secondary.hud-btn.hud-generals', { onClick: () => onGenerals?.(), 'aria-label': 'Generals' },
    icon('shield', 18), h('span.hud-btn-label', {}, 'Generals'), generalsDot);

  // The War Council: a dot when gold came in while the player was away and the council has not been opened since (PLAN-PHASE21 21B). Never merely because something can
  // be bought: that is so 96 to 99 % of the time.
  const councilDot = h('span.hud-dot', { 'aria-hidden': 'true' });
  councilDot.hidden = true;
  const councilBtn = h('button.btn.btn-secondary.hud-btn.hud-council', { onClick: () => onCouncil?.(), 'aria-label': 'War Council' },
    icon('scroll', 18), h('span.hud-btn-label', {}, 'War Council'), councilDot);

  // The Regions button carries a dot when the Bounty Board (in the Regions panel) has news: a contract the player has not seen yet (PLAN-PHASE4 §4A)
  const regionsDot = h('span.hud-dot', { 'aria-hidden': 'true' });
  regionsDot.hidden = true;
  // ... and how much of the continent is held, "18/28": how far it is to the next dynasty stood only in the Realm panel (PLAN-PHASE24 24H)
  const landEl = h('span.hud-land.nums', { hidden: true });
  let land = '';
  const regionsBtn = h('button.btn.btn-secondary.hud-btn.hud-regions', { onClick: () => onRegions?.(), 'aria-label': 'Regions list' },
    icon('map', 18), h('span.hud-btn-words', {}, h('span.hud-btn-label', {}, 'Regions'), landEl), regionsDot);

  // The Realm button carries one while the continent is whole: a dynasty can be founded there (PLAN-PHASE24 24G)
  const realmDot = h('span.hud-dot', { 'aria-hidden': 'true' });
  realmDot.hidden = true;
  const realmBtn = h('button.btn.btn-secondary.hud-btn.hud-realm', { onClick: () => onRealm?.(), 'aria-label': 'Realm stats' },
    icon('trophy', 18), h('span.hud-btn-label', {}, 'Realm'), realmDot);

  // Tabs hanging under the bar's left edge (no width taken from the bar: a 360 px phone has none to spare):
  // the Conquest Streak's flame chip (PLAN-PHASE4 §4B) and the envelope pip that reopens a closed world-event offer (§4E).
  const RING_R = 13;
  const RING_C = 2 * Math.PI * RING_R;
  const svgNs = 'http://www.w3.org/2000/svg';
  const ring = document.createElementNS(svgNs, 'svg');
  ring.setAttribute('viewBox', '0 0 32 32');
  ring.setAttribute('class', 'hud-streak-ring');
  ring.setAttribute('aria-hidden', 'true');
  const ringBack = document.createElementNS(svgNs, 'circle');
  const ringFill = document.createElementNS(svgNs, 'circle');
  for (const c of [ringBack, ringFill]) { c.setAttribute('cx', '16'); c.setAttribute('cy', '16'); c.setAttribute('r', String(RING_R)); ring.appendChild(c); }
  ringBack.setAttribute('class', 'ring-back');
  ringFill.setAttribute('class', 'ring-fill');
  ringFill.setAttribute('stroke-dasharray', RING_C.toFixed(2));
  const streakText = h('span.hud-streak-text.nums', { 'aria-hidden': 'true' }, '');
  const streakSr = h('span.visually-hidden', {}, '');
  const streakChip = h('div.hud-streak', { role: 'group', 'aria-label': 'Conquest streak' },
    h('span.hud-streak-flame', {}, ring, icon('flame', 15)), streakText, streakSr);
  streakChip.hidden = true;
  const eventPip = h('button.hud-pip.hud-event-pip', { type: 'button', onClick: () => onEventReopen?.(), 'aria-label': 'Reopen the offer' }, icon('envelope', 18));
  eventPip.hidden = true;
  // Phase 7: the "Boon pending" chip (a draft left for later, or offered after a battle nobody watched) reopens the draft
  const boonChip = h('button.hud-boon-chip', { type: 'button', onClick: () => onBoonReopen?.(), 'aria-label': 'Boon pending: choose it' },
    icon('boonCard', 16), h('span.hud-boon-chip-word', {}, 'Boon'));
  boonChip.hidden = true;
  const tabsEl = h('div.hud-tabs', {}, streakChip, eventPip, boonChip);

  const el = h('div.hud', {},
    goldBlockEl,
    starsEl,
    h('div.hud-actions', {},
      generalsBtn,
      councilBtn,
      regionsBtn,
      realmBtn,
      h('button.btn-icon.hud-settings', { onClick: () => onSettings?.(), 'aria-label': 'Settings' },
        icon('gear', 18)),
    ),
    tabsEl,
  );

  function reduceMotion() {
    return document.documentElement.classList.contains('reduce-motion');
  }

  // One roll animation at a time. A new target while a roll is in flight re-aims the SAME
  // roll (no restart from the eased start, no new rAF chain), so a HUD fed every few
  // hundred ms by the idle economy stays smooth instead of stuttering.
  let anim = null; // { start, target, startTime }

  function setGoldText(v) {
    displayedGold = v;
    goldValueEl.textContent = shortNumber(v);
  }

  function step(now) {
    if (!anim) { rafId = null; return; }
    const t = Math.min(1, (now - anim.startTime) / ROLL_MS);
    const eased = 1 - Math.pow(1 - t, 3);
    setGoldText(anim.start + (anim.target - anim.start) * eased);
    if (t < 1) {
      rafId = requestAnimationFrame(step);
    } else {
      setGoldText(anim.target);
      anim = null;
      rafId = null;
    }
  }

  /**
   * @param {number} target
   * @param {boolean} big  strong flash (large jump)
   * @param {boolean} quiet  no pulse/flash at all (idle drift): tiny changes are applied
   *   directly, larger ones roll.
   */
  function animateGoldTo(target, big, quiet) {
    const delta = target - displayedGold;
    if (Math.abs(delta) < 0.005) {
      if (anim) { anim.target = target; } else { setGoldText(target); }
      return;
    }
    if (reduceMotion()) {
      anim = null;
      setGoldText(target);
      return;
    }
    if (quiet) {
      if (anim) { anim.target = target; return; } // re-aim the running roll
      // Nothing rolling: a drift smaller than ~2% of the balance (or under 3 gold) needs no tween.
      if (Math.abs(delta) < Math.max(3, Math.abs(displayedGold) * 0.02)) { setGoldText(target); return; }
    } else if (delta > 0) {
      pulse(big);
    }
    anim = { start: displayedGold, target, startTime: performance.now() };
    if (rafId == null) rafId = requestAnimationFrame(step);
  }

  let pulseTimeout = null;
  let flashTimeout = null;
  function pulse(big) {
    goldValueEl.classList.remove('gold-pulse');
    goldIconEl.classList.remove('gold-pulse');
    // eslint-disable-next-line no-unused-expressions
    goldValueEl.offsetWidth; // restart the CSS animation
    goldValueEl.classList.add('gold-pulse');
    goldIconEl.classList.add('gold-pulse');
    clearTimeout(pulseTimeout);
    pulseTimeout = setTimeout(() => {
      goldValueEl.classList.remove('gold-pulse');
      goldIconEl.classList.remove('gold-pulse');
    }, 500);

    if (!big) return;
    goldBlockEl.classList.remove('is-flashing');
    // eslint-disable-next-line no-unused-expressions
    goldBlockEl.offsetWidth;
    goldBlockEl.classList.add('is-flashing');
    clearTimeout(flashTimeout);
    flashTimeout = setTimeout(() => goldBlockEl.classList.remove('is-flashing'), FLASH_MS);
  }

  function update(data) {
    if (!data) return;
    if (typeof data.gold === 'number') {
      const delta = data.gold - lastTargetGold;
      const quiet = data.quiet === true && data.pulse !== true;
      const big = data.pulse === true
        || (!quiet && delta > 0 && (lastTargetGold <= 0 || delta / lastTargetGold >= BIG_JUMP_RATIO));
      animateGoldTo(data.gold, big, quiet);
      lastTargetGold = data.gold;
      const goldSr = `${shortNumber(data.gold)} gold`;
      setText(goldSrEl, goldSr);
    }
    if (typeof data.incomePerSec === 'number') {
      incomeEl.textContent = `+${formatRate(data.incomePerSec)}/s`;
      const incomeSr = `plus ${formatRate(data.incomePerSec)} per second`;
      setText(incomeSrEl, incomeSr);
    }
    if (data.renown != null) {
      const r = String(Math.floor(data.renown));
      setText(renownValueEl, r);
      setText(renownSrEl, `${r} Renown`);
      if (renownEl.hidden !== !data.showRenown) renownEl.hidden = !data.showRenown;
    }
    countLetters();
    if (data.pendingPicks != null) {
      if (generalsDot.hidden !== !(data.pendingPicks > 0)) generalsDot.hidden = !(data.pendingPicks > 0);
      const label = data.pendingPicks > 0 ? 'Generals: a skill to choose' : 'Generals';
      if (generalsBtn.getAttribute('aria-label') !== label) generalsBtn.setAttribute('aria-label', label);
    }
    if (data.streak !== undefined) setStreak(data.streak);
    if (data.eventPip !== undefined) {
      const show = !!data.eventPip;
      if (eventPip.hidden === show) eventPip.hidden = !show;
      const label = show ? data.eventPip.label || 'Reopen the offer' : 'Reopen the offer';
      if (eventPip.getAttribute('aria-label') !== label) { eventPip.setAttribute('aria-label', label); eventPip.title = label; }
    }
    if (data.boonPending !== undefined) {
      const show = !!data.boonPending;
      if (boonChip.hidden === show) boonChip.hidden = !show;
      const champ = !!(data.boonPending && data.boonPending.champion);
      boonChip.classList.toggle('is-champion-eye', champ);
      const label = champ ? "The Champion's eye: a Boon to choose" : 'Boon pending: choose it';
      if (boonChip.getAttribute('aria-label') !== label) { boonChip.setAttribute('aria-label', label); boonChip.title = label; }
    }
    if (data.goldNews !== undefined) {
      const on = !!data.goldNews;
      if (councilDot.hidden === on) councilDot.hidden = !on;
      const label = on ? 'War Council: gold to spend' : 'War Council';
      if (councilBtn.getAttribute('aria-label') !== label) councilBtn.setAttribute('aria-label', label);
    }
    if (data.boardNews !== undefined) {
      const on = !!data.boardNews;
      if (regionsDot.hidden === on) regionsDot.hidden = !on;
    }
    if (data.land) { land = `${data.land.held} of ${data.land.of} yours`; landEl.hidden = false; setText(landEl, `${data.land.held}/${data.land.of}`); }
    const list = `Regions list${land ? `, ${land}` : ''}${regionsDot.hidden ? '' : ': news on the Bounty Board'}`;
    if (regionsBtn.getAttribute('aria-label') !== list) regionsBtn.setAttribute('aria-label', list);
    if (data.canFound !== undefined) {
      const on = !!data.canFound;
      if (realmDot.hidden === on) realmDot.hidden = !on;
      const label = on ? 'Realm: a dynasty can be founded' : 'Realm stats';
      if (realmBtn.getAttribute('aria-label') !== label) realmBtn.setAttribute('aria-label', label);
    }
    const stars = data.dynastyStars || 0;
    starsEl.hidden = stars <= 0;
    starsCountEl.textContent = `×${stars}`;
  }

  /**
   * The flame chip: "×1.2 · 3", a ring that drains as the window runs out; hidden at a streak of 0-1 (PLAN-PHASE4 §4B).
   * @param {{ count: number, mult: number, remainingSec: number, windowSec: number }|null} st
   */
  let streakCount = 0;
  function setStreak(st) {
    const show = !!st && st.count >= 2;
    if (streakChip.hidden === show) streakChip.hidden = !show;
    if (!show) { streakCount = 0; return; }
    const text = `×${(Math.round(st.mult * 10) / 10).toFixed(1)} · ${st.count}`;
    setText(streakText, text);
    const left = Math.ceil(st.remainingSec);
    const sr = `Conquest streak ${st.count}: conquest bounty times ${(Math.round(st.mult * 10) / 10).toFixed(1)}, ${left} ${left === 1 ? 'second' : 'seconds'} to keep it`;
    setText(streakSr, sr);
    streakChip.title = `Conquest streak: conquer again within ${Math.ceil(st.remainingSec)} s to keep it`;
    const frac = st.windowSec > 0 ? Math.max(0, Math.min(1, st.remainingSec / st.windowSec)) : 0;
    ringFill.setAttribute('stroke-dashoffset', (RING_C * (1 - frac)).toFixed(2));
    streakChip.classList.toggle('is-low', frac < 0.25);
    if (st.count > streakCount && streakCount >= 1 && !reduceMotion()) {
      streakChip.classList.remove('is-bump');
      // eslint-disable-next-line no-unused-expressions
      streakChip.offsetWidth;
      streakChip.classList.add('is-bump');
    }
    streakCount = st.count;
  }

  function destroy() {
    if (rafId != null) cancelAnimationFrame(rafId);
    clearTimeout(pulseTimeout);
    clearTimeout(flashTimeout);
  }

  /** The bar's button at a place on the screen, also while an open panel holds the page and nothing behind it can be hit (main.js besidePanel). */
  function buttonAt(x, y) {
    return [...el.querySelectorAll('button')].find((b) => {
      const r = b.getBoundingClientRect();
      return r.width > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    }) || null;
  }

  return { el, update, destroy, tabsEl, boonChip, buttonAt };
}
