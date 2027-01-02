#!/usr/bin/env node
// Does any battle break a rule that must always hold? (PLAN-PHASE18 18B: the Dragon slain by an assault with Turncoats threw inside the
// tick; no test had met the two together.) Random realms (dynasties, Edicts, Challenges, Ascension, islands, the Crown), any Boons,
// Relics, Works and Generals, every kind of region, as an attack, a defense, a Vendetta or a Duel, at odds from hopeless to easy. The game's own
// bots play both sides, with random orders thrown in as taps would give them. After every tick:
//   nothing was thrown · every number is finite and no troops are below 0 · squads and assaults refer to each other · the player's
//   troops change only by what was counted (lost, bled, grown, gained) and kills by what the enemy lost · the end is told exactly once
// and in some battles: a copy taken out of a save plays on beside it and stays the same; a forecast changes nothing. A decided battle is
// then settled as the game does it (conquest, crowns, reward or occupation, Generals, Boons): nothing fails, the realm's numbers stay
// finite, and its save opens again as it was.
//
//   node tools/battleFuzz.mjs [--from=1] [--n=600] [--jobs=3] [--sec=240]     exit 1 with every broken rule and the number of its battle
//   node tools/battleFuzz.mjs --only=1234                                      one battle again, with what it was
//   node tools/battleFuzz.mjs --n=3000 --cover                                 and the few battles in which together everything came up that came up in any:
//                                                                              the list of game/tests/battle.fuzz.test.js
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRng, hash32 } from '../game/core/rng.js';
import { generateWorld } from '../game/world/generate.js';
import { archipelagoFor } from '../game/world/archipelago.js';
import { createGame, resetRegions, PLAYER_FACTION } from '../game/meta/state.js';
import { worldOptsFor } from '../game/meta/edicts.js';
import { rivalsFor, crownRivals } from '../game/meta/rivals.js';
import { attackableFrontier, playerBattleStats, enemyBattleStats, difficulty } from '../game/meta/progression.js';
import { attackArenaOpts, defenseRunFor, borderingRivals, raidDepth } from '../game/meta/frontier.js';
import { duelRunFor } from '../game/meta/events.js';
import { defeatsAt } from '../game/meta/intel.js';
import { recruitChampion, addMercenary, commanderStyle } from '../game/meta/generals.js';
import { GENERALS, CHAMPION_OF_FACTION } from '../game/config/generals.js';
import { BOON_LIST } from '../game/config/boons.js';
import { CROWN } from '../game/config/crown.js';
import { RELIC_LIST } from '../game/config/relics.js';
import { EDICT_LIST, CHALLENGE_LIST } from '../game/config/edicts.js';
import { UPGRADES } from '../game/meta/upgrades.js';
import { DYNASTY } from '../game/config/meta.js';
import { BATTLE, POWERS, TICK_SEC } from '../game/config/battle.js';
import { buildArena } from '../game/battle/arena.js';
import { createBattle, step, issue, previewSend } from '../game/battle/sim.js';
import { think } from '../game/battle/ai.js';
import { decide, decideDefense } from '../game/battle/bot.js';
import { stewardDecide } from '../game/battle/steward.js';
import { pausedCooldownTick } from '../game/battle/boons.js';
import { DEATH_THRESHOLD } from '../game/battle/casualties.js';
import { createBattleManager } from '../game/app/battles.js';
import { defeatTip } from '../game/app/defeatTip.js';
import { trackerOf, trackBattle } from '../game/meta/crowns.js';
import { serialize, deserialize } from '../game/meta/save.js';

const POWER_IDS = Object.keys(POWERS).filter((id) => POWERS[id] && typeof POWERS[id] === 'object');
const WORKS = ['barracks', 'stables', 'shrine', 'watchtower'];
const FORTS = ['walls', 'tower'];
const EPS = 1e-6;

// --- A realm and a battle in it -----------------------------------------------------------------------------------------------------

