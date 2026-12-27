// The two forecasts of a battle (PLAN-PHASE17 17N): what a send will do (battle/sim.js previewSend: the drag's tooltip and arrow) and whether a
// settlement under attack holds (scenes/battleThreat.js: the chip under it). Both play the battle on, on a scratch copy, so they must say exactly
// what happens when nobody gives another order, whatever rule is at work. They were formulas of their own, which knew few of the rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, step, issue, previewSend, previewSlices } from '../battle/sim.js';
import { buildArena, canBuildArena } from '../battle/arena.js';
import { think } from '../battle/ai.js';
import { decide } from '../battle/bot.js';
import { computeThreats, createThreatWatch } from '../scenes/battleThreat.js';
import { generateWorld } from '../world/generate.js';
import { createGame } from '../meta/state.js';
import { playerBattleStats, enemyBattleStats } from '../meta/progression.js';
import { TICK_SEC } from '../config/battle.js';
import { THRONE } from '../config/crown.js';

const SQ3 = Math.sqrt(3);
const POW = Object.freeze({ rally: 1, firestorm: 1, bulwark: 1, march: 1, levy: 1 });
const BASE = Object.freeze({ atk: 1, def: 1, growth: 0, speed: 1, campTroops: 100, garrisonShare: 0.35, capBonus: 0, cooldownMult: 1, powers: POW });
const ENEMY = Object.freeze({ atk: 1, def: 1, growth: 0, speed: 1, troopMult: 1, thinkSec: 1, graceSec: 999, personality: 'aggressive', factionId: 2 });

/** A battle on one road: `sites` = [tile, type, owner, troops, more of the arena's site], the player's land at its near end. */
function road(sites, { boons, player = BASE, enemy = {}, terrain = 'grass', cost = 1, length = 12, ...arena } = {}) {
  const tiles = Array.from({ length }, (_, q) => ({ i: q, q, r: 0, x: q * SQ3, y: 0, cost, terrain, region: q < 2 ? 1 : 0, ...(q < 2 ? { own: 0 } : {}) }));
  return createBattle({
    regionId: 0, enemyFaction: 2, tiles, marches: [], focus: { minX: 0, maxX: (length - 1) * SQ3, minY: 0, maxY: 0 },
    sites: sites.map(([tile, type, owner, troops, more], id) => ({ id, settlement: id - 1, tile, type, owner, troops, ...more })), ...arena,
  }, boons ? { ...player, boons } : player, { ...ENEMY, ...enemy });
}
const KEEP = [11, 'keep', 2, 200];
const copy = (battle) => JSON.parse(JSON.stringify(battle));
const steps = (battle, sec) => { for (let i = 0; i < Math.round(sec / TICK_SEC); i++) step(battle, TICK_SEC); return battle; };
/** An enemy squad on the road to `to`, `at` tiles from the near end. */
function marching(battle, count, to, at, more = {}) {
  const goal = battle.sites[to].tile;
  const path = Array.from({ length: Math.abs(at - goal) }, (_, k) => at + (k + 1) * Math.sign(goal - at));
  battle.squads.push({ id: battle.nextId++, owner: 2, count, from: battle.sites.findIndex((s) => s.owner === 2), to, path, seg: 0, prog: 0, state: 'march', foe: null, ...more });
  return battle;
}

