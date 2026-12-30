// PLAN-PHASE17: the defeat card names the settlement that broke the attack, or the settlements of your own a counterattack overran (app/defeatTip.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { defeatTip, afterActionLine, siteLabel } from '../app/defeatTip.js';
import { casualty, garrisonCasualty } from '../battle/casualties.js';
import { SITE_TYPES, AFTER_ACTION } from '../config/battle.js';

const world = {
  settlements: [{ name: 'Lowshire', type: 'keep' }, { name: 'Ashby', type: 'fort' }, { name: 'Oakmere', type: 'village' }, { name: 'Brindle', type: 'hamlet' }],
};

function battleWith(types, settlements) {
  const sites = types.map((type, id) => ({ id, type, owner: id === 0 ? 0 : 2, ...(type === 'gate' ? { feature: 'gate' } : {}) }));
  return {
    sites,
    arena: { sites: sites.map((s, i) => ({ id: s.id, settlement: settlements[i] })) },
    stats: { sent: 100, lost: 0, killed: 0, captured: 1 },
  };
}
const all = () => true;
const none = () => false;

test('siteLabel reads a site the way the map names it', () => {
  const b = battleWith(['camp', 'keep', 'fort', 'village', 'tower', 'gate', 'tower'], [-1, 0, 1, 2, -1, -1, 1]);
  assert.equal(siteLabel(b.sites[0], b, world), 'your War Camp');
  assert.equal(siteLabel(b.sites[1], b, world), 'the keep of Lowshire');
  assert.equal(siteLabel(b.sites[2], b, world), 'the fort at Ashby');
  assert.equal(siteLabel(b.sites[3], b, world), 'the village of Oakmere');
  assert.equal(siteLabel(b.sites[4], b, world), 'a watchtower');
  assert.equal(siteLabel(b.sites[5], b, world), 'the Gate');
  assert.equal(siteLabel(b.sites[6], b, world), 'the tower at Ashby');
  // the sites with a name of their own (PLAN-PHASE17 17M): a Champion's post was "the Bandit Camp", a quay "the harbour", your lost Arrow Tower "a watchtower"
  const named = (extra, mode) => siteLabel({ id: 4, ...extra }, { ...b, arena: { ...b.arena, ...(mode ? { mode } : {}) } }, world);
  assert.equal(named({ type: 'bandit', feature: 'champion', throneChampion: 'barrowKnight' }), "the Barrow Knight's post");
  assert.equal(named({ type: 'bandit', feature: 'bandit' }), 'the Bandit Camp');
  assert.equal(named({ type: 'harbour', feature: 'harbour' }), 'the Harbour');
  assert.equal(named({ type: 'tower', feature: 'ancientTower' }), 'the Ancient Tower');
  assert.equal(named({ type: 'tower', fort: 'tower' }), 'your old Arrow Tower');
  assert.equal(named({ type: 'tower', fort: 'tower' }, 'defense'), 'your Arrow Tower');
});

test('the site that broke the attack is named, with the count and advice for its kind', () => {
  const b = battleWith(['camp', 'keep', 'village'], [-1, 0, 2]);
  casualty(b, 0, 64, 2, 1);
  casualty(b, 0, 20, 2, 2);
  casualty(b, 0, 16, 2);
  const tip = defeatTip(b, world, all);
  assert.match(tip, /^64 of the 100 troops you lost fell at the keep of Lowshire\./);
  assert.match(tip, new RegExp(`defends at ${SITE_TYPES.keep.def}×`));
  assert.match(tip, /with Rally/);
  assert.doesNotMatch(defeatTip(b, world, none), /Rally/, 'never a power the player cannot use');
});

test('every loss at one site reads "all N of them"; a fort names Firestorm only when it can be cast', () => {
  const b = battleWith(['camp', 'fort'], [-1, 1]);
  casualty(b, 0, 42, 2, 1);
  assert.match(defeatTip(b, world, all), /^Your troops fell at the fort at Ashby: all 42 of them\. .*Firestorm/);
  assert.doesNotMatch(defeatTip(b, world, none), /Firestorm/);
});

test('a tower is arrows; a lost War Camp is a retake', () => {
  const t = battleWith(['camp', 'tower'], [-1, -1]);
  casualty(t, 0, 30, 2, 1);
  assert.match(defeatTip(t, world, all), /fell to the arrows of a watchtower/);
  const c = battleWith(['camp', 'keep'], [-1, 0]);
  casualty(c, 0, 30, 2, 0);
  assert.match(defeatTip(c, world, all), /^Your troops fell retaking your War Camp: all 30 of them\. Leave troops at home/);
});

test('an attack cut off for good (PLAN-PHASE22 22H) says so before anything else', () => {
  const b = battleWith(['camp', 'keep'], [-1, 0]);
  casualty(b, 0, 64, 2, 1);
  b.cutOffAt = 40;
  assert.match(defeatTip(b, world, all), /^With the War Camp gone no road led out/);
});

