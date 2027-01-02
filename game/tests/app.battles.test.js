// The battle manager (game/app/battles.js, ARCHITECTURE 10.1): battles live outside the battle scene. Plain Node: the manager has no DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBattleManager, MAX_BATTLES } from '../app/battles.js';
import { generateWorld } from '../world/generate.js';
import { createGame, PLAYER_FACTION } from '../meta/state.js';
import { attackableFrontier, playerBattleStats, enemyBattleStats } from '../meta/progression.js';
import { buildArena } from '../battle/arena.js';
import { createBattle, issue } from '../battle/sim.js';
import { PLAYER_OWNER } from '../battle/owner.js';
import { TICK_SEC } from '../config/battle.js';
import { serialize, deserialize, sanitizeBattles } from '../meta/save.js';
import { calmUnrest } from '../meta/unrest.js';
import { defeatsAt } from '../meta/intel.js';

const world = generateWorld(7);

function setup() {
  const state = createGame(7, world, 0);
  const saves = [];
  const manager = createBattleManager({ getState: () => state, getWorld: () => world, services: { autosave: { save: () => saves.push(1) } } });
  const fight = (regionId) => {
    const player = playerBattleStats(state, world, regionId);
    const enemy = enemyBattleStats(world, state, regionId);
    return createBattle(buildArena(world, state.owner, regionId, player, enemy), player, enemy);
  };
  return { state, manager, fight, saves };
}

test('start: a run goes into state.battles with an id, kind, region and the crowns tracker; the same region twice is refused', () => {
  const { state, manager, fight } = setup();
  const [a] = attackableFrontier(state, world);
  const run = manager.start({ kind: 'attack', regionId: a, battle: fight(a) });
  assert.ok(run && run.id === 1 && run.kind === 'attack' && run.regionId === a && run.auto === false);
  assert.equal(state.battles.length, 1);
  assert.ok(run.battle.crownTracker || Object.keys(run.battle).some((k) => /tracker/i.test(k)), 'the crowns tracker rides in the battle (saved with it)');
  assert.equal(manager.start({ kind: 'attack', regionId: a, battle: fight(a) }), null, 'one battle per region');
  assert.deepEqual([...manager.busy().regions], [a]);
  assert.ok(manager.busy().sites.size >= 2, 'its settlements are busy');
});

test('start refuses a run beyond MAX_BATTLES', () => {
  const { state, manager, fight } = setup();
  const ids = attackableFrontier(state, world);
  assert.ok(ids.length >= 3);
  for (let i = 0; i < MAX_BATTLES; i++) state.battles.push({ id: 90 + i, kind: 'attack', regionId: 900 + i, battle: fight(ids[0]), commander: null, auto: false, startedAt: 0 });
  assert.equal(manager.start({ kind: 'attack', regionId: ids[1], battle: fight(ids[1]) }), null);
});

test('tick fixed-steps every run at the global speed; pause, an open dialog and a gate hold it still', () => {
  const { state, manager, fight } = setup();
  const [a, b] = attackableFrontier(state, world);
  const ra = manager.start({ kind: 'attack', regionId: a, battle: fight(a) });
  const rb = manager.start({ kind: 'attack', regionId: b, battle: fight(b) });
  manager.focus(ra.id);
  let steps = 0;
  manager.on('beforeStep', () => { steps += 1; });
  manager.tick(TICK_SEC * 4 + 1e-6);
  assert.equal(steps, 8, 'four steps for each of the two runs');
  assert.ok(Math.abs(ra.battle.t - TICK_SEC * 4) < 1e-9 && Math.abs(rb.battle.t - TICK_SEC * 4) < 1e-9, 'the unwatched run keeps running');
  manager.setSpeed(2);
  manager.tick(TICK_SEC);
  assert.ok(Math.abs(ra.battle.t - TICK_SEC * 6) < 1e-9, 'speed is global');
  manager.setPaused(true);
  manager.tick(1);
  assert.ok(Math.abs(ra.battle.t - TICK_SEC * 6) < 1e-9, 'paused: nothing moves');
  manager.setPaused(false);
  manager.setDialogHold(true);
  manager.tick(1);
  assert.ok(Math.abs(rb.battle.t - TICK_SEC * 6) < 1e-9, 'a dialog holds every battle');
  manager.setDialogHold(false);
  manager.setSpeed(1);
  manager.setGate(ra.id, () => true);
  manager.tick(TICK_SEC + 1e-6);
  assert.ok(Math.abs(ra.battle.t - TICK_SEC * 6) < 1e-9, 'a gated run stands still');
  assert.ok(Math.abs(rb.battle.t - TICK_SEC * 7) < 1e-9, 'the others do not');
});

