// Unrest gives a player with nothing to fight a region that can be fought, and it stays one (PLAN-PHASE19 19E). It read Fair for 10 to 50 s, recovered, read Hard for
// 90 s more, and so on in a circle; nobody was told. (The first rules of Unrest: meta.phase11.test.js; in the game itself: tools/labelMarkChecks.mjs step 7.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../world/generate.js';
import { createGame } from '../meta/state.js';
import { attackableFrontier, conquer, difficulty } from '../meta/progression.js';
import { tickUnrest, calmUnrest, unrestInfo, unrestThin } from '../meta/unrest.js';
import { bestFreeGeneral } from '../meta/generals.js';
import { commanderFor } from '../meta/edicts.js';
import { UNREST } from '../config/unrest.js';
import { createUnrestLoop } from '../app/unrestLoop.js';

const STEP = 5;
const label = (state, world, id) => {
  const g = bestFreeGeneral(state, world, id, 0);
  const d = difficulty(state, world, id, { commander: commanderFor(state, g ? g.id : null) });
  return d.surrender ? 'Easy' : d.label;
};
const good = (l) => l === 'Easy' || l === 'Fair';
const readable = (state, world) => attackableFrontier(state, world).filter((id) => good(label(state, world, id)));

/** A realm that has taken all it could, on `seed`: nothing left reads Easy or Fair, but one region would, thinned a little. */
function wall(seed) {
  const world = generateWorld(seed);
  const state = createGame(seed, world, 0);
  for (let k = 0; k < 40; k++) { const [id] = readable(state, world); if (id == null) break; conquer(state, world, id, 0); }
  const ups = ['recruitment', 'steel', 'armour', 'muster'];
  for (let k = 0; k < 60; k++) { // as strong an army as leaves the wall standing
    const u = ups[k % 4];
    state.upgrades[u] = (state.upgrades[u] || 0) + 1;
    if (readable(state, world).length) { state.upgrades[u] -= 1; break; }
  }
  assert.equal(readable(state, world).length, 0, `seed ${seed}: a wall`);
  return { world, state };
}
/** Runs the clock for `sec`; returns what it told, as [second, kind, region]. */
function run(state, world, sec) {
  const told = [];
  for (let t = STEP; t <= sec; t += STEP) {
    const out = tickUnrest(state, world, STEP, 0);
    for (const k of ['started', 'eased']) if (out[k] != null) told.push([t, k, out[k]]);
  }
  return told;
}

test('a region that has thinned until it reads Fair stays so, and is told once', () => {
  for (const seed of [2, 4, 7, 11, 20]) {
    const { world, state } = wall(seed);
    const told = run(state, world, 300);
    assert.deepEqual(told.map((x) => x[1]), ['started', 'eased'], `seed ${seed}`);
    const [[, , id], [, , eased]] = told;
    assert.equal(eased, id);
    assert.deepEqual(readable(state, world), [id], 'it alone can be fought');
    const thin = unrestThin(state, id);
    assert.ok(thin > 0 && thin < UNREST.max, `thinned by ${thin}, no more than it took`);
    for (let k = 0; k < 360; k++) { // half an hour
      assert.deepEqual(tickUnrest(state, world, STEP, 0), { started: null, eased: null });
      assert.ok(good(label(state, world, id)), `seed ${seed}: still beatable after ${k * STEP} s`);
    }
    assert.equal(unrestThin(state, id), thin, 'neither thinner nor recovering');
  }
});

test('its card says what is going on: thinning, thinned, recovering', () => {
  const { world, state } = wall(12); // (a wall that takes more than the first step)
  const words = (id) => { const i = unrestInfo(state, id); return i && [i.thinning, i.text.replace(/\d+/, 'N')]; };
  run(state, world, UNREST.idleSec + STEP);
  const id = state.unrest.target;
  assert.deepEqual(words(id), [true, 'Unrest: its garrisons are thinning (−N%)']);
  run(state, world, 200);
  assert.deepEqual(words(id), [true, 'Unrest: its garrisons have thinned (−N%)']);
  calmUnrest(state, id);
  run(state, world, STEP);
  assert.deepEqual(words(id), [false, 'Unrest: its garrisons are recovering (−N%)']);
  // as thin as a region gets, and still too strong: it has thinned too
  state.unrest = { idleSec: 1e4, target: id, thin: { [id]: UNREST.max }, toasted: true };
  assert.deepEqual(words(id), [true, 'Unrest: its garrisons have thinned (−N%)']);
});

test('it lets go when it is attacked, or when another region can be fought', () => {
  const { world, state } = wall(7);
  run(state, world, 300);
  const id = state.unrest.target;
  const thin = unrestThin(state, id);
  calmUnrest(state, id);
  const told = run(state, world, 60);
  assert.ok(unrestThin(state, id) < thin, 'attacked: it recovers');
  assert.deepEqual(told, []);
  assert.deepEqual(run(state, world, 300).map((x) => x[1]), ['started', 'eased'], 'and with nothing else to fight it comes to that again');
  // the army grows: another region reads Fair by itself
  const thin2 = unrestThin(state, id);
  for (let k = 0; k < 60 && readable(state, world).every((i) => i === id); k++) state.upgrades.recruitment = (state.upgrades.recruitment || 0) + 1;
  assert.ok(readable(state, world).some((i) => i !== id), 'another one can be fought');
  assert.deepEqual(run(state, world, 60), []);
  assert.equal(state.unrest.target, null);
  assert.ok(unrestThin(state, id) < thin2, 'it recovers');
});