test('with no site standing out, the tip falls back to the battle\'s shape', () => {
  const spread = battleWith(['camp', 'keep', 'village', 'hamlet'], [-1, 0, 2, 3]);
  for (const id of [1, 2, 3]) casualty(spread, 0, 20, 2, id);
  casualty(spread, 0, 40, 2);
  casualty(spread, 2, 90, 0); // an even trade
  assert.equal(defeatTip(spread, world, all), undefined, 'a capture made, an even trade, no forts: the card picks a general tip');
  const idle = battleWith(['camp', 'keep'], [-1, 0]);
  idle.stats.sent = 0;
  assert.match(defeatTip(idle, world, all), /^Drag from your War Camp/);
  const lopsided = battleWith(['camp', 'keep'], [-1, 0]);
  casualty(lopsided, 0, 9, 2);
  casualty(lopsided, 2, 2, 0);
  assert.match(defeatTip(lopsided, world, all), /trading troops badly/);
  assert.equal(defeatTip(lopsided, world, all, { canBuy: false }), undefined, 'where nothing can be bought (a scenario without gold) no tip says "Upgrade" (PLAN-PHASE17 17AF)');
});

test('the forts\' line needs the forts to have cost a share of the losses, not just to stand in the region', () => {
  // two forts, neither alone at minShare (so none is named), together over fortShare
  const b = battleWith(['camp', 'fort', 'fort', 'village'], [-1, 1, 1, 2]);
  casualty(b, 0, 20, 2, 1);
  casualty(b, 0, 18, 2, 2);
  casualty(b, 0, 22, 2, 3);
  casualty(b, 0, 40, 2);
  casualty(b, 2, 90, 0);
  assert.ok(38 / 100 >= AFTER_ACTION.fortShare && 22 / 100 < AFTER_ACTION.minShare);
  assert.match(defeatTip(b, world, all), /^Forts defend at 1\.8×: soften them with Firestorm first\./);
  assert.match(defeatTip(b, world, none), /^Forts defend at 1\.8×: take the settlements around one first/);
  // a fort in the arena that cost almost nothing: no forts' line
  const c = battleWith(['camp', 'fort', 'village', 'hamlet'], [-1, 1, 2, 3]);
  casualty(c, 0, 5, 2, 1);
  casualty(c, 0, 30, 2, 2);
  casualty(c, 0, 30, 2, 3);
  casualty(c, 0, 35, 2);
  casualty(c, 2, 90, 0);
  assert.doesNotMatch(defeatTip(c, world, all) || '', /Forts defend/, `5 of 100 at the fort is under ${AFTER_ACTION.fortShare}`);
});

test('most of the losses defending your own settlements: the card says so, and to leave troops behind', () => {
  const b = battleWith(['camp', 'village', 'keep', 'hamlet'], [-1, 2, 0, 3]);
  b.sites[1].owner = 0; // the village is yours (taken earlier in the fight)
  garrisonCasualty(b, b.sites[1], 45, 2); // a counterattack wears its garrison down
  garrisonCasualty(b, b.sites[0], 15, 2); // and the camp's
  casualty(b, 0, 20, 2, 2); // a little at their keep
  casualty(b, 0, 20, 2, 3);
  assert.equal(b.stats.lostHome, 60);
  assert.equal(b.stats.lost, 100);
  const tip = defeatTip(b, world, all);
  assert.match(tip, /^60 of the 100 troops you lost fell defending your own settlements\. Leave troops behind when you send: a settlement you empty is the first the enemy takes back\.$/);
  assert.equal(afterActionLine(b, world, all), tip, 'the retreat card says the same');
  // a player who never sent anything is told how to send, not to leave troops behind
  b.stats.sent = 0;
  assert.equal(afterActionLine(b, world, all), null);
  assert.match(defeatTip(b, world, all), /^Drag from your War Camp/);
  // a garrison of THEIRS worn down is not "your own"
  const t = battleWith(['camp', 'keep'], [-1, 0]);
  garrisonCasualty(t, t.sites[1], 40, 0);
  assert.equal(t.stats.lostHome, undefined);
  assert.equal(t.stats.killed, 40);
  // one site of theirs still wins the card when it stands out
  const both = battleWith(['camp', 'village', 'keep'], [-1, 2, 0]);
  both.sites[1].owner = 0;
  garrisonCasualty(both, both.sites[1], 45, 2);
  casualty(both, 0, 55, 2, 2);
  assert.match(defeatTip(both, world, all), /fell at the keep of Lowshire/);
});

test('afterActionLine (the retreat card uses it too) is the after-action line alone, or null', () => {
  const b = battleWith(['camp', 'keep', 'village'], [-1, 0, 2]);
  assert.equal(afterActionLine(b, world, all), null, 'nothing lost');
  casualty(b, 0, 50, 2, 2);
  assert.equal(afterActionLine(b, world, all), defeatTip(b, world, all));
  assert.match(afterActionLine(b, world, all), /^Your troops fell at the village of Oakmere: all 50 of them\./);
});
