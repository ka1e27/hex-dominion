// PLAN-PHASE25 25C: the three rivals of a first dynasty each have a move of their own, told before it comes. The Legion's Charge: a horn, then most of its men at one settlement of
// yours. The Covenant's Eye: the walls it rests over hold more, all their others less, and it follows your largest march. The Horde's Riders: a few fast men from everywhere at your
// weakest settlements. Every rule here has its own check; config/rivalMoves.js has the numbers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildArena, canBuildArena } from '../battle/arena.js';
import { createBattle, step, issue } from '../battle/sim.js';
import { PLAYER_OWNER } from '../battle/owner.js';
import { routeCost } from '../battle/routing.js';
import { siteDefence } from '../battle/combat.js';
import { think } from '../battle/ai.js';
import { stewardDecide } from '../battle/steward.js';
import { calledSquads, gathering, processRivalMove } from '../battle/rivalMoves.js';
import { generateWorld } from '../world/generate.js';
import { createGame, PLAYER_FACTION } from '../meta/state.js';
import { enemyBattleStats, playerBattleStats } from '../meta/progression.js';
import { BATTLE, SITE_TYPES, TICK_SEC } from '../config/battle.js';
import { RIVAL_MOVES } from '../config/rivalMoves.js';
import { MOVE_LINES } from '../config/leaders.js';
import { INTEL } from '../config/intel.js';
import { RULES } from '../app/tutorialRules.js';
import { TUTORIAL_STEPS } from '../scenes/timing.js';

const FACTION = { charge: 2, eye: 3, riders: 4 };

/** A region of the rival with `move`, all its neighbours the player's, who holds nothing but the War Camp: { battle, foe, theirs }. Nobody thinks in it: only the move itself happens. */
function rivalBattle(move, { sites = 4, capital = false, seed = 1 } = {}) {
  for (let s = seed; s < seed + 30; s++) {
    const world = generateWorld(s);
    const state = createGame(s, world, 0);
    for (const r of world.regions) {
      if (r.faction !== FACTION[move] || (r.twist && !capital) || r.type || !!r.isCapital !== capital) continue;
      const st = structuredClone(state);
      for (const n of r.neighbors) st.owner[n] = PLAYER_FACTION;
      if (!canBuildArena(world, st.owner, r.id)) continue;
      const player = playerBattleStats(st, world, r.id);
      const enemy = enemyBattleStats(world, st, r.id);
      const battle = createBattle(buildArena(world, st.owner, r.id, player, enemy), player, enemy);
      const foe = battle.arena.enemyFaction;
      for (const x of battle.sites) if (x.owner === PLAYER_OWNER && x.type !== 'camp') x.owner = 1;
      const theirs = battle.sites.filter((x) => x.owner === foe);
      if (theirs.length >= sites) return { battle, foe, theirs, world, state: st, id: r.id };
    }
  }
  throw new Error('no such region');
}
const take = (site, troops = 5) => { site.owner = PLAYER_OWNER; site.troops = troops; };
function run(battle, sec, each = null) {
  const log = [];
  const until = battle.t + sec;
  while (battle.t < until - 1e-9 && !battle.result) {
    if (each) each(battle);
    step(battle, TICK_SEC);
    for (const e of battle.events) log.push({ ...e, t: battle.t });
  }
  return log;
}
const calls = (log) => log.filter((e) => e.type === 'rivalMove');
const marches = (log) => log.filter((e) => e.type === 'send' && e.move);
const near = (a, b, eps, what) => assert.ok(Math.abs(a - b) <= eps, `${what}: ${a}, expected ${b}`);

test('who has which move: the three rivals from the second ring on, their capitals more often; never the Free Folk, never in the Lair', () => {
  let capitals = 0;
  for (const seed of [1, 2, 3]) {
    const world = generateWorld(seed);
    const state = createGame(seed, world, 0);
    for (const r of world.regions) {
      const e = enemyBattleStats(world, state, r.id);
      const want = state.owner[r.id] >= 2 && state.owner[r.id] <= 4 && r.type !== 'dragon' ? RIVAL_MOVES.byPersonality[world.factions[state.owner[r.id]].personality] : undefined;
      assert.equal(e.move, r.tier >= RIVAL_MOVES.fromTier ? want : undefined, `seed ${seed}, ${r.name}`);
      assert.equal(e.moveEvery, want && r.isCapital ? RIVAL_MOVES.capitalEvery : undefined, `seed ${seed}, ${r.name}`);
      capitals += want && r.isCapital ? 1 : 0;
      if (r.type === 'dragon' || !want) continue;
      assert.equal(enemyBattleStats({ ...world, regions: world.regions.map((x) => (x.id === r.id ? { ...x, type: 'dragon' } : x)) }, state, r.id).move, undefined, 'the same region as a Lair');
      assert.equal(enemyBattleStats({ ...world, regions: world.regions.map((x) => (x.id === r.id ? { ...x, tier: 1 } : x)) }, state, r.id).move, undefined, 'the same region in the first ring');
    }
  }
  assert.equal(capitals, 9);
});