const worlds = new Map(); // a continent takes longer to make than its battle to fight: a few are kept
function continent(rng) {
  const level = rng.pick([1, 1, 2, 3, 3, 4, 5, 7, 8, 9]);
  const seed = rng.int(1, 12);
  const crownOfAges = level >= 7 ? rng.chance(0.4) : level >= CROWN.fromDynasty && seed % 3 === 0; // (no draw below 7: the seeds of battle.fuzz.test.js stay the battles they were)
  const archipelago = !crownOfAges && level >= 3 && archipelagoFor(seed, level);
  const meta = {
    dynasty: { level, stars: (level - 1) * DYNASTY.starBase + (level * (level - 1)) / 2 },
    crownOfAges, archipelago,
    rivals: crownOfAges ? crownRivals(seed) : rivalsFor(seed, level, { archipelago }),
    edict: { v: 1, id: level > 1 && rng.chance(0.4) ? rng.pick(EDICT_LIST).id : null, challenges: [], scoutsUsed: 0 },
  };
  const opts = worldOptsFor(meta);
  const key = JSON.stringify([seed, opts]);
  if (!worlds.has(key)) {
    if (worlds.size > 60) worlds.clear();
    worlds.set(key, generateWorld(seed, opts));
  }
  return { seed, meta, world: worlds.get(key) };
}

/** The regions from the player's start to `id`, nearest first, without `id` itself. */
function pathTo(world, state, id) {
  const from = new Map();
  const queue = world.regions.filter((r) => state.owner[r.id] === PLAYER_FACTION).map((r) => r.id);
  for (const r of queue) from.set(r, null);
  for (let i = 0; i < queue.length; i++) {
    if (queue[i] === id) break;
    for (const n of world.regions[queue[i]].neighbors) if (!from.has(n)) { from.set(n, queue[i]); queue.push(n); }
  }
  const out = [];
  for (let at = from.get(id); at != null; at = from.get(at)) out.unshift(at);
  return out;
}

const some = (rng, list, min, max) => rng.shuffle(list.slice()).slice(0, rng.int(min, max));

/** A set of ids: none, one, a few or most of them, about equally often. */
function hand(rng, ids) {
  const k = rng.pick([0, 1, rng.int(2, 6), rng.int(7, ids.length)]);
  return rng.shuffle(ids.slice()).slice(0, k);
}

