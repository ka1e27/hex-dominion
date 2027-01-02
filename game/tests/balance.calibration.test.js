// The region card's odds (meta/cardOdds.js; PLAN-PHASE15 Honest labels, PLAN-PHASE24 24B): Army Power, Region Strength and what the place adds. Pure checks here; the
// audit against real fights is balance.audit.test.js (fast) and tools/labelAudit.mjs (full).
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../world/generate.js';
import { createGame } from '../meta/state.js';
import { difficulty, frontier, winChance, armyParts, regionParts, playerBattleStats, enemyBattleStats, isPeak } from '../meta/progression.js';
import { cardOf, armyPower, regionStrength, placeFactor, generalCredit } from '../meta/cardOdds.js';
import { DIFFICULTY, ECONOMY } from '../config/meta.js';
import { POWERS } from '../config/battle.js';
import { GENERALS } from '../config/generals.js';
import { BOON_LIST } from '../config/boons.js';
import { RELIC_LIST } from '../config/relics.js';
import { REGION_TYPES, TWISTS } from '../config/features.js';
import { createChallengeGame } from '../meta/challenges.js';
import { addMercenary, recruitChampion } from '../meta/generalsState.js';
import { dailySpec } from '../meta/daily.js';
import { createRng } from '../core/rng.js';
import { CARD, fitCard, logLoss, ratioOf } from '../../tools/labelFit.mjs';

const CARDS = [['rivals', DIFFICULTY.rivals], ['the Free Folk', DIFFICULTY.freeFolk]];
const PERSONALITIES = ['passive', 'aggressive', 'defensive', 'swarm', 'undying', 'raider', 'usurper'];
const CTXS = [];
for (let d = 1; d <= 9; d++) {
  for (const personality of [...PERSONALITIES, 'unknown']) {
    for (const twist of [null, 'night', 'blizzard', 'flooded', 'holy', 'siege', 'raid']) {
      CTXS.push({ dynasty: d, personality, twist, type: [null, 'goldmine', 'monastery', 'bandit', 'ruins', 'dragon'][d % 6], capital: twist === 'siege', throne: d === 8 && personality === 'usurper', tier: d % 9, challenge: d === 1 && twist === 'night' });
    }
  }
}
const SOME = { camp: 40, support: 12, makes: 1.2, sites: 3, atk: 1.4, def: 1.5, growth: 1.6, powers: { rally: 3, firestorm: 4, bulwark: 3, march: 2, levy: 3 }, boons: [], general: null };
const FOE = { whole: 600 }; // what stands in the region

test('every number of the card is positive and finite, and named after something the game has', () => {
  const good = (v, what) => assert.ok((v > 0 || what === 'freeFolk.army.volley') && Number.isFinite(v), `${what}: ${v}`); // nobody comes to be shot at there
  const walk = (x, path) => { for (const [k, v] of Object.entries(x)) if (typeof v === 'object') walk(v, [...path, k]); else good(v, [...path, k].join('.')); };
  walk(CARD, []);
  const charms = new Set([...BOON_LIST, ...RELIC_LIST].map((b) => b.id));
  for (const [whose, { army, place, generals }] of CARDS) {
    assert.ok(place.dynasty.length >= 7, whose);
    for (const id of Object.keys(place.twist)) assert.ok(TWISTS.includes(id), `${id} is a real twist`);
    for (const id of Object.keys(place.type)) assert.ok(REGION_TYPES.includes(id), `${id} is a real type`);
    for (const id of Object.keys(place.personality)) assert.ok(PERSONALITIES.includes(id), `${id} is a real personality`);
    for (const id of Object.keys(army.boons)) assert.ok(charms.has(id), `${id} is a Boon or a Relic`);
    for (const [kind, line] of Object.entries(generals)) assert.ok(GENERALS.kinds[kind] && line.length === 2 && line[0] >= 1 && line[1] >= line[0], `${kind}: a General is worth no less than nobody, and training no less than none`);
  }
  assert.deepEqual(Object.keys(DIFFICULTY.rivals.generals).sort(), Object.keys(GENERALS.kinds).sort(), 'against a rival every kind of General has its credit');
  for (const p of PERSONALITIES) assert.equal(cardOf(p), p === 'passive' ? DIFFICULTY.freeFolk : DIFFICULTY.rivals);
});

