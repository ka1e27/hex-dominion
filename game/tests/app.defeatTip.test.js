// PLAN-PHASE17: the defeat card names the settlement that broke the attack, or the settlements of your own a counterattack overran (app/defeatTip.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { defeatTip, afterActionLine, idlePowersLine, lostDefenseLine, siteLabel } from '../app/defeatTip.js';
import { createBattle, step, issue } from '../battle/sim.js';
import { POWER_IDS } from '../meta/upgrades.js';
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
    t: 90, cooldowns: { rally: 31, firestorm: 26, bulwark: 31, march: 36, levy: 46 }, // every power used once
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
  assert.match(defeatTip(lopsided, world, all), /^Upgrade Steel or Armour .*trading troops badly/); // what wins attacks (PLAN-PHASE24 24A): Muster does not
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

// PLAN-PHASE23 23B. Measured: an army that wins 92 % of its fights with its powers wins 34 % without them, and no card ever said so.
test('the powers that stood ready all along are named, the one worth most first; each only where it would have done something', () => {
  const b = { t: 90, cooldowns: { rally: 0, firestorm: 0, bulwark: 0, march: 0, levy: 0 }, stats: { sent: 80, captured: 2, lostHome: 12 } };
  const own = (...ids) => (id) => ids.includes(id);
  assert.equal(idlePowersLine(b, none), '', 'none bought, Iron Will, Holy Ground');
  assert.equal(idlePowersLine(b, all), 'Never used: Levy, Firestorm, Rally, Bulwark and Forced March. Powers decide most battles: use each as soon as it is ready.');
  assert.match(idlePowersLine(b, own('levy', 'march')), /^Never used: Levy and Forced March\. /);
  assert.equal(idlePowersLine(b, own('levy')), 'Levy was ready and never used: it brings fresh troops to every settlement you hold.');
  // one cast is enough, however long ago (its cooldown has run out since)
  assert.match(idlePowersLine({ ...b, cooldowns: { ...b.cooldowns, levy: 45, rally: 31 } }, all), /^Never used: Firestorm, Bulwark and Forced March\. /);
  // Rally with nobody to call and Bulwark with nothing to hold would have changed nothing
  assert.equal(idlePowersLine({ ...b, stats: { ...b.stats, captured: 0 } }, own('rally')), '');
  assert.equal(idlePowersLine({ ...b, stats: { ...b.stats, lostHome: undefined } }, own('bulwark')), '');
  assert.equal(idlePowersLine({ ...b, t: AFTER_ACTION.idleSec - 1 }, all), '', 'an attack given up at once was not lost for want of a power');
  assert.equal(idlePowersLine({ ...b, stats: { ...b.stats, sent: 0 } }, all), '', 'who sent nobody is told how to send');
});

test('a power cast in a real battle is not called unused, and one the battle refused is not called used', () => {
  const site = (id, type, owner, x) => ({ id, settlement: -1, tile: id, type, owner, troops: 30, x, y: 0 });
  const tiles = [0, 1, 2, 3].map((i) => ({ i, q: i, r: 0, x: i, y: 0, cost: 1, passable: true, region: 0, owner: i < 2 ? 0 : 2 }));
  const arena = { regionId: 0, tiles, sites: [site(0, 'camp', 0, 0), site(1, 'village', 0, 1), site(2, 'village', 2, 2), site(3, 'keep', 2, 3)], focus: { minX: 0, maxX: 3, minY: 0, maxY: 0 }, enemyFaction: 2 };
  const player = { atk: 1, def: 1, growth: 1, speed: 1, capBonus: 0, cooldownMult: 1, powers: { rally: 1, firestorm: 0, bulwark: 0, march: 1, levy: 1 } };
  const enemy = { atk: 1, def: 1, growth: 1, speed: 1, troopMult: 1, thinkSec: 2, graceSec: 20, personality: 'defensive', factionId: 2 };
  const b = createBattle(arena, player, enemy);
  const usable = (id) => player.powers[id] >= 1;
  issue(b, { type: 'power', owner: 0, power: 'levy', target: null });
  issue(b, { type: 'power', owner: 0, power: 'firestorm', target: { q: 3, r: 0 } }); // not bought: refused
  step(b, 0.05);
  assert.deepEqual(POWER_IDS.filter((id) => b.cooldowns[id] > 0), ['levy']);
  assert.equal(idlePowersLine({ ...b, t: 60, stats: { ...b.stats, sent: 9 } }, usable), 'Forced March was ready and never used: your squads arrive before the garrison has grown.');
});

