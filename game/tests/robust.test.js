// Robustness regressions from the bug-hunt audit (items 1-9): each test names the failure it prevents. The real-browser half of 1-5 is tools/check.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSceneManager } from '../scenes/flow.js';
import { createAutosave, storedSeq } from '../app/autosave.js';
import { createStateContainer } from '../app/stateContainer.js';
import {
  SAVE_KEY, serialize, deserialize, importCode, exportCode, plausibleBattle, sanitizeSettings, MAX_IMPORT_CHARS, BATTLE_SAVE_VERSION,
} from '../meta/save.js';
import { createGame } from '../meta/state.js';
import { createBattle } from '../battle/sim.js';
import { buildArena, canBuildArena } from '../battle/arena.js';
import { UPGRADES } from '../meta/upgrades.js';
import { FACTIONS } from '../config/world.js';
import { formatClock } from '../ui/format.js';
import { mergeWelcome } from '../ui/welcome.js';
import { makeWorld } from './meta.fixtures.js';
import { buildTestWorld, TARGET_REGION, DEFAULT_OWNERS } from './fixtures/battle-world.js';

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

const PLAYER = Object.freeze({
  atk: 1, def: 1, growth: 1, speed: 1, campTroops: 30, garrisonShare: 0.35, capBonus: 0,
  cooldownMult: 1, powers: { rally: 1, firestorm: 1, bulwark: 1, march: 1, levy: 1 },
});
const ENEMY = Object.freeze({ atk: 1, def: 1, growth: 1, speed: 1, troopMult: 1, thinkSec: 2, personality: 'aggressive', factionId: 2 });

/** A real battle, as the save stores it (plain JSON). */
function realBattleJson() {
  const world = buildTestWorld();
  const arena = buildArena(world, DEFAULT_OWNERS, TARGET_REGION, PLAYER, ENEMY);
  return JSON.parse(JSON.stringify(createBattle(arena, PLAYER, ENEMY)));
}

// --- 1. a scene that throws while being entered never soft-locks the game ------------------------------------------------------------------------------------

test('1: a scene whose enter() throws is exited and the previous scene is entered again; the error is reported once', () => {
  const log = [];
  const errors = [];
  const mk = (name, throwOnEnter = false) => ({
    enter: (p) => { log.push(`${name}.enter${p && p.reverted ? '(reverted)' : ''}`); if (throwOnEnter) throw new Error(`${name} broke`); },
    exit: () => log.push(`${name}.exit`),
  });
  const mgr = createSceneManager({ onError: (err, name, prev) => errors.push([err.message, name, prev]) });
  const world = mk('world');
  const battle = mk('battle', true);
  assert.equal(mgr.goto('world', world, {}), true);
  log.length = 0;
  assert.equal(mgr.goto('battle', battle, { regionId: 3 }), false, 'goto reports the failure');
  assert.equal(mgr.name, 'world', 'the previous scene is current again');
  assert.equal(mgr.current, world);
  assert.deepEqual(errors, [['battle broke', 'battle', 'world']]);
  assert.ok(log.includes('battle.exit'), 'the half-entered scene was closed');
  assert.ok(log.includes('world.enter(reverted)'), 'the world was entered again, flagged as reverted');
  // and the manager still works afterwards
  assert.equal(mgr.goto('title', mk('title'), {}), true);
  assert.equal(mgr.name, 'title');
});

test('1: with no onError the original error still surfaces (nothing is swallowed silently)', () => {
  const mgr = createSceneManager();
  mgr.goto('world', { enter() {}, exit() {} }, {});
  assert.throws(() => mgr.goto('battle', { enter() { throw new Error('boom'); }, exit() {} }, {}), /boom/);
  assert.equal(mgr.name, 'world', 'even then the previous scene is restored');
});

test('1: canBuildArena says no where Attack would soft-lock (an owned region, an unknown one) and yes for a real target', () => {
  const world = buildTestWorld();
  assert.equal(canBuildArena(world, DEFAULT_OWNERS, TARGET_REGION), true);
  assert.equal(canBuildArena(world, DEFAULT_OWNERS, 0), false, 'already yours');
  assert.equal(canBuildArena(world, DEFAULT_OWNERS, 99), false, 'no such region');
});

// --- 2. a pending welcome belongs to the realm it was made for ----------------------------------------------------------------------------------------------