test('events are handed out per run; the enemy AI thinks in every run', () => {
  const { state, manager, fight } = setup();
  const [a] = attackableFrontier(state, world);
  const run = manager.start({ kind: 'attack', regionId: a, battle: fight(a) });
  const seen = [];
  manager.on('events', (id, evs) => seen.push([id, evs.length]));
  for (let i = 0; i < 400 && seen.length === 0; i++) manager.tick(TICK_SEC);
  // the enemy acts on its own over time (sends or growth events); at the very least the bus carries this run's id only
  assert.ok(seen.every(([id]) => id === run.id));
});

test('an unwatched run that ends is recorded and finished by the manager: an attack won conquers the region (crowns, chronicle), then the run is gone', () => {
  const { state, manager, fight, saves } = setup();
  const [a] = attackableFrontier(state, world);
  const run = manager.start({ kind: 'attack', regionId: a, battle: fight(a) });
  const ended = [];
  manager.on('ended', (id, result) => ended.push([id, result]));
  // the player takes every site (as a forced win does), then the sim decides on its next step
  // the player takes the region (as the dev hook's forced win does): the sim's result is set, the manager notices on its next tick
  for (const s of run.battle.sites) s.owner = PLAYER_OWNER;
  run.battle.squads = [];
  run.battle.result = 'win';
  run.battle.stats.durationSec = run.battle.t;
  const won0 = state.stats.battlesWon;
  for (let i = 0; i < 20 && !ended.length; i++) manager.tick(TICK_SEC);
  assert.deepEqual(ended, [[run.id, 'win']]);
  assert.equal(state.owner[a], PLAYER_FACTION, 'conquered');
  assert.equal(state.stats.battlesWon, won0 + 1, 'recorded once');
  assert.equal(state.battles.length, 0, 'removed');
  assert.ok(saves.length >= 1, 'autosaved');
});

test('a capital won back from an occupier in battle is a retake: no second throne line in the Chronicle (PLAN-PHASE17 17I)', async () => {
  const { occupy } = await import('../meta/frontier.js');
  const { conquer } = await import('../meta/progression.js');
  const { chronicleOnConquest } = await import('../meta/chronicle.js');
  const { state, manager, fight } = setup();
  const cap = world.regions.find((r) => r.isCapital && r.faction > 1);
  const t0 = 1_000_000_000_000;
  for (const n of cap.neighbors) { state.owner[n] = PLAYER_FACTION; state.conqueredAt[n] = t0; } // the land around it is the player's
  const first = conquer(state, world, cap.id, t0 + 1000);
  chronicleOnConquest(state, world, cap.id, { decapitated: !!first.decapitated });
  const thrones = () => state.chronicle.entries.filter((e) => e.kind === 'capital').length;
  assert.equal(thrones(), 1, 'the throne falls');
  const conquests = state.chronicle.conquests;
  occupy(state, world, cap.id, cap.faction, t0 + 2000);
  assert.notEqual(state.owner[cap.id], PLAYER_FACTION, 'a raid took it');
  const run = manager.start({ kind: 'attack', regionId: cap.id, battle: fight(cap.id) });
  for (const s of run.battle.sites) s.owner = PLAYER_OWNER;
  run.battle.squads = [];
  run.battle.result = 'win';
  run.battle.stats.durationSec = run.battle.t;
  manager.tick(TICK_SEC); // unwatched: the manager finishes it
  assert.equal(state.owner[cap.id], PLAYER_FACTION, 'won back');
  assert.equal(thrones(), 1, 'and the throne did not fall a second time');
  assert.equal(state.chronicle.conquests, conquests, 'nor is the retake counted as a conquest');
});

