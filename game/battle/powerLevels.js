// What a power does at a level (DESIGN §4.5; PLAN-PHASE23 23G). One place for the sim, the War Council's text, the HUD's rings and the bots.
//
// Each level brings a power back sooner, down to POWERS.cooldownFloor of its base (level 15). From there it comes back no sooner and is
// stronger instead: Firestorm and Levy by what the shorter wait would have been worth, Forced March faster (it stays a moment to choose,
// never a state that lasts), Bulwark longer and Rally larger as with every level. Without it every power came back every 3 to 9 s late in a
// dynasty: 14 casts a minute, and the same army won a fifth fewer battles in slower hands.
import { POWERS } from '../config/battle.js';

/** Seconds until the power is ready again, before the player's own multipliers. */
export function powerCooldown(power, level) {
  return POWERS[power].cooldown * Math.max(POWERS.cooldownFloor, wait(level));
}
/** The share of its base cooldown the power would have at this level if there were no floor. */
function wait(level) {
  return POWERS.cooldownPerLevel ** (Math.max(1, level) - 1);
}
/** How much stronger each cast is because the wait stopped shrinking (1 until the floor). */
function force(level) {
  return Math.max(1, POWERS.cooldownFloor / wait(level));
}
/** The levels past the floor (0 until it): a whole number for whole levels. */
function past(level) {
  return Math.max(0, level - floorLevel());
}
/** The last level that shortens the wait. */
export function floorLevel() {
  return 1 + Math.ceil(Math.log(POWERS.cooldownFloor) / Math.log(POWERS.cooldownPerLevel) - 1e-9);
}

/** Rally: the share of each settlement's troops it calls. */
export function rallyShare(level) {
  const { share, shareMost, shareStep } = POWERS.rally;
  return shareMost - (shareMost - share) * (1 - shareStep) ** (Math.max(1, level) - 1);
}
/** Firestorm: troops it kills in every squad and garrison it falls on. */
export function firestormDamage(level) {
  return (POWERS.firestorm.damage + POWERS.firestorm.damagePerLevel * (Math.max(1, level) - 1)) * force(level);
}
/** Levy: troops for every settlement. */
export function levyTroops(level) {
  return (POWERS.levy.troops + POWERS.levy.troopsPerLevel * (Math.max(1, level) - 1)) * force(level);
}
/** Bulwark: seconds it stands. */
export function bulwarkSec(level) {
  return POWERS.bulwark.duration + POWERS.bulwark.durationPerLevel * (Math.max(1, level) - 1);
}
/** Forced March: seconds it lasts (longer only while the wait still shrinks). */
export function marchSec(level) {
  return POWERS.march.duration + POWERS.march.durationPerLevel * (Math.min(Math.max(1, level), floorLevel()) - 1);
}
/** Forced March: how much faster the squads go. */
export function marchMult(level) {
  return POWERS.march.mult + POWERS.march.multPerLevel * past(level);
}
/** ... in this battle, at the level the player brought. */
export function marchMultOf(battle) {
  return marchMult((battle.player && battle.player.powers && battle.player.powers.march) || 1);
}
