#!/usr/bin/env node
// What is each General worth to an attack? The same fights, led by nobody and by every General at level 1, 5 and 10: DIFFICULTY.*.generals (game/config/meta.js).
// The fights of a campaign cannot tell it: there a level comes with a later dynasty, and who knows a rival is sent against that rival (PLAN-PHASE25 25F).
//   node tools/generalsWorth.mjs --seeds=101-124 [--jobs=4]     about 5 minutes on 4 cores
// x: so many times the Army Power of the Militia Captain wins as often. A General counts only where the card credits them (the Admiral by the sea, no Oracle on Holy Ground).
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runDynasties, hooks } from './campaign.mjs';
import { probeFight } from './labelAudit.mjs';
import { difficulty, attackableFrontier, winChance } from '../game/meta/progression.js';
import { ensureGenerals, addMercenary, recruitChampion, generalPart } from '../game/meta/generalsState.js';
import { GENERALS } from '../game/config/generals.js';
import { createRng, hash32 } from '../game/core/rng.js';

const LEVELS = [1, 5, 10];
const EVERY = 3;        // conquests between two looks at the frontier
const SHARE = 0.75;     // of the regions there ...
const DOUBT = [0.3, 0.8]; // ... that the Militia Captain wins this often, as the card has it

function fightsOf(seed) {
  const rows = [];
  let k = 0;
  hooks.onConquest = (live, world) => {
    k += 1;
    if (k % EVERY) return;
    const real = structuredClone(live);
    for (const id of attackableFrontier(real, world)) {
      const d = difficulty(real, world, id, { commander: null });
      const rng = createRng(hash32(seed, real.dynasty.level, k, id));
      if (d.surrender || d.winChance < DOUBT[0] || d.winChance > DOUBT[1] || !rng.chance(SHARE)) continue;
      const s = structuredClone(real);
      const mine = ensureGenerals(s);
      mine.roster = mine.roster.filter((g) => g.kind === 'marshal');
      for (const faction of [2, 3, 4, 5, 6]) recruitChampion(s, faction);
      addMercenary(s);
      const picks = GENERALS.skillLevels.map(() => rng.int(0, 1));
      const row = { free: world.factions[s.owner[id]].personality === 'passive', ratio: d.ratio, nobody: probeFight(s, world, id, null, true), by: [] };
      for (const g of ensureGenerals(s).roster) {
        const part = generalPart(g, world, id, s.owner[id], world.regions[id].twist === 'holy');
        if (!part) continue;
        for (const level of LEVELS) {
          g.level = level;
          g.skills = picks.filter((_, i) => level >= GENERALS.skillLevels[i]);
          row.by.push({ kind: g.kind, level, knows: part.knows, won: probeFight(s, world, id, g, true) });
        }
      }
      rows.push(row);
    }
  };
  runDynasties(seed, 5, { policy: 'human' });
  return rows;
}

/** The factor on the card's ratio at which its chances add up to these wins. `fights`: { ratio, won }. */
function factor(fights) {
  const won = fights.filter((f) => f.won).length;
  let [lo, hi] = [Math.log(0.05), Math.log(20)];
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (fights.reduce((s, f) => s + winChance(f.ratio * Math.exp(mid)), 0) < won) lo = mid; else hi = mid; }
  return Math.exp((lo + hi) / 2);
}

function report(rows) {
  const share = (fights) => `${((100 * fights.filter((f) => f.won).length) / fights.length).toFixed(0)}%`;
  for (const free of [false, true]) {
    console.log(free ? 'against the Free Folk' : 'against a rival');
    const mine = rows.filter((r) => r.free === free);
    for (const kind of new Set(mine.flatMap((r) => r.by.map((b) => b.kind)))) {
      for (const knows of [false, true]) {
        const there = mine.filter((r) => r.by.some((b) => b.kind === kind && b.knows === knows));
        if (there.length < 15) continue;
        const alone = there.map((r) => ({ ratio: r.ratio, won: r.nobody }));
        const at = LEVELS.map((level) => { const led = there.map((r) => ({ ratio: r.ratio, won: r.by.find((b) => b.kind === kind && b.level === level).won })); return `L${level} ${share(led)} x${(factor(led) / factor(alone)).toFixed(2)}`; });
        console.log(`  ${`${kind}${knows ? ', who knows them' : ''}`.padEnd(30)} ${String(there.length).padStart(5)} fights, without ${share(alone)}   ${at.join('   ')}`);
      }
    }
  }
}

async function main() {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => a.slice(2).split('=')));
  if (args.worker) { process.stdout.write(JSON.stringify(fightsOf(Number(args.worker)))); return; }
  const [from, to = from] = (args.seeds || '101-124').split('-').map(Number);
  const todo = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const rows = [];
  const work = async () => {
    for (let seed = todo.shift(); seed != null; seed = todo.shift()) {
      rows.push(...await new Promise((done, fail) => {
        const child = spawn(process.execPath, [fileURLToPath(import.meta.url), `--worker=${seed}`], { stdio: ['ignore', 'pipe', 'inherit'] });
        let text = '';
        child.stdout.on('data', (d) => { text += d; });
        child.on('close', (code) => (code ? fail(new Error(`seed ${seed}: exit ${code}`)) : done(JSON.parse(text))));
      }));
    }
  };
  await Promise.all(Array.from({ length: Number(args.jobs || 4) }, work));
  report(rows);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