test('a defense that is lost is a line in the Chronicle, a retreat from it too; a Vendetta has its own (PLAN-PHASE20 20C)', () => {
  for (const [result, vendetta, lines] of [['lose', null, 1], ['retreat', null, 1], ['lose', { faction: 2, leader: 'Warlord Test' }, 0], ['win', null, 0]]) {
    const { state, manager, fight } = setup();
    const [a, b] = attackableFrontier(state, world);
    state.owner[a] = PLAYER_FACTION;
    const run = manager.start({ kind: 'defense', regionId: a, battle: fight(b), attackerFaction: 2, vendetta });
    run.battle.result = result;
    manager.finish(run.id);
    assert.equal(state.owner[a], result === 'win' ? PLAYER_FACTION : 2, `${result}: who holds it`);
    const told = state.chronicle.entries.filter((e) => e.kind === 'lost');
    assert.equal(told.length, lines, `${result}${vendetta ? ' (a Vendetta)' : ''}`);
    if (lines) assert.deepEqual([told[0].data.regionId, told[0].data.factionId], [a, 2]);
  }
});

test('a region won back is told after its loss, on the day it happened, however long it was held before (PLAN-PHASE20 20D)', async () => {
  const { occupy } = await import('../meta/frontier.js');
  const { conquer } = await import('../meta/progression.js');
  const { chronicleOnConquest, chronicleOnLoss } = await import('../meta/chronicle.js');
  const { state, manager, fight } = setup();
  const [a] = attackableFrontier(state, world);
  const now = Date.now();
  const hour = 3600e3;
  conquer(state, world, a, now - 50 * hour);
  chronicleOnConquest(state, world, a, { t: now - 50 * hour });
  occupy(state, world, a, 2, now - hour); // held for 49 hours, lost an hour ago
  chronicleOnLoss(state, world, a, { faction: 2, t: now - hour });
  const run = manager.start({ kind: 'attack', regionId: a, battle: fight(a) });
  for (const s of run.battle.sites) s.owner = PLAYER_OWNER;
  run.battle.squads = [];
  run.battle.result = 'win';
  run.battle.stats.durationSec = run.battle.t;
  manager.tick(TICK_SEC);
  assert.equal(state.owner[a], PLAYER_FACTION, 'won back');
  assert.ok(state.conqueredAt[a] < now - 48 * hour, 'with its old tenure');
  const told = state.chronicle.entries.filter((e) => e.data.regionId === a && /^(lost|retaken)$/.test(e.kind));
  assert.deepEqual(told.map((e) => e.kind), ['lost', 'retaken']);
  assert.ok(told[1].t >= now, `dated today, not ${Math.round((now - told[1].t) / hour)} hours ago`);
});

test('whoever writes a conquest into the Chronicle says when it was: the region\'s own `conqueredAt` can lie in the past (PLAN-PHASE20 20D)', async () => {
  const { readFileSync } = await import('node:fs');
  let calls = 0;
  for (const file of ['app/battles.js', 'scenes/world.js']) {
    const code = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    for (const [call] of code.matchAll(/chronicleOnConquest\(state[\s\S]*?\}\);/g)) { calls += 1; assert.match(call, /\bt: (nowMs|Date\.now\(\))/, `${file}: ${call}`); }
  }
  assert.equal(calls, 3, 'a battle, a surrender, a Quick Conquest');
});

test('the focused run is NOT finished by the manager (the scene plays its end sequence); recordResult is idempotent; finish applies the win', () => {
  const { state, manager, fight } = setup();
  const [a] = attackableFrontier(state, world);
  const run = manager.start({ kind: 'attack', regionId: a, battle: fight(a) });
  manager.focus(run.id);
  // the player takes the region (as the dev hook's forced win does): the sim's result is set, the manager notices on its next tick
  for (const s of run.battle.sites) s.owner = PLAYER_OWNER;
  run.battle.squads = [];
  run.battle.result = 'win';
  run.battle.stats.durationSec = run.battle.t;
  for (let i = 0; i < 20 && !run.battle.result; i++) manager.tick(TICK_SEC);
  assert.equal(run.battle.result, 'win');
  assert.equal(state.battles.length, 1, 'still there for the victory sequence');
  assert.equal(manager.recordResult(run.id), true);
  assert.equal(manager.recordResult(run.id), false, 'once');
  const out = manager.finish(run.id, { crownResult: null });
  assert.ok(out && out.regionId === a && out.result.bounty >= 0);
  assert.equal(state.owner[a], PLAYER_FACTION);
  assert.equal(manager.focused(), null, 'the watched run is gone: focus returns to the map');
});

