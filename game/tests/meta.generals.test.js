// Generals (DESIGN §10.8, §10.11): the roster (Marshal, champions on toppled capitals, mercenaries), XP and levels, skill picks,
// wounds, assignment, passives folded into the battle's stats, persistence across dynasties, panel data and sanitising.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../world/generate.js';
import { createGame } from '../meta/state.js';
import { playerBattleStats, conquer, foundDynasty, difficulty, conquestBounty, sendCommander } from '../meta/progression.js';
import { hasSeafront } from '../world/archipelago.js';
import {
  ensureGenerals, generalById, recruitChampion, addXp, xpToNext, pendingPicks, pickSkill, nextPickOptions, skillIds, clearSkills,
  isWounded, commanderEffects, commanderStyle, abilityOf, passiveOf, sanitizeGenerals, freeGenerals, bestFreeGeneral,
  nearestFreeGeneral, assign, settleCommander, generalsPanelData, busyGeneralIds, addMercenary, skillText, calledName, knowsText, knowsThemText, recordGeneralLevels,
} from '../meta/generals.js';
import { GENERALS, CHAMPION_OF_FACTION } from '../config/generals.js';
import { renownPoints, ensureRenown } from '../meta/renownState.js';
import { train } from '../meta/renown.js';
import { RENOWN } from '../config/renown.js';
import { stewardStyle } from '../battle/steward.js';

const world = generateWorld(5);
const fresh = (seed = 5) => {
  const s = createGame(seed, world, 0);
  ensureGenerals(s);
  return s;
};

test('roster: the Marshal from the start with a seeded name; deterministic per seed', () => {
  const a = fresh();
  const b = fresh();
  assert.equal(a.generals.roster.length, 1);
  const m = a.generals.roster[0];
  assert.equal(m.id, 'marshal');
  assert.equal(m.kind, 'marshal');
  assert.equal(m.style, 'stalwart');
  assert.equal(m.level, 1);
  assert.ok(m.name.startsWith('Marshal '));
  assert.equal(b.generals.roster[0].name, m.name);
  assert.ok(GENERALS.names.marshal.some((n) => m.name.endsWith(n)));
});

test('the one word a General goes by is a name, their own and nobody else\'s (the list of battles said "Red", "Grass" or "Hired")', () => {
  const all = Object.entries(GENERALS.names).flatMap(([kind, names]) => names.map((n) => (kind === 'marshal' ? `Marshal ${n}` : n)));
  const called = all.map(calledName);
  assert.deepEqual(['Marshal Osric', 'Sister Veyl', 'Varra the Red', 'Bator of the Long Grass', 'Dace the Hired', 'Old Tallow', 'Kael Crimsonhelm'].map(calledName),
    ['Osric', 'Veyl', 'Varra', 'Bator', 'Dace', 'Tallow', 'Kael']);
  all.forEach((name, i) => {
    assert.ok(name.split(' ').includes(called[i]) && /^[A-Z][a-z]+$/.test(called[i]), `${name}: "${called[i]}"`);
    assert.ok(!GENERALS.honorifics.includes(called[i]) && called[i].length <= 8, `${name}: "${called[i]}" is a name, and short enough for a phone`); // "Captain" and "Keelhook" are the longest in the list
  });
  assert.equal(new Set(called).size, called.length, 'no two Generals go by the same name');
});

test('champions join when their faction\'s capital falls, once ever; capitals pay Renown; Free Folk have none', () => {
  const s = fresh();
  const cap = world.regions.find((r) => r.isCapital && CHAMPION_OF_FACTION[r.faction]);
  for (const r of world.regions) if (r.neighbors.includes(cap.id)) s.owner[r.id] = 0;
  const before = renownPoints(s);
  const res = conquer(s, world, cap.id, 1000);
  assert.equal(res.recruited, `champion:${cap.faction}`);
  assert.equal(renownPoints(s) - before, RENOWN.earn.capital);
  const g = generalById(s, res.recruited);
  assert.equal(g.kind, CHAMPION_OF_FACTION[cap.faction]);
  assert.equal(g.style, GENERALS.kinds[g.kind].style);
  assert.equal(recruitChampion(s, cap.faction), null, 'once');
  assert.equal(recruitChampion(s, 1), null, 'Free Folk have no champion');
});

