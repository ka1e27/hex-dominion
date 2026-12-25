// What a card or an offer says is what is then paid (PLAN-PHASE17 17J): the Defended card's gold under Iron Frontier, the Duel's
// Renown with the Duellist deed and under Peace of the Crowns, the Merchant's Renown under Peace, the Trophy wall with Oathkeeper,
// and the founding's Legacy note with an Ascension.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../world/generate.js';
import { createGame } from '../meta/state.js';
import { bounty } from '../meta/economy.js';
import { tickFrontier, defenseRunFor, defenseReward, defenseGold, ensureFrontier } from '../meta/frontier.js';
import { tickEvents, declineEvent, acceptEvent, duelRunFor, duelReward, duelRenown } from '../meta/events.js';
import { renownPoints, renownPreview, earnRenown } from '../meta/renownState.js';
import { recordDeed } from '../meta/deeds.js';
import { trophyBonus } from '../meta/grudges.js';
import { legacyPointsForFounding } from '../meta/legacy.js';
import { createGoals } from '../app/goals.js';
import { createDynasty } from '../app/dynasty.js';
import { FRONTIER } from '../config/frontier.js';
import { EVENTS } from '../config/events.js';
import { GRUDGES } from '../config/grudges.js';

const world = generateWorld(5);
const PEACE = { id: 'peaceOfCrowns', challenges: [] };

/** A realm holding every region of tier <= 2 (as meta.frontier.test.js and meta.events.test.js build it). */
function realm() {
  const state = createGame(5, world, 0);
  for (const r of world.regions) if (r.tier <= 2) { state.owner[r.id] = 0; state.conqueredAt[r.id] = 0; }
  state.battles = [];
  state.gold = 1e6;
  return state;
}

/** The first event of `kind` offered (others declined). */
function until(state, kind, max = 6 * 3600) {
  for (let i = 0; i < max; i++) {
    const r = tickEvents(state, world, 0, 1);
    if (r.offered) {
      if (r.offered.kind === kind) return r.offered;
      declineEvent(state);
    }
  }
  return null;
}

test('the Defended card shows the gold a won defense pays: Iron Frontier doubles both', () => {
  for (const [edict, mult] of [[null, 1], [{ id: 'ironFrontier', challenges: [] }, 2]]) {
    const state = realm();
    ensureFrontier(state).activeSec = FRONTIER.graceSec + 1;
    state.frontier.nextCheckAt = FRONTIER.graceSec + 1;
    let raid = null;
    for (let i = 0; i < 7200 && !raid; i++) raid = tickFrontier(state, world, 0, 1).announced[0] || null;
    assert.ok(raid, 'a raid comes');
    if (edict) state.edict = edict;
    const run = defenseRunFor(state, world, raid, null, { nowMs: 0 });
    const shown = defenseGold(state, world, run.regionId); // the card (scenes/battle.js) shows this, rounded
    assert.equal(shown, bounty(state, world, run.regionId) * FRONTIER.reward.bountyShare * mult);
    state.gold = 0;
    const paid = defenseReward(state, world, run, 'win', 1000).gold;
    assert.equal(paid, shown, `${edict ? edict.id : 'no Edict'}: the card and the payment agree`);
    assert.equal(state.gold, shown);
  }
});

test('the Duel offer and card show the Renown a win pays: the Duellist deed adds to it', () => {
  const state = realm();
  recordDeed(state, 'duel', 5); // both Duellist tiers: +2 Renown per Duel won
  const prize = EVENTS.duel.renown + 2;
  assert.equal(duelRenown(state), prize);
  const ev = until(state, 'duel');
  assert.ok(ev, 'a Duel is offered');
  assert.match(ev.text, new RegExp(`, ${prize} Renown to the victor\\.$`), 'the offer names the deed’s Renown too');
  const run = duelRunFor(state, world, ev, null, { nowMs: 0 });
  const shown = duelRenown(state); // the Duel won card shows this
  const before = renownPoints(state);
  assert.equal(duelReward(state, world, run, 'win').renown, shown);
  assert.equal(renownPoints(state) - before, shown);
});

test('under Peace of the Crowns the Duel card shows the halved Renown, fractions carried, exactly as it is then paid', () => {
  const state = realm();
  const ev = until(state, 'duel');
  assert.ok(ev, 'a Duel is offered');
  state.edict = PEACE;
  const run = duelRunFor(state, world, ev, null, { nowMs: 0 });
  const seen = [];
  for (let i = 0; i < 4; i++) {
    const shown = duelRenown(state);
    const before = renownPoints(state);
    const paid = duelReward(state, world, run, 'win').renown;
    assert.equal(paid, shown, `Duel ${i + 1}: shown ${shown}, paid ${paid}`);
    assert.equal(renownPoints(state) - before, shown);
    seen.push(paid);
  }
  // half of 3, the half carried; the first Duel won earns the Duellist deed's first tier, so from then on it is half of 3 + 1
  assert.deepEqual(seen, [1, 2, 2, 2]);
});