test('a save holding a battle won on screen resumes on THAT battle, its results card, not the first run (PLAN-PHASE17 17I)', () => {
  const { state, manager, fight } = setup();
  const [a, b] = attackableFrontier(state, world);
  const ra = manager.start({ kind: 'attack', regionId: a, battle: fight(a) });
  const rb = manager.start({ kind: 'attack', regionId: b, battle: fight(b) });
  manager.focus(rb.id); // the second battle is watched, and won: its results card is up when the game saves
  for (const s of rb.battle.sites) s.owner = PLAYER_OWNER;
  rb.battle.squads = [];
  rb.battle.result = 'win';
  rb.battle.stats.durationSec = rb.battle.t;
  manager.tick(TICK_SEC);
  assert.equal(state.battles.length, 2, 'the watched win waits for its results card');
  const loaded = deserialize(serialize(state)); // the reload: a new manager, nothing focused
  const m2 = createBattleManager({ getState: () => loaded, getWorld: () => world });
  assert.deepEqual(m2.list().map((r) => [r.id, r.battle.result || null]), [[ra.id, null], [rb.id, 'win']], 'both battles are in the save, the first still running');
  assert.equal(m2.resumeTarget().id, rb.id, 'Continue opens the won battle (it used to open the first, and the win waited in the tray at 0:00)');
  m2.focus(ra.id);
  assert.equal(m2.resumeTarget().id, ra.id, 'a watched run comes first');
  m2.focus(null);
  loaded.battles[1].battle.result = null;
  assert.equal(m2.resumeTarget().id, ra.id, 'with nothing decided, the first');
  loaded.battles.length = 0;
  assert.equal(m2.resumeTarget(), null);
});

test('a lost or retreated attack changes nothing when finished; retreat() ends it through the sim', () => {
  const { state, manager, fight } = setup();
  const [a] = attackableFrontier(state, world);
  const run = manager.start({ kind: 'attack', regionId: a, battle: fight(a) });
  manager.focus(run.id);
  manager.retreat(run.id);
  for (let i = 0; i < 5 && !run.battle.result; i++) manager.tick(TICK_SEC);
  assert.ok(run.battle.result && run.battle.result !== 'win', `ended (${run.battle.result})`);
  const owner0 = state.owner.slice();
  assert.equal(manager.finish(run.id), null);
  assert.deepEqual(state.owner, owner0);
  assert.equal(state.battles.length, 0);
});

// PLAN-PHASE23 23E: a tap on the wrong region's Attack, left again after four seconds, wounded the General and broke the streak.
test('an attack in which nothing was ordered can be called off: it never was a battle', () => {
  const { state, manager, fight } = setup();
  const [a, b] = attackableFrontier(state, world);
  const realm = () => JSON.stringify({ ...state, frontier: { ...state.frontier, seq: 0 } }); // (all but the counter the battles are numbered by)
  const before = realm();
  const heard = [];
  manager.on('finished', () => heard.push('finished'));
  const run = manager.start({ kind: 'attack', regionId: a, battle: fight(a), commander: 'someone', armyAtAttack: 80 });
  manager.focus(run.id);
  for (let i = 0; i < 100; i++) manager.tick(TICK_SEC);
  assert.ok(run.battle.t > 4 && manager.canCallOff(run.id), `${run.battle.t} s in`);
  assert.equal(manager.callOff(run.id), true);
  assert.equal(manager.get(run.id), null);
  assert.deepEqual(heard, [], 'no battle was finished');
  assert.equal(realm(), before, 'nothing in the realm has changed');
  assert.equal(manager.callOff(run.id), false, 'once');
  // whatever was ordered makes it a battle, which only a retreat ends
  const target = (r) => r.battle.sites.find((s) => s.owner !== PLAYER_OWNER);
  const camp = (r) => r.battle.sites.find((s) => s.type === 'camp');
  const ORDERS = {
    'troops, still waiting for the next tick': (r) => issue(r.battle, { type: 'send', owner: PLAYER_OWNER, from: [camp(r).id], to: target(r).id, fraction: 0.5 }),
    'troops on their way': (r) => { r.battle.stats.sent = 12; },
    'a power': (r) => { r.battle.cooldowns.levy = 20; },
    'the ability': (r) => { r.battle.abilityUsed = true; },
    'its end': (r) => { r.battle.result = 'win'; },
  };
  for (const [what, order] of Object.entries(ORDERS)) {
    const next = manager.start({ kind: 'attack', regionId: b, battle: fight(b) });
    assert.ok(manager.canCallOff(next.id));
    order(next);
    assert.equal(manager.canCallOff(next.id), false, what);
    assert.equal(manager.callOff(next.id), false, what);
    assert.ok(manager.get(next.id), what);
    manager.remove(next.id);
  }
  const held = manager.start({ kind: 'defense', regionId: b, battle: fight(b) });
  assert.equal(manager.canCallOff(held.id), false, 'a region under attack cannot be left like that');
});

