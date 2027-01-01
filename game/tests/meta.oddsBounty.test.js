// A win against worse odds pays more, and the card says so before the attack (PLAN-PHASE24 24F).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ECONOMY, DIFFICULTY } from '../config/meta.js';
import { FRONTIER } from '../config/frontier.js';
import { generateWorld } from '../world/generate.js';
import { createGame } from '../meta/state.js';
import { attackableFrontier, conquer, conquestBounty, difficulty, oddsBounty } from '../meta/progression.js';
import { awardCrowns } from '../meta/crowns.js';
import { bounty } from '../meta/economy.js';
import { occupy } from '../meta/frontierState.js';
import { projectedStreakMultiplier } from '../meta/streak.js';
import { createQuickConquest, finishQuickConquest } from '../meta/quick.js';
import { winBringsBoon, boonsUnlocked } from '../meta/boons.js';
import { ensureBoons2 } from '../meta/boonsState.js';
import { BOON_LIST } from '../config/boons.js';
import { createChallengeGame } from '../meta/challenges.js';
import { scenarioSpec } from '../meta/scenarios.js';
import { winLine } from '../app/winCopy.js';
import { chanceThen, sabotageHelps } from '../app/chanceWords.js';

const LABELS = [...Object.keys(DIFFICULTY.winAtLabelEdge), 'Deadly']; // (Deadly has no lower edge)
const PAYS = { Easy: 1, Fair: 2, Hard: 3, Deadly: 4 };
/** A realm of a few regions (so that Boons are open and the bounty is more than its floor) and a plain region beside it. */
function realm(seed = 7, regions = 5) {
  const world = generateWorld(seed);
  const state = createGame(seed, world, 0);
  for (let i = 0; i < regions; i++) conquer(state, world, attackableFrontier(state, world).sort((a, b) => world.regions[a].tier - world.regions[b].tier || a - b)[0], 0);
  state.gold = 0;
  const id = attackableFrontier(state, world).find((r) => !world.regions[r].type && !world.regions[r].isCapital && !state.relics.placed[r]);
  return { world, state, id };
}

test('each word of the card has its pay: Easy the plain bounty, Fair twice, Hard three times, Deadly four times', () => {
  const { world, state, id } = realm();
  assert.deepEqual([...new Set(LABELS)].sort(), Object.keys(PAYS).sort(), 'every label the card knows is in this table');
  const plain = conquestBounty(state, world, id);
  assert.ok(plain > 0);
  for (const [label, times] of Object.entries(PAYS)) {
    assert.equal(oddsBounty(state, id, label), times, label);
    assert.equal(conquestBounty(state, world, id, label), plain * times, label);
    assert.ok(label === 'Easy' ? !(label in ECONOMY.oddsBounty) : ECONOMY.oddsBounty[label] === times);
  }
});

test('conquer pays what the card said when the attack began, and its crowns are shares of that', () => {
  const { world, state, id } = realm();
  for (const [label, times] of Object.entries(PAYS)) {
    const s = structuredClone(state);
    const said = conquestBounty(s, world, id, label);
    const res = conquer(s, world, id, 0, { viaBattle: true, labelAtAttack: label });
    assert.equal(res.bounty, said, label);
    assert.equal(s.gold, said, `${label}: paid out`);
    const award = awardCrowns(s, world, id, { victory: true, swift: true, unbroken: true }, res.bounty);
    assert.ok(Math.abs(award.bonusGold - 0.75 * said) < 1e-6 * said, `${label}: three crowns, each a quarter of it`);
    assert.equal(s.gold, said + award.bonusGold);
    assert.ok(Math.abs(said / (times * conquestBounty(state, world, id)) - 1) < 1e-12);
  }
});

test('a region that surrenders pays the plain bounty: nothing was fought', () => {
  const { world, state, id } = realm();
  const plain = conquestBounty(state, world, id);
  assert.notEqual(difficulty(state, world, id).label, 'Easy', 'by its card an attack would pay more');
  assert.equal(conquer(structuredClone(state), world, id, 0).bounty, plain);
});

test('taking back an occupied region pays its share, whatever the odds: it was the player\'s already', () => {
  const { world, state, id } = realm();
  const s = structuredClone(state);
  conquer(s, world, id, 0);
  assert.ok(occupy(s, world, id, world.factions.findIndex((f, i) => i > 1 && f), 1000));
  const plain = conquestBounty(s, world, id);
  for (const label of Object.keys(PAYS)) {
    assert.equal(oddsBounty(s, id, label), 1, label);
    assert.equal(conquestBounty(s, world, id, label), plain, label);
  }
  assert.ok(Math.abs(plain - bounty(s, world, id) * FRONTIER.reward.retakeBountyShare * projectedStreakMultiplier(s)) < 1e-9 * plain, 'the retake share');
});

test('Quick Conquest pays its part of what the odds make of the bounty', () => {
  const { world, state, id } = realm();
  const pay = (label) => {
    const s = structuredClone(state);
    const job = createQuickConquest(s, world, id);
    job.labelAtAttack = label;
    job.battle.result = 'win';
    return finishQuickConquest(s, world, job, 0).conquerResult.bounty;
  };
  assert.ok(pay('Easy') > 0);
  assert.ok(Math.abs(pay('Fair') / pay('Easy') - 2) < 1e-9);
});

