// The Free Folk strike back (PLAN-PHASE23 23F): farmers never open an attack, but from the second ring on their keep answers the first
// settlement you take. Once a battle, half the keep's garrison marches on the weakest settlement you took, told a few seconds before it
// leaves. It empties the keep as much as it threatens you: hold the settlement, or go for the keep while its men are out.
// Pure: no DOM, no Math.random, no Date.now. Called from inside step() (sim.js), so a command log replays it exactly.
//
//   battle.strikeBack = { stage: 'wait' | 'warned' | 'done', at, to?, squad? }   (absent until you take a settlement; plain JSON, saved)
//
// Events: strikeBack { site, to, at, x, y } when the men gather, and a `send` with `strikeBack: true` when they march.
import { STRIKE_BACK } from '../config/battle.js';
import { PLAYER_OWNER } from './owner.js';
import { tileAt } from './runtime.js';
import { canRoute } from './routing.js';
import { sendFromSite } from './squads.js';

const EPS = 1e-9;

/** The keep that would send its men now, and the settlement they would march on (the one that was told, while it can be); null while there is no such pair. */
function plan(battle, told = null) {
  const foe = battle.arena.enemyFaction;
  const keep = battle.sites.find((s) => s.type === 'keep' && s.owner === foe);
  if (!keep || keep.assault || Math.floor(keep.troops * STRIKE_BACK.share) < STRIKE_BACK.minTroops) return null; // stormed or nearly empty: its men stay
  let to = null;
  for (const s of battle.sites) {
    if (!taken(battle, s) || !canRoute(battle, foe, keep.id, s.id)) continue;
    if (s.id === told) return { keep, to: s };
    if (!to || s.troops < to.troops) to = s;
  }
  return to ? { keep, to } : null;
}

/** True for a settlement the player took from the region's holders in this battle. */
function taken(battle, site) {
  const first = battle.arena.sites[site.id];
  return site.owner === PLAYER_OWNER && !!first && first.owner === battle.arena.enemyFaction;
}

/** One tick (sim.js step). Nothing at all unless the arena's enemy strikes back (`enemy.strikesBack`, set by meta/progression.js). */
export function processStrikeBack(battle, t) {
  if (!battle.enemy || !battle.enemy.strikesBack || battle.result) return;
  let sb = battle.strikeBack;
  if (!sb) {
    if (!battle.sites.some((s) => taken(battle, s))) return;
    sb = battle.strikeBack = { stage: 'wait', at: t + STRIKE_BACK.afterSec };
  }
  if (sb.stage === 'done' || t + EPS < sb.at) return;
  const p = plan(battle, sb.to);
  if (sb.stage === 'wait') {
    if (!p) return; // no men to spare yet: it looks again next tick
    sb.stage = 'warned';
    sb.at = t + STRIKE_BACK.warnSec;
    sb.to = p.to.id;
    const tile = tileAt(battle, p.keep.tile);
    battle.events.push({ type: 'strikeBack', site: p.keep.id, to: p.to.id, at: sb.at, x: tile.x, y: tile.y });
    return;
  }
  sb.stage = 'done'; // told once, tried once: storm the keep in time and nobody marches
  const squad = p && sendFromSite(battle, p.keep.id, p.to.id, STRIKE_BACK.share, { strikeBack: true });
  if (squad) { sb.to = p.to.id; sb.squad = squad.id; }
}

/** The settlement of yours the strike is about to hit: from the call to arms until its squad is gone or has taken it. null otherwise (the hint's anchor). */
export function strikeBackTarget(battle) {
  const sb = battle && battle.strikeBack;
  if (!sb || sb.to == null) return null;
  const site = battle.sites[sb.to];
  if (!site || site.owner !== PLAYER_OWNER) return null;
  if (sb.stage === 'warned') return site;
  return battle.squads.some((s) => s.id === sb.squad) ? site : null;
}