test('the Charge: a horn, five seconds, then most of every garrison at one settlement of yours', () => {
  const { battle, foe, theirs } = rivalBattle('charge');
  const cfg = RIVAL_MOVES.charge;
  const grace = battle.enemy.graceSec;
  assert.equal(calls(run(battle, grace + cfg.firstSec + 12)).length, 0, 'you hold nothing but War Camps: no horn');
  const mine = theirs.find((s) => s.type !== 'keep');
  take(mine, 20);
  const before = battle.t;
  const log = run(battle, cfg.lookSec + 0.5);
  const [call] = calls(log);
  assert.ok(call, 'it looks again soon');
  assert.ok(call.t - before <= cfg.lookSec + 0.1);
  assert.deepEqual([call.move, call.stage, call.to], ['charge', 'call', [mine.id]]);
  const from = battle.sites.filter((s) => s.owner === foe && s.type !== 'gate');
  assert.deepEqual([...call.from].sort((a, b) => a - b), from.map((s) => s.id), 'every one of their settlements');
  near(call.at - call.t, cfg.warnSec, 0.1, 'told this long before');
  assert.equal(marches(log).length, 0, 'nobody has left yet');
  assert.equal(gathering(battle), true);
  const planned = new Map(calledSquads(battle).map((q) => [q.from, q]));
  const gone = marches(run(battle, call.at - battle.t + 0.1));
  assert.deepEqual(gone.map((e) => [e.move, e.to]), from.map(() => ['charge', mine.id]));
  for (const e of gone) {
    const s = battle.sites[e.from];
    near(e.count / (e.count + s.troops), s.type === 'keep' ? cfg.keepShare : cfg.share, 0.06, `share of the ${s.type}`);
    near(planned.get(e.from).count, e.count, 3, 'what a General was told');
    near(planned.get(e.from).inSec, call.at - call.t + routeCost(battle, foe, e.from, mine.id) / (BATTLE.baseSpeed * battle.enemy.speed), 4.5, 'and when they are there');
  }
  assert.equal(gathering(battle), false);
  assert.deepEqual(calledSquads(battle), []);
  assert.equal(battle.move.stage, 'wait');
  near(battle.move.at - battle.t, cfg.everySec, 0.2, 'the next horn');
});

test('the Charge goes for what is worth most for the men it takes, never for a War Camp, and stays with its target while it is yours', () => {
  const { battle, theirs } = rivalBattle('charge');
  const [a, b] = theirs.filter((s) => s.type !== 'keep');
  battle.t = battle.enemy.graceSec + RIVAL_MOVES.charge.firstSec;
  for (const s of battle.sites) if (s.owner === PLAYER_OWNER) s.troops = 1; // the War Camp would fall the easiest
  take(a, 400);
  take(b, 3);
  const [call] = calls(run(battle, 0.1));
  assert.deepEqual(call.to, [b.id], 'the weak one');
  b.troops = 900; // you send men there: they come all the same, that is the answer to it
  a.troops = 1;
  assert.ok(marches(run(battle, 5.2)).every((e) => e.to === b.id));

  const two = rivalBattle('charge');
  const [c, d] = two.theirs.filter((s) => s.type !== 'keep');
  two.battle.t = two.battle.enemy.graceSec + RIVAL_MOVES.charge.firstSec;
  take(c, 400);
  take(d, 3);
  const [first] = calls(run(two.battle, 0.1));
  assert.deepEqual(first.to, [d.id]);
  d.owner = two.foe; // they have it back before the men leave: nobody marches on a settlement that was not told, the horn sounds again for the other one
  const { lookSec, warnSec } = RIVAL_MOVES.charge;
  const after = run(two.battle, warnSec + lookSec + 0.5);
  assert.deepEqual([marches(after).length, calls(after).map((e) => e.to)], [0, [[c.id]]]);
  const gone = marches(run(two.battle, warnSec));
  assert.ok(gone.length && gone.every((e) => e.to === c.id));
});

