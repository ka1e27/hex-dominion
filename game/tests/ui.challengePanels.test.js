// What the panels say inside a challenge (PLAN-PHASE17 17AF): its realm ends with it, so nothing there is "kept forever", no dynasty is founded and no
// Treasury is sold; back in the realm everything is as it was. The panels are the real ones on a small stand-in page; the browser half (what the scenes hand
// them, with real presses) is in tools/challengeChecks.mjs.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chronicleOnConquest, chroniclePanelData } from '../meta/chronicle.js';
import { PLAYER_FACTION } from '../meta/state.js';
import { makeWorld, makeGame } from './meta.fixtures.js';
import { FakeElement, find, words, putPage, takePageAway } from './ui.standin.js';

const ui = {};
let watchers = []; // what the panels asked to be told of, so that a test can say "now it is shown"
before(async () => {
  watchers = putPage();
  Object.assign(ui, await import('../ui/realm.js'), await import('../ui/council.js'), await import('../ui/relicClaim.js'), await import('../ui/regionCard.js'), await import('../ui/results.js'));
});
after(takePageAway);

// --- the Realm panel ---------------------------------------------------------------------------------------------------------
function realmData() {
  const world = makeWorld();
  const state = makeGame(world, {}, 1000);
  state.owner[1] = PLAYER_FACTION;
  chronicleOnConquest(state, world, 1, { t: 2000, battleSec: 60 });
  return {
    stats: { battlesWon: 2, playSec: 60 }, dynasty: { level: 1, stars: 0, starText: '+3% income' }, canFoundDynasty: false,
    crowns: { earned: 6, possible: 36 }, held: { owned: 3, total: 13 }, chronicle: { ...chroniclePanelData(state, world, 3000), single: false },
    deeds: [{ id: 'conqueror', name: 'Conqueror', icon: 'flag', tier: 0, maxTier: 3, progress: 2, goal: 10, line: 'Conquer 10 regions' }],
    trophies: { show: true, trophies: [] }, reliquary: { found: 0, total: 14, slots: [] }, legacy: null, ascension: null, inChallenge: false,
  };
}
const FOR_EVER = /forever|every dynasty|across dynasties|Trophy wall|Found a Dynasty|This dynasty|All time/;

test('the Realm panel in a challenge tells of the challenge alone, and of the realm again afterwards', () => {
  const realm = ui.createRealm();
  const data = realmData();
  realm.update(data);
  const home = words(realm.el);
  for (const said of ['Deeds are kept forever', 'kept across every dynasty', 'found · kept across dynasties', 'Trophy wall', 'Found a Dynasty', 'This dynasty']) assert.ok(home.includes(said), `the realm says "${said}"`);
  assert.ok(!/challenge/i.test(home), 'and nothing of a challenge');

  find(realm.el, 'chron-seg-btn')[1].click(); // "All time", looked at in the realm
  assert.equal(realm.chronicle.mode, 'all');
  realm.update({ ...data, chronicle: { ...data.chronicle, single: true }, deeds: null, trophies: null, reliquary: null, inChallenge: true });
  const there = words(realm.el);
  assert.doesNotMatch(there, FOR_EVER);
  assert.match(there, /You are playing a challenge\. Your realm waits untouched/);
  assert.match(there, /This challenge Crowns 6 \/ 36 Regions held 3 \/ 13$/);
  assert.equal(realm.chronicle.mode, 'dynasty', 'one story, with no other to switch back from');
  assert.ok(find(realm.el, 'chron-row').length > 0, 'the story itself is told');

  realm.update(data);
  assert.equal(words(realm.el), home, 'back in the realm: every word as before');
});

test('a panel that is told nothing of challenges is the realm\'s (the gallery)', () => {
  const realm = ui.createRealm();
  const { inChallenge, ...data } = realmData();
  assert.equal(inChallenge, false);
  realm.update(data);
  assert.match(words(realm.el), /This dynasty/);
  assert.doesNotMatch(words(realm.el), /challenge/i);
});

