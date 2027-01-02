// What a win brings beyond its plain bounty (PLAN-PHASE24 24F), as the region card and the victory card say it. Pure: the numbers and the facts come in as data.

const TIMES = { 2: 'doubled', 3: 'tripled', 4: 'quadrupled' };
const times = (mult) => TIMES[mult] || `×${mult}`;

/**
 * "Fair odds: bounty doubled, and a Boon", "Hard odds: bounty tripled, a Rare Boon", "A win brings a Boon" (a capital's, the Dragon's: 24J), or '' where a win brings nothing beyond its bounty.
 * @param {{ label: string, mult: number, boon?: boolean, rare?: boolean }} win  `mult`: what the odds make of the bounty (1: nothing, or no gold is paid here)
 */
export function winLine({ label, mult, boon = false, rare = false }) {
  const gift = rare ? 'a Rare Boon' : 'and a Boon'; // (without the "and" the longest of them still has one line on a phone)
  const odds = mult > 1 ? `${label} odds: bounty ${times(mult)}` : '';
  if (!odds) return boon ? `A win brings ${rare ? gift : 'a Boon'}` : '';
  return boon ? `${odds}, ${gift}` : odds;
}

/** The card's switch "Lead a smaller army" (PLAN-PHASE27 27E): what it would bring, or what it does now. `win`: winLine at the smaller army's odds. */
export const smallerLine = (on, win) => (on ? 'Most of your army stays at home' : win);
