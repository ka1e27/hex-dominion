// Phase 9 (PLAN-PHASE9 §9A, §9B, §9C): the challenge sandbox, the Daily's seed, the scenarios' specs, goals and scores, the lasting
// record (streaks, stars, banners, the main-game reward, share data) and the challenge save. The bot proofs are in
// meta.phase9.play.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../world/generate.js';
import { createGame } from '../meta/state.js';
import { serialize } from '../meta/save.js';
import { edictMods } from '../meta/edicts.js';
import { enemyDepth, conquestBounty } from '../meta/progression.js';
import { defenseGold } from '../meta/frontier.js';
import { boonsUnlocked } from '../meta/boons.js';
import { incomePerSec, paysGold } from '../meta/economy.js';
import { EDICT_LIST } from '../config/edicts.js';
import { dayIndex, fromDayIndex, addDays, isDate } from '../meta/dates.js';
import { dailySpec, dailyNumber } from '../meta/daily.js';
import { scenarioSpec, SCENARIO_IDS, scenarioUnlocked, scenarioList } from '../meta/scenarios.js';
import { createChallengeGame, challengeSpecOf, tickChallenge, recordChallengeBattle, serializeChallenge, deserializeChallenge, noteChallengeEvents } from '../meta/challenges.js';
import { goalProgress, goalMet, lossEnds, starsFor, starsHeld, scoreFor, compareScores, challengeResult, goalText } from '../meta/challengeGoals.js';
import { challengeWorld } from '../meta/challenges.js';
import { challengesUnlocked } from '../meta/challengesState.js';
import { rivalsBordering } from '../meta/challengeSetup.js';
import * as R from '../meta/challengesState.js';
import { CHALLENGE_MODE, DAILY } from '../config/challenges.js';
import { SCENARIO_LIST } from '../config/scenarios.js';

test('dates: yyyymmdd <-> day index round-trips across months, leap days and years', () => {
  for (let n = dayIndex(20231225); n < dayIndex(20290301); n += 13) assert.equal(dayIndex(fromDayIndex(n)), n);
  assert.equal(addDays(20240228, 1), 20240229);
  assert.equal(addDays(20240229, 1), 20240301);
  assert.equal(addDays(20261231, 1), 20270101);
  assert.equal(addDays(20270101, -1), 20261231);
  assert.ok(isDate(20240229) && !isDate(20230229) && !isDate(20261301) && !isDate('20261004'));
  assert.equal(dailyNumber(DAILY.epoch), 1);
});

test('the Daily: the same date gives the same spec; days vary; a bad date throws', () => {
  const a = dailySpec(20261004);
  assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(dailySpec(20261004))));
  assert.ok(Object.isFrozen(a) && Object.isFrozen(a.goal));
  const days = Array.from({ length: 30 }, (_, i) => dailySpec(addDays(20261004, i)));
  assert.ok(new Set(days.map((s) => s.seed)).size >= 28, 'worlds vary by day');
  assert.ok(new Set(days.map((s) => s.goal.kind)).size === DAILY.goals.length, 'every goal kind turns up in a month');
  assert.ok(new Set(days.map((s) => s.edict)).size >= 5, 'Edicts vary');
  for (const s of days) {
    assert.ok(s.boons.length >= 2 && s.boons.length <= 3 && new Set(s.boons).size === s.boons.length);
    assert.ok(DAILY.generals.includes(s.general.kind));
    const w = generateWorld(s.seed, { ...CHALLENGE_MODE.world, ...(s.edict ? { edict: s.edict } : {}) });
    assert.ok(w.regions.length >= CHALLENGE_MODE.minRegions && w.regions.length <= CHALLENGE_MODE.maxRegions, `${s.date}: small continent`);
  }
  assert.throws(() => dailySpec(20261332));
});

test('the sandbox: its own state and world, never the realm; the spec set up exactly', () => {
  const main = createGame(5, generateWorld(5), 1000);
  const before = serialize(main);
  const spec = dailySpec(20261005);
  const { state, world } = createChallengeGame('daily', spec, { nowMs: 1000 });
  assert.equal(serialize(main), before, 'the main realm is untouched');
  assert.notEqual(state.generals, main.generals);
  assert.equal(world.regions.length, state.owner.length);
  assert.equal(world.ladderSpan, CHALLENGE_MODE.world.ladderSpan);
  assert.equal(state.edict.id, spec.edict);
  assert.deepEqual(state.boons2.owned, spec.boons);
  assert.deepEqual(state.relics.owned, spec.relic ? [spec.relic] : []);
  assert.deepEqual(state.relics.placed, {});
  assert.equal(state.gold, DAILY.start.gold);
  for (const [k, v] of Object.entries(DAILY.start.upgrades)) assert.equal(state.upgrades[k], v);
  const g = state.generals.roster.find((x) => x.kind === spec.general.kind);
  assert.ok(g && g.level === DAILY.generalLevel && g.skills.length === 2);
  assert.deepEqual(deserializeChallenge(serializeChallenge(state)).state.generals.roster.map((x) => x.level), state.generals.roster.map((x) => x.level), 'a run resumed has the roster of one that was never left (24I)');
  assert.equal(challengeSpecOf(state), spec);
  assert.ok(state.tutorial.done);
});

