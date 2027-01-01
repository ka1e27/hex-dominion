#!/usr/bin/env node
// PLAN-PHASE24 24D: are the odds of a raid honest? The toast, the card and the roll of an absence all say meta/frontier.js estimateDefense; here the same raids are
// fought to the end on states of real campaigns (the patient player, every dynasty), by everyone who may command: the player in person (battle/bot.js decideDefense),
// the Militia Captain, and a General of theirs.
//   node tools/raidAudit.mjs --seeds=1-12 [--jobs=4] [--maxD=6] [--probeEvery=3] [--out=rows.json]
//   node tools/raidAudit.mjs --report rows.json [more.json]       said against held, by commander, dynasty, label and rival
//   node tools/raidAudit.mjs --fit rows.json [more.json]          the numbers of FRONTIER.estimate by maximum likelihood, and how they do on worlds they have not seen
// Every raid is fought as it stands (src 'real') and once more with the army's upgrades moved at random and other fortifications ('shaken'): in a campaign everything
// rises together, so only shaken raids can tell what each part is worth.
import { writeFileSync, readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runDynasties, foundNext, hooks } from './campaign.mjs';
import { playDefense } from './balance.mjs';
import { shakenState, SHAKE } from './labelAudit.mjs';
import { borderingRivals, raidDepth, estimateDefense, defenseRunFor } from '../game/meta/frontier.js';
import { playerBattleStats } from '../game/meta/progression.js';
import { ensureGenerals, addMercenary } from '../game/meta/generalsState.js';
import { canBuildDefenseArena } from '../game/battle/defenseArena.js';
import { defenseParts, weighDefense, defenseLogit } from '../game/battle/defenseEstimate.js';
import { FORT_TYPES, FORTS, FRONTIER } from '../game/config/frontier.js';
import { GENERALS } from '../game/config/generals.js';
import { createRng, hash32 } from '../game/core/rng.js';

/** One raid fought to the end by `who`, and what the card said of it. */
function fight(state, world, raid, who, general) {
  const stats = general ? playerBattleStats(state, world, raid.toRegionId, { commander: general }) : null;
  const est = estimateDefense(state, world, raid.toRegionId, raid, general ? { nowMs: 0, general } : { nowMs: 0, commander: who });
  const run = defenseRunFor(state, world, raid, stats, { nowMs: 0 });
  const { arena, player, enemy } = run.battle;
  const parts = defenseParts(arena, player, enemy);
  const { result, sec } = playDefense(run, general ? 'general' : who, general);
  return { who: general ? 'general' : who, ...(general ? { kind: general.kind, level: general.level } : {}), said: est.winChance, ratio: est.ratio, held: result === 'win', sec, parts };
}

/** Every rival's likeliest raid on the realm as it stands, fought by all who may command; then shaken. */
export function probeRaids(live, world, meta = {}) {
  const rows = [];
  const real = structuredClone(live);
  real.frontier = undefined;
  real.militia = undefined;
  for (const { faction, pairs } of borderingRivals(real, world)) {
    const pair = pairs.find((p) => canBuildDefenseArena(world, real.owner, p.to, faction));
    if (!pair) continue;
    const rng = createRng(hash32(world.seed, real.dynasty.level, real.owner.filter((f) => f === 0).length, pair.to, faction));
    for (const src of ['real', 'shaken']) {
      const state = structuredClone(src === 'real' ? real : shakenState(real, world, pair.to));
      const roster = ensureGenerals(state).roster;
      let general = roster[0];
      if (src === 'shaken') {
        state.forts = { ...state.forts, [pair.to]: FORT_TYPES.filter(() => rng.chance(0.4)).map((type) => ({ type, level: rng.int(1, FORTS.maxLevel[type]) })) };
        general = rng.chance(SHAKE.mercenary) ? addMercenary(state) : rng.pick(roster);
        general.level = rng.int(1, GENERALS.maxLevel);
      }
      const raid = { id: 1, faction, fromRegionId: pair.from, toRegionId: pair.to, depth: raidDepth(state, world, pair.to), first: false };
      const at = { src, ...meta, d: state.dynasty.level, tier: world.regions[pair.to].tier, personality: world.factions[faction].personality, arch: !!world.archipelago, forts: (state.forts?.[pair.to] || []).length };
      for (const [who, g] of [['captain', null], ['inPerson', null], ['general', general]]) {
        try { rows.push({ ...at, ...fight(state, world, raid, who, g) }); } catch { /* a border the arena cannot build */ }
      }
    }
  }
  return rows;
}

/** One campaign of the patient player, `maxD` dynasties long, with the raids of every `probeEvery`-th conquest fought out. */
export function auditJob({ seed, maxD = 6, probeEvery = 3 }) {
  const rows = [];
  let k = 0;
  hooks.onConquest = (state, world) => { k += 1; if (k % probeEvery === 0) rows.push(...probeRaids(state, world, { seed })); };
  try { runDynasties(seed, maxD, { policy: 'human' }); } finally { hooks.onConquest = null; }
  return rows;
}

