#!/usr/bin/env node
// Fits the region card (game/meta/cardOdds.js) to real fights by maximum likelihood against the card's own winChance curve: every number of DIFFICULTY.rivals, by the fights
// against rivals, and of DIFFICULTY.freeFolk, by those against the Free Folk (game/config/meta.js). PLAN-PHASE15, PLAN-PHASE17 17P, PLAN-PHASE24 24B.
//   node tools/labelAudit.mjs --seeds=1-36 --probeEvery=3 --shake --jobs=4 --out=rows.json     the fights (about 25 minutes on 4 cores)
//   node tools/labelFit.mjs rows.json [more.json ...] [--folds=3] [--l2=3] [--every=1]         the fit (a minute or two; every n-th fight only, to try a shape)
// What each General is worth is measured apart (generalsWorth.mjs) and stands. It fits every other number the config has (but FIXED), so its shape is the config's: put a number in there (at 1) to try it, take one out to do without.
//   1. The cross-check: each of --folds groups of worlds is judged by a fit on all the others. Judge a shape by THIS. The fit on every world always looks
//      better with more numbers, and one made on 12 worlds was right on those and off elsewhere.
//   2. The fit on every world, rounded as the config has it, each with its uncertainty: paste it there.
// The rows need `army` and `foe` (labelAudit.mjs --shake).
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { winChance } from '../game/meta/progression.js';
import { cardOf, armyPower, regionStrength, placeFactor } from '../game/meta/cardOdds.js';
import { ECONOMY, DIFFICULTY } from '../game/config/meta.js';
import { auditTable, pairsLine } from './labelAudit.mjs';

export const CARD = { rivals: DIFFICULTY.rivals, freeFolk: DIFFICULTY.freeFolk };
const FIXED = new Set(['army.scale', 'region.scale', 'army.makeSec', 'region.horizonSec', 'army.field', 'place.lastTier']); // two are only units, two no fight can tell within a factor of two, and no campaign has Stables enough to fit
const PLAIN = new Set(['army.levy', 'army.levyCamp', 'army.firestorm', 'army.bulwark', 'army.volley', 'region.troops', 'region.unit', 'region.thinned']); // fitted as they are, the others by their logarithm
const FREE = /^(place\.(dynasty|challenge)|army\.(?!boons)|region)/; // not held near 1
/** No Boon is worth less than nothing (nobody would understand worse odds after a gift; where the fights say so it is by chance), and Firestorm burns no more than all there is. */
const boundsOf = (key) => (key.startsWith('army.boons.') ? [0, Infinity] : key === 'army.fireCap' ? [-Infinity, 0] : [-Infinity, Infinity]);

const ctxOf = (r) => ({ dynasty: r.d, personality: r.personality, twist: r.twist, type: r.type, capital: r.capital, throne: r.throne, tier: r.tier, challenge: r.challenge });
/** The ratio one of the two cards shows for the fight of this row. */
const ratioBy = (r, card) => (armyPower(r.army, { whole: r.foe.whole ?? r.foe.start }, card) / regionStrength(r.foe, card)) * placeFactor(ctxOf(r), card);
/** The ratio these cards show for the fight of this row. */
export const ratioOf = (r, cards = CARD) => ratioBy(r, cardOf(r.personality, cards));

/** The numbers of a card: `key` their path, `plain` how they are fitted, `free` whether nothing holds them near 1. */
function numbersOf(card) {
  const out = [];
  const walk = (x, path) => {
    for (const [k, v] of Object.entries(x)) {
      const key = [...path, k].join('.');
      if (typeof v === 'object') walk(v, [...path, k]);
      else if (!FIXED.has(key) && path[0] !== 'generals') out.push({ key, plain: PLAIN.has(key), free: FREE.test(key) });
    }
  };
  walk(card, []);
  return out;
}
const read = (card, n) => { const v = n.key.split('.').reduce((x, k) => x[k], card); return n.plain ? v : Math.log(v); };
function build(card, ns, theta) {
  const out = structuredClone(card);
  ns.forEach((n, i) => { const path = n.key.split('.'); const last = path.pop(); path.reduce((x, k) => x[k], out)[last] = n.plain ? theta[i] : Math.exp(theta[i]); });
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
export function logLoss(rows, card = CARD) {
  return rows.reduce((s, r) => { const p = winChance(ratioOf(r, card)); return s - Math.log(r.won ? p : 1 - p); }, 0) / rows.length;
}

/** Solves A x = b (Gauss, with pivots) for every b in `bs`. */
function solve(A, bs) {
  const n = A.length;
  A = A.map((row, i) => [...row, ...bs.map((b) => b[i])]);
  for (let i = 0; i < n; i++) {
    let m = i;
    for (let j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[m][i])) m = j;
    [A[i], A[m]] = [A[m], A[i]];
    for (let j = 0; j < n; j++) {
      const f = j === i ? 0 : A[j][i] / A[i][i];
      if (f) for (let k = i; k < A[i].length; k++) A[j][k] -= f * A[i][k];
    }
  }
  return bs.map((_, b) => A.map((row, i) => row[n + b] / row[i]));
}