test('the hooks: a challenge folds its own mods (no random raids, no economy), climbs a short ladder, drafts no Boons', () => {
  const g = createChallengeGame('scenario', scenarioSpec('gatekeeper'));
  assert.equal(edictMods(g.state).raids, false);
  assert.equal(edictMods(g.state).incomeMult, 0);
  assert.equal(incomePerSec(g.state, g.world), 0);
  const main = createGame(5, generateWorld(5), 0);
  assert.equal(edictMods(main).raids, true, 'the realm keeps its raids (the memo never leaks)');
  const deepest = Math.max(...g.world.regions.map((r) => enemyDepth(g.world, r)));
  assert.ok(Math.abs(deepest - (1 + 2.5)) < 1e-9, 'gatekeeper ladder 1..3.5');
  g.state.owner.fill(0, 0, 3);
  assert.equal(boonsUnlocked(g.state), false);
});

test('scenarios: six, each in the plan\'s shape; the first two always open, the rest by Codex topic', () => {
  assert.deepEqual(SCENARIO_IDS, ['gatekeeper', 'holdTheLine', 'dragonHunt', 'fallenRise', 'manyFronts', 'kingmaker']);
  for (const id of SCENARIO_IDS) {
    const s = scenarioSpec(id);
    assert.equal(s.stars.length, 3);
    const { state, world } = createChallengeGame('scenario', s);
    const r = state.challenge.resolved;
    if (id === 'gatekeeper') assert.ok(world.regions[r.target].isCapital && world.regions[r.target].twist === 'siege');
    if (id === 'holdTheLine') { assert.equal(r.owned.length, 3); assert.ok(rivalsBordering(world, r.owned).length >= 2, 'two rivals'); }
    if (id === 'dragonHunt') assert.equal(world.regions[r.target].type, 'dragon');
    if (id === 'fallenRise') { assert.equal(world.regions[r.target].faction, 5); assert.ok(world.regions[r.target].isCapital, 'the Barrow Keep'); }
    if (id === 'manyFronts') assert.equal(r.targets.length, 3);
    if (id === 'kingmaker') { assert.ok(world.regions.some((x) => x.type === 'goldmine')); assert.ok(Object.keys(state.relics.placed).length > 0); }
  }
  const none = () => false;
  assert.deepEqual(SCENARIO_IDS.map((id) => scenarioUnlocked(id, none)), [true, true, false, false, false, false]);
  assert.ok(scenarioUnlocked('fallenRise', (t) => t === 'ashen'));
  assert.equal(scenarioUnlocked('dragonHunt', () => { throw new Error('x'); }), false);
  assert.equal(scenarioList(R.defaultRecord(), none).length, 6);
});

test('goals: a one-target goal reads as words, not a counter (Phase 10B: "0/1 taken")', () => {
  const { state, world } = createChallengeGame('scenario', scenarioSpec('gatekeeper'));
  const spec = challengeSpecOf(state);
  assert.equal(spec.goal.kind, 'capital');
  assert.equal(goalProgress(state, world, spec).line, 'Capital: not yet taken');
  state.owner[state.challenge.resolved.target] = 0;
  assert.equal(goalProgress(state, world, spec).line, 'Capital taken');
});

/** A fake finished battle for recordChallengeBattle: every player site held (or not). */
function fakeRun(kind, regionId, held = true) {
  const sites = [{ id: 0, owner: 0 }, { id: 1, owner: 2 }];
  return { kind, regionId, battle: { arena: { sites }, sites: [{ id: 0, owner: held ? 0 : 2 }, { id: 1, owner: 2 }] } };
}

