// The first Boon of a realm waits its turn (one new system at a time, game/app/pacer.js), and no win's Boon is lost over it (PLAN-PHASE17 17Z).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBoons } from '../app/boons.js';
import { createPacer } from '../app/pacer.js';
import { createStateContainer } from '../app/stateContainer.js';
import { offerBoons } from '../meta/boons.js';
import { PACING } from '../config/pacing.js';

/** The Boon glue on a brand-new realm, with the real pacer and stand-ins for the interface: `win()` is a watched battle that brings a Boon. */
function realm() {
  const m = new Map();
  const storage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  const { state, world } = createStateContainer({ storage, now: () => 1 }).newRealm(7);
  const said = []; const drafts = [];
  const boonDraft = { open: false, update: (d) => { boonDraft.data = d; }, show: () => { boonDraft.open = true; drafts.push(boonDraft.data); }, hide: () => { boonDraft.open = false; }, celebrate: (id, done) => done() };
  const ui = { toasts: { update: (t) => said.push(t.message), dismissId() {} }, boonDraft, relicClaim: { playing: false, play() {} }, duoReveal: { playing: false, play() { this.playing = true; } } };
  const pacer = createPacer({ getState: () => state });
  const had = globalThis.document; const page = { dialog: false };
  globalThis.document = { documentElement: { hasAttribute: () => page.dialog } }; // (tick() asks whether a dialog is open)
  const boons = createBoons({ getState: () => state, getWorld: () => world, ui, services: { pacer }, sfx: null, tutorial: null });
  const done = () => { globalThis.document = had; };
  return {
    state, world, pacer, boons, said, drafts, boonDraft, done, page, ui,
    chip: () => !!boons.hudData().boonPending,
    pass(sec) { state.stats.playSec += sec; boons.tick('world'); },
    win() {
      const before = boons.snapshot();
      boons.tick('battle'); offerBoons(state, world); boons.tick('battle');
      let left = false;
      boons.afterBattle({ before, regionName: 'Fenhold' }, () => { left = true; });
      return () => left;
    },
    pick() { const id = boonDraft.data.choices[0].id; boons.onPick(id); boons.tick('world'); return id; },
  };
}

test('two wins while the Boons wait their turn: both Boons come, one after the other', () => {
  const r = realm();
  try {
    r.pacer.introduce('streak'); // just now: nothing new for a while
    for (let i = 0; i < 2; i++) {
      const left = r.win();
      assert.ok(left() && !r.boonDraft.open, 'the result card leads straight to the map');
      r.pass(20);
      assert.equal(r.chip(), false, 'no chip yet');
    }
    assert.deepEqual(r.said, [], 'and no word');
    r.pass(PACING.introGapSec);
    assert.deepEqual(r.said, ['A Boon awaits: tap the Boon chip to choose it.']);
    assert.ok(r.chip());
    r.boons.openPending();
    assert.equal(r.drafts.length, 1);
    assert.equal(r.drafts[0].note, '', 'no pick was missed');
    const first = r.pick();
    assert.deepEqual(r.said.slice(1), ['Another Boon awaits: tap the Boon chip to choose it.'], 'the one that was overtaken comes now');
    assert.ok(r.chip());
    r.boons.openPending();
    assert.equal(r.drafts[1].choices.length, 3);
    assert.equal(r.drafts[1].note, '');
    assert.ok(!r.drafts[1].choices.some((c) => c.id === first));
    r.pick();
    r.pass(5);
    assert.equal(r.state.boons2.owned.length, 2, 'two wins, two Boons');
    assert.equal(r.chip(), false);
    assert.equal(r.said.length, 2, 'nothing more to say');
  } finally { r.done(); }
});