test('renownPreview pays nothing and always says what earnRenown pays next, for every reason', () => {
  const state = realm();
  state.edict = PEACE;
  for (const [amount, reason] of [[3, 'feature'], [5, 'crown'], [3, 'feature'], [1, 'defense'], [2, 'deed'], [7, 'retake'], [3, 'purchase'], [4, 'bounty']]) {
    const carry = state.renown ? state.renown.carry : undefined;
    const points = renownPoints(state);
    const shown = renownPreview(state, amount, reason);
    assert.equal(renownPoints(state), points, 'a preview pays nothing');
    assert.equal(state.renown ? state.renown.carry : undefined, carry, 'nor moves the carry');
    assert.equal(earnRenown(state, amount, reason), shown, `${amount} for ${reason}`);
  }
});

test('the Merchant’s Renown deal pays the Renown it names, under Peace of the Crowns too', () => {
  for (const edict of [null, PEACE]) {
    const state = realm();
    if (edict) state.edict = edict;
    const ev = until(state, 'merchant');
    assert.ok(ev, 'a Merchant comes');
    const deal = ev.deals.find((d) => d.deal === 'renown');
    const before = renownPoints(state);
    const res = acceptEvent(state, world, { deal: 'renown' });
    assert.equal(res.renown, deal.renown, 'the toast says what was credited');
    assert.equal(renownPoints(state) - before, deal.renown, `${edict ? edict.id : 'no Edict'}: bought at the stated price`);
  }
});

test('the Trophy wall shows the attack a Trophy gives, Oathkeeper’s x2 included', () => {
  const state = realm();
  state.metFactions = [2];
  state.trophies = { 2: 1 };
  const goals = createGoals({ getState: () => state, getWorld: () => world, ui: {}, services: {} });
  const wall = () => goals.realmData().trophies.trophies.find((t) => t.faction === 2).bonus;
  const pct = (s) => Math.round((trophyBonus(s, 2) - 1) * 100);
  assert.equal(wall(), `+${Math.round(GRUDGES.vendetta.trophyAtk * 100)}% attack against them this dynasty`);
  state.boons2 = { ...(state.boons2 || {}), owned: ['oathkeeper'] };
  assert.equal(pct(state), Math.round(GRUDGES.vendetta.trophyAtk * 2 * 100), 'Oathkeeper doubles the battle bonus');
  assert.equal(wall(), `+${pct(state)}% attack against them this dynasty`, 'and the wall says so');
});

test('the founding’s Legacy note adds up to the points it pays: the Ascension factor is named', () => {
  const ceremony = (setup) => {
    const state = realm();
    state.owner = world.regions.map(() => 0);
    state.dynasty.level = 8;
    setup(state);
    const c = createDynasty({ getState: () => state, getWorld: () => world, ui: {}, services: {} }).ceremonyData(12345);
    assert.equal(c.legacyEarned, legacyPointsForFounding(state));
    return c;
  };
  const sum = (note) => {
    const stars = Number(/^(\d+) for the stars/.exec(note)[1]);
    const bonus = /\+(\d+)% for \d+ Challenges? kept/.exec(note);
    const asc = /×([\d.]+) for Ascension \d+/.exec(note);
    return Math.round(stars * (1 + (bonus ? Number(bonus[1]) / 100 : 0)) * (asc ? Number(asc[1]) : 1));
  };
  assert.equal(ceremony(() => {}).legacyNote, 'Spend them on the next page', 'nothing to explain: the plain note');
  for (const [label, setup] of [
    ['a Challenge', (s) => { s.edict = { id: s.edict ? s.edict.id : null, challenges: ['ironWill'] }; }],
    ['Ascension 4', (s) => { s.ascension = 4; }],
    ['both', (s) => { s.ascension = 4; s.edict = { id: s.edict ? s.edict.id : null, challenges: ['ironWill'] }; }],
  ]) {
    const c = ceremony(setup);
    assert.equal(sum(c.legacyNote), c.legacyEarned, `${label}: "${c.legacyNote}" makes ${c.legacyEarned}`);
  }
  assert.match(ceremony((s) => { s.ascension = 4; }).legacyNote, /×2 for Ascension 4$/);
});