/** Battle number `n`: a realm and a battle in it, or null when this draw has none (nothing to attack, no rival to come). */
export function drawBattle(n) {
  const rng = createRng(hash32('battle-fuzz', n));
  const { seed, meta, world } = continent(rng);
  const state = createGame(seed, world, 0);
  Object.assign(state, structuredClone(meta));
  resetRegions(state, world, 0);
  const harder = meta.dynasty.level > 1 && rng.chance(0.3) ? some(rng, CHALLENGE_LIST, 1, 2) : [];
  state.edict.challenges = CHALLENGE_LIST.filter((c) => harder.includes(c)).map((c) => c.id);
  state.ascension = rng.chance(0.3) ? rng.int(1, 10) : 0;
  state.boons2.owned = hand(rng, BOON_LIST.map((b) => b.id));
  state.relics.owned = hand(rng, RELIC_LIST.map((r) => r.id));
  if (rng.chance(0.3)) state.boons.dragonscale = true;
  state.stats.battlesWon = 1; // (no defeat is remembered before the first victory)

  const kind = rng.pick(['attack', 'attack', 'attack', 'attack', 'defense', 'defense', 'vendetta', 'duel']);
  const own = (id) => { state.owner[id] = PLAYER_FACTION; state.conqueredAt[id] = 0; };
  let target = null;
  if (kind === 'attack') {
    // half the time a region with something of its own; the plain ones are most of a continent
    const foes = world.regions.filter((r) => state.owner[r.id] !== PLAYER_FACTION);
    const special = foes.filter((r) => r.twist || r.type || r.isCapital || r.throne);
    const throne = foes.find((r) => r.throne);
    target = throne && rng.chance(0.35) ? throne : rng.pick(special.length && rng.chance(0.6) ? special : foes);
    for (const id of pathTo(world, state, target.id)) own(id);
  }
  for (let k = rng.int(0, Math.floor(world.regions.length * 0.6)); k > 0; k--) {
    const next = attackableFrontier(state, world).filter((id) => !target || id !== target.id);
    if (!next.length) break;
    own(rng.pick(next));
  }

  for (const id of Object.keys(CHAMPION_OF_FACTION)) if (rng.chance(0.5)) recruitChampion(state, Number(id));
  for (let k = rng.int(0, GENERALS.maxMercenaries); k > 0; k--) addMercenary(state);
  const best = rng.int(1, GENERALS.maxLevel);
  for (const g of state.generals.roster) {
    g.level = rng.int(Math.max(1, best - GENERALS.joinBelow), best); // (nobody is further behind: generalsState.js catchUp)
    g.skills = GENERALS.skillLevels.filter((l) => l <= g.level).map(() => rng.int(0, 1));
  }
  const commander = rng.chance(0.8) ? rng.pick(state.generals.roster) : null;

  if (rng.chance(0.4)) for (const r of world.regions) {
    if (state.owner[r.id] === PLAYER_FACTION && rng.chance(0.4)) state.works[r.id] = some(rng, WORKS, 1, 2).map((type) => ({ type, level: rng.int(1, 3) }));
  }

  // The strength: what makes this fight's odds anything from hopeless to easy
  const setArmy = (level) => {
    for (const [id, u] of Object.entries(UPGRADES)) if (!POWER_IDS.includes(id)) state.upgrades[id] = Math.min(level, u.max ?? Infinity);
  };
  for (const id of POWER_IDS) state.upgrades[id] = id === 'rally' || rng.chance(0.7) ? rng.int(1, 12) : 0;
  const opts = commander ? { commander } : {};

  let run;
  let ratio;
  let label;
  let power;
  if (kind === 'attack') {
    if (!attackableFrontier(state, world).includes(target.id)) return null;
    const wanted = Math.exp(rng.range(Math.log(0.5), Math.log(4)));
    let lo = 0;
    let hi = 160;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      setArmy(mid);
      if (difficulty(state, world, target.id, opts).ratio < wanted) lo = mid + 1; else hi = mid;
    }
    setArmy(lo);
    ({ ratio, label, power } = difficulty(state, world, target.id, opts));
    const player = playerBattleStats(state, world, target.id, opts);
    const enemy = enemyBattleStats(world, state, target.id);
    let arena;
    try { arena = buildArena(world, state.owner, target.id, player, enemy, attackArenaOpts(state, world, target.id)); } catch (err) { if (err.code) return null; throw err; }
    run = { kind, regionId: target.id, battle: createBattle(arena, player, enemy) };
  } else {
    setArmy(rng.int(0, 8 * meta.dynasty.level + 20));
    const pairs = borderingRivals(state, world).flatMap((r) => r.pairs.map((p) => ({ faction: r.faction, ...p })));
    if (!pairs.length) return null;
    const p = rng.pick(pairs);
    target = world.regions[p.to];
    ratio = null;
    const stats = playerBattleStats(state, world, p.to, opts);
    if (rng.chance(0.4)) state.forts[p.to] = some(rng, FORTS, 1, 2).map((type) => ({ type, level: rng.int(1, 2) }));
    try {
      if (kind === 'duel') run = duelRunFor(state, world, { id: 1, faction: p.faction, fromRegionId: p.from, regionId: p.to }, stats, { nowMs: 0 });
      else {
        const raid = { id: 1, faction: p.faction, fromRegionId: p.from, toRegionId: p.to, depth: raidDepth(state, world, p.to), first: rng.chance(0.1), mult: rng.range(0.4, 2.5) };
        if (kind === 'vendetta') raid.vendetta = { faction: p.faction, leader: 'Someone' };
        run = defenseRunFor(state, world, raid, stats, { nowMs: rng.int(0, 7200e3) });
      }
    } catch (err) { if (err.code) return null; throw err; }
  }
  return { ...meta, n, rng, state, world, run, kind, target, commander, ratio, label, power };
}

const natureOf = (r) => [r.twist, r.type, r.isCapital && 'capital', r.throne && 'throne'].filter(Boolean);

/** What battle `b` is, in one line. */
export function describe(b) {
  const { state, target } = b;
  return `#${b.n} ${b.kind} of region ${target.id} (tier ${target.tier}${natureOf(target).map((x) => `, ${x}`).join('')}), `
    + `seed ${state.seed} dynasty ${state.dynasty.level}${b.archipelago ? ' islands' : ''}${b.crownOfAges ? ' crown' : ''} ascension ${state.ascension}, enemy ${b.run.battle.enemy.personality}, `
    + `${b.ratio == null ? '' : `ratio ${b.ratio.toFixed(2)}, `}${b.commander ? `${b.commander.kind} ${b.commander.level}` : 'no General'}, edict ${state.edict.id || 'none'} [${state.edict.challenges}], `
    + `boons [${state.boons2.owned}], relics [${state.relics.owned}]`;
}

// --- The orders ------------------------------------------------------------------------------------------------------------------------