test('XP and levels: 100 a win, 80 a defense won, 40 a loss; xp to next = xpPerLevel x level; capped at 10', () => {
  const g = fresh().generals.roster[0];
  const per = GENERALS.xpPerLevel;
  assert.deepEqual(addXp(g, 'win'), { xp: 100, levels: 0, level: 1 });
  addXp(g, 'defenseWon');
  addXp(g, 'loss');
  assert.equal(g.xp, 220);
  addXp(g, 'loss');
  assert.equal(g.level, 2);
  assert.equal(g.xp, 260 - per);
  assert.equal(xpToNext(2), 2 * per);
  for (let i = 0; i < 300; i++) addXp(g, 'win');
  assert.equal(g.level, GENERALS.maxLevel);
  assert.equal(g.xp, 0);
  assert.equal(xpToNext(10), Infinity);
});

test('skills: a 1-of-2 pick at levels 2/4/6/8/10, permanent until a respec', () => {
  const g = fresh().generals.roster[0];
  assert.equal(pendingPicks(g), 0);
  assert.equal(pickSkill(g, 0), false);
  g.level = 4;
  assert.equal(pendingPicks(g), 2);
  assert.deepEqual(nextPickOptions(g), GENERALS.kinds.marshal.skills[0]);
  assert.ok(pickSkill(g, 1));
  assert.ok(pickSkill(g, 0));
  assert.equal(pickSkill(g, 0), false, 'no pick owed');
  assert.deepEqual(skillIds(g), [GENERALS.kinds.marshal.skills[0][1], GENERALS.kinds.marshal.skills[1][0]]);
  assert.equal(pickSkill({ ...g, level: 6, skills: [...g.skills] }, 2), false, 'only 0 or 1');
  clearSkills(g);
  assert.equal(pendingPicks(g), 2);
  assert.ok(skillText('wallLong').includes(String(GENERALS.skillValues.wallLong)));
});

test('passives scale with level and skills; abilities fold in their skills', () => {
  const g = fresh().generals.roster[0];
  assert.ok(Math.abs(passiveOf(g).value - 0.15) < 1e-12);
  g.level = 10;
  assert.ok(Math.abs(passiveOf(g).value - 0.15 * (1 + 9 * GENERALS.passivePerLevel)) < 1e-12);
  g.skills = [0, 0];
  assert.equal(abilityOf(g).duration, GENERALS.abilities.shieldWall.duration + GENERALS.skillValues.wallLong);
  assert.ok(Math.abs(passiveOf(g).value - (0.15 * (1 + 9 * GENERALS.passivePerLevel) + GENERALS.skillValues.passivePlus)) < 1e-12);
  assert.deepEqual(commanderEffects(null), { garrisonMult: 1, attackMult: 1, seaGrowthMult: 1, growthMult: 1, cooldownMult: 1, speedMult: 1, campTroopsMult: 1, reclaim: 0, ability: null }); // reclaim: the Gravewarden's passive (PLAN-PHASE6)
  assert.deepEqual(commanderStyle(g), { style: 'stalwart', level: 10, skills: skillIds(g) });
  assert.equal(commanderStyle(null), null);
});

test('playerBattleStats folds the commander in; the old signature is unchanged', () => {
  const s = fresh();
  const target = world.regions.find((r) => r.tier === 1).id;
  const plain = playerBattleStats(s, world, target);
  assert.equal(plain.garrisonMult, 1);
  assert.equal(plain.ability, null);
  assert.equal(plain.commander, null);
  const m = playerBattleStats(s, world, target, { commander: 'marshal' });
  assert.ok(Math.abs(m.garrisonMult - 1.15) < 1e-12);
  assert.equal(m.ability.id, 'shieldWall');
  assert.equal(m.commander, 'marshal');
  assert.equal(m.atk, plain.atk);
  const amber = recruitChampion(s, 4);
  const a = playerBattleStats(s, world, target, { commander: amber.id });
  assert.ok(Math.abs(a.speed - plain.speed * 1.2) < 1e-12, 'the Outrider +20% march speed');
  const violet = recruitChampion(s, 3);
  assert.ok(Math.abs(playerBattleStats(s, world, target, { commander: violet }).cooldownMult - plain.cooldownMult * 0.8) < 1e-12);
  const merc = addMercenary(s);
  assert.equal(merc.kind, 'mercenary');
  assert.ok(GENERALS.mercenaryPassives.some((p) => p.stat === merc.passive.stat));
  assert.equal(playerBattleStats(s, world, target, { commander: merc.id }).ability.id, 'bonus');
});

