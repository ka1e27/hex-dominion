// What an answered offer brought (game/app/eventsLoop.js) is the answer to a press: it is posted as one (`now`, game/ui/toasts.js), or a phone holds it back until
// the rival who grumbles about the same offer has finished. Plain Node: the notices are a stand-in; tools/topLaneChecks.mjs measures it on a phone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEventsLoop } from '../app/eventsLoop.js';
import { generateWorld } from '../world/generate.js';
import { createGame } from '../meta/state.js';
import { pendingEvent } from '../meta/events.js';
import { EVENTS } from '../config/events.js';

const world = generateWorld(5);

function setup(gold = 1e6) {
  const state = createGame(5, world, 0);
  for (const r of world.regions) if (r.tier <= 2) { state.owner[r.id] = 0; state.conqueredAt[r.id] = 0; }
  state.battles = [];
  state.gold = gold;
  const at = { battle: false };
  const said = []; // every notice, in the order they were posted
  const up = new Set();
  const ui = { toasts: { update: (t) => { said.push(t); if (t.id) up.add(t.id); }, dismissId: (id) => up.delete(id), has: (id) => up.has(id) } };
  const manager = { list: () => [], busy: () => ({ regions: new Set(), sites: new Set() }) };
  const loop = createEventsLoop({ getState: () => state, getWorld: () => world, manager, ui, services: {}, isActive: () => true, inBattle: () => at.battle });
  return { at, state, loop, said, last: () => said[said.length - 1], offered: () => up.has('world-event'), close: () => up.delete('world-event') };
}

const ANSWERS = [
  ['deserters', 'raid', /thin .+ next raid/],
  ['deserters', 'muster', /militias stand full/],
  ['harvest', 'accept', /Harvest Festival begins/],
  ['shipwreck', 'salvage', /salvaged: \+120 gold/],
  ['shipwreck', 'leave', /nothing but driftwood/],
];
for (const [kind, choice, words] of ANSWERS) {
  test(`${kind}, answered with "${choice}": what it brought is said at once`, () => {
    const { state, loop, last } = setup();
    let ev = null;
    if (kind === 'shipwreck') { // (offered on an archipelago only)
      loop.devOffer('harvest');
      ev = { id: 'wreck', kind, regionId: 0, gold: 120, relicChance: 0, text: 'A wreck.', expiresAt: 1e6 };
      state.worldEvents.pending = ev;
    } else {
      ev = loop.devOffer(kind);
      assert.ok(ev, `${kind} are offered`);
      assert.ok(!last().now, 'the offer itself is news: it waits like any other');
    }
    assert.equal(loop.answer(ev.id, choice), true);
    assert.equal(pendingEvent(state), null, 'it is answered');
    assert.match(last().message, words);
    assert.equal(last().now, true, `"${last().message}" waits behind no rival's words`);
  });
}

test('an offer that nobody answered is news when it is over', () => {
  const { state, loop, last } = setup();
  const ev = loop.devOffer('harvest');
  state.worldEvents.activeSec = ev.expiresAt - 0.5;
  loop.tick(1);
  assert.equal(pendingEvent(state), null);
  assert.match(last().message, /without a festival/);
  assert.ok(!last().now, 'no press asked for it');
});

