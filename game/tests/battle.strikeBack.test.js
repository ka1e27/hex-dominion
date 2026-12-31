// PLAN-PHASE23 23F: the Free Folk strike back. Once a battle, from the second ring on, their keep answers your first capture: told first, then half its
// garrison marches on the weakest settlement you took. Never in the first ring, never by a rival, never twice, and never with men the keep needs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildArena, canBuildArena } from '../battle/arena.js';
import { createBattle, step } from '../battle/sim.js';
import { PLAYER_OWNER } from '../battle/owner.js';
import { canRoute } from '../battle/routing.js';
import { strikeBackTarget } from '../battle/strikeBack.js';
import { generateWorld } from '../world/generate.js';
import { createGame, PLAYER_FACTION } from '../meta/state.js';
import { enemyBattleStats, playerBattleStats } from '../meta/progression.js';
import { STRIKE_BACK, TICK_SEC } from '../config/battle.js';
import { STRIKE_BACK_LINES, VOICE } from '../config/leaders.js';
import { RULES } from '../app/tutorialRules.js';

/** A Free Folk region of the second ring with its neighbours held by the player: { battle, keep, own } with nothing moving yet. */
function folkBattle({ tier = 2, seed = 1, id = null } = {}) {
  const world = generateWorld(seed);
  const state = createGame(seed, world, 0);
  for (const r of world.regions) {
    if (r.tier !== tier || r.faction !== 1 || r.twist || r.type || (id != null && r.id !== id)) continue;
    const s = structuredClone(state);
    for (const n of r.neighbors) s.owner[n] = PLAYER_FACTION;
    if (!canBuildArena(world, s.owner, r.id)) continue;
    const player = playerBattleStats(s, world, r.id);
    const enemy = enemyBattleStats(world, s, r.id);
    const battle = createBattle(buildArena(world, s.owner, r.id, player, enemy), player, enemy);
    const keep = battle.sites.find((x) => x.type === 'keep' && x.owner !== PLAYER_OWNER);
    const theirs = battle.sites.filter((x) => x.owner === battle.arena.enemyFaction && x !== keep);
    if (keep && theirs.length >= 2) return { battle, keep, theirs };
  }
  throw new Error('no such region');
}
/** Hands a settlement to the player as a capture would (the sim's own rule only asks who holds it). */
function take(battle, site, troops = 5) {
  site.owner = PLAYER_OWNER;
  site.troops = troops;
}
function run(battle, sec) {
  const log = [];
  const until = battle.t + sec;
  while (battle.t < until - 1e-9 && !battle.result) {
    step(battle, TICK_SEC);
    for (const e of battle.events) log.push({ ...e, t: battle.t });
  }
  return log;
}
const strikes = (log) => log.filter((e) => e.type === 'send' && e.strikeBack);
const calls = (log) => log.filter((e) => e.type === 'strikeBack');

test('the keep answers the first capture: a call, then half its garrison marches on the weakest settlement taken', () => {
  const { battle, keep, theirs } = folkBattle();
  assert.equal(battle.enemy.strikesBack, true);
  assert.equal(strikes(run(battle, 20)).length + calls(run(battle, 1)).length, 0, 'nobody took anything: nobody comes');
  assert.equal(battle.strikeBack, undefined);
  take(battle, theirs[0], 9);
  take(battle, theirs[1], 4);
  const reach = theirs.slice(0, 2).filter((s) => canRoute(battle, battle.arena.enemyFaction, keep.id, s.id)).sort((a, b) => a.troops - b.troops);
  assert.ok(reach.length, 'the keep can march on one of them');
  const t0 = battle.t;
  const first = run(battle, STRIKE_BACK.afterSec + STRIKE_BACK.warnSec / 2);
  assert.equal(calls(first).length, 1);
  assert.equal(calls(first)[0].to, reach[0].id, 'the weakest one');
  assert.equal(calls(first)[0].site, keep.id);
  assert.ok(calls(first)[0].t - t0 >= STRIKE_BACK.afterSec - 1e-6, 'not at once');
  assert.equal(strikes(first).length, 0, 'told before it marches');
  assert.equal(strikeBackTarget(battle), reach[0]);
  // another one is weaker now: the one that was told is still the one they march on
  const other = theirs.slice(0, 2).find((s) => s !== reach[0]);
  other.troops = 0.5;
  const before = keep.troops;
  const second = run(battle, STRIKE_BACK.warnSec);
  assert.equal(strikes(second).length, 1);
  assert.equal(strikes(second)[0].to, reach[0].id, 'as told');
  assert.ok(Math.abs(strikes(second)[0].count - before * STRIKE_BACK.share) <= 2, `half of ${before}, sent ${strikes(second)[0].count}`);
  assert.ok(strikes(second)[0].t - calls(first)[0].t >= STRIKE_BACK.warnSec - TICK_SEC - 1e-6, 'the warning is as long as it says');
  assert.equal(strikeBackTarget(battle)?.id, reach[0].id, 'under the strike while the squad is on the road');
});

