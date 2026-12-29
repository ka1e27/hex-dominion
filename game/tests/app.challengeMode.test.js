// The challenges' lasting record in the app's hands (game/app/challengeMode.js), with a stand-in page, storage and kit: what a save code takes along and what an
// import does with the record a code brings (PLAN-PHASE17 17AD); and what a lost battle does to the challenge being played (17AF). The modes themselves are
// played in a browser: node tools/check.mjs --only=challenges.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createChallengeMode } from '../app/challengeMode.js';
import * as challengeKit from '../app/challengeKit.js';
import { createStateContainer } from '../app/stateContainer.js';
import * as R from '../meta/challengesState.js';
import { CHALLENGE_MODE } from '../config/challenges.js';
import { getBannerStyle, setBannerStyle } from '../render/sprites.js';

const KEY = CHALLENGE_MODE.recordKey;
const realDocument = globalThis.document;
afterEach(() => { globalThis.document = realDocument; setBannerStyle('plain'); });

/** The challenge mode of a page whose storage holds `stored`; `arrive` brings the kit (or fails to). */
function page({ stored = null, arrive = null } = {}) {
  globalThis.document = { body: { appendChild() {} } };
  const store = new Map(stored == null ? [] : [[KEY, typeof stored === 'string' ? stored : JSON.stringify(stored)]]);
  const notices = [];
  const box = { full: false };
  const view = () => ({ el: { querySelector: () => ({ querySelector: () => ({}) }) }, isOpen: () => false, update() {} });
  const kit = { ...R, createChallengeHub: view, createChallengeResult: view, createGoalTracker: view, CODEX_TOPICS: [] };
  const mode = createChallengeMode({
    storage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { if (box.full) throw new Error('the storage is full'); store.set(k, v); }, removeItem: (k) => store.delete(k) },
    container: { inSandbox: false, main: () => ({ state: {} }) }, services: { battles: { on() {} } },
    ui: { toasts: { update: (n) => notices.push(n) }, hud: { tabsEl: { prepend() {} } } },
    goto: {}, applyWorld() {}, autosave: {}, sceneName: () => 'world', isActive: () => false, getSession: () => true, setSession() {},
    importKit: arrive || (async () => kit),
  });
  return { mode, store, notices, box, now: () => JSON.parse(store.get(KEY)) };
}

function won({ days = [], stars = {}, banner = 'plain' } = {}) {
  const r = R.defaultRecord();
  for (const d of days) R.recordDailyResult(r, { date: d, met: true, sec: 600, crowns: 4 }, d);
  for (const [id, n] of Object.entries(stars)) R.recordScenarioResult(r, { id, met: true, stars: n, sec: 100, crowns: 1, gold: 0, goal: 'x' });
  if (banner !== 'plain') { r.banners.unlocked.push(banner); r.banners.selected = banner; }
  return r;
}

test('a code brings the challenges of the copy it was made in: they are kept, stored, and their banner flies', async () => {
  const from = won({ days: [20261001, 20261002], stars: { gatekeeper: 3 }, banner: 'ashenBone' });
  const old = page({ stored: from });
  const fresh = page();
  await fresh.mode.takeRecord(old.mode.recordForCode());
  assert.deepEqual(fresh.now(), R.sanitizeRecord(from), 'an empty copy of the game: stars, days, banner');
  assert.deepEqual(fresh.mode.record, fresh.now(), 'the one it goes on with');
  assert.equal(getBannerStyle(), 'ashenBone', 'at once, not from the next start on');
  assert.deepEqual(fresh.notices, []);

  const other = page({ stored: won({ days: [20261003], stars: { kingmaker: 1 } }) });
  await other.mode.takeRecord(from);
  assert.deepEqual([Object.keys(other.now().daily).length, Object.keys(other.now().scenarios).sort()], [3, ['gatekeeper', 'kingmaker']], 'where there were some, both are kept');
});

test('a banner that only both records together earn is there at once, and said (PLAN-PHASE17 17AE)', async () => {
  const p = page({ stored: won({ days: [20261005, 20261006, 20261007, 20261008] }) });
  await p.mode.takeRecord(won({ days: [20261001, 20261002, 20261003, 20261004] }));
  assert.deepEqual(p.now().banners.unlocked, ['plain', 'ember'], 'eight days in a row');
  assert.deepEqual(p.notices.map((n) => n.message), ['New banner style: Ember. Choose it in Settings.']);
  assert.equal(p.notices[0].stays, true, 'news of the player: another realm (home from the challenge that earned it) does not take it away (PLAN-PHASE20 20D)');
  await p.mode.takeRecord(won({ days: [20261001] }));
  assert.equal(p.notices.length, 1, 'once');
});

