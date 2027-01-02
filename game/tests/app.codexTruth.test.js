// PLAN-PHASE17 17J: the Codex's numbers checked against the functions that pay them, not against a copy of the formula.
// Each test parses what the page says and asks the game the same question.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CODEX_TOPICS, PANEL_TOPICS, codexData } from '../app/codexTopics.js';
import { generateWorld } from '../world/generate.js';
import { createGame } from '../meta/state.js';
import { foundDynasty, playerBattleStats, enemyBattleStats, attackableFrontier, winChance, frontier, difficulty, conquer, conquestBounty } from '../meta/progression.js';
import { scout, sabotage, canSabotage } from '../meta/intel.js';
import { bounty, incomePerSec, regionIncome, paysGold } from '../meta/economy.js';
import { prosperityLevel } from '../meta/prosperity.js';
import { xpToNext, wound, pickSkill } from '../meta/generalsState.js';
import { bestFreeGeneral } from '../meta/generals.js';
import { train, heal, hireMercenary, ensureRenown } from '../meta/renown.js';
import { buy } from '../meta/upgrades.js';
import { recordDeed } from '../meta/deeds.js';
import { buyLegacy, ensureLegacy } from '../meta/legacy.js';
import { workScope, canBuild, buildWork } from '../meta/works.js';
import { edictMods, lateRivals, commanderFor } from '../meta/edicts.js';
import { fallenLine, seaLines, laneLine } from '../meta/rivals.js';
import { ensureBoons2, ensureRelics } from '../meta/boonsState.js';
import { boonsUnlocked, winDrafts, winBringsRare } from '../meta/boons.js';
import { ensureBounties, contractsAt } from '../meta/bounties.js';
import { PEAKS } from '../config/meta.js';
import { createChallengeGame } from '../meta/challenges.js';
import { scenarioSpec, SCENARIO_IDS } from '../meta/scenarios.js';
import { risingEverySec } from '../battle/fallen.js';
import { ECONOMY } from '../config/meta.js';
import { PROSPERITY } from '../config/prosperity.js';
import { GENERALS } from '../config/generals.js';
import { WORK_TYPES } from '../config/works.js';
import { BOUNTIES } from '../config/bounties.js';
import { BOON_LIST } from '../config/boons.js';
import { ASCENSION } from '../config/ascension.js';
import { EVENTS } from '../config/events.js';
import { ASHEN } from '../config/ashen.js';
import { TIDE, LANE, SEA_FACTION } from '../config/sea.js';
import { THRONE, USURPER_FACTION } from '../config/crown.js';
import { RIVAL_MOVES } from '../config/rivalMoves.js';
import { CHRONICLE } from '../config/chronicle.js';
import { canReplay } from '../meta/timeline.js';

const topic = (id) => CODEX_TOPICS.find((t) => t.id === id);
const row = (id, label, state = {}) => {
  const { numbers } = topic(id);
  const r = (typeof numbers === 'function' ? numbers(state, lateRivals(state)) : numbers).find(([k]) => k === label);
  assert.ok(r, `the ${id} page has a "${label}" row`);
  return r[1];
};
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);

test('Codex moves: the Charge takes the shares the battle sends', () => {
  const { share, keepShare } = RIVAL_MOVES.charge;
  assert.equal(row('moves', 'The Charge: each sends'), `${share * 100}%, the keep ${keepShare * 100}%`);
  assert.doesNotMatch(topic('moves').lines[0], /most of/);
});

