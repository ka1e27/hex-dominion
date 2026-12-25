// The victory card's "+X/s income" is what the region pays once Continue has conquered it (PLAN-PHASE17 17J): it was read before the conquest,
// with the region still the enemy's, so a Fertile region's own perk and a retake's Prosperity and Works were left out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../world/generate.js';
import { createGame } from '../meta/state.js';
import { conquer, attackableFrontier } from '../meta/progression.js';
import { occupy } from '../meta/frontierState.js';
import { effectiveRegionIncome, incomeAfterConquest } from '../app/income.js';

/** The region's income after a real conquest of a copy of `state`. */
function paidAfter(state, world, region) {
  const s = structuredClone(state);
  conquer(s, world, region.id, 1000);
  return effectiveRegionIncome(s, world, region);
}

test('a Fertile region: the card counts its own perk, as the region card does once it is yours', () => {
  let found = null;
  for (let seed = 1; seed <= 40 && !found; seed++) {
    const world = generateWorld(seed);
    const state = createGame(seed, world, 0);
    // own a few rings so a Fertile region turns up on the frontier
    for (let ring = 0; ring < 3 && !found; ring++) {
      const front = attackableFrontier(state, world);
      const fertile = front.map((id) => world.regions[id]).find((r) => r.perk === 'fertile');
      if (fertile) { found = { world, state, region: fertile }; break; }
      for (const id of front) { state.owner[id] = 0; state.conqueredAt[id] = 0; }
    }
  }
  assert.ok(found, 'a Fertile region on some frontier');
  const { world, state, region } = found;
  const before = JSON.stringify(state);
  const shown = incomeAfterConquest(state, world, region, 1000);
  assert.equal(JSON.stringify(state), before, 'the card changes nothing');
  assert.equal(shown, paidAfter(state, world, region));
  assert.ok(shown > effectiveRegionIncome(state, world, region) * 1.05, `more than the pre-conquest figure (${shown} vs ${effectiveRegionIncome(state, world, region)})`);
});

test('a retake: the card counts the Prosperity that comes back with the region', () => {
  const world = generateWorld(5);
  const state = createGame(5, world, 0);
  for (const r of world.regions) if (r.tier <= 2) { state.owner[r.id] = 0; state.conqueredAt[r.id] = 0; }
  const region = world.regions.find((r) => r.tier === 2 && r.id !== world.startRegion);
  state.prosperity[region.id] = 2;
  const rival = world.factions.findIndex((f, i) => i > 1 && f);
  assert.ok(occupy(state, world, region.id, rival, 1000), 'occupied');
  assert.equal(state.owner[region.id], rival);
  const shown = incomeAfterConquest(state, world, region, 2000);
  assert.equal(shown, paidAfter(state, world, region));
  assert.ok(shown > effectiveRegionIncome(state, world, region) * 1.05, `more than the pre-conquest figure (${shown} vs ${effectiveRegionIncome(state, world, region)})`);
});
