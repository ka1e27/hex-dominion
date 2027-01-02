// Victory / Defeat / Retreat card (DESIGN §4.7, §7.4). Browser only; no
// game-logic imports.
import { h, clear } from './dom.js';
import { icon } from './icons.js';
import { shortNumber, formatClock, formatRate } from './format.js';
import { createCrownRow, crownTip } from './crownRow.js';
import { watchDialog } from './dialogs.js';

const DEFAULT_TIPS = [
  'Try sending from more than one settlement at once — a squad that arrives alone often just feeds the garrison.',
  'Rally sends troops from every settlement at once — save it for the final push on the keep.',
  'Towers snipe squads that pass close by. Route around them, or clear them first.',
  'A bigger opening send is often safer than reinforcing piecemeal into a losing fight.',
];

/**
 * @typedef {Object} ResultsData
 * @property {'victory'|'defeat'|'retreat'|'defended'|'occupied'|'duelWon'|'duelLost'} result   'defended' / 'occupied': the end of a DEFENSE (DESIGN 10.1);
 *   'duelWon' / 'duelLost': a world event's Duel (DESIGN 10.13): Renown for a win, nothing lost for a loss
 * @property {number} [renown]      duelWon: the Renown the duel paid
 * @property {string} [champion]    duel: who challenged ("Kael of the Crimson Legion")
 * @property {number} [reward]      defended: the gold the defense paid; 0 (like a bounty or an income of 0: a challenge that pays no gold) is not said
 * @property {string} [occupier]    occupied: who took it ("the Crimson Legion")
 * @property {string} [regionName]
 * @property {number} [bounty]
 * @property {string} [odds]       victory: what the odds made of the bounty (app/winCopy.js); '' for an Easy win
 * @property {number} [newIncome]
 * @property {{ icon: string, name: string, text: string }} [perk]
 * @property {number} [durationSec]
 * @property {number} [troopsLost]
 * @property {number} [troopsKilled]
 * @property {string} [tip]     shown on defeat/retreat; a default is used if omitted
 * @property {string} [idle]    occupied: why it was lost; defeat/retreat: the powers that were ready and never used, in a line of its own; '' or omitted: not said
 * @property {string} [again]   defeat/retreat: the odds of the same attack again, in words ("about 1 in 4"); '' or omitted: not said
 * @property {string} [whole]   defeat/retreat of a smaller army: the odds with all of it, which Retry then brings (PLAN-PHASE27 27E)
 * @property {boolean} [final]  defeat/retreat: that loss ended the challenge: no Retry
 * @property {{ victory: boolean, swift: boolean, unbroken: boolean }} [crowns]  victory only: the crowns just earned
 * @property {number} [parSec]         par time behind the Swift crown
 * @property {number} [crownBonus]     bonus gold the crowns pay (shown as a stat when > 0)
 * @property {number} [bonusPct]       e.g. 25: shown under each earned crown
 * @property {boolean} [firstVictory]  adds the one-line crowns explanation (first victory card only)
 * @property {boolean} [crownsKept]    victory only: `crowns` are the ones the region already holds (a retake earns none): shown, not awarded
 */

/**
 * @param {{ onContinue?: () => void, onRetry?: () => void, onBackToMap?: () => void,
 *   onCrown?: (index: number) => void }} [callbacks]  `onCrown` fires as each earned crown lands
 */