test('Codex Boons: the battles the page names are the ones that bring a Boon', () => {
  const world = generateWorld(5);
  const line = topic('boons').lines[0];
  assert.match(line, /^Win a battle whose odds were Fair or worse, or any battle for a capital or a region with a special sign, and you pick one of three Boons/);
  const plain = world.regions.find((r) => !r.type && !r.isCapital);
  assert.deepEqual(['Easy', 'Fair', 'Hard', 'Deadly'].map((l) => winDrafts(plain, l)), [false, true, true, true]);
  // under Lean Fortunes the line above is not true of capitals, or of Fair odds: the page says so
  const lean = ASCENSION.ladder.find((x) => x.mods.boonHardOnly);
  assert.ok(topic('boons').lines[1].endsWith(`From Ascension ${lean.level} on (${lean.name}) only Hard and Deadly wins bring one.`));
  for (const r of [plain, world.regions.find((x) => x.isCapital)]) assert.deepEqual(['Easy', 'Fair', 'Hard', 'Deadly'].map((l) => winDrafts(r, l, true)), [false, false, true, true]);
  assert.ok(winDrafts(world.regions.find((r) => r.isCapital), 'Easy') && winDrafts(world.regions.find((r) => r.type && !r.isCapital), 'Easy'));
});

test('Codex: who never yields, whose Boon is Rare, and what the gold dot and the board do (PLAN-PHASE24 24J)', () => {
  const world = generateWorld(1);
  assert.match(topic('odds').lines[0], /Capitals, Bandit Holds and the Dragon must be beaten first, and against a great army they gather more troops\.$/);
  assert.deepEqual(PEAKS.types, ['bandit', 'dragon']);
  const state = createGame(1, world, 0);
  for (const r of world.regions) if (r.tier <= 1) { state.owner[r.id] = 0; state.conqueredAt[r.id] = 0; }
  for (const u of ['recruitment', 'steel', 'armour']) state.upgrades[u] = 400;
  state.stats.battlesWon = 1;
  const theirs = world.regions.filter((r) => state.owner[r.id] !== 0);
  const great = theirs.filter((r) => r.isCapital || r.type === 'bandit' || r.type === 'dragon');
  assert.ok(great.some((r) => r.isCapital) && great.some((r) => r.type === 'bandit') && great.some((r) => r.type === 'dragon'));
  assert.ok(great.every((r) => !difficulty(state, world, r.id).surrender && difficulty(state, world, r.id).gathered > 1)); // (24J; 25D)
  assert.ok(theirs.some((r) => !great.includes(r) && r.tier >= 4 && difficulty(state, world, r.id).surrender), 'others as deep yield to such an army');
  const plain = theirs.find((r) => !r.type && !r.isCapital);

  assert.match(topic('boons').lines[0], /A capital and the Dragon bring Rare ones or better\.$/);
  const capital = world.regions.find((r) => r.isCapital && state.owner[r.id] !== 0);
  assert.ok(winBringsRare(state, world, capital.id, 'Easy') && !winBringsRare(state, world, plain.id, 'Fair'));

  const board = topic('bounties').lines.join(' ');
  assert.match(board, /A gold dot on a region’s label says that a win there fulfils a contract/);
  assert.match(board, /one that can no longer be done makes room for another by itself/);
  ensureBounties(state, world);
  const typed = world.regions.find((r) => state.owner[r.id] !== 0 && r.type);
  const contract = { id: 990, kind: 'typed', params: { type: typed.type }, progress: 0, goal: 1, reward: { gold: 1, renown: 0, xp: 0 }, done: false };
  state.bounties.slots[0] = contract;
  assert.ok(contractsAt(state, world, typed.id, 'Fair').some((c) => c.id === 990));
  for (const r of world.regions) if (r.type === typed.type) state.owner[r.id] = 0;
  ensureBounties(state, world);
  assert.notEqual(state.bounties.slots[0].id, 990, 'no such region is left to take');
});

