// The Regions list data (game/app/regionsList.js): what the panel and the map's keyboard cursor say about each region. The real-browser half is tools/a11ycheck.mjs (keyboard).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../world/generate.js';
import { createGame } from '../meta/state.js';
import { conquer, frontier, attackable, difficulty, labelWord } from '../meta/progression.js';
import { UPGRADES } from '../meta/upgrades.js';
import { regionsListData, regionSummary } from '../app/regionsList.js';
import { perkDisplay } from '../app/perkInfo.js';

const world = generateWorld(7);
const fresh = () => createGame(7, world, 1000);

test('a fresh realm lists the frontier first (easiest first), then the home region', () => {
  const state = fresh();
  const rows = regionsListData(state, world);
  const front = frontier(state, world);
  assert.equal(rows.filter((r) => r.kind === 'frontier').length, front.length, 'every frontier region is listed');
  const kinds = rows.map((r) => r.kind);
  assert.equal(kinds.lastIndexOf('frontier') < kinds.indexOf('owned'), true, 'frontier rows come before owned rows');
  assert.equal(rows.filter((r) => r.kind === 'owned').length, 1, 'only the home region is yours');
  const attackableRows = rows.filter((r) => r.kind === 'frontier' && !r.blocked);
  for (let i = 1; i < attackableRows.length; i++) assert.ok(attackableRows[i - 1].ratio >= attackableRows[i].ratio, 'easiest first');
  // nothing hidden under the mists is listed
  for (const r of rows) assert.ok(r.kind === 'owned' || front.includes(r.id));
});

test('every row says one full sentence: name, owner, tier, difficulty and the chance in words, or why it cannot be attacked', () => {
  const state = fresh();
  for (const r of regionsListData(state, world)) {
    assert.ok(r.summary.startsWith(`${r.name}:`), r.summary);
    if (r.kind === 'frontier' && !r.blocked && !r.surrender) {
      assert.match(r.summary, /chance to win is about|almost/, r.summary);
      assert.match(r.summary, /Can be attacked/);
      assert.ok(attackable(state, world, r.id));
    }
    if (r.blocked) assert.match(r.summary, /conquer a neighbour first/);
    if (r.kind === 'owned') assert.match(r.summary, /yours/);
  }
});

test('conquering a region moves it to "yours" and reveals its neighbours', () => {
  const state = fresh();
  const first = regionsListData(state, world).find((r) => r.kind === 'frontier' && !r.blocked);
  const before = regionsListData(state, world).length;
  conquer(state, world, first.id, 5000);
  const rows = regionsListData(state, world);
  assert.ok(rows.find((r) => r.id === first.id && r.kind === 'owned'), 'the conquered region is listed as yours');
  assert.ok(rows.length >= before, 'the list never shrinks by conquering');
});

test('a row names the contracts a win there would fulfil (24J)', () => {
  const world = generateWorld(7);
  const state = createGame(7, world, 0);
  const plain = regionsListData(state, world).filter((r) => r.kind === 'frontier');
  const [a, b] = plain;
  const rows = regionsListData(state, world, { contractsFor: (id, label) => (id === a.id ? [{ text: `Conquer a Gold Mine (${label})`, pay: '+4K gold' }, { text: 'Scout a region' }] : []) });
  const row = (id) => rows.find((r) => r.id === id);
  assert.deepEqual(row(a.id).contracts, [`Conquer a Gold Mine (${a.label})`, 'Scout a region']);
  assert.ok(row(a.id).summary.includes(` Contract: Conquer a Gold Mine (${a.label}); Scout a region. ${a.label}`), row(a.id).summary);
  assert.deepEqual(row(b.id).contracts, []);
  assert.equal(row(b.id).summary, b.summary);
  assert.deepEqual(plain.map((r) => r.contracts), plain.map(() => []));
});

test('regionSummary covers the surrender and the walled-off cases in words', () => {
  const base = { name: 'Dunspire', owner: { name: 'Free Folk' }, tier: 2, kind: 'frontier', label: 'Easy', chanceText: 'about 4 in 5', surrender: false, blocked: null };
  assert.match(regionSummary({ ...base, surrender: true }), /surrender/i);
  assert.match(regionSummary({ ...base, blocked: 'no-passable-border' }), /Cannot be attacked/);
  assert.match(regionSummary({ ...base, kind: 'owned', crowns: 2 }), /yours.*2 of 3 crowns/);
});

test('a region that would yield says so in one word wherever it is written, and not while its battle is being fought (PLAN-PHASE19 19F)', () => {
  const state = fresh();
  state.stats.battlesWon = 1;
  for (const id of Object.keys(UPGRADES)) state.upgrades[id] = UPGRADES[id].max ?? 30;
  const row = regionsListData(state, world).find((r) => r.surrender);
  assert.ok(row, 'an army grown to the top finds one');
  assert.equal(row.word, 'Surrenders');
  assert.equal(labelWord(difficulty(state, world, row.id)), row.word, 'the map and the card say the same word');
  const fought = regionsListData(state, world, { fighting: (id) => id === row.id }).find((r) => r.id === row.id);
  assert.deepEqual([fought.surrender, fought.word], [false, difficulty(state, world, row.id).label]);
  assert.match(fought.summary, /your chance to win/);
  const other = regionsListData(fresh(), world).find((r) => r.kind === 'frontier');
  assert.equal(other.word, other.label);
});

test("a region that can be yours names its perk, as its label on the map shows it; a capital its Throne (PLAN-PHASE19 19H)", () => {
  const state = fresh();
  const rows = regionsListData(state, world, { revealAll: true });
  for (const r of rows.filter((x) => x.kind === 'frontier')) {
    const { icon, name } = perkDisplay(world.regions[r.id].perk, world, world.regions[r.id]);
    assert.deepEqual(r.perk, { icon, name });
    assert.ok(r.summary.includes(`, tier ${r.tier}, ${name}.`), r.summary);
  }
  assert.ok(rows.some((r) => r.perk?.name === 'Throne'));
  assert.equal(new Set(rows.filter((r) => r.perk).map((r) => r.perk.icon)).size, 8, 'every perk and the Throne');
});