/** One order as a hurried hand would give it: any of the player's settlements at anything, often where something is going on, any power anywhere. */
function tap(rng, battle) {
  const owner = PLAYER_FACTION;
  const mine = battle.sites.filter((s) => s.owner === owner).map((s) => s.id);
  const hot = battle.sites.filter((s) => s.owner !== owner && s.assault && s.assault.owner !== owner); // two others fight for it
  const any = () => rng.pick(hot.length && rng.chance(0.5) ? hot : battle.sites).id;
  const froms = () => (mine.length ? rng.shuffle(mine.slice()).slice(0, rng.int(1, mine.length)) : [any()]);
  const what = rng.next();
  if (what < 0.5) return { type: 'send', owner, from: froms(), to: any(), fraction: rng.pick([0.25, 0.5, 0.75, 1]) };
  if (what < 0.6) return { type: 'supply', owner, from: froms(), to: any() };
  if (what < 0.65) return { type: 'unsupply', owner, from: froms() };
  if (what < 0.9) {
    const tile = rng.pick(battle.arena.tiles);
    const power = rng.pick(POWER_IDS);
    return { type: 'power', owner, power, target: power === 'firestorm' && rng.chance(0.7) ? { q: tile.q, r: tile.r } : any() };
  }
  if (what < 0.995) return { type: 'ability', owner, target: any() };
  return { type: 'retreat', owner };
}

/** The player of battle `b`: a function (battle, t, memo) → orders. */
function handOf(b, rng) {
  const defends = b.kind !== 'attack';
  const who = rng.pick(['bot', 'bot', 'steward', 'both', 'taps']);
  const style = b.commander ? commanderStyle(b.commander) : 'captain';
  const bot = who === 'steward' ? (battle, t, memo) => stewardDecide(battle, t, memo, style)
    : who === 'taps' ? () => []
      : defends ? decideDefense : decide;
  const every = who === 'both' || who === 'taps' ? rng.range(0.6, 4) : Infinity;
  const memo = rng.chance(0.3) ? { supply: rng.pick(['hub', 'overflow']) } : {};
  let next = every;
  return {
    who, memo,
    orders(battle, t) {
      const out = bot(battle, t, memo) || [];
      while (t >= next) { out.push(tap(rng, battle)); next += every * rng.range(0.3, 1.7); }
      return out;
    },
  };
}

// --- The rules -------------------------------------------------------------------------------------------------------------------------

const total = (battle, mine) => battle.sites.reduce((n, s) => n + ((s.owner === PLAYER_FACTION) === mine ? s.troops : 0), 0)
  + battle.squads.reduce((n, q) => n + ((q.owner === PLAYER_FACTION) === mine ? q.count : 0), 0);

/** Every number anywhere in the battle is finite, and nothing in it is more than plain JSON. */
function plain(x, path, bad) {
  if (typeof x === 'number') { if (!Number.isFinite(x)) bad(`${path} is ${x}`); return; }
  if (x === null || typeof x === 'string' || typeof x === 'boolean' || x === undefined) return;
  if (typeof x !== 'object') { bad(`${path} is a ${typeof x}`); return; }
  if (!Array.isArray(x) && Object.getPrototypeOf(x) !== Object.prototype) { bad(`${path} is a ${x.constructor && x.constructor.name}`); return; }
  for (const k of Object.keys(x)) plain(x[k], `${path}.${k}`, bad);
}

/** A broken rule without its numbers: what is told once a battle, and counted over many. */
const kindOf = (what) => what.replace(/-?\d+(\.\d+)?(e[-+]?\d+)?/g, '#');

/** The first place two plain things differ, or null. `alike(x, y)`: two values that mean the same. */
function differ(a, b, path = '', alike = () => false) {
  if (a === b || alike(a, b)) return null;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return `${path}: ${JSON.stringify(a)} / ${JSON.stringify(b)}`;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const d = differ(a[k], b[k], `${path}.${k}`, alike);
    if (d) return d;
  }
  return null;
}
const nothing = (v) => v == null || v === 0; // left out, null or 0: a save may write one and the realm hold the other (game/tests/save.campaign.test.js)

// Events that say troops joined a side in this tick: more than growth may then come in, and only the other direction is checked
const GAINS = new Set(['boonTriggered', 'ability', 'power', 'fallenRose', 'seaReinforce', 'surrender', 'usurperField', 'usurperHit', 'usurperFell', 'thronePhase', 'capture']);

// Events that say something came down on the road
const STRIKES = new Set(['arrow', 'firestorm', 'clash', 'clashEnd', 'dragonBreath', 'power', 'ability', 'boonTriggered']);

