// PLAN-PHASE15 (Honest labels): the card's calibration (progression.js calibrateRatio, DIFFICULTY.calibration). Pure checks here; the
// audit against real fights is balance.audit.test.js (fast) and tools/labelAudit.mjs (full).
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../world/generate.js';
import { createGame } from '../meta/state.js';
import { difficulty, frontier, calibrateRatio, winChance } from '../meta/progression.js';
import { DIFFICULTY, ECONOMY } from '../config/meta.js';
import { TWISTS } from '../config/features.js';
import { createChallengeGame } from '../meta/challenges.js';
import { dailySpec } from '../meta/daily.js';
import { createRng } from '../core/rng.js';
import { fitCalibration, logLoss } from '../../tools/labelFit.mjs';

const CAL = DIFFICULTY.calibration;
const CTXS = [];
for (let d = 1; d <= 9; d++) {
  for (const personality of ['passive', 'aggressive', 'defensive', 'swarm', 'undying', 'raider', 'usurper', 'unknown']) {
    for (const twist of [null, 'night', 'blizzard', 'flooded', 'holy', 'siege', 'raid']) {
      CTXS.push({ dynasty: d, personality, twist, type: [null, 'goldmine', 'monastery', 'bandit', 'ruins', 'dragon'][d % 6], capital: twist === 'siege', throne: d === 8 && personality === 'usurper', tier: d % 9, islands: d % 2 === 0 });
    }
  }
}

test('calibration: every factor in config is a positive finite number; every dynasty row is [exponent, rivals, Free Folk]', () => {
  assert.ok(CAL.dynasty.length >= 7);
  const good = (v, what) => assert.ok(v > 0 && Number.isFinite(v), `${what}: ${v}`);
  CAL.dynasty.forEach((row, i) => { assert.equal(row.length, 3); row.forEach((v) => good(v, `dynasty ${i + 1}`)); assert.ok(row[0] <= 1.5, 'exponent'); });
  for (const k of ['firstDepth', 'freeFolkFar', 'islands', 'capital', 'throne']) good(CAL[k], k);
  for (const g of ['personality', 'type', 'tier']) for (const [id, v] of Object.entries(CAL[g])) good(v, `${g}.${id}`);
  for (const [name, table, n] of [['barrow', { capital: CAL.barrow }, 2], ['twist', CAL.twist, 2], ['twistLine', CAL.twistLine, 4]]) {
    for (const [id, line] of Object.entries(table)) { assert.equal(line.length, n, `${name}.${id}`); line.forEach((v) => good(v, `${name}.${id}`)); }
  }
  for (const id of [...Object.keys(CAL.twist), ...Object.keys(CAL.twistLine)]) assert.ok(TWISTS.includes(id), `${id} is a real twist`);
  for (const id of Object.keys(CAL.personality)) assert.ok(id in DIFFICULTY.personality, `calibration.personality.${id} is a real personality`);
});

test('calibrateRatio: a stronger army always reads better, up to Easy, on every kind of region (no region tops out below it), safe on odd input', () => {
  const easy = ECONOMY.difficultyLabels[0].min;
  for (const ctx of CTXS) {
    let prev = 0;
    for (let raw = 0.02; raw < 20; raw *= 1.05) {
      const q = calibrateRatio(raw, ctx);
      assert.ok(Number.isFinite(q) && q > prev, `${JSON.stringify(ctx)}: ${q} at raw ${raw.toFixed(3)}, ${prev} just below it`);
      prev = q;
    }
    assert.ok(prev >= easy, `${JSON.stringify(ctx)}: 20 times its strength still reads ${prev.toFixed(2)}`);
    assert.equal(calibrateRatio(Infinity, ctx), Infinity);
    assert.equal(calibrateRatio(0, ctx), 0);
    assert.ok(Number.isNaN(calibrateRatio(NaN, ctx)));
  }
});