for (const [whose, CARD1] of CARDS) test(`Army Power is the troops an army brings and makes x attack x defence: every part raises it, in the measure it is there (${whose})`, () => {
  const ARMY = CARD1.army;
  const free = CARD1 === DIFFICULTY.freeFolk;
  const at = (more, army = ARMY, foe = FOE) => armyPower({ ...SOME, ...more }, foe, { ...CARD1, army });
  const plain = { ...ARMY, scale: 1, makeSec: 100, levy: 0, firestorm: 0, bulwark: 0, volley: 0, field: 0, boons: {} };
  const near = (a, b, what) => assert.ok(Math.abs(a / b - 1) < 1e-9, `${what}: ${a} against ${b}`);
  near(at({}, plain), (40 + 12 + 100 * 1.6 * (0.8 + 1.2)) * 1.4 * 1.5, 'the camp makes 0.8 a second, the border what it makes, both faster by the growth');
  near(at({ campGrowth: 1.5 }, plain), (52 + 100 * 1.6 * (0.8 * 1.5 + 1.2)) * 2.1, 'a camp that fills faster');
  near(at({ powers: { levy: 1 } }, { ...plain, levy: 1, levyCamp: 2 }), (52 + 100 * (1.6 * 2 + (5 * POWERS.levy.troops) / POWERS.levy.cooldown)) * 2.1, 'Levy I: its troops in each of three settlements, and twice as many in the camp, each time it is cast');
  // Firestorm I kills 10 in each settlement it falls on; of about 10 that stand there, half of that
  const burns = (whole) => at({ powers: { firestorm: 1 } }, { ...plain, firestorm: 1, fireCap: 0.1 }, { whole }) / 2.1 - 52 - 100 * 1.6 * 2;
  near(burns(1e12), (100 * POWERS.firestorm.damage) / POWERS.firestorm.cooldown, 'Firestorm I where they are many');
  near(burns(10 * POWERS.firestorm.damage), (50 * POWERS.firestorm.damage) / POWERS.firestorm.cooldown, 'where as many stand as it burns: half of it');
  assert.ok(Math.abs(burns(0)) < 1e-9, 'where nobody stands: nothing');
  near(at({ atk: 2.8 }), 2 * at({}), 'twice the attack');
  near(at({ def: 3 }), 2 * at({}), 'twice the defence');
  const base = at({});
  for (const [what, more] of Object.entries({ camp: { camp: 41 }, support: { support: 13 }, makes: { makes: 1.3 }, growth: { growth: 1.7 }, volley: { volley: 1 }, campGrowth: { campGrowth: 1.1 }, field: { field: 1.25 }, cooldown: { cooldown: 0.9 }, sites: { sites: 4 } })) assert.ok(what === 'volley' && free ? at(more) === base : at(more) > base, what);
  const withPower = (id, level) => at({ powers: { ...SOME.powers, [id]: level } });
  for (const [id, last] of [['firestorm', 30], ['levy', 30], ['bulwark', 11]]) for (let level = 0; level < last; level++) assert.ok(withPower(id, level + 1) > withPower(id, level), `${id} ${level + 1}`);
  assert.equal(withPower('bulwark', 30), withPower('bulwark', 12), 'a shield that always stands counts once');
  for (const id of ['rally', 'march']) assert.equal(at({ powers: { ...SOME.powers, [id]: 20 } }), base, `${id} wins no fight the army would have lost`);
  assert.equal(at({ blocked: true }), at({ powers: {} }), 'where no powers are allowed they count for nothing');
  for (const [id, x] of Object.entries(ARMY.boons)) near(at({ boons: [id, 'hoard'] }), base * x, id);
});