test('wounds: a loss wounds for 10 min; wounded or busy Generals are not free; assignment helpers', () => {
  const s = fresh();
  recruitChampion(s, 2);
  const run = { kind: 'attack', regionId: 3, commander: 'marshal', battle: { result: null } };
  s.battles = [run];
  assert.deepEqual([...busyGeneralIds(s)], ['marshal']);
  assert.deepEqual(freeGenerals(s, 0).map((g) => g.id), ['champion:2']);
  const out = settleCommander(s, { ...run, battle: { result: 'lose' } }, 'lose', 1000);
  assert.equal(out.xp, 40);
  assert.equal(out.wounded, true);
  const m = generalById(s, 'marshal');
  assert.ok(isWounded(m, 1000 + GENERALS.woundMs - 1));
  assert.ok(!isWounded(m, 1000 + GENERALS.woundMs));
  assert.equal(m.regionId, 3);
  s.battles = [];
  assert.deepEqual(freeGenerals(s, 2000).map((g) => g.id), ['champion:2'], 'the wounded Marshal is not free');
  assert.equal(settleCommander(s, { kind: 'attack', commander: null }, 'win', 0), null, 'the Militia Captain earns nothing');
  const def = settleCommander(s, { kind: 'defense', regionId: 2, commander: 'champion:2' }, 'win', 0);
  assert.equal(def.xp, 80);
  // best and nearest
  m.woundedUntil = null;
  const far = world.regions.reduce((a, b) => (b.tier > a.tier ? b : a)).id;
  generalById(s, 'champion:2').regionId = far;
  m.regionId = world.startRegion;
  assert.equal(nearestFreeGeneral(s, world, far, 0).id, 'champion:2');
  assert.equal(nearestFreeGeneral(s, world, world.startRegion, 0).id, 'marshal');
  const r2 = assign({ commander: null }, 'marshal');
  assert.equal(r2.commander, 'marshal');
  assert.equal(assign(r2, null).commander, null);
});

test('the recommended General is the one whose card reads best, for every pair of kinds and levels (PLAN-PHASE24 24E)', () => {
  const s = fresh();
  const coast = world.regions.find((r) => r.tier > 0 && hasSeafront(world, r.id)).id;
  const inland = world.regions.find((r) => r.tier > 0 && !hasSeafront(world, r.id)).id;
  const kinds = Object.keys(GENERALS.kinds);
  const general = (kind, level, k) => ({ id: kind === 'marshal' ? 'marshal' : `champion:${k}`, kind, name: kind, style: 'bold', level, xp: 0, skills: [], woundedUntil: null, regionId: null, passive: GENERALS.mercenaryPassives[0] });
  let pairs = 0;
  for (const region of [coast, inland]) {
    for (const a of kinds) for (const b of kinds) for (const [la, lb] of [[1, 1], [1, 10], [4, 7], [10, 2]]) {
      if (a === b) continue;
      const two = [general(a, la, 2), general(b, lb, 3)];
      s.generals.roster = a === 'marshal' || b === 'marshal' ? two : [{ ...general('marshal', 10), woundedUntil: 1e15 }, ...two]; // (there is always one)
      const best = bestFreeGeneral(s, world, region, 0);
      const [x, y] = two.map((g) => difficulty(s, world, region, { commander: g }).ratio);
      const [mine, other] = best.kind === a ? [x, y] : [y, x];
      assert.ok(mine >= other * (1 - 1e-4), `${a} ${la} or ${b} ${lb} at ${region === coast ? 'the coast' : 'an inland region'}: ${best.kind} for ${mine}, not ${other}`);
      pairs += 1;
    }
  }
  assert.ok(pairs > 300);
  s.generals.roster = [general('marshal', 1, 2), { ...general('marshal', 3, 3), id: 'champion:3' }];
  assert.equal(bestFreeGeneral(s, world, inland, 0).level, 3, 'the higher level');
});