test('calibrateRatio: every number in the calibration moves the card of some region, and a region deeper than tier 6 reads as tier 6', () => {
  const read = (cal) => CTXS.map((ctx) => calibrateRatio(1.5, ctx, cal));
  const before = read(CAL);
  const walk = (x, path) => {
    for (const [k, v] of Object.entries(x)) {
      if (typeof v === 'object') { walk(v, [...path, k]); continue; }
      const cal = structuredClone(CAL);
      path.reduce((y, i) => y[i], cal)[k] = v * 1.5;
      assert.ok(read(cal).some((q, i) => Math.abs(q / before[i] - 1) > 0.01), `${[...path, k].join('.')} is read by nothing`);
    }
  };
  walk(CAL, []);
  for (const ctx of CTXS) assert.equal(calibrateRatio(1.5, { ...ctx, tier: 9 }), calibrateRatio(1.5, { ...ctx, tier: 6 }));
});

test('calibrateRatio: an identity calibration returns the raw ratio', () => {
  const identity = { dynasty: [[1, 1, 1]], firstDepth: 1, freeFolkFar: 1, islands: 1, capital: 1, barrow: [1, 1], throne: 1, personality: {}, type: {}, twist: {}, tier: {}, twistLine: {} };
  for (const ctx of CTXS) for (const raw of [0.1, 0.9, 1.3, 2.5, 7]) assert.equal(calibrateRatio(raw, ctx, identity), raw);
});

test('calibrateRatio: Holy Ground has a line of its own, the same in every dynasty but the first; at two or three times its strength it reads Easy, as it is won (PLAN-PHASE17 17P)', () => {
  const holy = (raw, more = {}) => winChance(calibrateRatio(raw, { dynasty: 3, personality: 'aggressive', twist: 'holy', type: null, capital: false, throne: false, tier: 4, ...more }));
  for (const raw of [0.3, 0.8, 1.2, 2.5]) for (let d = 2; d <= 9; d++) assert.equal(holy(raw, { dynasty: d }), holy(raw), `raw ${raw} in dynasty ${d}`);
  // measured on 72 worlds, 10137 fights (PLAN-PHASE23): at a raw ratio of 2-3 it is won 85% of the time
  assert.ok(holy(2.5) >= 0.85, `${holy(2.5)}`);
  assert.ok(holy(1) >= 0.45 && holy(1) <= 0.7, `${holy(1)}`);
  assert.ok(holy(1, { tier: 5 }) < holy(1) && holy(1) < holy(1, { tier: 3 }), 'deeper Holy Ground is harder');
  assert.ok(holy(1, { personality: 'swarm' }) < holy(1) && holy(1) < holy(1, { type: 'bandit' }), 'the rival and the kind of region count there too');
  assert.ok(holy(1, { personality: 'passive' }) > holy(1) + 0.1, 'the Free Folk, who never march, are easier there in every dynasty');
});

test('calibrateRatio: the Free Folk have a column of their own: a little easier than a rival in most dynasties, never plainly harder, and beyond their two rings much harder (17P; anew in PLAN-PHASE23, since their keep strikes back)', () => {
  const at = (personality, d, tier) => calibrateRatio(1, { dynasty: d, personality, twist: null, type: null, capital: false, throne: false, tier });
  const rel = (d, tier = 2) => at('passive', d, tier) / at('aggressive', d, tier); // aggressive: the rivals' plain column
  for (const d of [2, 3, 4, 5, 6]) assert.ok(rel(d) > 1.05 && rel(d) < 1.5, `dynasty ${d}: easier than a rival at the same strength (x${rel(d).toFixed(2)})`);
  for (const d of [1, 7, 9]) assert.ok(rel(d) > 0.95 && rel(d) < 1.05, `dynasty ${d}: about as hard (x${rel(d).toFixed(2)})`);
  for (const d of [2, 4, 7]) {
    assert.ok(Math.abs(rel(d, 1) / rel(d, 2) - 1) < 1e-9, 'their two rings read the same');
    assert.ok(rel(d, 3) < 0.6 * rel(d, 2), `dynasty ${d}: beyond them a card that read 74% was won 45%`);
    assert.ok(Math.abs(rel(d, 6) / rel(d, 3) - 1) < 1e-9, 'one step, as deep as they sit: hardly any lies deeper than tier 3');
  }
});

// Two traits together (17P): the audit by single traits had averaged these away, as each pulls the other way for somebody else
const card = (ctx, raw = 1) => calibrateRatio(raw, { dynasty: 4, personality: 'aggressive', twist: null, type: null, capital: false, throne: false, tier: 4, ...ctx });