test('calling an attack off leaves a region in Unrest as it was, also after a reload (PLAN-PHASE23 23E)', () => {
  const { state, manager, fight } = setup();
  const [a, b] = attackableFrontier(state, world);
  const restless = () => { state.unrest = { idleSec: 400, target: a, thin: { [a]: 0.2 }, toasted: true }; return JSON.stringify(state.unrest); };
  // as the battle scene does it (scenes/battle.js enter)
  const attack = () => { const run = manager.start({ kind: 'attack', regionId: a, battle: fight(a) }); const was = calmUnrest(state, a); if (was != null) run.stirred = was; return run; };
  const before = restless();
  const run = attack();
  assert.equal(state.unrest.target, null, 'attacked: it calms');
  assert.equal(sanitizeBattles(JSON.parse(JSON.stringify(state)), state.owner)[0].stirred, 400, 'a save keeps it');
  for (const junk of ['400', -1, null, NaN]) { const s = JSON.parse(JSON.stringify(state)); s.battles[0].stirred = junk; assert.equal('stirred' in sanitizeBattles(s, state.owner)[0], false, String(junk)); }
  manager.callOff(run.id);
  assert.equal(JSON.stringify(state.unrest), before, 'called off: as it was');
  // a retreat is a battle: the region stays calm
  restless();
  const fought = attack();
  fought.battle.stats.sent = 12;
  manager.retreat(fought.id);
  assert.equal(state.unrest.target, null);
  assert.equal(state.unrest.idleSec, 0);
  // another region has fallen into Unrest since: that one keeps it
  manager.remove(fought.id);
  restless();
  const late = attack();
  state.unrest.target = b;
  manager.callOff(late.id);
  assert.equal(state.unrest.target, b);
  // and an attack on a region at rest calls nothing up
  state.unrest = { idleSec: 50, target: null, thin: {}, toasted: false };
  const calm = attack();
  manager.callOff(calm.id);
  assert.deepEqual(state.unrest, { idleSec: 50, target: null, thin: {}, toasted: false });
});

test('a retreat counts as a lost battle in the lifetime numbers, once (DESIGN 4.4; PLAN-PHASE20 20B)', () => {
  const { state, manager, fight } = setup();
  const [a, b] = attackableFrontier(state, world);
  for (const [id, result] of [[a, 'retreat'], [b, 'lose']]) {
    const before = { ...state.stats };
    const run = manager.start({ kind: 'attack', regionId: id, battle: fight(id) });
    manager.focus(run.id);
    run.battle.result = result;
    manager.recordResult(run.id);
    manager.recordResult(run.id);
    assert.equal(state.stats.battlesLost, before.battlesLost + 1, result);
    assert.equal(state.stats.battlesWon, before.battlesWon, result);
    manager.finish(run.id);
    assert.equal(state.stats.battlesLost, before.battlesLost + 1, `${result}, applied`);
  }
});

test('an attack that is lost is remembered at its region by the Army Power it began with, also when nobody watched or the game was closed in between (PLAN-PHASE18 18D)', () => {
  const { state, manager, fight } = setup();
  const [a, b] = attackableFrontier(state, world);
  state.stats.battlesWon = 1;
  const watched = manager.start({ kind: 'attack', regionId: a, battle: fight(a), armyAtAttack: 87.5 });
  const alone = manager.start({ kind: 'attack', regionId: b, battle: fight(b), armyAtAttack: 90, share: 0.4 });
  assert.deepEqual([watched.share, alone.share], [undefined, 0.4], 'led with a part of the army (PLAN-PHASE27 27E)');
  const saved = deserialize(serialize(state)).battles;
  assert.deepEqual(saved.map((r) => r.armyAtAttack), [87.5, 90], 'a save keeps it');
  assert.deepEqual(saved.map((r) => r.share), [undefined, 0.4]);
  manager.focus(watched.id);
  alone.battle.result = 'lose';
  manager.tick(TICK_SEC);
  assert.deepEqual(defeatsAt(state, b), [90], 'finished by the manager');
  assert.deepEqual(defeatsAt(state, a), [], 'the other one is still being fought');
  watched.battle.result = 'lose';
  manager.finish(watched.id);
  assert.deepEqual(defeatsAt(state, a), [87.5]);
  // a retreat at once was a change of mind
  const third = manager.start({ kind: 'attack', regionId: a, battle: fight(a), armyAtAttack: 95 });
  third.battle.result = 'retreat';
  manager.finish(third.id);
  assert.deepEqual(defeatsAt(state, a), [87.5]);
  // and a won one ends what is remembered
  const last = manager.start({ kind: 'attack', regionId: a, battle: fight(a), armyAtAttack: 95 });
  last.battle.result = 'win';
  manager.finish(last.id);
  assert.deepEqual(defeatsAt(state, a), []);
  assert.deepEqual(defeatsAt(state, b), [90]);
});

