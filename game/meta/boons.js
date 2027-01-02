// Boons (docs/PLAN-PHASE7.md §7A): after every conquest won in battle the player picks 1 of 3 Boons that change how they fight, for the
// rest of the dynasty. The draft is seeded (seed, dynasty, draws); one offer can wait as "pending" (a new one replaces it). The
// modifiers themselves live in the leaf meta/boonsState.js (`boonMods`, re-exported here) and are read by the meta and sim paths.
// Pure: no DOM, no Date.now, no Math.random, no storage.
import { BOON_LIST, DUO_LIST, BOONS, BOON_SOURCES } from '../config/boons.js';
import { ASHEN_FACTION } from '../config/ashen.js';
import { hash32 } from '../core/rng.js';
import { PLAYER_FACTION } from './state.js';
import {
  BOON_BY_ID, ensureBoons2, boonMods, boonSimStats, duosOf, fillBoonText,
} from './boonsState.js';
import { edictMods } from './edicts.js';
import { renownPoints, spendRenown, earnRenown } from './renownState.js';
import { rivalsInWorld } from './rivals.js';
import { incomePerSec } from './economy.js';

export { boonMods, boonSimStats, fillBoonText };

const PLAYER = 0;

/** `{ id, name, rarity, cursed, icon, text, frame }` for a Boon (text built from config numbers); null for an unknown id. */
export function boonInfo(id) {
  const b = BOON_BY_ID.get(id);
  if (!b) return null;
  return {
    id: b.id, name: b.name, rarity: b.rarity, cursed: b.cursed, icon: b.icon, text: fillBoonText(b.text, b.mods),
    frame: b.cursed ? BOONS.frames.cursed : BOONS.frames[b.rarity],
  };
}

/** Every Boon's info, in config order (a codex). */
export function allBoons() {
  return BOON_LIST.map((b) => boonInfo(b.id));
}

function duoText(d) {
  return { id: d.id, name: d.name, icon: d.icon, parts: d.parts.slice(), text: fillBoonText(d.text, d.mods) };
}

/** The Boons owned this dynasty, as boonInfo objects, in pick order. */
export function ownedBoons(state) {
  const b = state && state.boons2;
  return b && Array.isArray(b.owned) ? b.owned.map(boonInfo).filter(Boolean) : [];
}

/** Every Duo with its state: `{ id, name, icon, parts, text, active, have: [part ids owned] }`. */
export function duoInfo(state) {
  const owned = state && state.boons2 && Array.isArray(state.boons2.owned) ? state.boons2.owned : [];
  return DUO_LIST.map((d) => ({ ...duoText(d), active: d.parts.every((p) => owned.includes(p)), have: d.parts.filter((p) => owned.includes(p)) }));
}

/** The pending offer as `{ choices: boonInfo[], source, missed }`, or null. */
export function pendingBoons(state) {
  const p = state && state.boons2 && state.boons2.pending;
  if (!p || !Array.isArray(p.choices) || !p.choices.length) return null;
  return { choices: p.choices.map(boonInfo).filter(Boolean), source: p.source || 'battle', missed: !!p.missed };
}

function ownedCount(state) {
  let n = 0;
  for (const o of state.owner || []) if (o === PLAYER) n += 1;
  return n;
}

/**
 * True once drafts happen: from the win after the first conquest (BOONS.unlockOwned regions held, the Bounty Board's moment; never the
 * tutorial fight), and from the first win in any later dynasty. conquer() asks BEFORE the region flips.
 */
export function boonsUnlocked(state) {
  if (state && state.challenge) return false; // PLAN-PHASE9: a challenge's Boons are fixed by its spec (no drafts)
  return !!state && (((state.dynasty && state.dynasty.level) || 1) > 1 || ownedCount(state) >= BOONS.unlockOwned);
}

/**
 * Does a battle win over `region` draft (BOONS.draftLabels / draftTyped / draftCapitals)? `label`: the card's label at attack time
 * (BattleRun.labelAtAttack). Pure: the unlock is boonsUnlocked's.
 */
