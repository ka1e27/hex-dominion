// "about 1 in 5": a win chance (0..1) said in a few plain words for the region card's bar (DESIGN 5.3) and the Regions list. Pure: no DOM, no state.
// The chance is rounded to the nearest of a few fractions people read at a glance, so the words never claim more precision than the estimate has.

const ODDS = [
  [1 / 20, 'about 1 in 20'], [1 / 10, 'about 1 in 10'], [1 / 8, 'about 1 in 8'], [1 / 6, 'about 1 in 6'], [1 / 5, 'about 1 in 5'],
  [1 / 4, 'about 1 in 4'], [1 / 3, 'about 1 in 3'], [1 / 2, 'about even'], [2 / 3, 'about 2 in 3'], [3 / 4, 'about 3 in 4'],
  [4 / 5, 'about 4 in 5'], [5 / 6, 'about 5 in 6'], [9 / 10, 'about 9 in 10'],
];

/**
 * @param {number} p chance of winning, 0..1
 * @returns {string} e.g. "about 1 in 5", "about even", "almost certain"; "unknown" for a non-number
 */
export function chanceWords(p) {
  if (typeof p !== 'number' || !Number.isFinite(p)) return 'unknown';
  if (p <= 0.03) return 'almost no chance';
  if (p >= 0.95) return 'almost certain';
  let best = ODDS[0];
  for (const o of ODDS) if (Math.abs(o[0] - p) < Math.abs(best[0] - p)) best = o;
  return best[1];
}

/**
 * What a defeat says beside the chance (PLAN-PHASE18 18D), in the card's own words.
 * @param {number} now the card's chance, 0..1
 * @param {number|null} again the chance of the same attack again (meta/intel.js chanceAgain); null when a defeat says nothing (any more)
 * @returns {string} '' for none, or for nothing the card does not say already
 */
export function beatYouLine(now, again) {
  if (again == null || chanceWords(again) === chanceWords(now)) return '';
  return `It beat you. The same way again: ${chanceWords(again)}`;
}

/** What the card says of a region that would surrender, had not enough others done so since the last battle won (PLAN-PHASE25 25D; progression.js difficulty().waits). */
export const waitsLine = (waits) => (waits ? 'It will surrender once you win another battle' : '');

/**
 * What the card says of a peak that has gathered against a great army (PLAN-PHASE25 25D).
 * @param {number} [times] how many times its troops it holds (progression.js difficulty().gathered)
 * @returns {string} e.g. "It has gathered against your great army: 3.4× its usual troops"; '' for none, or too few more to speak of
 */
export function gatheredLine(times) {
  const t = Math.round((times || 1) * 10) / 10;
  return t > 1 ? `It has gathered against your great army: ${t}× its usual troops` : '';
}

/**
 * Whether a Sabotage is worth offering (PLAN-PHASE24 24J): not at a region that is Easy, or yields, where it would change no word of the card. It was sold there for up to
 * 50K gold, and did nothing in 19 of 20. Where a fight is open the offer stands, and its button says what it would do.
 */
export const sabotageHelps = (now, then) => !now.surrender && (now.label !== 'Easy' || then == null || then.surrender || chanceWords(then.winChance) !== chanceWords(now.winChance));

/**
 * What a step that can be bought would make of the chance, in the card's own words ("Chance to win: about 2 in 3"), so a player sees what they pay
 * for. Short: it is a line inside the step's button, which on a phone has room for about 30 letters.
 * Where the step changes the card's word, that is said instead of "Chance": an Easy win pays less than a Fair one (PLAN-PHASE24 24F).
 * @param {{ winChance: number, label?: string, surrender?: boolean }} now the card's odds today
 * @param {{ winChance: number, label?: string, surrender?: boolean }|null} then the odds after the step; null when there is none to buy
 * @returns {string} e.g. "Chance then: about 3 in 4", "Chance then: still about 2 in 3", "Then Easy: about 5 in 6", "Then it surrenders"; '' for none
 */
export function chanceThen(now, then) {
  if (then == null) return '';
  if (then.surrender && !now.surrender) return 'Then it surrenders';
  const words = chanceWords(then.winChance);
  if (then.label !== now.label) return `Then ${then.label}: ${words}`;
  return `Chance then: ${words === chanceWords(now.winChance) ? 'still ' : ''}${words}`;
}