test('the Champion\'s attack counts in an attack only, the Outrider\'s growth everywhere, the Admiral\'s where the sea is; each keeps what else the army has', () => {
  const s = fresh();
  const coast = world.regions.find((r) => r.tier > 0 && hasSeafront(world, r.id)).id;
  const inland = world.regions.find((r) => r.tier > 0 && !hasSeafront(world, r.id)).id;
  const held = world.startRegion;
  const ratio = (kind, region) => {
    const g = { id: 'merc:1', kind, name: kind, style: 'bold', level: 1, xp: 0, skills: [], woundedUntil: null, regionId: null };
    const [plain, led] = [playerBattleStats(s, world, region), playerBattleStats(s, world, region, { commander: g })];
    return ['atk', 'def', 'growth', 'speed'].map((k) => Math.round((led[k] / plain[k] - 1) * 1000) / 1000);
  };
  const v = (kind) => GENERALS.kinds[kind].passive.value;
  assert.deepEqual([ratio('crimson', inland), ratio('crimson', held)], [[v('crimson'), 0, 0, 0], [0, 0, 0, 0]]);
  assert.deepEqual([ratio('amber', inland), ratio('amber', held)], [[0, 0, v('amber'), v('amber')], [0, 0, v('amber'), v('amber')]]);
  assert.deepEqual([ratio('admiral', coast), ratio('admiral', inland)], [[0, 0, v('admiral'), 0], [0, 0, 0, 0]]);
});

test('a General sent into a running battle brings the passive, and one called away takes it along: nothing else of the battle changes', () => {
  const s = fresh();
  const target = world.regions.find((r) => r.tier === 1).id;
  for (const [faction, key] of [[2, 'atk'], [4, 'growth']]) {
    const g = recruitChampion(s, faction);
    const won = 1.3; // what this army has against this enemy beyond its own (frontier.js againstRaiders)
    const player = playerBattleStats(s, world, target);
    const run = { kind: 'defense', regionId: target, commander: null, battle: { player: { ...player, atk: player.atk * won }, arena: {}, sites: [{ owner: 0, growth: 2 }, { owner: 2, growth: 2 }] } };
    const near = (a, b, what) => assert.ok(Math.abs(a / b - 1) < 1e-9, `${g.kind}, ${what}: ${a}, not ${b}`);
    const v = passiveOf(g).value;
    assign(run, g.id, s, world, playerBattleStats);
    near(run.battle.player.atk, player.atk * won * (key === 'atk' ? 1 + v : 1), 'attack');
    near(run.battle.player.growth, player.growth * (key === 'growth' ? 1 + v : 1), 'growth');
    near(run.battle.sites[0].growth, 2 * (key === 'growth' ? 1 + v : 1), 'what a settlement of yours makes');
    near(run.battle.sites[1].growth, 2, 'what one of theirs makes');
    assign(run, null, s, world, playerBattleStats);
    near(run.battle.player.atk, player.atk * won, 'attack, called away');
    near(run.battle.sites[0].growth, 2, 'growth, called away');
  }
});

test('a commander called away takes along just what the battle has of them, however much they have learnt since, and nothing where an older save gave them nothing', () => {
  for (const [faction, key] of [[2, 'atk'], [4, 'growth']]) {
    const s = fresh();
    const target = world.regions.find((r) => r.tier === 1).id;
    const g = recruitChampion(s, faction);
    const plain = playerBattleStats(s, world, target);
    const begun = (player) => ({ kind: 'attack', regionId: target, commander: g.id, battle: { player: structuredClone(player), arena: {}, sites: [{ owner: 0, growth: player.growth }] } });
    const near = (run, what) => { for (const [a, b] of [[run.battle.player.atk, plain.atk], [run.battle.player.growth, plain.growth], [run.battle.sites[0].growth, plain.growth]]) assert.ok(Math.abs(a / b - 1) < 1e-9, `${g.kind}, ${what}: ${a}, not ${b}`); };
    const run = begun(playerBattleStats(s, world, target, { commander: g }));
    assert.ok(run.battle.player[key] > plain[key] * 1.1, 'test setup: this General brings something');
    g.level = GENERALS.maxLevel; // (they learn with the best of the roster, in a battle too)
    assign(run, null, s, world, playerBattleStats);
    near(run, 'learnt meanwhile');
    assert.equal('led' in run.battle.player, false);
    // a battle begun in the version before: that General's part was not in its numbers
    const old = begun(plain);
    assign(old, null, s, world, playerBattleStats);
    near(old, 'from an older save');
    assign(old, g.id, s, world, playerBattleStats);
    assert.ok(Math.abs(old.battle.player[key] / plain[key] - 1 - passiveOf(g).value) < 1e-9, 'sent in again they bring it');
  }
});

