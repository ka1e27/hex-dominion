// PLAN-PHASE17 17J: a retreat is a lost battle, ended at once. The rules already said so in four places (the streak, a General's wound, Fortune
// Favours, a challenge's log); the texts said otherwise ("No harm done.", "a lost battle costs", "at most 1 lost"). These pin each rule to its text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boonBattleEnd } from '../meta/boons.js';
import { BOON_BY_ID, fillBoonText } from '../meta/boonsState.js';
import { settleCommander } from '../meta/generals.js';
import { generateWorld } from '../world/generate.js';
import { createGame } from '../meta/state.js';
import { recordChallengeBattle } from '../meta/challenges.js';
import { GOAL_TEXT } from '../config/challenges.js';
import { onStreakConquest, onStreakBroken, streakInfo } from '../meta/streak.js';
import { createGoals } from '../app/goals.js';

test('Fortune Favours takes its share on a retreat, and its text says so', () => {
  const b = BOON_BY_ID.get('fortuneFavours');
  const state = {
    gold: 1000, stats: { goldEarned: 0 },
    boons2: { v: 1, owned: ['fortuneFavours'], pending: null, draws: 0, conquests: 0, champEyeUsed: false },
    relics: { v: 1, seed: null, placed: {}, owned: [] },
  };
  const out = boonBattleEnd(state, { regions: [], factions: [] }, { stats: { captured: 0 } }, 'retreat');
  assert.equal(out.goldLost, 1000 * b.mods.lossGoldShare, 'a retreat pays the price');
  assert.match(fillBoonText(b.text, b.mods), /lost or retreated from costs/);
});

test("a retreat wounds the commanding General, as a loss does (the Retreat confirmation names it)", () => {
  const state = createGame(5, generateWorld(5), 0);
  const out = settleCommander(state, { kind: 'attack', regionId: 3, commander: 'marshal' }, 'retreat', 1000);
  assert.equal(out.wounded, true);
  assert.ok(state.generals.roster.find((g) => g.id === 'marshal').woundedUntil > 1000);
});

test('a retreat is logged as lost in a challenge, and the "wins" goal says it counts', () => {
  const state = { owner: [0], challenge: { kind: 'daily', date: 20261004, log: [], done: null, activeSec: 100, resolved: {}, sent: 0 } };
  recordChallengeBattle(state, null, { kind: 'attack', regionId: 0, battle: { arena: { sites: [] }, sites: [] } }, 'retreat');
  assert.deepEqual(state.challenge.log.map((e) => e.r), ['l']);
  assert.match(GOAL_TEXT.wins, /at most \{max\} lost \(a retreat counts\)/);
});

test('under Rearguard a retreat keeps the streak, so the Retreat confirmation does not say it ends it', () => {
  const world = generateWorld(5);
  const state = createGame(5, world, 0);
  onStreakConquest(state);
  onStreakConquest(state);
  const goals = createGoals({ getState: () => state, getWorld: () => world, ui: {}, services: {} });
  assert.match(goals.retreatWarning(), /ends your conquest streak\. \(2 in a row/, 'without Rearguard: the streak would end, and the confirmation says so');
  state.boons2 = { ...(state.boons2 || {}), owned: ['rearguard'] };
  assert.equal(goals.retreatWarning(), '', 'with Rearguard: no such line (it said the streak would end)');
  assert.equal(onStreakBroken(state, 'retreat').kept, true, 'as the retreat keeps it');
  assert.equal(streakInfo(state).count, 2);
});

/** A realm with that many conquests in a row, its goals, and what they say. */
function row(conquests, extra) {
  const world = generateWorld(5);
  const state = Object.assign(createGame(5, world, 0), extra);
  state.streak = { v: 1, count: conquests, lastAt: conquests ? 0 : null, best: conquests };
  const said = [];
  const goals = createGoals({ getState: () => state, getWorld: () => world, ui: { toasts: { update: (t) => said.push(t.message) } }, services: {} });
  return { state, said, goals };
}

test('Rearguard says that the streak holds where one burns, and nothing where there is none', () => {
  for (const n of [0, 1, 2, 5]) {
    const { state, said, goals } = row(n, { boons2: { owned: ['rearguard'] } });
    goals.onFinished({ kind: 'attack', result: 'retreat', regionId: 3 }, null);
    assert.deepEqual(said, n >= 2 ? ['Rearguard: the streak holds.'] : [], `${n} in a row: ${said.join(' | ')}`);
    assert.equal(streakInfo(state).count, n, 'and it is as it was');
  }
});

test('Bounty Hunters has no Conquest Streak: no flame, no warning, no word of one', () => {
  for (const edict of [null, { id: 'bountyHunters', challenges: [] }]) {
    const { said, goals } = row(3, { edict });
    assert.equal(!!goals.hudData().streak, !edict, 'the flame');
    assert.equal(goals.retreatWarning() !== '', !edict, 'the question before a retreat');
    goals.onFinished({ kind: 'attack', result: 'lose', regionId: 3 }, null);
    assert.deepEqual(said, edict ? [] : ['Streak broken: 3 conquests in a row.']);
  }
});
