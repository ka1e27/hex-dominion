// Phase 7 (docs/PLAN-PHASE7.md): Boons (the draft, picks, rerolls, the Champion's eye, Duos, boonMods), Relics (placement, claim, the
// Reliquary), state and save. Focused unit tests; the sim side is in battle.boons.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../world/generate.js';
import { createGame } from '../meta/state.js';
import { conquer, foundDynasty, playerBattleStats, enemyBattleStats, difficulty, armyParts, conquestBounty } from '../meta/progression.js';
import {
  offerBoons, holdOffer, offerSeen, dealWaiting, pickBoon, rerollBoons, rerollBoonsInfo, pendingBoons, boonInfo, allBoons, ownedBoons, duoInfo, boonsUnlocked,
  offerChampionEye, boonBattleEnd, boonMods, boonSimStats, winDrafts, boonRelevant, winBringsBoon, winBringsRare,
} from '../meta/boons.js';
import { placeRelics, syncRelics, relicAt, relicsOnMap, claimRelic, reliquary, relicInfo, relicLine, relicOnFrontier } from '../meta/relics.js';
import { sanitizeBoons2, sanitizeRelics, sanitizeReliquary, defaultBoons2 } from '../meta/boonsState.js';
import { BOON_LIST, BOON_NEUTRAL, DUO_LIST, BOONS } from '../config/boons.js';
import { RELIC_LIST, RELICS } from '../config/relics.js';
import { ECONOMY } from '../config/meta.js';
import { serialize, deserialize } from '../meta/save.js';
import { earnRenown, renownPoints } from '../meta/renownState.js';
import { incomePerSec } from '../meta/economy.js';
import { deedProgress } from '../meta/deeds.js';
import { attackableFrontier } from '../meta/progression.js';
import { borderingRivals, raidDepth, defenseRunFor } from '../meta/frontier.js';

const W = generateWorld(7);
const fresh = (seed = 7, world = W) => createGame(seed, world, 0);
const M = (id) => BOON_LIST.find((b) => b.id === id).mods;
const own = (state, ...ids) => { state.boons2.owned.push(...ids); return state; };

test('boonMods: neutral with nothing, every Boon and Relic folds, Duos need both parts, sim stats only carry non-neutral keys', () => {
  const s = fresh();
  assert.deepEqual({ ...boonMods(s) }, { ...BOON_NEUTRAL });
  assert.equal(boonSimStats(s), null);
  own(s, 'bloodPrice', 'scorchedEarth');
  assert.equal(boonMods(s).atkMult, M('bloodPrice').atkMult);
  assert.equal(boonMods(s).fireArrowsDps, 0, 'one part is not a Duo');
  own(s, 'engineers');
  assert.ok(boonMods(s).fireArrowsDps > 0, 'Fire Arrows');
  s.relics.owned.push('dragonBanner', 'crownOfReeve');
  assert.equal(boonMods(s).campTroopsMult, 2);
  assert.equal(boonMods(s).freeFolkSurrender, RELIC_LIST.find((r) => r.id === 'crownOfReeve').mods.freeFolkSurrender);
  assert.ok(boonMods(s).freeFolkSurrender < ECONOMY.surrenderRatioFreeFolk, 'sooner than without it');
  const sim = boonSimStats(s);
  assert.equal(sim.scorchSec, M('scorchedEarth').scorchSec);
  assert.equal(sim.atkMult, undefined, 'meta keys stay out of the sim block');
  assert.equal(sim.captureBleed, M('bloodPrice').captureBleed);
  own(s, 'phalanx', 'hitAndRun');
  assert.equal(boonSimStats(s).phalanxDmgMult, 0.8, 'a neutral-1 key folds by multiplying');
  assert.equal(boonSimStats(s).hitRunMult, 1.4);
  for (const [k, v] of Object.entries(BOON_NEUTRAL)) if (v === 1) assert.ok(k.endsWith('Mult'), `${k}: a neutral-1 key must end in Mult`);
  assert.ok(Object.values(sim).every((v) => v !== undefined));
  for (const b of BOON_LIST) for (const k of Object.keys(b.mods)) assert.ok(k in BOON_NEUTRAL, `${b.id}.${k}`);
  for (const d of DUO_LIST) for (const p of d.parts) assert.ok(BOON_LIST.some((b) => b.id === p), `${d.id} part ${p}`);
  for (const r of RELIC_LIST) for (const k of Object.keys(r.mods)) assert.ok(k in BOON_NEUTRAL, `${r.id}.${k}`);
});