/** The send itself, on a copy of the battle: how it ends when nobody gives another order. */
function realSend(battle, from, to, fraction) {
  const b = copy(battle);
  issue(b, { type: 'send', owner: 0, from, to, fraction });
  const target = b.sites[to];
  let coming = null; // every squad of mine that is bound for it when mine set out, and of those the ones this order sent
  let sent = null;
  let sending = 0;
  let arriveSec = null;
  for (let i = 0; i < 2400; i++) {
    step(b, TICK_SEC);
    if (!coming) {
      const ids = b.events.filter((e) => e.type === 'send' && e.owner === 0 && !e.auto && e.to === to && from.includes(e.from)).map((e) => e.squad);
      coming = b.squads.filter((q) => q.owner === 0 && q.to === to);
      sent = coming.filter((q) => ids.includes(q.id));
      sending = sent.reduce((n, q) => n + q.count, 0);
    }
    if (arriveSec == null && sent.some((q) => q.seg >= q.path.length)) arriveSec = b.t - battle.t;
    const left = coming.filter((q) => b.squads.includes(q));
    if (target.owner !== 0 && left.length) continue;
    const outcome = target.owner === 0 ? 'capture' : 'fail';
    return { outcome, sending, arriveSec: arriveSec ?? b.t - battle.t, remaining: target.troops + (outcome === 'capture' ? left.reduce((n, q) => n + q.count, 0) : 0) };
  }
  throw new Error('the send never ended');
}

const say = (p) => `${p.sending.toFixed(1)} sent, ${p.outcome} at ${p.arriveSec.toFixed(2)} s, ${p.remaining.toFixed(1)} left`;

// Every send is close, so a forecast that does not know its rule gets it wrong: [the rule, the battle, the target, how it ends, sent from]
const SENDS = [
  ['no rule at all', () => road([[0, 'camp', 0, 50], [6, 'village', 2, 40], KEEP]), 1, 'capture'],
  ['Phalanx', () => road([[0, 'camp', 0, 60], [6, 'village', 2, 64], KEEP], { boons: { phalanxMin: 40, phalanxDmgMult: 0.8 } }), 1, 'capture'],
  ['Vanguard', () => road([[0, 'camp', 0, 40], [6, 'village', 2, 50], KEEP], { boons: { vanguardMult: 1.5 } }), 1, 'capture'],
  ["Warlord's Mark", () => road([[0, 'camp', 0, 40], [6, 'village', 2, 60], KEEP], { boons: { warlordEvery: 1 } }), 1, 'capture'],
  ['Siegecraft', () => road([[0, 'camp', 0, 60], [6, 'gate', 2, 40], KEEP], { boons: { gateDefMult: 0.5 } }), 1, 'capture'],
  ['Turncoats', () => road([[0, 'camp', 0, 60], [6, 'village', 2, 40], KEEP], { boons: { turncoatShare: 0.3 } }), 1, 'capture'],
  ['Pathfinder', () => road([[0, 'camp', 0, 50], [6, 'village', 2, 40], KEEP], { boons: { pathfinder: true }, terrain: 'forest', cost: 1.6 }), 1, 'capture'],
  ['a Charge', () => { const b = road([[0, 'camp', 0, 40], [6, 'village', 2, 50], KEEP]); Object.assign(b.effects, { chargeLeft: 1, chargePower: 1.4, chargeSpeed: 1.3 }); return b; }, 1, 'capture'],
  ['veterans of a Bandit Camp', () => road([[0, 'bandit', 0, 40, { squadPower: 1.3 }], [6, 'village', 2, 46], KEEP]), 1, 'capture'],
  ['a Charge of veterans', () => { const b = road([[0, 'bandit', 0, 40, { squadPower: 1.3 }], [6, 'village', 2, 62], KEEP]); Object.assign(b.effects, { chargeLeft: 1, chargePower: 1.4, chargeSpeed: 1.3 }); return b; }, 1, 'capture'],
  ['The Fallen Rise', () => road([[0, 'camp', 0, 60], [6, 'village', 2, 53], KEEP], { enemy: { personality: 'undying' } }), 1, 'fail'],
  ['Gravebreaker, by which half as many rise', () => road([[0, 'camp', 0, 60], [6, 'village', 2, 53], KEEP], { boons: { fallenMult: 0.5 }, enemy: { personality: 'undying' } }), 1, 'capture'],
  ['arrows on the road', () => road([[0, 'camp', 0, 40], [5, 'village', 2, 37], [6, 'tower', 2, 40], KEEP]), 1, 'fail'],
  ['a squad already on its way', () => { const b = road([[0, 'camp', 0, 80], [6, 'village', 2, 50], KEEP]); issue(b, { type: 'send', owner: 0, from: 0, to: 1, fraction: 0.5 }); return steps(b, 1); }, 1, 'capture'],
  ['a bigger squad on its way behind it', () => { const b = road([[0, 'camp', 0, 70], [1, 'village', 0, 10], [6, 'village', 2, 50], KEEP]); issue(b, { type: 'send', owner: 0, from: 0, to: 2, fraction: 1 }); return steps(b, 0.5); }, 2, 'capture', [1]],
  ['two squads, of which the first is enough', () => road([[0, 'camp', 0, 40], [2, 'village', 0, 40], [6, 'village', 2, 20], KEEP]), 2, 'capture', [0, 1]],
  ['an enemy squad in the way', () => marching(road([[0, 'camp', 0, 60], [6, 'village', 2, 40], KEEP]), 30, 0, 9), 1, 'fail'],
  ['an order given under Pause', () => { const b = road([[0, 'camp', 0, 40], [1, 'village', 0, 40], [6, 'village', 2, 50], KEEP]); issue(b, { type: 'send', owner: 0, from: 1, to: 2, fraction: 1 }); return b; }, 2, 'capture'],
  ['a supply line', () => { const b = road([[0, 'camp', 0, 60], [1, 'village', 0, 40], [6, 'village', 2, 60], KEEP]); issue(b, { type: 'supply', owner: 0, from: 0, to: 2 }); return steps(b, TICK_SEC); }, 2, 'capture', [1]],
];

