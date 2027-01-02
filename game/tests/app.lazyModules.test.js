// The modules the game loads after the start (PLAN-PHASE17 17K): one request that fails must cost a retry, never the feature. The ending used to be written
// down as seen when its module did not arrive, so it never played; Quick Conquest had no button until the next reload. (The Codex: tools/updateChecks.mjs.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { generateWorld } from '../world/generate.js';
import { createGame } from '../meta/state.js';
import { ensureLegacy } from '../meta/legacy.js';
import { createCrown } from '../app/crown.js';
import { createQuickConquest } from '../app/quickConquest.js';
import { ENDING } from '../config/crown.js';
import { importLater } from '../app/later.js';
import { lazyModules, staticGraph } from '../../tools/modulepreload.mjs';

const SEEN = 'hexdominion.v2.endingSeen';
const settle = () => new Promise((r) => { setImmediate(r); });

/** createCrown over a real realm whose Throne has fallen `times` times; `arrive` says what each request for the ending's module does. */
function reign({ times = 1, seen = null, arrive }) {
  globalThis.document = { body: { appendChild() {} } };
  const world = generateWorld(7);
  const box = { state: createGame(7, world, 0) };
  const crowned = (n) => { box.state.generals = { seq: 1, roster: [], crowned: { v: 1, year: 3, dynasty: 2, t: 0, times: n } }; };
  if (times) crowned(times);
  const store = new Map(seen == null ? [] : [[SEEN, String(seen)]]);
  const played = [];
  let asked = 0;
  const crown = createCrown({
    getState: () => box.state, getWorld: () => world, ui: {}, services: {}, camera: { fitZoom: () => 1 }, reduceMotion: () => true,
    storage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, v); } },
    importEnding: () => { asked += 1; return arrive(asked); },
  });
  return { crown, box, crowned, played, store, world, asked: () => asked, module: { createEnding: () => ({ el: {}, play: async (d) => { played.push(d); return { skipped: false }; } }) } };
}

test('an ending whose module does not arrive is still owed, and asked for again', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const r = reign({ arrive: async (n) => { if (n === 1) throw new TypeError('Failed to fetch'); return r.module; } });
  r.crown.tick(1000, true);
  r.crown.tick(2600, true);
  await settle();
  assert.equal(r.asked(), 1);
  assert.equal(r.crown.pending(), true, 'a failed request is not an ending seen');
  assert.equal(r.store.has(SEEN), false);
  const again = 2600 + ENDING.retrySec * 1000;
  for (let now = 2616; now < again; now += 500) r.crown.tick(now, true);
  await settle();
  assert.equal(r.asked(), 1, 'an offline player is not asked for at every frame');
  r.crown.tick(again, true);
  await settle();
  assert.equal(r.asked(), 2, 'it is asked for again after a while');
  r.crown.tick(again + 16, true);
  await settle();
  assert.equal(r.played.length, 1, 'and plays');
  assert.equal(r.store.get(SEEN), '1');
  assert.equal(r.crown.pending(), false);
});

test('playEnding itself does not write a failed load down either', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const r = reign({ arrive: async (n) => { if (n === 1) throw new TypeError('Failed to fetch'); return r.module; } });
  assert.deepEqual(await r.crown.playEnding(), { skipped: true, error: true });
  assert.equal(r.crown.pending(), true);
  assert.equal(r.crown.playing, false);
  await r.crown.playEnding();
  assert.equal(r.played.length, 1);
  assert.equal(r.crown.pending(), false);
});

test('a module that takes its time does not start the ending over whatever the player does by then', async () => {
  let bring;
  const r = reign({ arrive: () => new Promise((resolve) => { bring = () => resolve(r.module); }) });
  r.crown.tick(1000, true);
  r.crown.tick(2600, true);
  assert.equal(r.asked(), 1);
  r.crown.tick(4000, false); // the player opened a panel, or a battle
  bring();
  await settle();
  assert.equal(r.played.length, 0, 'not over it');
  r.crown.tick(5000, true);
  r.crown.tick(6500, true);
  await settle();
  assert.equal(r.played.length, 0, 'the map has to be calm for a moment again');
  r.crown.tick(6600, true);
  await settle();
  assert.equal(r.played.length, 1);
});