test('the pool: 35 Boons (24 + Phase 8 + Phase 12), rarities and cursed ones, copy filled from config numbers', () => {
  assert.equal(BOON_LIST.length, 35);
  assert.equal(new Set(BOON_LIST.map((b) => b.id)).size, 35);
  assert.ok(BOON_LIST.filter((b) => b.cursed).length >= 3);
  for (const r of ['common', 'rare', 'legendary']) assert.ok(BOON_LIST.some((b) => b.rarity === r));
  for (const info of allBoons()) {
    assert.ok(info.text && !/[{}]/.test(info.text), `${info.id}: ${info.text}`);
    assert.ok(['bronze', 'silver', 'gold', 'crimson'].includes(info.frame));
  }
  assert.match(boonInfo('hitAndRun').text, /40%/);
  assert.equal(boonInfo('fortuneFavours').frame, 'crimson');
  for (const r of RELIC_LIST) assert.ok(!/[{}]/.test(relicInfo(r.id).text), r.id);
  assert.equal(boonInfo('nope'), null);
});

test('the draft: seeded, 3 distinct unowned relevant Boons; a new offer replaces a pending one; pick, Duo reveal, reroll', () => {
  const a = fresh(); const b = fresh();
  const ca = offerBoons(a, W); const cb = offerBoons(b, W);
  assert.deepEqual(ca, cb, 'deterministic');
  assert.equal(new Set(ca).size, 3);
  assert.deepEqual(a.boons2.pending.choices, ca);
  assert.equal(a.boons2.draws, 1);
  const again = offerBoons(a, W);
  assert.equal(a.boons2.pending.missed, true, 'the replaced offer is noted');
  assert.notDeepEqual(again, null);
  assert.equal(pickBoon(a, 'zzz').reason, 'notOffered');
  const id = a.boons2.pending.choices[0];
  const r = pickBoon(a, id);
  assert.ok(r.ok && r.boon.id === id);
  assert.equal(a.boons2.pending, null);
  assert.equal(pickBoon(a, id).reason, 'none');
  assert.deepEqual(ownedBoons(a).map((x) => x.id), [id]);
  // owned Boons are never offered again; irrelevant ones are kept out (no Ashen on a dynasty-1 continent: no Gravebreaker)
  for (let i = 0; i < 30; i++) { const c = offerBoons(a, W) || []; assert.ok(!c.includes(id)); assert.ok(!c.includes('gravebreaker')); }
  // a Duo reveal
  const d = fresh();
  own(d, 'hitAndRun');
  d.boons2.pending = { choices: ['pathfinder', 'tithe'], source: 'battle' };
  assert.equal(pickBoon(d, 'pathfinder').duo.id, 'lightningWar');
  assert.ok(duoInfo(d).find((x) => x.id === 'lightningWar').active);
  // reroll: refused without Renown, then costs BOONS.rerollRenown
  const e = fresh();
  offerBoons(e, W);
  assert.equal(rerollBoonsInfo(e).can, false);
  assert.equal(rerollBoons(e, W).reason, 'renown');
  earnRenown(e, 3, 'deed');
  const before = e.boons2.pending.choices.slice();
  const rr = rerollBoons(e, W);
  assert.ok(rr.ok);
  assert.equal(renownPoints(e), 3 - BOONS.rerollRenown);
  assert.notDeepEqual(rr.choices, before);
  assert.equal(pendingBoons(e).choices.length, 3);
});