test('Codex bounty: the page reads the whole realm, as bounty() pays (a cheap and a rich region pay the same)', () => {
  const world = generateWorld(5);
  const state = createGame(5, world, 0);
  for (const r of world.regions) if (r.tier <= 1) { state.owner[r.id] = 0; state.conqueredAt[r.id] = 0; }
  const free = world.regions.filter((r) => state.owner[r.id] !== 0 && r.type !== 'dragon');
  const low = free.reduce((a, r) => (regionIncome(r) < regionIncome(a) ? r : a));
  const high = free.reduce((a, r) => (regionIncome(r) > regionIncome(a) ? r : a));
  assert.ok(regionIncome(high) > 1.5 * regionIncome(low), 'two regions of different income');
  assert.equal(bounty(state, world, low.id), bounty(state, world, high.id), 'the bounty does not depend on the region taken');
  assert.ok(bounty(state, world, low.id) >= ECONOMY.bountySeconds * incomePerSec(state, world) - 1e-9, 'at least that many seconds of the realm\'s income');
  assert.match(row('income', 'Bounty'), new RegExp(`^${ECONOMY.bountySeconds} s of your whole realm`));
  // ... and worse odds pay what the page says (PLAN-PHASE24 24F)
  const said = row('income', 'Against worse odds').split(' · ').map((x) => x.split(' ×'));
  assert.deepEqual(said.map(([label]) => label), ['Fair', 'Hard', 'Deadly']);
  for (const [label, times] of said) assert.equal(conquestBounty(state, world, low.id, label), Number(times) * conquestBounty(state, world, low.id), label);
});

test('Codex, Choosing a fight: a label promises the chance that the card gives at its edges, and Sabotage takes what the page says, as often as it says (PLAN-PHASE18 18F)', () => {
  const at = Object.fromEntries(ECONOMY.difficultyLabels.map((l) => [l.label, `${Math.round(winChance(l.min) * 100)}%`]));
  assert.deepEqual(['Easy', 'Fair', 'Hard', 'Deadly'].map((l) => row('odds', l)), [`${at.Easy} or more to win`, `${at.Fair} to ${at.Easy}`, `${at.Hard} to ${at.Fair}`, `under ${at.Hard}`]);
  const world = generateWorld(7);
  const state = { ...createGame(7, world, 0), gold: 1e9 };
  const id = attackableFrontier(state, world)[0];
  const before = enemyBattleStats(world, state, id).troopMult;
  scout(state, world, id);
  let times = 0;
  for (; canSabotage(state, world, id); times += 1) sabotage(state, world, id);
  const [, step, most] = /^−(\d+)% garrisons, (\d+) times at most$/.exec(row('odds', 'Sabotage'));
  assert.equal(times, Number(most));
  assert.ok(Math.abs(enemyBattleStats(world, state, id).troopMult / before - (1 - (step / 100) * times)) < 1e-9);
});