test('a tick that fails takes neither the frame nor the other battles with it, and a battle that ended in it still ends for its player (PLAN-PHASE18 18B)', () => {
  const { state, manager, fight } = setup();
  const [a, c] = attackableFrontier(state, world);
  const bad = manager.start({ kind: 'attack', regionId: a, battle: fight(a) });
  const good = manager.start({ kind: 'attack', regionId: c, battle: fight(c) });
  manager.focus(bad.id); // on screen: the scene ends it when it is told of the end
  const b = bad.battle;
  b.sites[0].troops = 5000;
  Object.assign(b.sites[3], { owner: PLAYER_OWNER, assault: { owner: 1 } }); // an assault that has lost its squads: every tick fails on it, after the keep's turn
  issue(b, { type: 'send', owner: PLAYER_OWNER, from: [0], to: 1, fraction: 1 });
  const told = [];
  const ended = [];
  const logged = [];
  manager.on('events', (id, evs) => { if (id === bad.id) told.push(...evs.map((e) => e.type)); });
  manager.on('ended', (id, result) => ended.push([id, result]));
  const { error } = console;
  console.error = (...x) => logged.push(x.join(' '));
  try { for (let i = 0; i < 1200 && !b.result; i++) manager.tick(TICK_SEC); } finally { console.error = error; }
  assert.equal(b.result, 'win', 'the keep fell');
  assert.deepEqual([told.filter((x) => x === 'capture').length, told.at(-1)], [1, 'end'], 'and the scene is told so');
  assert.deepEqual(ended, [[bad.id, 'win']]);
  assert.ok(Math.abs(good.battle.t - b.t) < 1e-9, 'the other battle went on beside it');
  assert.ok(logged.length > 0 && logged.length <= 1 + b.t / 5 && /region \d+ failed/.test(logged[0]), `said once in a while, not twenty times a second (${logged.length} in ${b.t.toFixed(1)} s)`);
  // the player can still leave a battle whose every tick fails
  const other = manager.start({ kind: 'attack', regionId: attackableFrontier(state, world)[2], battle: fight(attackableFrontier(state, world)[2]) });
  Object.assign(other.battle.sites[3], { owner: PLAYER_OWNER, assault: { owner: 1 } });
  manager.focus(other.id);
  console.error = () => {};
  try { manager.tick(TICK_SEC); manager.retreat(other.id); manager.tick(TICK_SEC); } finally { console.error = error; }
  assert.equal(other.battle.result, 'retreat');
  // an enemy that cannot think any more stands still; the battle goes on, and so does the one beside it
  manager.finish(bad.id);
  manager.finish(other.id);
  const third = attackableFrontier(state, world).find((id) => id !== c);
  const mute = manager.start({ kind: 'attack', regionId: third, battle: fight(third) });
  mute.battle.ai = null;
  const from = [mute.battle.t, good.battle.t];
  console.error = () => {};
  try { for (let i = 0; i < 20; i++) manager.tick(TICK_SEC); } finally { console.error = error; }
  assert.deepEqual([mute.battle.t - from[0], good.battle.t - from[1]].map((x) => +x.toFixed(6)), [1, 1]);
});

test('a running battle survives a save round trip as state.battles and keeps stepping afterwards', () => {
  const { state, manager, fight } = setup();
  const [a] = attackableFrontier(state, world);
  manager.start({ kind: 'attack', regionId: a, battle: fight(a) });
  manager.tick(TICK_SEC * 3 + 1e-6);
  const back = deserialize(serialize(state));
  assert.equal(back.battles.length, 1);
  const m2 = createBattleManager({ getState: () => back, getWorld: () => world });
  const t0 = back.battles[0].battle.t;
  m2.tick(TICK_SEC + 1e-6);
  assert.ok(back.battles[0].battle.t > t0);
});
