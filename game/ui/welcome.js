// Welcome-back card (DESIGN §5.1: shown after ≥60s away). Browser only; no
// game-logic imports — gold has already been credited by game/meta/economy
// by the time this is shown (see economy.js's offlineEarnings); Collect is
// a celebration, not a gate.
import { h } from './dom.js';
import { icon } from './icons.js';
import { shortNumber, formatDurationWords } from './format.js';
import { watchDialog } from './dialogs.js';

/**
 * Two absences told on one card (PLAN-PHASE17 17I): a card not seen yet (it waits out a battle, or is up with Collect not pressed) takes the next
 * absence too, instead of being replaced by it. The time and the gold add up; the regions that prospered and the away lines of both are kept; the rest
 * (the cap in hours, the realm's epoch) is the later one's. Plain data in and out: the inputs are not changed.
 */
const AWAY_LEAD = /^While you were away: /; // how meta/frontier.js awayReportText begins
export function mergeWelcome(a, b) {
  if (!a) return b;
  if (!b) return a;
  const prospered = new Map();
  for (const u of [...(a.prospered || []), ...(b.prospered || [])]) prospered.set(u.name, u); // a region that prospered in both is named once, at its later level
  return {
    ...b,
    timeAwaySec: (Number(a.timeAwaySec) || 0) + (Number(b.timeAwaySec) || 0),
    goldEarned: (Number(a.goldEarned) || 0) + (Number(b.goldEarned) || 0),
    prospered: [...prospered.values()],
    capped: !!(a.capped || b.capped),
    away: a.away && b.away ? `${a.away} ${b.away.replace(AWAY_LEAD, '')}` : a.away || b.away || '', // (its first words once)
    awayLoss: !!(a.awayLoss || b.awayLoss),
  };
}

/**
 * @param {{ onCollect?: () => void, onCouncil?: () => void }} [callbacks] `onCouncil`: collected, and straight on to the War Council
 */
