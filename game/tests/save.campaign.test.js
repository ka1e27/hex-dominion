// Loading a save changes nothing that a real game holds (PLAN-PHASE17 17T). save.js builds a loaded state field by field, so a field it does not know, or cuts too short, is gone after the
// next reload without a word. Here the campaign bot plays two dynasties; what it has at every conquest and around every battle is saved, loaded and compared field by field.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hooks, runDynasties } from '../../tools/campaign.mjs';
import { deserialize, serialize } from '../meta/save.js';
import { worldOptsFor } from '../meta/edicts.js';
import { generateWorld } from '../world/generate.js';
import { think } from '../battle/ai.js';
import { decide } from '../battle/bot.js';
import { issue, step } from '../battle/sim.js';
import { TICK_SEC } from '../config/battle.js';
import { GENERALS } from '../config/generals.js';

const nothing = (v) => v == null || v === 0; // (inside a field: an empty contract slot, a remainder of 0: left out or not, they mean the same)
const MAY_DIFFER = [
  (path, saved) => path.startsWith('.conqueredAt') && saved < 0, // the bot's clock begins at 0, a player's in 1970
  (path, saved) => path === '.timeline' && saved === undefined, // (Phase 20) a save from before the record: null, and put together when it is wanted
  (path, saved, loaded) => path === '.shore' && saved === undefined && loaded === false, // (Phase 26) a save from before: the coast it was made with
];

/** Every difference between a save and what is loaded from it, as `path: saved -> loaded`. */
function lost(text) {
  const out = [];
  const compare = (saved, loaded, path) => {
    const inside = path.lastIndexOf('.') > 0; // (one of the state's own fields is there or it is lost, whatever it holds)
    if (Object.is(saved, loaded) || (inside && nothing(saved) && nothing(loaded)) || MAY_DIFFER.some((may) => may(path, saved, loaded))) return;
    if (saved && loaded && typeof saved === 'object' && typeof loaded === 'object' && Array.isArray(saved) === Array.isArray(loaded)) {
      for (const key of new Set([...Object.keys(saved), ...Object.keys(loaded)])) compare(saved[key], loaded[key], `${path}.${key}`);
    } else out.push(`${path}: ${JSON.stringify(saved)?.slice(0, 60)} -> ${JSON.stringify(loaded)?.slice(0, 60)}`);
  };
  compare(JSON.parse(text), JSON.parse(serialize(deserialize(text))), '');
  return out;
}

test('two whole dynasties: nothing a player has is lost or changed by saving and loading, at any moment', () => {
  const found = new Map();
  let saves = 0;
  let live = null;
  const look = (state) => { live = state; saves += 1; for (const line of lost(serialize(state))) { const kind = line.replace(/\.\d+/g, '.#').split(':')[0]; if (!found.has(kind)) found.set(kind, line); } };
  Object.assign(hooks, { onConquest: look, onBattleStart: (battle, region, state) => look(state), onBattleEnd: () => live && look(live) });
  try {
    const played = runDynasties(1, 2, {});
    assert.ok(played.length === 2 && saves > 100, `${played.length} dynasties, ${saves} saves`);
  } finally { Object.assign(hooks, { onConquest: null, onBattleStart: null, onBattleEnd: null }); }
  assert.deepEqual([...found.values()], []);
});

test('a realm saved by the version that was live in December 2026 opens whole, on its own continent, and its battle goes on to an end', () => {
  // written by that version's own code while its bot played: an early realm, a late one, an archipelago and the Crown of Ages, each in the middle of a battle
  const realms = JSON.parse(readFileSync(new URL('./fixtures/realms-2026-12.json', import.meta.url), 'utf8'));
  for (const { realm, ends, atSec, save } of realms) {
    const text = JSON.stringify(save);
    // (since 24I nobody is further than GENERALS.joinBelow levels behind the best General: such a save opens with higher levels, and nothing else)
    const raised = save.generals.roster.map((g, i) => [`.generals.roster.${i}.level`, g.level]);
    const best = Math.max(...raised.map(([, l]) => l));
    assert.deepEqual(lost(text), raised.filter(([, l]) => l < best - GENERALS.joinBelow).map(([path, l]) => `${path}: ${l} -> ${best - GENERALS.joinBelow}`), realm);
    const state = deserialize(text);
    const world = generateWorld(state.seed, worldOptsFor(state));
    const [{ battle, regionId }] = state.battles;
    assert.equal(world.regions.length, state.owner.length, `${realm}: the continent the save is about`);
    assert.equal(world.regions[regionId].name, realm.split(' in ')[1], `${realm}: the same places`);
    const memo = {};
    while (!battle.result && battle.t < 480) {
      for (const order of [...think(battle, battle.t), ...decide(battle, battle.t, memo)]) issue(battle, order);
      step(battle, TICK_SEC);
    }
    // (as that version would have ended it: whoever changes the battle's rules on purpose changes these numbers with them. PLAN-PHASE23 23G did, for powers past
    // level 15: the battle of dynasty 7, 318 s, is won after 267.55 s)
    assert.deepEqual([battle.result, +battle.t.toFixed(2)], [ends, atSec], realm);
  }
});