test('2: every replacement of the realm raises the epoch, so a pending welcome/prosperity made for the old one can be told apart', () => {
  const c = createStateContainer({ storage: memoryStorage(), now: () => 1000 });
  c.boot();
  const seen = [c.epoch];
  c.newRealm(5); seen.push(c.epoch);
  c.restart(); seen.push(c.epoch);
  c.reseed(9); seen.push(c.epoch);
  assert.equal(c.replaceState(createGame(11, c.get().world, 1000)), true); seen.push(c.epoch);
  for (let i = 1; i < seen.length; i++) assert.ok(seen[i] > seen[i - 1], `epoch rises at step ${i}: ${seen}`);
});

test('2: a Welcome-back card not seen yet takes the next absence too, instead of being replaced by it (PLAN-PHASE17 17I)', () => {
  // Continue over a save with a running battle goes into the battle; the tab hidden 10 minutes during it used to replace the 3-hour card
  const a = {
    timeAwaySec: 10800, goldEarned: 13000, prospered: [{ name: 'Fenwall', level: 1 }, { name: 'Lowshire', level: 2 }], capHours: 2, capped: true,
    away: 'While you were away: 2 attacks repelled at Fenwall.', awayLoss: false, epoch: 4,
  };
  const b = {
    timeAwaySec: 600, goldEarned: 1100, prospered: [{ name: 'Fenwall', level: 2 }], capHours: 3, capped: false,
    away: 'While you were away: Brindle was occupied by the Amber Horde: retake it.', awayLoss: true, epoch: 4,
  };
  const before = JSON.stringify([a, b]);
  const m = mergeWelcome(a, b);
  assert.equal(m.timeAwaySec, 11400, 'the two absences add up');
  assert.equal(m.goldEarned, 14100, 'and their gold');
  assert.deepEqual(m.prospered, [{ name: 'Fenwall', level: 2 }, { name: 'Lowshire', level: 2 }], 'a region that prospered in both is named once, at its later level');
  assert.equal(m.away, 'While you were away: 2 attacks repelled at Fenwall. Brindle was occupied by the Amber Horde: retake it.', 'both away lines are told (the occupation is not lost), their first words once (PLAN-PHASE20 20B)');
  assert.equal(mergeWelcome({ ...a, away: '' }, b).away, b.away, 'one of them alone stays whole');
  assert.equal(mergeWelcome(a, { ...b, away: '' }).away, a.away);
  assert.equal(m.awayLoss, true);
  assert.equal(m.capped, true, 'the first absence ran past the cap');
  assert.equal(m.capHours, 3, 'the cap and the epoch are the later card\'s');
  assert.equal(m.epoch, 4);
  assert.equal(JSON.stringify([a, b]), before, 'the inputs are not changed');
  assert.equal(mergeWelcome(null, b), b, 'no card waiting: the new one as it is');
  assert.equal(mergeWelcome(a, null), a);
  const quiet = mergeWelcome({ ...a, away: '', prospered: [] }, { ...b, away: '', prospered: undefined, awayLoss: false });
  assert.equal(quiet.away, '', 'no away lines: none (the card hides the line)');
  assert.deepEqual(quiet.prospered, []);
  assert.equal(quiet.awayLoss, false);
});

test('2: settings (Reduce Motion, sound, ...) survive New Realm and restart: they belong to the player, not the realm', () => {
  const c = createStateContainer({ storage: memoryStorage(), now: () => 1000 });
  c.boot();
  c.get().state.settings.reduceMotion = true;
  c.get().state.settings.sound = false;
  c.newRealm(7);
  assert.equal(c.get().state.settings.reduceMotion, true);
  assert.equal(c.get().state.settings.sound, false);
  c.restart();
  assert.equal(c.get().state.settings.reduceMotion, true);
});

// --- 3. two tabs, one save ----------------------------------------------------------------------------------------------------------------------------------

function tab(storage, { session = true } = {}) {
  const world = makeWorld();
  const raw = storage.getItem(SAVE_KEY);
  const state = raw ? deserialize(raw) : createGame(3, world, 1000);
  const events = { conflicts: 0, failures: 0 };
  let sessionStarted = session;
  let t = 1000;
  const autosave = createAutosave({
    storage, getState: () => state, now: () => (t += 10), canSave: () => sessionStarted,
    onConflict: () => { events.conflicts += 1; }, onFailure: () => { events.failures += 1; },
  });
  return { state, autosave, events, start() { sessionStarted = true; } };
}