test('beside the unused powers the card guesses at nothing else, but still names the settlement that broke the attack', () => {
  const shaped = (more) => ({ ...battleWith(['camp', 'village'], [-1, 2]), cooldowns: { rally: 9, firestorm: 0, bulwark: 9, march: 9, levy: 0 }, ...more });
  const lopsided = { sent: 100, lost: 100, killed: 10, captured: 1 };
  assert.match(defeatTip(shaped({ stats: lopsided, cooldowns: { levy: 5, firestorm: 5, rally: 5, march: 5, bulwark: 5 } }), world, all), /trading troops badly/, 'nothing left unused: the guess');
  assert.equal(defeatTip(shaped({ stats: lopsided }), world, all), undefined);
  assert.match(defeatTip(shaped({ stats: { ...lopsided, sent: 0 } }), world, all), /^Drag from your War Camp/);
  const b = shaped();
  casualty(b, 0, 50, 2, 1);
  assert.match(defeatTip(b, world, all), /^Your troops fell at the village of Oakmere/);
  assert.match(idlePowersLine(b, all), /^Never used: Levy and Firestorm\. /);
});

// PLAN-PHASE23 23E: "Region lost" said what it costs and never why.
test('a lost defense says why: the powers that stood unused, else attackers who were plainly more', () => {
  const lost = (own, band, more = {}) => {
    const b = battleWith(['camp', 'keep', 'village'], [-1, 0, 2]);
    b.arena.mode = 'defense';
    b.arena.sites = [{ id: 0, owner: 2, troops: band }, { id: 1, owner: 0, troops: own * 0.75 }, { id: 2, owner: 0, troops: own * 0.25 }];
    b.stats = { ...b.stats, sent: 0, captured: 0, lostHome: 40 };
    return { ...b, ...more };
  };
  assert.equal(lostDefenseLine(lost(180, 320), all), 'They were more: 320 troops against your 180. Fortifications and Muster strengthen the next defense, and a free General would lead it.');
  assert.equal(lostDefenseLine(lost(180, 320), all, { led: true }), 'They were more: 320 troops against your 180. Fortifications and Muster strengthen the next defense.', 'a General led: no advice to send one');
  assert.equal(lostDefenseLine(lost(180, 320), all, { canLead: false }), 'They were more: 320 troops against your 180. Fortifications and Muster strengthen the next defense.', 'Lone Banner: none can lead');
  assert.equal(lostDefenseLine(lost(180, 320), all, { canBuy: false }), 'They were more: 320 troops against your 180.', 'a challenge without gold: nothing to buy');
  assert.match(lostDefenseLine(lost(1800, 32000), all), /32\.0K troops against your 1\.80K\./, 'written as the game writes such numbers');
  assert.equal(lostDefenseLine(lost(200, 200), all), '', 'as strong as yours: no such claim');
  assert.equal(lostDefenseLine(lost(200, 200 * AFTER_ACTION.bandShare), all).slice(0, 14), 'They were more');
  // a defender who sent nobody has a use for every power, Rally too: the settlements are the player's from the start
  const never = { rally: 0, firestorm: 0, bulwark: 0, march: 0, levy: 0 };
  assert.match(lostDefenseLine(lost(180, 320, { cooldowns: never }), all), /^Never used: Levy, Firestorm, Rally, Bulwark and Forced March\./);
  assert.match(lostDefenseLine(lost(180, 320, { cooldowns: { ...never, levy: 9, firestorm: 9, rally: 9, march: 9 } }), all), /^Bulwark was ready and never used/);
  assert.match(lostDefenseLine(lost(180, 320, { cooldowns: never }), none), /^They were more/, 'none he could have used');
  // an attack in which nobody was sent still wants another word first
  assert.equal(idlePowersLine({ ...lost(180, 320, { cooldowns: never }), arena: { sites: [] } }, all), '');
});
