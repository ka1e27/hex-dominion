// Random battles against the rules that must always hold (PLAN-PHASE18 18B). The rules, and how a battle is drawn, are in tools/battleFuzz.mjs; that command
// plays thousands of them. Here are the few of its first 3000 in which together everything came up that came up in any: each kind of battle and region, each
// ending, every power and every Boon that acts. A change to the battle's rules may move what comes up in them: `node tools/battleFuzz.mjs --n=3000 --cover`
// draws a new list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fuzzBattle, describe } from '../../tools/battleFuzz.mjs';

const BATTLES = [4, 14, 58, 79, 109, 199, 215, 255, 266, 354, 361, 370, 396, 455, 465, 704, 706, 831, 889, 977, 1066, 1276, 1336, 1351, 1426, 1461, 1529, 1570, 1825, 2082,
  2172, 2178, 2201, 2406, 2424, 2570, 2823, 2914,
  1555]; // the Dragon slain by an assault, with Turncoats
const MUST_COME_UP = ['kind:attack', 'kind:defense', 'kind:vendetta', 'kind:duel', 'ended:win', 'ended:lose', 'ended:retreat', 'ended:undecided',
  'region:capital', 'region:throne ended:win', 'region:dragon ended:win', 'region:siege', 'region:blizzard', 'region:night', 'region:flooded', 'region:raid', 'region:bandit',
  'dragonFall', 'dragonBreath', 'usurperFell', 'tideFlood', 'seaReinforce', 'fallenRose', 'strikeBack', 'surrender', 'ability', 'firestorm', 'supply', 'arrow', 'clash',
  'boon:turncoats', 'boon:hitAndRun', 'boon:secondWind', 'boon:martyrsCrown', 'boon:scorchedEarth'];

test('random battles of every kind: no tick throws, no troops vanish or are miscounted, a copy out of a save plays the same, the realm settles the end', () => {
  const broken = [];
  const met = new Set();
  for (const n of BATTLES) {
    const r = fuzzBattle(n);
    assert.ok(r, `battle ${n} is one`);
    for (const k of r.met) met.add(k);
    if (r.broken.length) broken.push(`${describe(r.b)}\n    ${r.broken.join('\n    ')}`);
  }
  assert.deepEqual(broken, []);
  assert.deepEqual(MUST_COME_UP.filter((k) => !met.has(k)), [], 'came up in none of them: draw a new list (see above)');
});
