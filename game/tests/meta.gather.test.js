// PLAN-PHASE25 25D: the peaks of a continent (capitals, Bandit Holds, the Dragon) gather more troops against a great army.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../world/generate.js';
import { createGame, PLAYER_FACTION } from '../meta/state.js';
import { difficulty, enemyBattleStats, playerBattleStats, armyParts, regionParts, frontier, isPeak } from '../meta/progression.js';
import { armyPower, regionStrength, cardOf } from '../meta/cardOdds.js';
import { attackArenaOpts } from '../meta/frontier.js';
import { buildArena } from '../battle/arena.js';
import { createBattle, step, issue } from '../battle/sim.js';
import { think } from '../battle/ai.js';
import { decide } from '../battle/bot.js';
import { TICK_SEC } from '../config/battle.js';
import { ECONOMY, PEAKS } from '../config/meta.js';
import { gatheredLine } from '../app/chanceWords.js';

const { above, aboveFreeFolk, most } = PEAKS.gather;

/** A realm grown until the first region `pick` names can be attacked, with no army yet. */
function realm(seed, pick, dynasty = 3) {
  const world = generateWorld(seed, { dynasty });
  const state = createGame(seed, world, 0);
  state.stats.battlesWon = 9;
  const id = world.regions.find((r) => pick(r, world))?.id;
  if (id == null) return null;
  // everything nearer to home than it is the player's
  for (const r of world.regions) if (r.id !== id && r.tier <= world.regions[id].tier && !isPeak(r)) { state.owner[r.id] = PLAYER_FACTION; state.conqueredAt[r.id] = 0; }
  return { world, state, id };
}
const capital = (r) => r.isCapital && r.faction > 1;
const STEPS = Array.from({ length: 60 }, (_, k) => k * 5); // levels of each army upgrade
const withLevels = (state, levels) => ({ ...state, upgrades: { ...state.upgrades, steel: levels, armour: levels, recruitment: levels } });
const firstWith = (pick) => { for (let seed = 1; seed <= 30; seed++) { const g = realm(seed, pick); if (g && frontier(g.state, g.world).includes(g.id)) return g; } throw new Error('no such region'); };

/** The same realm with just enough army to stand against the region at least `ratio` to 1, had nobody gathered. */
function grownTo(g, ratio) {
  let levels = 0;
  while (plainRatio({ ...g, state: withLevels(g.state, levels) }) < ratio) levels += 1;
  return { ...g, state: withLevels(g.state, levels) };
}

/** The card's ratio had nobody gathered: its strength without the extra troops. */
function plainRatio({ world, state, id }) {
  const enemy = enemyBattleStats(world, state, id), g = enemy.gathered || 1;
  const region = world.regions[id], card = cardOf(enemy.personality);
  const own = regionParts(world, region, { ...enemy, troopMult: enemy.troopMult / g, capMult: enemy.capMult / g }), now = regionParts(world, region, enemy);
  const army = armyParts(state, world, region, playerBattleStats(state, world, id));
  return difficulty(state, world, id).ratio * (regionStrength(now, card) / regionStrength(own, card)) * (armyPower(army, own, card) / armyPower(army, now, card));
}

test('a capital gathers in proportion to an army more than three times its strength, four times its troops at the most', () => {
  const g = firstWith(capital);
  let below = 0, between = 0, full = 0, last = 0, ratio = 0;
  for (const levels of STEPS) {
    const at = { ...g, state: withLevels(g.state, levels) };
    const d = difficulty(at.state, at.world, at.id), stats = enemyBattleStats(at.world, at.state, at.id), plain = plainRatio(at);
    assert.ok(d.ratio > ratio, `level ${levels}: a greater army always stands better (${ratio.toFixed(2)} to ${d.ratio.toFixed(2)})`);
    ratio = d.ratio;
    if (plain < above) { below += 1; assert.equal(d.gathered, undefined); assert.equal(stats.gathered, undefined); continue; }
    assert.ok(Math.abs(d.gathered - Math.min(most, plain / above)) < 1e-6, `level ${levels}: ${d.gathered} times at ${plain} to 1`);
    assert.equal(stats.gathered, d.gathered);
    assert.ok(d.gathered >= last); last = d.gathered;
    if (d.gathered < most) between += 1; else full += 1;
  }
  assert.ok(below > 2 && between > 2 && full > 2, `all three were met: ${below}, ${between}, ${full}`);
});

test('garrisons and what they can hold grow alike, in the arena that is fought', () => {
  const g = grownTo(firstWith(capital), above * most * 1.1);
  const enemy = enemyBattleStats(g.world, g.state, g.id), player = playerBattleStats(g.state, g.world, g.id);
  assert.equal(enemy.gathered, most);
  const arena = (e) => buildArena(g.world, g.state.owner, g.id, player, e, attackArenaOpts(g.state, g.world, g.id)).sites.filter((s) => s.owner > 1);
  const now = arena(enemy), plain = arena({ ...enemy, troopMult: enemy.troopMult / most, capMult: enemy.capMult / most });
  assert.ok(now.length > 2 && now.length === plain.length);
  now.forEach((s, k) => { assert.ok(Math.abs(s.troops / plain[k].troops - most) < 1e-6, s.type); assert.ok(Math.abs(s.capMult / plain[k].capMult - most) < 1e-6, s.type); });
});

