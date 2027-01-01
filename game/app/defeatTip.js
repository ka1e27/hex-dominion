// The defeat card's tip (PLAYFEEL §3, PLAN-PHASE17): when one settlement broke the attack, name it, say how many of your
// troops fell there, and give the advice for that kind of site. Otherwise fall back to advice from the battle's shape.
// A tip never names a power the player cannot use here (`usable`): "soften them with Firestorm" reads as a cruel joke
// under Iron Will or on Holy Ground.
import { SITE_TYPES, AFTER_ACTION } from '../config/battle.js';
import { PLAYER_OWNER } from '../battle/owner.js';
import { siteKindName } from '../battle/features.js';
import { costliestSite, lostAgainst } from '../battle/casualties.js';
import { UPGRADES } from '../meta/upgrades.js';
import { shortNumber } from '../ui/format.js';

const mult = (type) => `${SITE_TYPES[type].def}×`;

/** "the fort at Ashby", "the keep of Lowshire", "the Bandit Camp", "the Barrow Knight's post", "a watchtower", "your War Camp". */
export function siteLabel(site, battle, world) {
  const settlement = battle.arena.sites[site.id]?.settlement ?? -1; // battle sites keep no settlement id; their arena's do
  const name = settlement >= 0 ? world.settlements[settlement]?.name : '';
  if (site.type === 'camp') return 'your War Camp'; // taken from you mid-fight, and the retake failed
  if (site.throneChampion) return `the ${siteKindName(site)}'s post`; // the Throne's Gate (PLAN-PHASE13)
  if (site.fort) return `${battle.arena.mode === 'defense' ? 'your' : 'your old'} ${siteKindName(site)}`; // an occupier shoots from the tower it took
  if (site.feature) return `the ${siteKindName(site)}`;
  if (!name) return site.type === 'tower' ? 'a watchtower' : `the ${site.type}`;
  if (site.type === 'keep') return `the keep of ${name}`;
  if (site.type === 'fort' || site.type === 'tower') return `the ${site.type} at ${name}`;
  return `the ${site.type} of ${name}`;
}

/** What to do about the site that broke you, by its kind. */
function adviceFor(site, usable) {
  switch (site.type) {
    case 'keep':
      return `A keep defends at ${mult('keep')} and regrows while you wait: take the settlements around it, then hit it from several at once${usable('rally') ? ' with Rally' : ''}.`;
    case 'fort':
      return `Forts defend at ${mult('fort')}: ${usable('firestorm') ? 'soften it with Firestorm, then hit it' : 'take the settlements around it first, then hit it'} with one big send.`;
    case 'tower':
      return 'A tower shoots every squad in range: march around it, or take it early with one big send.';
    case 'camp':
      return 'Leave troops at home when you send: an empty War Camp invites a counterattack, and retaking it costs more than holding it.';
    case 'gate':
      return `The Gate defends at ${mult('gate')}: gather everything you hold before you send, then send it all at once.`;
    default:
      return `Squads that arrive one at a time just feed a garrison: send from several settlements at once${usable('rally') ? ', or use Rally' : ''}.`;
  }
}

/** "64 of the 98 troops you lost fell at ...", or "Your troops fell at ...: all 42 of them." */
function lossLead(n, all, fell) {
  return n >= all ? `Your troops ${fell}: all ${n} of them.` : `${n} of the ${all} troops you lost ${fell}.`;
}

/**
 * The after-action line: where most of the troops fell and what to do about it, or null when the losses were spread out.
 * - one settlement broke the attack: name it, with the advice for its kind
 * - else most of them fell DEFENDING the player's own settlements (`stats.lostHome`: a counterattack walked into a garrison left
 *   too thin, the commonest unnamed defeat for the bot, PLAN-PHASE17 17F)
 * Used on the defeat card and the retreat card (most failed attacks end in a retreat: a battle is only lost with nothing left).
 * @param {object} battle  the finished BattleState
 * @param {import('../world/generate.js').World} world
 * @param {(power: string) => boolean} usable  the player can use this power in this battle
 * @returns {string|null}
 */
export function afterActionLine(battle, world, usable) {
  const all = Math.round(battle.stats.lost);
  const worst = costliestSite(battle, AFTER_ACTION);
  if (worst) {
    const where = siteLabel(worst.site, battle, world);
    const fell = { tower: `fell to the arrows of ${where}`, camp: `fell retaking ${where}` }[worst.site.type] || `fell at ${where}`;
    return `${lossLead(Math.round(worst.lost), all, fell)} ${adviceFor(worst.site, usable)}`;
  }
  const home = battle.stats.lostHome || 0;
  // "...when you send" is advice for a player who sent: one who never did is told how to (defeatTip's "Drag from your War Camp")
  if (battle.stats.sent > 0 && home >= AFTER_ACTION.minLost && home / battle.stats.lost >= AFTER_ACTION.minShare) {
    return `${lossLead(Math.round(home), all, 'fell defending your own settlements')} Leave troops behind when you send: a settlement you empty is the first the enemy takes back.`;
  }
  return null;
}