test('what is owed comes on a calm map: not over a battle, a dialog or the reveal of a Duo', () => {
  const r = realm();
  try {
    r.pacer.introduce('streak');
    r.win(); r.win();
    r.pass(PACING.introGapSec);
    r.boons.openPending();
    r.state.boons2.pending.choices[0] = 'pathfinder'; r.state.boons2.owned.push('hitAndRun'); // the pick completes a Duo: Lightning War
    r.boons.onPick('pathfinder');
    assert.ok(r.ui.duoReveal.playing, '(control) the reveal plays');
    r.boons.tick('world');
    assert.equal(r.said.length, 1, 'nothing over the reveal');
    r.ui.duoReveal.playing = false; r.boons.onDuoDone();
    r.boons.tick('battle');
    assert.equal(r.said.length, 1, 'nothing over a battle');
    r.page.dialog = true; r.boons.tick('world');
    assert.equal(r.said.length, 1, 'nothing under a dialog');
    r.page.dialog = false; r.boons.tick('world');
    assert.match(r.said[1], /^Another Boon awaits/);
  } finally { r.done(); }
});

test('the second win comes once the wait is over: its own draft follows the victory, then the first win\'s', () => {
  const r = realm();
  try {
    r.pacer.introduce('streak');
    r.win();
    r.state.stats.playSec += PACING.introGapSec; // the next battle lasts longer than the wait (nothing is announced over a battle)
    r.boons.tick('battle');
    assert.deepEqual(r.said, []);
    const left = r.win();
    assert.ok(r.boonDraft.open && !left(), 'the draft follows the result card');
    r.pick();
    assert.ok(left(), 'then the map');
    assert.deepEqual(r.said, ['Another Boon awaits: tap the Boon chip to choose it.']);
    r.boons.openPending();
    r.pick();
    assert.equal(r.state.boons2.owned.length, 2);
  } finally { r.done(); }
});

test('an offer the player was told of is the player\'s to miss: a notice and a chip are enough', () => {
  const r = realm();
  try {
    r.pacer.introduce('streak');
    offerBoons(r.state, r.world); r.boons.tick('world'); // (a battle nobody watched)
    assert.deepEqual(r.said, [], 'kept back at first');
    r.pass(PACING.introGapSec);
    assert.ok(r.said.length === 1 && r.chip(), 'then told');
    r.win();
    assert.equal(r.state.boons2.pending.missed, true);
    r.pick();
    r.pass(5);
    assert.equal(r.state.boons2.owned.length, 1);
    assert.equal(r.chip(), false, 'nothing is owed');
  } finally { r.done(); }
});

test('an offer that was shown and put off is replaced by the next one, and the card says so (as before)', () => {
  const r = realm();
  try {
    r.win();
    assert.ok(r.boonDraft.open, 'nothing holds the first one back');
    r.boons.onLater();
    r.win();
    assert.ok(r.boonDraft.open);
    r.pick();
    r.pass(5);
    assert.equal(r.state.boons2.owned.length, 1);
    assert.equal(r.chip(), false, 'the one put off is gone');
    r.win(); r.boons.onLater(); r.win();
    assert.match(r.boonDraft.data.note, /missed/, 'from the second Boon on the card says so');
  } finally { r.done(); }
});

test('a challenge promises no Boon: the strip shows those it deals itself, and never says that a win brings one (PLAN-PHASE17 17AF)', () => {
  const r = realm();
  try {
    r.state.stats.battlesWon = 2;
    assert.deepEqual(r.boons.realmData().boonStrip, { owned: [], pending: false }, 'a realm: "Win a battle marked Fair or harder to choose your first Boon"');
    r.state.challenge = { v: 1, kind: 'scenario', id: 'kingmaker' };
    assert.equal(r.boons.realmData().boonStrip, null, 'no Boon will come here');
    r.boons.devGrant(['engineers']);
    assert.deepEqual(r.boons.realmData().boonStrip.owned.map((b) => b.id), ['engineers'], 'its own is shown');
  } finally { r.done(); }
});

test('the claim of a Relic knows a challenge from a realm (PLAN-PHASE17 17AF)', () => {
  const claims = [];
  for (const challenge of [undefined, { v: 1, kind: 'scenario', id: 'kingmaker' }]) {
    const r = realm();
    try {
      if (challenge) r.state.challenge = challenge;
      r.ui.relicClaim.play = (v) => claims.push(v);
      r.boons.tick('world');
      r.state.relics.owned.push('hornOfAges');
      r.boons.tick('world');
    } finally { r.done(); }
  }
  assert.deepEqual(claims.map((c) => [c.id, c.challenge]), [['hornOfAges', false], ['hornOfAges', true]]);
});