test('goals: survive (a region lost fails), wins (a loss too many fails), stars, scores, the risen count', () => {
  const { state, world } = createChallengeGame('scenario', scenarioSpec('holdTheLine'));
  const spec = challengeSpecOf(state);
  tickChallenge(state, world, 100);
  assert.equal(state.challenge.sent, 2, 'two scripted raids marched by 100 s (30 s, 90 s)');
  assert.ok(state.frontier.incoming.every((r) => r.scripted && state.owner[r.toRegionId] === 0));
  assert.equal(goalProgress(state, world, spec).line, '1:40 / 8:00');
  recordChallengeBattle(state, world, fakeRun('defense', state.challenge.resolved.owned[0], true), 'win');
  tickChallenge(state, world, 400);
  assert.equal(state.challenge.done && state.challenge.done.met, true, 'survived 8:00');
  assert.equal(tickChallenge(state, world, 50).done.atSec, 500, 'the timer stops once done');
  assert.equal(starsFor(state, world, spec), 3, 'every defense unbroken');
  const h = createChallengeGame('scenario', scenarioSpec('holdTheLine'));
  const out = recordChallengeBattle(h.state, h.world, fakeRun('defense', 0, false), 'lose');
  assert.ok(out.justDone && out.done.met === false, 'a lost defense fails it at once');
  const w = createChallengeGame('daily', dailySpec(20261004));
  const ws = { ...challengeSpecOf(w.state), goal: { kind: 'wins', n: 2, max: 1 } };
  w.state.challenge.log.push({ k: 'a', r: 'w', c: 3, u: true, t: 1, region: 1 }, { k: 'a', r: 'l', c: 0, u: false, t: 2, region: 2 });
  assert.equal(goalMet(w.state, w.world, ws), false);
  w.state.challenge.log.push({ k: 'd', r: 'w', c: 0, u: true, t: 3, region: 0 });
  assert.equal(goalMet(w.state, w.world, ws), true);
  assert.ok(compareScores({ met: true, sec: 900 }, { met: false, sec: 10 }) < 0);
  assert.ok(compareScores({ met: true, sec: 300, crowns: 1 }, { met: true, sec: 301, crowns: 9 }) < 0);
  assert.ok(compareScores({ met: true, sec: 300, crowns: 5 }, { met: true, sec: 300, crowns: 2 }) < 0);
  assert.ok(compareScores({ met: true, stars: 2, goal: 'gold', gold: 10, sec: 300 }, { met: true, stars: 2, goal: 'gold', gold: 5, sec: 300 }) < 0);
  assert.ok(compareScores({ met: true, stars: 3, sec: 900 }, { met: true, stars: 2, sec: 10 }) < 0);
  noteChallengeEvents(w.state, [{ type: 'fallenRose', owner: 5, count: 4 }, { type: 'fallenRose', owner: 0, count: 9 }, { type: 'send' }]);
  assert.equal(w.state.challenge.risen, 4);
  assert.equal(scoreFor(w.state, w.world, ws).met, false);
  assert.equal(challengeResult(w.state, w.world, ws).battles.length, 3);
});

test('gold: five scenarios pay none at all, not a coin of bounty or reward; a realm under any Edict, Kingmaker and the Dailies do (PLAN-PHASE17 17AF)', () => {
  const pays = Object.fromEntries(SCENARIO_IDS.map((id) => {
    const { state, world } = createChallengeGame('scenario', scenarioSpec(id));
    const enemy = state.owner.findIndex((o) => o !== 0);
    const sums = [incomePerSec(state, world), conquestBounty(state, world, enemy), defenseGold(state, world, state.owner.indexOf(0))];
    assert.equal(sums.every((n) => n > 0), paysGold(state), `${id}: ${sums}`);
    assert.equal(sums.some((n) => n > 0), paysGold(state), `${id}: ${sums}`);
    return [id, paysGold(state)];
  }));
  assert.deepEqual(pays, { gatekeeper: false, holdTheLine: false, dragonHunt: false, fallenRise: false, manyFronts: false, kingmaker: true });
  for (let i = 0; i < 12; i++) assert.ok(paysGold(createChallengeGame('daily', dailySpec(addDays(20261001, i))).state), `the Daily ${i}`);
  const world = generateWorld(5);
  const shares = [null, ...EDICT_LIST.map((e) => e.id)].map((id) => {
    const realm = createGame(5, world, 0);
    realm.edict = { v: 1, id, challenges: [], scoutsUsed: 0 };
    assert.ok(paysGold(realm), `a realm, ${id}`);
    return edictMods(realm).incomeMult;
  });
  assert.ok(Math.min(...shares) < 1, 'an Edict that takes a part of it included');
});

