// A Vendetta's leader comes in person (DESIGN 10.16; PLAN-PHASE26 26I): the front-line rule closes the road to the keep in most defenses, because other
// settlements of yours stand before it. The Champion used to ask for the keep alone, found "no way in", and stood in the camp for the whole battle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../world/generate.js';
import { createGame } from '../meta/state.js';
import { frontier } from '../meta/progression.js';
import { borderingRivals, defenseRunFor, raidDepth } from '../meta/frontier.js';
import { canBuildDefenseArena } from '../battle/defenseArena.js';
import { canRoute } from '../battle/routing.js';
import { tileAt } from '../battle/runtime.js';
import { step } from '../battle/sim.js';
import { PLAYER_OWNER } from '../battle/owner.js';
import { GRUDGES } from '../config/grudges.js';

test('the Champion marches in every Vendetta: on the keep, or on your settlement nearest to it that he can reach', () => {
  const seen = { keep: 0, before: 0 };
  for (let seed = 1; seed <= 12; seed++) {
    const world = generateWorld(seed, { shore: true });
    const state = createGame(seed, world, 0);
    for (let k = 0; k < 7; k++) { const f = frontier(state, world); state.owner[f[k % f.length]] = 0; }
    for (const { faction, pairs } of borderingRivals(state, world)) {
      const pair = pairs.find((p) => canBuildDefenseArena(world, state.owner, p.to, faction));
      if (!pair) continue;
      const raid = { id: 1, faction, fromRegionId: pair.from, toRegionId: pair.to, depth: raidDepth(state, world, pair.to), first: false, vendetta: { faction, leader: 'X' } };
      const { battle } = defenseRunFor(state, world, raid, null, { nowMs: 0 });
      const keep = battle.champion.to;
      while (battle.t < GRUDGES.vendetta.champion.launchSec - 0.15) step(battle, 0.1);
      const open = canRoute(battle, battle.champion.owner, battle.champion.from, keep);
      while (!battle.squads.some((s) => s.champion) && battle.t < GRUDGES.vendetta.champion.launchSec + 1) step(battle, 0.1);
      const squad = battle.squads.find((s) => s.champion);
      assert.ok(squad, `world ${seed}, region ${pair.to}: he marches`);
      assert.equal(battle.champion.to, squad.to, 'and the record says where');
      if (open) { assert.equal(squad.to, keep); seen.keep += 1; continue; }
      const at = (id) => tileAt(battle, battle.sites[id].tile);
      const far = (id) => Math.hypot(at(id).x - at(keep).x, at(id).y - at(keep).y);
      const reach = battle.sites.filter((s) => s.owner === PLAYER_OWNER && canRoute(battle, battle.champion.owner, battle.champion.from, s.id));
      assert.ok(reach.some((s) => s.id === squad.to), 'on a settlement of yours that he can reach');
      assert.ok(reach.every((s) => far(s.id) >= far(squad.to) - 1e-6), 'the one nearest to the keep');
      seen.before += 1;
    }
  }
  assert.ok(seen.keep >= 5 && seen.before >= 5, `both kinds were seen ${JSON.stringify(seen)}`);
});