test('a send does what its forecast says, whatever rule is at work', () => {
  const wrong = [];
  for (const [rule, make, to, ends, from = [0]] of SENDS) {
    const battle = make();
    const real = realSend(battle, from, to, 1);
    assert.equal(real.outcome, ends, `${rule}: this send is meant to end in a ${ends}`);
    const said = previewSend(battle, from, to, 1);
    const same = Math.abs(said.sending - real.sending) < 1e-6 && Math.abs(said.remaining - real.remaining) < 1e-6 && Math.abs(said.arriveSec - real.arriveSec) <= TICK_SEC;
    if (said.outcome !== real.outcome || !same) wrong.push(`${rule}: says ${say(said)}, is ${say(real)}`);
  }
  assert.deepEqual(wrong, [], 'these sends did not do what their forecast said');
});

test('"N short": a send with that many more takes it, and it is not far more than it needs', () => {
  const wrong = [];
  for (const [rule, make, to, , from = [0]] of SENDS) {
    const battle = make();
    battle.sites[to].troops += 100; // far too many for the send as it is
    const { outcome, short, sending } = previewSend(battle, from, to, 1);
    assert.equal(outcome, 'fail', rule);
    assert.ok(Number.isInteger(short) && short > 0, `${rule}: ${short} short`);
    const worth = sending / from.reduce((n, id) => n + Math.floor(battle.sites[id].troops), 0); // a Vanguard marches out with more than it took: "short" counts marching troops, like "sending"
    const withMore = (n) => { const b = copy(battle); b.sites[from[0]].troops += Math.ceil(n / worth); return realSend(b, from, to, 1).outcome; };
    if (withMore(short) !== 'capture') wrong.push(`${rule}: ${short} more are not enough`);
    if (withMore(short * 0.85 - 3) !== 'fail') wrong.push(`${rule}: ${short} more are far too many`);
  }
  assert.deepEqual(wrong, []);
});

test('a forecast changes nothing in the battle, and asking again gets the same answer', () => {
  for (const [rule, make, to, , from = [0]] of SENDS) {
    const battle = make();
    const before = JSON.stringify(battle);
    const said = previewSend(battle, from, to, 1);
    assert.deepEqual(previewSend(battle, from, to, 1), said, `${rule}: asked twice`);
    computeThreats(battle);
    assert.equal(JSON.stringify(battle), before, rule);
  }
});