test('a loss that ends the challenge is known before it is taken: a region that must hold, the loss too many (PLAN-PHASE17 17AF)', () => {
  const ends = ({ state, world }, spec = challengeSpecOf(state)) => ['attack', 'defense'].map((kind) => lossEnds(state, world, spec, kind));
  const hold = createChallengeGame('scenario', scenarioSpec('holdTheLine'));
  const before = JSON.stringify(hold.state);
  assert.deepEqual(ends(hold), [false, true], 'every region must hold: an attack may be lost');
  assert.equal(JSON.stringify(hold.state), before, 'asking changes nothing');
  for (const id of ['gatekeeper', 'dragonHunt', 'fallenRise', 'manyFronts', 'kingmaker']) assert.deepEqual(ends(createChallengeGame('scenario', scenarioSpec(id))), [false, false], id);

  const daily = createChallengeGame('daily', dailySpec(20261004));
  const goal = (g) => ({ ...challengeSpecOf(daily.state), goal: g });
  assert.deepEqual(ends(daily, goal({ kind: 'holdout', n: 4 })), [false, true]);
  const wins = goal({ kind: 'wins', n: 3, max: 1 });
  assert.deepEqual(ends(daily, wins), [false, false], 'one may be lost');
  recordChallengeBattle(daily.state, daily.world, { ...fakeRun('attack', 1, false) }, 'lose');
  if (!daily.state.challenge.log.length) assert.fail('the loss is in the log');
  daily.state.challenge.done = null;
  assert.deepEqual(ends(daily, wins), [true, true], 'the next one is a loss too many, a defense as much as an attack');
  daily.state.challenge.done = { met: false, atSec: 9 };
  assert.deepEqual(ends(daily, wins), [false, false], 'what is over cannot be ended');
  assert.equal(lossEnds(createGame(5, generateWorld(5), 0), daily.world, wins, 'attack'), false, 'a realm has no goal');
});

test('the challenge save: round-trips under its own key; junk and realm saves are refused', () => {
  assert.notEqual(CHALLENGE_MODE.saveKey, 'hexdominion.v2');
  const g = createChallengeGame('scenario', scenarioSpec('holdTheLine'));
  tickChallenge(g.state, g.world, 40);
  const back = deserializeChallenge(serializeChallenge(g.state));
  assert.deepEqual(back.state.challenge, g.state.challenge);
  assert.ok(back.state.frontier.incoming.length === 1 && back.state.frontier.incoming.every((r) => r.scripted === true && r.mult >= 1));
  assert.equal(back.world.regions.length, g.world.regions.length);
  const realm = serialize(createGame(5, generateWorld(5), 0));
  const bad = [JSON.stringify({ ...g.state, challenge: { ...g.state.challenge, kind: 'x' } }), JSON.stringify({ ...g.state, owner: [0] }), realm];
  for (const junk of ['', '{', 'null', '[]', '{"challenge":{}}', ...bad]) assert.equal(deserializeChallenge(junk), null, junk.slice(0, 30));
  const odd = JSON.parse(serializeChallenge(g.state));
  odd.challenge.log = [{ k: 'zz', r: 5, c: 99, t: -4 }, 7];
  odd.challenge.mods = { raids: 'no', incomeMult: 99, nonsense: true };
  const s = deserializeChallenge(JSON.stringify(odd)).state.challenge;
  assert.deepEqual(s.log, [{ k: 'a', r: 'l', c: 3, u: false, t: 0, region: -1 }]);
  assert.deepEqual(s.mods, { incomeMult: 10 });
});

test('the record: streaks (practice and missed days), first vs best, stars, banners, sanitizer and junk', () => {
  const rec = R.defaultRecord();
  const day = (d, met = true, sec = 600, practice = false, today = d) => R.recordDailyResult(rec, { date: d, met, sec, crowns: 4, practice }, today);
  assert.equal(day(20261001, false, 900).firstAttempt, true);
  assert.equal(day(20261001, true, 700).newBest, true);
  assert.equal(day(20261001, true, 800).newBest, false);
  assert.deepEqual(rec.daily[20261001].first, { met: false, sec: 900, crowns: 4 });
  assert.equal(rec.daily[20261001].best.sec, 700);
  for (let i = 1; i < 7; i++) day(addDays(20261001, i));
  assert.equal(R.dailyStreak(rec.daily, 20261007), 7);
  assert.equal(R.dailyStreak(rec.daily, 20261008), 7, 'today not played yet: the streak is alive');
  assert.equal(R.dailyStreak(rec.daily, 20261009), 0, 'a missed day ends it');
  day(20261005, true, 100, true, 20261020); // a past day replayed as practice: a best, no streak credit
  day(20261009, true, 500, false, 20261010); // played the day after: no streak credit either
  assert.equal(R.dailyStreak(rec.daily, 20261010), 0);
  assert.equal(rec.daily[20261005].best.sec, 100);
  assert.equal(rec.bestStreak, 7);
  assert.deepEqual(R.syncBanners(rec, null), ['ember']);
  assert.deepEqual(R.syncBanners(rec, null), []);
  for (const id of SCENARIO_IDS) R.recordScenarioResult(rec, { id, met: true, stars: 3, sec: 100, crowns: 1, gold: 5, goal: 'x' });
  assert.equal(R.totalStars(rec), 18);
  const mainGold = createGame(5, generateWorld(5), 0);
  mainGold.generals.deeds = { v: 1, progress: { conquer: 300 }, earned: { conqueror: 3 }, news: [] };
  const mainBefore = serialize(mainGold);
  assert.deepEqual(R.syncBanners(rec, mainGold), ['gilded', 'ashenBone']);
  assert.equal(serialize(mainGold), mainBefore, 'the main save is only read');
  assert.equal(R.selectBanner(rec, 'frost'), false, 'locked');
  assert.equal(R.selectBanner(rec, 'gilded'), true);
  assert.equal(R.recordScenarioResult(rec, { id: 'gatekeeper', met: false, stars: 0, sec: 5 }).stars, 3, 'stars never go down');
  assert.deepEqual(R.deserializeRecord(R.serializeRecord(rec)), rec);
  for (const junk of [null, '', 'x', '[]', '{"daily":5,"banners":{"unlocked":["gilded","bogus"],"selected":"bogus"},"rewarded":[1,"a"]}']) {
    const r = R.deserializeRecord(junk);
    assert.ok(r.v === 1 && r.banners.unlocked.includes('plain') && r.banners.selected === 'plain' && R.bannerList(r).length === 5);
  }
});