test('a dynasty that owns nearly every Boon is offered what is left, and pays for no reroll that could only deal the same cards', () => {
  const useful = (s) => BOON_LIST.filter((b) => boonRelevant(s, W, b)).map((b) => b.id);
  const left = (n) => { // a realm with Renown to spend that owns every Boon but `n` that can do something here
    const s = fresh();
    const keep = useful(s).slice(0, n);
    own(s, ...BOON_LIST.map((b) => b.id).filter((id) => !keep.includes(id)));
    earnRenown(s, 5, 'deed');
    return { s, keep };
  };
  for (const n of [1, 2, 3]) {
    const { s, keep } = left(n);
    assert.deepEqual([...offerBoons(s, W)].sort(), [...keep].sort(), `${n} left`);
    assert.deepEqual(rerollBoonsInfo(s, W), { cost: BOONS.rerollRenown, can: false, reason: 'empty' });
    assert.equal(rerollBoons(s, W).reason, 'empty');
    assert.equal(renownPoints(s), 5, 'nothing taken');
    assert.deepEqual([...s.boons2.pending.choices].sort(), [...keep].sort(), 'the offer stays');
  }
  const { s: four } = left(4);
  offerBoons(four, W);
  assert.deepEqual(rerollBoonsInfo(four, W), { cost: BOONS.rerollRenown, can: true });
  assert.ok(rerollBoons(four, W).ok);
  assert.equal(renownPoints(four), 5 - BOONS.rerollRenown);
  const { s: none } = left(0);
  assert.equal(offerBoons(none, W), null, 'and none is offered when none is left');
  // the Champion's eye deals its rarer ones first: with three of them left, those three again, whatever common ones are left
  const eye = fresh();
  const rare = useful(eye).filter((id) => boonInfo(id).rarity === 'rare');
  own(eye, ...BOON_LIST.filter((b) => b.rarity !== 'common' && !rare.slice(0, 3).includes(b.id)).map((b) => b.id));
  earnRenown(eye, 5, 'deed');
  assert.deepEqual([...offerBoons(eye, W, 'champion')].sort(), rare.slice(0, 3).sort());
  assert.equal(rerollBoonsInfo(eye, W).reason, 'empty');
  own(eye, rare[0]);
  offerBoons(eye, W, 'champion');
  assert.equal(rerollBoonsInfo(eye, W).can, true, 'two of them and a common one: that one can be another');
});

test('an offer the game itself kept back is owed, not lost: the next win deals its own, and it comes once that one is taken', () => {
  const s = fresh();
  offerBoons(s, W);
  holdOffer(s); // one new system at a time: the player has seen nothing of it
  assert.equal(dealWaiting(s, W), null, 'nothing is dealt while one lies on the table');
  offerBoons(s, W, 'champion');
  assert.equal(s.boons2.pending.missed, undefined, 'nobody missed a pick');
  holdOffer(s);
  offerBoons(s, W);
  assert.deepEqual(s.boons2.waiting, ['battle', 'champion'], 'both are owed, in their order');
  // a save in between keeps what is owed, and shows the offer on the table at once (nothing holds it back after a load)
  const back = deserialize(serialize(s));
  assert.deepEqual(back.boons2.waiting, ['battle', 'champion']);
  assert.equal(back.boons2.pending.unseen, undefined);
  for (const [want, left] of [['battle', ['champion']], ['champion', undefined]]) {
    assert.ok(pickBoon(s, s.boons2.pending.choices[0]).ok);
    const cards = dealWaiting(s, W);
    assert.equal(new Set(cards).size, 3);
    assert.ok(cards.every((id) => !s.boons2.owned.includes(id)));
    assert.equal(s.boons2.pending.source, want);
    assert.equal(s.boons2.pending.missed, undefined);
    assert.deepEqual(s.boons2.waiting, left);
    if (want === 'champion') assert.ok(cards.every((id) => boonInfo(id).rarity !== 'common'), 'still the Champion\'s: Rare or better');
  }
  assert.ok(pickBoon(s, s.boons2.pending.choices[0]).ok);
  assert.equal(dealWaiting(s, W), null, 'and then none');
  assert.equal(s.boons2.owned.length, 3, 'three wins, three Boons');
  // one that was shown is replaced as ever: the pick was the player's to miss
  const t = fresh();
  offerBoons(t, W); holdOffer(t); offerSeen(t);
  offerBoons(t, W);
  assert.equal(t.boons2.pending.missed, true);
  assert.equal(t.boons2.waiting, undefined);
  // junk in a save
  assert.deepEqual(sanitizeBoons2({ waiting: ['battle', 'evil', 3, 'champion'] }).waiting, ['battle', 'champion']);
  assert.ok(!('waiting' in sanitizeBoons2({ waiting: 'battle' })) && !('waiting' in sanitizeBoons2({ waiting: [] })));
  assert.equal(sanitizeBoons2({ waiting: Array(500).fill('battle') }).waiting.length, BOON_LIST.length);
});