/** The rules after one tick. `was`: what the battle was before it (before `step`). */
function look(battle, was, quiet, bad) {
  const dt = TICK_SEC;
  const { sites, squads, stats, events } = battle;
  let growMine = 0;
  let growFoe = 0;
  let bled = 0;
  for (const s of sites) {
    if (!Number.isFinite(s.troops) || s.troops < 0) bad(`site ${s.id} holds ${s.troops}`);
    if (!(s.cap > 0) || !(s.growth >= 0)) bad(`site ${s.id}: cap ${s.cap}, growth ${s.growth}`);
    if (s.assault && s.assault.owner === s.owner) bad(`site ${s.id} is assaulted by its own side`);
    if (s.owner === PLAYER_FACTION) {
      growMine += s.growth * dt * 2; // Iron Rations: faster under an assault
      // what a settlement over its cap bled in this tick, read from what it holds now, or held before (it may have been taken in it, or come down to its cap)
      const w = was.sites[s.id];
      // ... or a squad came home in it and filled it beyond its cap by less than one tick's bleeding (battle 1718)
      const home = w.owner === s.owner && s.troops === s.cap ? was.squads.reduce((n, q) => n + (q.owner === s.owner && q.to === s.id && !squads.some((o) => o.id === q.id) ? q.count : 0), w.troops - w.cap) : 0;
      const over = Math.max((s.troops - s.cap) / (1 - BATTLE.overCapBleed * dt), w.owner === s.owner ? w.troops - w.cap : 0, home);
      if (over > 0) bled += Math.max(BATTLE.minBleed, BATTLE.overCapBleed * over) * dt;
    } else growFoe += s.growth * dt;
  }
  const byId = new Map(squads.map((q) => [q.id, q]));
  if (byId.size !== squads.length) bad('two squads with one id');
  for (const q of squads) {
    if (!Number.isFinite(q.count) || q.count < 0) bad(`squad ${q.id} counts ${q.count}`);
    if (!sites[q.to] || !Number.isFinite(q.prog) || !(q.seg >= 0) || !(q.seg <= q.path.length)) bad(`squad ${q.id} is nowhere: to ${q.to}, seg ${q.seg}, prog ${q.prog}`);
    if (battle.result) continue; // what stands at the end stands as it was
    if (q.count < DEATH_THRESHOLD) bad(`squad ${q.id} counts ${q.count.toFixed(2)} and is still on the field`); // PLAN-PHASE22 22A
    if (q.state === 'assault' && !(sites[q.to].assault && sites[q.to].assault.squads.includes(q.id))) bad(`squad ${q.id} stands at site ${q.to} and no assault counts it`);
    if (q.state === 'fight') { const foe = byId.get(q.foe); if (foe && (foe.foe !== q.id || foe.state !== 'fight')) bad(`squad ${q.id} fights ${q.foe}, which does not fight it`); }
  }
  // who was on the road and is gone came to something: home, into another squad, into an assault, or under arrows and flames. (The troops of the player are
  // counted below; a rival's squad that meets the player's at a hamlet of the Free Folk is counted by nobody.)
  if (!battle.result && !events.some((e) => STRIKES.has(e.type))) for (const q of was.squads) {
    if (q.state !== 'march' || byId.has(q.id) || q.count < 1) continue; // (Scorched Earth's fires take a little a tick, without a word)
    const site = sites[q.to];
    const home = site.owner === q.owner || was.sites[q.to].owner === q.owner;
    const joined = squads.some((o) => o.owner === q.owner && o.to === q.to && o.count > (was.squads.find((w) => w.id === o.id) || { count: 0 }).count);
    const stormed = was.sites[q.to].stormedBy === q.owner || events.some((e) => e.type === 'assault' && e.site === q.to && e.owner === q.owner);
    if (!home && !joined && !stormed) bad(`a squad of ${q.count.toFixed(1)} on its way to site ${q.to} is gone, and nothing happened to it`);
  }
  if (!battle.result) for (const s of sites) for (const id of s.assault ? s.assault.squads : []) {
    const q = byId.get(id); // (the list keeps the ids of the fallen)
    if (q && (q.state !== 'assault' || q.to !== s.id)) bad(`site ${s.id}'s assault counts squad ${id}, which is elsewhere (${q.state}, to ${q.to})`);
  }
  for (const k of ['sent', 'lost', 'killed', 'captured']) if (!Number.isFinite(stats[k]) || stats[k] < was.stats[k]) bad(`stats.${k} went from ${was.stats[k]} to ${stats[k]}`);

  const ends = events.filter((e) => e.type === 'end');
  if (ends.length !== (battle.result ? 1 : 0)) bad(`the result is ${battle.result}, told ${ends.length} times`);
  if (battle.result && !['win', 'lose', 'retreat'].includes(battle.result)) bad(`the result is ${battle.result}`);
  for (const e of events) if (!e || typeof e.type !== 'string') bad('an event without a type');

  // the player's troops: nobody vanishes uncounted, nobody is counted who did not fall
  const lost = stats.lost - was.stats.lost;
  const killed = stats.killed - was.stats.killed;
  const mine = total(battle, true);
  const foes = total(battle, false);
  const over = battle.result === 'lose'; // the region surrendered with what stood in it
  if (!over && was.mine - mine > lost + bled + EPS) bad(`${(was.mine - mine - lost - bled).toFixed(3)} of the player's troops are gone and not counted (${lost.toFixed(3)} were)`);
  if (quiet && !events.some((e) => GAINS.has(e.type) || (e.type === 'send' && (e.champion || e.rising || e.auto)))) { // a Champion, a Rising; Supply Wagons (its pop comes only now and then)
    growMine += killed * (battle.player.reclaim || 0); // the Gravewarden: a share of the attackers' dead joins your settlement
    if (battle.enemy.personality === 'undying') growFoe += lost; // the Fallen Rise, and a war band that grows (told once a whole one has gathered)
    if (lost > was.mine - mine + growMine + EPS) bad(`${(lost - (was.mine - mine) - growMine).toFixed(3)} more of the player's troops are counted as lost than fell`);
    // (the ward fills the Throne's keep up again at once, without a word: what fell there fell, and stands again)
    if (!was.warded && killed > was.foes - foes + growFoe + EPS) bad(`${(killed - (was.foes - foes) - growFoe).toFixed(3)} more enemies are counted as killed than fell`);
  }
}