for (const [whose, card] of CARDS) test(`what the camp starts with counts for little beside what an army makes, so Recruitment is worth more than Muster (24A; ${whose})`, () => {
  const at = (more) => armyPower({ ...SOME, powers: {}, ...more }, FOE, card);
  assert.ok(at({ camp: 44 }) / at({}) < 1.02, 'a tenth more troops at the start');
  assert.ok(at({ growth: 1.76 }) / at({}) > 1.07, 'a tenth more made');
});

test('a General is credited for its kind and level; the Militia Captain and a kind nobody knows for nothing', () => {
  for (const [, card] of CARDS) {
    for (const [kind, [first, last]] of Object.entries(card.generals)) {
      assert.ok(Math.abs(generalCredit({ kind, level: 1 }, card) - first) < 1e-12 && Math.abs(generalCredit({ kind, level: GENERALS.maxLevel }, card) - last) < 1e-12);
      for (let l = 1; l < GENERALS.maxLevel; l++) assert.ok(generalCredit({ kind, level: l + 1 }, card) >= generalCredit({ kind, level: l }, card));
    }
    assert.equal(generalCredit(null, card), 1);
    assert.equal(generalCredit({ kind: 'nobody', level: 3 }, card), 1);
  }
  // 25F: who knows the rival is worth more there, each by as much as was measured; against the Fallen nobody is worth what the Gravewarden is
  const own = (kind) => generalCredit({ kind, level: 5, knows: true }, DIFFICULTY.rivals) / generalCredit({ kind, level: 5 }, DIFFICULTY.rivals);
  for (const kind of ['crimson', 'violet', 'amber', 'admiral']) assert.ok(own(kind) > 1.2 && own(kind) < 1.6 && own('gravewarden') > 1.3 * own(kind), kind);
  assert.equal(own('marshal'), 1);
  const world = generateWorld(3);
  const state = createGame(3, world, 0);
  const free = world.regions.find((r) => r.faction === 1 && r.tier > 0).id;
  const rival = world.regions.find((r) => r.faction > 1).id;
  const merc = addMercenary(state);
  merc.level = 4;
  const champion = recruitChampion(state, 2);
  const marshal = state.generals.roster.find((g) => g.kind === 'marshal');
  for (const [id, card] of [[free, DIFFICULTY.freeFolk], [rival, DIFFICULTY.rivals]]) {
    const alone = difficulty(state, world, id);
    for (const g of [marshal, merc, champion]) {
      const led = difficulty(state, world, id, { commander: g.id });
      const knows = id === rival && g === champion && world.regions[rival].faction === 2;
      assert.ok(Math.abs(led.power / alone.power - generalCredit({ ...g, knows }, card)) < 1e-9 && led.strength === alone.strength, g.kind);
    }
  }
  // 24E: the Free Folk never come for you, so a defensive General wins nothing there and the Champion the most; against a rival the Marshal is worth their place
  assert.equal(generalCredit({ kind: 'marshal', level: 10 }, DIFFICULTY.freeFolk), 1);
  assert.equal(generalCredit({ kind: 'gravewarden', level: 10 }, DIFFICULTY.freeFolk), 1);
  for (const kind of Object.keys(DIFFICULTY.freeFolk.generals)) assert.ok(generalCredit({ kind, level: 1 }, DIFFICULTY.freeFolk) <= generalCredit({ kind: 'crimson', level: 1 }, DIFFICULTY.freeFolk), kind);
  assert.ok(generalCredit({ kind: 'marshal', level: 1 }, DIFFICULTY.rivals) > 1.1);
});