test('only the peaks gather, a Hold of the Free Folk later, and the Dragon with its health', () => {
  const great = grownTo(firstWith(capital), above * most);
  for (const r of great.world.regions) if (!isPeak(r)) assert.equal(enemyBattleStats(great.world, great.state, r.id).gathered, undefined, r.name);
  const hold = firstWith((r, w) => r.type === 'bandit' && !r.isCapital && w.factions[r.faction].personality === 'passive');
  let seen = 0;
  for (const levels of STEPS) {
    const at = { ...hold, state: withLevels(hold.state, levels) }, plain = plainRatio(at), { gathered } = difficulty(at.state, at.world, at.id);
    if (plain > above && plain < aboveFreeFolk) { seen |= 1; assert.equal(gathered, undefined, `at ${plain}`); }
    if (plain > aboveFreeFolk) { seen |= 2; assert.ok(Math.abs(gathered - Math.min(most, plain / aboveFreeFolk)) < 1e-6); }
  }
  assert.equal(seen, 3);
  const lair = grownTo(firstWith((r) => r.type === 'dragon'), above * 2);
  const enemy = enemyBattleStats(lair.world, lair.state, lair.id), player = playerBattleStats(lair.state, lair.world, lair.id);
  const hp = (e) => buildArena(lair.world, lair.state.owner, lair.id, player, e, attackArenaOpts(lair.state, lair.world, lair.id)).dragon.hp;
  assert.ok(enemy.gathered > 1);
  assert.ok(Math.abs(hp(enemy) / hp({ ...enemy, troopMult: enemy.troopMult / enemy.gathered }) - enemy.gathered) < 1e-6);
});

test('the Throne of Ages does not gather: its battle has the size it was made with, whatever the army', () => {
  const world = generateWorld(8, { dynasty: 5, crownOfAges: true }), { throne } = world.crown;
  const state = withLevels(createGame(8, world, 0), 230);
  state.dynasty.level = 5;
  for (const r of world.regions) if (!isPeak(r)) { state.owner[r.id] = PLAYER_FACTION; state.conqueredAt[r.id] = 0; }
  assert.ok(world.regions[throne].isCapital && plainRatio({ world, state, id: throne }) > above, 'test setup: another capital would gather against it');
  assert.equal(enemyBattleStats(world, state, throne).gathered, undefined);
  const other = world.regions.find((r) => r.isCapital && r.id !== throne && r.faction > 1);
  assert.ok(enemyBattleStats(world, state, other.id).gathered > 1, 'the other capitals of the Crown continent do');
});

test('the numbers stand still while a General is chosen; what thins a region is not made up for', () => {
  const g = grownTo(firstWith(capital), above * 2);
  const d = difficulty(g.state, g.world, g.id);
  assert.ok(d.gathered > 1 && d.gathered < most, `test setup: ${d.gathered}`);
  const led = difficulty(g.state, g.world, g.id, { commander: 'marshal' });
  assert.ok(led.ratio > d.ratio && led.gathered === d.gathered);
  const thinned = (change) => { const s = structuredClone(g.state); change(s); return difficulty(s, g.world, g.id); };
  const sabotaged = thinned((s) => { s.intel = { ...(s.intel || {}), [g.id]: { scouted: true, sabotage: 2 } }; });
  const unrest = thinned((s) => { s.unrest = { ...s.unrest, thin: { [g.id]: 0.4 } }; });
  const plague = thinned((s) => { s.worldEvents.plague = { faction: g.world.regions[g.id].faction, until: s.worldEvents.activeSec + 60 }; });
  for (const [what, t] of [['Sabotage', sabotaged], ['Unrest', unrest], ['a Plague', plague]]) {
    assert.ok(t.strength < d.strength * 0.95, `${what} thins it: ${d.strength} to ${t.strength}`);
    assert.ok(Math.abs(t.gathered - d.gathered) < 1e-9, `${what}: ${t.gathered}`);
  }
  // Open Roads' larger garrisons come on top as well
  const swollen = thinned((s) => { s.edict = { v: 1, id: 'openRoads', challenges: [], scoutsUsed: 0 }; });
  assert.ok(swollen.strength > d.strength && Math.abs(swollen.gathered - d.gathered) < 1e-9);
  // taken from the player it is a region like any other; and a challenge's times stay comparable
  assert.equal(thinned((s) => { s.occupation = { [g.id]: { by: s.owner[g.id], since: 0, forts: [] } }; }).gathered, undefined);
  assert.equal(difficulty(g.state, { ...g.world, ladderSpan: 4 }, g.id).gathered, undefined);
});

test('against an army twenty times its strength a capital is a battle again, and still won', () => {
  const g = grownTo(firstWith(capital), 20), { state } = g;
  const player = playerBattleStats(state, g.world, g.id), enemy = enemyBattleStats(g.world, state, g.id);
  const fight = (e) => {
    const battle = createBattle(buildArena(g.world, state.owner, g.id, player, e, attackArenaOpts(state, g.world, g.id)), player, e), memo = {};
    while (!battle.result && battle.t < 600) { for (const c of think(battle, battle.t)) issue(battle, c); for (const c of decide(battle, battle.t, memo)) issue(battle, c); step(battle, TICK_SEC); }
    return battle;
  };
  const now = fight(enemy), before = fight({ ...enemy, troopMult: enemy.troopMult / most, capMult: enemy.capMult / most });
  assert.equal(now.result, 'win'); assert.equal(before.result, 'win');
  assert.ok(now.t > before.t * 1.4, `${before.t.toFixed(0)} s became ${now.t.toFixed(0)} s`);
});

test('the card says how many times its troops a peak has gathered', () => {
  assert.equal(gatheredLine(3.42), 'It has gathered against your great army: 3.4× its usual troops');
  assert.equal(gatheredLine(4), 'It has gathered against your great army: 4× its usual troops');
  assert.equal(gatheredLine(1.06), 'It has gathered against your great army: 1.1× its usual troops');
  for (const t of [undefined, 1, 1.04]) assert.equal(gatheredLine(t), '');
  assert.ok(ECONOMY.surrenderRatio > above, 'other regions yield long before a peak is at its fullest');
});
