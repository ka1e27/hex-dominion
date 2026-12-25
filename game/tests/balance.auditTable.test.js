// PLAN-PHASE15 (Honest labels): the audit table's own rules (tools/labelAudit.mjs auditTable), on made-up rows: what counts as on target.
import test from 'node:test';
import assert from 'node:assert/strict';
import { auditTable, pairsOff, BAND_SLACK, CHANCE_SLACK } from '../../tools/labelAudit.mjs';

const rows = (label, n, won, promised, extra = {}) => Array.from({ length: n }, (_, i) => ({ policy: 'bot', tag: 'base', d: 1, label, promised, won: i < won, ...extra }));
const cell = (cells, slice, label) => cells.find((c) => c.slice === slice && c.label === label);

test('audit table: a band inside its promise (+-5 at the edges, chance +-12) is on target; outside is not; thin cells are not judged', () => {
  const cells = auditTable([
    ...rows('Easy', 40, 36, 0.93), // 90 %: in band
    ...rows('Fair', 40, 35, 0.72), // 87.5 %: inside 85 + 5, chance off 15.5 -> off target
    ...rows('Hard', 40, 17, 0.47), // 42.5 %: on target
    ...rows('Deadly', 10, 9, 0.1), // n 10: not judged
  ], { min: 30 });
  assert.equal(cell(cells, 'all', 'Easy').ok, true);
  const fair = cell(cells, 'all', 'Fair');
  assert.equal(fair.judged, true); assert.equal(fair.ok, false); assert.match(fair.why, /chance off/);
  assert.equal(cell(cells, 'all', 'Hard').ok, true);
  assert.equal(cell(cells, 'all', 'Deadly').judged, false);
  assert.equal(cell(cells, 'D1', 'Easy').n, 40, 'the dynasty slice reads the plain dyn plan');
  assert.equal(cell(cells, 'bot', 'Fair').judged, false, 'the policies are shown, not judged');
  assert.ok(BAND_SLACK === 0.05 && CHANCE_SLACK === 0.12, 'the plan\'s tolerances');
});

test('audit table: slices by personality, twist, type, capital, Gate, Throne, Crown and Ascension tag', () => {
  const cells = auditTable([
    ...rows('Fair', 30, 21, 0.72, { personality: 'swarm', twist: 'siege', capital: true }),
    ...rows('Fair', 30, 21, 0.72, { personality: 'usurper', throne: true, crown: true, tag: 'Crown', d: 7 }),
    ...rows('Hard', 30, 6, 0.47, { tag: 'A10', d: 3, asc: 10, type: 'ruins' }), // 20 %: below 35 - 5
  ]);
  for (const s of ['swarm', 'twist:siege', 'capital', 'Gate', 'usurper', 'Throne', 'Crown']) assert.equal(cell(cells, s, 'Fair').ok, true, s);
  assert.equal(cell(cells, 'A10', 'Hard').ok, false);
  assert.equal(cell(cells, 'type:ruins', 'Hard').ok, false);
  assert.equal(cell(cells, 'D7', 'Fair').n, 0, 'the Crown is its own slice, not D7');
});

test('pairsOff: two traits together show what a single slice averages away, and one world\'s luck is not a rule (PLAN-PHASE17 17P)', () => {
  // ten worlds, 30 fights each of either rival's capital, all said 70 %: the Fallen's are won 50 %, the Sea Kings' 90 %; their other regions 70 %
  const world = (seed) => [
    ...rows('Fair', 30, 15, 0.7, { seed, tier: 5, personality: 'undying', twist: 'siege', capital: true }), ...rows('Fair', 30, 27, 0.7, { seed, tier: 5, personality: 'raider', twist: 'siege', capital: true, arch: true }),
    ...rows('Fair', 30, 21, 0.7, { seed, tier: 4, personality: 'undying' }), ...rows('Fair', 30, 21, 0.7, { seed, tier: 4, personality: 'raider', arch: true }),
  ];
  const ten = Array.from({ length: 10 }, (_, i) => world(i + 1)).flat();
  assert.equal(cell(auditTable(ten), 'capital', 'Fair').ok, true, 'the single slice sees nothing: 70 % won, 70 % said');
  const { pairs, off } = pairsOff(ten);
  const gap = (pair) => off.find((p) => p.pair === pair)?.gap;
  assert.ok(Math.abs(gap('undying x capital') + 0.2) < 1e-9 && Math.abs(gap('raider x capital') - 0.2) < 1e-9, JSON.stringify(off));
  assert.equal(off.find((p) => p.pair === 'undying x capital').worlds, 10);
  assert.ok(off.every((p) => p.pair !== 'tier5 x capital' && p.pair !== 'undying x tier4'), 'pairs that are right are not listed');
  assert.ok(pairs > off.length, `${pairs} pairs, ${off.length} off`);
  assert.deepEqual(pairsOff(ten, { min: 301 }).off.filter((p) => p.n < 301), [], 'a pair with few fights is not judged');
  // the same gap out of one unlucky world, the other nine right: nothing to report
  const one = Array.from({ length: 10 }, (_, i) => rows('Fair', 30, i ? 21 : 0, 0.7, { seed: i + 1, tier: 5, personality: 'undying', twist: 'siege', capital: true })).flat();
  assert.deepEqual(pairsOff(one, { slack: 0.05 }).off, []);
});