for (const [whose, card] of CARDS) test(`Region Strength: how good its troops are counts for more than how many they are, and Sabotage counts for what it wins (24B, 25F; ${whose})`, () => {
  const { region: REGION } = card;
  const at = (more) => regionStrength({ start: 300, makes: 2, unit: 2, ...more }, card);
  assert.ok(REGION.unit > 1.4 * REGION.troops);
  assert.ok(Math.abs(at({ unit: 4 }) / at({}) - 2 ** REGION.unit) < 1e-9);
  assert.ok(Math.abs(at({ start: 210, makes: 1.4 }) / at({}) - 0.7 ** REGION.troops) < 1e-9, 'three tenths fewer');
  // measured (PLAN-PHASE25 25F), fights the untouched region's card calls even, left alone / sabotaged twice: a rival's won 59 / 71 %, the Free Folk's 52 / 87 %
  const spoilt = at({ start: 210, whole: 300 }) / at({ whole: 300 });
  const fair = ECONOMY.difficultyLabels[1].min;
  const gain = winChance(fair / spoilt) - winChance(fair);
  assert.ok(card === DIFFICULTY.freeFolk ? gain > 0.2 && gain < 0.35 : gain > 0.06 && gain < 0.18, `${gain}`);
  assert.equal(regionStrength({ start: 300, makes: 2, unit: 2 }, card), at({ whole: 300 }), 'whole: nothing was thinned');
});

for (const [whose, card] of CARDS) test(`placeFactor: every number moves the card of some region, a region beyond the last ring measured reads as that one, and with all of them at 1 it is 1 (${whose})`, () => {
  const PLACE = card.place;
  const mine = CTXS.filter((ctx) => cardOf(ctx.personality) === card);
  const read = (place) => mine.map((ctx) => placeFactor(ctx, { ...card, place }));
  const before = read(PLACE);
  const ones = structuredClone(PLACE);
  const walk = (x, path, one) => {
    for (const [k, v] of Object.entries(x)) {
      if (k === 'lastTier') continue;
      if (typeof v === 'object') { walk(v, [...path, k], one[k]); continue; }
      const cfg = structuredClone(PLACE);
      path.reduce((y, i) => y[i], cfg)[k] = v * 1.5;
      assert.ok(read(cfg).some((q, i) => Math.abs(q / before[i] - 1) > 0.01), `${[...path, k].join('.')} is read by nothing`);
      one[k] = 1;
    }
  };
  walk(PLACE, [], ones);
  assert.ok(read(ones).every((f) => f === 1));
  for (const ctx of mine) assert.equal(placeFactor({ ...ctx, tier: 9 }), placeFactor({ ...ctx, tier: PLACE.lastTier }));
});

// What the fights said, each as strong as both armies alone would tell (PLAN-PHASE24: 293,588 of them in 94 worlds)
test('placeFactor: what real fights were won more or less often than the armies say', () => {
  const at = (ctx) => placeFactor({ dynasty: 4, personality: 'aggressive', twist: null, type: null, capital: false, throne: false, tier: 4, ...ctx });
  const x = (ctx, than = {}) => at({ ...than, ...ctx }) / at(than);
  const free = { personality: 'passive', tier: 2 };
  assert.ok(x({ type: 'ruins' }) < 0.85 && x({ type: 'ruins' }, free) < 0.6, 'an Ancient Tower shoots many small squads to pieces');
  assert.ok(x({ twist: 'raid' }, free) > 1.4 && x({ twist: 'holy' }, free) > 1.4, 'the Free Folk never come to take a Shrine back');
  for (const personality of ['aggressive', 'defensive', 'swarm', 'undying', 'raider', 'usurper']) assert.ok(Math.abs(x({ twist: 'raid' }, { personality }) - 1) < 0.15, `${personality}: a rival does`);
  assert.ok(x({ capital: true }) > 1 && x({ capital: true }, { personality: 'undying' }) < 0.6, 'capitals are a little easier than they look, the Barrow Keep with its Risings is not');
  assert.ok(x({ throne: true }, { personality: 'usurper', dynasty: 7 }) < 0.6, 'nor the Throne');
  assert.ok(x({ challenge: true }, { dynasty: 1 }) > 1.2, "a challenge's continent");
});

