// Phase 10A: one new system at a time (game/app/pacer.js) and the tutorial steps that wait for it (game/app/tutorial.js `intro`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPacer, systemsInState } from '../app/pacer.js';
import { createTutorialController } from '../app/tutorial.js';
import { createStateContainer } from '../app/stateContainer.js';
import { foundDynasty } from '../meta/progression.js';
import { serialize, deserialize } from '../meta/save.js';
import { PACING } from '../config/pacing.js';
import { TUTORIAL_STEPS, HINT_PACE } from '../scenes/timing.js';

const memoryStorage = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };

test('pacer: the first system at once, the next only after introGapSec of play, a known one always', () => {
  const state = { stats: { playSec: 10 } };
  const p = createPacer({ getState: () => state });
  assert.equal(PACING.introGapSec >= 150, true, 'about three minutes apart (the first-hour target)');
  assert.equal(p.ready('renown'), true);
  p.introduce('renown');
  assert.equal(p.ready('board'), false, 'the next waits');
  assert.equal(p.ready('renown'), true, 'a known system never waits');
  state.stats.playSec += PACING.introGapSec - 1;
  assert.equal(p.ready('board'), false);
  assert.equal(p.wait(), 1);
  state.stats.playSec += 1;
  assert.equal(p.ready('board'), true);
  p.introduce('board');
  p.introduce('board'); // a second call changes nothing
  state.stats.playSec += 5;
  assert.equal(p.ready('streak'), false, 'the clock restarted at the board');
  assert.deepEqual(p.list().map(([n]) => n), ['renown', 'board']);
});

test('pacer: a live gap (0 under the checks) and what a save already shows', () => {
  let gap = 0;
  const state = { stats: { playSec: 0 }, renown: { earned: 3 }, bounties: { unlocked: true }, boons2: { owned: [], draws: 0 }, tutorial: { seen: { H1: true, Q1: true } } };
  const p = createPacer({ getState: () => state, gapSec: () => gap });
  p.introduce('x');
  assert.equal(p.ready('y'), true, 'no wait with a zero gap');
  gap = 100;
  assert.equal(p.ready('y'), false);
  p.reset();
  assert.deepEqual(systemsInState(state).sort(), ['board', 'codex', 'renown']);
  assert.equal(p.ready('codex'), true);
  assert.equal(p.ready('y'), true, 'a restored system does not start the clock');
});

test('pacer: in a later dynasty nothing a finished continent has shown is new again (the Boon of the third win was held back, and lost to the next one)', () => {
  const c = createStateContainer({ storage: memoryStorage(), now: () => 1 });
  const { state, world } = c.newRealm(7);
  const p = createPacer({ getState: () => state });
  p.reset();
  p.introduce('streak'); // the second conquest of a first dynasty: the Boons wait their turn behind it
  assert.equal(p.ready('boons'), false);
  state.owner = world.regions.map(() => 0);
  const next = foundDynasty(state, 8, undefined, world, {});
  const q = createPacer({ getState: () => next, hold: () => true }); // (not behind the first raid's own slot either)
  q.reset();
  for (const name of ['renown', 'board', 'boons', 'deeds', 'streak', 'unrest', 'events', 'raids', 'vendetta', 'relics']) assert.equal(q.ready(name), true, `${name} waits for nothing`);
  assert.equal(q.ready('ashen'), false, 'what only a later continent has is still new');
});

test('tutorial: a step that introduces a system waits for the pacer, then introduces it', () => {
  const { state } = createStateContainer({ storage: memoryStorage(), now: () => 1 }).newRealm(7);
  state.stats.playSec = 50;
  const pacer = createPacer({ getState: () => state });
  const tut = createTutorialController({ getState: () => state, pacer });
  for (const id of ['W0', 'W1', 'W2', 'W3', 'M1']) state.tutorial.seen[id] = true;
  const facts = { scene: 'world', panelsClosed: true, cardOpen: false, battlesWon: 1, conquests: 1, settingsBtn: true, frontierCount: 3 };
  pacer.introduce('renown');
  assert.equal(tut.pick(facts), null, 'the Codex hint waits its turn');
  state.stats.playSec += PACING.introGapSec;
  const step = tut.pick(facts);
  assert.equal(step && step.id, 'H1');
  assert.equal(pacer.known('codex'), true, 'showing it introduced the Codex');
  assert.equal(tut.pick(facts).id, 'H1', 'and it keeps its turn');
  // every system step names its system
  for (const id of ['M2', 'M3', 'R1', 'V1', 'Q1', 'G2', 'L1', 'H1', 'J1', 'F4']) assert.ok(TUTORIAL_STEPS.find((d) => d.id === id).intro, `${id} has an intro`);
});

