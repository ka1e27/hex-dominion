// The Codex's pages (PLAN-PHASE8 §8B): one short page per system, built from config so every number on a page is the game's own number, never
// typed. Pure data for the UI kit (game/ui/codex.js imports nothing from the game): `codexData(state, world)` -> { groups, topics }.
// A topic is locked ("Not yet discovered") until the player has met its system: `seen(state)` reads the save, never mutates it.
import { BATTLE, POWERS, SUPPLY } from '../config/battle.js';
import { floorLevel } from '../battle/powerLevels.js';
import { RIVAL_MOVES } from '../config/rivalMoves.js';
import { PALETTES, PALETTE_IDS, PALETTE_BAR } from '../config/palettes.js';
import { TEXT_SIZES, HOLD_CONFIRM_MS, EFFECTS_IDS } from '../config/options.js';
import { BUY_ALL, ECONOMY, DYNASTY, DIFFICULTY } from '../config/meta.js';
import { PAR, BOUNTY_FRACTION_PER_CROWN, CROWN_KEYS } from '../config/crowns.js';
import { PROSPERITY } from '../config/prosperity.js';
import { WORKS, WORK_TYPES } from '../config/works.js';
import { FRONTIER, FORTS, FORT_TYPES } from '../config/frontier.js';
import { GENERALS } from '../config/generals.js';
import { RENOWN } from '../config/renown.js';
import { GRUDGES } from '../config/grudges.js';
import { FEATURES, REGION_TYPES, TWISTS } from '../config/features.js';
import { EVENTS } from '../config/events.js';
import { BOUNTIES } from '../config/bounties.js';
import { STREAK } from '../config/streak.js';
import { DEEDS, DEED_TIERS } from '../config/deeds.js';
import { EDICT_LIST, CHALLENGE_LIST, CHALLENGES } from '../config/edicts.js';
import { LEGACY_BRANCHES, QUICK } from '../config/legacy.js';
import { BOONS, BOON_LIST, DUO_LIST } from '../config/boons.js';
import { RELICS, RELIC_LIST } from '../config/relics.js';
import { ASHEN } from '../config/ashen.js';
import { INTEL } from '../config/intel.js';
import { CHALLENGE_MODE, DAILY, RECORD, BANNERS } from '../config/challenges.js';
import { challengesUnlocked } from '../meta/challengeUnlock.js'; // Phase 9: the Challenges open after the first conquest, or in a later dynasty
import { SCENARIO_LIST, SCENARIOS } from '../config/scenarios.js';
import { UNREST } from '../config/unrest.js';
import { SEA, FORD, TIDE, BROADSIDE, ARCHIPELAGO } from '../config/sea.js';
import { CROWN, THRONE } from '../config/crown.js';
import { CHRONICLE } from '../config/chronicle.js';
import { ASCENSION } from '../config/ascension.js';
import { isCrowned } from '../meta/ascension.js';
import { lateRivals, edictMods } from '../meta/edicts.js';
import { perkRows } from './perkInfo.js';

// --- number words (from config values only) ---
export const pct = (x) => `${Math.round(x * 100)}%`;
export const pctUp = (mult) => `+${Math.round((mult - 1) * 100)}%`;
const secs = (s) => `${Math.round(s)} s`;
const mins = (s) => `${Math.round(s / 60)} min`;
const hours = (ms) => `${Math.round(ms / 3600000)} h`;
const span = (ms) => (ms < 3600000 ? `${Math.round(ms / 60000)} min` : hours(ms)); // under an hour in minutes: "1 h" hid Prosperity I at 30 min (PLAN-PHASE17 17J)
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const list = (a) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
const nameOf = (id) => cap(String(id).replace(/([A-Z])/g, ' $1').toLowerCase());

// --- what the player has met (defensive reads of the save; no ensure*, nothing written) ---
const o = (x) => (x && typeof x === 'object' ? x : {});
const seenHint = (state, ...ids) => ids.some((id) => !!o(o(state.tutorial).seen)[id]);
const won = (state) => (o(state.stats).battlesWon | 0) > 0;
const owned = (state) => (Array.isArray(state.owner) ? state.owner.filter((x) => x === 0).length : 0);
const dynastyLevel = (state) => o(state.dynasty).level | 0;
// A later dynasty: whoever has finished a continent has met what every continent has (the raids, the Board, the Boons, the rivals...). The save's own traces of
// it start over with each founding, so 14 to 20 pages read "Not yet discovered" again in every new dynasty (PLAN-PHASE17 17Z).
const later = (state) => dynastyLevel(state) > 1;
const fr = (state) => o(state.frontier);
const raids = (state) => later(state) || (o(fr(state).stats).raids | 0) > 0 || (Array.isArray(fr(state).incoming) && fr(state).incoming.length > 0);
const anyKeys = (x) => Object.keys(o(x)).length > 0;
const anyLevel = (arr) => Array.isArray(arr) && arr.some((v) => (v | 0) > 0);
const gens = (state) => o(state.generals);
const roster = (state) => (Array.isArray(gens(state).roster) ? gens(state).roster : []);
const renownEarned = (state) => later(state) || (o(state.renown).earned | 0) > 0;
const met = (state) => (Array.isArray(state.metFactions) ? state.metFactions : []);
// a rival that only some continents have: met on this one, or its capital fell in an earlier dynasty (the Deeds are lifetime)
const metEver = (state, faction) => met(state).includes(faction) || (o(o(gens(state).deeds).progress)[`capital:${faction}`] | 0) > 0;
const evLog = (state) => o(o(state.worldEvents).log);
const evAny = (state) => later(state) || Object.values(evLog(state)).some((n) => (n | 0) > 0) || !!o(state.worldEvents).pending;
const boons2 = (state) => o(state.boons2);
// the Reliquary is lifetime, kept with the Generals (state.generals.reliquary). PLAN-PHASE17 17I: this read state.reliquary, which no save has,
// so the Reliquary page locked again with every new dynasty
const relicsFound = (state) => (Array.isArray(o(gens(state).reliquary).found) ? o(gens(state).reliquary).found.length : 0)
  + (Array.isArray(o(state.relics).owned) ? o(state.relics).owned.length : 0);
