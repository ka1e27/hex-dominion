#!/usr/bin/env node
// Fits the card's calibration (DIFFICULTY.calibration in game/config/meta.js, read by progression.js calibrateRatio) to real fights by maximum
// likelihood against the card's own winChance curve (PLAN-PHASE15, PLAN-PHASE17 17P).
//   node tools/labelAudit.mjs --seeds=1-60 --probeEvery=3 --out=rows.json                       the fights (about 40 minutes on 4 cores)
//   node tools/labelFit.mjs rows.json [more.json ...] [--folds=1-12,13-24] [--l2=3]             the fit (seconds; a fold is twelve worlds unless you say so)
// It fits every number the config has, so its shape is the config's: put a number in there (at 1) to try it, take one out to do without.
//   1. The cross-check: each group of worlds in --folds is judged by a fit on all the others. Judge a shape by THIS. The fit on every world always looks
//      better with more numbers, and one made on 12 worlds was right on those and off elsewhere.
//   2. The fit on every world, rounded as the config has it: paste it there.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { winChance, calibrateRatio } from '../game/meta/progression.js';
import { ECONOMY, DIFFICULTY } from '../game/config/meta.js';
import { auditTable, pairsLine } from './labelAudit.mjs';

const ctxOf = (r) => ({ dynasty: r.d, personality: r.personality, twist: r.twist, type: r.type, capital: r.capital, throne: r.throne, tier: r.tier, islands: r.arch });

const LINES = new Set(['dynasty', 'twistLine']); // [exponent, factor, factor ...]
/**
 * The numbers of a calibration, `key` its path. Those in a line are fitted freely (`line`); its exponent as it is (`exp`), every factor by its
 * logarithm. The other factors are held near 1 (fitCalibration's l2).
 */
function numbersOf(cal) {
  const out = [];
  const walk = (x, path) => {
    for (const [k, v] of Object.entries(x)) {
      if (typeof v === 'object') walk(v, [...path, k]);
      else out.push({ key: [...path, k].join('.'), line: LINES.has(path[0]), exp: LINES.has(path[0]) && k === '0' });
    }
  };
  walk(cal, []);
  return out;
}
const read = (cal, n) => { const v = n.key.split('.').reduce((x, k) => x[k], cal); return n.exp ? v : Math.log(v); };
function build(cal, ns, theta) {
  const out = structuredClone(cal);
  ns.forEach((n, i) => { const path = n.key.split('.'); const last = path.pop(); path.reduce((x, k) => x[k], out)[last] = n.exp ? theta[i] : Math.exp(theta[i]); });
  return out;
}

// the card's curve: ln ratio -> logit of the chance, a line between the label edges
const EDGES = ECONOMY.difficultyLabels.filter((l) => l.min > 0).reverse().map((l) => [Math.log(l.min), Math.log(DIFFICULTY.winAtLabelEdge[l.label] / (1 - DIFFICULTY.winAtLabelEdge[l.label]))]);
function logit(x) {
  let i = 0;
  while (i < EDGES.length - 2 && x >= EDGES[i + 1][0]) i += 1;
  const slope = (EDGES[i + 1][1] - EDGES[i][1]) / (EDGES[i + 1][0] - EDGES[i][0]);
  return [EDGES[i][1] + slope * (x - EDGES[i][0]), slope];
}

/** The mean of -ln(the chance the card gave to what happened): lower is more honest. */
export function logLoss(rows, cal) {
  return rows.reduce((s, r) => { const p = winChance(calibrateRatio(r.rawRatio, ctxOf(r), cal)); return s - Math.log(r.won ? p : 1 - p); }, 0) / rows.length;
}

/** Solves A x = b (Gauss, with pivots). */
function solve(A, b) {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let m = i;
    for (let j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[m][i])) m = j;
    [A[i], A[m]] = [A[m], A[i]]; [b[i], b[m]] = [b[m], b[i]];
    for (let j = i + 1; j < n; j++) {
      const f = A[j][i] / A[i][i];
      if (f) { for (let k = i; k < n; k++) A[j][k] -= f * A[i][k]; b[j] -= f * b[i]; }
    }
  }
  const x = Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let k = i + 1; k < n; k++) s -= A[i][k] * x[k]; x[i] = s / A[i][i]; }
  return x;
}

/**
 * The calibration of `cal`'s shape that fits `rows` (labelAudit.mjs) best, starting from it. ln ratio is linear in the numbers (exponents as they
 * are, factors by their logarithm), so one step of each number gives its exact weight in every fight; then Fisher scoring. `l2` holds the
 * factors that not every fight has (a personality, a type, a tier ...) near 1, so a rare one is not fitted to its luck.
 */