test('3: a setting changed where the realm may not be written (the title, a challenge) is kept, and nothing else of the save moves (PLAN-PHASE17 17L)', () => {
  const storage = memoryStorage();
  const playing = tab(storage);
  playing.state.gold = 50;
  playing.autosave.save();
  const title = tab(storage, { session: false });
  playing.state.gold = 900;
  playing.autosave.save(); // the realm moves on in the other tab
  const before = JSON.parse(storage.getItem(SAVE_KEY));
  title.state.gold = 1; // what the title's tab holds is old
  title.state.settings.sound = false;
  title.state.settings.reduceMotion = true;
  title.autosave.saveSettings();
  const after = JSON.parse(storage.getItem(SAVE_KEY));
  assert.deepEqual(after, { ...before, settings: { ...before.settings, sound: false, reduceMotion: true } }, 'only the settings, not even the sequence');
  assert.equal(deserialize(storage.getItem(SAVE_KEY)).settings.sound, false, 'and the next visit starts with them');
  // the tab that plays is not told that the save has another owner, and goes on saving
  playing.autosave.onStorage({ key: SAVE_KEY, newValue: storage.getItem(SAVE_KEY) });
  playing.state.gold = 1000;
  playing.autosave.save();
  assert.equal(playing.events.conflicts, 0);
  assert.equal(JSON.parse(storage.getItem(SAVE_KEY)).gold, 1000);
  // in a session it is an ordinary save
  const alone = memoryStorage();
  const one = tab(alone);
  one.state.settings.music = false;
  one.autosave.saveSettings();
  assert.equal(JSON.parse(alone.getItem(SAVE_KEY)).saveSeq, 1);
  assert.equal(JSON.parse(alone.getItem(SAVE_KEY)).settings.music, false);
});

test('3: a setting changed with no save, a broken one, no storage, or in a tab that lost the save writes nothing and never throws', () => {
  const empty = memoryStorage();
  tab(empty, { session: false }).autosave.saveSettings();
  assert.equal(empty.getItem(SAVE_KEY), null, 'no realm yet: the title does not make one');
  for (const raw of ['{not json', 'null', '{"v":1}']) {
    const broken = memoryStorage();
    const t = tab(broken, { session: false });
    broken.setItem(SAVE_KEY, raw);
    t.autosave.saveSettings();
    assert.equal(broken.getItem(SAVE_KEY), raw, 'left for the boot to judge');
  }
  const off = createAutosave({ storage: { getItem() { throw new Error('off'); }, setItem() { throw new Error('off'); } }, getState: () => createGame(3, makeWorld(), 1000), now: () => 1, canSave: () => false });
  assert.doesNotThrow(() => off.saveSettings());
  const storage = memoryStorage();
  const a = tab(storage);
  a.autosave.save();
  const b = tab(storage);
  a.autosave.save();
  b.autosave.save(); // conflict: the save is the other tab's
  assert.equal(b.autosave.conflicted, true);
  const kept = storage.getItem(SAVE_KEY);
  b.state.settings.sound = false;
  b.autosave.saveSettings();
  assert.equal(storage.getItem(SAVE_KEY), kept);
});

test('3: a tab that finds a newer save written by another tab stops writing and raises the conflict once', () => {
  const storage = memoryStorage();
  const a = tab(storage);
  a.state.gold = 50;
  a.autosave.save();
  const b = tab(storage); // loads A's save (seq 1)
  assert.equal(b.autosave.knownSeq, 1, 'the sequence it loaded');
  a.state.gold = 900;
  a.autosave.save(); // A moves on (seq 2)
  b.state.gold = 1;
  b.autosave.save(); // B is stale: it must NOT overwrite
  assert.equal(b.autosave.conflicted, true);
  assert.equal(b.events.conflicts, 1);
  assert.equal(deserialize(storage.getItem(SAVE_KEY)).gold, 900, "A's progress is intact");
  b.autosave.save(); b.autosave.save();
  assert.equal(b.events.conflicts, 1, 'the banner is raised once, not every tick');
  assert.equal(deserialize(storage.getItem(SAVE_KEY)).gold, 900);
  // A keeps saving normally
  a.state.gold = 1000;
  a.autosave.save();
  assert.equal(deserialize(storage.getItem(SAVE_KEY)).gold, 1000);
  assert.equal(a.events.conflicts, 0);
});

