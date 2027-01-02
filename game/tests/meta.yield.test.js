// PLAN-PHASE25 25D: two regions yield between one battle won and the next; then the others wait to see one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../world/generate.js';
import { createGame, PLAYER_FACTION } from '../meta/state.js';
import { serialize, deserialize } from '../meta/save.js';
import { difficulty, conquer, countSurrender, frontier, attackableFrontier, isPeak, labelWord } from '../meta/progression.js';
import { createQuickConquest, finishQuickConquest } from '../meta/quick.js';
import { occupy } from '../meta/frontier.js';
import { ECONOMY } from '../config/meta.js';
import { waitsLine } from '../app/chanceWords.js';
import { CODEX_TOPICS } from '../app/codexTopics.js';

/** A later realm after hours away: one battle won, and an army every ordinary neighbour yields to. */
function realm(seed = 7) {
  const world = generateWorld(seed, { dynasty: 2 });
  const state = createGame(seed, world, 0);
  state.stats.battlesWon = 1;
  Object.assign(state.upgrades, { steel: 120, armour: 120, recruitment: 120, muster: 120 });
  return { world, state };
}
const offers = (state, world) => frontier(state, world).filter((id) => difficulty(state, world, id).surrender);
const waits = (state, world) => frontier(state, world).filter((id) => difficulty(state, world, id).waits);
/** What the map does when a surrender is accepted (scenes/world.js onSurrender). */
function accept(state, world, id) {
  assert.ok(difficulty(state, world, id).surrender, `region ${id} yields`);
  const result = conquer(state, world, id, 0);
  countSurrender(state, { retaken: !!result.retaken });
  return result;
}

test('two regions yield, then the others wait until another battle is won; then two more yield', () => {
  const { world, state } = realm();
  const all = offers(state, world);
  assert.ok(all.length >= 4, `${all.length} offers at first`);
  assert.deepEqual(waits(state, world), []);
  for (let round = 1; round <= 3; round++) {
    accept(state, world, offers(state, world)[0]);
    assert.ok(offers(state, world).length > 0, `round ${round}: after one the others still yield`);
    assert.deepEqual(waits(state, world), [], `round ${round}`);
    accept(state, world, offers(state, world)[0]);
    assert.deepEqual(offers(state, world), [], `round ${round}: after two none does`);
    const held = waits(state, world);
    assert.ok(held.length > 0, `round ${round}: some wait`);
    for (const id of held) {
      const d = difficulty(state, world, id);
      assert.equal(labelWord(d), d.label, 'the map says its odds, not that it surrenders');
      assert.ok(d.ratio >= (world.factions[state.owner[id]].personality === 'passive' ? ECONOMY.surrenderRatioFreeFolk : ECONOMY.surrenderRatio));
    }
    state.stats.battlesLost += 1;
    assert.deepEqual(waits(state, world), held, 'a battle lost shows them nothing');
    state.stats.battlesWon += 1;
    assert.deepEqual(offers(state, world), held, `round ${round}: a battle won, and those that waited yield`);
    assert.deepEqual(waits(state, world), []);
  }
  assert.equal(state.stats.surrenders, 6, 'all are counted for life');
});

test('one surrender and a battle won: the next two yield as if there had been none', () => {
  const { world, state } = realm();
  accept(state, world, offers(state, world)[0]);
  state.stats.battlesWon += 1;
  accept(state, world, offers(state, world)[0]);
  assert.ok(offers(state, world).length > 0);
  accept(state, world, offers(state, world)[0]);
  assert.deepEqual(offers(state, world), []);
});

test('a Quick Conquest that wins is a battle won', () => {
  const { world, state } = realm();
  accept(state, world, offers(state, world)[0]);
  accept(state, world, offers(state, world)[0]);
  const id = attackableFrontier(state, world).find((x) => !isPeak(world.regions[x]));
  const job = createQuickConquest(state, world, id);
  job.battle.result = 'win';
  assert.ok(finishQuickConquest(state, world, job, 0).conquerResult);
  assert.ok(offers(state, world).length > 0);
});

test('what was the player\'s own yields in any case, and is not counted against the others', () => {
  const { world, state } = realm();
  const own = offers(state, world)[0];
  accept(state, world, own);
  const rival = world.factions.findIndex((f, i) => i > 1 && f);
  assert.ok(occupy(state, world, own, rival, 1000));
  const result = accept(state, world, own); // taken back: the second surrender, and not the second that counts
  assert.equal(result.retaken, true);
  assert.equal(state.stats.surrenders, 2);
  assert.ok(offers(state, world).length > 0, 'the others yield yet');
  accept(state, world, offers(state, world)[0]);
  assert.deepEqual(offers(state, world), []);
  assert.ok(occupy(state, world, own, rival, 2000));
  assert.deepEqual(offers(state, world), [own], 'only what was taken from the player yields without a battle');
  assert.ok(!difficulty(state, world, own).waits);
});

test('a peak does not say that it waits: it never yields', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const { world, state } = realm(seed);
    for (const r of world.regions) if (r.tier <= 3 && !isPeak(r)) state.owner[r.id] = PLAYER_FACTION;
    Object.assign(state.upgrades, { steel: 200, armour: 200, recruitment: 200, muster: 200 });
    state.stats.yielded = 2; state.stats.yieldedAtWin = state.stats.battlesWon;
    for (const id of frontier(state, world)) {
      const d = difficulty(state, world, id);
      if (isPeak(world.regions[id])) assert.ok(!d.waits && !d.surrender, `seed ${seed}, ${world.regions[id].name}`);
    }
  }
});

test('before the first battle of all nothing yields and nothing says it would', () => {
  const { world, state } = realm();
  state.stats.battlesWon = 0;
  assert.deepEqual([offers(state, world), waits(state, world)], [[], []]);
});

test('a save from before the rule opens with both offers free; the count is kept in the save', () => {
  const { world, state } = realm();
  const old = JSON.parse(JSON.stringify(state));
  old.stats.surrenders = 41;
  delete old.stats.yielded; delete old.stats.yieldedAtWin;
  const opened = deserialize(JSON.stringify(old));
  assert.ok(opened && offers(opened, world).length > 0);
  accept(opened, world, offers(opened, world)[0]);
  assert.ok(offers(opened, world).length > 0);
  accept(opened, world, offers(opened, world)[0]);
  const again = deserialize(serialize(opened));
  assert.deepEqual(offers(again, world), [], 'reloading the page brings no offers');
  assert.ok(waits(again, world).length > 0);
  assert.equal(again.stats.surrenders, 43);
});

test('the card and the guide say so', () => {
  assert.equal(waitsLine(true), 'It will surrender once you win another battle');
  assert.equal(waitsLine(undefined), '');
  assert.equal(ECONOMY.surrendersPerWin, 2); // "After two", in the guide
  assert.match(CODEX_TOPICS.find((t) => t.id === 'odds').lines[0], /After two the others wait until you win a battle\./);
});