export function winDrafts(region, label, hardOnly = false) {
  if (!region) return false;
  if (hardOnly) return label === 'Hard' || label === 'Deadly'; // Lean Fortunes (PLAN-PHASE13 Ascension 5): only Hard or Deadly wins draft
  if (BOONS.draftCapitals && region.isCapital) return true;
  if (BOONS.draftTyped && region.type) return true;
  return BOONS.draftLabels.includes(label);
}

/** Can this Boon do anything on this continent, under this dynasty's rules? (config/boons.js `requires`) */
export function boonRelevant(state, world, b) {
  const req = b.requires;
  if (!req) return true;
  const em = edictMods(state);
  if (req === 'powers') return !em.noPowers;
  if (req === 'ability') return !em.forceCaptain && !em.noAbility;
  if (req === 'raids' || req === 'vendettas') { // in a first dynasty once the player has met one: a first draft led with a cure for Vendettas nobody had sworn (PLAN-PHASE25 25B)
    return em.raids !== false && (((state.dynasty && state.dynasty.level) || 1) > 1 || ((state.frontier && state.frontier.stats && state.frontier.stats[req]) || 0) > 0);
  }
  if (req === 'streak') return em.streak !== false; // Rearguard: not under Bounty Hunters
  if (req === 'quick') return !!em.quickConquest; // Cartographer: only once the Quick Conquest Legacy is bought
  if (!world || !Array.isArray(world.regions)) return true;
  const open = (r) => state.owner[r.id] !== PLAYER;
  if (req === 'ashen') return rivalsInWorld(world).includes(ASHEN_FACTION);
  if (req === 'archipelago') return !!world.archipelago; // PLAN-PHASE12: Navigator, Privateers, Harbour Chain
  if (req === 'night') return world.regions.some((r) => r.twist === 'night' && open(r));
  if (req === 'siege') return world.regions.some((r) => r.twist === 'siege' && open(r));
  if (req === 'dragon') return world.regions.some((r) => r.type === 'dragon' && open(r));
  return true;
}

/**
 * Whether winning this region in a battle begun under this label brings a Boon to choose: drafts are unlocked, the win counts, and there is one left to offer. conquer()
 * asks before the region flips, and the region card says it (PLAN-PHASE24 24F).
 */
export const winBringsBoon = (state, world, regionId, label) => boonsUnlocked(state) && winDrafts(world.regions[regionId], label, edictMods(state).boonHardOnly)
  && state.owner.some((o, id) => o !== PLAYER_FACTION && id !== regionId) // (they last one dynasty: after its last battle there is nothing left to use one on)
  && (!state.boons2 || poolOf(state, world, 'battle').length > 0);

/** ... and whether all it deals are Rare or better (a capital, the Dragon, while there are enough of them left), for the card. */
export const winBringsRare = (state, world, regionId, label) => winBringsBoon(state, world, regionId, label) && draftSourceOf(world.regions[regionId]) === 'capital'
  && poolOf({ ...state, owner: state.owner.map((o, id) => (id === regionId ? PLAYER_FACTION : o)) }, world, 'capital').every((x) => BOONS.champEyeWeights[x.rarity] > 0); // (as it is when they are dealt: without the last Dragon, Dragonbane is out)

const unit = (...parts) => hash32(...parts) / 4294967296;

/** What kind of draft a win over this region deals: a capital's and the Dragon's are Rare or better (PLAN-PHASE24 24J). */
export const draftSourceOf = (region) => (region && (region.isCapital || region.type === 'dragon') ? 'capital' : 'battle');

const weightsOf = (source) => (source === 'battle' ? BOONS.rarityWeights : BOONS.champEyeWeights);

/** What a draft can still deal: the Boons not owned that can do something here (a capital's and the Champion's eye: only the rarer ones while they fill the table). */
function poolOf(state, world, source) {
  const left = BOON_LIST.filter((x) => !state.boons2.owned.includes(x.id) && boonRelevant(state, world, x));
  const first = left.filter((x) => weightsOf(source)[x.rarity] > 0);
  return first.length >= BOONS.choices ? first : left;
}

