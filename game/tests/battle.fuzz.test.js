// Random battles against the rules that must always hold (PLAN-PHASE18 18B). The rules, and how a battle is drawn, are in tools/battleFuzz.mjs; that command
// plays thousands of them. Here are the few of its first 3000 in which together everything came up that came up in any: each kind of battle and region, each
// ending, every power and every Boon that acts. A change to the battle's rules may move what comes up in them: `node tools/battleFuzz.mjs --n=3000 --cover`
// draws a new list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fuzzBattle, describe } from '../../tools/battleFuzz.mjs';

const BATTLES = [24, 25, 28, 49, 50, 72, 91, 109, 146, 265, 341, 591, 720, 861, 887, 937, 945, 954, 977, 1103, 1349, 1473, 1476, 1567, 1784, 1928, 2011, 2048, 2067, 2079, 2126, 2201, 2362, 2367, 2407, 2424, 2531, 2585, 2756, 2784,
  969, 2204, // the Dragon falls, with Turncoats (that it falls to an assault then is in battle.dragon.test.js)
  1718]; // a squad comes home and fills its settlement beyond the cap by less than a tick bleeds
const MUST_COME_UP = ['kind:attack', 'kind:defense', 'kind:vendetta', 'kind:duel', 'ended:win', 'ended:lose', 'ended:retreat', 'ended:undecided',
  'region:capital', 'region:throne ended:win', 'region:dragon ended:win', 'region:siege', 'region:blizzard', 'region:night', 'region:flooded', 'region:raid', 'region:bandit',
  'move:charge call', 'move:riders call', 'move:eye glide', 'move:eye rest', 'move:eye blind', 'move:eye shut',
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