const mean = (xs, f) => xs.reduce((s, x) => s + f(x), 0) / xs.length;
const LABELS = [['Easy', 0.85, 1.01], ['Fair', 0.6, 0.85], ['Hard', 0.35, 0.6], ['Deadly', 0, 0.35]];

export function report(rows, said = (r) => r.said) {
  const line = (name, xs) => `${name.padEnd(24)} ${String(xs.length).padStart(5)}  held ${(100 * mean(xs, (r) => +r.held)).toFixed(0).padStart(3)}  said ${(100 * mean(xs, said)).toFixed(0).padStart(3)}   ${LABELS.map(([l, a, b]) => { const y = xs.filter((r) => said(r) >= a && said(r) < b); return `${l} ${String(y.length).padStart(4)}: ${y.length ? `${(100 * mean(y, (r) => +r.held)).toFixed(0)}/${(100 * mean(y, said)).toFixed(0)}` : '-'}`.padEnd(18); }).join(' ')}`;
  for (const who of ['captain', 'inPerson', 'general']) {
    const mine = rows.filter((r) => r.who === who);
    if (!mine.length) continue;
    console.log(line(who, mine));
    const cut = (name, key) => { for (const k of [...new Set(mine.map(key))].sort()) { const y = mine.filter((r) => key(r) === k); if (y.length >= 40) console.log(line(`  ${name}${k}`, y)); } };
    cut('D', (r) => r.d); cut('', (r) => r.personality); cut('forts ', (r) => r.forts); cut('sites ', (r) => Math.min(r.parts.sites, 7)); cut('', (r) => r.src);
    if (who === 'general') cut('', (r) => r.kind || '');
    if (who === 'general') cut('level ', (r) => `${String(Math.ceil(r.level / 3) * 3 - 2).padStart(2)}+`);
  }
}

// --- the fit -----------------------------------------------------------------------------------------------------------------------

const WEIGHTS = ['keepWeight', 'makeSec', 'towerWeight', 'haloWeight', 'unitExp', 'foeExp', 'siteExp'];
/** FRONTIER.estimate as a list of numbers and back (a rival's kind and a General's by their logarithm: factors). */
const KEYS = [...WEIGHTS, ...Object.keys(FRONTIER.estimate.rival).map((k) => `rival.${k}`), ...Object.keys(FRONTIER.estimate.kinds).map((k) => `kinds.${k}`), ...Object.entries(FRONTIER.estimate.fit).flatMap(([who, v]) => v.map((_, i) => `fit.${who}.${i}`))];
const read = (cfg) => KEYS.map((k) => { const [a, b, i] = k.split('.'); return b === undefined ? cfg[a] : i === undefined ? Math.log(cfg[a][b]) : cfg[a][b][i]; });
export function toConfig(xs) {
  const cfg = { ...FRONTIER.estimate, rival: {}, kinds: {}, fit: {} };
  KEYS.forEach((k, n) => { const [a, b, i] = k.split('.'); if (b === undefined) cfg[a] = xs[n]; else if (i === undefined) cfg[a][b] = Math.exp(xs[n]); else (cfg[a][b] ||= [])[i] = xs[n]; });
  return cfg;
}
const whoOf = (r) => (r.who === 'general' ? { kind: r.kind, grown: (r.level - 1) / (GENERALS.maxLevel - 1) } : r.who);
/** What the card would say of a raid with these numbers, as a logit: the game's own weighing. */
const logitOf = (r, cfg) => defenseLogit(weighDefense(r.parts, r.personality, cfg).ratio, whoOf(r), cfg);
const lossOf = (held, z) => Math.log1p(Math.exp(held ? -z : z));
export const logLoss = (rows, cfg) => rows.reduce((s, r) => s + lossOf(r.held, logitOf(r, cfg)), 0) / rows.length;

