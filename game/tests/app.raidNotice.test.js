// The notice of an incoming raid (game/app/frontierLoop.js): its countdown is written once a second, but once the player has closed it, it stays away until the
// band arrives, or until Go is pressed on the region's card (it came back within a second, for the 45 s of a raid and the 90 s of a Vendetta).
// Plain Node: the column of notices is a stand-in that keeps what is on the screen; tools/defenseChecks.mjs presses the real one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFrontierLoop } from '../app/frontierLoop.js';
import { generateWorld } from '../world/generate.js';
import { createGame } from '../meta/state.js';
import { ensureFrontier, borderingRivals, estimateDefense } from '../meta/frontier.js';
import { ensureGenerals, recruitChampion } from '../meta/generals.js';
import { FRONTIER } from '../config/frontier.js';

const world = generateWorld(5);

/** A realm of 18 regions with three rivals at its borders, its raids' loop, and what the notices show. */
function setup() {
  const state = createGame(5, world, 0);
  for (const r of world.regions) if (r.tier <= 2) { state.owner[r.id] = 0; state.conqueredAt[r.id] = 0; }
  state.battles = [];
  const f = ensureFrontier(state);
  f.activeSec = FRONTIER.graceSec + 1;
  f.nextCheckAt = 1e9; // no raid of its own accord
  const shown = new Map(); // id -> the notice as it was last posted
  const ui = { toasts: { update: (t) => shown.set(t.id, t), dismissId: (id) => shown.delete(id) } };
  const manager = { list: () => [], busy: () => ({ regions: new Set(), sites: new Set() }), start: (run) => ({ ...run, id: 7 }) };
  const loop = createFrontierLoop({ getState: () => state, getWorld: () => world, manager, ui, services: {}, isActive: () => true });
  /** A real press on the x of ui/toasts.js: the notice goes, and its owner is told. */
  const close = (id) => { const t = shown.get(id); shown.delete(id); t.onClose?.(); };
  const text = (id) => shown.get(id)?.message ?? null;
  return { state, loop, close, text, wait: (sec) => { for (let i = 0; i < sec; i++) loop.tick(1); } };
}

for (const kind of ['raid', 'Vendetta']) {
  test(`a ${kind}'s notice counts down in place; closed with its x, it stays closed until the band arrives`, () => {
    const { state, loop, close, text, wait } = setup();
    const raid = kind === 'raid' ? loop.devRaid(null, { sec: 20 }) : loop.devVendetta(undefined, { sec: 20 });
    assert.ok(raid, `a ${kind} sets out`);
    const id = `raid-${raid.id}`;
    const first = text(id);
    wait(2);
    assert.ok(first && text(id) && text(id) !== first, `it counts down (${first} -> ${text(id)})`);
    close(id);
    wait(12);
    assert.equal(text(id), null, 'closed: the countdown does not bring it back');
    assert.ok(loop.incomingOn(raid.toRegionId), "the region's card still says who comes and when");
    assert.ok(state.frontier.incoming.includes(raid), 'the band still marches');
    wait(8);
    assert.match(text(id) || '', /is under attack/, 'its arrival is news again');
  });
}

test("another raid's notice is not closed with it", () => {
  const { state, loop, close, text, wait } = setup();
  const a = loop.devRaid(null, { sec: 30 });
  const to = borderingRivals(state, world).flatMap((r) => r.pairs).map((p) => p.to).find((r) => r !== a.toRegionId);
  const b = loop.devRaid(to, { sec: 30 });
  assert.ok(b, 'two bands on their way');
  close(`raid-${a.id}`);
  wait(3);
  assert.equal(text(`raid-${a.id}`), null);
  assert.match(text(`raid-${b.id}`), /in 2[67] s/, 'the other one counts on');
});

test("Go on the region's card brings a closed notice back: it says that you will be taken there", () => {
  const { loop, close, text, wait } = setup();
  const raid = loop.devRaid(null, { sec: 20 });
  const id = `raid-${raid.id}`;
  close(id);
  wait(2);
  assert.equal(text(id), null);
  loop.go(raid.id);
  wait(1);
  assert.match(text(id) || '', /You will be taken there/);
});

test('another realm starts with nothing closed', () => {
  const { state, loop, close, text, wait } = setup();
  const raid = loop.devRaid(null, { sec: 20 });
  close(`raid-${raid.id}`);
  loop.reset(); // main.js applyWorld
  state.frontier.incoming = [{ ...raid }];
  wait(1);
  assert.ok(text(`raid-${raid.id}`), 'a raid that has the same number there is told');
});

test('who holds against a raid is named, and the odds on the card are theirs: a General, or the Militia Captain when none is free (PLAN-PHASE19 19G)', () => {
  for (const hurt of [false, true]) {
    const { state, loop, text, wait } = setup();
    const marshal = ensureGenerals(state).roster[0];
    if (hurt) marshal.woundedUntil = Date.now() + 1e7;
    const raid = loop.devRaid(null, { sec: 10, mult: 0.4 });
    const own = estimateDefense(state, world, raid.toRegionId, raid, { general: marshal, nowMs: Date.now() }).winChance;
    const captain = estimateDefense(state, world, raid.toRegionId, raid, { nowMs: Date.now() }).winChance;
    assert.ok(own > captain + 0.05, 'the Marshal holds better');
    const said = loop.incomingOn(raid.toRegionId).estimate.winChance;
    assert.ok(Math.abs(said - (hurt ? captain : own)) < 0.02, `${said}, of ${own} and ${captain}`); // (the clock runs on between the two readings)
    wait(10);
    assert.ok(text(`raid-${raid.id}`).includes(`is under attack: ${hurt ? 'your Militia Captain' : marshal.name} holds it.`), text(`raid-${raid.id}`));
  }
});

test('the General sent when a raid was announced holds it, though another has come nearer since; under Lone Banner the Militia Captain does', () => {
  for (const alone of [false, true]) {
    const { state, loop, text, wait } = setup();
    if (alone) state.edict = { v: 1, id: null, challenges: ['loneBanner'], scoutsUsed: 0 };
    const marshal = ensureGenerals(state).roster[0];
    const raid = loop.devRaid(null, { sec: 10, mult: 0.4 });
    assert.equal(loop.commanderOf(raid.id), 'marshal');
    recruitChampion(state, 3).regionId = raid.toRegionId;
    wait(10);
    assert.ok(text(`raid-${raid.id}`).includes(`is under attack: ${alone ? 'your Militia Captain' : marshal.name} holds it.`), text(`raid-${raid.id}`));
  }
});