const crowned = (state) => { try { return isCrowned(state); } catch { return false; } };
const roman = (n) => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][n] || String(n);
const pctDown = (mult) => `−${Math.round((1 - mult) * 100)}%`;
const relicSeen = (state) => relicsFound(state) > 0 || anyKeys(o(state.relics).placed) && won(state);

/** The groups, in the plan's order. */
export const CODEX_GROUPS = [
  { id: 'battles', title: 'Battles' },
  { id: 'realm', title: 'Your realm' },
  { id: 'defense', title: 'Defense' },
  { id: 'people', title: 'People and rivals' },
  { id: 'map', title: 'The map' },
  { id: 'goals', title: 'Goals' },
  { id: 'dynasties', title: 'Dynasties' },
  { id: 'boons', title: 'Boons and Relics' },
  { id: 'ashen', title: 'The Ashen Host' },
  { id: 'sea', title: 'The sea' },
  { id: 'crown', title: 'The Crown of Ages' },
  { id: 'challenges', title: 'Challenges' },
  { id: 'options', title: 'Options' }, // Phase 14: Play your way
];
const bannerOf = (kind) => BANNERS.filter((b) => b.unlock.kind === kind);

const rally = POWERS.rally;
const { charge, eye, riders } = RIVAL_MOVES;
const fs = POWERS.firestorm;
const bul = POWERS.bulwark;
const mar = POWERS.march;
const levy = POWERS.levy;
const edge = DIFFICULTY.winAtLabelEdge;

/** @type {Array<{ id, group, title, icon, lines: string[], numbers: Array<[string, string, string?]>, seen: (state) => boolean }>} */
// who adds Bounty Board slots: a Legacy node or an Edict that sets more than the base (the row said 3 while the board held 4 or 5, PLAN-PHASE17 17J)
const slotSources = [
  ...LEGACY_BRANCHES.flatMap((b) => b.nodes).filter((n) => n.mods && n.mods.bountySlotsAdd > 0).map((n) => `the ${n.name}`),
  ...EDICT_LIST.filter((e) => e.mods && e.mods.bountySlots > BOUNTIES.slots).map((e) => e.name),
];