export function fitCalibration(rows, cal = DIFFICULTY.calibration, { l2 = 3 } = {}) {
  const ns = numbersOf(cal);
  let theta = ns.map((n) => read(cal, n));
  const lnq = (th) => { const c = build(cal, ns, th); return rows.map((r) => Math.log(calibrateRatio(r.rawRatio, ctxOf(r), c))); };
  const base = lnq(theta);
  const weights = rows.map(() => []); // per fight [number, weight] for those that are in it
  ns.forEach((_, i) => lnq(theta.map((v, k) => (k === i ? v + 1 : v))).forEach((x, r) => { if (Math.abs(x - base[r]) > 1e-12) weights[r].push([i, x - base[r]]); }));
  const start = [...theta];
  const at = (th, r) => weights[r].reduce((s, [i, w]) => s + w * (th[i] - start[i]), base[r]);
  const loss = (th) => rows.reduce((s, row, r) => { const [z] = logit(at(th, r)); return s + Math.log(1 + Math.exp(row.won ? -z : z)); }, 0) + ns.reduce((s, n, i) => s + (n.line ? 0 : l2 * th[i] ** 2), 0);
  let now = loss(theta);
  for (let round = 0; round < 40; round++) {
    const H = ns.map(() => Array(ns.length).fill(0));
    const g = Array(ns.length).fill(0);
    rows.forEach((row, r) => {
      const [z, slope] = logit(at(theta, r));
      const p = 1 / (1 + Math.exp(-z));
      const e = ((row.won ? 1 : 0) - p) * slope;
      const w = Math.max(1e-6, p * (1 - p)) * slope * slope;
      for (const [i, a] of weights[r]) { g[i] += e * a; for (const [j, b] of weights[r]) H[i][j] += w * a * b; }
    });
    ns.forEach((n, i) => { if (!n.line) { g[i] -= 2 * l2 * theta[i]; H[i][i] += 2 * l2; } H[i][i] += 1e-6; });
    const step = solve(H, g);
    let k = 1;
    let next = theta.map((v, i) => v + step[i]);
    while (loss(next) > now && k > 1e-4) { k /= 2; next = theta.map((v, i) => v + k * step[i]); }
    const gain = now - loss(next);
    if (gain > 0) { theta = next; now -= gain; }
    if (gain < 0.01) break;
  }
  return build(cal, ns, theta);
}

const labelAt = (ratio) => ECONOMY.difficultyLabels.find((l) => ratio >= l.min).label;
/** The rows as a card with `cal` would have read them. */
const relabel = (rows, cal) => rows.map((r) => { const q = calibrateRatio(r.rawRatio, ctxOf(r), cal); return { ...r, ratio: q, label: labelAt(q), promised: winChance(q) }; });
const cells = (rows) => { const judged = auditTable(rows).filter((c) => c.judged); const off = judged.filter((c) => !c.ok); return { txt: `${off.length} of ${judged.length} cells off`, off: off.map((c) => `${c.slice}/${c.label} ${Math.round(100 * c.achieved)}% v ${Math.round(100 * c.promised)}% (n ${c.n})`).join('; ') }; };

function main() {
  const argv = process.argv.slice(2);
  const args = Object.fromEntries(argv.filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? true]; }));
  const rows = argv.filter((a) => !a.startsWith('--')).flatMap((f) => JSON.parse(readFileSync(f, 'utf8'))).filter((r) => r.src === 'probe' && r.rawRatio > 0 && Number.isFinite(r.rawRatio));
  const cal = DIFFICULTY.calibration;
  const l2 = Number(args.l2 ?? 3);
  console.log(`${rows.length} fights, ${numbersOf(cal).length} numbers`);
  const seen = [];
  const worlds = [...new Set(rows.map((r) => r.seed))].sort((a, b) => a - b);
  const twelves = worlds.filter((_, i) => i % 12 === 0).map((a, i) => `${a}-${worlds[Math.min(worlds.length, 12 * (i + 1)) - 1]}`);
  for (const fold of args.folds ? String(args.folds).split(',') : twelves) {
    const [a, b = a] = fold.split('-').map(Number);
    const mine = rows.filter((r) => r.seed >= a && r.seed <= b);
    if (!mine.length || mine.length === rows.length) continue;
    const fit = fitCalibration(rows.filter((r) => r.seed < a || r.seed > b), cal, { l2 });
    const out = relabel(mine, fit);
    seen.push(...out);
    console.log(`worlds ${fold}, by a fit on the others: log loss ${logLoss(mine, fit).toFixed(4)}, ${cells(out).txt}   (the config: ${logLoss(mine, cal).toFixed(4)}, ${cells(relabel(mine, cal)).txt})`);
  }
  if (seen.length) { const c = cells(seen); console.log(`all of them together: ${c.txt} ${c.off}\n  ${pairsLine(seen)}`); }
  const fit = fitCalibration(rows, cal, { l2 });
  const rounded = JSON.parse(JSON.stringify(fit), (_, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v));
  const c = cells(relabel(rows, rounded));
  console.log(`\nthe fit on every world, rounded: log loss ${logLoss(rows, rounded).toFixed(4)} (unrounded ${logLoss(rows, fit).toFixed(4)}), ${c.txt} ${c.off}`);
  for (const [k, v] of Object.entries(rounded)) console.log(`  ${k}: ${JSON.stringify(v)},`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
