// What an answered offer brought (game/app/eventsLoop.js) is the answer to a press: it is posted as one (`now`, game/ui/toasts.js), or a phone holds it back until
// the rival who grumbles about the same offer has finished. Plain Node: the notices are a stand-in; tools/topLaneChecks.mjs measures it on a phone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEventsLoop } from '../app/eventsLoop.js';
import { generateWorld } from '../world/generate.js';
import { createGame } from '../meta/state.js';
import { pendingEvent } from '../meta/events.js';

const world = generateWorld(5);

function setup(gold = 1e6) {
  const state = createGame(5, world, 0);
  for (const r of world.regions) if (r.tier <= 2) { state.owner[r.id] = 0; state.conqueredAt[r.id] = 0; }
  state.battles = [];
  state.gold = gold;
  const said = []; // every notice, in the order they were posted
  const up = new Set();
  const ui = { toasts: { update: (t) => { said.push(t); if (t.id) up.add(t.id); }, dismissId: (id) => up.delete(id), has: (id) => up.has(id) } };
  const manager = { list: () => [], busy: () => ({ regions: new Set(), sites: new Set() }) };
  const loop = createEventsLoop({ getState: () => state, getWorld: () => world, manager, ui, services: {}, isActive: () => true });
  return { state, loop, said, last: () => said[said.length - 1] };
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