test("the Champion's eye: once per dynasty, Rare or better", () => {
  const s = fresh();
  s.owner[W.regions.find((r) => r.tier === 1).id] = 0; // two regions held: drafts are open
  for (let k = 0; k < 20; k++) {
    const t = structuredClone(s); t.boons2.draws = k;
    const c = offerChampionEye(t, W);
    assert.ok(c && c.every((id) => boonInfo(id).rarity !== 'common'), `draw ${k}: ${c}`);
    assert.equal(t.boons2.pending.source, 'champion');
    assert.equal(offerChampionEye(t, W), null, 'once');
  }
  const locked = fresh();
  assert.equal(offerChampionEye(locked, W), null, 'not before Boons unlock');
});

test('conquer: drafts only for battle wins after the first conquest; claims the Relic; Tithe pays Renown', () => {
  const s = fresh();
  const front = attackableFrontier(s, W);
  assert.equal(boonsUnlocked(s), false);
  const first = conquer(s, W, front[0], 1000, { viaBattle: true });
  assert.equal(first.boonOffer, undefined, 'the tutorial win never drafts');
  assert.equal(boonsUnlocked(s), true);
  const second = attackableFrontier(s, W)[0];
  const r2 = conquer(s, W, second, 2000);
  assert.equal(r2.boonOffer, undefined, 'a surrender (no viaBattle) never drafts');
  const third = attackableFrontier(s, W)[0];
  const r3 = conquer(s, W, third, 3000, { viaBattle: true, labelAtAttack: 'Fair' });
  assert.equal(r3.boonOffer.length, 3);
  const r4 = conquer(s, W, attackableFrontier(s, W)[0], 4000, { viaBattle: true, labelAtAttack: 'Hard' });
  assert.equal(r4.boonMissed, true);
  // a Relic
  const t = fresh();
  const [{ regionId, relicId }] = relicsOnMap(t);
  assert.ok(relicLine(t, regionId).includes(relicInfo(relicId).name));
  const res = conquer(t, W, regionId, 0);
  assert.equal(res.relic.id, relicId);
  assert.equal(res.relic.newFind, true);
  assert.ok(t.relics.owned.includes(relicId));
  assert.equal(relicAt(t, regionId), null);
  assert.deepEqual(t.generals.reliquary.found, [relicId]);
  assert.equal(deedProgress(t).find((d) => d.id === 'reliquarian').tier, 1);
  assert.equal(res.relic.renown, 1, 'the Reliquarian bronze tier already pays');
  // Tithe
  const u = own(fresh(), 'tithe');
  const ids = W.regions.filter((r) => r.tier >= 1 && !u.relics.placed[r.id]).map((r) => r.id).slice(0, 3);
  const pays = ids.map((id, i) => conquer(u, W, id, i).tithe || 0);
  assert.deepEqual(pays, [0, 0, 1]);
});

test('draft gating: Fair, Hard and Deadly wins draft, Easy wins do not, except typed regions and capitals', () => {
  const plain = W.regions.find((r) => r.tier >= 2 && !r.type && !r.isCapital);
  const typed = W.regions.find((r) => r.type && !r.isCapital);
  const capital = W.regions.find((r) => r.isCapital && !r.type);
  for (const l of ['Fair', 'Hard', 'Deadly']) assert.equal(winDrafts(plain, l), true, l);
  assert.equal(winDrafts(plain, 'Easy'), false);
  assert.equal(winDrafts(typed, 'Easy'), true);
  assert.equal(winDrafts(capital, 'Easy'), true);
  assert.deepEqual([...BOONS.draftLabels], ['Fair', 'Hard', 'Deadly']);
  // through conquer: an Easy win (label at attack time) drafts nothing once Boons are open
  const s = fresh();
  s.owner[W.regions.find((r) => r.tier === 1).id] = 0;
  const id = W.regions.find((r) => r.tier >= 2 && !r.type && !r.isCapital && s.owner[r.id] !== 0 && !s.relics.placed[r.id]).id;
  assert.equal(conquer(structuredClone(s), W, id, 0, { viaBattle: true, labelAtAttack: 'Easy' }).boonOffer, undefined);
  assert.equal(conquer(structuredClone(s), W, id, 0, { viaBattle: true, labelAtAttack: 'Fair' }).boonOffer.length, 3);
});

