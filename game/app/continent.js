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
 * What the card says under "The continent is yours".
 * @param {{ house: string, lairs: string[], stars: number, legacy: number }} facts `lairs`: the names of the Dragon's Lairs that still stand (the Age of Dragons has two); `stars`, `legacy`: what founding now gives
 * @returns {string[]} its lines
 */
export function wholeLines({ house, lairs, stars, legacy }) {
  const dragons = lairs.length > 1 ? ` Only the Dragons of ${lairs.join(' and ')} are left, and you may leave them their peaks.`
    : lairs.length ? ` Only the Dragon of ${lairs[0]} is left, and you may leave it its peak.` : '';
  return [
    `Every banner from sea to sea is the House of ${house}’s.${dragons}`,
    `Found a dynasty and begin again on a new, tougher continent, with your Generals, ${count(stars, 'more star', 'more stars')} and ${count(legacy, 'Legacy point', 'Legacy points')} to spend.`,
  ];
}
