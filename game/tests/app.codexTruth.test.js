// PLAN-PHASE17 17J: the Codex's numbers checked against the functions that pay them, not against a copy of the formula.
// Each test parses what the page says and asks the game the same question.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CODEX_TOPICS } from '../app/codexTopics.js';
import { generateWorld } from '../world/generate.js';
import { createGame } from '../meta/state.js';
import { foundDynasty } from '../meta/progression.js';
import { bounty, incomePerSec, regionIncome } from '../meta/economy.js';
import { levelForTenure } from '../meta/prosperity.js';
import { xpToNext } from '../meta/generalsState.js';
import { workScope } from '../meta/works.js';
import { edictMods } from '../meta/edicts.js';
import { ECONOMY } from '../config/meta.js';
import { PROSPERITY } from '../config/prosperity.js';
import { GENERALS } from '../config/generals.js';
import { WORK_TYPES } from '../config/works.js';
import { BOUNTIES } from '../config/bounties.js';
import { EVENTS } from '../config/events.js';

const topic = (id) => CODEX_TOPICS.find((t) => t.id === id);
const row = (id, label) => {
  const r = topic(id).numbers.find(([k]) => k === label);
  assert.ok(r, `the ${id} page has a "${label}" row`);
  return r[1];
};
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);

test('Codex bounty: the page reads the whole realm, as bounty() pays (a cheap and a rich region pay the same)', () => {
  const world = generateWorld(5);
  const state = createGame(5, world, 0);
  for (const r of world.regions) if (r.tier <= 1) { state.owner[r.id] = 0; state.conqueredAt[r.id] = 0; }
  const free = world.regions.filter((r) => state.owner[r.id] !== 0 && r.type !== 'dragon');
  const low = free.reduce((a, r) => (regionIncome(r) < regionIncome(a) ? r : a));
  const high = free.reduce((a, r) => (regionIncome(r) > regionIncome(a) ? r : a));
  assert.ok(regionIncome(high) > 1.5 * regionIncome(low), 'two regions of different income');
  assert.equal(bounty(state, world, low.id), bounty(state, world, high.id), 'the bounty does not depend on the region taken');
  assert.ok(bounty(state, world, low.id) >= ECONOMY.bountySeconds * incomePerSec(state, world) - 1e-9, 'at least that many seconds of the realm\'s income');
  assert.match(row('income', 'Bounty'), new RegExp(`^${ECONOMY.bountySeconds} s of your whole realm`));
});

test('Codex Prosperity: "Grows after" names the very tenures at which the level rises (30 min read "1 h")', () => {
  const parse = (t) => { const m = /^(\d+) (min|h)$/.exec(t.trim()); return m ? Number(m[1]) * (m[2] === 'h' ? 3600000 : 60000) : NaN; };
  const said = row('prosperity', 'Grows after').split('·').map(parse);
  assert.deepEqual(said, [...PROSPERITY.thresholdsMs]);
  said.forEach((ms, i) => {
    assert.equal(levelForTenure(ms - 1000), i, `just before ${ms} ms`);
    assert.equal(levelForTenure(ms), i + 1, `at ${ms} ms`);
  });
});

test('Codex Generals: the XP to the next level grows with the level, as xpToNext does', () => {
  const m = /^(\d+) × level$/.exec(row('generals', 'XP to next level'));
  assert.ok(m, 'the row gives a per-level rate');
  for (let level = 1; level < GENERALS.maxLevel; level++) assert.equal(xpToNext(level), Number(m[1]) * level, `level ${level}`);
});

test('Codex founding: the stars a founding adds are what foundDynasty adds', () => {
  const m = /(\d+) after Dynasty I, (\d+) after Dynasty II\b/.exec(topic('founding').lines.join(' '));
  assert.ok(m, 'the page says how many stars');
  const world = generateWorld(5);
  const s1 = createGame(5, world, 0);
  s1.owner = world.regions.map(() => 0); // the whole continent
  const s2 = foundDynasty(s1, 6);
  assert.ok(s2, 'founded');
  s2.owner = [0];
  const s3 = foundDynasty(s2, 7);
  assert.ok(s3, 'founded again');
  assert.equal(s2.dynasty.stars - s1.dynasty.stars, Number(m[1]), 'after Dynasty I');
  assert.equal(s3.dynasty.stars - s2.dynasty.stars, Number(m[2]), 'after Dynasty II');
});

test('Codex Works: a Work that pays its own region (the Market) is not said to help battles', () => {
  const line = topic('works').lines[0];
  assert.doesNotMatch(line, /Each helps battles/);
  const here = WORK_TYPES.filter((t) => workScope(t) === 'here');
  assert.ok(here.length >= 1, 'the Market');
  for (const t of here) assert.match(line, new RegExp(`a ${cap(t)} raises its own region’s income`));
});

test('Codex Bounty Board: the contract count names what adds slots (the Scribes, Bounty Hunters)', () => {
  const v = row('bounties', 'Contracts');
  assert.ok(v.startsWith(`${BOUNTIES.slots},`), v);
  const legacy = (nodes) => ({ seq: 1, roster: [], legacy: { v: 1, points: 0, spent: 0, nodes, pendingBonus: 0 } });
  assert.ok(edictMods({ generals: legacy({ heralds: true, scribes: true }) }).bountySlots > BOUNTIES.slots, 'the Scribes add a slot');
  assert.match(v, /Scribes/);
  assert.ok(edictMods({ generals: legacy({}), edict: { id: 'bountyHunters', challenges: [] } }).bountySlots > BOUNTIES.slots, 'Bounty Hunters add one');
  assert.match(v, /Bounty Hunters/);
});

test('Codex Renown: a merchant sells it, so the page does not say it cannot be bought', () => {
  assert.ok(EVENTS.merchant.renown > 0 && EVENTS.weights.merchant > 0, 'the Merchant\'s Renown deal exists');
  const text = topic('renown').lines.join(' ');
  assert.doesNotMatch(text, /not bought/);
  assert.match(text, /merchant/);
});

test('Codex Generals: a retreat wounds like a loss, and the page says so', () => {
  assert.match(topic('generals').lines.join(' '), /loses or retreats is wounded/);
});