test("a capital's Boon and the Dragon's are Rare or better, and the card says so while it is true (24J)", () => {
  const rarity = (id) => BOON_LIST.find((b) => b.id === id).rarity;
  let commons = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const world = generateWorld(seed);
    for (const r of world.regions.filter((x) => x.isCapital || x.type)) {
      const s = fresh(seed, world);
      s.stats.battlesWon = 5;
      for (const q of world.regions.filter((x) => x.tier <= 1)) s.owner[q.id] = 0;
      if (s.owner[r.id] === 0) continue;
      const big = r.isCapital || r.type === 'dragon';
      assert.equal(winBringsBoon(s, world, r.id, 'Easy'), true);
      assert.equal(winBringsRare(s, world, r.id, 'Easy'), big, r.type || 'capital');
      const out = conquer(s, world, r.id, 0, { viaBattle: true, labelAtAttack: 'Easy' });
      assert.equal(out.boonOffer ?? s.boons2.pending.choices.length > 0 ? s.boons2.pending.source : '', big ? 'capital' : 'battle');
      const dealt = s.boons2.pending.choices.map(rarity);
      if (big) assert.ok(!dealt.includes('common'), `${world.regions[r.id].name}: ${dealt}`);
      else commons += dealt.filter((x) => x === 'common').length;
      // a reroll deals from the same hand; a save keeps it
      if (!big) continue;
      assert.equal(deserialize(serialize(s)).boons2.pending.source, 'capital');
      earnRenown(s, 5);
      const again = rerollBoons(s, world);
      assert.ok(again.ok && !again.choices.map(rarity).includes('common'));
    }
  }
  assert.ok(commons > 10, 'other wins deal what they always did');
  // most of the rare ones are taken: commons fill the table, and the card no longer promises
  const s = fresh();
  for (const q of W.regions.filter((x) => x.tier <= 1)) s.owner[q.id] = 0;
  const cap = W.regions.find((r) => r.isCapital && s.owner[r.id] !== 0);
  own(s, ...BOON_LIST.filter((b) => b.rarity !== 'common').map((b) => b.id).slice(1));
  assert.equal(winBringsBoon(s, W, cap.id, 'Easy'), true);
  assert.equal(winBringsRare(s, W, cap.id, 'Easy'), false);
  // three rare ones are left, one of them the Dragonbane: once the last Dragon is beaten it is not dealt, and a common one fills the table
  const lair = W.regions.find((r) => r.type === 'dragon');
  const last = fresh();
  for (const q of W.regions.filter((x) => x.tier <= 1)) last.owner[q.id] = 0;
  const bane = BOON_LIST.find((b) => b.requires === 'dragon');
  assert.ok(bane.rarity !== 'common' && W.regions.filter((r) => r.type === 'dragon').length === 1);
  const rare = BOON_LIST.filter((b) => b.rarity !== 'common' && !b.requires && b !== bane);
  own(last, ...BOON_LIST.filter((b) => b.rarity !== 'common' && b !== bane && !rare.slice(0, 2).includes(b)).map((b) => b.id));
  assert.equal(winBringsRare(last, W, cap.id, 'Easy'), true, 'a capital: all three are dealt');
  assert.equal(winBringsRare(last, W, lair.id, 'Easy'), false, 'the Dragon itself');
  // no Boon at all (the first win of a first realm): nothing rare either
  assert.equal(winBringsRare(fresh(), W, cap.id, 'Easy'), false);
});