test('the bounty goes by the easier hands: an attack handed to a General it is easier for pays as such, never the other way round', () => {
  const w = generateWorld(12);
  const s = createGame(12, w, 0);
  s.stats.battlesWon = 3;
  const label = (id, g) => difficulty(s, w, id, { commander: g }).label;
  let id = null;
  for (let n = 0; n < 60 && id == null; n++) {
    for (const u of ['steel', 'armour', 'recruitment']) s.upgrades[u] = n;
    id = w.regions.find((r) => s.owner[r.id] !== 0 && label(r.id, null) === 'Fair' && label(r.id, 'marshal') === 'Easy')?.id ?? null;
  }
  assert.ok(id != null, 'test setup: Fair under the Captain, Easy under the Marshal');
  const attack = (commander, more = {}) => ({ kind: 'attack', regionId: id, commander, labelAtAttack: label(id, commander), battle: { player: playerBattleStats(s, w, id, { commander }), arena: {}, sites: [] }, ...more });
  const handed = attack(null);
  assert.equal(handed.labelAtAttack, 'Fair');
  sendCommander(handed, 'marshal', s, w);
  assert.deepEqual([handed.commander, handed.labelAtAttack], ['marshal', 'Easy']);
  assert.ok(conquestBounty(s, w, id, 'Fair') > conquestBounty(s, w, id, handed.labelAtAttack) * 1.9, 'the pay of a Fair fight is twice that of an Easy one');
  sendCommander(handed, null, s, w);
  assert.equal(handed.labelAtAttack, 'Easy', 'and back again it stays so');
  const begun = attack('marshal');
  sendCommander(begun, null, s, w);
  assert.equal(begun.labelAtAttack, 'Easy', 'a worse commander makes no better pay');
  // what was bought since the battle began counts for nothing
  const later = attack(null);
  s.upgrades.steel += 200;
  assert.equal(label(id, null), 'Easy');
  sendCommander(later, 'marshal', s, w);
  assert.equal(later.labelAtAttack, 'Fair');
  const raid = { ...attack(null), kind: 'defense', labelAtAttack: undefined };
  sendCommander(raid, 'marshal', s, w);
  assert.deepEqual([raid.commander, raid.labelAtAttack], ['marshal', undefined], 'a defense has no such word');
});

test('assign re-folds a running battle\'s stats with the new commander, keeping a used ability used', () => {
  const s = fresh();
  const target = world.regions.find((r) => r.tier === 1).id;
  const run = { kind: 'attack', regionId: target, commander: null, battle: { player: playerBattleStats(s, world, target), arena: {}, abilityUsed: true } };
  assign(run, 'marshal', s, world, playerBattleStats);
  assert.ok(Math.abs(run.battle.player.garrisonMult - 1.15) < 1e-12);
  assert.equal(run.battle.player.ability.id, 'shieldWall');
  assert.equal(run.battle.abilityUsed, true);
});

