// The colour that floods a region out from its keep when it changes hands (PLAYFEEL "Victory"): the world scene's conquests and the replay of a whole
// conquest (scenes/replay.js). Browser only; the caller draws the region with its old owner underneath until the flood is over.
import { hexDistance } from '../core/hex.js';
import { drawHexTint, elevOffset } from '../render/tiles.js';
import { factionColor } from '../render/palette.js';
import { VICTORY } from './timing.js';

/**
 * @param {import('../world/generate.js').World} world
 * @param {number} regionId
 * @param {number} oldOwner   drawn underneath
 * @param {number} startMs    on performance.now()'s clock
 * @param {{ owner?: number, msPerHex?: number }} [opts]  who takes it (default: the player)
 */
export function beginFlood(world, regionId, oldOwner, startMs, { owner = 0, msPerHex = VICTORY.floodMsPerHex } = {}) {
  const region = world.regions[regionId];
  const keepTile = world.tiles[world.settlements[region.keep].tile];
  const tiles = region.tiles // in the order of their distance from the keep
    .map((i) => world.tiles[i])
    .filter((t) => t.land)
    .map((tile) => ({ tile, dist: hexDistance(tile.q, tile.r, keepTile.q, keepTile.r) }))
    .sort((a, b) => a.dist - b.dist);
  const maxDist = tiles.length ? tiles[tiles.length - 1].dist : 0;
  return { regionId, oldOwner, owner, tiles, startMs, msPerHex, endMs: startMs + maxDist * msPerHex + VICTORY.floodShimmerMs, spawned: new Set() };
}

/** Draws it and says what is left of it: the flood, or null once it is over. */
export function drawFlood(ctx, camera, fx, flood, nowMs) {
  if (!flood) return null;
  const s = camera.zoom;
  const color = factionColor(flood.owner);
  for (const { tile, dist } of flood.tiles) {
    const at = flood.startMs + dist * flood.msPerHex;
    if (nowMs < at) continue;
    const k = Math.min(1, (nowMs - at) / VICTORY.floodShimmerMs);
    if (!flood.spawned.has(tile.i)) {
      flood.spawned.add(tile.i);
      fx.spawn('flood', tile.x, tile.y, { color });
    }
    const p = camera.worldToScreen(tile.x, tile.y);
    drawHexTint(ctx, p.x, p.y - elevOffset(tile, s), s, color, 0.16 + 0.3 * (1 - k));
  }
  return nowMs >= flood.endMs ? null : flood;
}