/** The powers, the one that wins the most fights first, and what each would have done. */
const WOULD_HAVE = Object.freeze([
  ['levy', 'it brings fresh troops to every settlement you hold'],
  ['firestorm', 'it burns a garrison down before your squads arrive'],
  ['rally', 'it sends troops from all you hold at one target together'],
  ['bulwark', 'it keeps a settlement of yours standing under attack'],
  ['march', 'your squads arrive before the garrison has grown'],
]);

/**
 * The powers that were ready all battle long and never used (PLAN-PHASE23 23B), or '' : the commonest reason for a lost fight. (Measured: an army that wins 92 % of its
 * fights with them wins 34 % without.) A power that was never cast has its cooldown at 0 still.
 * Rally is named only after a capture, Bulwark only when the enemy struck a settlement of yours.
 * @param {object} battle  the finished BattleState
 * @param {(power: string) => boolean} usable
 * @returns {string}
 */
export function idlePowersLine(battle, usable) {
  const defense = battle.arena?.mode === 'defense';
  if (battle.t < AFTER_ACTION.idleSec || (!battle.stats.sent && !defense)) return ''; // (who sent nobody needs another word first: defeatTip's "Drag from your War Camp")
  const { captured, lostHome = 0 } = battle.stats;
  const useless = { rally: !captured && !defense, bulwark: !lostHome }; // there was nobody to call, nothing to hold
  const idle = WOULD_HAVE.filter(([id]) => usable(id) && !battle.cooldowns[id] && !useless[id]);
  if (!idle.length) return '';
  const names = idle.map(([id]) => UPGRADES[id].name);
  if (idle.length === 1) return `${names[0]} was ready and never used: ${idle[0][1]}.`;
  return `Never used: ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}. Powers decide most battles: use each as soon as it is ready.`;
}

/**
 * Why a region of the player's was lost (PLAN-PHASE23 23E: the card said that it was, and what it costs, never why): the powers that stood unused, else
 * attackers who were plainly more; '' when neither was so.
 * @param {object} battle  the finished defense
 * @param {(power: string) => boolean} usable
 * @param {{ led?: boolean, canLead?: boolean, canBuy?: boolean }} [opts]  a General led the defense, or none can (Lone Banner): that advice is not given then; nothing can be bought here: none
 * @returns {string}
 */
export function lostDefenseLine(battle, usable, { led = false, canLead = true, canBuy = true } = {}) {
  const idle = idlePowersLine(battle, usable);
  if (idle) return idle;
  const at = (mine) => Math.round(battle.arena.sites.reduce((n, s) => n + ((s.owner === PLAYER_OWNER) === mine ? s.troops : 0), 0));
  const [band, home] = [at(false), at(true)];
  if (band < home * AFTER_ACTION.bandShare) return '';
  return `They were more: ${shortNumber(band)} troops against your ${shortNumber(home)}.${!canBuy ? '' : ` Fortifications and Muster strengthen the next defense${led || !canLead ? '' : ', and a free General would lead it'}.`}`;
}

/**
 * The defeat card's tip: the after-action line, or advice from the battle's shape.
 * @param {object} battle  the finished BattleState
 * @param {import('../world/generate.js').World} world
 * @param {(power: string) => boolean} usable
 * @param {{ canBuy?: boolean }} [opts]  false where nothing can be bought (a scenario without gold): no advice to upgrade
 * @returns {string|undefined}
 */
export function defeatTip(battle, world, usable, { canBuy = true } = {}) {
  if (battle.cutOffAt != null) return 'With the War Camp gone no road led out of what you still held. Leave troops in the War Camp when you send.'; // PLAN-PHASE22 22H
  const line = afterActionLine(battle, world, usable);
  if (line) return line;
  if (idlePowersLine(battle, usable)) return undefined; // the card says that instead (23B): what follows is a guess beside it
  // the forts' line only when forts did cost a share of the losses (a fort elsewhere in the region is not why the attack failed)
  if (battle.stats.lost > 0 && lostAgainst(battle, 'fort') / battle.stats.lost >= AFTER_ACTION.fortShare) {
    return `Forts defend at ${mult('fort')}: ${usable('firestorm') ? 'soften them with Firestorm first.' : 'take the settlements around one first, then hit it with one big send.'}`;
  }
  if (battle.stats.sent > 0 && battle.stats.captured === 0) {
    return usable('rally') ? 'Try sending from more than one settlement at once, or use Rally to hit all at once.' : 'Try sending from more than one settlement at once: a squad that arrives alone just feeds the garrison.';
  }
  if (battle.stats.sent === 0) return 'Drag from your War Camp to a settlement to send troops: the fight will not start itself.';
  // even a won fight usually loses more than it kills (every garrison defends at 1× or more): only a lopsided trade earns this line
  if (canBuy && battle.stats.lost > battle.stats.killed * AFTER_ACTION.badTrade) return 'Upgrade Steel or Armour in the War Council: you are trading troops badly.';
  return undefined;
}