test('a code without challenges leaves those that are there as they are', async () => {
  const mine = won({ days: [20261001], stars: { gatekeeper: 2 }, banner: 'gilded' });
  const p = page({ stored: mine });
  for (const none of [null, undefined, 'junk', 7]) await p.mode.takeRecord(none);
  assert.deepEqual(p.now(), mine);
  assert.equal(getBannerStyle(), 'gilded');
});

test('what could not be taken over is said, and nothing here is lost by it', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const mine = won({ stars: { gatekeeper: 2 } });
  const p = page({ stored: mine, arrive: async () => { throw new TypeError('Failed to fetch'); } });
  await p.mode.takeRecord(won({ stars: { kingmaker: 3 } }));
  assert.equal(p.notices.length, 1);
  assert.match(p.notices[0].message, /Import the code again/);
  assert.equal(p.notices[0].now, true, 'the answer to a press waits for nothing');
  assert.deepEqual(p.now(), mine);
  await p.mode.takeRecord(null);
  assert.equal(p.notices.length, 1, 'a code without challenges has none to be missed');
});

test('a code takes the record as it is now, or none where no challenge was played', async () => {
  assert.equal(page().mode.recordForCode(), null);
  assert.equal(page({ stored: 'junk' }).mode.recordForCode(), null);
  const p = page({ stored: won({ banner: 'gilded' }) });
  assert.equal(p.mode.recordForCode().banners.selected, 'gilded', 'before the kit has loaded as well');
  await p.mode.loadKit();
  p.store.set(KEY, JSON.stringify(won({ days: [20261001], banner: 'gilded' })));
  assert.equal(Object.keys(p.mode.recordForCode().daily).length, 1, 'with what another tab has written since');
  p.box.full = true;
  p.mode.chooseBanner('plain');
  assert.equal(p.now().banners.selected, 'gilded', '(a full storage kept the old one)');
  assert.equal(p.mode.recordForCode().banners.selected, 'plain', 'the newest there is, though it could not be stored');
});

// --- a challenge being played --------------------------------------------------------------------------------------------------
test('what one more lost battle does to the challenge: nothing, the end of it, or it was over already; the realm knows no such thing (PLAN-PHASE17 17AF)', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const real = { frame: globalThis.requestAnimationFrame };
  globalThis.requestAnimationFrame = (fn) => fn();
  t.after(() => { globalThis.requestAnimationFrame = real.frame; });
  const none = () => {};
  const element = () => ({ classList: { add: none, remove: none }, prepend: none, appendChild: none, querySelector: () => element() });
  globalThis.document = { body: element(), createElement: element };
  const view = () => ({ el: element(), isOpen: () => false, open: none, close: none, update: none });
  const storage = { getItem: () => null, setItem: none, removeItem: none };
  const container = createStateContainer({ storage, now: () => 1 });
  container.newRealm(7).state.stats.regionsConquered = 1; // (the Challenges open with the first conquest)
  const mode = createChallengeMode({
    storage, container, services: { battles: { on: none }, startSession: none }, ui: { toasts: { update: none }, hud: { tabsEl: element() } },
    goto: { world: none }, applyWorld: none, autosave: { save: none }, sceneName: () => 'world', isActive: () => true, getSession: () => true, setSession: none, today: () => 20261010,
    importKit: async () => ({ ...challengeKit, createChallengeHub: view, createChallengeResult: view, createGoalTracker: view }),
  });
  const both = () => [mode.afterLoss('attack'), mode.afterLoss('defense')];
  const play = async (id) => { assert.equal(await mode.play('scenario', id), true); t.mock.timers.tick(300); assert.equal(mode.active, true); };

  assert.deepEqual(both(), [null, null], 'before the challenges were ever opened');
  await mode.loadKit();
  assert.deepEqual(both(), [null, null], 'the realm');
  await play('gatekeeper');
  assert.deepEqual(both(), [null, null], 'a battle lost there is fought again');
  await play('holdTheLine');
  assert.deepEqual(both(), [null, 'ends'], 'every region must hold');
  container.get().state.challenge.done = { met: true, atSec: 480 }; // the time is up while a battle is still being fought
  assert.deepEqual(both(), ['over', 'over']);
  mode.leave();
  t.mock.timers.tick(300);
  assert.deepEqual([mode.active, ...both()], [false, null, null], 'home again');
});
