#!/usr/bin/env node
// PLAN-PHASE18 18D: what does a defeat say about the next attack on the same region? A battle has no dice, so an army that has just been beaten is beaten again;
// the card's chance is an average over many regions. Measured in real campaigns (tools/campaign.mjs, the patient player): at every conquest every attackable
// region with a chance of 15 % or more is fought `--n` times by the bot, each time with an army nudged by up to 4 %. Then: after one, two or three defeats in
// a row at one moment, how often was the region won again, as a share of the chance on its card, by the growth of Army Power since. Twice over:
//   goes on   at a later moment of the same dynasty, whatever had changed by then
//   at once   at the same moment, with nothing but army levels bought (at every fourth conquest)
// A player does the one or the other. The game's own law (INTEL.defeat, meta/intel.js shareAgain) should lie between the two.
// Worlds differ a lot: nine of them can be off by 0.15 at any point, so judge by thirty and more.
//
//   node tools/defeatAudit.mjs [--seeds=1-9] [--jobs=3] [--n=4] [--dynasties=3] [--out=rows.json]      28 worlds with 4 jobs in about 9 minutes; exit 1 when the law is off
//   node tools/defeatAudit.mjs --report=rows.json[,more.json]
import { writeFileSync, readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runDynasties, hooks } from './campaign.mjs';
import { probeFight, commanderFor } from './labelAudit.mjs';
import { difficulty, attackableFrontier } from '../game/meta/progression.js';
import { shareAgain } from '../game/meta/intel.js';
import { UPGRADES, upgradeCost, levelOf } from '../game/meta/upgrades.js';
import { createRng } from '../game/core/rng.js';

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true]; }));
const NUDGE = 0.04;
const MIN_CHANCE = 0.15;
const GROWTH = [[1, 1.0001], [1.0001, 1.03], [1.03, 1.06], [1.06, 1.1], [1.1, 1.17], [1.17, 1.22], [1.22, 1.3], [1.3, 1.4], [1.4, 1.55], [1.55, 2]];
const OFF = 0.15; // the law may be this far from the middle of the two cases, where a hundred defeats and more stand behind each
const BUY = [1.04, 1.08, 1.13, 1.19, 1.26, 1.35, 1.47, 1.7]; // how much stronger the army is made at once ...
const BUY_EVERY = 4; // ... at every so many conquests, for the regions that won a fight against it
const ARMY = ['recruitment', 'steel', 'armour', 'logistics', 'muster'];

/** What the game says is left of the card's chance after `times` defeats with an army of Army Power `then`, now that it has `now`. */
function law(then, now, times) {
  const of = (power) => shareAgain({ intel: { 0: { beatenAt: Array(times).fill(then) } } }, 0, power);
  if (of(then) >= 1) throw new Error('the game does not see these defeats: has the field in state.intel another name by now?'); // (it had, from 24B to 24K, and the law read 1.00 everywhere)
  return of(now);
}

/** Every attackable region at every conquest of one world: { seed, d, id, k (the conquest), power, p (the card's chance), sab, won, n, bought?: [{ power, p, won, n }] }. */
function play(seed, dynasties, n) {
  const rng = createRng(seed);
  const nudge = (player) => { for (const key of ['atk', 'def', 'growth', 'campTroops']) player[key] *= 1 + NUDGE * (2 * rng.next() - 1); };
  const rows = [];
  let k = 0;
  hooks.onConquest = (state, world, row) => {
    k += 1;
    const s = structuredClone(state);
    for (const id of attackableFrontier(s, world)) {
      const general = commanderFor(s, world, id, (row.wallSec || 0) * 1000);
      const card = (at) => difficulty(at, world, id, general ? { commander: general } : {});
      const fights = (at) => { let won = 0; for (let i = 0; i < n; i += 1) won += probeFight(at, world, id, general, true, nudge) ? 1 : 0; return won; };
      const d = card(s);
      if (d.surrender || d.winChance < MIN_CHANCE) continue;
      let won;
      try { won = fights(s); } catch { continue; } // no arena
      const r = { seed, d: s.dynasty.level, id, k, power: d.power, p: d.winChance, sab: s.intel?.[id]?.sabotage || 0, won, n };
      rows.push(r);
      if (won === n || k % BUY_EVERY) continue;
      r.bought = [];
      const richer = structuredClone(s);
      for (const growth of BUY) {
        let now = card(richer);
        while (now.power < growth * d.power) { // the cheapest army level, again and again, as a player buys
          const next = ARMY.filter((u) => UPGRADES[u].max == null || levelOf(richer, u) < UPGRADES[u].max).sort((a, b) => upgradeCost(a, levelOf(richer, a)) - upgradeCost(b, levelOf(richer, b)))[0];
          richer.upgrades[next] = levelOf(richer, next) + 1;
          now = card(richer);
        }
        r.bought.push({ power: now.power, p: now.winChance, won: fights(richer), n });
      }
    }
  };
  runDynasties(seed, dynasties, { policy: 'human' });
  return rows;
}