// PLAN-PHASE18 18O: the page named "a General's skill", and no skill has ever moved a region's card (it credits its commander by kind and level: config/meta.js DIFFICULTY); what moves it
// most, a wounded General healed and the Legacy of the Veteran Camp, was neither on the page nor marked on the map.
test('Codex, The War Council: all that the page says can make a region easier does so somewhere, and a skill, which it no longer names, nowhere', () => {
  const [, list] = /shows a green ▲ for a while: (.+)\.$/.exec(topic('council').lines.find((l) => l.includes('▲')));
  const named = list.split(/, | or /);
  const now = 1e12;
  const RANK = { Easy: 0, Fair: 1, Hard: 2, Deadly: 3 };
  const ranks = (s, w) => new Map(frontier(s, w).map((id) => [id, RANK[difficulty(s, w, id, { commander: commanderFor(s, bestFreeGeneral(s, w, id, now)?.id ?? null) }).label]]));
  const lead = (s) => s.generals.roster[0];
  const hurt = (s) => { wound(lead(s), now); return s; };
  /** What each of them is: [the state it is bought in, the purchases, any of which will do]. */
  const WAYS = {
    'a War Council level': [(s) => s, ['recruitment', 'steel', 'armour'].map((id) => (s) => buy(s, id))],
    'a Work': [(s) => s, WORK_TYPES.map((type) => (s, w) => w.regions.some((r) => s.owner[r.id] === 0 && canBuild(s, w, r.id, type) && buildWork(s, w, r.id, type)))],
    'a General trained': [(s) => s, [(s) => train(s, lead(s).id)]],
    healed: [hurt, [(s) => heal(s, lead(s).id, now)]],
    'a mercenary hired': [hurt, [(s) => hireMercenary(s)]],
    'a Legacy': [(s) => s, [(s) => buyLegacy(s, 'veteranCamp').ok]],
    'a Boon': [(s) => s, BOON_LIST.map((b) => (s) => ensureBoons2(s).owned.push(b.id))],
  };
  assert.deepEqual([...named].sort(), Object.keys(WAYS).sort(), 'every thing the page names is tried here');
  const seen = new Set();
  let skills = 0;
  for (let seed = 1; seed <= 6; seed += 1) {
    const world = generateWorld(seed);
    const realm = { ...createGame(seed, world, now), gold: 1e12 };
    ensureRenown(realm).points = 1e6; ensureLegacy(realm).points = 1e3;
    for (let n = 0; n < 5; n += 1) conquer(realm, world, attackableFrontier(realm, world).sort((a, b) => world.regions[a].tier - world.regions[b].tier || a - b)[0], now);
    for (let level = 0; level <= 24; level += 1) { // the same realm with ever stronger armies: somewhere a label is about to change
      const state = structuredClone(realm);
      for (const id of ['recruitment', 'steel', 'armour']) state.upgrades[id] = level;
      for (const [name, [stage, tries]] of Object.entries(WAYS)) {
        if (seen.has(name)) continue;
        const before = ranks(stage(structuredClone(state)), world);
        for (const act of tries) {
          const s = stage(structuredClone(state));
          if (act(s, world) && [...ranks(s, world)].some(([id, r]) => before.has(id) && r < before.get(id))) { seen.add(name); break; }
        }
      }
      const s = structuredClone(state);
      lead(s).level = GENERALS.maxLevel;
      const was = ranks(s, world);
      for (let tier = 0; tier < GENERALS.skillLevels.length; tier += 1) { assert.ok(pickSkill(lead(s), level % 2)); skills += 1; }
      assert.deepEqual([...ranks(s, world)], [...was], 'the card credits a level, never a skill');
    }
  }
  assert.deepEqual([...seen].sort(), Object.keys(WAYS).sort(), 'each of them made some region easier');
  assert.ok(skills >= 100);
});

test('Codex Prosperity: "Grows after" names the very times at which the level rises (30 min read "1 h"; Grand Festival halves the growth)', () => {
  const parse = (t) => { const m = /^(\d+) (min|h)$/.exec(t.trim()); return m ? Number(m[1]) * (m[2] === 'h' ? 3600000 : 60000) : NaN; };
  const world = generateWorld(5);
  for (const [edict, rate] of [[null, 1], ['grandFestival', 0.5]]) {
    const state = createGame(5, world, 0);
    if (edict) state.edict = { id: edict, challenges: [] };
    const r = world.regions.find((x) => state.owner[x.id] !== 0);
    state.owner[r.id] = 0;
    state.conqueredAt[r.id] = 0;
    const said = row('prosperity', 'Grows after', state).split('·').map(parse);
    assert.deepEqual(said, PROSPERITY.thresholdsMs.map((ms) => ms / rate));
    said.forEach((ms, i) => {
      assert.equal(prosperityLevel(state, r.id, ms - 1000), i, `${edict}: just before ${ms} ms`);
      assert.equal(prosperityLevel(state, r.id, ms), i + 1, `${edict}: at ${ms} ms`);
    });
  }
});

test('Codex Generals: the XP to the next level grows with the level, as xpToNext does', () => {
  const m = /^(\d+) × level$/.exec(row('generals', 'XP to next level'));
  assert.ok(m, 'the row gives a per-level rate');
  for (let level = 1; level < GENERALS.maxLevel; level++) assert.equal(xpToNext(level), Number(m[1]) * level, `level ${level}`);
});