export function createResults({ onContinue, onRetry, onBackToMap, onCrown, crownTexts } = {}) {
  const crownRow = createCrownRow({ size: 'lg', onAward: (_key, i) => onCrown?.(i), texts: crownTexts });
  const bannerEl = h('h2.results-banner', {}, '');
  const regionEl = h('div.results-region', {}, '');
  const bodyEl = h('div.results-body', {});
  // The buttons sit outside the part that scrolls: on a low screen (a phone held sideways) "Continue" lay below the edge, with no way to reach it
  const footEl = h('div.results-foot', {});

  // A screen reader hears the outcome as soon as the card opens: a polite status line ("Victory. Greenreach captured. +104 gold.") that is filled a moment
  // AFTER the card shows (a change inside a hidden element is never announced).
  const statusEl = h('p.visually-hidden', { role: 'status', 'aria-live': 'polite' }, '');
  let summary = '';
  const scrollEl = h('div.results-scroll', {}, h('div.results-head', {}, bannerEl, regionEl), bodyEl);
  const el = h('div.results-card.glass-panel', {}, scrollEl, footEl, statusEl);
  watchDialog(el, { byItself: true, titleEl: bannerEl, onEscape: null, initialFocus: () => el.querySelector('.btn-primary.results-action') || el.querySelector('.results-action') });
  new MutationObserver(() => {
    statusEl.textContent = '';
    if (el.hidden) return;
    scrollEl.scrollTop = 0; // not where the last battle's card was left
    setTimeout(() => { if (!el.hidden) statusEl.textContent = summary; }, 250);
  }).observe(el, { attributes: true, attributeFilter: ['hidden'] });

  /** A stat line. A zero is neutral and muted whatever its usual colour: "0 lost" is good news, not an alarm. */
  function stat(iconName, label, extraClass = '', value = null) {
    const zero = value === 0;
    return h(`div.results-stat${zero ? '.is-zero' : extraClass}`, {}, icon(iconName, 18), h('span', {}, label));
  }

  const continueButton = (onClick) => h('button.btn.btn-primary.btn-block.results-action', { onClick }, 'Continue');

  function renderVictory(data) {
    if (data.crowns) {
      crownRow.reset(); // two wins in a row with equal crowns must both animate
      crownRow.update({
        earned: data.crowns, parSec: data.parSec, animate: !data.crownsKept,
        durationSec: data.crownsKept ? null : data.durationSec, bonusPct: data.bonusPct, // kept crowns are not this win's
      });
      // under them one static line, not a coach bubble: the card sits above the coach layer
      const tip = data.crownsKept ? h('p.results-crown-tip.results-crowns-kept', {}, 'Its crowns stay as first won: a retake earns none.')
        : data.firstVictory ? h('p.results-crown-tip', {}, crownTip(data.crowns)) : null;
      bodyEl.appendChild(h('div.results-crowns', {}, crownRow.el, tip));
    }
    // Two to a row, and "killed" always beside "lost": the clock fills an odd row of gains before them, or follows them.
    const gains = [
      data.bounty > 0 ? stat('coin', `+${shortNumber(data.bounty)} bounty`, '.icon-gold') : null,
      data.crownBonus > 0 ? stat('crown', `+${shortNumber(data.crownBonus)} crown bonus`, '.icon-gold') : null,
      data.newIncome > 0 ? stat('coin', `+${formatRate(data.newIncome)}/s income`, '.icon-good') : null,
      data.perk ? stat(data.perk.icon, data.perk.name) : null,
    ].filter(Boolean);
    const clock = stat('clock', formatClock(data.durationSec || 0));
    const odd = gains.length % 2 === 1;
    bodyEl.appendChild(h('div.results-stats-grid', {},
      ...gains,
      odd ? clock : null,
      stat('sword', `${Math.round(data.troopsKilled || 0)} killed`, '', Math.round(data.troopsKilled || 0)),
      stat('boot', `${Math.round(data.troopsLost || 0)} lost`, '.icon-bad', Math.round(data.troopsLost || 0)),
      odd ? null : clock,
      data.tideTook > 0 ? stat('tide', `The Tide took ${Math.round(data.tideTook)}`, '.icon-bad') : null, // the Tide Fortress (Phase 12)
    ));
    if (data.odds) bodyEl.appendChild(h('p.results-crown-tip.results-odds', {}, data.odds));
    footEl.appendChild(continueButton(() => onContinue?.()));
  }

  function renderSetback(data) {
    const tip = data.tip || (data.idle ? '' : DEFAULT_TIPS[Math.floor((data.durationSec || 0)) % DEFAULT_TIPS.length]);
    if (tip) bodyEl.appendChild(h('p.results-tip', {}, icon('scroll', 16), h('span', {}, tip)));
    if (data.idle) bodyEl.appendChild(h('p.results-tip.results-idle', {}, icon('flame', 16), h('span', {}, data.idle)));
    if (data.again) bodyEl.appendChild(h('p.results-again', {}, `Chance to win the same way again: ${data.again}`)); // PLAN-PHASE18 18D
    if (data.whole) bodyEl.appendChild(h('p.results-again', {}, `With your whole army: ${data.whole}`)); // PLAN-PHASE27 27E
    footEl.appendChild(h('div.results-actions', {},
      h(`button.btn.${data.final ? 'btn-primary' : 'btn-secondary'}.results-action`, { onClick: () => onBackToMap?.() }, icon('map', 16), 'Back to Map'),
      data.final ? null : h('button.btn.btn-primary.results-action', { onClick: () => onRetry?.() }, icon('sword', 16), data.whole ? 'Whole army' : 'Retry'),
    ));
  }

  /** A defense held (DESIGN 10.1): the reward and the toll, then Continue. */
  function renderDefended(data) {
    const clock = stat('clock', formatClock(data.durationSec || 0));
    const paid = data.reward > 0;
    bodyEl.appendChild(h('div.results-stats-grid', {},
      paid ? stat('coin', `+${shortNumber(data.reward)} reward`, '.icon-gold') : null,
      paid ? clock : null,
      stat('sword', `${Math.round(data.troopsKilled || 0)} killed`, '', Math.round(data.troopsKilled || 0)),
      stat('boot', `${Math.round(data.troopsLost || 0)} lost`, '.icon-bad', Math.round(data.troopsLost || 0)),
      paid ? null : clock, // "killed" stays beside "lost"
    ));
    footEl.appendChild(continueButton(() => onContinue?.()));
  }

  /** A defense lost (DESIGN 10.2): the region is occupied, not gone; there is no Retry, only the way back to the map to retake it. */
  function renderOccupied(data) {
    const tip = data.tip || `${data.regionName || 'The region'} is occupied by ${data.occupier || 'the enemy'}. Retake it from the map: its income, prosperity and buildings come back with it.`;
    bodyEl.appendChild(h('p.results-tip', {}, icon('flag', 16), h('span', {}, tip)));
    if (data.idle) bodyEl.appendChild(h('p.results-tip.results-idle', {}, icon('flame', 16), h('span', {}, data.idle)));
    footEl.appendChild(h('div.results-actions', {},
      h('button.btn.btn-primary.results-action', { onClick: () => onBackToMap?.() }, icon('map', 16), 'Back to Map'),
    ));
  }

  /** A Duel's end (DESIGN 10.13): its own card. A win pays Renown; a loss costs nothing (no occupation), so both just go back to the map. */
  function renderDuel(data) {
    const won = data.result === 'duelWon';
    if (won) {
      bodyEl.appendChild(h('div.results-stats-grid', {},
        stat('laurel', `+${shortNumber(data.renown || 0)} Renown`, '.icon-gold'),
        stat('clock', formatClock(data.durationSec || 0)),
        stat('sword', `${Math.round(data.troopsKilled || 0)} killed`, '', Math.round(data.troopsKilled || 0)),
        stat('boot', `${Math.round(data.troopsLost || 0)} lost`, '.icon-bad', Math.round(data.troopsLost || 0)),
      ));
    }
    const tip = won ? `${data.champion || 'The champion'} yields. Your name is sung across the realm.` : `${data.champion || 'The champion'} wins the duel. No harm done: ${data.regionName || 'the region'} is still yours.`;
    bodyEl.appendChild(h('p.results-tip', {}, icon(won ? 'laurel' : 'shield', 16), h('span', {}, tip)));
    footEl.appendChild(continueButton(() => (won ? onContinue?.() : onBackToMap?.())));
  }

  function update(data) {
    if (!data) return;
    el.dataset.result = data.result;
    clear(bodyEl);
    clear(footEl);
    bodyEl.classList.toggle('has-crowns', data.result === 'victory' && !!data.crowns); // on a low screen they stand beside the numbers
    bannerEl.textContent = { victory: 'VICTORY', retreat: 'RETREATED', defended: 'DEFENDED', occupied: 'REGION LOST', duelWon: 'DUEL WON', duelLost: 'DUEL LOST' }[data.result] || 'DEFEAT';
    regionEl.textContent = data.regionName || '';
    const gold = data.bounty > 0 ? ` +${shortNumber(data.bounty)} gold${data.crownBonus > 0 ? `, +${shortNumber(data.crownBonus)} crown bonus` : ''}.` : '';
    summary = data.result === 'victory'
      ? `Victory. ${data.regionName || 'The region'} captured.${gold} ${formatClock(data.durationSec || 0)}.`
      : data.result === 'defended' ? `Defended. ${data.regionName || 'The region'} held.${data.reward > 0 ? ` +${shortNumber(data.reward)} gold.` : ''}`
        : data.result === 'occupied' ? `Region lost. ${data.regionName || 'The region'} is occupied by ${data.occupier || 'the enemy'}.`
          : data.result === 'duelWon' ? `Duel won at ${data.regionName || 'the region'}. +${shortNumber(data.renown || 0)} Renown.`
            : data.result === 'duelLost' ? `Duel lost at ${data.regionName || 'the region'}. Nothing is lost.`
          : `${data.result === 'retreat' ? 'Retreated' : 'Defeat'}. ${data.regionName || ''}`.trim();
    if (data.result === 'victory') renderVictory(data);
    else if (data.result === 'defended') renderDefended(data);
    else if (data.result === 'occupied') renderOccupied(data);
    else if (data.result === 'duelWon' || data.result === 'duelLost') renderDuel(data);
    else renderSetback(data);
  }

  function destroy() {}

  return { el, update, destroy };
}