test('tutorial: a new step waits newHintGapSec after the previous new one; an urgent step and a step already shown do not', () => {
  const { state } = createStateContainer({ storage: memoryStorage(), now: () => 1 }).newRealm(7);
  state.stats.playSec = 0;
  const tut = createTutorialController({ getState: () => state, newHintGapSec: () => 10 });
  const world = { scene: 'world', panelsClosed: true, cardOpen: false, cardAttackable: false, frontierCount: 3, battlesWon: 0, conquests: 0 };
  assert.equal(tut.pick(world).id, 'W0');
  tut.markSeen('W0');
  state.stats.playSec = 4;
  assert.equal(tut.pick(world), null, 'W1 waits its turn');
  state.stats.playSec = 10;
  assert.equal(tut.pick(world).id, 'W1');
  assert.equal(tut.pick({ ...world, panelsClosed: false }), null, 'its rule stops holding');
  state.stats.playSec = 12;
  assert.equal(tut.pick(world).id, 'W1', 'a step already shown comes back without waiting');
  tut.markSeen('W1');
  for (const id of ['W2', 'W3', 'M1']) state.tutorial.seen[id] = true;
  assert.equal(tut.pick({ ...world, eventToast: true, features: { frontier: true } }).id, 'V5', 'an urgent step (an offer with a clock) never waits');
});

// A realm of a few regions with one step left to teach (and the ones named with it), and the map's facts for it, quiet for as long as a calm step wants.
const teach = (...left) => {
  const { state } = createStateContainer({ storage: memoryStorage(), now: () => 1 }).newRealm(7);
  for (const def of TUTORIAL_STEPS) if (!left.includes(def.id)) state.tutorial.seen[def.id] = true;
  const map = {
    scene: 'world', panelsClosed: true, cardOpen: false, ownCard: false, calmSec: HINT_PACE.calmSec, features: { works: true, frontier: true }, battlesWon: 5, conquests: 5, frontierCount: 4,
    ownedFrontierCount: 3, worksDue: true, worksRegion: 4, fortRegion: 4, festivalRegion: 4, raids: 1, incoming: 0, pendingPicks: 1,
  };
  return { state, map, tut: createTutorialController({ getState: () => state }) };
};

// PLAN-PHASE18 18K: "Build Works in your regions" went the moment the player opened the region it pointed at, and "Tap Build" never came (only the checks, which skip the wait, saw it).
test('tutorial: a calm step waits for a quiet map; one that leads on inside a card keeps its turn on the card of a region of yours', () => {
  const card = { cardOpen: true, calmSec: 0 };
  const onCard = TUTORIAL_STEPS.filter((d) => d.onCard).map((d) => d.id);
  assert.deepEqual(onCard, ['M3', 'F4', 'R1'], 'the hints whose later words stand on a card');
  for (const id of onCard) {
    const { map, tut } = teach(id);
    assert.equal(tut.pick({ ...map, calmSec: HINT_PACE.calmSec - 0.1 }), null, `${id} waits until the map has been quiet for long enough`);
    assert.equal(tut.pick({ ...map, ...card, ownCard: true }), null, `${id} does not come up over a card the player opened on their own`);
    assert.equal(tut.pick(map)?.id, id, `${id} comes on a quiet map`);
    assert.equal(tut.pick({ ...map, ...card, ownCard: true })?.id, id, `${id} leads on inside the card it sent the player to`);
    assert.equal(tut.pick({ ...map, ...card }), null, `${id} makes room for a rival's card`);
    assert.equal(tut.pick({ ...map, ...card, ownCard: true }), null, `${id} waits for a quiet map again after that`);
    assert.equal(tut.pick(map)?.id, id, `${id} comes back then`);
  }
  for (const id of ['M1', 'G2']) { // their words stand on the map alone
    const { map, tut } = teach(id);
    assert.equal(tut.pick(map)?.id, id);
    assert.equal(tut.pick({ ...map, ...card, ownCard: true }), null, `${id} goes when a card opens`);
  }
});