test('assign mid-battle re-folds the Admiral\'s lane passives and a mercenary\'s camp passive, both ways (PLAN-PHASE17 17I)', () => {
  const s = fresh();
  const target = world.regions.find((r) => r.tier === 1).id;
  const sea = Number(Object.keys(CHAMPION_OF_FACTION).find((f) => CHAMPION_OF_FACTION[f] === 'admiral'));
  const admiral = recruitChampion(s, sea);
  admiral.level = 10;
  admiral.skills = [0, 0, 1, 0, 0]; // the laneFast pick (as in phase12.battle.test.js)
  const fx = commanderEffects(admiral);
  assert.ok(fx.laneShield === true && fx.laneSpeedMult > 1, 'test setup: an Admiral who shields and speeds the lane squads');
  const run = { kind: 'attack', regionId: target, commander: null, battle: { player: playerBattleStats(s, world, target), arena: {} } };
  assert.equal('laneShield' in run.battle.player, false);
  assign(run, admiral.id, s, world, playerBattleStats);
  assert.equal(run.battle.player.laneShield, true, 'the Admiral sent in shields the lane squads (battle/boons.js reads battle.player.laneShield)');
  assert.equal(run.battle.player.laneSpeedMult, fx.laneSpeedMult, 'and speeds them');
  assign(run, 'marshal', s, world, playerBattleStats);
  assert.equal('laneShield' in run.battle.player, false, 'called away, the shield goes with them');
  assert.equal('laneSpeedMult' in run.battle.player, false);
  let merc = null;
  for (let i = 0; i < 12 && !(merc && passiveOf(merc).stat === 'campTroops'); i++) merc = addMercenary(s);
  assert.equal(passiveOf(merc).stat, 'campTroops', 'test setup: a mercenary with the camp passive');
  const plain = run.battle.player.campTroops;
  assign(run, merc.id, s, world, playerBattleStats);
  assert.ok(Math.abs(run.battle.player.campTroops / plain - (1 + passiveOf(merc).value)) < 1e-9, 'the camp passive counts for the abilities that read it');
  assign(run, null, s, world, playerBattleStats);
  assert.equal(run.battle.player.campTroops, plain, 'the Militia Captain: the plain camp again');
});

test('persistence: the roster survives a new dynasty (levels, skills), Renown resets', () => {
  const s = fresh();
  for (const r of world.regions) s.owner[r.id] = 0;
  const m = generalById(s, 'marshal');
  m.level = 6;
  m.skills = [1, 0, 1];
  m.regionId = 4;
  recruitChampion(s, 3);
  s.renown = { points: 9, earned: 9, spent: 0, festivals: 2, log: { crown: 9, defense: 0, retake: 0, capital: 0 } };
  const next = foundDynasty(s, 77);
  assert.equal(next.generals.roster.length, 2);
  const m2 = next.generals.roster.find((g) => g.id === 'marshal');
  assert.equal(m2.level, 6);
  assert.deepEqual(m2.skills, [1, 0, 1]);
  assert.equal(m2.regionId, null, 'the old map is forgotten');
  assert.equal(next.renown.points, 0);
  assert.equal(next.renown.festivals, 0);
});

test('panel data: one entry per General with copy from the config; the hire row', () => {
  const s = fresh();
  s.renown = { points: 3, earned: 3, spent: 0, festivals: 0, log: { crown: 3, defense: 0, retake: 0, capital: 0 } };
  const d = generalsPanelData(s, world, 0);
  assert.equal(d.generals.length, 1);
  const e = d.generals[0];
  assert.equal(e.passive, 'Your settlements +15% defence');
  assert.ok(e.active.startsWith('Shield Wall'));
  assert.equal(e.skills.length, 5);
  assert.equal(e.xpNext, GENERALS.xpPerLevel);
  assert.equal(e.train.cost, RENOWN.cost.trainPerLevel);
  assert.equal(e.train.can, true);
  assert.equal(d.hire.can, false);
  assert.match(d.hire.reason, /more Renown/);
});