export function createWelcome({ onCollect, onCouncil } = {}) {
  const timeEl = h('span.welcome-time', {}, '');
  const goldEl = h('span.welcome-gold.nums', {}, '0');
  const burstEl = h('div.coin-burst', {});

  const collectBtn = h('button.btn.btn-primary.btn-block.welcome-collect', {
    onClick: () => { burst(); onCollect?.(); },
  }, icon('coin', 18), 'Collect');
  // where the gold buys many upgrades at once the way to them is the first button (PLAN-PHASE24 24H): days of gold ended in a dot on a small button of the bar
  const councilBtn = h('button.btn.btn-primary.btn-block.welcome-council', { hidden: true, onClick: () => { onCollect?.(); onCouncil?.(); } }, icon('scroll', 18), 'Open the War Council');

  // "Winterthorpe and 2 other regions prospered while you were away." (one line, not one celebration per region)
  const prosperedEl = h('p.welcome-prospered', {}, '');
  // the away report (DESIGN 10.10): "While you were away: 4 attacks repelled at Fenwall and Lowshire. Brindle was occupied by the Amber Horde: retake it."
  const awayEl = h('p.welcome-away', { role: 'note' }, '');
  awayEl.hidden = true;
  prosperedEl.hidden = true;
  // "It buys up to 23 upgrades in the War Council.": what the gold is good for (PLAN-PHASE21 21B)
  const buysEl = h('p.welcome-buys', {}, '');
  buysEl.hidden = true;
  // "Your treasury pays for up to 2 h away. Treasury upgrades raise it.": only when the absence ran past the cap (hours arrive as data)
  const capEl = h('p.welcome-cap', {}, '');
  // "(capped at 2 h)" right beside the figure, so the number is never read as a full absence's worth
  const capNoteEl = h('span.welcome-capnote', {}, '');
  capNoteEl.hidden = true;
  capEl.hidden = true;

  // the sentence a screen reader gets when the card opens (the dialog's description): the gold, in words
  const summaryEl = h('p.visually-hidden', {}, '');
  const el = h('div.welcome-card.glass-panel', { 'aria-describedby': 'welcome-summary' },
    h('h2.welcome-title', {}, 'Welcome back!'),
    h('p.welcome-away', {}, 'You were away for ', timeEl, '.'),
    summaryEl,
    h('div.welcome-gold-row', {}, icon('coin', 24), goldEl, h('span.visually-hidden', {}, ' gold'), capNoteEl, burstEl),
    buysEl,
    prosperedEl,
    awayEl,
    capEl,
    h('div.welcome-foot', {}, councilBtn, collectBtn),
  );

  // Escape collects (Collect is a celebration, not a gate); Collect takes focus
  collectBtn.dataset.autofocus = '';
  watchDialog(el, { onEscape: () => { burst(); onCollect?.(); } });

  function burst() {
    const n = 10;
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n + Math.random() * 0.3;
      const dist = 46 + Math.random() * 30;
      const coin = icon('coin', 14);
      coin.classList.add('coin-burst-piece');
      coin.style.setProperty('--dx', `${Math.cos(a) * dist}px`);
      coin.style.setProperty('--dy', `${Math.sin(a) * dist - 20}px`);
      coin.style.setProperty('--delay', `${Math.random() * 80}ms`);
      burstEl.appendChild(coin);
      setTimeout(() => coin.remove(), 900);
    }
  }

  /** `buys`: how many levels of the War Council the treasury pays for now; `council`: offer the way there. @param {{ timeAwaySec: number, goldEarned: number, buys?: number, council?: boolean, prospered?: {name: string}[], capped?: boolean, capHours?: number }} data */
  function update(data) {
    if (!data) return;
    if (data.timeAwaySec != null) timeEl.textContent = formatDurationWords(data.timeAwaySec);
    if (data.goldEarned != null) goldEl.textContent = shortNumber(data.goldEarned);
    summaryEl.id = 'welcome-summary';
    const capped = !!(data.capped && data.capHours > 0);
    const capText = capped ? `capped at ${Number(data.capHours.toFixed(1))} h` : '';
    capNoteEl.hidden = !capped;
    capNoteEl.textContent = capped ? `(${capText})` : '';
    summaryEl.textContent = `You were away for ${timeEl.textContent}. Your realm earned ${goldEl.textContent} gold${capped ? ` (${capText})` : ''}.`;
    buysEl.hidden = !(data.buys > 0);
    buysEl.textContent = data.buys > 1 ? `Your gold buys up to ${data.buys} upgrades in the War Council.` : data.buys ? 'Your gold buys an upgrade in the War Council.' : '';
    councilBtn.hidden = !data.council;
    collectBtn.classList.toggle('btn-primary', !data.council);
    collectBtn.classList.toggle('btn-secondary', !!data.council);
    (data.council ? councilBtn : collectBtn).dataset.autofocus = '';
    delete (data.council ? collectBtn : councilBtn).dataset.autofocus;
    capEl.hidden = !capped;
    if (!capEl.hidden) capEl.textContent = `Your treasury pays for up to ${Number(data.capHours.toFixed(1))} h away. Treasury upgrades raise it.`;
    awayEl.hidden = !data.away;
    awayEl.textContent = data.away || '';
    awayEl.classList.toggle('is-loss', !!data.awayLoss);
    if (data.prospered) {
      const list = data.prospered;
      const n = list.length;
      prosperedEl.textContent = n === 0 ? '' : n === 1 ? `${list[0].name} prospered while you were away.`
        : `${list[0].name} and ${n - 1} other ${n === 2 ? 'region' : 'regions'} prospered while you were away.`;
      prosperedEl.hidden = n === 0;
    } else {
      prosperedEl.hidden = true;
    }
  }

  function destroy() {}

  return { el, update, destroy };
}
