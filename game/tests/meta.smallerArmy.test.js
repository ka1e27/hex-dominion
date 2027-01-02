// "Lead a smaller army" (PLAN-PHASE27 27E): a region far outmatched may be fought with a part of the army, as a Fair fight paid as one. The odds its card then says are
// the odds of that army (measured: docs/PLAN-PHASE27.md), the realm itself is not touched, and it is offered only where it brings something.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../world/generate.js';
import { createGame } from '../meta/state.js';
import { conquer, frontier, attackableFrontier, difficulty, playerBattleStats, enemyBattleStats, smallerArmy, withShare, sendCommander, oddsBounty } from '../meta/progression.js';
import { SMALLER_ARMY, ECONOMY } from '../config/meta.js';
import { recruitChampion } from '../meta/generalsState.js';
import { smallerLine, winLine } from '../app/winCopy.js';

/** A realm that holds `n` regions, its army's levels at `level`. */
function realm(seed, n, level) {
  const world = generateWorld(seed);
  const state = createGame(seed, world, 0);
  for (let i = 0; i < n; i++) conquer(state, world, attackableFrontier(state, world)[0], 0);
  for (const id of SMALLER_ARMY.levels) state.upgrades[id] = level;
  state.stats.battlesWon = 6; state.stats.yielded = ECONOMY.surrendersPerWin; state.stats.yieldedAtWin = 6; // enough have yielded: the others wait to see a battle
  return { world, state };
}

test('it is offered where the army is far too strong, and makes a Fair fight of it; the realm is not touched', () => {
  let offers = 0;
  for (let seed = 1; seed <= 24; seed++) {
    const { world, state } = realm(seed, 9, [30, 80, 12, 200][seed % 4]);
    for (const id of frontier(state, world)) {
      const before = JSON.stringify(state), full = difficulty(state, world, id), less = smallerArmy(state, world, id);
      assert.equal(JSON.stringify(state), before, 'nothing of the realm changes');
      if (!less) continue;
      offers += 1;
      assert.ok(full.label === 'Easy' && full.ratio >= SMALLER_ARMY.from && !full.surrender, `offered at ${full.label} ${full.ratio}`);
      assert.equal(less.difficulty.label, 'Fair');
      assert.ok(less.difficulty.ratio < SMALLER_ARMY.ratio + 0.05 && less.difficulty.ratio > 1.1, `${less.difficulty.ratio} to 1`);
      assert.ok(less.share > 0 && less.share < 1);
      if (less.share < SMALLER_ARMY.step) { // as much of the army as may come: a little more, and it is stronger than that
        const more = difficulty(withShare(state, less.share / SMALLER_ARMY.step), world, id).ratio;
        assert.ok(more > SMALLER_ARMY.ratio, `a little more: ${more} to 1`);
      }
      // the card's odds are those of the army that goes
      const army = withShare(state, less.share);
      assert.equal(difficulty(army, world, id).ratio, less.difficulty.ratio);
      assert.ok(playerBattleStats(army, world, id).atk < playerBattleStats(state, world, id).atk);
      assert.notEqual(world.factions[state.owner[id]].personality, 'undying', 'not against the Fallen');
    }
  }
  assert.ok(offers >= 12, `${offers} offers`);
});

test('not where it brings nothing: a region that yields, a fight that is one already, one of the player’s own, a challenge, the Fallen', () => {
  const { world, state } = realm(3, 9, 30);
  const id = frontier(state, world).find((x) => smallerArmy(state, world, x));
  assert.ok(id != null);
  const offer = (s, full) => smallerArmy(s, world, id, {}, full);
  const d = difficulty(state, world, id);
  assert.ok(offer(state, d));
  assert.equal(offer(state, { ...d, surrender: true }), null);
  assert.equal(offer(state, { ...d, ratio: SMALLER_ARMY.from - 0.01 }), null);
  assert.equal(offer(state, { ...d, label: 'Fair' }), null);
  assert.equal(offer({ ...state, challenge: { key: 'x' } }, d), null);
  const held = { ...state, occupation: { ...state.occupation, [id]: { by: state.owner[id] } } };
  assert.equal(oddsBounty(held, id, 'Fair'), 1);
  assert.equal(offer(held, d), null);
  const fallen = { ...world, factions: world.factions.map((f) => (f && f.id === state.owner[id] ? { ...f, personality: 'undying' } : f)) };
  assert.equal(smallerArmy(state, fallen, id, {}, d), null);
});

test('withShare: every level of the army alike, a known power stays known, gold upgrades are left alone', () => {
  const state = { upgrades: { steel: 20, firestorm: 1, rally: 0, taxes: 12, treasury: 5 }, gold: 1 };
  assert.deepEqual(withShare(state, 0.25).upgrades, { steel: 5, firestorm: 1, rally: 0, taxes: 12, treasury: 5 });
  assert.equal(withShare(state, 1), state);
  assert.equal(withShare(state, undefined), state);
  assert.equal(state.upgrades.steel, 20);
});

test('a General sent into it finds no more of the army there', () => {
  const { world, state } = realm(3, 9, 30);
  recruitChampion(state, 2);
  const id = frontier(state, world).find((x) => smallerArmy(state, world, x));
  const { share, difficulty: d } = smallerArmy(state, world, id);
  const player = playerBattleStats(withShare(state, share), world, id, { commander: null });
  const run = { kind: 'attack', regionId: id, commander: null, labelAtAttack: d.label, share, battle: { player: structuredClone(player), sites: [] } };
  sendCommander(run, state.generals.roster[0].id, state, world);
  assert.ok(run.battle.player.campTroops < playerBattleStats(state, world, id).campTroops * 0.7, `${run.battle.player.campTroops} troops in the camp`);
  assert.equal(run.battle.player.campTroops, playerBattleStats(withShare(state, share), world, id, { commander: run.commander }).campTroops);
});

test('the region’s own troops are those that army meets (a peak gathers against the army that comes)', () => {
  const { world, state } = realm(3, 9, 30);
  const id = frontier(state, world).find((x) => smallerArmy(state, world, x));
  const { share } = smallerArmy(state, world, id);
  assert.ok(enemyBattleStats(world, withShare(state, share), id).troopMult <= enemyBattleStats(world, state, id).troopMult);
});

test('its words: what it brings, then what it does', () => {
  const win = winLine({ label: 'Fair', mult: 2, boon: true });
  assert.equal(smallerLine(false, win), win);
  assert.match(smallerLine(true, win), /stays at home/);
});
