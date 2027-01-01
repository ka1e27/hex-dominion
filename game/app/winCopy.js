// What a win brings beyond its plain bounty (PLAN-PHASE24 24F), as the region card and the victory card say it. Pure: the numbers and the facts come in as data.

const TIMES = { 2: 'doubled', 3: 'tripled', 4: 'quadrupled' };
const times = (mult) => TIMES[mult] || `×${mult}`;

/**
 * "Fair odds: bounty doubled, and a Boon", "Hard odds: bounty tripled", "A win brings a Boon", or '' where a win brings nothing beyond its bounty.
 * @param {{ label: string, mult: number, boon?: boolean }} win  `mult`: what the odds make of the bounty (1: nothing, or no gold is paid here)
 */
export function winLine({ label, mult, boon = false }) {
  const odds = mult > 1 ? `${label} odds: bounty ${times(mult)}` : '';
  if (!odds) return boon ? 'A win brings a Boon' : '';
  return boon ? `${odds}, and a Boon` : odds;
}