test('sanitizeGenerals: junk-proof, the Marshal always present, at most 2 mercenaries, levels and picks clamped', () => {
  assert.equal(sanitizeGenerals(null).roster[0].id, 'marshal');
  const clean = sanitizeGenerals({ seq: 9, roster: [
    { id: 'champion:2', kind: 'crimson', name: 'X', style: 'bold', level: 99, xp: 1e9, skills: [0, 1, 7, 1, 0, 1, 1], woundedUntil: 'no' },
    { id: 'merc:1', kind: 'mercenary', level: 1, passive: { stat: 'speed', value: 5 } },
    { id: 'merc:2', kind: 'mercenary', level: 1 }, { id: 'merc:3', kind: 'mercenary', level: 1 },
    { id: 'evil', kind: 'marshal' }, null, { id: 'champion:2', kind: 'crimson' },
  ] });
  const ids = clean.roster.map((g) => g.id);
  assert.deepEqual(ids, ['marshal', 'champion:2', 'merc:1', 'merc:2']);
  const c = clean.roster[1];
  assert.equal(c.level, 10);
  assert.equal(c.xp, 0);
  assert.deepEqual(c.skills, [0, 1, 1, 0, 1]);
  assert.equal(c.woundedUntil, null);
  assert.equal(clean.roster[2].passive.value, 0.1, 'a mercenary\'s passive value comes from the config');
  assert.equal(clean.seq, 9);
});

test('every skill does something: whatever was picked before it, each option of each pick changes what the General brings (PLAN-PHASE19 19G)', () => {
  const brings = (g) => JSON.stringify([commanderEffects(g), stewardStyle(commanderStyle(g))]);
  const idle = [];
  for (const [kind, k] of Object.entries(GENERALS.kinds)) {
    const own = kind !== 'mercenary';
    for (const style of own ? [k.style] : GENERALS.mercenaryStyles) for (const passive of own ? [k.passive] : GENERALS.mercenaryPassives) {
      for (let i = 0; i < k.skills.length; i++) for (let m = 0; m < 2 ** i; m++) {
        const before = Array.from({ length: i }, (_, j) => (m >> j) & 1);
        const g = (skills) => ({ id: 'x', kind, name: 'X', style, passive, level: GENERALS.skillLevels[i], xp: 0, skills, woundedUntil: null, regionId: null });
        const [a, b] = nextPickOptions(g(before));
        assert.notEqual(a, b, 'two options to choose from');
        for (const c of [0, 1]) if (brings(g([...before, c])) === brings(g(before))) idle.push(`${kind} (${style}) level ${GENERALS.skillLevels[i]}: ${[a, b][c]} after [${before}]`);
      }
    }
  }
  assert.deepEqual([...new Set(idle)], []);
});

test("the Outrider's sixth level offers what his second left out, in the panel as in the battle; a save from before loses nothing (PLAN-PHASE19 19G)", () => {
  const outrider = (skills) => ({ id: 'champion:4', kind: 'amber', name: 'Arik', style: 'swift', level: 6, xp: 0, skills, woundedUntil: null, regionId: null });
  assert.deepEqual(nextPickOptions(outrider([0, 0])), ['raidBigger', 'raidNoArrows']);
  assert.deepEqual(nextPickOptions(outrider([1, 0])), ['raidBigger', 'raidTwo']);
  for (const skills of [[0, 0, 1], [1, 0, 1]]) { // (the second one had the same skill twice, and one squad)
    const { squads, noArrows } = commanderEffects(outrider(skills)).ability;
    assert.deepEqual([squads, noArrows], [GENERALS.skillValues.raidTwo, true]);
  }
  const state = fresh();
  state.generals.roster.push(outrider([1, 0, 1]));
  const row = generalsPanelData(state, world, 0).generals.find((g) => g.kind === 'amber');
  assert.deepEqual(row.skills[2].options.map((o) => o.id), ['raidBigger', 'raidTwo']);
});

// --- PLAN-PHASE24 24I: a choice of Generals ---------------------------------------------------------------------------------------------------------------------

/** Worlds with every rival there is, and a roster with every one of their former leaders. */
const withEveryone = (marshalLevel = 1) => {
  const w = generateWorld(7, { rivals: [2, 3, 4] });
  const s = createGame(7, w, 0);
  ensureGenerals(s).roster[0].level = marshalLevel;
  for (const f of [2, 3, 4, 5, 6]) recruitChampion(s, f);
  const held = (f) => { const r = w.regions.find((x) => x.tier > 1 && x.twist !== 'holy' && !x.isCapital && hasSeafront(w, x.id)); s.owner[r.id] = f; return r.id; };
  return { w, s, held };
};