/** The attack itself, on a copy of the battle: does the settlement hold when nobody gives another order, and what does it lose? */
function realAttack(battle, siteId, extra = 0) {
  const b = copy(battle);
  const site = b.sites[siteId];
  site.troops += extra;
  const theirs = b.squads.filter((q) => q.owner !== 0 && q.to === siteId);
  let loss = 0;
  for (let i = 0; i < 2400; i++) {
    const before = site.troops;
    const fought = site.assault;
    step(b, TICK_SEC);
    if (site.owner !== 0) return { holds: false };
    if (fought || site.assault) loss += Math.max(0, before - site.troops);
    if (!theirs.some((q) => b.squads.includes(q))) return { holds: true, loss: Math.round(loss) };
  }
  throw new Error('the attack never ended');
}
const order = (battle, cmd) => { issue(battle, { owner: 0, ...cmd }); return steps(battle, TICK_SEC); };
const MINE = (troops, type = 'village') => [4, type, 0, troops];
const GRAVEWARDEN = Object.freeze({ ...BASE, reclaim: 0.2, capBonus: 200 }); // room for every troop, so none bleeds off before the fight

// Every attack is close too: [what, the battle, does it hold]. The settlement is site 1.
const ATTACKS = [
  ['no rule at all', () => marching(road([[0, 'camp', 0, 60], MINE(20), KEEP]), 30, 1, 9), false],
  ['a plain attack it holds', () => marching(road([[0, 'camp', 0, 60], MINE(40), KEEP]), 30, 1, 9), true],
  ['a Champion', () => marching(road([[0, 'camp', 0, 60], MINE(30), KEEP]), 20, 1, 9, { power: 2 }), false],
  ['veterans', () => marching(road([[0, 'camp', 0, 60], MINE(35), KEEP]), 30, 1, 9, { power: 1.3 }), false],
  ['an Ashen war band, which grows as it kills', () => marching(road([[0, 'camp', 0, 60], MINE(32), KEEP], { enemy: { personality: 'undying' } }), 30, 1, 9), false],
  ['the Gravewarden, whom the slain attackers join', () => marching(road([[0, 'camp', 0, 60], MINE(35), KEEP], { player: GRAVEWARDEN }), 100, 1, 9), false],
  ['the Gravewarden against an Ashen war band: both sides grow', () => marching(road([[0, 'camp', 0, 60], MINE(35), KEEP], { player: GRAVEWARDEN, enemy: { personality: 'undying' } }), 100, 1, 9), false],
  ['the Gravewarden, who holds what falls to an Ashen war band without one', () => marching(road([[0, 'camp', 0, 60], MINE(35), KEEP], { player: GRAVEWARDEN, enemy: { personality: 'undying' } }), 30, 1, 9), true],
  ['your own squad in its way', () => marching(order(road([[0, 'camp', 0, 60], MINE(20), [9, 'village', 2, 5], KEEP]), { type: 'send', from: 0, to: 2, fraction: 0.5 }), 30, 1, 8), true],
  ['help on the road', () => marching(order(road([[0, 'camp', 0, 60], MINE(20), KEEP]), { type: 'send', from: 0, to: 1, fraction: 0.5 }), 30, 1, 9), true],
  ['help ordered under Pause', () => issue(marching(road([[0, 'camp', 0, 60], MINE(20), KEEP]), 30, 1, 9), { type: 'send', owner: 0, from: 0, to: 1, fraction: 0.5 }), true],
  ['a supply line', () => marching(order(road([[0, 'camp', 0, 60], MINE(20), KEEP]), { type: 'supply', from: 0, to: 1 }), 50, 1, 10), true],
  ["your tower's arrows", () => marching(road([[0, 'camp', 0, 60], MINE(28), [6, 'tower', 0, 40], KEEP]), 30, 1, 10), true],
  ['a Blizzard', () => marching(road([[0, 'camp', 0, 60], MINE(24), KEEP], { twist: 'blizzard', enemy: { growth: 1 } }), 32, 1, 10), true],
  ['Second Wind', () => marching(road([[0, 'camp', 0, 60], MINE(20), KEEP], { boons: { secondWindTroops: 15 } }), 30, 1, 9), true],
];

