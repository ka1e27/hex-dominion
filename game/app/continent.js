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

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/**
 * What the card says under "The continent is yours".
 * @param {{ house: string, lair: string|null, stars: number, legacy: number }} facts `lair`: the Dragon's Lair's name while it still stands; `stars`, `legacy`: what founding now gives
 * @returns {string[]} its lines
 */
export function wholeLines({ house, lair, stars, legacy }) {
  return [
    `Every banner from sea to sea is the House of ${house}’s.${lair ? ` Only the Dragon of ${lair} is left, and you may leave it its peak.` : ''}`,
    `Found a dynasty and begin again on a new, tougher continent, with your Generals, ${count(stars, 'more star', 'more stars')} and ${count(legacy, 'Legacy point', 'Legacy points')} to spend.`,
  ];
}