test('Relics: 4 per continent, seeded, Ruins first, deep, never the tutorial ring, a capital or the Lair; unfound ones first', () => {
  for (const seed of [1, 2, 3, 7, 11]) {
    const w = generateWorld(seed);
    const s = createGame(seed, w, 0);
    const placed = Object.entries(s.relics.placed);
    assert.equal(placed.length, RELICS.perContinent, `seed ${seed}`);
    assert.equal(new Set(placed.map(([, id]) => id)).size, placed.length);
    for (const [rid] of placed) {
      const r = w.regions[rid];
      assert.ok(r.tier >= RELICS.minTier && !r.isCapital && r.type !== 'dragon', `seed ${seed} region ${rid}`);
    }
    const ruins = w.regions.filter((r) => r.type === 'ruins' && !r.isCapital && r.tier >= 2);
    for (const r of ruins.slice(0, RELICS.perContinent)) assert.ok(s.relics.placed[r.id], `seed ${seed}: Ruins ${r.id} first`);
    assert.deepEqual(createGame(seed, w, 0).relics, s.relics, 'seeded');
    assert.ok(!placed.some(([, id]) => id === 'gravewardensLantern'), 'no Lantern without the Ashen');
  }
  const s = fresh();
  s.generals.reliquary.found = Object.values(s.relics.placed);
  placeRelics(s, W);
  const now = Object.values(s.relics.placed);
  // 12 Relics (Phase 8), 4 found, the Lantern and the Seal need the Ashen: 6 undiscovered can appear, so all 4 placed are new ones
  assert.equal(now.filter((id) => !s.generals.reliquary.found.includes(id)).length, 4, 'undiscovered Relics are placed first');
  assert.equal(relicOnFrontier(fresh(), W) === null || typeof relicOnFrontier(fresh(), W) === 'number', true);
  const q = reliquary(s);
  assert.equal(q.total, RELIC_LIST.length);
  assert.equal(q.found, 4);
});

test('foundDynasty resets Boons and Relics, keeps the Reliquary; a new continent gets its own Relics', () => {
  const s = own(fresh(), 'tithe', 'phalanx');
  s.boons2.pending = { choices: ['engineers'], source: 'battle' };
  const [{ regionId }] = relicsOnMap(s);
  conquer(s, W, regionId, 0);
  s.owner = s.owner.map(() => 0);
  const w2 = generateWorld(99, { dynasty: 2 });
  const next = foundDynasty(s, 99, w2, W);
  assert.deepEqual(next.boons2, defaultBoons2());
  assert.deepEqual(next.relics.owned, []);
  assert.equal(next.relics.seed, 99);
  assert.equal(Object.keys(next.relics.placed).length, RELICS.perContinent);
  assert.equal(next.generals.reliquary.found.length, 1);
});

test('save: round trip, junk and an old save', () => {
  const s = own(fresh(), 'tithe', 'kingslayer');
  s.boons2.pending = { choices: ['engineers', 'phalanx'], source: 'champion', missed: true };
  const [{ regionId }] = relicsOnMap(s);
  conquer(s, W, regionId, 0);
  const back = deserialize(serialize(s));
  assert.deepEqual(back.boons2, s.boons2);
  assert.deepEqual(back.relics, s.relics);
  assert.deepEqual(back.generals.reliquary, s.generals.reliquary);
  // junk
  assert.deepEqual(sanitizeBoons2('x'), defaultBoons2());
  const j = sanitizeBoons2({ v: 9, owned: ['tithe', 'tithe', 'nope', 5], pending: { choices: ['tithe', 'phalanx', 'x'], source: 'evil' }, draws: -4, champEyeUsed: 'yes' });
  assert.deepEqual(j.owned, ['tithe']);
  assert.deepEqual(j.pending, { choices: ['phalanx'], source: 'battle' });
  assert.equal(j.draws, 0);
  assert.equal(j.champEyeUsed, false);
  assert.equal(sanitizeBoons2({ pending: { choices: [] } }).pending, null);
  const r = sanitizeRelics({ seed: 'x', placed: { 3: 'sundial', 4: 'sundial', abc: 'emberHeart', 5: 'nope' }, owned: ['sundial', 'x'] });
  assert.deepEqual(r.placed, { 3: 'sundial' });
  assert.equal(r.seed, null);
  assert.deepEqual(r.owned, ['sundial']);
  assert.deepEqual(sanitizeReliquary({ found: ['sundial', 'sundial', 'x'] }).found, ['sundial']);
  // an old save: nothing owned; syncRelics places the Relics once on regions not yet owned
  const old = JSON.parse(serialize(fresh()));
  delete old.boons2; delete old.relics; delete old.generals.reliquary;
  const o = deserialize(JSON.stringify(old));
  assert.deepEqual(o.boons2, defaultBoons2());
  assert.equal(o.relics.seed, null);
  syncRelics(o, W);
  assert.equal(Object.keys(o.relics.placed).length, RELICS.perContinent);
  const placed = { ...o.relics.placed };
  syncRelics(o, W);
  assert.deepEqual(o.relics.placed, placed, 'once');
});