/** The end of a decided battle for its realm, as the manager settles one that nobody watches. */
function settle(b, manager, bad) {
  const { state, world, run, kind, target } = b;
  const { battle } = run;
  const said = [];
  const { warn, error } = console;
  console.warn = (...a) => said.push(a);
  console.error = (...a) => said.push(a);
  try {
    defeatTip(battle, world, () => true);
    manager.tick(0); // recorded and finished
  } finally { console.warn = warn; console.error = error; }
  for (const a of said) bad(`settling it failed: ${a.map((x) => (x instanceof Error ? x.stack.split('\n').slice(0, 3).join(' | ') : String(x))).join(' ')}`);
  if (state.battles.length) bad('the battle is over and still runs in the realm');
  const won = battle.result === 'win';
  const mine = state.owner[target.id] === PLAYER_FACTION;
  if (kind === 'attack' && mine !== won) bad(`an attack ended with ${battle.result}, and the region is ${mine ? '' : 'not '}the player's`);
  if (battle.result === 'lose' && kind === 'attack' && defeatsAt(state, target.id)[0] !== b.power) bad('the region does not remember the attack that was lost there');
  if (kind === 'duel' && !mine) bad('a Duel cost a region');
  if ((kind === 'defense' || kind === 'vendetta') && !!state.occupation[target.id] === won) bad(`a defense ended with ${battle.result}, and the region is ${won ? '' : 'not '}occupied`);
  plain(state, 'state', bad);
  if (!(state.gold >= 0) || !(state.renown.points >= 0)) bad(`the realm has ${state.gold} gold and ${state.renown.points} Renown`);
  const text = serialize(state);
  const back = deserialize(text);
  const d = back ? differ(JSON.parse(text), JSON.parse(serialize(back)), 'state', (x, y) => nothing(x) && nothing(y)) : 'it does not open';
  if (d) bad(`the realm's save opens differently: ${d}`);
}

/**
 * Plays battle number `n` and returns { b, broken: string[], ticks, result, seen, met } (null when the draw has no battle). `broken` names each broken rule
 * once, with its time. `seen`: every event type (and Boon) that came up, for the harness's own account of what it covered; `met`: these, the kind of battle,
 * how it ended and what the region is, as one list.
 */