test('Codex founding: the stars a founding adds are what foundDynasty adds', () => {
  const m = /(\d+) after Dynasty I, (\d+) after Dynasty II\b/.exec(topic('founding').lines.join(' '));
  assert.ok(m, 'the page says how many stars');
  const world = generateWorld(5);
  const s1 = createGame(5, world, 0);
  s1.owner = world.regions.map(() => 0); // the whole continent
  const s2 = foundDynasty(s1, 6);
  assert.ok(s2, 'founded');
  s2.owner = [0];
  const s3 = foundDynasty(s2, 7);
  assert.ok(s3, 'founded again');
  assert.equal(s2.dynasty.stars - s1.dynasty.stars, Number(m[1]), 'after Dynasty I');
  assert.equal(s3.dynasty.stars - s2.dynasty.stars, Number(m[2]), 'after Dynasty II');
});

test('Codex Works: a Work that pays its own region (the Market) is not said to help battles', () => {
  const line = topic('works').lines[0];
  assert.doesNotMatch(line, /Each helps battles/);
  const here = WORK_TYPES.filter((t) => workScope(t) === 'here');
  assert.ok(here.length >= 1, 'the Market');
  for (const t of here) assert.match(line, new RegExp(`a ${cap(t)} raises its own region’s income`));
});

test('Codex Bounty Board: the contract count names what adds slots (the Scribes, Bounty Hunters)', () => {
  const v = row('bounties', 'Contracts');
  assert.ok(v.startsWith(`${BOUNTIES.slots},`), v);
  const legacy = (nodes) => ({ seq: 1, roster: [], legacy: { v: 1, points: 0, spent: 0, nodes, pendingBonus: 0 } });
  assert.ok(edictMods({ generals: legacy({ heralds: true, scribes: true }) }).bountySlots > BOUNTIES.slots, 'the Scribes add a slot');
  assert.match(v, /Scribes/);
  assert.ok(edictMods({ generals: legacy({}), edict: { id: 'bountyHunters', challenges: [] } }).bountySlots > BOUNTIES.slots, 'Bounty Hunters add one');
  assert.match(v, /Bounty Hunters/);
});

test('Codex Renown: a merchant sells it, so the page does not say it cannot be bought', () => {
  assert.ok(EVENTS.merchant.renown > 0 && EVENTS.weights.merchant > 0, 'the Merchant\'s Renown deal exists');
  const text = topic('renown').lines.join(' ');
  assert.doesNotMatch(text, /not bought/);
  assert.match(text, /merchant/);
});

test("the Crown of Ages page explains the ward on the Usurper's keep (PLAN-PHASE17 17N)", () => {
  const text = topic('crownOfAges').lines.join(' ');
  assert.ok(text.includes(`warded until he has borrowed ${THRONE.wardBorrows} weapons`) && text.includes(`holds at ${THRONE.fieldAt * 100}% of its garrison`), text);
});

test('Codex Generals: a retreat wounds like a loss, and the page says so', () => {
  assert.match(topic('generals').lines.join(' '), /loses or retreats is wounded/);
});