// PLAN-PHASE17 17AD: Settings tells an iPhone's player to move by the save code (the browser may delete what it keeps after a week), and the code held the realm only: every star,
// the days in a row and the banners stayed behind. The code brings this record along now, and an import joins it with the one that is there.
test('two records made one: nothing of either is lost, and joining the same one again changes nothing', () => {
  const run = (rec, d, sec, met = true) => R.recordDailyResult(rec, { date: d, met, sec, crowns: 4 }, d);
  const star = (rec, id, stars, sec) => R.recordScenarioResult(rec, { id, met: true, stars, sec, crowns: 1, gold: 0, goal: 'x', held: [0, 1, 2].map((i) => i < stars) });
  const here = R.defaultRecord();
  const brought = R.defaultRecord();
  for (let d = 20261001; d <= 20261006; d++) run(brought, d, 600); // six days in the browser...
  run(here, 20261006, 700, false); // ... a bad try of the sixth and the seventh in the copy on the Home Screen
  run(here, 20261007, 500);
  run(brought, 20261006, 550);
  star(here, 'gatekeeper', 1, 90);
  star(brought, 'gatekeeper', 3, 200);
  star(here, 'dragonHunt', 2, 80);
  star(brought, 'kingmaker', 2, 70);
  here.rewarded = [20261007];
  brought.rewarded = [20261006, 20261005];
  here.banners = { unlocked: ['plain', 'gilded'], selected: 'gilded' };
  brought.banners = { unlocked: ['plain', 'ashenBone'], selected: 'ashenBone' };
  const kept = JSON.stringify([here, brought]);

  const one = R.joinRecords(here, brought);
  assert.equal(JSON.stringify([here, brought]), kept, 'neither is written to');
  assert.deepEqual(Object.keys(one.daily).map(Number), [1, 2, 3, 4, 5, 6, 7].map((d) => 20261000 + d), 'every day of both');
  const sixth = one.daily[20261006];
  assert.equal(sixth.onDay, true, 'a day done in one of them is done');
  assert.equal(sixth.best.sec, 550, 'the better best');
  assert.equal(R.joinRecords(brought, here).daily[20261006].best.sec, 550, 'whichever side it is on');
  assert.deepEqual([sixth.first.met, sixth.first.sec], [false, 700], 'the first try stays the one that is here');
  assert.equal(one.daily[20261001].first.sec, 600, 'or comes along where there is none');
  assert.equal(sixth.attempts, 2, 'the attempts of the one with more');
  assert.equal(R.dailyStreak(one.daily, 20261007), 7);
  assert.equal(one.bestStreak, 7, 'days of both can make a streak that neither had');
  assert.deepEqual(R.syncBanners(R.joinRecords(here, brought), null), ['ember'], 'and it earns its banner');
  assert.deepEqual(Object.fromEntries(Object.entries(one.scenarios).map(([id, r]) => [id, r.stars])), { gatekeeper: 3, dragonHunt: 2, kingmaker: 2 }, 'the more stars of each');
  assert.deepEqual(one.scenarios.gatekeeper.best.held, [true, true, true], 'with the run that won them');
  assert.equal(R.joinRecords(brought, here).scenarios.gatekeeper.stars, 3);
  assert.deepEqual(one.rewarded, [20261007, 20261006, 20261005], 'no reward is paid a second time');
  assert.deepEqual(one.banners, { unlocked: ['plain', 'gilded', 'ashenBone'], selected: 'ashenBone' }, 'the banners of both, and the one flown over the realm that comes');

  assert.deepEqual(R.joinRecords(one, brought), one, 'the same code once more');
  assert.deepEqual(R.joinRecords(R.defaultRecord(), brought), R.sanitizeRecord(brought), 'an empty copy of the game takes it as it is');
  const none = R.joinRecords(here, R.defaultRecord());
  assert.deepEqual(none, R.sanitizeRecord(here), 'one with nothing in it takes nothing away, the banner chosen here neither');
  for (const junk of [null, 'x', 5, [], { daily: 'x', scenarios: [], banners: { unlocked: 'x', selected: 'frost' }, rewarded: [1], bestStreak: 'x' }]) assert.deepEqual(R.joinRecords(here, junk), none, 'junk neither');
  const old = R.joinRecords({ bestStreak: 12 }, { bestStreak: 9 });
  assert.equal(old.bestStreak, 12, 'the best streak of either, though its days are no longer kept');
  assert.equal(R.joinRecords({ bestStreak: 9 }, { bestStreak: 12 }).bestStreak, 12);
});