test('the Harvest offer comes back after "The festival costs ... gold", unless the player has asked for it, and closed it, meanwhile (PLAN-PHASE17 17AE)', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const seconds = (loop, n) => { for (let i = 0; i < n; i++) { loop.tick(1); t.mock.timers.tick(1000); } };
  const poor = () => {
    const p = setup(0);
    const ev = p.loop.devOffer('harvest');
    p.loop.tick(1);
    p.press = () => { p.close(); return p.loop.answer(ev.id, 'accept'); }; // (a press on a notice's button takes the notice away)
    return p;
  };
  const a = poor();
  assert.equal(a.press(), false);
  assert.match(a.last().message, /^The festival costs .+ gold\.$/);
  assert.equal(a.offered(), false);
  seconds(a.loop, 2);
  assert.equal(a.offered(), false, 'what it costs is said first');
  seconds(a.loop, 1);
  assert.equal(a.offered(), true, 'then the offer is there again');
  assert.equal(a.last().action.label.startsWith('Hold the festival'), true);
  seconds(a.loop, 3);
  assert.equal(a.offered(), true, 'and stays, counting down');

  const b = poor();
  b.press();
  seconds(b.loop, 1);
  assert.equal(b.loop.reopen(), true, 'by its envelope it is there at once');
  assert.equal(b.offered(), true);
  b.close();
  seconds(b.loop, 4);
  assert.equal(b.offered(), false, 'closed after that, it stays closed');

  const c = poor();
  c.press();
  seconds(c.loop, 1);
  c.loop.answer(c.state.worldEvents.pending.id, 'decline');
  seconds(c.loop, 4);
  assert.equal(c.offered(), false, 'and one that was answered does not come back');

  const d = poor();
  d.press();
  d.loop.answer(d.state.worldEvents.pending.id, 'decline');
  assert.equal(d.loop.devOffer('merchant').kind, 'merchant');
  seconds(d.loop, 1);
  assert.equal(d.offered(), true);
  d.close();
  seconds(d.loop, 4);
  assert.equal(d.offered(), false, 'nor does it bring back another offer that was closed meanwhile');
});

// PLAN-PHASE23 23E: a merchant's offer lay over the top of a phone's battle for its whole 90 s.
test('an open offer leaves the screen for a battle, waits with its time standing still, and is back with the map', () => {
  const { at, state, loop, offered, last } = setup();
  const ev = loop.devOffer('merchant');
  loop.tick(1);
  assert.ok(offered());
  const left = ev.expiresAt - state.worldEvents.activeSec;
  at.battle = true;
  for (let i = 0; i < 300; i++) { loop.tick(1); assert.ok(!offered(), 'nothing of it over the battle'); }
  assert.equal(pendingEvent(state), ev, 'it has not run out');
  assert.ok(Math.abs(ev.expiresAt - state.worldEvents.activeSec - left) < 1e-6, `${left} s were left, and still are`);
  at.battle = false;
  loop.tick(0.1);
  assert.ok(offered());
  assert.match(last().message, new RegExp(` ${Math.ceil(left - 0.1)} s\\.$`));
  for (let i = 0; i < left + 1; i++) loop.tick(1);
  assert.equal(pendingEvent(state), null, 'and runs out on the map');
});

test('an offer the player had closed stays closed after a battle; the news of a Plague may stand over one', () => {
  const { at, state, loop, offered, close } = setup();
  loop.devOffer('merchant');
  loop.tick(1);
  close();
  loop.tick(1);
  at.battle = true;
  loop.tick(1);
  at.battle = false;
  loop.tick(1);
  assert.ok(pendingEvent(state) && !offered());
  const two = setup();
  two.loop.devOffer('plague');
  two.at.battle = true;
  two.loop.tick(1);
  assert.ok(two.offered(), 'it is one line, and goes by itself');
});

test('an offer that falls due during a battle comes a moment after the map is back', () => {
  const { at, state, loop, offered } = setup();
  loop.tick(0);
  const e = state.worldEvents;
  e.activeSec = EVENTS.graceSec + 10;
  e.nextAt = e.activeSec + 5;
  at.battle = true;
  for (let i = 0; i < 60; i++) loop.tick(1);
  assert.equal(pendingEvent(state), null, 'none during the battle');
  at.battle = false;
  for (let i = 1; i < EVENTS.afterBattleSec; i++) loop.tick(1);
  assert.ok(!pendingEvent(state), 'not in the same moment as what the battle brought');
  loop.tick(1);
  assert.ok(pendingEvent(state) && offered());
});
