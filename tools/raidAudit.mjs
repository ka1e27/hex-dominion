#!/usr/bin/env node
// PLAN-PHASE24 24D: are the odds of a raid honest? The toast, the card and the roll of an absence all say meta/frontier.js estimateDefense; here the same raids are
// fought to the end on states of real campaigns (the patient player, every dynasty), by everyone who may command: the player in person (battle/bot.js decideDefense),
// the Militia Captain, and a General of theirs.
//   node tools/raidAudit.mjs --seeds=1-12 [--jobs=4] [--maxD=6] [--probeEvery=3] [--out=rows.json]
//   node tools/raidAudit.mjs --report rows.json [more.json]       said against held, by commander, dynasty, label and rival
//   node tools/raidAudit.mjs --fit rows.json [more.json]          the numbers of FRONTIER.estimate.fit by maximum likelihood, and how they do on worlds they have not seen
// Every raid is fought as it stands (src 'real') and once more with the army's upgrades moved at random and other fortifications ('shaken'): in a campaign everything
// rises together, so only shaken raids can tell what each part is worth.
import { writeFileSync, readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runDynasties, foundNext, hooks } from './campaign.mjs';
import { playDefense } from './balance.mjs';
import { shakenState } from './labelAudit.mjs';
import { borderingRivals, raidDepth, estimateDefense, defenseRunFor } from '../game/meta/frontier.js';
import { playerBattleStats } from '../game/meta/progression.js';
import { ensureGenerals } from '../game/meta/generalsState.js';
import { canBuildDefenseArena } from '../game/battle/defenseArena.js';
import { defenseParts } from '../game/battle/defenseEstimate.js';
import { FORT_TYPES, FORTS } from '../game/config/frontier.js';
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
  return { who: general ? 'general' : who, level: general ? general.level : 0, said: est.winChance, ratio: est.ratio, held: result === 'win', sec, parts };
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
        general = rng.pick(roster);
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
    cut('D', (r) => r.d); cut('', (r) => r.personality); cut('forts ', (r) => r.forts); cut('', (r) => r.src);
    if (who === 'general') cut('level ', (r) => `${String(Math.ceil(r.level / 3) * 3 - 2).padStart(2)}+`);
  }
}

const range = (s) => String(s).split(',').flatMap((p) => (p.includes('-') ? (([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i))(p.split('-').map(Number)) : [Number(p)]));

async function main() {
  const argv = process.argv.slice(2);
  const args = Object.fromEntries(argv.filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? true]; }));
  const files = argv.filter((a) => !a.startsWith('--'));
  if (args.worker) { writeFileSync(args.out, JSON.stringify(auditJob({ seed: Number(args.seed), maxD: Number(args.maxD || 6), probeEvery: Number(args.probeEvery || 3) }))); return; }
  let rows = files.flatMap((f) => JSON.parse(readFileSync(f, 'utf8')));
  if (args.report) { report(rows); return; }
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
