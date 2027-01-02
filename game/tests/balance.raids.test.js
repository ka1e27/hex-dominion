// The odds of a raid are honest (PLAN-PHASE24 24D): what the toast and the card say of a raid on one of your regions is how often such raids are really held, whoever
// commands. Real raids on the realms of real campaigns, fought to the end (tools/raidAudit.mjs probeRaids). Measured before: a raid the Militia Captain was said to hold
// "Fair" (74 in 100) was held 39 times in 100.
import test from 'node:test';
import assert from 'node:assert/strict';
import { probeRaids } from '../../tools/raidAudit.mjs';
import { runDynasties, hooks } from '../../tools/campaign.mjs';
import { weighDefense, defenseWinChance } from '../battle/defenseEstimate.js';
import { FRONTIER } from '../config/frontier.js';

/** Raids on the realms of `seeds` in their first two dynasties. (Every fourth conquest: at every ninth, 89 raids in the middle band were 13 off by chance, where 1332 on other realms were 0 off.) */
function raidsOf(seeds) {
  const rows = [];
  let k = 0;
  hooks.onConquest = (state, world) => { k += 1; if (k % 4 === 0) rows.push(...probeRaids(state, world, { seed: world.seed })); };
  try { for (const seed of seeds) runDynasties(seed, 2, { policy: 'human' }); } finally { hooks.onConquest = null; }
  return rows;
}

test('what is said of a raid is how often such raids are held: by the Militia Captain, by a General and in person', () => {
  const rows = raidsOf(Array.from({ length: 16 }, (_, i) => i + 1));
  const line = [];
  for (const who of ['captain', 'general', 'inPerson']) {
    const mine = rows.filter((r) => r.who === who);
    assert.ok(mine.length >= 200, `${mine.length} raids`);
    for (const [what, lo, hi, tolerance] of [['all of them', 0, 1, 7], ['neither sure nor hopeless', 0.35, 0.85, 12]]) {
      const some = mine.filter((r) => r.said >= lo && r.said <= hi);
      const said = (100 * some.reduce((s, r) => s + r.said, 0)) / some.length;
      const held = (100 * some.filter((r) => r.held).length) / some.length;
      line.push(`${who}, ${what} (${some.length}): said ${said.toFixed(0)}, held ${held.toFixed(0)}`);
      assert.ok(Math.abs(said - held) <= tolerance, line[line.length - 1]);
    }
  }
  console.log(line.join('\n'));
});

test('each part of a raid moves the odds its own way', () => {
  const parts = { siege: 100, unit: 1.5, foeUnit: 1.4, sites: 4, keep: 90, others: 120, keepMakes: 0.6, othersMake: 1.2, volleys: 0.5, camp: 250, next: 30, champion: 0, yoursTroops: 200, theirsTroops: 200 };
  const ratio = (change = {}, personality = 'aggressive') => weighDefense({ ...parts, ...change }, personality).ratio;
  const plain = ratio();
  for (const more of [{ keep: 120 }, { others: 150 }, { keepMakes: 1.2 }, { othersMake: 2 }, { volleys: 1 }, { sites: 5 }]) assert.ok(ratio(more) > plain, `${JSON.stringify(more)} helps you`);
  for (const more of [{ camp: 300 }, { next: 60 }, { champion: 50 }, { foeUnit: 1.6 }]) assert.ok(ratio(more) < plain, `${JSON.stringify(more)} helps them`);
  // your attack and defence are in every troop's worth already, and count for more than the troops they make them worth
  assert.ok(ratio({ unit: 1.65, keep: 99, others: 132, keepMakes: 0.66, othersMake: 1.32 }) > ratio({ keep: 99, others: 132, keepMakes: 0.66, othersMake: 1.32 }));
  // the Ashen Host rises from those it kills: a stronger band than its numbers
  assert.ok(ratio({}, 'undying') < plain);
  // a General holds better than the Militia Captain, a seasoned one better still, and you best of all
  for (const r of [plain / 2, plain, plain * 1.5]) {
    const [captain, young, old, you] = ['captain', { kind: 'marshal', grown: 0 }, { kind: 'marshal', grown: 1 }, 'inPerson'].map((who) => defenseWinChance(r, who));
    assert.ok(captain < young && young < old && captain < you, `${[captain, young, old, you].map((x) => x.toFixed(2))}`);
  }
  assert.deepEqual([defenseWinChance(0), defenseWinChance(Infinity)], FRONTIER.estimate.range);
});