test('a settlement under attack does what its chip says, whatever is at work', () => {
  const wrong = [];
  for (const [what, make, holds] of ATTACKS) {
    const battle = make();
    if (what === 'a Blizzard') battle.sites[1].growth = 1;
    const real = realAttack(battle, 1);
    assert.equal(real.holds, holds, `${what}: this settlement is meant to ${holds ? 'hold' : 'fall'}`);
    const before = JSON.stringify(battle);
    const chip = computeThreats(battle).get(1);
    assert.equal(JSON.stringify(battle), before, `${what}: read-only`);
    const text = holds ? (real.loss ? `−${real.loss} · holds` : 'holds') : `falls, ${chip.short} short`;
    if (chip.holds !== holds || chip.text !== text) { wrong.push(`${what}: says "${chip.text}", is "${text}"`); continue; }
    if (!holds && !realAttack(battle, 1, chip.short).holds) wrong.push(`${what}: ${chip.short} more are not enough`);
    if (!holds && realAttack(battle, 1, chip.short - 3).holds) wrong.push(`${what}: ${chip.short} more are far too many`);
  }
  assert.deepEqual(wrong, []);
});

test('two settlements under attack at once: each has its own answer', () => {
  const battle = marching(marching(road([[0, 'camp', 0, 60], MINE(20), KEEP]), 30, 1, 6), 24, 0, 10);
  const [camp, village] = [realAttack(battle, 0), realAttack(battle, 1)];
  assert.deepEqual([camp.holds, village.holds], [true, false]);
  const chips = computeThreats(battle);
  assert.deepEqual([chips.get(0).text, chips.get(1).text], [`−${camp.loss} · holds`, 'falls, 11 short']);
});

test('a settlement that falls because its keep does: no number of troops there would save it', () => {
  // a defense: the war band is at the keep's gate with far too many, and marches on the village behind it with a few
  const battle = marching(marching(road([[0, 'village', 0, 30], [4, 'keep', 0, 10], [2, 'village', 0, 30], [11, 'camp', 2, 5]], { mode: 'defense', keepSite: 1 }), 200, 1, 5), 5, 2, 11);
  const chips = computeThreats(battle);
  assert.match(chips.get(1).text, /^falls, \d+ short$/);
  assert.deepEqual([chips.get(2).text, chips.get(2).short], ['falls', null]);
});

test('without `short` a forecast says the same, and plays the fight once', () => {
  const pieces = (battle, from, to, opts) => { let n = 1; const play = previewSlices(battle, from, to, 1, opts, 'send'); for (let r = play.next(); !r.done; r = play.next()) n += r.value ? 0 : 1; return n; };
  let [once, all] = [0, 0];
  for (const [rule, make, to, , from = [0]] of SENDS) {
    for (const more of [0, 100]) {
      const battle = make();
      battle.sites[to].troops += more;
      const said = previewSend(battle, from, to, 1);
      assert.deepEqual(previewSend(battle, from, to, 1, { short: false }), { ...said, short: null }, rule);
      const [a, b] = [pieces(battle, from, to, { short: false }), pieces(battle, from, to, null)];
      if (said.outcome === 'fail') { once += a; all += b; } else assert.equal(a, b, rule);
    }
  }
  assert.ok(all > 1.9 * once, `${once} pieces, ${all} with the number`);
});

test('nothing to send: no troops march, and none are short', () => {
  const p = previewSend(road([[0, 'camp', 0, 0.8], [6, 'village', 2, 50], KEEP]), [0], 1, 1);
  assert.deepEqual([p.sending, p.outcome, p.short, p.routable], [0, 'fail', null, true]);
});