test('3: an idle tab that only shows the title never writes, so it can no longer erase the tab being played', () => {
  const storage = memoryStorage();
  const played = tab(storage);
  played.state.gold = 5000;
  played.autosave.save();
  const idle = tab(storage, { session: false });
  for (let i = 0; i < 5; i++) idle.autosave.save();
  idle.autosave.tick(1000);
  assert.equal(deserialize(storage.getItem(SAVE_KEY)).gold, 5000);
  assert.equal(idle.events.conflicts, 0, 'an idle tab is not in conflict: it just does not write');
});

test('3: the storage event tells an idle-but-playing tab at once; a stale value from the same tab does not', () => {
  const storage = memoryStorage();
  const a = tab(storage);
  a.autosave.save(); // seq 1
  const mine = storage.getItem(SAVE_KEY);
  a.autosave.onStorage({ key: SAVE_KEY, newValue: mine });
  assert.equal(a.autosave.conflicted, false, 'our own sequence is not a conflict');
  a.autosave.onStorage({ key: 'something-else', newValue: '{"saveSeq":99}' });
  assert.equal(a.autosave.conflicted, false, 'other keys are ignored');
  a.autosave.onStorage({ key: SAVE_KEY, newValue: JSON.stringify({ ...JSON.parse(mine), saveSeq: 7 }) });
  assert.equal(a.autosave.conflicted, true);
  assert.equal(a.events.conflicts, 1);
});

test('3: New Realm or an Import on the title is saved: the realm this tab loaded is not another tab\'s (PLAN-PHASE17 17I)', () => {
  const storage = memoryStorage();
  const played = tab(storage);
  played.state.gold = 12345;
  for (let i = 0; i < 4; i++) played.autosave.save(); // realm A on disk, seq 4
  // a reload: the boot loads realm A and shows the title (no session yet, so no writes), as main.js does it
  const c = createStateContainer({ storage, now: () => 5000 });
  assert.equal(c.boot().resumed, true);
  let session = false;
  const events = { conflicts: 0 };
  const autosave = createAutosave({ storage, getState: () => c.main().state, now: () => 5000, canSave: () => session, onConflict: () => { events.conflicts += 1; } });
  assert.equal(autosave.knownSeq, 4, 'the sequence it loaded');
  // New Realm (title.js startFreshRealm): a fresh state (saveSeq 0) replaces A, then the session starts and saves
  c.newRealm(77);
  session = true;
  c.get().state.gold = 4321;
  autosave.save();
  assert.equal(events.conflicts, 0, 'before the fix: a conflict, and realm B was never saved (a reload brought back A)');
  let disk = deserialize(storage.getItem(SAVE_KEY));
  assert.deepEqual([disk.seed, disk.gold, disk.saveSeq], [77, 4321, 5]);
  // an Import of an older backup (a lower saveSeq) is saved too
  const backup = deserialize(storage.getItem(SAVE_KEY));
  backup.saveSeq = 2;
  backup.gold = 777;
  assert.equal(c.replaceState(backup), true);
  autosave.save();
  disk = deserialize(storage.getItem(SAVE_KEY));
  assert.deepEqual([disk.gold, disk.saveSeq, autosave.conflicted], [777, 6, false]);
  // and another tab's newer save is still a conflict
  storage.setItem(SAVE_KEY, JSON.stringify({ ...JSON.parse(storage.getItem(SAVE_KEY)), saveSeq: 99 }));
  autosave.save();
  assert.equal(autosave.conflicted, true);
  assert.equal(events.conflicts, 1);
});

test('3: storedSeq tolerates absent and unreadable values', () => {
  assert.equal(storedSeq(null), 0);
  assert.equal(storedSeq('not json'), 0);
  assert.equal(storedSeq('{"saveSeq":"x"}'), 0);
  assert.equal(storedSeq('{"saveSeq":4.9}'), 4);
});