test('difficulty(): power, strength, label, chance and surrender are one and the same ratio, of the region and the army the card is for', () => {
  const n = { plain: 0, capital: 0, throne: 0, holy: 0, raid: 0, blizzard: 0, bandit: 0, dragon: 0, ruins: 0 }; // each kind the card has a number for
  const kind = (r) => (r.throne ? 'throne' : r.isCapital ? 'capital' : r.twist in n ? r.twist : r.type in n ? r.type : 'plain');
  const worlds = [[1, 1], [2, 1], [3, 4], [5, 3, { archipelago: true }], [4, 7, { crownOfAges: true }]];
  let yields = 0;
  for (const [seed, level, opts] of worlds) {
    const world = generateWorld(seed, { dynasty: level, ...opts });
    const state = createGame(seed, world, 0);
    state.stats.battlesWon = 1;
    state.dynasty.level = level;
    for (const steel of [0, 8, 20, 45]) {
      state.upgrades = { ...state.upgrades, steel, armour: steel, recruitment: steel, levy: steel };
      const near = new Set(frontier(state, world));
      for (const region of world.regions.filter((r) => near.has(r.id) || (r.faction > 0 && kind(r) !== 'plain'))) {
        const d = difficulty(state, world, region.id);
        const enemy = enemyBattleStats(world, state, region.id);
        const ctx = { dynasty: level, personality: world.factions[region.faction].personality, twist: region.twist || null, type: region.type || null, capital: !!region.isCapital, throne: !!region.throne, tier: region.tier };
        const card = cardOf(ctx.personality);
        const foe = regionParts(world, region, enemy);
        const want = (armyPower(armyParts(state, world, region, playerBattleStats(state, world, region.id)), foe, card) / regionStrength(foe, card)) * placeFactor(ctx);
        assert.ok(Math.abs(d.ratio / want - 1) < 1e-9, `region ${region.id} of world ${seed}: ${JSON.stringify(ctx)}`);
        assert.ok(Math.abs(d.power / d.strength / d.ratio - 1) < 1e-9, 'the bars agree with the label');
        assert.equal(d.winChance, winChance(d.ratio));
        assert.equal(d.label, ECONOMY.difficultyLabels.find((l) => d.ratio >= l.min).label);
        assert.equal(d.surrender, !isPeak(region) && d.ratio >= (ctx.personality === 'passive' ? ECONOMY.surrenderRatioFreeFolk : ECONOMY.surrenderRatio)); // (no capital, no Bandit Hold, no Dragon: 24J)
        if (d.surrender) yields += 1;
        n[kind(region)] += 1;
      }
    }
  }
  assert.ok(Math.min(...Object.values(n)) >= 4 && n.plain >= 30, JSON.stringify(n));
  assert.ok(yields > 20, `${yields} surrenders`);
});

test('a Sabotage takes from the region, not from what your own army reads (Firestorm burns no more than stands there)', () => {
  const world = generateWorld(3);
  const state = createGame(3, world, 0);
  state.upgrades = { ...state.upgrades, firestorm: 12 };
  for (const id of frontier(state, world)) {
    const [before, after] = [0, 2].map((sabotage) => difficulty({ ...state, intel: { ...state.intel, [id]: { scouted: true, sabotage } } }, world, id));
    assert.ok(Math.abs(after.power / before.power - 1) < 1e-9 && after.strength < 0.95 * before.strength, `${before.power} ${after.power}, ${before.strength} ${after.strength}`);
    state.unrest = { idleSec: 0, target: null, thin: { [id]: 0.3 }, toasted: true };
    const thinned = difficulty(state, world, id);
    assert.ok(Math.abs(thinned.power / before.power - 1) < 1e-9 && thinned.strength < 0.95 * before.strength, 'nor does Unrest');
    state.unrest.thin = {};
  }
});

test('difficulty(): a challenge continent, whose ladder is short, has its own factor', () => {
  const { state, world } = createChallengeGame('daily', dailySpec(20261007));
  const ids = frontier(state, world);
  assert.ok(ids.length > 0);
  for (const id of ids) {
    const card = cardOf(world.factions[world.regions[id].faction].personality);
    const realm = { ...world, ladderSpan: undefined };
    const ladder = (w) => { const r = world.regions[id]; return regionStrength(regionParts(w, r, enemyBattleStats(w, state, id)), card); };
    assert.ok(Math.abs(difficulty(state, realm, id).strength / difficulty(state, world, id).strength / (ladder(realm) / ladder(world)) / card.place.challenge - 1) < 1e-9);
  }
});

