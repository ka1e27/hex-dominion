// The continent is whole (PLAN-PHASE24 24G): the greatest moment of a dynasty is seen, heard and said, and the way on is on the same card.
// Pure: what makes it due, and its words. The scene (scenes/world.js) plays it, ui/continentCard.js shows it.

/**
 * Knows when the last region has fallen. Ask it every frame of the map; it says true once, when the map is calm.
 * A realm that is whole when it is first seen (a save opened, an import) is no news; one that comes straight from a battle is.
 */
export function createWholeWatch() {
  let epoch = null;
  let was = false;
  let due = false;
  return {
    /** @param {{ epoch: number, whole: boolean, calm: boolean, fromBattle?: boolean }} now `epoch`: which realm this is (app/container.js) */
    ask(now) {
      if (now.epoch !== epoch) { epoch = now.epoch; was = !now.fromBattle && now.whole; due = false; }
      if (now.whole !== was) { was = now.whole; due = now.whole; }
      if (!due || !now.calm) return false;
      due = false;
      return true;
    },
    /** What is whole now is no news (the dev hook that finishes a realm). */
    hush() { was = true; due = false; },
  };
}

/**
 * Was it this battle that made the continent whole? One for the Dragon's Lair never is: the continent counts as whole without it (after a reload in the middle of that
 * fight the map has not been seen before, and the card came a second time).
 * @param {{ regions: { type?: string }[] }} world
 * @param {{ regionId: number }|null|undefined} conquered what the battle won, as scenes/battle.js hands it to the map
 */
export const endedByBattle = (world, conquered) => !!conquered && world.regions[conquered.regionId]?.type !== 'dragon';

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/**
 * What is new about the continent after this one (DESIGN 5.4 "What each dynasty brings"), in one sentence, beside "a new, tougher continent": who founds without knowing it
 * takes the next one for the same again (PLAN-PHASE25 25D). '' when nothing is for certain.
 * @param {{ next: number, newcomer: number, voyage: boolean, crownFrom: number, crowned: boolean }} at `next`: the dynasty to come; `newcomer`: the one the Ashen Host joins in;
 *   `voyage`: the first archipelago comes for certain; `crownFrom`: the first founding that offers the Crown of Ages; `crowned`: it has been won, or will have been by then
 */
export function comingLine({ next, newcomer, voyage, crownFrom, crowned }) {
  if (next === newcomer) return 'A new rival holds part of it: the Ashen Host, whose fallen rise again.';
  const offered = next >= crownFrom && !crowned;
  if (voyage) return `It is a land of islands, and a new rival comes over the sea: the Sea Kings.${offered ? ' Or you seek the Crown of Ages, the last continent of all.' : ''}`;
  if (crowned) return '';
  if (offered) return 'This founding can seek the Crown of Ages, the last continent of all.';
  return next === crownFrom - 1 ? 'From the one after it on you can seek the Crown of Ages, the last continent of all.' : '';
}

/**
 * What the card says under "The continent is yours".
 * @param {{ house: string, lairs: string[], stars: number, legacy: number, coming?: string }} facts `coming`: what is new about the next continent (comingLine); `lairs`: the names of the Dragon's Lairs that still stand (the Age of Dragons has two); `stars`, `legacy`: what founding now gives
 * @returns {string[]} its lines
 */
export function wholeLines({ house, lairs, stars, legacy, coming = '' }) {
  const dragons = lairs.length > 1 ? ` Only the Dragons of ${lairs.join(' and ')} are left, and you may leave them their peaks.`
    : lairs.length ? ` Only the Dragon of ${lairs[0]} is left, and you may leave it its peak.` : '';
  return [
    `Every banner from sea to sea is the House of ${house}’s.${dragons}`,
    `Found a dynasty and begin again on a new, tougher continent, with your Generals, ${count(stars, 'more star', 'more stars')} and ${count(legacy, 'Legacy point', 'Legacy points')} to spend.`,
    ...(coming ? [coming] : []),
  ];
}