/** Draws up to BOONS.choices Boons (no repeats, none owned, only relevant ones), seeded (seed, dynasty, draws). Advances `draws`. */
function draft(state, world, source) {
  const b = ensureBoons2(state);
  const seed = (state.seed >>> 0) || 0;
  const level = (state.dynasty && state.dynasty.level) || 1;
  const n = b.draws;
  const weights = weightsOf(source);
  const pool = poolOf(state, world, source);
  const out = [];
  for (let k = 0; k < BOONS.choices; k++) {
    const avail = pool.filter((x) => !out.includes(x.id));
    if (!avail.length) break;
    const rars = Object.keys(weights).filter((r) => weights[r] > 0 && avail.some((x) => x.rarity === r));
    let cands = avail;
    if (rars.length) {
      const total = rars.reduce((s, r) => s + weights[r], 0);
      let roll = unit(seed, 'boonRarity', level, n, k) * total;
      let pick = rars[rars.length - 1];
      for (const r of rars) { if (roll < weights[r]) { pick = r; break; } roll -= weights[r]; }
      cands = avail.filter((x) => x.rarity === pick);
    }
    const best = cands.map((x) => ({ id: x.id, h: hash32(seed, 'boon', level, n, k, x.id) })).sort((a, c) => a.h - c.h || (a.id < c.id ? -1 : 1))[0];
    out.push(best.id);
  }
  b.draws = n + 1;
  return out;
}

/**
 * A new draft (PLAN §7A): sets `state.boons2.pending` and returns the choices (boon ids), or null when nothing is left to offer.
 * `source`: 'battle' (conquer() calls it for a conquest won in battle once boonsUnlocked), 'capital' (the same over a capital or the Dragon) or 'champion'
 * (the Champion's eye); these two are Rare or better. A pending offer is replaced (pending.missed = true: the UI says "you missed a pick"), unless the game itself had kept it back
 * (holdOffer): that one is owed, and dealt once this one is taken (dealWaiting). MUTATES.
 */
export function offerBoons(state, world, source = 'battle') {
  const src = BOON_SOURCES.includes(source) ? source : 'battle';
  const b = ensureBoons2(state);
  const old = b.pending && b.pending.choices && b.pending.choices.length ? b.pending : null;
  const choices = draft(state, world, src);
  if (!choices.length) return null;
  b.pending = { choices, source: src };
  if (old && old.unseen) b.waiting = [...(b.waiting || []), old.source];
  else if (old) b.pending.missed = true;
  return choices.slice();
}

/** The game keeps the pending offer back for now (app/boons.js: one new system at a time), so the player has not seen it: a newer one must not cost it. MUTATES. */
export function holdOffer(state) {
  const p = state && state.boons2 && state.boons2.pending;
  if (p) p.unseen = true;
}

/** The player sees the pending offer, or has been told of it: from now on a newer one replaces it. MUTATES. */
export function offerSeen(state) {
  const p = state && state.boons2 && state.boons2.pending;
  if (p) delete p.unseen;
}

/** Nothing is on the table and an offer is owed (kept back, then overtaken by a newer one): deals it. Returns its choices, or null. MUTATES. */
export function dealWaiting(state, world) {
  const b = state && state.boons2;
  if (!b || b.pending || !Array.isArray(b.waiting) || !b.waiting.length) return null;
  const [src, ...rest] = b.waiting;
  if (rest.length) b.waiting = rest; else delete b.waiting;
  return offerBoons(state, world, src);
}

/** The Champion's eye: once per dynasty, after a Vendetta win, a Rare-or-better draft (frontier.defenseReward calls it). MUTATES. */
export function offerChampionEye(state, world) {
  const b = ensureBoons2(state);
  if (b.champEyeUsed || !boonsUnlocked(state)) return null;
  const choices = offerBoons(state, world, 'champion');
  if (choices) b.champEyeUsed = true;
  return choices;
}

/**
 * Takes a Boon from the pending offer. Returns `{ ok: true, boon: boonInfo, duo?: { id, name, icon, parts, text } }` (duo: a Duo this
 * pick completed, for the reveal), or `{ ok: false, reason: 'none'|'notOffered' }`. MUTATES.
 */
