// What storms a settlement is one number (render/units.js drawStorms; PLAN-PHASE19 19C): its squads stand on one spot and fight as one, and their counts lay over one another and half under the settlement's own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUnitLayer } from '../render/units.js';
import { createBattleBadges } from '../scenes/battleBadges.js';
import { createCamera } from '../render/camera.js';
import { FACTIONS } from '../config/world.js';
import { BADGES } from '../config/badges.js';
import { PLAYER_OWNER } from '../battle/owner.js';
import { generateWorld } from '../world/generate.js';
import { createGame, PLAYER_FACTION } from '../meta/state.js';
import { playerBattleStats, enemyBattleStats } from '../meta/progression.js';
import { attackArenaOpts } from '../meta/frontier.js';
import { buildArena } from '../battle/arena.js';
import { createBattle, issue, step } from '../battle/sim.js';

/** A canvas context that remembers each word with its place, and the colour of the pill under it. */
function recorder() {
  const words = [];
  const state = { font: '', fillStyle: '' };
  let pill = '';
  return new Proxy({}, {
    get(_t, prop) {
      if (prop === 'words') return words;
      if (prop === 'measureText') return (s) => ({ width: String(s).length * 6 });
      if (/^create.*Gradient$/.test(String(prop))) return () => ({ addColorStop() {} });
      if (prop === 'fill') return () => { if (typeof state.fillStyle === 'string') pill = state.fillStyle; };
      if (prop === 'fillText') return (text, x, y) => { words.push({ text, x, y, pill, px: parseFloat(state.font.replace(/^\d+ /, '')) }); };
      if (prop in state) return state[prop];
      return () => {};
    },
    set(_t, prop, v) { state[prop] = v; return true; },
  });
}

const world = generateWorld(7);

/** A battle in which two of the player's squads (20.4 and 14.3 troops) storm a settlement, and a third (9) still marches there. */
function storm() {
  const state = createGame(7, world, 0);
  const id = world.regions.find((r) => state.owner[r.id] !== PLAYER_FACTION && r.neighbors.some((n) => state.owner[n] === PLAYER_FACTION)).id;
  const player = playerBattleStats(state, world, id);
  const enemy = enemyBattleStats(world, state, id);
  const battle = createBattle(buildArena(world, state.owner, id, player, enemy, attackArenaOpts(state, world, id)), player, enemy);
  const camp = battle.sites.find((s) => s.owner === PLAYER_OWNER);
  const site = battle.sites.find((s) => s.owner !== PLAYER_OWNER && s.type !== 'keep');
  camp.troops = 200;
  issue(battle, { type: 'send', owner: PLAYER_OWNER, from: camp.id, to: site.id, fraction: 0.25 });
  step(battle, 0.05);
  const [first] = battle.squads;
  battle.squads = [20.4, 14.3, 9].map((count, i) => ({ ...structuredClone(first), id: first.id + i, count }));
  for (const sq of battle.squads.slice(0, 2)) Object.assign(sq, { state: 'assault', seg: sq.path.length, prog: 0 });
  site.assault = { owner: PLAYER_OWNER, squads: battle.squads.slice(0, 2).map((sq) => sq.id) };
  return { battle, site };
}

/** What the battle's own frame writes of its squads: the marching ones' counts, then the storms' (scenes/battle.js). */
function frame(battle, zoom, width = 390) {
  const camera = createCamera();
  camera.resize(width, 844);
  const place = (s) => ({ x: world.tiles[s.tile].x, y: world.tiles[s.tile].y });
  const at = place(battle.sites.find((s) => s.assault) || battle.sites[0]);
  Object.assign(camera, { x: at.x, y: at.y, zoom });
  const numbers = createBattleBadges({ camera, siteWorldPos: place, siteLabel: () => null, screenWidth: () => width });
  globalThis.document = { documentElement: { dataset: { textSize: 'normal' } } }; // (Settings > Text size; the drawing goes without a page)
  try { numbers.update(battle.sites); } finally { delete globalThis.document; }
  const layer = createUnitLayer();
  const squads = recorder();
  layer.draw(squads, camera, battle, 1, 0, { still: true, minFont: BADGES.squadMinFontPx, storms: true });
  const storms = recorder();
  layer.drawStorms(storms, camera, battle, BADGES.squadMinFontPx, numbers.spotFor);
  return { squads: squads.words, storms: storms.words, numbers };
}

test('the squads that storm a settlement share one number, in their colour, clear of the settlement\'s own; one on its way there keeps its count', () => {
  const { battle, site } = storm();
  const { squads, storms, numbers } = frame(battle, 16);
  assert.deepEqual(squads.map((w) => w.text), ['9']);
  assert.deepEqual(storms.map((w) => w.text), ['35']);
  assert.equal(storms[0].pill, FACTIONS[PLAYER_FACTION].color);
  assert.ok(storms[0].px >= BADGES.squadMinFontPx, `${storms[0].px} px`);
  const own = numbers.boxOf(site);
  assert.ok(Math.abs(storms[0].y - own.y) >= own.h / 2 + 5 || Math.abs(storms[0].x - own.x) >= own.w / 2 + 5, `the storm's number at ${storms[0].x},${storms[0].y}, the settlement's at ${own.x},${own.y}`);
});

test('a squad on a boat goes without its count in a storm as well', () => {
  const { battle } = storm();
  battle.squads[0].lane = 1;
  assert.deepEqual(frame(battle, 16).squads.map((w) => w.text), ['9']);
});

test('the threat chip comes after the storm and keeps off it, and no squad is left without a number', () => {
  const { battle, site } = storm();
  const { storms, numbers } = frame(battle, 16);
  const chip = numbers.spotFor(site, 60, 18);
  assert.ok(Math.abs(chip.y - storms[0].y) >= 9 + 5 || Math.abs(chip.x - storms[0].x) >= 30, JSON.stringify([chip, storms[0]]));
  site.assault = null; // (the storm is over; a squad of it stands there for one more tick)
  const after = frame(battle, 16);
  assert.deepEqual([after.squads.map((w) => w.text).sort(), after.storms], [['14', '20', '9'], []]);
});