test("the Throne's keep: a send that fails at his ward says so, not how many troops it lacks", () => {
  const world = generateWorld(2, { dynasty: 7, crownOfAges: true });
  const state = createGame(2, world, 0);
  const id = world.crown.throne;
  for (const r of world.regions) if (r.id !== id) state.owner[r.id] = 0;
  const player = playerBattleStats(state, world, id);
  const enemy = { ...enemyBattleStats(world, state, id), troopMult: 6, capMult: 1, atk: 1, def: 1 };
  const battle = createBattle(buildArena(world, state.owner, id, player, enemy), player, enemy);
  const { gate, keep } = battle.arena.throne;
  Object.assign(battle.sites[gate], { owner: 0, troops: 600 }); // the Gate has fallen, and an army stands in it that the keep could not resist
  steps(battle, TICK_SEC);
  const warded = previewSend(battle, [gate], keep, 1);
  assert.deepEqual([warded.outcome, warded.warded, warded.short], ['fail', true, null]);
  battle.throne.borrow.n = THRONE.wardBorrows;
  const open = previewSend(battle, [gate], keep, 1);
  assert.deepEqual([open.outcome, open.warded], ['capture', false]);
});

// The scratch copy is kept for the whole battle (its routes are then built once) and shares the arena and the player's stats with it
test('all through real battles: the kept copy answers like a fresh one, and no rule writes to what it shares', () => {
  const freeze = (o) => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(freeze); } return o; };
  const boons = { phalanxMin: 40, phalanxDmgMult: 0.8, vanguardMult: 1.5, warlordEvery: 3, turncoatShare: 0.2, secondWindTroops: 10, hitRunSec: 5, hitRunMult: 1.3, scorchSec: 6, scorchDps: 3, sapperHexes: 4, sapperRangeMult: 0.7, martyrSurge: 0.3, martyrSec: 8, martyrAtkMult: 1.2 };
  let asked = 0;
  let chips = 0;
  const kinds = new Set();
  for (const [seed, dynasty, opts, pick] of [[3, 4, {}, (r) => r.twist], [11, 7, { crownOfAges: true }, (r) => r.throne], [12, 6, { archipelago: true }, (r) => r.id % 5 === 0]]) {
    const world = generateWorld(seed, { dynasty, ...opts });
    const base = createGame(seed, world, 0);
    base.dynasty.level = dynasty;
    const targets = world.regions.filter((r) => base.owner[r.id] !== 0 && pick(r)).slice(0, 8);
    for (const target of targets) {
      const owner = base.owner.map((o, id) => (target.neighbors.includes(id) ? 0 : o));
      if (!canBuildArena(world, owner, target.id)) continue;
      const enemy = enemyBattleStats(world, { ...base, owner }, target.id);
      const player = { ...playerBattleStats({ ...base, owner }, world, target.id), atk: enemy.atk, def: enemy.def, campTroops: 25 * enemy.troopMult, boons };
      const battle = createBattle(buildArena(world, owner, target.id, player, enemy), player, enemy);
      freeze(battle.arena);
      freeze(battle.player);
      kinds.add(target.throne ? 'throne' : target.twist || 'plain');
      const memo = {};
      for (let k = 0; k < 900 && !battle.result; k++) {
        for (const c of think(battle, battle.t)) issue(battle, c);
        for (const c of decide(battle, battle.t, memo)) issue(battle, c);
        if (k % 90 === 0) {
          const mine = battle.sites.filter((s) => s.owner === 0).map((s) => s.id).slice(0, 2);
          const foes = battle.sites.filter((s) => s.owner !== 0).map((s) => s.id);
          const to = foes[k / 90 % foes.length];
          assert.deepEqual(previewSend(battle, mine, to, 0.5), previewSend(copy(battle), mine, to, 0.5), `region ${target.id} of seed ${seed}, ${battle.t.toFixed(1)} s`);
          const threats = computeThreats(battle);
          assert.deepEqual([...threats], [...computeThreats(copy(battle))]);
          asked += 1;
          chips += threats.size;
        }
        step(battle, TICK_SEC);
      }
    }
  }
  assert.ok(asked >= 80 && chips >= 20 && kinds.size >= 5, `${asked} sends, ${chips} chips, ${[...kinds]}`);
});