test('tools/labelFit.mjs finds the numbers that made the fights', () => {
  const truth = structuredClone(CARD);
  const [rival, folk] = [truth.rivals, truth.freeFolk];
  rival.army.levy = 0.9; rival.army.firestorm = 1.2; rival.army.fireCap = 0.05; rival.region.troops = 0.6; rival.region.unit = 1.3; rival.place.dynasty[2] = 0.7; rival.place.personality.swarm = 0.6; rival.place.type.bandit = 0.7;
  rival.place.tier[4] = 1.5; rival.place.twist.holy = 0.6;
  folk.region.unit = 1.5; folk.place.type.ruins = 0.9; folk.place.twist.holy = 0.9;
  const rng = createRng(17);
  const unit = (d) => 1 + 0.8 * d * rng.next();
  const rows = Array.from({ length: 9000 }, () => {
    const d = rng.pick([2, 3, 3, 4]);
    const r = {
      d, personality: rng.pick(['passive', 'passive', 'aggressive', 'swarm', 'swarm']), twist: rng.pick([null, null, 'holy']), type: rng.pick([null, 'bandit', 'ruins']), capital: false, throne: false, tier: rng.pick([2, 3, 4, 4]),
      army: { camp: 30 + 60 * rng.next(), support: 12 * rng.next(), makes: 2 * rng.next(), sites: rng.int(0, 4), atk: unit(1), def: unit(1), growth: unit(1), powers: { levy: rng.int(0, 12), firestorm: rng.int(0, 12), bulwark: rng.int(0, 12) }, blocked: false, volley: 0, campGrowth: 1, field: 1, cooldown: 1, boons: [], general: rng.chance(0.5) ? { kind: 'crimson', level: rng.int(1, 10) } : null },
      foe: { start: 300 * 12 ** rng.next(), makes: 4 * rng.next(), unit: unit(2) },
    };
    // as strong as it takes for an open fight
    r.foe.unit *= (ratioOf(r, truth) / (0.5 * 5 ** rng.next())) ** (1 / cardOf(r.personality, truth).region.unit);
    return { ...r, won: rng.chance(winChance(ratioOf(r, truth))) };
  });
  const { card } = fitCard(rows);
  assert.ok(logLoss(rows, card) < logLoss(rows, CARD) - 0.01, 'the fit reads these fights better than the config');
  const near = (got, want, what, by = 0.15) => assert.ok(Math.abs(got / want - 1) < by, `${what}: ${got.toFixed(3)}, made with ${want}`);
  const [a, b] = [card.rivals, card.freeFolk];
  near(a.region.troops, 0.6, 'troops'); near(a.region.unit, 1.3, 'unit'); near(a.army.levy, 0.9, 'levy', 0.35); near(a.army.firestorm, 1.2, 'firestorm', 0.35); near(a.army.fireCap, 0.05, 'what it can burn', 0.6);
  near(a.place.personality.swarm, 0.6, 'swarm'); near(a.place.type.bandit, 0.7, 'bandit'); near(a.place.tier[4], 1.5, 'tier 4'); near(a.place.twist.holy, 0.6, 'holy');
  near(b.region.unit, 1.5, "the Free Folk's unit"); near(b.place.type.ruins, 0.9, "the Free Folk's ruins"); near(b.place.twist.holy, 0.9, "the Free Folk's Shrine");
  near(a.place.throne, CARD.rivals.place.throne, 'a number none of the fights has keeps its value', 1e-9);
  assert.deepEqual([a.generals, b.generals], [CARD.rivals.generals, CARD.freeFolk.generals], 'what a General is worth is measured apart (tools/generalsWorth.mjs)');
});