export const CODEX_TOPICS = [
  // --- Battles ---
  { id: 'sending', group: 'battles', title: 'Sending troops', icon: 'swords', seen: () => true,
    lines: ['Drag from one of your settlements to another to send troops. The arrow turns green when they will take it, red when they will not.',
      'Squads that meet on the road fight there; what arrives attacks the garrison. Take the enemy keep to win the battle.',
      'A squad that arrives alone often just feeds a garrison: select several of your settlements and send them together.',
      'Ctrl-drag (a long press on touch) sets up a supply line that keeps sending on its own.'],
    numbers: [['Send sizes', BATTLE.sendFractions.map(pct).join(' · ')], ['Supply line', `${pct(SUPPLY.fraction)} every ${secs(SUPPLY.intervalSec)}`]] },
  { id: 'odds', group: 'battles', title: 'Choosing a fight', icon: 'eye', seen: () => true, // PLAN-PHASE18 18F
    lines: ['A region’s card weighs your Power against its Strength: Easy, Fair, Hard or Deadly, and your chance to win in words. A region far weaker than your army surrenders: accept, and it is yours without a battle, or fight for more crowns. After two the others wait until you win a battle. Capitals, Bandit Holds and the Dragon must be beaten first, and against a great army they gather more troops.',
      'Scout a region to see its settlements, how its defenders fight and what to strike first. Sabotage then thins its garrisons, and what its settlements can hold.',
      'The Free Folk never open an attack. Past the first villages around your home their keep answers once: take a settlement, and half its men march out to win it back. Hold it, or storm the keep while they are away.',
      'A region that beat you also says how often the same attack would win. That is far less than its chance, until your army is clearly stronger.'],
    numbers: [['Easy', `${pct(edge.Easy)} or more to win`], ['Fair', `${pct(edge.Fair)} to ${pct(edge.Easy)}`], ['Hard', `${pct(edge.Hard)} to ${pct(edge.Fair)}`], ['Deadly', `under ${pct(edge.Hard)}`],
      ['Sabotage', `−${pct(INTEL.sabotage.step)} garrisons, ${INTEL.sabotage.maxLevel} times at most`]] },
  { id: 'moves', group: 'battles', title: 'The rivals’ own moves', icon: 'horn', seen: (s) => later(s) || seenHint(s, 'X1', 'X2', 'X3') || met(s).some((f) => f >= 2), // PLAN-PHASE25 25C
    lines: ['The Crimson Legion charges. A horn sounds, and its men march at once from everywhere on one settlement of yours, never your War Camp. Send men there, or strike the walls they leave empty.',
      'The Violet Covenant has an Eye. Where it rests, walls hold far more, and everywhere else a little less. It turns to your largest march: lead it away, then strike where it is not. Take the settlement under it, and it is blind for a while.',
      'The Amber Horde rides. A few fast Riders from each of its settlements go for your weakest ones. Leave a few men at home.'],
    numbers: [['The Charge: each sends', `${pct(charge.share)}, the keep ${pct(charge.keepShare)}`], ['From the horn to the march', secs(charge.warnSec)], ['Walls under the Eye', `×${eye.def}`], ['All their others', `×${eye.away}`], ['Riders: each sends', pct(riders.share)], ['Riders’ speed', `×${riders.speed}`]] },
  { id: 'rally', group: 'battles', title: 'Rally', icon: 'horn', seen: (s) => won(s) || seenHint(s, 'B4'),
    lines: ['Rally sends troops from every settlement you hold to one target at once.', 'Use it to land one big blow where a trickle would be beaten piecemeal.'],
    numbers: [['Each site sends', pct(rally.share)], ['More with every level, up to', pct(rally.shareMost)], ['Cooldown', secs(rally.cooldown)]] },
  { id: 'powers', group: 'battles', title: 'Battle powers', icon: 'flame', seen: (s) => later(s) || Object.keys(o(s.upgrades)).some((k) => k !== 'rally' && (s.upgrades[k] | 0) > 0) || seenHint(s, 'P1'),
    lines: ['Powers are bought in the War Council and recharge during a battle. They decide most battles: use each as soon as it is ready.', `Each level brings a power back sooner, down to ${pct(POWERS.cooldownFloor)} of its first wait (level ${floorLevel()}). From there on it grows stronger instead.`, 'Firestorm burns a spot after a short delay, Bulwark hardens a settlement, March speeds your squads and Levy adds troops everywhere.'],
    numbers: [['Firestorm', `${fs.damage} damage, ${secs(fs.cooldown)}`], ['Bulwark', `×${bul.mult} defence for ${secs(bul.duration)}`], ['March', `×${mar.mult} speed for ${secs(mar.duration)}`], ['Levy', `+${levy.troops} troops a site, ${secs(levy.cooldown)}`]] },
  { id: 'crowns', group: 'battles', title: 'Crowns', icon: 'crown', seen: (s) => won(s),
    lines: [`Every battle has ${CROWN_KEYS.length} crowns: Victory for winning, Swift for winning inside the par time, Unbroken for never losing a settlement you started with.`,
      'Each crown adds to the bounty, and crowns earn Renown.'],
    numbers: [['Bounty per crown', `+${pct(BOUNTY_FRACTION_PER_CROWN)}`], ['First regions’ par', mmss(PAR.bands[0].parSec)], ['Capital par', mmss(PAR.capitalSec)]] },

  // --- Your realm ---
  { id: 'income', group: 'realm', title: 'Gold and income', icon: 'coin', seen: () => true,
    lines: ['Every region you hold pays gold every second, deeper regions more. Your treasury keeps earning while you are away, up to a cap.',
      'Conquering a region also pays a one-off bounty. A battle won against worse odds pays more: the odds the region’s card showed when you attacked.',
      'Where a region is no match for you any more, its card lets you lead a smaller army: a fair fight, a longer one, and paid as one.'],
    numbers: [['Away cap', `${ECONOMY.offlineCapHours} h, more with Treasury upgrades`], ['Capitals pay', `×${ECONOMY.capitalIncomeMult}`], ['Bounty', `${ECONOMY.bountySeconds} s of your whole realm’s income`],
      ['Against worse odds', Object.entries(ECONOMY.oddsBounty).map(([label, x]) => `${label} ×${x}`).join(' · ')]] },
  { id: 'council', group: 'realm', title: 'The War Council', icon: 'castle', seen: (s) => later(s) || seenHint(s, 'M1') || Object.keys(o(s.upgrades)).length > 1,
    lines: ['The War Council sells upgrades for gold: stronger armies, a bigger War Camp, powers and a deeper treasury.', 'The card marked Best value, in the Army or Powers tab, raises your army power the most for its price.',
      `Buy Max puts all your gold into one card. Opened with gold for ${BUY_ALL.from} upgrades or more, or for ${BUY_ALL.fromAway} after an absence, the War Council also offers Buy all: the cheapest upgrades first, from every tab.`,
      'When something you buy or choose makes a frontier region easier, its label shows a green ▲ for a while: a War Council level, a Work, a General trained or healed, a mercenary hired, a Legacy or a Boon.'],
    numbers: [] },
  { id: 'prosperity', group: 'realm', title: 'Prosperity and Festivals', icon: 'wheat', seen: (s) => later(s) || anyLevel(s.prosperity) || owned(s) > 2,
    lines: ['A region you hold grows over time: fields, then cottages and a windmill, then paved roads and a market. Each level raises its income.',
      'A Festival, paid in Renown, raises a region’s Prosperity at once.'],
    numbers: (s) => [['Levels', PROSPERITY.labels.filter(Boolean).join(' · ')], ['Grows after', PROSPERITY.thresholdsMs.map((ms) => span(ms / edictMods(s).prosperityRateMult)).join(' · ')], ['Income per level', `+${pct(PROSPERITY.incomeBonusPerLevel)}`]] },
  { id: 'works', group: 'realm', title: 'Region Works', icon: 'pick', seen: (s) => later(s) || anyKeys(s.works) || seenHint(s, 'M3'),
    lines: ['Works are buildings in a region you hold. Most help battles in the regions next to it; a Market raises its own region’s income.', 'More slots open as the region prospers; a Work can be upgraded or pulled down for part of its price.'],
    numbers: [['Kinds', list(WORK_TYPES.map(nameOf))], ['Levels', String(WORKS.maxLevel)], ['Refund', pct(WORKS.demolishRefund)]] },
  { id: 'chronicle', group: 'realm', title: 'The Chronicle', icon: 'scroll', seen: (s) => won(s) || later(s), // PLAN-PHASE20 20A
    lines: ['The Realm panel keeps the story of your realm, year by year: the first conquest, fallen capitals, victories without a loss.',
      `“${CHRONICLE.replay.button}” plays every conquest and loss on the map, from the first day to today. “${CHRONICLE.save.button}” makes a picture of your continent to keep.`],
    numbers: [['A year', hours(CHRONICLE.dayMs)], [CHRONICLE.replay.button, `after ${CHRONICLE.replay.minConquests} conquests`]] },

  // --- Defense ---
  { id: 'raids', group: 'defense', title: 'Raids', icon: 'flag', seen: raids,
    lines: ['Rivals who border you send war bands against your regions. A raid is announced before it arrives, with a Go button to meet it.',
      'Aggressive rivals raid often, defensive ones seldom; a region just raided is left alone for a while.'],
    numbers: [['Warning', secs(FRONTIER.telegraphSec)], ['A region rests', mins(FRONTIER.regionCooldownSec)], ['Battles at once', `${FRONTIER.maxBattles} (${FRONTIER.maxDefenses} defenses)`]] },
  { id: 'defense', group: 'defense', title: 'Defense battles', icon: 'shield', seen: raids,
    lines: ['In a defense the war band attacks your settlements and you hold out until the siege timer runs down. Hold your keep and the raid fails.',
      'Beating a raid pays a share of a bounty and earns Renown.'],
    numbers: [['Siege timer', `${secs(FRONTIER.siegeSecByTier[0])} to ${secs(FRONTIER.siegeSecByTier[FRONTIER.siegeSecByTier.length - 1])}`], ['Reward', `${pct(FRONTIER.reward.bountyShare)} of a bounty`], ['Renown', `+${RENOWN.earn.defenseWon}`]] },
  { id: 'occupation', group: 'defense', title: 'Occupation', icon: 'lock', seen: (s) => later(s) || anyKeys(s.occupation) || (o(fr(s).stats).defensesLost | 0) > 0,
    lines: ['A raid you lose leaves the region occupied: it stops paying and its border is drawn hatched in the occupier’s colour.', 'Attack it to take it back; a retake pays and earns Renown.'],
    numbers: [['Retake Renown', `+${RENOWN.earn.retake}`], ['Militia after a retake', pct(FRONTIER.retakeMilitiaFill)]] },
  { id: 'forts', group: 'defense', title: 'Fortifications', icon: 'tower', seen: (s) => later(s) || anyKeys(s.forts) || seenHint(s, 'F4'),
    lines: ['Fortifications are built in a region you hold and fight only when it is raided.', 'Arrow Towers shoot, Walls harden the keep and the forts, a Militia Hall grows the garrison and a Beacon gives more warning.'],
    numbers: [['Kinds', list(FORT_TYPES.map((t) => (FORTS.copy && FORTS.copy.names && FORTS.copy.names[t]) || nameOf(t)))], ['Slots', `${FORTS.slots.base}, more with Prosperity`], ['Walls', `×${FORTS.effects.walls.defMult[0]} defence`]] },
  { id: 'militia', group: 'defense', title: 'Militia', icon: 'shield', seen: (s) => anyKeys(s.militia) || raids(s),
    lines: ['Each region you hold keeps a militia that stands in its settlements when it is raided.', 'Losses refill slowly; Muster (Renown) fills a militia at once.'],
    numbers: [['Keep militia', String(FRONTIER.militia.perType.keep)], ['Refills over', mins(FRONTIER.militia.refillMs / 1000)], ['Muster', `${RENOWN.cost.muster} Renown`]] },
  { id: 'steward', group: 'defense', title: 'The Steward', icon: 'gear', seen: raids,
    lines: ['A battle you do not watch is led by a Steward: your General if one is posted there, else a militia captain. They win less often than you would.', 'A better General does better; you can always jump in and take over.'],
    numbers: [] },

  // --- People and rivals ---
  { id: 'generals', group: 'people', title: 'Generals and abilities', icon: 'star', seen: (s) => won(s) || roster(s).length > 1,
    lines: ['Generals lead your battles. Each has a passive bonus, a battle ability you trigger yourself and skills picked as it levels.',
      'They gain experience from every battle; a General who loses or retreats is wounded for a while. The others learn from your best: nobody is more than two levels behind.',
      `Topple a rival's capital and its leader joins you. They know their own people: with them in command your troops have ${pct(GENERALS.knows.attack)} more attack when you attack that rival.`],
    numbers: [['Top level', String(GENERALS.maxLevel)], ['XP to next level', `${GENERALS.xpPerLevel} × level`], ['Wounded for', mins(GENERALS.woundMs / 1000)]] },
  { id: 'renown', group: 'people', title: 'Renown', icon: 'laurel', seen: renownEarned,
    lines: ['Renown is earned by deeds: crowns, defenses held, retakes and capitals. Now and then a merchant sells a little.', 'Spend it on Festivals, training and hiring Generals, Musters and rerolls.'],
    numbers: [['Per crown', `+${RENOWN.earn.crown}`], ['Per capital', `+${RENOWN.earn.capital}`], ['A mercenary', `${RENOWN.cost.mercenary} Renown`]] },
  { id: 'rivals', group: 'people', title: 'Rival leaders', icon: 'pennant', seen: (s) => later(s) || met(s).some((f) => f > 1),
    lines: ['Each rival faction has a leader with a temper of their own: some raid early and hard, some wait behind their walls.', 'Their capital holds their keep; take it and the faction loses heart.'],
    numbers: [] },
  { id: 'grudges', group: 'people', title: 'Grudges and Vendettas', icon: 'skull', seen: (s) => later(s) || met(s).some((f) => f > 1) && (Object.keys(o(s.grudges)).some((k) => /^\d+$/.test(k)) || owned(s) > 3),
    lines: ['Every region you take from a rival fills their Grudge. A full Grudge becomes a Vendetta: a big war band led by a Champion.', 'Beat it for a Trophy that strengthens you against that rival.'],
    numbers: [['Region taken', `+${GRUDGES.gains.region}`], ['Capital taken', `+${GRUDGES.gains.capital}`], ['Vendetta at', String(GRUDGES.max)], ['Trophy', `+${pct(GRUDGES.vendetta.trophyAtk)} attack`]] },
  // --- The map ---
  { id: 'perks', group: 'map', title: 'Region perks', icon: 'wheat', seen: () => true, // PLAN-PHASE19 19H
    lines: ['Every region has a perk: yours for as long as you hold the region, and perks of the same kind add up.',
      'Its sign stands on the region’s label before you attack, and beside its name in the Regions list. A rival’s capital holds a Throne instead.'],
    numbers: perkRows() },
  { id: 'regionTypes', group: 'map', title: 'Region types', icon: 'map', seen: (s) => later(s) || seenHint(s, 'V1') || owned(s) > 3,
    lines: ['Some regions are special: a Gold Mine pays more, a Monastery grants Renown and scouts its neighbours, a Bandit Hold fights harder and pays well, Ruins hide an ancient tower.',
      'One region may be a Dragon’s Lair: optional, dangerous and rich.'],
    numbers: [['Types', list(REGION_TYPES.map((t) => (FEATURES.copy.typeNames && FEATURES.copy.typeNames[t]) || nameOf(t)))], ['Dragon', `${FEATURES.dragon.hp} hp, breath every ${secs(FEATURES.dragon.breathSec)}`]] },
  { id: 'twists', group: 'map', title: 'Battle twists', icon: 'sun', seen: (s) => later(s) || seenHint(s, 'V1', 'V2', 'V3') || owned(s) > 3,
    lines: ['A twist changes how a battle plays: Night shortens tower range, a Blizzard slows everyone, Holy Ground forbids powers, a Siege shuts the keep behind a Gate, a Raid asks you to hold shrines.',
      'The twist shows on the region’s label before you attack.'],
    numbers: [['Twists', list(TWISTS.map((t) => (FEATURES.copy.twistNames && FEATURES.copy.twistNames[t]) || nameOf(t)))], ['Blizzard speed', pct(FEATURES.blizzard.speed)], ['Night tower range', pct(FEATURES.night.towerRange)]] },
  { id: 'unrest', group: 'map', title: 'Unrest', icon: 'flag', seen: (s) => later(s) || !!o(s.unrest).toasted || anyKeys(o(s.unrest).thin), // PLAN-PHASE11b
    lines: ['When nothing on your frontier reads Easy or Fair for a while, the weakest region there falls into Unrest: its garrisons thin minute by minute until it reads Easy or Fair, and you are told.',
      'It stays that thin until you attack it, or another region reads Easy or Fair; then it slowly recovers. Its label and its chance of winning count the thinning. There is no Unrest in a challenge.'],
    numbers: [['Starts after', secs(UNREST.idleSec)], ['Thins', `${pct(UNREST.perMin)} a minute, at most ${pct(UNREST.max)}`], ['Recovers', `${pct(UNREST.recoverPerMin)} a minute`]] },
  { id: 'worldEvents', group: 'map', title: 'World events', icon: 'envelope', seen: evAny,
    lines: ['Now and then something happens in the world: a merchant caravan, a plague among your rivals, a duel, deserters, a rich harvest.',
      'Most are offers: answer in time or they pass. The envelope by the HUD reopens a closed one.'],
    numbers: [['Kinds', list(Object.keys(EVENTS.weights).map((k) => EVENTS.copy.titles[k] || nameOf(k)))], ['Time to answer', secs(EVENTS.offerSec)], ['About every', mins(EVENTS.meanSec)]] },

  // --- Goals ---
  { id: 'bounties', group: 'goals', title: 'The Bounty Board', icon: 'bounty', seen: (s) => later(s) || !!o(s.bounties).unlocked,
    lines: ['The Bounty Board, at the top of the Regions list, offers contracts: win without powers, take a typed region, hold a defense unbroken.', 'A gold dot on a region’s label says that a win there fulfils a contract; its card says which, and what it pays.',
      'A fulfilled contract pays gold and often Renown; one you dislike can be rerolled, and one that can no longer be done makes room for another by itself.'],
    numbers: [['Contracts', `${BOUNTIES.slots}, more with ${slotSources.join(' or ')}`], ['Free reroll every', mins(BOUNTIES.freeRerollSec)], ['Reroll', `${BOUNTIES.rerollRenown} Renown`]] },
  { id: 'streak', group: 'goals', title: 'The Conquest Streak', icon: 'flame', seen: (s) => (o(s.streak).count | 0) >= STREAK.hideBelow || (o(s.stats).battlesWon | 0) >= 2,
    lines: ['Conquests in quick succession build a streak that raises your bounties. The flame by the HUD drains while you wait.', 'Losing or retreating from an attack breaks it.'],
    numbers: [['Window', mins(STREAK.windowSec)], ['Best bonus', `×${Math.max(...STREAK.mult)}`]] },
  { id: 'deeds', group: 'goals', title: 'Deeds', icon: 'trophy', seen: (s) => won(s),
    lines: ['Deeds are lifetime feats with bronze, silver and gold tiers. Each tier grants a small bonus that lasts across dynasties.', 'Their progress is in the Realm panel.'],
    numbers: [['Deeds', String(DEEDS.length)], ['Tiers', DEED_TIERS.map(cap).join(' · ')]] },

  // --- Dynasties ---
  { id: 'founding', group: 'dynasties', title: 'Founding a dynasty', icon: 'crown', seen: (s) => later(s) || seenHint(s, 'M4') || owned(s) >= 8,
    lines: ['When the whole continent is yours you can found a dynasty: a new, tougher continent, with your Generals, stars and Legacy carried over.', `Each founding adds stars: ${DYNASTY.starBase + 1} after Dynasty I, ${DYNASTY.starBase + 2} after Dynasty II, one more each time. Stars raise income and bounties for good.`],
    numbers: [] },
  { id: 'edicts', group: 'dynasties', title: 'Edicts', icon: 'scroll', seen: later,
    lines: ['Each new dynasty is founded under an Edict, a rule for that whole continent with a gain and a price.', 'The founding ceremony offers a few to choose from.'],
    numbers: [['Edicts', list(EDICT_LIST.map((e) => e.name))]] },
  { id: 'legacy', group: 'dynasties', title: 'Legacy', icon: 'tree', seen: later,
    lines: ['Founding a dynasty earns Legacy points to spend on a tree of lasting upgrades, at the ceremony or later in the Realm panel.'],
    numbers: [['Branches', list(LEGACY_BRANCHES.map((b) => b.name || nameOf(b.id)))]] },
  { id: 'challenges', group: 'dynasties', title: 'Challenges', icon: 'skull', seen: later,
    lines: ['Challenges make a dynasty harder in exchange for more Legacy at the next founding. They cannot be removed until then.'],
    numbers: [['Challenges', list(CHALLENGE_LIST.map((c) => c.name))], ['Legacy bonus', `+${pct(CHALLENGES.legacyBonus)}`]] },
  { id: 'quick', group: 'dynasties', title: 'Quick Conquest', icon: 'speed', seen: (s) => later(s) && (!!o(o(gens(s).legacy).nodes).quickConquest || seenHint(s, 'D2')), // (the node's id: it read `quick`, which no save has)
    lines: ['With the Quick Conquest Legacy, your commander can take an easy region on their own: no battle to fight, a smaller bounty.', 'Capitals, Bandit Holds and the Dragon still need you.'],
    numbers: [['For regions labelled', QUICK.label], ['Bounty', pct(QUICK.bountyShare)]] },

  // --- Boons and Relics ---
  { id: 'boons', group: 'boons', title: 'Boons', icon: 'boonCard', seen: (s) => later(s) || (Array.isArray(boons2(s).owned) && boons2(s).owned.length > 0) || !!boons2(s).pending,
    lines: ['Win a battle whose odds were Fair or worse, or any battle for a capital or a region with a special sign, and you pick one of three Boons. They last the whole dynasty and stack. A capital and the Dragon bring Rare ones or better.', 'Rarer Boons are stronger; a cursed one has a price. A pick can be left for later from the HUD chip. From Ascension 5 on (Lean Fortunes) only Hard and Deadly wins bring one.'],
    numbers: [['Choices', String(BOONS.choices)], ['In the pool', String(BOON_LIST.length)], ['Rarity', Object.entries(BOONS.rarityWeights).map(([k, v]) => `${cap(k)} ${pct(v)}`).join(' · ')], ['Reroll', `${BOONS.rerollRenown} Renown`]] },
  { id: 'duos', group: 'boons', title: 'Duos', icon: 'duoLink', seen: (s) => later(s) || (Array.isArray(boons2(s).owned) && boons2(s).owned.length >= 3),
    lines: ['Two Boons that belong together make a Duo: owning both unlocks a third effect at no cost.'],
    numbers: [['Duos', String(DUO_LIST.length)]] },
  { id: 'relics', group: 'boons', title: 'Relics', icon: 'chest', seen: relicSeen,
    lines: ['A glinting chest by a keep marks a region holding a Relic. Conquer it to claim the Relic for this dynasty.'],
    numbers: [['Per continent', String(RELICS.perContinent)], ['Relics in all', String(RELIC_LIST.length)]] },
  { id: 'reliquary', group: 'boons', title: 'The Reliquary', icon: 'chest', seen: (s) => relicsFound(s) > 0,
    lines: ['Every Relic you have ever found is kept in the Reliquary, in the Realm panel. Filling it takes several dynasties.'],
    numbers: [['Slots', String(RELIC_LIST.length)]] },

  // --- The Ashen Host ---
  { id: 'ashen', group: 'ashen', title: 'The Ashen Host', icon: 'skullCrown', seen: (s) => metEver(s, ASHEN.factionId),
    lines: ['The Ashen Host is a rival of the dead. Troops you lose at their settlements rise and join them.',
      'Their capital, the Barrow Keep, raises its dead on a timer. Fire burns the dead before they can rise.'],
    numbers: (s, late) => [['Your losses that rise', pct(late.fallenShare)], ['Barrow Keep rises every', secs(late.risingSec)], ['Burning ground', secs(ASHEN.fallen.burnSec)]] },
  // --- The sea (Phase 12) ---
  { id: 'archipelago', group: 'sea', title: 'Archipelagos', icon: 'ford', seen: (s) => !!s.archipelago || metEver(s, SEA.factionId),
    lines: [`From Dynasty ${['', 'I', 'II', 'III', 'IV', 'V', 'VI'][ARCHIPELAGO.fromDynasty] || ARCHIPELAGO.fromDynasty} the House also sails to archipelagos, islands joined by fords: the pale sandbars across the straits. The first comes for certain, later ones by chance.`,
      'Fords are slow to cross. Every island has one or two harbours, and a region on the coast gets a harbour site in its battles.'],
    numbers: [['Chance per founding, after the first', `1 in ${ARCHIPELAGO.chanceOneIn}`], ['Islands', `${ARCHIPELAGO.islands[0]} to ${ARCHIPELAGO.islands[1]}`], ['Ford march cost', `×${FORD.marchMult}`]] },
  { id: 'seaLanes', group: 'sea', title: 'Sea lanes', icon: 'seaLane', seen: (s) => !!s.archipelago || metEver(s, SEA.factionId),
    lines: ['Hold two harbours and your troops sail between them by sea lane: the dotted arc along the coast. It is fast, but towers on the coast shoot at the boats.',
      'Take an enemy harbour to cut their lanes.'],
    numbers: (s, late) => [['Lane march cost', `×${+late.laneCost.toFixed(2)}`]] },
  { id: 'seaKings', group: 'sea', title: 'The Sea Kings', icon: 'trident', seen: (s) => metEver(s, SEA.factionId),
    lines: ['The Sea Kings hold their land lightly and strike from the sea: their raids can land on any coast of yours, so fortify your harbours.',
      'In battle their longships sail between any two coastal settlements they hold. Take their harbours to cut them off.',
      'Their capital, the Tide Fortress, floods the fords around it on a timer. A rising ring of water warns you first: get off the sandbars.'],
    numbers: (s, late) => [['The Tide, every', secs(late.tideSec)], ['Floods for', secs(TIDE.floodSec)], ['Warning', secs(TIDE.telegraphSec)], ['Squads caught lose', pct(TIDE.loss)]] },
  { id: 'admiral', group: 'sea', title: 'The Admiral', icon: 'admiral', seen: (s) => roster(s).some((g) => g && g.kind === 'admiral'),
    lines: ['Topple the Tide Fortress to recruit the Admiral, a swift General. Your squads sailing sea lanes take no tower fire under the Admiral.',
      'Broadside: for a few seconds every coastal enemy settlement loses troops each second, on any continent.',
      'Far from the sea the Admiral can do nothing, so battles there go to another free General first.'],
    numbers: [['Broadside lasts', secs(BROADSIDE.duration)], ['Troops lost a second', pct(BROADSIDE.perSec)]] },
  // --- The Crown of Ages (Phase 13) ---
  { id: 'crownOfAges', group: 'crown', title: 'The Crown of Ages', icon: 'crownChains', seen: (s) => dynastyLevel(s) >= CROWN.fromDynasty || crowned(s) || !!s.crownOfAges,
    lines: [`From the founding of Dynasty ${roman(CROWN.fromDynasty)} the ceremony offers a final choice: seek the Crown of Ages. It is optional: you can keep founding ordinary dynasties.`,
      'The final continent holds every rival kind, and the Usurper at its heart. His capital, the Throne of Ages, is the last battle: a Gate held by three Champions, then he borrows each rival’s weapon in turn, then takes the field himself.',
      `His keep is warded until he has borrowed ${THRONE.wardBorrows} weapons: until then it holds at ${pct(THRONE.fieldAt)} of its garrison, however many troops you send.`,
      'Topple the Throne to see the ending and unlock Ascension.'],
    numbers: (s, late) => [['Regions', `about ${CROWN.regionCount}`], ['Champions at the Gate', String(THRONE.champions.length)], ['Gate, per Champion standing', `+${pct(THRONE.championGateDef)} defence`],
      ['He borrows a weapon every', secs(late.borrowSec)], ['Warning before each', secs(THRONE.borrow.telegraphSec)], ['The Plague', `${pctDown(THRONE.borrow.plagueDefMult)} defence for ${secs(THRONE.borrow.plagueSec)}`],
      ['He takes the field below', `${pct(THRONE.fieldAt)} of the keep`]] },
  { id: 'ascension', group: 'crown', title: 'Ascension', icon: 'ascension', seen: (s) => crowned(s),
    lines: ['After the ending, every founding may choose an Ascension level, up to one above the highest you have cleared. Each level adds one lasting modifier to all the levels below it.',
      'Clear a level by completing that dynasty. Each level cleared adds Legacy points and a crown pip on your realm banner.'],
    numbers: [['Levels', String(ASCENSION.maxLevel)], ['Legacy per level', `+${pct(ASCENSION.legacyPerLevel)}`],
      ...ASCENSION.ladder.map((l) => [`Level ${l.level}`, l.name])] },
  // --- Challenges (Phase 9) ---
  { id: 'daily', group: 'challenges', title: 'The Daily', icon: 'sun', seen: challengesUnlocked,
    lines: ['Every day brings one challenge that everyone plays: the same small continent, Edict, Boons, General and goal. Play it from the title screen or Settings > Challenges.',
      'Your time is the score (crowns break a tie). Retry as often as you like: your best counts, and your first try is kept apart. It never touches your realm.',
      'Some things rest in a challenge: the Bounty Board, events and Unrest, new Boons, Prosperity with time, and pay while you are away.',
      'Past days can be played as practice. Copy your result to share it.'],
    numbers: [['Regions', `${CHALLENGE_MODE.minRegions} to ${CHALLENGE_MODE.maxRegions}`], ['Boons', list(DAILY.boonCount.map(String)).replace(' and ', ' or ')],
      ['Reward to your realm', `+${RECORD.rewardRenown} Renown, once a day`], ...bannerOf('streak').map((b) => [`${b.name} banner`, `a ${b.unlock.n}-day streak`])] },
  { id: 'scenarios', group: 'challenges', title: 'Scenarios', icon: 'castle', seen: challengesUnlocked,
    lines: ['Handcrafted challenges that each test one idea: a siege, a defense, the Dragon, the Ashen, several battles at once, and gold.',
      `Each earns up to ${SCENARIOS.starsEach} stars. The first ${SCENARIOS.alwaysOpen} are always open; the others open once you have met their system in your realm.`,
      `${SCENARIO_LIST.filter((s) => s.mods.incomeMult === 0).length} of them are pure battles: they pay no gold, so nothing can be bought there and your army fights as it stands.`],
    numbers: [['Scenarios', String(SCENARIO_LIST.length)], ['Stars', String(SCENARIO_LIST.length * SCENARIOS.starsEach)],
      ...bannerOf('stars').map((b) => [`${b.name} banner`, `all ${b.unlock.n} stars`])] },
  // --- Options (PLAN-PHASE14 §14B) ---
  { id: 'options', group: 'options', title: 'Options', icon: 'scroll', seen: () => true,
    lines: ['Settings has a Display section: colour-vision presets that repaint every faction for red-green or blue-yellow colour blindness, territory patterns so colour is never the only cue, three text sizes, a high-contrast mode, an Effects slider, and Light of the day: the map is golden in the evening and moonlit at night, by your own clock.',
      'Under Controls you can rebind every battle key (a key already in use swaps with the old one) and turn on Hold to confirm, so Retreat, Reset, a New Realm over your save and Demolish need a held press.',
      'Audio has separate Music, Effects and Voices levels, and the game falls silent while its tab is hidden. Options are kept on this device and apply at once.'],
    numbers: [['Colour presets', PALETTE_IDS.map((id) => PALETTES[id].short).join(' · ')], ['Faction colours apart', `CIEDE2000 ${PALETTE_BAR}+ for the chosen vision`],
      ['Text sizes', Object.values(TEXT_SIZES).map(pct).join(' · ')], ['Effects', EFFECTS_IDS.map((e) => e[0].toUpperCase() + e.slice(1)).join(' · ')], ['Hold to confirm', `${(HOLD_CONFIRM_MS / 1000).toFixed(1)} s`]] },
];