test('Riders go only where it was told: with every one of those settlements lost they wait, and call again', () => {
  const { battle, foe, theirs } = rivalBattle('riders', { sites: 5 });
  const { firstSec, lookSec, warnSec } = RIVAL_MOVES.riders;
  battle.t = battle.enemy.graceSec + firstSec;
  const [a, b] = theirs.filter((s) => s.type !== 'keep');
  for (const s of battle.sites) if (s.owner === PLAYER_OWNER) s.owner = 1; // (not the War Camps now)
  take(a, 3);
  const [first] = calls(run(battle, 0.1));
  assert.deepEqual(first.to, [a.id]);
  a.owner = foe;
  take(b, 3);
  const after = run(battle, warnSec + lookSec + 0.5);
  assert.deepEqual([marches(after).length, calls(after).map((e) => e.to)], [0, [[b.id]]]);
  assert.ok(marches(run(battle, warnSec)).some((e) => e.to === b.id));
});

test('no horn for a handful of men; a stormed settlement keeps its men', () => {
  const { battle, theirs } = rivalBattle('charge');
  const mine = theirs.find((s) => s.type !== 'keep');
  battle.t = battle.enemy.graceSec + RIVAL_MOVES.charge.firstSec;
  take(mine, 5);
  const others = theirs.filter((s) => s !== mine);
  const hold = (n) => () => { for (const s of others) s.troops = n; };
  assert.equal(calls(run(battle, 9, hold(1.4))).length, 0, 'one man each');
  const kept = others.find((s) => s.type !== 'keep');
  kept.troops = 90;
  battle.move.at = battle.t;
  kept.assault = { owner: PLAYER_OWNER, troops: 5, units: 5 };
  for (const s of others) if (s !== kept) s.troops = 60;
  battle.events = [];
  processRivalMove(battle, battle.t);
  const [call] = calls(battle.events);
  assert.ok(call);
  assert.equal(call.from.includes(kept.id), false);
});

test('while the Legion gathers its AI opens no other attack; before and after it does', () => {
  const sends = (stage) => {
    const { battle, theirs, foe } = rivalBattle('charge');
    const mine = theirs.filter((s) => s.type !== 'keep').slice(0, 1);
    take(mine[0], 1);
    battle.t = 200;
    battle.move = stage === 'called' ? { stage, at: 230, to: [mine[0].id], from: [], for: [] } : { stage, at: 900 };
    let n = 0;
    for (let t = 200; t < 212; t += TICK_SEC) n += think(battle, t).filter((c) => c.type === 'send' && battle.sites[c.to ?? c.target]?.owner === PLAYER_OWNER && c.owner === foe).length;
    return n;
  };
  assert.equal(sends('called'), 0);
  assert.ok(sends('wait') > 0);
});

test('the Riders: from every settlement a few at a gallop, at your three weakest, the War Camp among them', () => {
  const { battle, foe, theirs } = rivalBattle('riders', { sites: 5 });
  const cfg = RIVAL_MOVES.riders;
  const took = theirs.filter((s) => s.type !== 'keep').slice(0, 3);
  took.forEach((s, i) => take(s, 30 + i));
  const camp = battle.sites.find((s) => s.type === 'camp' && s.owner === PLAYER_OWNER);
  camp.troops = 10;
  for (const s of battle.sites) if (s.owner === PLAYER_OWNER && s !== camp && !took.includes(s)) s.troops = 500;
  battle.t = battle.enemy.graceSec + cfg.firstSec - 0.3;
  assert.equal(calls(run(battle, 0.2)).length, 0);
  const [call] = calls(run(battle, 0.3));
  assert.deepEqual([call.move, call.stage], ['riders', 'call']);
  near(call.at - call.t, cfg.warnSec, 0.1, 'told this long before');
  const weakest = [camp, took[0], took[1]].map((s) => s.id);
  assert.ok(call.to.length >= 2 && call.to.every((id) => weakest.includes(id)), `${call.to} of ${weakest}`);
  const plain = battle.sites.filter((s) => s.owner === foe).length;
  const gone = marches(run(battle, cfg.warnSec + 0.1));
  assert.ok(gone.length >= 2 && gone.length <= plain);
  for (const e of gone) {
    near(e.count / (e.count + battle.sites[e.from].troops), cfg.share, 0.08, 'share');
    const q = battle.squads.find((x) => x.from === e.from && x.to === e.to);
    assert.equal(q.speedMult, cfg.speed);
  }
  near(battle.move.at - battle.t, cfg.everySec, 0.4, 'the next ones');
  // a settlement with almost nobody in it sends nobody
  battle.move = { stage: 'wait', at: battle.t };
  const few = battle.sites.find((s) => s.owner === foe && s.type !== 'keep');
  few.troops = cfg.minTroops - 1;
  step(battle, TICK_SEC);
  const [again] = calls(battle.events);
  assert.ok(again && !again.from.includes(few.id));
});