test('a settlement the keep has no way to is left alone, however weak: it marches on one it can reach', () => {
  const { battle, keep, theirs } = folkBattle({ seed: 3, id: 7 }); // Free Folk, second ring: one of its three lies behind the other two
  for (const s of theirs) take(battle, s, 20);
  const cut = theirs.filter((s) => !canRoute(battle, battle.arena.enemyFaction, keep.id, s.id));
  assert.ok(cut.length && cut.length < theirs.length, `${cut.length} of ${theirs.length} out of reach`);
  for (const s of cut) s.troops = 1;
  const log = run(battle, STRIKE_BACK.afterSec + STRIKE_BACK.warnSec + 0.5);
  assert.equal(strikes(log).length, 1);
  assert.ok(!cut.some((s) => s.id === calls(log)[0].to));
});

test('once a battle, and the target is free again when the squad is gone', () => {
  const { battle, theirs, keep } = folkBattle();
  for (const s of theirs) take(battle, s, 60);
  const log = run(battle, 60);
  assert.equal(strikes(log).length, 1);
  assert.equal(calls(log).length, 1);
  assert.equal(battle.squads.filter((s) => s.id === battle.strikeBack.squad).length, 0);
  assert.equal(strikeBackTarget(battle), null);
  assert.ok(keep.owner !== PLAYER_OWNER);
});

test('the keep keeps its men while it is stormed or nearly empty; stormed after the call, nobody marches', () => {
  const a = folkBattle();
  take(a.battle, a.theirs[0]);
  a.keep.troops = STRIKE_BACK.minTroops / STRIKE_BACK.share - 2; // regrows over the next seconds
  a.battle.sites.forEach((s) => { if (s === a.keep) s.growth = 0; });
  assert.equal(calls(run(a.battle, STRIKE_BACK.afterSec + 2)).length, 0, 'too few to spare');
  assert.equal(a.battle.strikeBack.stage, 'wait', 'it waits');
  a.keep.troops = 40;
  assert.equal(calls(run(a.battle, 0.2)).length, 1, 'and calls as soon as it has them');

  const b = folkBattle();
  take(b.battle, b.theirs[0], 5);
  run(b.battle, STRIKE_BACK.afterSec + 0.5);
  assert.equal(b.battle.strikeBack.stage, 'warned');
  const camp = b.battle.sites.find((s) => s.type === 'camp');
  b.keep.troops = 3000; // a storm that is still going on when the call runs out
  b.battle.squads.push({ id: 999, owner: PLAYER_OWNER, count: 500, from: camp.id, to: b.keep.id, path: [b.keep.tile], seg: 0, prog: 0.95, state: 'march', foe: null });
  assert.equal(strikes(run(b.battle, STRIKE_BACK.warnSec)).length, 0);
  assert.ok(b.keep.assault, 'still stormed');
  assert.equal(b.battle.strikeBack.stage, 'done', 'and it does not try again');
  assert.equal(strikeBackTarget(b.battle), null);
});

test('who strikes back: the Free Folk from the second ring on, no one else; an old battle in progress goes on as it began', () => {
  const seen = { yes: 0, first: 0, rival: 0 };
  for (const seed of [1, 2, 3]) {
    const world = generateWorld(seed);
    const state = createGame(seed, world, 0);
    for (const r of world.regions) {
      if (r.tier < 1) continue;
      const e = enemyBattleStats(world, state, r.id);
      const kind = r.faction !== 1 ? 'rival' : r.tier < STRIKE_BACK.fromTier ? 'first' : 'yes';
      assert.equal(e.strikesBack, kind === 'yes' ? true : undefined, `seed ${seed}, ${r.name} (${kind})`);
      seen[kind] += 1;
    }
  }
  assert.ok(seen.yes > 2 && seen.first > 2 && seen.rival > 5, JSON.stringify(seen));
  const { battle, theirs } = folkBattle();
  delete battle.enemy.strikesBack; // a battle saved by the version before
  take(battle, theirs[0]);
  const log = run(battle, 15);
  assert.equal(calls(log).length + strikes(log).length, 0);
  assert.equal(battle.strikeBack, undefined);
});

test('a battle saved between the call and the march goes on the same', () => {
  const { battle, theirs } = folkBattle();
  take(battle, theirs[0]);
  run(battle, STRIKE_BACK.afterSec + 1);
  assert.equal(battle.strikeBack.stage, 'warned');
  const copy = JSON.parse(JSON.stringify(battle));
  const a = run(battle, 20);
  const b = run(copy, 20);
  assert.deepEqual(strikes(b).map((e) => [e.to, e.count, e.t]), strikes(a).map((e) => [e.to, e.count, e.t]));
  assert.equal(strikes(a).length, 1);
});

test('what is said: the hint while the strike is on its way, and lines that fit the banner', () => {
  assert.ok(RULES.V6({ live: true, strikeBack: true }));
  assert.ok(!RULES.V6({ live: true, strikeBack: false }));
  assert.ok(!RULES.V6({ live: false, strikeBack: true }));
  assert.ok(STRIKE_BACK_LINES.length >= 4 && new Set(STRIKE_BACK_LINES).size === STRIKE_BACK_LINES.length);
  for (const l of STRIKE_BACK_LINES) assert.ok(l.length <= VOICE.maxLineChars && !l.includes('{'), l);
});