// --- the War Council ---------------------------------------------------------------------------------------------------------
const row = (id, tab, name) => ({ id, tab, icon: 'coin', name, desc: `${name}.`, level: 0, max: null, locked: false, current: '0', next: '1', cost: 10, affordable: true });
const LIST = [row('steel', 'army', 'Steel'), row('taxes', 'realm', 'Taxes'), row('treasury', 'realm', 'Treasury'), row('rally', 'powers', 'Rally')];

test('the War Council sells what is on its list: an upgrade left out goes, on every tab, and comes back with the list', () => {
  const council = ui.createCouncil();
  const tab = (name) => find(council.el, 'council-tab').find((b) => b.textContent === name).click();
  const cards = () => find(council.el, 'upgrade-card').filter((c) => !c.hidden).map((c) => find(c, 'upgrade-card-name')[0].textContent);
  council.update({ upgrades: LIST });
  assert.deepEqual(cards(), ['Steel']);
  tab('Realm');
  assert.deepEqual(cards(), ['Taxes', 'Treasury']);
  council.update({ upgrades: LIST.filter((r) => r.id !== 'treasury') });
  assert.deepEqual(cards(), ['Taxes'], 'a challenge: at once');
  tab('Army'); tab('Realm');
  assert.deepEqual(cards(), ['Taxes'], 'and when the tab is opened again');
  council.update({ powersNotice: null });
  assert.deepEqual(cards(), ['Taxes'], 'an update without a list changes nothing');
  tab('Army');
  council.update({ upgrades: LIST });
  assert.deepEqual(cards(), ['Steel'], 'back in the realm: each on its own tab');
  tab('Realm');
  assert.deepEqual(cards(), ['Taxes', 'Treasury']);
});

test('where no gold is paid the War Council says so on every tab; Iron Will\'s own note is the Powers tab\'s', () => {
  const council = ui.createCouncil();
  const note = () => { const n = find(council.el, 'council-notice')[0]; return n.hidden ? null : n.textContent; };
  const tab = (name) => find(council.el, 'council-tab').find((b) => b.textContent === name).click();
  council.update({ upgrades: LIST, powersNotice: 'Iron Will is on.', notice: null });
  assert.equal(note(), null);
  tab('Powers');
  assert.equal(note(), 'Iron Will is on.');
  council.update({ notice: 'No gold here.' });
  assert.equal(note(), 'No gold here.');
  for (const name of ['Army', 'Realm', 'Powers']) { tab(name); assert.equal(note(), 'No gold here.', name); }
  council.update({ notice: null });
  assert.equal(note(), 'Iron Will is on.', 'and back');
  tab('Army');
  assert.equal(note(), null);
});

// --- the region card -----------------------------------------------------------------------------------------------------------
const crowns = { victory: true, swift: true, unbroken: false };
const frontier = { id: 3, name: 'Westburg', tier: 2, owned: false, owner: { name: 'Violet Covenant', color: '#808', emblem: 'eye' }, income: 1.6, bounty: 177, parSec: 207, crownBonusPct: 25,
  difficulty: { power: 194, strength: 218, ratio: 0.9, label: 'Hard', surrender: false, winChance: 0.33 }, chanceText: 'about 1 in 3' };
const mine = { id: 1, name: 'Dunridge', tier: 2, owned: true, owner: { name: 'Your Realm', color: '#37e', emblem: 'star' }, income: 1.6, parSec: 60, crowns, prosperity: { level: 1, label: 'I', nextInMs: null, bonusPct: 5 } };

test('the region card: in a challenge a region does not pay "forever", and where no gold is paid the card does not speak of it', () => {
  const card = ui.createRegionCard();
  const said = (data) => { card.update(data); return words(card.el); };
  const rows = () => find(card.el, 'region-card-rewards').map((n) => !n.hidden); // (its frame goes too: an empty one would leave a gap)
  const realm = said({ ...frontier, inChallenge: false });
  assert.match(realm, /Income \+1\.6\/s forever Bounty 177 gold/);
  assert.match(realm, /Crowns: \+25% bounty each/);
  assert.match(said({ ...frontier, inChallenge: true }), /Income \+1\.6\/s Bounty 177 gold/, 'Kingmaker, a Daily');
  const battle = said({ ...frontier, inChallenge: true, income: 0, bounty: 0 });
  assert.doesNotMatch(battle, /Income|Bounty|bounty|gold|%/, 'a pure battle');
  assert.match(battle, /about 1 in 3 .*Crowns .*Attack/, 'the odds, the crowns to win and Attack are all there is to say');
  assert.deepEqual(rows(), [false]);
  assert.equal(said({ ...frontier, inChallenge: false }), realm, 'and the realm\'s card is as it was');

  const held = said(mine);
  assert.match(held, /Prosperity I · \+5% income.*Income \+1\.6\/s/);
  assert.doesNotMatch(said({ ...mine, income: 0, prosperity: undefined }), /Income|income|Prosperity/);
  assert.deepEqual(rows(), [false]);
  assert.equal(said(mine), held);
  assert.deepEqual(rows(), [true]);
});