test('calibrateRatio: a Raid is easier than its card on the Free Folk, who never march to take a Shrine back, and harder on a rival, who does (17P)', () => {
  const raid = (personality) => card({ personality, twist: 'raid', tier: 2 }) / card({ personality, tier: 2 });
  assert.ok(raid('passive') > 1.05, `the Free Folk's: x${raid('passive').toFixed(2)}`);
  for (const p of ['aggressive', 'defensive', 'swarm', 'undying', 'raider', 'usurper']) assert.ok(raid(p) < 0.95, `${p}: x${raid(p).toFixed(2)}`);
  for (const twist of TWISTS) if (twist !== 'raid' && twist !== 'holy') assert.equal(card({ twist }), card({}), `${twist}: FEATURES.difficulty has it right`);
});

test('calibrateRatio: capitals are easier than their stats say, but the Barrow Keep gets harder with every ring: its Risings are not on the card (17P)', () => {
  const capital = (personality, tier) => card({ personality, tier, twist: 'siege', capital: true }) / card({ personality, tier, twist: 'siege' });
  for (const p of ['aggressive', 'defensive', 'swarm', 'raider']) for (const t of [3, 4, 5, 6]) assert.ok(capital(p, t) > 1.1, `${p}, ring ${t}: x${capital(p, t).toFixed(2)}`);
  const fallen = [3, 4, 5, 6].map((t) => capital('undying', t));
  for (let i = 1; i < fallen.length; i++) assert.ok(fallen[i] < 0.9 * fallen[i - 1], `the Fallen's by ring: ${fallen.map((x) => x.toFixed(2))}`);
  assert.ok(fallen[2] < 0.95 && fallen[0] > 1, `harder than their stats say from ring 5 on: ${fallen.map((x) => x.toFixed(2))}`);
});

test('calibrateRatio: in the first dynasty depth counts for more, for rivals and on Holy Ground too; on islands every card is a little easier (17P)', () => {
  const step = (dynasty, ctx = {}) => card({ dynasty, tier: 5, ...ctx }) / card({ dynasty, tier: 3, ...ctx });
  for (const ctx of [{}, { twist: 'holy' }]) for (const d of [2, 4, 7, 9]) assert.ok(step(1, ctx) < 0.85 * step(d, ctx), `two rings deeper: x${step(1, ctx).toFixed(2)} in the first dynasty, x${step(d, ctx).toFixed(2)} in dynasty ${d}`);
  assert.equal(step(1, { personality: 'passive' }), step(2, { personality: 'passive' }), 'not for the Free Folk, who hold the first two rings');
  for (const ctx of CTXS) assert.ok(Math.abs(calibrateRatio(1, { ...ctx, islands: true }) / calibrateRatio(1, { ...ctx, islands: false }) - CAL.islands) < 1e-9);
});

test('difficulty(): the label, chance and strength bar read the calibrated ratio, of the region the card is for; surrender reads the raw one', () => {
  const n = { plain: 0, capital: 0, throne: 0, holy: 0, raid: 0, bandit: 0, dragon: 0 }; // each kind the calibration has a number for
  const kind = (r) => (r.throne ? 'throne' : r.isCapital ? 'capital' : r.twist in n ? r.twist : r.type in n ? r.type : 'plain');
  const worlds = [[1, 1], [2, 1], [3, 4], [5, 3, { archipelago: true }], [4, 7, { crownOfAges: true }]];
  const islands = new Set();
  for (const [seed, level, opts] of worlds) {
    const world = generateWorld(seed, { dynasty: level, ...opts });
    const state = createGame(seed, world, 0);
    state.stats.battlesWon = 1;
    state.dynasty.level = level;
    for (const muster of [0, 10, 40, 400]) {
      state.upgrades = { ...state.upgrades, muster };
      const near = new Set(frontier(state, world));
      for (const { id } of world.regions.filter((r) => near.has(r.id) || (r.faction > 0 && kind(r) !== 'plain'))) {
        const d = difficulty(state, world, id);
        const region = world.regions[id];
        const ctx = { dynasty: level, personality: world.factions[region.faction].personality, twist: region.twist || null, type: region.type || null, capital: !!region.isCapital, throne: !!region.throne, tier: region.tier, islands: !!world.archipelago };
        islands.add(ctx.islands);
        assert.ok(Math.abs(d.ratio - calibrateRatio(d.rawRatio, ctx)) < 1e-9 * Math.max(1, d.ratio), `region ${id} of world ${seed}: ${JSON.stringify(ctx)}`);
        assert.equal(d.winChance, winChance(d.ratio));
        assert.ok(Math.abs(d.power / d.strength - d.ratio) < 1e-9 * Math.max(1, d.ratio), 'the bars agree with the label');
        assert.ok(Math.abs(d.power / d.rawStrength - d.rawRatio) < 1e-9 * Math.max(1, d.rawRatio));
        assert.equal(d.surrender, d.rawRatio >= ECONOMY.surrenderRatio, 'surrender at the raw line');
        n[kind(region)] += 1;
      }
    }
  }
  assert.ok(Math.min(...Object.values(n)) >= 4 && n.plain >= 30, JSON.stringify(n));
  assert.equal(islands.size, 2, 'on land and on islands');
});