// A pasted code is text from outside: one entry that was no battle in one day's score threw, and with it every star and day of the code was gone, without a word (17AE).
test('one broken value in a record a code brought never throws, and takes nothing else with it', () => {
  const full = R.defaultRecord();
  for (const d of [20261001, 20261002]) R.recordDailyResult(full, { date: d, met: true, sec: 600, crowns: 4 }, d);
  R.recordScenarioResult(full, { id: 'gatekeeper', met: true, stars: 2, sec: 100, crowns: 1, gold: 5, risen: 1, goal: 'x', held: [true, false, true] });
  Object.assign(full, { rewarded: [20261001], banners: { unlocked: ['plain', 'ashenBone'], selected: 'ashenBone' } });
  full.daily[20261001].first.battles = [{ kind: 'attack', won: true }]; // (never stored by the game itself)
  const places = [];
  const walk = (o, path) => { for (const k of Object.keys(o)) { places.push([...path, k]); if (o[k] && typeof o[k] === 'object') walk(o[k], [...path, k]); } };
  walk(full, []);
  assert.ok(places.length > 45, `${places.length} places`);
  const days = (r) => Object.keys(r.daily).length;
  for (const path of places) {
    for (const bad of [null, undefined, true, -1, 1e308, NaN, 'x', '', [], [null], [[]], {}, { a: null }, { length: 3 }]) {
      const raw = structuredClone(full);
      const last = path.at(-1);
      path.slice(0, -1).reduce((o, k) => o[k], raw)[last] = bad;
      const where = `${path.join('.')} = ${JSON.stringify(bad)}`;
      let one = null;
      assert.doesNotThrow(() => { one = R.joinRecords(R.defaultRecord(), raw); }, where);
      assert.deepEqual(R.deserializeRecord(R.serializeRecord(one)), one, `${where}: what comes out is valid`);
      if (path[0] !== 'daily') assert.equal(days(one), 2, `${where}: the days are there`);
      if (path[0] !== 'scenarios') assert.equal(R.totalStars(one), 2, `${where}: the stars are there`);
      if (path[0] === 'daily' && path.length > 2) assert.equal(days(one), 2, `${where}: the day itself is there`);
    }
  }
});

test('the main-game reward: +1 Renown for today\'s Daily, once per date, never for a past day', () => {
  const rec = R.defaultRecord();
  const main = createGame(5, generateWorld(5), 0);
  const before = main.renown.points;
  assert.equal(R.claimDailyReward(main, rec, 20261004, 20261004), null, 'not completed yet');
  R.recordDailyResult(rec, { date: 20261004, met: true, sec: 600, crowns: 3 }, 20261004);
  assert.deepEqual(R.claimDailyReward(main, rec, 20261004, 20261004), { renown: 1 });
  assert.equal(R.claimDailyReward(main, rec, 20261004, 20261004), null, 'once per date');
  assert.equal(main.renown.points, before + 1);
  R.recordDailyResult(rec, { date: 20261001, met: true, sec: 600, crowns: 3, practice: true }, 20261004);
  assert.equal(R.claimDailyReward(main, rec, 20261001, 20261004), null, 'a past day pays nothing');
  main.edict.id = 'peaceOfCrowns';
  R.recordDailyResult(rec, { date: 20261005, met: true, sec: 600, crowns: 3 }, 20261005);
  assert.deepEqual(R.claimDailyReward(main, rec, 20261005, 20261005), { renown: 1 }, 'Peace of the Crowns does not halve it to nothing');
});

test('share data: the pieces of the share line, and the calendar', () => {
  const rec = R.defaultRecord();
  const result = { kind: 'daily', date: 20261231, met: true, sec: 702.4, crowns: 8, battles: [
    { kind: 'attack', won: true }, { kind: 'attack', won: true }, { kind: 'defense', won: true }, { kind: 'attack', won: false }] };
  R.recordDailyResult(rec, result, result.date);
  const d = R.shareData(result, rec);
  const n = dailyNumber(20261231);
  assert.deepEqual({ ...d }, { title: 'Hex Dominion Daily', number: n, date: 20261231, sec: 702, time: '11:42', crowns: 8,
    crownRating: 3, firstTry: true, attempts: 1, marks: ['attack', 'attack', 'defense', 'loss'], met: true });
  assert.equal(R.shareText(d), `Hex Dominion Daily #${n} · 11:42 · 👑👑👑 · 1st try 🗡️🗡️🛡️✖️`);
  // Phase 10B: the share line and the result card read the same whole seconds (97.6 s was 1:38 in the line and 1:37 on the card)
  assert.equal(R.shareData({ ...result, sec: 97.6 }, rec).time, '1:37');
  assert.equal(R.shareData({ ...result, sec: 59.99 }, rec).time, '0:59');
  const cal = R.dailyCalendar(rec, 20261231, 7);
  assert.equal(cal.length, 7);
  assert.ok(cal[0].today && cal[0].met && cal[0].bestSec === 702.4 && !cal[1].played);
});