test('a rival\'s former leader knows that rival: more attack against its regions, whoever holds them now, and nowhere else (24I)', () => {
  const { w, s, held } = withEveryone();
  const atk = (id, g) => playerBattleStats(s, w, id, { commander: g }).atk / playerBattleStats(s, w, id).atk;
  for (const foe of [1, 2, 3, 4, 5, 6]) {
    const id = held(foe);
    for (const g of s.generals.roster) {
      const own = g.kind === 'crimson' ? 1 + passiveOf(g).value : 1;
      assert.ok(Math.abs(atk(id, g) - own * (g.id === `champion:${foe}` ? 1 + GENERALS.knows.attack : 1)) < 1e-12, `${g.kind} against ${foe}: x${atk(id, g)}`);
    }
  }
  for (const g of s.generals.roster) assert.equal(atk(w.startRegion, g), 1, `${g.kind}: defending is no attack`);
  assert.deepEqual(s.generals.roster.map(knowsText), ['', ...['Crimson Legion', 'Violet Covenant', 'Amber Horde', 'Ashen Host', 'Sea Kings'].map((n) => `Knows the ${n}: +${Math.round(100 * GENERALS.knows.attack)}% when attacking them`)]);
  assert.deepEqual(s.generals.roster.map((g) => knowsThemText(g, 2)), ['', `Knows them: +${Math.round(100 * GENERALS.knows.attack)}% attack`, '', '', '', ''], 'the region card says it of that rival\'s own only');
  assert.equal(knowsThemText(null, 2), '');
});

test('the card proposes whoever knows the rival, even before a Marshal two levels higher; the Free Folk go to the Champion (24I)', () => {
  for (const level of [3, 10]) {
    const { w, s, held } = withEveryone(level);
    for (const foe of [2, 3, 4, 5, 6]) assert.equal(bestFreeGeneral(s, w, held(foe), 0).id, `champion:${foe}`, `level ${level}, against ${foe}`);
    assert.equal(bestFreeGeneral(s, w, held(1), 0).kind, 'crimson');
    assert.equal(bestFreeGeneral(s, w, held(7), 0).kind, 'gravewarden', 'the Usurper, whom nobody knows');
  }
});

test('where no power can be used the Oracle is worth nothing: not on Holy Ground, nor under Iron Will (24I)', () => {
  const { w, s, held } = withEveryone(5);
  const id = held(3); // (their own people, at that)
  const oracle = generalById(s, 'champion:3');
  const worth = () => difficulty(s, w, id, { commander: oracle }).power / difficulty(s, w, id).power;
  assert.ok(worth() > 1.5, `${worth()}`);
  const { twist } = w.regions[id];
  w.regions[id].twist = 'holy';
  assert.equal(worth(), 1);
  assert.notEqual(bestFreeGeneral(s, w, id, 0).kind, 'violet');
  w.regions[id].twist = twist;
  s.edict = { id: null, challenges: ['ironWill'] };
  assert.equal(worth(), 1);
  assert.notEqual(bestFreeGeneral(s, w, id, 0).kind, 'violet');
});

test('nobody is further than two levels behind the best General: not who joins, nor who stays at home, nor in an older save (24I)', () => {
  const s = fresh();
  const [marshal] = s.generals.roster;
  assert.equal(recruitChampion(s, 2).level, 1, 'beside a beginner, a beginner');
  const crimson = generalById(s, 'champion:2');
  crimson.xp = 120;
  marshal.level = 7;
  recordGeneralLevels(s);
  assert.deepEqual([marshal.level, crimson.level, crimson.xp, pendingPicks(crimson)], [7, 5, 120, 2]);
  assert.deepEqual([recruitChampion(s, 3).level, addMercenary(s).level], [5, 5]);
  crimson.level = 9;
  recordGeneralLevels(s);
  assert.deepEqual(s.generals.roster.map((g) => g.level), [7, 9, 7, 7], 'the best need not be the Marshal');
  const old = structuredClone(s.generals);
  old.roster[2].level = 1;
  old.roster[3].level = 4;
  assert.deepEqual(sanitizeGenerals(old, 5).roster.map((g) => g.level), [7, 9, 7, 7]);
  ensureRenown(s).points = 999;
  train(s, crimson.id);
  assert.deepEqual(s.generals.roster.map((g) => g.level), [8, 10, 8, 8], 'Training the best teaches everyone');
});