/** Which topic each panel's "?" opens. */
export const PANEL_TOPICS = {
  council: 'council', realm: 'prosperity', regions: 'bounties', generals: 'generals', settings: 'sending', boonDraft: 'boons',
  ceremony: 'founding', reliquary: 'reliquary', works: 'works', forts: 'forts', battle: 'sending', merchant: 'worldEvents', challenges: 'daily', options: 'options',
};

/**
 * The Codex as plain data for the UI kit: { groups: [{ id, title, topics: [{ id, title, icon, locked, lines, numbers }] }], unlocked, total }.
 * A locked topic carries no lines or numbers (no spoilers). `asked`: the topic a panel's "?" names, always open: the player stands in front of it (the "?" of
 * Generals answered "Not yet discovered" to whoever had not won a battle yet, the Bounty Board's to whoever had not conquered).
 */
export function codexData(state, asked = null) {
  let unlocked = 0;
  const late = lateRivals(state || {}); // a page whose numbers this realm changes (Ascension, Boons, Relics) builds them from it
  const groups = CODEX_GROUPS.map((g) => ({
    id: g.id, title: g.title,
    topics: CODEX_TOPICS.filter((t) => t.group === g.id).map((t) => {
      let open = false;
      try { open = t.id === asked || !!t.seen(state || {}); } catch { open = false; }
      if (open) unlocked += 1;
      return open ? { id: t.id, title: t.title, icon: t.icon, locked: false, lines: t.lines, numbers: typeof t.numbers === 'function' ? t.numbers(state, late) : t.numbers }
        : { id: t.id, title: t.title, icon: 'lock', locked: true, lines: [], numbers: [] };
    }),
  }));
  return { groups, unlocked, total: CODEX_TOPICS.length };
}