/** Maximum likelihood, by damped Newton steps from today's numbers. */
export function fitRaids(rows) {
  let x = read(FRONTIER.estimate);
  const logits = (t) => { const cfg = toConfig(t); return rows.map((r) => logitOf(r, cfg)); };
  const total = (z) => rows.reduce((s, r, i) => s + lossOf(r.held, z[i]), 0);
  let z = logits(x);
  let now = total(z);
  let damp = 1e-2;
  const n = KEYS.length;
  for (let round = 0; round < 80; round++) {
    const D = KEYS.map((_, i) => logits(x.map((v, j) => (j === i ? v + 1e-4 : v))).map((y, r) => (y - z[r]) / 1e-4));
    const H = Array.from({ length: n }, () => new Float64Array(n + 1));
    rows.forEach((r, m) => {
      const p = 1 / (1 + Math.exp(-z[m]));
      const w = Math.max(1e-6, p * (1 - p));
      for (let i = 0; i < n; i++) { const a = D[i][m]; if (!a) continue; H[i][n] += ((r.held ? 1 : 0) - p) * a; for (let j = 0; j < n; j++) H[i][j] += w * a * D[j][m]; }
    });
    let gain = 0;
    for (let t = 0; t < 12 && !gain; t++) {
      const A = H.map((row, i) => { const y = Float64Array.from(row); y[i] = y[i] * (1 + damp) + 1e-6; return y; });
      for (let i = 0; i < n; i++) {
        let m = i;
        for (let j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[m][i])) m = j;
        [A[i], A[m]] = [A[m], A[i]];
        for (let j = 0; j < n; j++) { const f = j === i ? 0 : A[j][i] / A[i][i]; if (f) for (let k = i; k <= n; k++) A[j][k] -= f * A[i][k]; }
      }
      const next = x.map((v, i) => v + A[i][n] / A[i][i]);
      const then = next.every(Number.isFinite) ? total(logits(next)) : NaN;
      if (then < now) { gain = now - then; now = then; x = next; z = logits(next); damp = Math.max(1e-7, damp / 5); } else damp *= 8;
    }
    if (gain < 0.01) break;
  }
  return toConfig(x);
}

/** The numbers, how well today's and the new ones do, and the audit on worlds the fit has not seen. */
export function printFit(rows, folds = 3) {
  const round = (x) => Number(x.toFixed(2));
  const cfg = fitRaids(rows);
  const worlds = [...new Set(rows.map((r) => r.seed))].sort((a, b) => a - b);
  const unseen = new Map();
  for (let f = 0; f < folds; f++) {
    const mine = new Set(worlds.filter((_, i) => i % folds === f));
    const part = fitRaids(rows.filter((r) => !mine.has(r.seed)));
    for (const r of rows) if (mine.has(r.seed)) unseen.set(r, logitOf(r, part));
  }
  report(rows, (r) => 1 / (1 + Math.exp(-unseen.get(r))));
  console.log(`\nlog loss: as said then ${mean(rows, (r) => -Math.log(r.held ? r.said : 1 - r.said)).toFixed(4)}, today's numbers ${logLoss(rows, FRONTIER.estimate).toFixed(4)}, fitted on other worlds ${mean(rows, (r) => lossOf(r.held, unseen.get(r))).toFixed(4)}`);
  const out = { ...Object.fromEntries(WEIGHTS.map((k) => [k, round(cfg[k])])), ...Object.fromEntries(['rival', 'kinds'].map((g) => [g, Object.fromEntries(Object.entries(cfg[g]).map(([k, v]) => [k, round(v)]))])), fit: Object.fromEntries(Object.entries(cfg.fit).map(([k, v]) => [k, v.map(round)])) };
  console.log(JSON.stringify(out));
  return out;
}

const range = (s) => String(s).split(',').flatMap((p) => (p.includes('-') ? (([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i))(p.split('-').map(Number)) : [Number(p)]));

async function main() {
  const argv = process.argv.slice(2);
  const args = Object.fromEntries(argv.filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? true]; }));
  const files = argv.filter((a) => !a.startsWith('--'));
  if (args.worker) { writeFileSync(args.out, JSON.stringify(auditJob({ seed: Number(args.seed), maxD: Number(args.maxD || 6), probeEvery: Number(args.probeEvery || 3) }))); return; }
  let rows = files.flatMap((f) => JSON.parse(readFileSync(f, 'utf8')));
  if (args.report) { report(rows); return; }
  if (args.fit) { printFit(rows); return; }
  const dir = mkdtempSync(join(tmpdir(), 'raidaudit-'));
  const list = range(args.seeds || '1-4');
  rows = [];
  const one = () => {
    if (!list.length) return Promise.resolve();
    const seed = list.shift();
    const out = join(dir, `${seed}.json`);
    return new Promise((res) => {
      spawn(process.execPath, [fileURLToPath(import.meta.url), '--worker', `--seed=${seed}`, `--maxD=${args.maxD || 6}`, `--probeEvery=${args.probeEvery || 3}`, `--out=${out}`], { stdio: ['ignore', 'ignore', 'inherit'] })
        .on('exit', () => { try { const r = JSON.parse(readFileSync(out, 'utf8')); rows.push(...r); console.log(`seed ${seed}: ${r.length} raids`); } catch { console.log(`seed ${seed}: FAILED`); process.exitCode = 1; } res(); });
    }).then(one);
  };
  await Promise.all(Array.from({ length: Number(args.jobs || 4) }, one));
  if (args.out) writeFileSync(args.out, JSON.stringify(rows));
  report(rows);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