test('7: a storage write that throws (quota, private mode) is reported once and never crashes the frame; the next good write works', () => {
  const storage = memoryStorage();
  let broken = true;
  const flaky = { getItem: storage.getItem, setItem: (k, v) => { if (broken) throw new Error('QuotaExceededError'); storage.setItem(k, v); } };
  const a = tab(flaky);
  assert.doesNotThrow(() => { a.autosave.save(); a.autosave.save(); a.autosave.save(); });
  assert.equal(a.events.failures, 1, 'one notice, not one per tick');
  broken = false;
  a.autosave.save();
  assert.ok(storage.getItem(SAVE_KEY), 'recovers when the storage works again');
  broken = true;
  a.autosave.save();
  assert.equal(a.events.failures, 2, 'a new failure after a success is reported again');
});

// --- 4. an unresumable battle never bricks Continue -----------------------------------------------------------------------------------------------------------

test('4: a real saved battle is plausible, and survives a save round trip while its region is still the enemy\'s', () => {
  const b = realBattleJson();
  assert.equal(plausibleBattle(b, 2), true);
  const state = createGame(3, makeWorld(), 1000);
  state.owner = [...DEFAULT_OWNERS];
  state.battle = b; // a save from before the battle manager: one `battle`
  const back = deserialize(serialize(state));
  assert.equal(back.battle, undefined, 'the legacy field is gone');
  assert.equal(back.battles.length, 1, 'it migrated into a one-element state.battles (ARCHITECTURE 10.2)');
  assert.ok(back.battles[0].battle.arena.regionId === TARGET_REGION && back.battles[0].regionId === TARGET_REGION && back.battles[0].kind === 'attack' && back.battles[0].id === 1, 'the battle is kept, as an attack run');
});

test('4: state.battles round-trips; junk runs, a second run on the same region and a fourth run are dropped; ids stay unique', () => {
  const b = realBattleJson();
  const state = createGame(3, makeWorld(), 1000);
  state.owner = [...DEFAULT_OWNERS];
  const runOf = (extra) => ({ id: 5, kind: 'attack', regionId: TARGET_REGION, battle: b, commander: null, auto: false, startedAt: 10, ...extra });
  state.battles = [runOf({}), runOf({ id: 6 }), { junk: true }, runOf({ kind: 'siege' })];
  let back = deserialize(serialize(state));
  assert.equal(back.battles.length, 1, 'only one run per region, junk and unknown kinds dropped');
  assert.deepEqual({ ...back.battles[0], battle: null }, { id: 5, kind: 'attack', regionId: TARGET_REGION, battle: null, commander: null, auto: false, startedAt: 10 });
  state.battles = [runOf({ auto: 'yes', id: -3, regionId: TARGET_REGION + 1 })];
  back = deserialize(serialize(state));
  assert.equal(back.battles.length, 0, 'a run whose regionId disagrees with its arena is dropped');
  state.battles = [runOf({ auto: 'yes', id: -3 })];
  back = deserialize(serialize(state));
  assert.equal(back.battles[0].id, 1, 'a bad id is replaced');
  assert.equal(back.battles[0].auto, false, 'auto is a boolean');
});

test('4: a battle that cannot be resumed is dropped on load (wrong version, empty, truncated, bad site, unknown region, owned region)', () => {
  const stateWith = (battle, owner = DEFAULT_OWNERS) => {
    const s = createGame(3, makeWorld(), 1000);
    s.owner = [...owner];
    s.battle = battle; // the legacy shape: migrates into state.battles when it can be resumed
    const back = deserialize(serialize(s));
    return { battle: back.battles.length ? back.battles[0].battle : null };
  };
  const good = realBattleJson();
  const variants = {
    'wrong version': { ...good, version: BATTLE_SAVE_VERSION + 1 },
    'empty object': {},
    'a string': 'battle',
    'no sites': { ...good, sites: [] },
    'no arena': { ...good, arena: null },
    'arena region unknown': { ...good, arena: { ...good.arena, regionId: 99 } },
    'site without a tile': { ...good, sites: [{ id: 0, troops: 1, owner: 0 }, ...good.sites.slice(1)] },
    'NaN time': { ...good, t: null },
    'no enemy': { ...good, enemy: undefined },
  };
  for (const [name, battle] of Object.entries(variants)) assert.equal(stateWith(battle).battle, null, `${name} is dropped`);
  assert.equal(stateWith(good, [0, 0]).battle, null, 'the region is already the player\'s: a resumed fight would be a ghost');
  assert.ok(stateWith(good).battle, 'the control: the good battle stays');
});

// --- 6. a save is sanitised, not trusted ------------------------------------------------------------------------------------------------------------------------