test('Kingslayer thins the enemy keep in every battle: a raider\'s keep that stands in a defense too (PLAN-PHASE17 17O)', () => {
  let seen = 0;
  for (const seed of [5, 7, 3]) {
    const world = generateWorld(seed);
    const state = fresh(seed, world);
    for (const r of world.regions) if (r.tier <= 2 && !r.isCapital) { state.owner[r.id] = 0; state.conqueredAt[r.id] = 0; }
    for (const { faction, pairs } of borderingRivals(state, world)) for (const { from, to } of pairs) {
      const raid = { id: 1, faction, fromRegionId: from, toRegionId: to, depth: raidDepth(state, world, to), first: false };
      const troops = () => { try { return defenseRunFor(state, world, raid, null, { nowMs: 0 }).battle.arena.sites.map((x) => [x.type, x.owner, x.troops]); } catch { return null; } };
      const before = troops();
      if (!before || !before.some(([type, owner]) => type === 'keep' && owner !== 0)) continue;
      seen += 1;
      own(state, 'kingslayer');
      const after = troops();
      state.boons2.owned = [];
      before.forEach(([type, owner, n], i) => {
        const want = type === 'keep' && owner !== 0 ? n * M('kingslayer').enemyKeepTroopMult : n;
        assert.ok(Math.abs(after[i][2] - want) < 1e-9, `seed ${seed}, region ${to}: a ${type} of ${owner} starts with ${after[i][2]}, not ${want}`);
      });
    }
  }
  assert.ok(seen >= 3, `${seen} defenses with a raider's keep`);
});

test('meta effects: the card and stats count Blood Price, the Dragon Banner and Kingslayer; Fortune, Plunderers, the Hoard, the Lens', () => {
  const s = fresh();
  const target = attackableFrontier(s, W)[0];
  const p0 = playerBattleStats(s, W, target); const d0 = difficulty(s, W, target); const e0 = enemyBattleStats(W, s, target);
  own(s, 'bloodPrice', 'kingslayer');
  s.relics.owned.push('dragonBanner');
  const p1 = playerBattleStats(s, W, target);
  assert.ok(Math.abs(p1.atk / p0.atk - M('bloodPrice').atkMult) < 1e-9);
  assert.ok(Math.abs(p1.campTroops / p0.campTroops - 2) < 1e-9);
  assert.equal(enemyBattleStats(W, s, target).keepTroopMult, 0.8);
  assert.equal(e0.keepTroopMult, 1);
  const p = armyParts(s, W, W.regions[target], p1);
  assert.ok(p.camp === p1.campTroops && p.atk === p1.atk && p.boons.includes('kingslayer') && p.boons.includes('dragonBanner'), 'the card is made of them');
  assert.ok(difficulty(s, W, target).ratio > d0.ratio * M('bloodPrice').atkMult);
  assert.equal(p1.boons.captureBleed, M('bloodPrice').captureBleed);
  // Fortune Favours (Kingslayer in a defense: the test above)
  const f = fresh();
  const b0 = conquestBounty(f, W, target);
  own(f, 'fortuneFavours');
  assert.ok(Math.abs(conquestBounty(f, W, target) / b0 - M('fortuneFavours').bountyMult) < 1e-9);
  f.gold = 1000;
  const lossShare = M('fortuneFavours').lossGoldShare;
  assert.equal(boonBattleEnd(f, W, { stats: { captured: 0 } }, 'lose').goldLost, 1000 * lossShare);
  assert.equal(f.gold, 1000 * (1 - lossShare));
  assert.equal(boonBattleEnd(f, W, { stats: { captured: 0 } }, 'win').goldLost, 0);
  // Plunderers
  const g = own(fresh(), 'plunderers');
  const pay = boonBattleEnd(g, W, { stats: { captured: 3 } }, 'win').plunder;
  assert.ok(Math.abs(pay - 3 * M('plunderers').plunderSec * incomePerSec(g, W)) < 1e-6);
  // the Royal Hoard: +1% per minute of income held, capped
  const h = fresh();
  const base = incomePerSec(h, W);
  own(h, 'hoard');
  h.gold = base * 60 * 5.5;
  assert.ok(Math.abs(incomePerSec(h, W) / base - 1.05) < 1e-9);
  h.gold = 1e12;
  assert.ok(Math.abs(incomePerSec(h, W) / base - 1.2) < 1e-9);
});
