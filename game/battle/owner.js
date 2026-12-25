// Faction/owner id constants shared across the battle module (ARCHITECTURE §4: faction id 0
// is always the player, 1 is always Free Folk). Kept in their own tiny module so every file
// that needs them (arena, sim, combat, squads, powers, ai, bot, difficulty) can import them
// without depending on each other.
export const PLAYER_OWNER = 0;
export const FREE_FOLK_OWNER = 1;

/** The War Camp you marched out with, whoever holds it now; null in a defense, where the camp on the field is the raiders'. */
export function warCamp(battle) {
  return battle.sites.find((s) => s.type === 'camp' && battle.arena.sites[s.id].owner === PLAYER_OWNER) || null;
}

/** Your headquarters: your War Camp, or your keep in a defense; null when it has fallen. */
export function headquarters(battle) {
  const site = warCamp(battle) || battle.sites[battle.arena.keepSite];
  return site && site.owner === PLAYER_OWNER ? site : null;
}

/** The settlement at which something of yours without a place of its own shows: your headquarters, else the first you hold (undefined with none). */
export function homeSite(battle) {
  return headquarters(battle) || battle.sites.find((s) => s.owner === PLAYER_OWNER);
}