test('the hub: goal lines from config with the world names; the Challenges open after the first conquest', () => {
  const cap = Array.from({ length: 20 }, (_, i) => dailySpec(addDays(20261004, i))).find((s) => s.goal.kind === 'capital');
  const w = challengeWorld(cap);
  const line = goalText(cap, w);
  assert.match(line, /^Topple the [A-Z].+'s capital, .+$/); // with its article, also under the Usurper (PLAN-PHASE17 17M)
  assert.ok(!line.includes('{') && !line.includes('the goal'));
  const g = createChallengeGame('daily', cap);
  assert.equal(goalText(cap, g.world, g.state), line, 'the hub card and the HUD agree');
  assert.equal(goalText(scenarioSpec('holdTheLine'), challengeWorld(scenarioSpec('holdTheLine'))), 'Hold every region for 8 minutes');
  const main = createGame(5, generateWorld(5), 0);
  assert.equal(challengesUnlocked(main), false);
  main.stats.regionsConquered = 1;
  assert.equal(challengesUnlocked(main), true);
  assert.equal(challengesUnlocked(null), false);
});

// --- PLAN-PHASE17 17I ------------------------------------------------------------------------------------------------------------------------------

test('stars are lit by which conditions held, not by how many (PLAN-PHASE17 17I: a 4:00 Dragon kill with the Unbroken crown ticked "Within 3:00")', async () => {
  const kit = await import('../app/challengeKit.js');
  const { state, world } = createChallengeGame('scenario', scenarioSpec('dragonHunt'));
  const spec = challengeSpecOf(state);
  assert.deepEqual(spec.stars.map((m) => m.kind), ['met', 'time', 'crown']);
  state.challenge.activeSec = 240;
  state.challenge.done = { met: true, atSec: 240 };
  state.crowns = { [state.challenge.resolved.target]: { unbroken: true } };
  assert.equal(starsFor(state, world, spec), 2);
  assert.deepEqual(starsHeld(state, world, spec), [true, false, true]);
  const result = challengeResult(state, world, spec);
  assert.deepEqual(result.held, [true, false, true]);
  const card = kit.resultData({ result, spec, rec: null, reward: null, share: null, banners: [] });
  assert.deepEqual(card.stars.marks.map((m) => m.on), [true, false, true], 'the result card');
  const rec = R.defaultRecord();
  R.recordScenarioResult(rec, result);
  assert.deepEqual(rec.scenarios.dragonHunt.best.held, [true, false, true], 'the record keeps which');
  assert.deepEqual(R.deserializeRecord(R.serializeRecord(rec)), rec, 'and its sanitizer');
  const lit = (r) => kit.hubData(r, 20261004, () => true, null).scenarios.find((x) => x.id === 'dragonHunt').lit;
  assert.deepEqual(lit(rec), [true, false, true], 'the hub');
  const old = JSON.parse(R.serializeRecord(rec));
  delete old.scenarios.dragonHunt.best.held;
  assert.deepEqual(lit(R.deserializeRecord(JSON.stringify(old))), [true, true, false], 'an older record, which has none: in order, as before');
  old.scenarios.dragonHunt.best.held = [true, true, true];
  assert.equal(R.deserializeRecord(JSON.stringify(old)).scenarios.dragonHunt.best.held, undefined, 'a list that does not add up to the stars is dropped');
  const unmet = createChallengeGame('scenario', scenarioSpec('dragonHunt'));
  assert.deepEqual(starsHeld(unmet.state, unmet.world, spec), [false, false, false], 'nothing before the goal is met');
  assert.equal(challengeResult(createChallengeGame('daily', dailySpec(20261004)).state, null, dailySpec(20261004)).held, undefined, 'a Daily has no stars');
});

test('the hub\'s best crowns are the result card\'s: crowns per attack won, not every crown (PLAN-PHASE17 17I: 9 wins of 1 crown showed 3)', async () => {
  const kit = await import('../app/challengeKit.js');
  const rec = R.defaultRecord();
  const battles = Array.from({ length: 9 }, () => ({ kind: 'attack', won: true, crowns: 1, unbroken: false }));
  const result = { kind: 'daily', date: 20261004, practice: false, met: true, sec: 600, crowns: 9, battles };
  R.recordDailyResult(rec, result, 20261004);
  assert.equal(R.shareData(result, rec).crownRating, 1);
  assert.equal(kit.resultData({ result, spec: dailySpec(20261004), rec: null, reward: null, share: null, banners: [] }).crownRating, 1, 'the result card');
  assert.equal(rec.daily[20261004].best.rating, 1);
  assert.equal(kit.dailyCard(rec, 20261004, null).bestCrowns, 1, 'the hub\'s "Your best"');
  assert.deepEqual(R.deserializeRecord(R.serializeRecord(rec)), rec, 'kept by the sanitizer');
  const old = JSON.parse(R.serializeRecord(rec));
  delete old.daily[20261004].best.rating;
  assert.equal(kit.dailyCard(R.deserializeRecord(JSON.stringify(old)), 20261004, null).bestCrowns, null, 'an older record: no crown row rather than a wrong one');
  old.daily[20261004].best.rating = 7;
  assert.equal(R.deserializeRecord(JSON.stringify(old)).daily[20261004].best.rating, undefined, 'junk is dropped');
});

test('a scenario once played stays open when a new dynasty has not met its topic yet (PLAN-PHASE17 17I: it locked again, stars and all)', () => {
  const rec = R.defaultRecord();
  const none = () => false;
  const open = (id) => scenarioList(rec, none).find((s) => s.id === id).unlocked;
  assert.equal(open('fallenRise'), false);
  R.recordScenarioResult(rec, { id: 'fallenRise', met: true, stars: 3, sec: 100, crowns: 1, gold: 0, goal: 'capital' });
  assert.equal(open('fallenRise'), true, 'three stars earned: open');
  R.recordScenarioResult(rec, { id: 'manyFronts', met: false, stars: 0, sec: 50 });
  assert.equal(open('manyFronts'), true, 'played once, even unfinished');
  assert.equal(open('kingmaker'), false, 'never played: by its topic, as before');
});

test('the result card says why a Daily finished after midnight did not count; Kingmaker\'s blurb says what it scores (PLAN-PHASE17 17I)', async () => {
  const kit = await import('../app/challengeKit.js');
  const result = { kind: 'daily', date: 20261004, practice: false, met: true, sec: 600, crowns: 2, battles: [{ kind: 'attack', won: true }] };
  const notes = (o) => kit.resultData({ result, spec: dailySpec(20261004), rec: null, reward: null, share: null, banners: [], ...o }).notes;
  assert.ok(notes({ dayTurned: true }).some((n) => /after midnight/.test(n)));
  assert.ok(!notes({}).some((n) => /after midnight/.test(n)), 'finished on its day: no such note');
  const km = SCENARIO_LIST.find((s) => s.id === 'kingmaker');
  assert.equal(scenarioSpec('kingmaker').goal.kind, 'gold');
  assert.match(km.blurb, /earn/i, 'gold earned is scored');
  assert.doesNotMatch(km.blurb, /treasury/i, 'not the gold left at the end');
});

test('an unfinished run comes first: the hub offers to start over beside it, and the title says how far it is (PLAN-PHASE24 24H)', async () => {
  const kit = await import('../app/challengeKit.js');
  const { waitingLine } = await import('../app/challengeMode.js');
  const rec = R.defaultRecord();
  assert.equal(kit.dailyCard(rec, 20261004, null).playLabel, 'Play');
  const card = kit.dailyCard(rec, 20261004, 'Resume Daily #4 (3:12)');
  assert.deepEqual([card.resume, card.playLabel], ['Resume Daily #4 (3:12)', 'Start over']);
  R.recordDailyResult(rec, { kind: 'daily', date: 20261004, practice: false, met: true, sec: 600, crowns: 1, battles: [] }, 20261004);
  assert.equal(kit.dailyCard(rec, 20261004, null).playLabel, 'Play again');
  assert.equal(kit.dailyCard(rec, 20261004, 'Resume Daily #4 (0:09)').playLabel, 'Start over', 'a second run, unfinished');
  const line = (c) => waitingLine(JSON.stringify({ challenge: c }));
  assert.equal(line({ kind: 'daily', activeSec: 192.7, done: null }), 'Your Daily waits at 3:12');
  assert.equal(line({ kind: 'scenario', activeSec: 61, done: null }), 'Your scenario waits at 1:01');
  assert.equal(line({ kind: 'daily', activeSec: 400, done: { met: true, atSec: 400 } }), '', 'a finished one waits for nothing');
  assert.equal(line({ kind: 'daily', activeSec: 0.4, done: null }), '', 'nor one that has not begun (it would count as no try either)');
  for (const junk of [null, '', '{', 'null', '{}', '{"challenge":null}']) assert.equal(waitingLine(junk), '', `nothing stored, or junk (${junk})`);
});