test('the late rivals: the card and the Codex say the numbers of this realm\'s own battles, Ascension, Boons and Relics included (PLAN-PHASE17 17M)', () => {
  const world = generateWorld(11, { dynasty: 7, crownOfAges: true }); // every rival's capital on one continent
  const state = createGame(11, world, 0);
  state.dynasty.level = 7;
  state.metFactions = [ASHEN.factionId, SEA_FACTION, USURPER_FACTION];
  const capital = (f) => world.regions.find((r) => r.isCapital && r.faction === f).id;
  const [barrow, fortress, throne] = [ASHEN.factionId, SEA_FACTION, USURPER_FACTION].map(capital);
  const page = (id, label) => codexData(state).groups.flatMap((g) => g.topics).find((t) => t.id === id).numbers.find(([k]) => k === label)[1];
  /** What the battles there run on, against what the card and the page say. */
  const check = () => {
    const late = lateRivals(state);
    const stats = (id) => ({ player: playerBattleStats(state, world, id), enemy: enemyBattleStats(world, state, id) });
    const boons = stats(barrow).player.boons || {};
    const rise = Math.round(risingEverySec(stats(barrow)));
    const share = Math.round(ASHEN.fallen.share * (boons.fallenMult || 1) * 100);
    const tide = Math.round(TIDE.everySec * stats(fortress).enemy.hazardIntervalMult);
    const borrow = Math.round(THRONE.borrow.everySec * stats(throne).enemy.hazardIntervalMult);
    const lane = +(LANE.tileCost * (boons.laneCostMult || 1)).toFixed(2);
    assert.match(fallenLine(state, world, barrow, late), new RegExp(`: ${share}% of your losses .* rise every ${rise} s$`));
    assert.ok(seaLines(state, world, fortress, late).some((l) => l.startsWith(`The Tide: every ${tide} s `)));
    assert.ok(laneLine(late).includes(`×${lane} `));
    assert.deepEqual([page('ashen', 'Barrow Keep rises every'), page('ashen', 'Your losses that rise'), page('seaKings', 'The Tide, every'), page('crownOfAges', 'He borrows a weapon every'), page('seaLanes', 'Lane march cost')],
      [`${rise} s`, `${share}%`, `${tide} s`, `${borrow} s`, `×${lane}`]);
    return [rise, share, tide, borrow, lane];
  };
  const plain = check();
  assert.deepEqual(plain, [ASHEN.rising.everySec, ASHEN.fallen.share * 100, TIDE.everySec, THRONE.borrow.everySec, LANE.tileCost]);
  state.ascension = 9; // Quickening
  const quick = check();
  assert.ok(quick[0] < plain[0] && quick[2] < plain[2] && quick[3] < plain[3], quick.join(', '));
  ensureBoons2(state).owned.push('gravebreaker');
  ensureRelics(state).owned.push('sealOfMargrave', 'astrolabe');
  const held = check();
  assert.ok(held[0] > quick[0] && held[1] < quick[1] && held[4] < quick[4], held.join(', '));
});

const openPages = (state, asked) => codexData(state, asked).groups.flatMap((g) => g.topics).filter((t) => !t.locked).map((t) => t.id);

/** A realm that has met everything a continent has, hints seen or not. */
function metEverything(world, hints) {
  const s = createGame(world.seed ?? 7, world, 0);
  s.owner = world.regions.map(() => 0);
  if (hints) for (const id of ['M1', 'M3', 'F4', 'V1', 'P1', 'M4']) s.tutorial.seen[id] = true;
  Object.assign(s.stats, { battlesWon: 40, regionsConquered: 30 });
  s.upgrades = { rally: 3, firestorm: 2 };
  s.prosperity = world.regions.map(() => 2);
  s.works = { 3: { type: 'market', level: 1 } }; s.forts = { 3: { walls: 1 } }; s.militia = { 3: 2 };
  Object.assign(s.frontier.stats, { raids: 9, defensesWon: 7, defensesLost: 1 });
  s.metFactions = [2, 3, 4]; s.grudges[2] = { value: 20 };
  s.unrest.toasted = true; s.worldEvents.log.merchant = 2; s.bounties.unlocked = true;
  s.boons2.owned = ['hoard', 'tithe', 'phalanx'];
  s.renown.earned = 50;
  return s;
}

test('Codex: a page that was open stays open when a dynasty is founded (14 to 20 read "Not yet discovered" again, PLAN-PHASE17 17Z)', () => {
  const world = generateWorld(7);
  for (const hints of [true, false]) {
    const s = metEverything(world, hints);
    const before = openPages(s);
    assert.ok(before.length >= 30, `the realm has met everything (${before.length})`);
    const next = foundDynasty(s, 8, generateWorld(8, { dynasty: 2 }), world, {});
    assert.ok(next, 'founded');
    const after = openPages(next);
    assert.deepEqual(before.filter((id) => !after.includes(id)), [], `closed again (hints ${hints ? 'seen' : 'off'})`);
    // what a first continent does not have stays closed
    for (const id of ['quick', 'ashen', 'archipelago', 'seaKings', 'admiral', 'crownOfAges', 'ascension', 'reliquary']) assert.ok(!after.includes(id), `${id} is not met yet`);
  }
});