test('at a capital the next move comes sooner', () => {
  const { battle, theirs } = rivalBattle('charge', { capital: true });
  battle.t = battle.enemy.graceSec + RIVAL_MOVES.charge.firstSec;
  take(theirs.find((s) => s.type !== 'keep' && s.type !== 'gate'), 8);
  const log = run(battle, RIVAL_MOVES.charge.warnSec + 0.2);
  assert.ok(marches(log).length);
  near(battle.move.at - battle.t, RIVAL_MOVES.charge.everySec * RIVAL_MOVES.capitalEvery, 0.3, 'the next horn');
});

/** Sends a squad of `n` of yours from the War Camp to `to` without waiting for anything. */
function marchOn(battle, to, n) {
  const camp = battle.sites.find((s) => s.type === 'camp' && s.owner === PLAYER_OWNER);
  camp.troops = n * 2;
  issue(battle, { type: 'send', owner: PLAYER_OWNER, from: [camp.id], to: to.id, fraction: 0.5 });
  step(battle, TICK_SEC); // orders are carried out in the next tick
}

test('the Eye: it rests over the keep, the walls under it hold more and all their others less; yours never', () => {
  const { battle, foe, theirs } = rivalBattle('eye');
  const cfg = RIVAL_MOVES.eye;
  step(battle, TICK_SEC);
  const keep = theirs.find((s) => s.type === 'keep');
  assert.deepEqual([battle.move.stage, battle.move.site], ['rests', keep.id]);
  const plain = (s) => SITE_TYPES[s.type].def * (s.defMult ?? 1);
  for (const s of battle.sites) near(siteDefence(s) / plain(s), s === keep ? cfg.def : s.owner === foe ? cfg.away : 1, 1e-9, `${s.type} ${s.owner}`);
  const mine = theirs.find((s) => s !== keep);
  take(mine);
  step(battle, TICK_SEC);
  assert.equal(siteDefence(mine), plain(mine), 'one you took is yours, as it was built');
});

test('the Eye follows your largest march, guards nothing on its way, and sees nothing after the settlement under it fell', () => {
  const { battle, foe, theirs } = rivalBattle('eye', { sites: 4 });
  const cfg = RIVAL_MOVES.eye;
  const keep = theirs.find((s) => s.type === 'keep');
  const camp = battle.sites.find((s) => s.type === 'camp' && s.owner === PLAYER_OWNER);
  const [far, other] = theirs.filter((s) => s !== keep && Number.isFinite(routeCost(battle, PLAYER_OWNER, camp.id, s.id))).sort((a, b) => routeCost(battle, PLAYER_OWNER, camp.id, b.id) - routeCost(battle, PLAYER_OWNER, camp.id, a.id));
  const calm = run(battle, battle.enemy.graceSec + cfg.lookSec + 3);
  assert.equal(calls(calm).length, 0, 'nobody marches: it stays');
  battle.move.at = battle.t + 0.4;
  for (const s of theirs) s.troops = 300;
  marchOn(battle, other, 20);
  marchOn(battle, far, 60);
  const [glide] = calls(run(battle, 0.5));
  assert.deepEqual([glide.stage, glide.site, glide.to], ['glide', keep.id, far.id], 'the larger one');
  for (const s of battle.sites.filter((x) => x.owner === foe)) assert.equal(s.eyeDef, cfg.away, 'on its way it guards nothing');
  const [rest] = calls(run(battle, cfg.glideSec + 0.1));
  assert.deepEqual([rest.stage, rest.site], ['rest', far.id]);
  assert.equal(far.eyeDef, cfg.def);
  assert.equal(keep.eyeDef, cfg.away);
  take(far);
  const [blind] = calls(run(battle, 0.1));
  assert.deepEqual([blind.stage, blind.site], ['blind', far.id]);
  assert.equal(calls(run(battle, cfg.blindSec - 0.3)).length, 0);
  const [back] = calls(run(battle, 0.5));
  assert.equal(back.stage, 'glide');
  const goal = battle.sites[back.to];
  take(goal); // it falls before the Eye is there: on to another of theirs
  const next = calls(run(battle, cfg.glideSec + 0.3));
  assert.deepEqual(next.map((e) => e.stage), ['glide']);
  assert.equal(battle.sites[next[0].to].owner, foe);
});