/** The two cards of `from`'s shape that fit `rows` best, each by its own fights. @returns {{ card: object, errors: Map<string, number> }} `errors` by path ('rivals.army.levy') */
export function fitCard(rows, from = CARD, opts = {}) {
  const card = {};
  const errors = new Map();
  for (const [part, free] of [['rivals', false], ['freeFolk', true]]) {
    const one = fitOne(rows.filter((r) => (r.personality === 'passive') === free), from[part], opts);
    card[part] = one.card;
    for (const [k, v] of one.errors) errors.set(`${part}.${k}`, v);
  }
  return { card, errors };
}

/**
 * The card of `from`'s shape that fits `rows` best, starting from it: Fisher scoring, damped while a step makes it worse. ln ratio is linear in the logarithm of every
 * factor, so one step of each gives its exact weight in every fight; the PLAIN ones are weighed anew each round. `l2` holds the numbers that not every fight has (a
 * personality, a type, a Boon ...) near 1, so a rare one is not fitted to its luck. @returns {{ card: object, errors: Map<string, number> }}
 */
function fitOne(rows, from, { l2 = 3 } = {}) {
  const ns = numbersOf(from);
  let theta = ns.map((n) => read(from, n));
  const lnq = (th) => { const c = build(from, ns, th); return rows.map((r) => Math.log(ratioBy(r, c))); };
  const fixed = rows.map(() => []); // per fight [number, weight] of the factors that are in it
  const at0 = lnq(theta);
  ns.forEach((n, i) => { if (!n.plain) lnq(theta.map((v, k) => (k === i ? v + 1 : v))).forEach((x, r) => { if (Math.abs(x - at0[r]) > 1e-9) fixed[r].push([i, x - at0[r]]); }); });
  const met = new Set(fixed.flatMap((xs) => xs.map(([i]) => i)));
  const held = ns.map((n, i) => !n.plain && !met.has(i)); // no fight has it: it keeps its value
  const loss = (q, th) => rows.reduce((s, row, r) => { const [z] = logit(q[r]); return s + Math.log1p(Math.exp(row.won ? -z : z)); }, 0) + ns.reduce((s, n, i) => s + (n.free || held[i] ? 0 : l2 * th[i] ** 2), 0);
  let q = at0;
  let now = loss(q, theta);
  let damp = 1e-3;
  let H = [];
  for (let round = 0; round < 40; round++) {
    const plain = ns.flatMap((n, i) => { if (!n.plain) return []; const h = Math.max(1e-4, Math.abs(theta[i]) * 1e-3); const x = lnq(theta.map((v, k) => (k === i ? v + h : v))); return [[i, x.map((y, r) => (y - q[r]) / h)]]; });
    H = ns.map(() => new Float64Array(ns.length));
    const g = new Float64Array(ns.length);
    rows.forEach((row, r) => {
      const [z, slope] = logit(q[r]);
      const p = 1 / (1 + Math.exp(-z));
      const e = ((row.won ? 1 : 0) - p) * slope;
      const w = Math.max(1e-6, p * (1 - p)) * slope * slope;
      const mine = [...fixed[r], ...plain.map(([i, d]) => [i, d[r]])];
      for (const [i, a] of mine) { g[i] += e * a; const Hi = H[i]; for (const [j, b] of mine) Hi[j] += w * a * b; }
    });
    ns.forEach((n, i) => { if (!n.free && !held[i]) { g[i] -= 2 * l2 * theta[i]; H[i][i] += 2 * l2; } H[i][i] += 1e-6; });
    const edge = ns.map((n) => boundsOf(n.key));
    ns.forEach((n, i) => { if ((theta[i] <= edge[i][0] && g[i] < 0) || (theta[i] >= edge[i][1] && g[i] > 0)) { g[i] = 0; H[i][i] += 1e9; } }); // it stays at its bound, and the others are fitted to that
    let gain = 0;
    for (let tries = 0; tries < 12 && !gain; tries++) {
      const [step] = solve(H.map((row, i) => { const x = Float64Array.from(row); x[i] *= 1 + damp; return x; }), [g]);
      const next = theta.map((v, i) => (ns[i].plain ? Math.max(1e-4, Math.min(v + step[i], 3 * v)) : Math.max(edge[i][0], Math.min(v + step[i], edge[i][1]))));
      const q2 = lnq(next);
      const then = loss(q2, next);
      if (then < now) { gain = now - then; now = then; theta = next; q = q2; damp = Math.max(1e-7, damp / 5); } else damp *= 8;
    }
    if (gain < 0.02) break;
  }
  const inverse = solve(H, ns.map((_, i) => ns.map((__, j) => (i === j ? 1 : 0))));
  return { card: build(from, ns, theta), errors: new Map(ns.map((n, i) => [n.key, Math.sqrt(Math.max(0, inverse[i][i])) * (n.plain ? 1 : Math.exp(theta[i]))])) };
}