export function pickBoon(state, id) {
  const b = ensureBoons2(state);
  if (!b.pending || !Array.isArray(b.pending.choices)) return { ok: false, reason: 'none' };
  if (!b.pending.choices.includes(id) || !BOON_BY_ID.has(id) || b.owned.includes(id)) return { ok: false, reason: 'notOffered' };
  const before = new Set(duosOf(b.owned).map((d) => d.id));
  b.owned.push(id);
  b.pending = null;
  const out = { ok: true, boon: boonInfo(id) };
  const fresh = duosOf(b.owned).find((d) => !before.has(d.id));
  if (fresh) out.duo = duoText(fresh);
  return out;
}

/**
 * The reroll's price and whether it can be had now: `{ cost, can: true }` or `{ cost, can: false, reason: 'none'|'empty'|'renown' }`.
 * 'empty': every Boon that is left lies on the table already (it would take the Renown and deal the same cards).
 */
export function rerollBoonsInfo(state, world = null) {
  const cost = BOONS.rerollRenown;
  const p = state && state.boons2 && state.boons2.pending;
  if (!p || !p.choices || !p.choices.length) return { cost, can: false, reason: 'none' };
  if (poolOf(state, world, p.source).every((x) => p.choices.includes(x.id))) return { cost, can: false, reason: 'empty' };
  return renownPoints(state) >= cost ? { cost, can: true } : { cost, can: false, reason: 'renown' };
}

/**
 * Rerolls the pending offer for BOONS.rerollRenown Renown (same source: a Champion's-eye draft stays Rare or better). Returns
 * `{ ok: true, cost, choices }` or `{ ok: false, cost, reason: 'none'|'empty'|'renown' }`. `world` keeps irrelevant Boons out (an
 * addition to the contract's `rerollBoons(state)`; without it only the dynasty-rule requirements are checked). MUTATES.
 */
export function rerollBoons(state, world = null) {
  const b = ensureBoons2(state);
  const { cost, can, reason } = rerollBoonsInfo(state, world);
  if (!can) return { ok: false, cost, reason };
  const choices = draft(state, world, b.pending.source);
  spendRenown(state, cost);
  b.pending = { choices, source: b.pending.source };
  return { ok: true, cost, choices: choices.slice() };
}

/** Tithe (conquer calls it for every conquest that is not a retake): Renown every BOONS-configured number of conquests. MUTATES. */
export function titheOnConquest(state) {
  const m = boonMods(state);
  if (!(m.titheEvery > 0)) return 0;
  const b = ensureBoons2(state);
  b.conquests += 1;
  return b.conquests % m.titheEvery === 0 ? earnRenown(state, m.titheRenown, 'feature') : 0;
}

/**
 * The Boons' end-of-battle bookkeeping, for EVERY battle that ends (attack or defense, won, lost or retreated): Plunderers pay
 * plunderSec of income per settlement the player captured (battle.stats.captured), and Fortune Favours takes lossGoldShare of the
 * gold in hand after a loss or retreat. Returns `{ plunder, goldLost }` (both gold, 0 when nothing applied). MUTATES gold.
 */
export function boonBattleEnd(state, world, battle, result) {
  const m = boonMods(state);
  const out = { plunder: 0, goldLost: 0 };
  const captured = battle && battle.stats && Number.isFinite(battle.stats.captured) ? battle.stats.captured : 0;
  if (m.plunderSec > 0 && captured > 0) {
    out.plunder = m.plunderSec * incomePerSec(state, world) * captured;
    state.gold += out.plunder;
    if (state.stats) state.stats.goldEarned += out.plunder;
  }
  // Privateers (PLAN-PHASE12): each enemy harbour (a port site that was not the player's when the battle began) the player holds at the end
  const ports = m.privateerSec > 0 && battle && Array.isArray(battle.sites) && battle.arena && Array.isArray(battle.arena.sites)
    ? battle.sites.filter((s) => s.port && s.owner === PLAYER && battle.arena.sites[s.id] && battle.arena.sites[s.id].owner !== PLAYER).length : 0;
  if (ports > 0) {
    out.privateers = m.privateerSec * incomePerSec(state, world) * ports;
    state.gold += out.privateers;
    if (state.stats) state.stats.goldEarned += out.privateers;
  }
  if (m.lossGoldShare > 0 && result !== 'win') {
    out.goldLost = Math.max(0, state.gold) * m.lossGoldShare;
    state.gold -= out.goldLost;
  }
  return out;
}