// PLAN-PHASE18 18K: an ignored "Build Works" kept its turn, and neither the first war band nor the first world event nor the first Vendetta was ever explained.
test('tutorial: an urgent step takes the turn of one that only waits for the player, which comes back after it', () => {
  const what = { F1: { incoming: 1, raidToast: true }, V5: { eventToast: true }, Q2: { incoming: 1, vendettaToast: true } };
  for (const [id, facts] of Object.entries(what)) {
    const { map, tut, state } = teach('M3', id);
    assert.equal(tut.pick(map)?.id, 'M3');
    assert.equal(tut.pick({ ...map, ...facts })?.id, id, `${id} comes although "Build Works" is up`);
    assert.equal(tut.pick({ ...map, ...facts })?.id, id, `${id} keeps its turn`);
    assert.equal(tut.pick(map)?.id, 'M3', 'the other one is back once it is over');
    tut.pick({ ...map, ...facts });
    tut.dismiss();
    assert.deepEqual([!!state.tutorial.seen[id], !!state.tutorial.seen.M3], [true, false], 'the x puts away what is on the screen');
    assert.equal(tut.pick({ ...map, ...facts })?.id, 'M3');
  }
  // it gives the turn back by itself: a player who leaves every war band to the Captain read "Press Go to defend it yourself" at each of them
  assert.deepEqual(TUTORIAL_STEPS.filter((d) => d.urgent && !(d.timeoutSec > 0 && d.timeoutSec <= 12)).map((d) => d.id), [], 'every urgent step steps aside after a few seconds on the screen');
  // both due in the same moment: the urgent one at once (no flash of the other); and one urgent step does not push another aside
  const { map, tut } = teach('M3', 'F1', 'V5');
  assert.equal(tut.pick({ ...map, ...what.V5 })?.id, 'V5');
  assert.equal(tut.pick({ ...map, ...what.V5, ...what.F1 })?.id, 'V5', 'F1 stands before V5 in the list, but V5 is up');
  // in a battle too: a lesson nobody has followed yet, and the Dragon's warning
  const battle = { scene: 'battle', live: true, t: 30, battlesBefore: 9, ownSites: 3, enemySites: 3, captured: 1, features: { supply: true, frontier: true } };
  const b = teach('C1', 'V4');
  assert.equal(b.tut.pick(battle)?.id, 'C1');
  assert.equal(b.tut.pick({ ...battle, telegraph: true, bulwarkUnlocked: true })?.id, 'V4', '"Bulwark the target!" does not wait behind the supply lines');
  assert.equal(b.tut.pick(battle)?.id, 'C1');
});

test('tutorial: the first war band is explained once, on the map or in a battle, whichever comes first', () => {
  // it had been two steps, F1 and F2, with the same words: told in the battle, and again on the map 46 s later, about the same war band
  const coming = { incoming: 1, raidToast: true };
  for (const first of ['battle', 'map']) {
    const { map, tut } = teach('F1');
    const scenes = { map: { ...map, ...coming }, battle: fight(4, coming) };
    const { text } = tut.pick(scenes[first]);
    assert.match(text, /^A war band is coming!/, `told ${first === 'map' ? 'on the map' : 'in a battle'}`);
    assert.equal(tut.pick(scenes[first === 'map' ? 'battle' : 'map'])?.text, text, 'and in the other place while it is not over');
    tut.update(12);
    for (const [where, facts] of Object.entries(scenes)) assert.equal(tut.pick(facts), null, `once told, it is not told again (${where})`);
  }
  const { map, tut } = teach('F1');
  assert.deepEqual(['battle', 'world'].map(tut.anyPending), [true, true], 'both places look out for it');
  assert.deepEqual(['battle', 'world'].map(teach('F3').tut.anyPending), [true, false], 'any other step belongs to one of them');
  assert.equal(tut.pick(fight(4, { ...coming, live: false })), null, 'not before a battle begins or after its end');
  assert.equal(tut.pick({ ...map, ...coming, raidToast: false }), null, 'not without the Go it points at');
  assert.equal(tut.pick({ ...map, ...coming, incoming: 0 }), null, 'not once it has arrived');
});