// A slow phone plays a forecast over many frames (PLAN-PHASE17 17AG). Meanwhile the battle goes on, others are asked, and more orders are given
test('all through real battles: played in pieces while the battle goes on, both forecasts say what they would have said at once', () => {
  let ms = 0;
  const now = () => ms++; // a piece takes a millisecond: one to a frame
  const kinds = { capture: 0, fail: 0, reinforce: 0, noRoute: 0, chips: 0 };
  let longest = 0;
  for (const [seed, dynasty, opts, pick] of [[3, 4, {}, (r) => r.twist], [7, 3, {}, (r) => !r.twist], [11, 7, { crownOfAges: true }, (r) => r.throne], [12, 6, { archipelago: true }, (r) => r.id % 5 === 0]]) {
    const world = generateWorld(seed, { dynasty, ...opts });
    const base = createGame(seed, world, 0);
    base.dynasty.level = dynasty;
    for (const target of world.regions.filter((r) => base.owner[r.id] !== 0 && pick(r)).slice(0, 3)) {
      const owner = base.owner.map((o, id) => (target.neighbors.includes(id) ? 0 : o));
      if (!canBuildArena(world, owner, target.id)) continue;
      const enemy = enemyBattleStats(world, { ...base, owner }, target.id);
      const player = { ...playerBattleStats({ ...base, owner }, world, target.id), atk: enemy.atk, def: enemy.def, campTroops: 25 * enemy.troopMult };
      const battle = createBattle(buildArena(world, owner, target.id, player, enemy), player, enemy);
      const memo = {};
      const watch = createThreatWatch(now, 0);
      let send = null; // the one under way: { play, right, frames }
      let chips = { seen: watch({ squads: [] }, 0), right: null }; // the last whole answer, and what the one under way must say
      for (let k = 0; k < 500 && !battle.result; k++) {
        const where = `region ${target.id} of seed ${seed}, ${battle.t.toFixed(1)} s`;
        if (!send) {
          const mine = battle.sites.filter((s) => s.owner === 0).map((s) => s.id).slice(0, 2);
          const to = battle.sites.filter((s) => !mine.includes(s.id)).map((s) => s.id)[k % (battle.sites.length - mine.length)];
          send = { play: previewSlices(battle, mine, to, 0.5, null, 'drag'), right: previewSend(copy(battle), mine, to, 0.5), frames: 0 };
        }
        const { done, value } = send.play.next();
        send.frames += 1;
        if (value) assert.deepEqual({ ...value, short: null }, { ...send.right, short: null }, where); // also the answer it gives before the number is known
        if (done) {
          assert.equal(value.short, send.right.short, where);
          kinds[value.outcome] += 1;
          longest = Math.max(longest, send.frames);
          send = null;
        }
        chips.right ??= [...computeThreats(copy(battle))];
        const seen = watch(battle, 0);
        if (seen !== chips.seen) {
          assert.deepEqual([...seen], chips.right.filter(([id]) => battle.sites[id].owner === 0), where); // (less what has fallen while it was played)
          kinds.chips += seen.size;
          chips = { seen, right: null };
        }
        for (const c of think(battle, battle.t)) issue(battle, c);
        for (const c of decide(battle, battle.t, memo)) issue(battle, c);
        if (k % 7 === 3) { computeThreats(battle); previewSend(battle, [0], 1, 0.5); } // others ask in between
        step(battle, TICK_SEC);
      }
    }
  }
  assert.ok(kinds.capture > 40 && kinds.fail > 40 && kinds.chips > 300 && longest > 40, JSON.stringify({ ...kinds, longest }));
});
