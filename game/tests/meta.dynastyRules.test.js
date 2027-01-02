// A dynasty's rules hold everywhere (PLAN-PHASE17 17J): the founding ceremony's Edict offer and next continent are drawn from the realm (each
// opening drew anew: a free reroll), a Lone Banner Duel is the Militia Captain's, and the Bounty Board draws no contract the rules forbid.
import { recruitChampion } from '../meta/generalsState.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../world/generate.js';
import { createGame } from '../meta/state.js';
import { saveTo } from '../meta/save.js';
import { edictChoices } from '../meta/edicts.js';
import { tickEvents, declineEvent, pendingEvent } from '../meta/events.js';
import { ensureBounties, bountyState } from '../meta/bounties.js';
import { createStateContainer } from '../app/stateContainer.js';
import { createEventsLoop } from '../app/eventsLoop.js';
import { createBattleManager } from '../app/battles.js';

const memoryStorage = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const world = generateWorld(5);
const LONE_BANNER = { id: null, challenges: ['loneBanner'] };
const PEACE = { id: 'peaceOfCrowns', challenges: [] };

/** A realm holding every region of tier <= 2 (as meta.events.test.js builds it). */
function realm() {
  const s = createGame(5, world, 0);
  for (const r of world.regions) if (r.tier <= 2) { s.owner[r.id] = 0; s.conqueredAt[r.id] = 0; }
  s.battles = [];
  s.gold = 1e6;
  return s;
}

/** …with a second General: one alone is asked for by no contract (PLAN-PHASE27 27B). */
function court() {
  const s = realm();
  recruitChampion(s, 2);
  assert.equal(s.generals.roster.length, 2);
  return s;
}

test('every opening of the founding ceremony, and a reload, offers the same Edicts and leads to the same continent', () => {
  const storage = memoryStorage();
  const c = createStateContainer({ storage, now: () => 1 });
  const { state } = c.newRealm(7);
  state.dynasty.level = 3;
  const seed = c.nextSeed();
  for (let i = 0; i < 5; i++) assert.equal(c.nextSeed(), seed, 'the ceremony draws the same seed each time it opens');
  const offer = edictChoices(state, seed).map((e) => e.id);
  saveTo(storage, state);
  const again = createStateContainer({ storage, now: () => 2 });
  assert.equal(again.boot(99).resumed, true);
  assert.equal(again.nextSeed(), seed, 'a reload draws it too');
  assert.deepEqual(edictChoices(again.get().state, again.nextSeed()).map((e) => e.id), offer, 'so the offer is the same');
  state.dynasty.level = 4;
  assert.notEqual(c.nextSeed(), seed, 'the next dynasty has its own');
  state.dynasty.level = 3;
  const other = createStateContainer({ storage: memoryStorage(), now: () => 1 });
  other.newRealm(8).state.dynasty.level = 3;
  assert.notEqual(other.nextSeed(), seed, 'another realm has its own');
  state.owner = c.get().world.regions.map(() => 0); // the continent is won: a dynasty can be founded
  const res = c.tryFoundDynasty({ seed: c.nextSeed(), edict: null, challenges: [] });
  assert.ok(res, 'it founds');
  assert.equal(c.get().state.seed, seed, 'on the continent of that seed');
});

/** Accepts the first Duel offered in `state`; returns the run it started. */
function acceptDuel(state) {
  let ev = null;
  for (let i = 0; i < 6 * 3600 && !ev; i++) {
    const r = tickEvents(state, world, 0, 1);
    if (r.offered) { if (r.offered.kind === 'duel') ev = r.offered; else declineEvent(state); }
  }
  assert.ok(ev, 'a Duel is offered');
  const manager = createBattleManager({ getState: () => state, getWorld: () => world });
  const loop = createEventsLoop({
    getState: () => state, getWorld: () => world, manager, services: {}, isActive: () => true,
    ui: { toasts: { update() {}, dismissId() {}, has: () => true } },
  });
  assert.equal(loop.answer(ev.id, 'accept'), true);
  assert.equal(pendingEvent(state), null);
  assert.equal(state.battles.length, 1);
  return state.battles[0];
}

test('a Duel is commanded by the nearest free General, and under Lone Banner by the Militia Captain', () => {
  assert.equal(acceptDuel(realm()).commander, 'marshal', 'the Marshal takes it');
  const s = realm();
  s.edict = LONE_BANNER;
  assert.equal(acceptDuel(s).commander, null, 'Lone Banner: no General commands it (no XP, no style, no level-ups)');
});

/** The kinds a fresh Bounty Board draws over `boards` boards of `state`. */
function kindsDrawn(state, boards = 150) {
  const kinds = new Set();
  for (let i = 0; i < boards; i++) {
    const b = bountyState(state);
    b.slots = [];
    ensureBounties(state, world);
    for (const c of b.slots) if (c) kinds.add(c.kind);
  }
  return kinds;
}

test('the Bounty Board draws only contracts the dynasty’s rules let you complete', () => {
  const plain = kindsDrawn(court());
  for (const k of ['general', 'ability', 'cleanDefense']) assert.ok(plain.has(k), `${k} is drawn in a plain dynasty`);
  const lone = court();
  lone.edict = LONE_BANNER;
  const loneKinds = kindsDrawn(lone);
  assert.ok(!loneKinds.has('general') && !loneKinds.has('ability'), `Lone Banner: no General commands, no abilities (${[...loneKinds].join(', ')})`);
  assert.ok(loneKinds.has('cleanDefense'), 'raids still come under Lone Banner');
  const peace = court();
  peace.edict = PEACE;
  const peaceKinds = kindsDrawn(peace);
  assert.ok(!peaceKinds.has('cleanDefense'), `Peace of the Crowns: no raids, so no defense to hold (${[...peaceKinds].join(', ')})`);
  assert.ok(peaceKinds.has('general') && peaceKinds.has('ability'), 'Generals still command under Peace');
});