// PLAN-PHASE18 18L. A player who only drags had "Choose how much to send" over every battle from the second one on, for all of it: no Rally, no supply lines, no pause, no Firestorm was ever
// taught, and on the map "Build Works" stood for good and none of the systems after it was named.
const fight = (battle, more) => ({
  scene: 'battle', battle, live: true, t: 30, battlesBefore: battle, ownSites: 3, enemySites: 3, captured: 1, rallyReady: true, firestormReady: true, levyReady: true, marchReady: true, bulwarkReady: true, onRoad: true, underAttack: true, selectedCount: 2,
  features: { supply: true, frontier: true }, ...more,
});
test('tutorial: a lesson nobody follows leaves the battle to the player, and the next battle brings the next one', () => {
  const lessons = TUTORIAL_STEPS.filter((d) => d.lesson).map((d) => d.id);
  assert.deepEqual(lessons, ['B2', 'B4', 'B5', 'C1', 'C3', 'P3', 'P1', 'P2', 'P4', 'P5'], 'the controls of a battle');
  const { state, tut } = teach(...lessons, 'C2');
  lessons.forEach((id, i) => {
    const facts = fight(i + 1);
    assert.equal(tut.pick(facts)?.id, id, `battle ${i + 1} teaches ${id}`);
    tut.update(HINT_PACE.lessonSec - 0.1);
    assert.equal(tut.pick(facts)?.id, id, 'its time is not up yet');
    tut.update(0.2);
    assert.equal(state.tutorial.seen[id], true, 'now it is');
    assert.equal(tut.pick(facts), null, `${id} is the one control of its battle`);
    if (id !== 'B2') return;
    // what is no control still comes: why an order was refused, at the refusal
    const refused = fight(1, { hasBlocked: true, noRouteSeen: true });
    assert.equal(tut.pick(refused)?.id, 'C2');
    tut.update(6);
    assert.equal(tut.pick(refused), null);
  });
  // the rest belongs to that battle: of two at once, the other may teach
  const two = teach('B2', 'B4');
  two.tut.pick(fight(4)); two.tut.update(HINT_PACE.lessonSec);
  assert.equal(two.tut.pick(fight(4)), null);
  assert.equal(two.tut.pick(fight(5))?.id, 'B4');
  assert.equal(two.tut.pick(fight(4)), null, 'and back in the first one it is quiet still');
  // and what ends without being a control leaves the battle its lesson
  const keep = teach('B3', 'B4');
  assert.equal(keep.tut.pick(fight(4))?.id, 'B3');
  keep.tut.update(10);
  assert.equal(keep.tut.pick(fight(4))?.id, 'B4');
  // a player who does what a lesson says gets the next one in the same battle, and so does one who puts it away
  for (const done of [(t) => t.notify('sizeChanged'), (t) => t.dismiss()]) {
    const one = teach('B2', 'B4');
    one.tut.pick(fight(4)); one.tut.update(20); done(one.tut);
    assert.equal(one.tut.pick(fight(4))?.id, 'B4');
  }
});

// PLAN-PHASE20 20D: a realm begun after a Reset had no hint until it had been played for as long as the old one; and a lesson that ran out in the old realm's
// battle 4 left the new one's battle 4 without any.
test('tutorial: another realm (a Reset, an import) begins from nothing', () => {
  const realm = (...left) => {
    const { state } = createStateContainer({ storage: memoryStorage(), now: () => 1 }).newRealm(7);
    if (left.length) for (const def of TUTORIAL_STEPS) if (!left.includes(def.id)) state.tutorial.seen[def.id] = true;
    return state;
  };
  let state = realm();
  const tut = createTutorialController({ getState: () => state, newHintGapSec: () => 10 });
  const map = { scene: 'world', panelsClosed: true, cardOpen: false, cardAttackable: false, frontierCount: 3, battlesWon: 0, conquests: 0 };
  state.stats.playSec = 7200;
  assert.equal(tut.pick(map).id, 'W0', 'the old realm shows a hint, two hours in');
  state = realm();
  state.stats.playSec = 0;
  tut.reset();
  assert.equal(tut.current, null, 'it does not stand over the new one');
  assert.equal(tut.pick(map)?.id, 'W0', 'whose own first hint comes at once');
  tut.markSeen('W0');
  assert.equal(tut.pick(map), null, 'and the second waits for its turn after it');
  state.stats.playSec = 10;
  assert.equal(tut.pick(map).id, 'W1');
  for (const which of ['one realm', 'the next']) {
    state = realm('B2', 'B4');
    tut.reset();
    assert.equal(tut.pick(fight(4))?.id, 'B2', `${which}: a lesson in its battle 4`);
    tut.update(HINT_PACE.lessonSec);
    assert.equal(tut.pick(fight(4)), null, 'which it was the only one of');
  }
});

test('tutorial: a hint about something the game goes on without ends by itself, and the systems after it are named', () => {
  assert.deepEqual(TUTORIAL_STEPS.filter((d) => d.timeoutSec == null).map((d) => d.id), ['W2', 'W3', 'B1', 'M1', 'M4', 'D1', 'K1'], 'the steps without an end: how to attack, the War Council, the next dynasty, and two lines on cards');
  const { state, map, tut } = teach('M3', 'V1');
  const facts = { ...map, featureRegion: 9 };
  // in pieces: the player opens a rival's card again and again
  for (let i = 0; i < 8; i++) {
    assert.equal(tut.pick(facts)?.id, 'M3', `visit ${i + 1}: "Build Works" is up`);
    tut.update(HINT_PACE.systemSec / 8 + 0.01);
    if (i < 7) assert.equal(tut.pick({ ...facts, cardOpen: true, calmSec: 0 }), null);
  }
  assert.equal(state.tutorial.seen.M3, true, 'the pieces add up');
  assert.equal('sec' in state.tutorial, false, 'and nothing is kept of a hint that is over');
  assert.equal(tut.pick(facts)?.id, 'V1');
});