export function fuzzBattle(n, { sec = 240, onTick = null } = {}) {
  const b = drawBattle(n);
  if (!b) return null;
  const { battle } = b.run;
  const { state, world } = b;
  const rng = b.rng;
  const manager = createBattleManager({ getState: () => state, getWorld: () => world });
  manager.start({ ...b.run, kind: b.run.kind === 'vendetta' ? 'defense' : b.run.kind, commander: b.commander ? b.commander.id : null, auto: true, labelAtAttack: b.label, armyAtAttack: b.power });
  const hand = handOf(b, rng);
  const broken = [];
  const said = new Set();
  let t = 0;
  const bad = (what) => {
    const key = kindOf(what);
    if (said.has(key)) return;
    said.add(key);
    broken.push(`${t.toFixed(2)} s: ${what}`);
  };
  const seen = {};
  const twinAt = rng.chance(0.3) ? rng.int(20, 1600) : -1;
  const peekEvery = rng.chance(0.25) ? rng.int(200, 500) : 0;
  let twin = null;
  let ticks = 0;
  try {
    const longest = b.target.throne ? sec * 4 : sec; // the Throne is a siege in three parts
    while (!battle.result && battle.t < longest) {
      if (ticks === twinAt) {
        plain(battle, 'battle', bad);
        const saved = deserialize(serialize(state));
        twin = saved && saved.battles.length === 1 ? saved.battles[0].battle : null;
        if (!twin) bad('the save does not bring the battle back');
      }
      const thought = think(battle, battle.t);
      const orders = [...thought, ...hand.orders(battle, battle.t)];
      if (twin) {
        const its = think(twin, twin.t); // its enemy thinks for itself, from what the copy remembers
        if (JSON.stringify(its) !== JSON.stringify(thought)) { bad('the enemy of a copy through JSON gives other orders'); twin = null; }
        else for (const c of orders) issue(twin, structuredClone(c));
      }
      for (const c of orders) issue(battle, c);
      if (peekEvery && ticks % peekEvery === 0) {
        const before = JSON.stringify(battle);
        const own = battle.sites.filter((s) => s.owner === PLAYER_FACTION).map((s) => s.id);
        const p = previewSend(battle, own, rng.pick(battle.sites).id, 0.5);
        plain(p, 'forecast', bad);
        if (JSON.stringify(battle) !== before) bad('a forecast changed the battle');
      }
      if (rng.chance(0.01) && pausedCooldownTick(battle, 0.5) && twin) pausedCooldownTick(twin, 0.5);
      const was = {
        mine: total(battle, true), foes: total(battle, false), stats: { ...battle.stats },
        sites: battle.sites.map((s) => ({ owner: s.owner, troops: s.troops, cap: s.cap, stormedBy: s.assault ? s.assault.owner : null })),
        squads: battle.squads.map((q) => ({ ...q })), warded: !!(battle.throne && battle.throne.warded),
      };
      step(battle, TICK_SEC);
      t = battle.t;
      ticks += 1;
      trackBattle(trackerOf(battle), battle);
      look(battle, was, !orders.length, bad);
      if (onTick) onTick(battle, was, orders);
      for (const e of battle.events) { const k = e.type === 'boonTriggered' ? `boon:${e.boon}` : e.type === 'rivalMove' ? `move:${e.move} ${e.stage}` : e.type; seen[k] = (seen[k] || 0) + 1; }
      if (twin) {
        step(twin, TICK_SEC);
        trackBattle(trackerOf(twin), twin);
        if ((ticks % 100 === 0 || battle.result) && JSON.stringify(twin) !== JSON.stringify(battle)) {
          const d = differ(JSON.parse(JSON.stringify(battle)), JSON.parse(JSON.stringify(twin)), 'battle');
          if (d) { bad(`a copy through JSON went another way: ${d}`); twin = null; }
        }
      }
    }
    plain(battle, 'battle', bad);
    if (battle.result) { // an ended battle stands still
      const { events, ...rest } = battle;
      void events;
      const before = JSON.stringify(rest);
      step(battle, TICK_SEC);
      const { events: after, ...now } = battle;
      if (after.length || JSON.stringify(now) !== before) bad('a step after the end changed the battle');
      settle(b, manager, bad);
    }
  } catch (err) {
    broken.push(`${battle.t.toFixed(2)} s: threw ${String(err && err.stack || err).split('\n').slice(0, 4).join(' | ')}`);
  }
  const end = `ended:${battle.result || 'undecided'}`;
  const met = [...Object.keys(seen), `kind:${b.kind}`, end, ...natureOf(b.target).flatMap((x) => [`region:${x}`, `region:${x} ${end}`])];
  return { b, broken, ticks, result: battle.result, seen, met, who: hand.who };
}