const labelAt = (ratio) => ECONOMY.difficultyLabels.find((l) => ratio >= l.min).label;
/** The rows as a card with these numbers would have read them. */
export const relabel = (rows, card = CARD) => rows.map((r) => { const ratio = ratioOf(r, card); return { ...r, ratio, label: labelAt(ratio), promised: winChance(ratio) }; });
const cells = (rows) => { const judged = auditTable(rows).filter((c) => c.judged); const off = judged.filter((c) => !c.ok); return `${off.length} of ${judged.length} cells off ${off.map((c) => `${c.slice}/${c.label} ${Math.round(100 * c.achieved)}% v ${Math.round(100 * c.promised)}% (n ${c.n})`).join('; ')}`; };
const bySrc = (rows, card) => ['probe', 'shaken'].map((src) => { const mine = rows.filter((r) => r.src === src); return mine.length ? `${src === 'probe' ? 'real' : src} ${logLoss(mine, card).toFixed(4)}` : ''; }).filter(Boolean).join(', ');

function main() {
  const argv = process.argv.slice(2);
  const args = Object.fromEntries(argv.filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? true]; }));
  let rows = argv.filter((a) => !a.startsWith('--')).flatMap((f) => JSON.parse(readFileSync(f, 'utf8'))).filter((r) => r.army && r.foe);
  if (args.every) rows = rows.filter((_, i) => i % Number(args.every) === 0);
  const l2 = Number(args.l2 ?? 3);
  const worlds = [...new Set(rows.map((r) => r.seed))].sort((a, b) => a - b);
  console.log(`${rows.length} fights in ${worlds.length} worlds, ${numbersOf(CARD.rivals).length + numbersOf(CARD.freeFolk).length} numbers; the config: log loss ${logLoss(rows).toFixed(4)} (${bySrc(rows, CARD)}), the real ones: ${cells(relabel(rows.filter((r) => r.src === 'probe')))}`);
  const folds = Number(args.folds ?? 3);
  const seen = [];
  for (let f = 0; f < folds && folds > 1; f++) {
    const mine = new Set(worlds.filter((_, i) => i % folds === f));
    seen.push(...relabel(rows.filter((r) => mine.has(r.seed)), fitCard(rows.filter((r) => !mine.has(r.seed)), CARD, { l2 }).card));
  }
  if (seen.length) {
    const of = (xs) => (xs.reduce((s, r) => s - Math.log(r.won ? r.promised : 1 - r.promised), 0) / xs.length).toFixed(4);
    const real = seen.filter((r) => r.src === 'probe');
    console.log(`on worlds the fit had not seen: log loss ${of(seen)} (real ${of(real)}, shaken ${of(seen.filter((r) => r.src === 'shaken'))}); the real ones: ${cells(real)}\n  ${pairsLine(real)}`);
  }
  const { card, errors } = fitCard(rows, CARD, { l2 });
  const round = (v, k) => { const d = v < 0.1 || k === 'troops' || k === 'unit' ? 1000 : 100; return k === 'scale' ? v : Math.round(v * d) / d; }; // (the exponents finer: a hundredth of one moves every card)
  const rounded = JSON.parse(JSON.stringify(card), (k, v) => (typeof v === 'number' ? round(v, k) : v));
  console.log(`\nthe fit on every world, rounded: log loss ${logLoss(rows, rounded).toFixed(4)} (unrounded ${logLoss(rows, card).toFixed(4)}; ${bySrc(rows, rounded)})`);
  const show = (x, path) => (Array.isArray(x) && typeof x[0] !== 'object' ? `[${x.map((v, i) => show(v, [...path, i])).join(', ')}]` : typeof x === 'object'
    ? `{ ${Object.entries(x).map(([k, v]) => `${k}: ${show(v, [...path, k])}`).join(', ')} }` : `${x}${errors.has(path.join('.')) ? `±${round(errors.get(path.join('.')), '')}` : ''}`);
  for (const [part, groups] of Object.entries(rounded)) for (const [group, xs] of Object.entries(groups)) { console.log(`  ${part} ${group}:`); for (const [k, v] of Object.entries(xs)) console.log(`    ${k}: ${show(v, [part, group, k])},`); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