test('6: junk in a save is clamped or dropped on load; nothing non-finite survives', () => {
  const world = makeWorld();
  const base = JSON.parse(serialize(createGame(3, world, 1000)));
  const dirty = {
    ...base,
    gold: 'lots', seed: -5, saveSeq: 'x',
    dynasty: { level: 1e9, stars: -4 },
    owner: [0, 999, 4000000, 2, 1, 1],
    conqueredAt: [1, 'x', null, null, -3, 5],
    upgrades: { rally: 0, bogus: 5, [Object.keys(UPGRADES).find((k) => k !== 'rally')]: 1e9 },
    stats: { playSec: 'abc', battlesWon: -5, bestBattleSec: 'fast' },
    lastSeen: 'yesterday',
    settings: { sound: 'yes', musicVolume: 99, speed: 7, evil: 1 },
    prosperity: [1, 'x', 500, -2],
  };
  const s = deserialize(JSON.stringify(dirty));
  assert.ok(s, 'a save with a valid owner table loads');
  assert.equal(s.gold, 0, 'a string gold becomes 0 (no NaN in the HUD)');
  assert.ok(Number.isInteger(s.seed) && s.seed >= 0);
  assert.equal(s.saveSeq, 0);
  assert.ok(s.dynasty.level <= 99 && s.dynasty.level >= 1, `dynasty level capped: ${s.dynasty.level}`);
  assert.equal(s.dynasty.stars, 0);
  assert.ok(s.owner.every((v) => Number.isInteger(v) && v >= 0 && v < FACTIONS.length), `owner ids are real factions: ${s.owner}`);
  assert.equal(s.owner[1], 1, 'an out-of-range owner becomes Free Folk, never the player');
  assert.ok(s.conqueredAt.every((v) => v === null || (Number.isFinite(v) && v >= 0)), `conqueredAt is finite or null: ${s.conqueredAt}`);
  assert.ok(!('bogus' in s.upgrades), 'unknown upgrade ids are dropped');
  assert.ok(s.upgrades.rally >= 1, 'Rally is always owned');
  for (const [id, lvl] of Object.entries(s.upgrades)) assert.ok(Number.isInteger(lvl) && lvl <= (UPGRADES[id].max ?? 200), `${id} level ${lvl} within its maximum`);
  assert.equal(s.stats.playSec, 0, 'a string in playSec no longer grows forever');
  assert.equal(s.stats.battlesWon, 0);
  assert.equal(s.stats.bestBattleSec, null);
  assert.equal(s.lastSeen, 0, 'an unusable clock is 0 = unknown (the shell treats it as now)');
  assert.equal(s.settings.musicVolume, 1);
  assert.equal(s.settings.speed, sanitizeSettings({}).speed);
  assert.ok(!('evil' in s.settings));
  assert.ok(s.prosperity.every((v) => Number.isInteger(v) && v >= 0 && v <= 99));
});

test('6: importCode refuses an enormous paste before decoding it, and still accepts a real code', () => {
  const state = createGame(3, makeWorld(), 1000);
  const code = exportCode(state);
  assert.ok(code.length < MAX_IMPORT_CHARS / 4, `a real code (${code.length} chars) is far below the cap`);
  assert.ok(importCode(code), 'a real code imports');
  assert.ok(importCode(`  ${code.slice(0, 10)}\n${code.slice(10)}  `), 'whitespace is tolerated');
  assert.equal(importCode('A'.repeat(MAX_IMPORT_CHARS + 1)), null, 'over the cap is refused');
  assert.equal(importCode(null), null);
  assert.equal(importCode('%%%%'), null);
});

// --- 9. small guards ----------------------------------------------------------------------------------------------------------------------------------------------

test('9: formatClock never prints NaN', () => {
  assert.equal(formatClock(NaN), '—');
  assert.equal(formatClock(Infinity), '—');
  assert.equal(formatClock(undefined), '—');
  assert.equal(formatClock('12'), '—');
  assert.equal(formatClock(-5), '0:00');
  assert.equal(formatClock(65), '1:05');
  assert.equal(formatClock(3725), '1:02:05');
});

test('8: createRenderer with no 2D context throws a readable error (boot shows it) instead of drawing a blank map', async () => {
  const { createRenderer } = await import('../render/renderer.js');
  assert.throws(() => createRenderer({ getContext: () => null }), /no 2D canvas/);
});