test('tutorial: a hint about a region that is not on the screen gives its turn to the next one', () => {
  // its bubble is hidden then and its time stands still: a player who looked at another coast got no hint at all
  const { map, tut } = teach('M3', 'H1');
  const facts = { ...map, settingsBtn: true };
  const elsewhere = { ...facts, outOfView: (id) => id === map.worksRegion };
  assert.equal(tut.pick(facts)?.id, 'M3');
  assert.equal(tut.pick(elsewhere)?.id, 'H1', 'a hint about a button is in view everywhere');
  assert.equal(tut.pick({ ...elsewhere, settingsBtn: false }), null);
  assert.equal(tut.pick({ ...facts, settingsBtn: false })?.id, 'M3', 'and it comes when its region is in view again');
  // on the card of the region it leads on, wherever the region's name is under that card
  for (const id of ['M3', 'F4', 'R1']) {
    const on = teach(id);
    assert.equal(on.tut.pick(on.map)?.id, id);
    assert.equal(on.tut.pick({ ...on.map, cardOpen: true, calmSec: 0, ownCard: true, outOfView: () => true })?.id, id, `${id} on its card`);
    assert.equal(teach(id).tut.pick({ ...on.map, outOfView: () => true }), null, `${id} does not begin out of view`);
  }
});

test("tutorial: a hint's time is kept with the realm, and stands still while nobody is there or the player is doing what it says", () => {
  // most visits to an idle game are shorter than a hint's time
  const first = teach('M3', 'V1');
  first.tut.pick(first.map); first.tut.update(HINT_PACE.systemSec - 1);
  const later = deserialize(serialize(first.state));
  assert.equal(later.tutorial.sec.M3, HINT_PACE.systemSec - 1);
  const again = createTutorialController({ getState: () => later });
  assert.equal(again.pick(first.map)?.id, 'M3');
  again.update(1.1);
  assert.equal(later.tutorial.seen.M3, true, 'the second visit counts on from the first');
  // nobody there: the game was left open, and what nobody read counted as read
  const away = teach('V1');
  const facts = { ...away.map, featureRegion: 9 };
  away.tut.pick(facts);
  away.tut.update(9.9, HINT_PACE.hereSec);
  for (let i = 0; i < 100; i++) away.tut.update(1, HINT_PACE.hereSec + 1);
  assert.equal(away.tut.pick(facts)?.id, 'V1', 'it waits for somebody to come back');
  away.tut.update(0.2, 0);
  assert.equal(away.state.tutorial.seen.V1, true);
  // whoever watches a battle is there: a player who finds nothing to do in it does not touch it either, and then it is "Stuck?" that has to come
  const stuck = teach('C2');
  const refused = fight(4, { hasBlocked: true, noRouteSeen: true });
  assert.equal(stuck.tut.pick(refused)?.id, 'C2');
  stuck.tut.update(6, 1000);
  assert.equal(stuck.tut.pick(refused), null, 'a hint in a battle ends although nobody touches the screen');
  // the player is doing it: "Tap Build" stays on the card for as long as the card is open, "Now pick where everyone goes" while Rally waits for its target
  for (const id of ['M3', 'F4', 'R1']) {
    const { state, map, tut } = teach(id);
    const card = { ...map, cardOpen: true, calmSec: 0, ownCard: true };
    tut.pick(map); tut.update(5); tut.pick(card);
    tut.update(100);
    assert.equal(tut.pick(card)?.id, id, `${id} leads on for as long as the player follows it`);
    tut.pick({ ...map, cardOpen: true, calmSec: 0 }); tut.pick(map); // closed, and the map is quiet again
    tut.update(HINT_PACE.systemSec - 5);
    assert.equal(state.tutorial.seen[id], true, `${id} ends when nobody does`);
  }
  const rally = teach('B5');
  rally.tut.pick(fight(3)); rally.tut.pick(fight(3, { aiming: true })); rally.tut.update(100);
  assert.equal(rally.tut.pick(fight(3, { aiming: true }))?.id, 'B5');
  rally.tut.pick(fight(3)); rally.tut.update(HINT_PACE.lessonSec);
  assert.equal(rally.tut.pick(fight(3)), null, 'put away again, Rally has the time of any lesson');
});