// --- The command -----------------------------------------------------------------------------------------------------------------------

async function main(args) {
  const from = Number(args.from ?? 1);
  const n = Number(args.n ?? 600);
  const jobs = Number(args.jobs ?? 3);
  const sec = Number(args.sec ?? 240);
  if (args.only != null) {
    const r = fuzzBattle(Number(args.only), { sec });
    if (!r) { console.log(`#${args.only}: no battle in this draw`); return 0; }
    console.log(`${describe(r.b)}\nplayed by ${r.who}, ${r.ticks} ticks, ${r.result || 'undecided'}`);
    for (const x of r.broken) console.log(`  BROKEN ${x}`);
    return r.broken.length ? 1 : 0;
  }
  if (args.part != null) { // one process of several: rows as JSON lines
    for (let i = from + Number(args.part); i < from + n; i += jobs) {
      let row;
      try {
        const r = fuzzBattle(i, { sec });
        row = r ? { n: i, broken: r.broken, what: r.broken.length ? describe(r.b) : '', result: r.result, kind: r.b.kind, seen: r.seen, met: r.met, ticks: r.ticks,
          of: natureOf(r.b.target) } : { n: i, none: true };
      } catch (err) { row = { n: i, broken: [`could not be set up: ${String(err && err.stack || err).split('\n').slice(0, 4).join(' | ')}`], what: `#${i}` }; }
      process.stdout.write(`${JSON.stringify(row)}\n`);
    }
    return 0;
  }
  const rows = [];
  await Promise.all(Array.from({ length: jobs }, (_, part) => new Promise((done, fail) => {
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), `--from=${from}`, `--n=${n}`, `--jobs=${jobs}`, `--sec=${sec}`, `--part=${part}`], { stdio: ['ignore', 'pipe', 'inherit'] });
    let text = '';
    child.stdout.on('data', (d) => { text += d; });
    child.on('error', fail);
    child.on('close', (code) => { if (code) fail(new Error(`part ${part} ended with ${code}`)); else { for (const l of text.split('\n')) if (l) rows.push(JSON.parse(l)); done(); } });
  })));
  rows.sort((a, b) => a.n - b.n);
  const fought = rows.filter((r) => !r.none);
  const count = (list) => Object.entries(list.reduce((o, k) => { o[k] = (o[k] || 0) + 1; return o; }, {})).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ');
  const events = {};
  for (const r of fought) for (const k of Object.keys(r.seen || {})) events[k] = (events[k] || 0) + 1;
  console.log(`${fought.length} battles (${rows.length - fought.length} draws had none), ${fought.reduce((s, r) => s + (r.ticks || 0), 0)} ticks`);
  console.log(`kinds: ${count(fought.map((r) => r.kind))}`);
  console.log(`ended: ${count(fought.map((r) => r.result || 'undecided'))}`);
  console.log(`regions with: ${count(fought.flatMap((r) => r.of || []))}`);
  console.log(`battles in which it came up: ${Object.entries(events).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  if (args.cover) { // the battle that adds the most for its length, again and again
    const left = new Set(fought.flatMap((r) => r.met || []));
    const all = left.size;
    const few = [];
    while (left.size) {
      const worth = (r) => (r.met || []).filter((k) => left.has(k)).length / (400 + r.ticks);
      const best = fought.reduce((a, r) => (worth(r) > worth(a) ? r : a));
      few.push(best.n);
      for (const k of best.met) left.delete(k);
    }
    console.log(`all ${all} things that came up, in ${few.length} battles: ${few.sort((a, b) => a - b).join(', ')}`);
  }
  const faulty = fought.filter((r) => r.broken.length);
  const kinds = {};
  for (const r of faulty) for (const x of r.broken) { const k = kindOf(x.replace(/^[\d.]+ s: /, '')); (kinds[k] || (kinds[k] = [])).push({ r, x }); }
  for (const [k, list] of Object.entries(kinds).sort((a, b) => b[1].length - a[1].length)) {
    console.log(`\nBROKEN in ${list.length}: ${k}`);
    for (const { r, x } of list.slice(0, 3)) console.log(`  ${x}\n    ${r.what}`);
  }
  console.log(faulty.length ? `\n${faulty.length} BATTLES BROKE A RULE` : '\nEVERY RULE HELD');
  return faulty.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? true]));
  main(args).then((code) => { process.exitCode = code; }, (err) => { console.error(err); process.exitCode = 1; });
}