test('Codex: a rival that only some continents have stays known once its capital has fallen, in whatever dynasty', () => {
  const world = generateWorld(7);
  const s = createGame(7, world, 0);
  s.dynasty.level = 5;
  for (const [faction, pages] of [[ASHEN.factionId, ['ashen']], [SEA_FACTION, ['archipelago', 'seaLanes', 'seaKings']]]) {
    for (const id of pages) assert.ok(!openPages(s).includes(id), `${id}: never met`);
    recordDeed(s, `capital:${faction}`, 1); // what conquer() records when a rival's capital falls
    for (const id of pages) assert.ok(openPages(s).includes(id), `${id}: met in an earlier dynasty`);
  }
});

test('Codex: the Quick Conquest page opens with its Legacy, hints or no hints', () => {
  const world = generateWorld(7);
  const s = createGame(7, world, 0);
  s.dynasty.level = 2;
  assert.ok(!openPages(s).includes('quick'));
  ensureLegacy(s).points = 99;
  for (const id of ['oldRoads', 'masons', 'royalTreasury', 'quickConquest']) assert.ok(buyLegacy(s, id).ok, id);
  assert.ok(openPages(s).includes('quick'));
});

test('Codex: a panel\'s "?" always opens the page it names, and opens no other', () => {
  const s = createGame(7, generateWorld(7), 0);
  const plain = openPages(s);
  for (const id of new Set(Object.values(PANEL_TOPICS))) assert.deepEqual(openPages(s, id).filter((x) => !plain.includes(x)), plain.includes(id) ? [] : [id], id);
  assert.deepEqual(openPages(s, null), plain);
});

test('Codex challenges: as many scenarios pay no gold as the page says; new Boons and Prosperity with time do rest in a challenge (PLAN-PHASE17 17AF)', () => {
  const said = /(\d+) of them are pure battles: they pay no gold/.exec(topic('scenarios').lines.join(' '));
  const games = SCENARIO_IDS.map((id) => createChallengeGame('scenario', scenarioSpec(id), { nowMs: 0 }));
  assert.equal(Number(said?.[1]), games.filter(({ state }) => !paysGold(state)).length);
  assert.match(topic('daily').lines.join(' '), /rest in a challenge: the Bounty Board, events and Unrest, new Boons, Prosperity with time, and pay while you are away\./);
  for (const { state, world } of games) {
    assert.equal(boonsUnlocked(state), false);
    const own = world.regions.find((r) => state.owner[r.id] === 0);
    assert.equal(prosperityLevel(state, own.id, 1e12), 0);
  }
  // (the Bounty Board: app.bountyBoard.test.js; events, Unrest and the hours away are left out of a challenge's loop in main.js: tools/check.mjs --only=challenges)
});

test('Codex, The Chronicle: the page names both buttons as the Realm panel does, and "Watch your conquest" comes when it says (PLAN-PHASE20 20A)', () => {
  const page = topic('chronicle');
  for (const name of [CHRONICLE.replay.button, CHRONICLE.save.button]) assert.ok(page.lines.some((l) => l.includes(`“${name}”`)), `${name} is on the page`);
  const after = Number(/^after (\d+) conquests$/.exec(row('chronicle', CHRONICLE.replay.button))[1]);
  const world = generateWorld(5);
  const state = createGame(5, world, 0);
  assert.equal(page.seen(state), false, 'not before the first victory');
  for (let n = 1; n <= after; n += 1) {
    assert.equal(canReplay(state, world, n * 1000), false, `${n - 1} conquests are too few`);
    conquer(state, world, attackableFrontier(state, world)[0], n * 1000);
  }
  assert.equal(canReplay(state, world, 1e6), true, `${after} are enough`);
  assert.equal(row('chronicle', 'A year'), `${CHRONICLE.dayMs / 3600000} h`);
});