test('the card promises a Boon exactly where a win in battle brings one', () => {
  let yes = 0; let no = 0;
  const check = (state, world, id, what) => {
    for (const label of Object.keys(PAYS)) {
      const said = winBringsBoon(state, world, id, label);
      const got = !!conquer(structuredClone(state), world, id, 0, { viaBattle: true, labelAtAttack: label }).boonOffer;
      assert.equal(said, got, `${what}, region ${id}, ${label}`);
      if (said) yes++; else no++;
    }
  };
  const { world, state } = realm(7, 6);
  for (const id of attackableFrontier(state, world)) check(state, world, id, 'a realm of six');
  const young = createGame(7, world, 0);
  assert.equal(boonsUnlocked(young), false);
  check(young, world, attackableFrontier(young, world)[0], 'the first battle of all');
  assert.deepEqual(Object.keys(PAYS).map((label) => winBringsBoon(young, world, attackableFrontier(young, world)[0], label)), [false, false, false, false], 'nor is one promised there');
  const full = structuredClone(state);
  ensureBoons2(full).owned = BOON_LIST.map((b) => b.id);
  check(full, world, attackableFrontier(full, world)[0], 'every Boon owned');
  const last = structuredClone(state);
  const lastId = attackableFrontier(last, world)[0];
  for (const r of world.regions) if (r.id !== lastId) last.owner[r.id] = 0;
  check(last, world, lastId, 'the last battle of a dynasty');
  assert.equal(winBringsBoon(last, world, lastId, 'Deadly'), false, 'a Boon lasts the dynasty, and nothing is left of it');
  const lean = structuredClone(state);
  lean.ascension = 5; // Lean Fortunes: only Hard and Deadly wins draft
  for (const id of attackableFrontier(lean, world)) {
    check(lean, world, id, 'Lean Fortunes');
    assert.deepEqual(Object.keys(PAYS).map((label) => winBringsBoon(lean, world, id, label)), [false, false, true, true], 'only the two worst');
  }
  assert.ok(yes > 10 && no > 10, `${yes} with, ${no} without`);
});

test('where a scenario pays no gold the odds make nothing of it', () => {
  const { state, world } = createChallengeGame('scenario', scenarioSpec('gatekeeper'), { nowMs: 0 });
  const id = attackableFrontier(state, world)[0];
  for (const label of Object.keys(PAYS)) assert.equal(conquestBounty(state, world, id, label), 0, label);
});

test('the line on the card names what the odds make of the bounty, and the Boon; nothing for a plain win', () => {
  assert.equal(winLine({ label: 'Fair', mult: 2, boon: true }), 'Fair odds: bounty doubled, and a Boon');
  assert.equal(winLine({ label: 'Hard', mult: 3 }), 'Hard odds: bounty tripled');
  assert.equal(winLine({ label: 'Deadly', mult: 4, boon: true }), 'Deadly odds: bounty quadrupled, and a Boon');
  assert.equal(winLine({ label: 'Easy', mult: 1, boon: true }), 'A win brings a Boon', 'a region with a type, a capital');
  assert.equal(winLine({ label: 'Fair', mult: 1, boon: true }), 'A win brings a Boon', 'no gold is paid here');
  assert.equal(winLine({ label: 'Easy', mult: 1 }), '');
  assert.equal(winLine({ label: 'Hard', mult: 3, boon: true, rare: true }), 'Hard odds: bounty tripled, a Rare Boon', "a capital's, the Dragon's (24J)");
  assert.equal(winLine({ label: 'Easy', mult: 1, boon: true, rare: true }), 'A win brings a Rare Boon');
  for (const [label, mult] of Object.entries(ECONOMY.oddsBounty)) assert.doesNotMatch(winLine({ label, mult }), /×/, `${label}: a word, not a number`);
});

test('what Sabotage would make of the card is said with its word, where the word changes: an Easy win pays less than a Fair one', () => {
  const odds = (label, winChance, surrender = false) => ({ label, winChance, surrender });
  assert.equal(chanceThen(odds('Fair', 0.74), odds('Easy', 0.84)), 'Then Easy: about 5 in 6');
  assert.equal(chanceThen(odds('Deadly', 0.1), odds('Hard', 0.33)), 'Then Hard: about 1 in 3');
  assert.equal(chanceThen(odds('Fair', 0.6), odds('Fair', 0.76)), 'Chance then: about 3 in 4');
  assert.equal(chanceThen(odds('Easy', 0.9), odds('Easy', 0.99, true)), 'Then it surrenders');
  assert.equal(chanceThen(odds('Easy', 0.97, true), odds('Easy', 0.99, true)), 'Chance then: still almost certain');
});

test('Sabotage is not sold where it changes no word of an Easy card (24J)', () => {
  const odds = (label, winChance, surrender = false) => ({ label, winChance, surrender });
  assert.equal(sabotageHelps(odds('Easy', 0.9), odds('Easy', 0.91)), false, 'still about 9 in 10');
  assert.equal(sabotageHelps(odds('Easy', 0.97), odds('Easy', 0.98)), false);
  assert.equal(sabotageHelps(odds('Easy', 0.97), odds('Easy', 0.99, true)), true, 'it would surrender');
  assert.equal(sabotageHelps(odds('Easy', 0.84), odds('Easy', 0.9)), true, 'another word');
  assert.equal(sabotageHelps(odds('Easy', 0.99, true), odds('Easy', 0.99, true)), false, 'it yields already');
  for (const l of ['Fair', 'Hard', 'Deadly']) assert.equal(sabotageHelps(odds(l, 0.05), odds(l, 0.05)), true, `${l}: a fight is open, and the button says what it does`);
  assert.equal(sabotageHelps(odds('Easy', 0.9), null), true, 'both steps are paid: the button says so');
});
