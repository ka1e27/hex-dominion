// PLAN-PHASE18 18A: a browser that deletes a realm nobody visits for a week (Safari, every browser of an iPhone) is spoken of on the map, in time. When: here. The
// notice itself, its button and where it leads are checked in a browser (tools/mapPanelChecks.mjs, phone 13).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyDue, noteCopy, storeOf } from '../app/keepCopy.js';
import { KEEP_COPY } from '../config/pacing.js';
import { createGame } from '../meta/state.js';
import { foundDynasty } from '../meta/progression.js';
import { exportCode, importCode, migrate } from '../meta/save.js';
import { generateWorld } from '../world/generate.js';
import { createRest } from '../input/clock.js';

const world = generateWorld(7);
const realm = (playSec) => { const s = createGame(7, world, 1000); s.stats.playSec = playSec; return s; };

test('which browser forgets a realm, and which copy of the game has a store of its own', () => {
  const apple = 'Apple Computer, Inc.';
  assert.deepEqual(storeOf({ vendor: apple, standalone: false }, false), { forgets: 'Home Screen', ownStore: false }, 'any browser of an iPhone');
  assert.deepEqual(storeOf({ vendor: apple, standalone: true }, false), { forgets: null, ownStore: true }, 'on its Home Screen');
  assert.deepEqual(storeOf({ vendor: apple }, false), { forgets: 'Dock', ownStore: false }, 'Safari on a Mac');
  assert.deepEqual(storeOf({ vendor: apple }, true), { forgets: null, ownStore: true }, 'in its Dock');
  for (const vendor of ['Google Inc.', '', undefined]) for (const app of [false, true]) assert.deepEqual(storeOf({ vendor }, app), { forgets: null, ownStore: false }, `${vendor}, ${app}: one store for the browser and its apps`);
});

test('a player is told once there is something to lose, and again only after hours without a new copy', () => {
  const s = realm(KEEP_COPY.firstSec - 1);
  assert.equal(copyDue(s), false, 'a realm of a few minutes');
  s.stats.playSec += 1;
  assert.equal(copyDue(s), true);
  noteCopy(s);
  assert.equal(copyDue(s), false, 'told, or copied');
  s.stats.playSec += KEEP_COPY.againSec - 1;
  assert.equal(copyDue(s), false, 'nobody is told every quarter of an hour');
  s.stats.playSec += 1;
  assert.equal(copyDue(s), true, 'the copy is hours old by now');
});

test('it is counted in the save: a reload, an import and a new dynasty know of the last copy, an older save of none', () => {
  const s = realm(5000);
  noteCopy(s);
  const back = importCode(exportCode(s));
  assert.equal(back.stats.copiedSec, 5000, 'the code itself is that copy');
  assert.equal(copyDue(back), false);
  s.owner = s.owner.map(() => 0);
  assert.equal(foundDynasty(s, 8).stats.copiedSec, 5000);
  const old = JSON.parse(JSON.stringify(s));
  delete old.stats.copiedSec;
  assert.equal(migrate(old).stats.copiedSec, 0);
  assert.equal(copyDue(migrate(old)), true, 'a realm played for hours before there was such a notice');
  for (const junk of ['5000', -3, null, NaN]) assert.equal(migrate({ ...old, stats: { ...old.stats, copiedSec: junk } }).stats.copiedSec, 0, String(junk));
});

test('nobody is told who is not there: how long the game has been left alone', () => {
  const rest = createRest({ afterMs: 5000, everyMs: 23 });
  assert.equal(rest.quietFor(1000), 0, 'it begins with somebody there');
  assert.equal(rest.quietFor(9000), 8000);
  rest.wake(9000);
  assert.equal(rest.quietFor(9500), 500);
  assert.ok(KEEP_COPY.hereSec * 1000 > 6000, 'the quiet the map waits for fits in');
});