test('a region that beat you: the odds of the same attack again stand under the card\'s own, and on the defeat card (PLAN-PHASE18 18D)', () => {
  const card = ui.createRegionCard();
  const line = () => { const [n] = find(card.el, 'matchup-beat-you'); return n.hidden ? null : n.textContent; };
  card.update({ ...frontier, beatYou: 'It beat you. The same way again: about 1 in 8' });
  assert.equal(line(), 'It beat you. The same way again: about 1 in 8');
  assert.match(words(card.el), /Chance to win: about 1 in 3 It beat you/);
  for (const none of ['', undefined]) { card.update({ ...frontier, beatYou: none }); assert.equal(line(), null); }

  // what a win at these odds brings on top, beside the risk (PLAN-PHASE24 24F)
  const wins = () => { const [n] = find(card.el, 'matchup-win'); return n.hidden ? null : n.textContent; };
  for (const boon of [true, false]) {
    card.update({ ...frontier, win: { text: 'Hard odds: bounty tripled', boon } });
    assert.equal(wins(), 'Hard odds: bounty tripled');
    assert.match(words(card.el), /Chance to win: about 1 in 3 Hard odds: bounty tripled Power/);
    assert.deepEqual(find(card.el, 'matchup-win-icon').map((i) => !!i.hidden), [!boon, boon], 'a Boon\'s card, or the swords');
  }
  for (const none of [null, undefined]) { card.update({ ...frontier, win: none }); assert.equal(wins(), null); }
  const yields = (boon) => { card.update({ ...frontier, fightFor: { surrender: 1, battle: 3, boon } }); return words(card.el); };
  assert.match(yields(true), /Surrender: 1 crown\. Fight: up to 3, \+25% bounty each, and a Boon/);
  assert.match(yields(false), /Fight: up to 3, \+25% bounty each(?!,)/);

  const results = ui.createResults();
  const lost = { regionName: 'Westburg', durationSec: 80, tip: 'Take the fort first.' };
  for (const result of ['defeat', 'retreat']) {
    results.update({ ...lost, result, again: 'about 1 in 8' });
    assert.match(words(results.el), /Take the fort first\. Chance to win the same way again: about 1 in 8/);
    results.update({ ...lost, result, again: '' });
    assert.doesNotMatch(words(results.el), /same way/);
    // PLAN-PHASE23 23B: the powers that stood ready are a line of their own, after the tip about the settlement and before the odds
    results.update({ ...lost, result, again: 'about 1 in 8', idle: 'Never used: Levy and Firestorm.' });
    assert.match(words(results.el), /Take the fort first\. Never used: Levy and Firestorm\. Chance to win/);
    results.update({ ...lost, tip: undefined, result, idle: 'Never used: Levy and Firestorm.' });
    assert.deepEqual(find(results.el, 'results-tip').map((e) => e.textContent), ['Never used: Levy and Firestorm.'], 'one of the card\'s own tips would only weaken it');
    results.update({ ...lost, tip: undefined, result, idle: '' });
    assert.equal(find(results.el, 'results-tip').length, 1);
    assert.doesNotMatch(words(results.el), /Never used/);
  }
});