const pick = (n, k) => (k > n ? 0 : k === 0 ? 1 : (pick(n - 1, k - 1) * n) / k); // n over k

/** Prints the table; true when the law holds everywhere it can be judged. */
function report(rows) {
  const regions = new Map();
  for (const r of rows) { const key = `${r.seed} ${r.d} ${r.id}`; if (!regions.has(key)) regions.set(key, []); regions.get(key).push(r); }
  console.log(`${rows.length} regions at one moment each, of ${new Set(rows.map((r) => r.seed)).size} worlds. Won again, as a share of the card's chance, by the growth of Army Power`);
  console.log([''.padEnd(22), ...GROWTH.map(([a, b]) => (b < 1.001 ? 'same army' : `x${a.toFixed(2)}-${b}`).padStart(10))].join(' '));
  let holds = true;
  for (const times of [1, 2, 3]) {
    const bins = () => GROWTH.map(() => ({ defeats: 0, won: 0, card: 0, law: 0 }));
    const cases = { 'goes on': bins(), 'at once': bins() };
    const add = (into, lost, r, won, n, weight) => {
      const growth = Math.max(1, r.power / lost.power);
      const bin = into[GROWTH.findIndex(([a, b]) => growth >= a && growth < b)];
      if (!bin || !n) return;
      const share = law(lost.power, r.power, times);
      bin.defeats += weight; bin.won += weight * won / n; bin.card += weight * r.p; bin.law += weight * r.p * share;
    };
    for (const list of regions.values()) {
      list.sort((a, b) => a.k - b.k);
      list.forEach((lost, i) => {
        const weight = pick(lost.n - lost.won, times) / pick(lost.n, times); // how likely the first `times` fights of these were all lost
        if (!weight) return;
        for (const into of Object.values(cases)) add(into, lost, lost, lost.won, lost.n - times, weight);
        for (const later of list.slice(i + 1)) if (later.sab === lost.sab) add(cases['goes on'], lost, later, later.won, later.n, weight);
        for (const b of lost.bought || []) add(cases['at once'], lost, b, b.won, b.n, weight);
      });
    }
    const enough = (b, defeats = 20) => b.defeats >= defeats;
    const share = (b, of) => b[of] / b.card;
    const line = (name, cells) => console.log([name.padEnd(22), ...cells.map((c) => c.padStart(10))].join(' '));
    console.log(times === 1 ? 'one defeat' : `${times} defeats in a row`);
    for (const [name, list] of Object.entries(cases)) line(`  ${name}`, list.map((b) => (enough(b) ? share(b, 'won').toFixed(2) : '-')));
    line('  the law', GROWTH.map((_, i) => {
      const known = Object.values(cases).map((list) => list[i]).filter((b) => enough(b));
      if (!known.length) return '-';
      const middle = (of) => known.reduce((sum, b) => sum + share(b, of), 0) / known.length;
      const law = middle('law');
      const off = known.length === 2 && known.every((b) => enough(b, 100)) && Math.abs(middle('won') - law) > OFF;
      if (off) holds = false;
      return `${law.toFixed(2)}${off ? '!' : ''}`;
    }));
  }
  console.log(holds ? 'THE LAW HOLDS' : `THE LAW IS OFF by more than ${OFF} from the middle of the two where marked: fit INTEL.defeat (game/config/intel.js) again`);
  return holds;
}

if (args.seed) {
  writeFileSync(args.out, JSON.stringify(play(Number(args.seed), Number(args.dynasties), Number(args.n))));
} else if (args.report) {
  process.exit(report(args.report.split(',').flatMap((f) => JSON.parse(readFileSync(f, 'utf8')))) ? 0 : 1);
} else {
  const [from, to = from] = String(args.seeds ?? '1-9').split('-').map(Number);
  const seeds = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const dir = mkdtempSync(join(tmpdir(), 'defeats-'));
  const rows = [];
  await Promise.all(Array.from({ length: Number(args.jobs ?? 3) }, async () => {
    while (seeds.length) {
      const seed = seeds.shift();
      const out = join(dir, `${seed}.json`);
      const code = await new Promise((done) => {
        spawn(process.execPath, [fileURLToPath(import.meta.url), `--seed=${seed}`, `--n=${args.n ?? 4}`, `--dynasties=${args.dynasties ?? 3}`, `--out=${out}`], { stdio: ['ignore', 'ignore', 'inherit'] }).on('exit', done);
      });
      if (code) throw new Error(`the world of seed ${seed} could not be played`);
      rows.push(...JSON.parse(readFileSync(out, 'utf8')));
      console.log(`seed ${seed}: ${rows.length} rows so far`);
    }
  }));
  if (args.out) writeFileSync(args.out, JSON.stringify(rows));
  process.exit(report(rows) ? 0 : 1);
}