test('difficulty(): a challenge continent keeps the raw card (its short ladder was tuned on it)', () => {
  const g = createChallengeGame('daily', dailySpec(20261007));
  const { state, world } = g;
  const ids = frontier(state, world);
  assert.ok(ids.length > 0);
  for (const id of ids) {
    const d = difficulty(state, world, id);
    assert.equal(d.ratio, d.rawRatio);
  }
});

test('tools/labelFit.mjs finds the numbers that made the fights', () => {
  const truth = structuredClone(CAL);
  truth.dynasty[2] = [0.95, 1.2, 2.2]; truth.freeFolkFar = 0.7; truth.islands = 1.4; truth.throne = 1; truth.personality.swarm = 0.6; truth.type.bandit = 0.8; truth.tier[4] = 1.5; truth.twist.raid = [0.6, 2.2]; truth.twistLine.holy = [1, 1.1, 0.95, 1.8];
  const rng = createRng(17);
  const rows = Array.from({ length: 24000 }, (_, i) => {
    const throne = i % 12 === 0;
    const r = { d: throne ? 7 : rng.pick([2, 3, 3, 7]), personality: throne ? 'usurper' : rng.pick(['passive', 'passive', 'aggressive', 'swarm', 'swarm']), twist: throne ? null : rng.pick([null, null, 'holy', 'raid']), type: rng.pick([null, 'bandit']), capital: throne, throne, tier: rng.pick([2, 3, 4, 4]), arch: rng.chance(0.5), rawRatio: 0.15 * Math.pow(20, rng.next()) };
    const p = winChance(calibrateRatio(r.rawRatio, { dynasty: r.d, personality: r.personality, twist: r.twist, type: r.type, capital: r.capital, throne: r.throne, tier: r.tier, islands: r.arch }, truth));
    return { ...r, won: rng.chance(p) };
  });
  const fit = fitCalibration(rows);
  assert.ok(logLoss(rows, fit) < logLoss(rows, CAL) - 0.01, 'the fit reads these fights better than the config');
  const near = (got, want, what) => assert.ok(Math.abs(got / want - 1) < 0.12, `${what}: ${got.toFixed(2)}, made with ${want}`);
  truth.dynasty[2].forEach((v, i) => near(fit.dynasty[2][i], v, `dynasty 3, ${i}`));
  truth.twistLine.holy.forEach((v, i) => near(fit.twistLine.holy[i], v, `Holy Ground, ${i}`));
  truth.twist.raid.forEach((v, i) => near(fit.twist.raid[i], v, `Raid, ${i}`));
  near(fit.freeFolkFar, 0.7, 'freeFolkFar'); near(fit.islands, 1.4, 'islands'); near(fit.throne, 1, 'throne'); near(fit.personality.swarm, 0.6, 'swarm'); near(fit.type.bandit, 0.8, 'bandit'); near(fit.tier[4], 1.5, 'tier 4');
  assert.equal(fit.dynasty[4][1], CAL.dynasty[4][1], 'a number none of the fights has keeps its value');
});