test('after a reset the next Throne has its ending again; an imported realm had its own where it was played', async () => {
  const r = reign({ times: 2, seen: 2, arrive: async () => r.module });
  assert.equal(r.crown.pending(), false);
  r.box.state = createGame(8, r.world, 0);
  r.crown.realmReplaced(); // Settings > Reset
  assert.equal(r.crown.pending(), false, 'no Throne yet');
  r.crowned(1);
  assert.equal(r.crown.pending(), true, 'the first Throne of the new reign');
  const other = reign({ times: 0, arrive: async () => other.module });
  other.crowned(3);
  other.crown.realmReplaced(); // Settings > Import, on a new device
  assert.equal(other.crown.pending(), false, 'not at once, on whatever continent that realm is on now');
  other.crowned(4);
  assert.equal(other.crown.pending(), true, 'its next Throne plays');
});

test('Quick Conquest asks again for its rules with a later card', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const state = createGame(7, generateWorld(7), 0);
  ensureLegacy(state).nodes.quickConquest = true;
  let asked = 0;
  let ready = 0;
  const rules = { canQuickConquer: () => ({ ok: true }) };
  const quick = createQuickConquest({
    getState: () => state, getWorld: () => ({}), ui: {}, services: { onQuickReady: () => { ready += 1; } },
    importRules: async () => { asked += 1; if (asked === 1) throw new TypeError('Failed to fetch'); return rules; },
  });
  await settle();
  assert.equal(quick.cardData(3), null);
  assert.equal(asked, 1, 'not at every refresh of the card');
  t.mock.timers.tick(15000);
  assert.equal(quick.cardData(3), null);
  await settle();
  assert.equal(asked, 2);
  assert.equal(ready, 1, 'the open card is told');
  const data = quick.cardData(3);
  assert.ok(data && data.can, 'the button is there');
});

// PLAN-PHASE24 24M: in Safari's engine a module whose load failed once stays failed until the page is opened anew (Chrome asks again). So nothing is imported before all of it can be had.
const href = (f) => pathToFileURL(f).href;
const main = new URL('../main.js', import.meta.url).href;
const PLACES = [['./scenes/replay.js', main], ['./ui/ending.js', main], ['./app/challengeKit.js', main], ['./ui/codex.js', main], ['./app/codexTopics.js', main], ['./meta/quick.js', main]];
/** A network that reads the files of the game; `down` says which of them it has not. */
function network(down = () => false) {
  const asked = [];
  const loads = [];
  return {
    asked, loads, have: () => staticGraph().map(href), load: async (u) => { loads.push(u); return { url: u }; },
    ask: async (u) => {
      asked.push(u);
      if (down(u)) throw new TypeError('Failed to fetch');
      return { ok: true, text: () => readFile(fileURLToPath(u), 'utf8') };
    },
  };
}

test('a module that is loaded later is asked for with all it needs, and with nothing the page has', async () => {
  const all = new Set();
  for (const [path, from] of PLACES) {
    const net = network();
    const m = await importLater(path, from, net);
    assert.equal(m.url, new URL(path, from).href);
    assert.deepEqual(net.loads, [m.url]);
    assert.equal(net.asked[0], m.url);
    assert.equal(new Set(net.asked).size, net.asked.length, 'each file once');
    const needs = staticGraph(fileURLToPath(m.url)).map(href).filter((u) => !net.have().includes(u));
    assert.deepEqual([...net.asked].sort(), needs.sort(), path);
    net.asked.forEach((u) => all.add(u));
  }
  assert.deepEqual([...all].sort(), lazyModules().map(href).sort(), 'and these are all the game loads later: the list its service worker keeps');
});

test('a module is never imported while one of its files cannot be had', async () => {
  for (const [path, from] of PLACES) {
    const files = (await (async () => { const n = network(); await importLater(path, from, n); return n; })()).asked;
    for (const gone of files) {
      const net = network((u) => u === gone);
      await assert.rejects(importLater(path, from, net), TypeError);
      assert.deepEqual(net.loads, [], `${path} without ${gone.split('/').pop()}`);
    }
  }
  const net = network();
  await assert.rejects(importLater('./ui/ending.js', main, { ...net, ask: async () => ({ ok: false, status: 503, text: async () => '' }) }), /503/);
  assert.deepEqual(net.loads, [], 'an answer that is an error is no file either');
});