test('the icon on a region\'s card that the browser lost (17AC) is painted again, although nothing else on the card changes where no gold is paid', () => {
  let painted = 0;
  FakeElement.prototype.getContext = () => new Proxy({}, { get: (_, k) => (k === 'clearRect' ? () => { painted += 1; } : () => {}), set: () => true });
  try {
    const card = ui.createRegionCard();
    const data = { ...frontier, inChallenge: true, income: 0, bounty: 0, features: { type: { id: 'goldmine', name: 'Gold Mine', text: '' } } };
    for (let second = 0; second < 3; second++) card.update(data);
    assert.equal(painted, 1, 'once');
    const icon = find(card.el, 'region-card-feature-glyph').find((e) => e.listeners.contextrestored);
    for (const told of icon.listeners.contextrestored) told({ currentTarget: { width: 40 } });
    for (let second = 0; second < 3; second++) card.update(data);
    assert.equal(painted, 2, 'and once more');
  } finally { delete FakeElement.prototype.getContext; }
});

// --- the result cards ----------------------------------------------------------------------------------------------------------
/** The words of a result card, without the line for a screen reader (it is filled a moment later). */
function result(data) {
  const card = ui.createResults();
  card.update({ regionName: 'Westburg', durationSec: 75, troopsKilled: 90, troopsLost: 60, ...data });
  return { el: card.el, text: words(card.el) };
}

test('a result card counts what was gained: no "+0 bounty", "+0 reward" or "+25%" of nothing (a scenario that pays no gold)', () => {
  const won = { result: 'victory', crowns, parSec: 207, perk: { icon: 'throne', name: 'Throne' } };
  const paid = result({ ...won, bounty: 177, crownBonus: 88, bonusPct: 25, newIncome: 1.6 }).text;
  assert.match(result({ ...won, bounty: 354, crownBonus: 177, bonusPct: 25, newIncome: 1.6, odds: 'Fair odds: bounty doubled' }).text, /1:15 Fair odds: bounty doubled Continue/);
  assert.match(paid, /\+25%.*\+177 bounty \+88 crown bonus \+1\.6\/s income Throne 90 killed 60 lost 1:15 Continue/);
  assert.match(result({ ...won, bounty: 0, crownBonus: 0, bonusPct: 0, newIncome: 0 }).text, /Unbroken Throne 1:15 90 killed 60 lost Continue$/);
  assert.match(result({ result: 'defended', reward: 41 }).text, /DEFENDED Westburg \+41 reward 1:15 90 killed 60 lost Continue/);
  assert.match(result({ result: 'defended', reward: 0 }).text, /DEFENDED Westburg 90 killed 60 lost 1:15 Continue/);
});

test('what a screen reader hears of a result names gold only where there is some', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const spoken = (data) => {
    const card = ui.createResults();
    card.update({ regionName: 'Westburg', durationSec: 75, ...data });
    watchers.at(-1)(); // the card is shown: the line is filled a moment after
    t.mock.timers.tick(300);
    return find(card.el, 'visually-hidden')[0].textContent;
  };
  assert.deepEqual([
    spoken({ result: 'victory', crowns, bounty: 177, crownBonus: 88 }), spoken({ result: 'victory', crowns, bounty: 177, crownBonus: 0 }), spoken({ result: 'victory', crowns, bounty: 0, crownBonus: 0 }),
    spoken({ result: 'defended', reward: 41 }), spoken({ result: 'defended', reward: 0 }),
  ], ['Victory. Westburg captured. +177 gold, +88 crown bonus. 1:15.', 'Victory. Westburg captured. +177 gold. 1:15.', 'Victory. Westburg captured. 1:15.',
    'Defended. Westburg held. +41 gold.', 'Defended. Westburg held.']);
});

test('a loss that ended the challenge offers no Retry: the way back to the map is the button', () => {
  const buttons = (data) => find(result(data).el, 'results-action').map((b) => `${b.textContent}${b.classes.has('btn-primary') ? '*' : ''}`);
  for (const r of ['defeat', 'retreat']) {
    assert.deepEqual(buttons({ result: r, tip: 'x' }), ['Back to Map', 'Retry*']);
    assert.deepEqual(buttons({ result: r, tip: 'x', final: true }), ['Back to Map*']);
  }
});

