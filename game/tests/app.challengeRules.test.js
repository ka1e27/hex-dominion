// What holds in a challenge as in the realm, and what does not (PLAN-PHASE17 17AF): the Conquest Streak ends with a lost attack there too, where no gold is paid
// nobody speaks of it (all it does is raise bounties), no contract hears of a battle, and no hint ever shows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGoals } from '../app/goals.js';
import { createTutorialController } from '../app/tutorial.js';
import { TUTORIAL_STEPS } from '../scenes/timing.js';
import { SCENARIO_LIST } from '../config/scenarios.js';
import { FEATURES } from '../config/features.js';
import { createChallengeGame } from '../meta/challenges.js';
import { scenarioSpec } from '../meta/scenarios.js';
import { conquestBounty } from '../meta/progression.js';
import { paysGold } from '../meta/economy.js';
import { onStreakConquest, streakInfo } from '../meta/streak.js';
import { PLAYER_FACTION } from '../meta/state.js';

const start = (id) => createChallengeGame('scenario', scenarioSpec(id), { nowMs: 1.8e12 });
/** The goals as the shell wires them in a challenge, with what they say. */
function goalsOf({ state, world }) {
  const said = [];
  const goals = createGoals({ getState: () => state, getWorld: () => world, ui: { toasts: { update: (t) => said.push(t.message) } }, services: { inChallenge: () => !!state.challenge } });
  return { goals, said };
}
const SUMMARY = Object.freeze({ durationSec: 60, captured: 2, killed: 40, lost: 10, crowns: 0 });
const lostAttack = (result) => [{ kind: 'attack', result, regionId: 3, commander: 'marshal', summary: SUMMARY }, { kind: 'attack' }];

test('Kingmaker: an attack lost or given up ends the streak, as the question before it says', () => {
  for (const result of ['lose', 'retreat']) {
    const game = start('kingmaker');
    const { goals, said } = goalsOf(game);
    onStreakConquest(game.state);
    onStreakConquest(game.state);
    onStreakConquest(game.state);
    assert.equal(goals.hudData().streak.count, 3, 'the flame burns there');
    assert.match(goals.retreatWarning(), /^Retreating ends your conquest streak\. \(3 in a row, bounty ×1\.2\)$/);
    const target = game.world.regions.find((r) => game.state.owner[r.id] !== PLAYER_FACTION && r.neighbors.some((n) => game.state.owner[n] === PLAYER_FACTION));
    const before = conquestBounty(game.state, game.world, target.id);
    goals.onFinished(...lostAttack(result));
    assert.equal(streakInfo(game.state).count, 0, `${result}: it is over (it went on, and every later bounty with it)`);
    assert.deepEqual(said, ['Streak broken: 3 conquests in a row.']);
    assert.equal(goals.hudData().streak, null, 'the flame is out');
    assert.equal(goals.retreatWarning(), '', 'and there is nothing left to warn of');
    assert.ok(conquestBounty(game.state, game.world, target.id) < before, 'the next bounty is one without a streak');
  }
});

test('a battle in a challenge is no contract\'s: not even on a board that the version before this one opened in a run it saved', () => {
  for (const inside of [false, true]) {
    const game = start('kingmaker');
    if (!inside) game.state.challenge = null; // (the same contract in a realm: it counts, so the test asks for something real)
    const slot = () => ({ id: 7, kind: 'noPowers', params: {}, goal: 1, progress: 0, reward: { gold: 90, renown: 0, xp: 0 } });
    Object.assign(game.state.bounties, { unlocked: true, slots: [slot(), slot(), slot()].map((c, i) => ({ ...c, id: 7 + i })) });
    const { goals, said } = goalsOf(game);
    const gold = game.state.gold;
    goals.onFinished({ kind: 'attack', result: 'win', regionId: 3, commander: null, summary: { ...SUMMARY, kind: 'attack', won: true, powersUsed: 0 } }, { kind: 'attack' });
    assert.equal(game.state.gold > gold, !inside, inside ? 'no contract pays into the score of a challenge' : 'in the realm it is fulfilled and paid');
    assert.equal(said.length > 0, !inside, said.join(' | '));
  }
});

test('where no gold is paid the streak does nothing, and nothing speaks of it: no flame, no warning, no word at its end', () => {
  for (const s of SCENARIO_LIST) {
    const game = start(s.id);
    if (paysGold(game.state)) { assert.equal(s.id, 'kingmaker'); continue; }
    const { goals, said } = goalsOf(game);
    onStreakConquest(game.state);
    onStreakConquest(game.state);
    assert.equal(goals.hudData().streak, null, `${s.id}: no flame ("×1.1 · 2" of a bounty of 0)`);
    assert.equal(goals.retreatWarning(), '', `${s.id}: the Retreat question said "bounty ×1.1"`);
    goals.onStreakEnded({ was: 2, reason: 'expired' });
    goals.onFinished(...lostAttack('lose'));
    assert.deepEqual(said, [], s.id);
    assert.equal(streakInfo(game.state).count, 0, `${s.id}: the rule holds all the same`);
  }
});

test('no hint in a challenge, whatever was seen and done there: a step for later dynasties showed once the War Council had been opened', () => {
  const always = new Proxy({}, { get: () => true });
  for (const s of SCENARIO_LIST) {
    const { state } = start(s.id);
    assert.deepEqual([state.tutorial.done, state.settings.hints !== false], [true, true], 'its hints are on, its tutorial done');
    const tut = createTutorialController({ getState: () => state });
    const seenOn = new Set(TUTORIAL_STEPS.flatMap((d) => d.seenOn));
    for (const event of ['', ...seenOn]) {
      state.tutorial.seen = {};
      if (event) tut.notify(event);
      for (const scene of new Set(TUTORIAL_STEPS.map((d) => d.scene))) {
        assert.equal(tut.anyPending(scene), false, `${s.id}, ${scene}, after "${event}"`);
        const facts = new Proxy({ scene, features: always, calmSec: 99 }, { get: (o, k) => (k in o ? o[k] : true), has: () => true });
        assert.equal(tut.pick(facts), null, `${s.id}, ${scene}, after "${event}"`);
      }
    }
  }
});

test('a Bandit Hold promises a bounty only where one is paid; its Renown is real everywhere', () => {
  const { typeText, typeTextNoGold } = FEATURES.copy;
  assert.match(typeText.bandit, /bounty x2/);
  assert.ok(!/bounty|gold/i.test(typeTextNoGold.bandit), typeTextNoGold.bandit);
  assert.match(typeTextNoGold.bandit, /^Veteran Bandit Camp; \+2 Renown$/);
  // the regions of the scenarios that pay nothing: any other type to conquer there that speaks of gold would need its own words as well
  for (const s of SCENARIO_LIST) {
    const { state, world } = start(s.id);
    if (paysGold(state)) continue;
    for (const r of world.regions) if (r.type && state.owner[r.id] !== PLAYER_FACTION) assert.ok(!/bounty|gold|income/i.test(typeTextNoGold[r.type] ?? typeText[r.type]), `${s.id}: ${r.name} (${r.type})`);
  }
});