test('a region being fought for never falls into it; another one may meanwhile, and it itself once the battle is over', () => {
  let others = 0;
  for (const seed of [2, 4, 7, 11, 20]) {
    const { world, state } = wall(seed);
    const id = run(structuredClone(state), world, UNREST.idleSec)[0][2]; // the one that would fall
    state.battles = [{ id: 'b1', kind: 'attack', regionId: id, battle: { result: null } }];
    const told = run(state, world, 300);
    assert.ok(told.every((x) => x[2] !== id), `seed ${seed}: nothing is told of it`);
    assert.equal(unrestThin(state, id), 0);
    if (told.length) others += 1;
    state.battles = [];
    if (attackableFrontier(state, world).length === 1) assert.deepEqual(run(state, world, STEP).map((x) => x.slice(1)), [['started', id]], `seed ${seed}: lost, with nothing else to fight`);
  }
  assert.ok(others > 0, 'somewhere another region was there');
});

test('wherever that other region stands on the frontier, also in the very moment the first one turns Fair', () => {
  const sides = new Set();
  for (let seed = 1; seed <= 14; seed += 1) {
    const { world, state } = wall(seed);
    run(state, world, 300);
    const id = state.unrest.target;
    const ids = attackableFrontier(state, world);
    for (const other of ids) {
      if (other === id) continue;
      const st = structuredClone(state);
      st.unrest.thin[other] = UNREST.max;
      if (!good(label(st, world, other))) continue;
      sides.add(ids.indexOf(other) < ids.indexOf(id) ? 'before' : 'after');
      const turning = structuredClone(st);
      turning.unrest.idleSec = 1e4; // it was thinning a moment ago
      for (const s of [st, turning]) {
        assert.deepEqual(tickUnrest(s, world, STEP, 0), { started: null, eased: null }, `seed ${seed}: ${other} beside ${id}`);
        assert.equal(s.unrest.target, null);
      }
    }
  }
  assert.deepEqual([...sides].sort(), ['after', 'before'], 'both were tried');
});

test('when its General is away it reads Hard again: it waits as thin as it is, and thins on only after the whole wait', () => {
  const { world, state } = wall(12); // (a rival's region: against the Free Folk the Marshal is worth no more than the Captain)
  run(state, world, 300);
  const id = state.unrest.target;
  const thin = unrestThin(state, id);
  const [marshal] = state.generals.roster;
  marshal.woundedUntil = 1e15;
  assert.ok(!good(label(state, world, id)), 'too strong for the Militia Captain');
  assert.deepEqual(run(state, world, UNREST.idleSec - STEP), []);
  assert.equal(unrestThin(state, id), thin, 'nothing changes while the wait runs');
  marshal.woundedUntil = null;
  assert.deepEqual(run(state, world, 60), [], 'the General is back: nothing new to tell');
  assert.equal(unrestThin(state, id), thin);
  marshal.woundedUntil = 1e15;
  const told = run(state, world, 400);
  assert.ok(unrestThin(state, id) > thin, 'away for longer: it thins on');
  assert.deepEqual(told.filter((x) => x[1] === 'eased').map((x) => x[2]), good(label(state, world, id)) ? [id] : []);
});

test('Loyal Subjects (Ascension 4) makes the wait longer, for the second time too', () => {
  const { world, state } = wall(7);
  state.ascension = 4;
  const told = run(state, world, 400);
  assert.ok(told.length === 2 && told[0][0] === UNREST.idleSec + 60, `it starts after ${told[0] && told[0][0]} s`);
});

test('the loop tells it: a notice with the region by name, its mark on the map, and the open card is asked to follow', () => {
  const { world, state } = wall(7);
  const said = [];
  const calls = [];
  let active = true;
  const loop = createUnrestLoop({
    getState: () => state, getWorld: () => world, ui: { toasts: { update: (t) => said.push(t) } }, isActive: () => active,
    onChange: () => calls.push('card'), onFirst: () => calls.push('first'), onEased: (id) => calls.push(id),
  });
  for (let t = 0; t < 600; t += 1) loop.tick(1);
  const id = state.unrest.target;
  const { name } = world.regions[id];
  assert.deepEqual(said.map((t) => [t.id, t.message]), [
    ['unrest-first', `${name} is in Unrest: with nothing else to fight, its garrisons are thinning.`],
    ['easier', `▲ ${name} is easier now: Unrest has thinned its garrisons.`],
  ]);
  assert.deepEqual(calls.filter((c) => c !== 'card'), ['first', id]);
  assert.ok(calls.includes('card'));
  active = false;
  const before = JSON.stringify(state.unrest);
  for (let t = 0; t < 600; t += 1) loop.tick(1);
  assert.equal(JSON.stringify(state.unrest), before, 'nobody is playing: nothing changes');
});