test('the Eye closes when one settlement is left, and opens when they have another again', () => {
  const { battle, foe, theirs } = rivalBattle('eye');
  step(battle, TICK_SEC);
  const keep = theirs.find((s) => s.type === 'keep');
  for (const s of theirs) if (s !== keep) take(s, 50);
  const shut = calls(run(battle, 0.2));
  assert.deepEqual(shut.map((e) => e.stage), ['shut'], 'said once');
  assert.equal(keep.eyeDef, RIVAL_MOVES.eye.away, 'the last one is not guarded');
  const back = theirs.find((s) => s !== keep);
  back.owner = foe;
  assert.deepEqual(calls(run(battle, 0.1)).map((e) => e.stage), ['rest']);
  assert.equal(keep.eyeDef, RIVAL_MOVES.eye.def);
});

test('a battle with a called move out of a save plays on the same; one saved by the version before has no move', () => {
  for (const move of ['charge', 'riders', 'eye']) {
    const { battle, theirs } = rivalBattle(move);
    take(theirs.find((s) => s.type !== 'keep'), 9);
    battle.t = battle.enemy.graceSec + 21;
    for (let i = 0; i < 24; i++) step(battle, TICK_SEC);
    assert.ok(battle.move, move);
    const copy = JSON.parse(JSON.stringify(battle));
    for (const b of [battle, copy]) for (let i = 0; i < 400; i++) { for (const c of think(b, b.t)) issue(b, c); step(b, TICK_SEC); }
    assert.deepEqual(JSON.parse(JSON.stringify(copy.sites)), JSON.parse(JSON.stringify(battle.sites)), move);
    const old = rivalBattle(move).battle;
    delete old.enemy.move;
    assert.equal(calls(run(old, 60)).length, 0);
    assert.equal(old.move, undefined);
    assert.ok(old.sites.every((s) => s.eyeDef === undefined));
  }
});

test('a General alone hears the horn: looks at once, sends help that is enough, or strikes the walls left empty', () => {
  const set = (helpers, there = 20, easy = 0) => {
    const { battle, theirs, foe } = rivalBattle('charge', { sites: 5 });
    const rest = theirs.filter((s) => s.type !== 'keep');
    const target = rest[0];
    for (const s of battle.sites) s.troops = s.owner === foe ? 60 : 2;
    take(target, there);
    if (easy) for (const s of battle.sites) if (s.owner !== PLAYER_OWNER) s.troops = s.owner === foe && s.type !== 'keep' ? easy : 900;
    for (const s of battle.sites) if (s.type === 'camp' && s.owner === PLAYER_OWNER) s.troops = helpers;
    battle.t = 60;
    battle.move = { stage: 'wait', at: 60 };
    const memo = { nextThink: 64, lastAct: 60 };
    assert.deepEqual(stewardDecide(battle, 60, memo, 'captain'), [], 'not its turn to look yet');
    step(battle, TICK_SEC);
    assert.equal(battle.move.stage, 'called');
    assert.deepEqual(battle.move.to, [target.id]);
    const orders = stewardDecide(battle, battle.t, memo, 'captain').filter((c) => c.type === 'send');
    return { battle, target, orders, memo, foe };
  };
  const strong = set(2000);
  const help = strong.orders.filter((c) => c.to === strong.target.id);
  assert.ok(help.length, 'help is sent at the horn, not when they stand before the walls');
  assert.deepEqual(stewardDecide(strong.battle, strong.battle.t, strong.memo, 'captain'), [], 'one horn wakes it once');
  // nothing can save it: its men do not wait for the end there, and do not run home either: they take what they can
  const lost = set(2, 110, 8);
  const go = lost.orders.filter((c) => c.from.includes(lost.target.id));
  assert.equal(go.length, 1, JSON.stringify(lost.orders));
  assert.notEqual(lost.battle.sites[go[0].to].owner, PLAYER_OWNER);
  assert.ok(go[0].fraction > 0.5, 'most of them');
});

test('what each leader says, the three hints and the card\'s one line', () => {
  for (const move of Object.values(RIVAL_MOVES.byPersonality)) {
    assert.ok(MOVE_LINES[move].length >= 3 && MOVE_LINES[move].every((l) => l.length <= 70), move);
    assert.ok(INTEL.personalityLines[move].length <= 56, move);
  }
  const facts = (rivalMove) => ({ live: true, rivalMove });
  for (const [id, move] of [['X1', 'charge'], ['X2', 'eye'], ['X3', 'riders']]) {
    assert.equal(!!RULES[id](facts(move)), true, id);
    assert.equal(!!RULES[id](facts(null)), false, id);
    assert.equal(!!RULES[id]({ ...facts(move), live: false }), false, id);
    assert.equal(TUTORIAL_STEPS.find((s) => s.id === id).anchor, move);
  }
});