// --- the Relic's claim -------------------------------------------------------------------------------------------------------
test('a Relic claimed in a challenge serves for the rest of the challenge; the Reliquary never hears of it', () => {
  const claim = ui.createRelicClaim();
  const relic = { id: 'hornOfAges', name: 'Horn of Ages', icon: 'chest', text: 'Rally cooldown −40%', isNew: true };
  const note = (d) => { claim.play(d); const said = find(claim.el, 'relic-claim-note')[0].textContent; claim.skip(); return said; };
  assert.equal(note({ ...relic, challenge: true }), 'It serves you for the rest of this challenge.');
  assert.equal(note({ ...relic, challenge: false }), 'New to your Reliquary. It serves you for the rest of this dynasty.');
  assert.equal(note({ ...relic, isNew: false }), 'It serves you for the rest of this dynasty.');
});

test('"Buy all" stands on every tab, says how much the gold buys, and is refused when it buys nothing (PLAN-PHASE21 21E)', () => {
  let pressed = 0;
  const council = ui.createCouncil({ onBuyAll: () => { pressed += 1; } });
  const row = () => { const r = find(council.el, 'council-all')[0]; return r.hidden ? null : find(r, 'council-all-text')[0].textContent; };
  const room = () => find(council.el, 'council-all-text')[0].dataset.room;
  const button = find(council.el, 'council-all-buy')[0];
  const tab = (name) => find(council.el, 'council-tab').find((b) => b.textContent === name).click();
  assert.equal(row(), null, 'not there until it is offered');
  council.update({ upgrades: LIST, buyAll: null });
  assert.equal(row(), null);
  council.update({ buyAll: 118 });
  for (const name of ['Realm', 'Powers', 'Army']) { tab(name); assert.equal(row(), 'Your gold buys up to 118 upgrades, the cheapest first.', name); }
  assert.equal(button.getAttribute('aria-disabled'), 'false');
  button.click();
  assert.equal(pressed, 1);
  council.update({ buyAll: 1 });
  assert.equal(row(), 'Your gold buys one more upgrade.');
  council.update({ upgrades: LIST });
  assert.equal(row(), 'Your gold buys one more upgrade.', 'an update that does not speak of it changes nothing');
  council.update({ buyAll: 0 });
  assert.equal(row(), 'Your gold buys no more upgrades now.', 'the row stays: nothing under it moves');
  assert.equal(room(), 'Your gold buys up to 118 upgrades, the cheapest first.', 'and keeps the room of its longest words');
  assert.equal(button.getAttribute('aria-disabled'), 'true', 'not `disabled`: it keeps the focus');
  button.click();
  assert.equal(pressed, 1, 'and a press on it does nothing');
  council.update({ buyAll: null });
  assert.equal(row(), null);
});

test('"Lead a smaller army": a switch on the card that says what it brings and whether it is on, and the defeat card that then offers the whole army (PLAN-PHASE27 27E)', () => {
  const pressed = [];
  const card = ui.createRegionCard({ onSmaller: (id) => pressed.push(id) });
  card.update(frontier);
  assert.equal(card.smallerButton(), null, 'no such offer');
  card.update({ ...frontier, smaller: { on: false, text: 'Fair odds: bounty doubled' } });
  const button = card.smallerButton();
  assert.match(words(button), /Lead a smaller army Fair odds: bounty doubled/);
  assert.equal(button.getAttribute('aria-pressed'), 'false');
  button.click();
  assert.deepEqual(pressed, [frontier.id]);
  card.update({ ...frontier, smaller: { on: true, text: 'Most of your army stays at home' } });
  assert.equal(card.smallerButton().getAttribute('aria-pressed'), 'true');
  assert.match(words(card.smallerButton()), /stays at home/);
  card.update(frontier);
  assert.equal(card.smallerButton(), null);

  const results = ui.createResults();
  results.update({ regionName: 'Westburg', durationSec: 80, result: 'defeat', tip: 'Take the fort first.', whole: 'almost certain' });
  assert.match(words(results.el), /With your whole army: almost certain .*Whole army/);
  results.update({ regionName: 'Westburg', durationSec: 80, result: 'defeat', tip: 'Take the fort first.', whole: '' });
  assert.match(words(results.el), /Retry/);
  assert.doesNotMatch(words(results.el), /hole army/);
});
