// Small shared helpers for the title and world scenes: the y-sorted settlement
// pass, elevation-aware tile picking, label anchors and camera framing. Browser
// glue only (reads world/state, never mutates them).
import { pixelToAxial, axialToOffset } from '../core/hex.js';
import { elevOffset } from '../render/tiles.js';
import { frontier } from '../meta/progression.js';
import { PLAYER_FACTION } from '../meta/state.js';
import { isLowScreen, isNarrowScreen } from '../ui/screen.js';

/**
 * Settlements sorted back-to-front (by tile y) once, then drawn each frame with
 * culling. `filter(regionId)` lets the caller skip settlements the player must not
 * see (fogged regions).
 * @param {import('../world/generate.js').World} world
 */
export function createSiteDrawer(world) {
  const order = world.settlements
    .map((s) => ({ s, tile: world.tiles[s.tile] }))
    .sort((a, b) => a.tile.y - b.tile.y || a.tile.x - b.tile.x);

  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {object} renderer
   * @param {object} camera
   * @param {number[]} owners region id -> faction
   * @param {number} t seconds
   * @param {(regionId: number) => boolean} [filter]
   * @param {{ hideHamlets?: boolean }} [opts]
   */
  function draw(ctx, renderer, camera, owners, t, filter, opts = {}) {
    const vb = camera.visibleBounds(3);
    const zoom = camera.zoom;
    for (const { s, tile } of order) {
      if (tile.y < vb.minY || tile.y > vb.maxY + 2 || tile.x < vb.minX || tile.x > vb.maxX) continue;
      if (filter && !filter(tile.region)) continue;
      if (opts.hideHamlets && s.type === 'hamlet') continue;
      const p = camera.worldToScreen(tile.x, tile.y);
      const topY = p.y - elevOffset(tile, zoom);
      renderer.sites.drawSite(ctx, p.x, topY, zoom, s.type, owners[tile.region] ?? 1, 0, t, { hideBadge: true, phase: tile.i * 0.83 });
    }
  }
  return { draw, order };
}

/**
 * Region under a world point, honouring the raised tile tops: a mountain's
 * visible face sits ~0.5 units above its cell, so a click on it must resolve to
 * the mountain, not to the tile drawn behind it. Returns the frontmost land tile
 * (largest row wins, matching draw order) or null.
 * @param {import('../world/generate.js').World} world
 */
export function pickLandTile(world, wx, wy) {
  const lifts = [0, 0.22, 0.34, 0.5]; // ELEV_SKIRT_FRAC in tiles.js, world units
  let best = null;
  for (const lift of lifts) {
    const { q, r } = pixelToAxial(wx, wy + lift, 1);
    const { col, row } = axialToOffset(q, r);
    if (col < 0 || col >= world.cols || row < 0 || row >= world.rows) continue;
    const tile = world.tiles[row * world.cols + col];
    if (!tile.land) continue;
    if (lift > 0 && Math.abs(elevOffset(tile, 1) - lift) > 1e-6) continue; // must really be that tall
    if (!best || tile.row > best.row) best = tile;
  }
  return best;
}

/**
 * One label anchor per region: the region tile nearest the centroid that is not
 * crowded by a settlement, so the name never sits on top of a keep.
 * @param {import('../world/generate.js').World} world
 */
export function regionLabelAnchors(world) {
  return world.regions.map((region) => {
    const sites = region.settlements.map((id) => world.tiles[world.settlements[id].tile]);
    let best = null;
    let bestScore = Infinity;
    for (const i of region.tiles) {
      const t = world.tiles[i];
      if (!t.land) continue;
      let score = Math.hypot(t.x - region.centroid.x, t.y - region.centroid.y);
      let nearest = Infinity;
      for (const st of sites) nearest = Math.min(nearest, Math.hypot(t.x - st.x, t.y - st.y));
      if (nearest < 2.2) score += (2.2 - nearest) * 2.2;
      if (t.terrain === 'mountain') score += 0.8;
      if (score < bestScore) { bestScore = score; best = t; }
    }
    const t = best || world.tiles[world.settlements[region.keep].tile];
    return { x: t.x, y: t.y - elevOffset(t, 1) };
  });
}

/** Union of world-unit bounds. */
export function unionBounds(list) {
  let b = null;
  for (const r of list) {
    if (!b) b = { minX: r.minX, minY: r.minY, maxX: r.maxX, maxY: r.maxY };
    else {
      b.minX = Math.min(b.minX, r.minX); b.minY = Math.min(b.minY, r.minY);
      b.maxX = Math.max(b.maxX, r.maxX); b.maxY = Math.max(b.maxY, r.maxY);
    }
  }
  return b;
}

/** The bounds worth showing after a conquest / on entering the world: owned regions plus the frontier. */
export function realmBounds(state, world) {
  const boxes = [];
  for (const r of world.regions) if (state.owner[r.id] === PLAYER_FACTION) boxes.push(r.bbox);
  for (const id of frontier(state, world)) boxes.push(world.regions[id].bbox);
  return unionBounds(boxes) || world.bounds;
}

/**
 * Camera target that frames `bounds` inside `rect` (the part of the screen the UI leaves free:
 * below the HUD, left of the region card on desktop), centred in that rect, with a zoom cap.
 * @param {object} camera
 * @param {{minX:number,minY:number,maxX:number,maxY:number}} bounds world units
 * @param {{x0:number,y0:number,x1:number,y1:number}} rect screen px
 * @param {{padding?: number, maxZoom?: number}} [opts]
 * @returns {{x:number, y:number, zoom:number}}
 */
export function frameInRect(camera, bounds, rect, { padding = 24, maxZoom = 26 } = {}) {
  const bw = Math.max(1e-6, bounds.maxX - bounds.minX);
  const bh = Math.max(1e-6, bounds.maxY - bounds.minY);
  const availW = Math.max(40, rect.x1 - rect.x0 - 2 * padding);
  const availH = Math.max(40, rect.y1 - rect.y0 - 2 * padding);
  const lo = camera._minZoom ?? 0.05;
  const hi = Math.min(maxZoom, camera._maxZoom ?? 200);
  const zoom = Math.max(lo, Math.min(hi, availW / bw, availH / bh));
  const rectCx = (rect.x0 + rect.x1) / 2;
  const rectCy = (rect.y0 + rect.y1) / 2;
  return {
    x: (bounds.minX + bounds.maxX) / 2 - (rectCx - camera.viewW / 2) / zoom,
    y: (bounds.minY + bounds.maxY) / 2 - (rectCy - camera.viewH / 2) / zoom,
    zoom,
  };
}

/**
 * What a battle's view must hold: the middles of its tiles, and every settlement whole, its roof, flag and number with it. (`focus` alone put a settlement on the
 * outermost tile half off a phone's screen, PLAN-PHASE25 25B.)
 * @param {{minX:number,minY:number,maxX:number,maxY:number}} focus the arena's, world units
 * @param {{x:number,y:number}[]} sites where its settlements stand
 * @param {{ side?: number, roof?: number }} [opts] hexes: room beside a settlement; how far its roof and flag stand above its place
 */
export function battleBounds(focus, sites, { side = 0.8, roof = 0.6 } = {}) {
  const xs = sites.map((p) => p.x);
  return { minX: Math.min(focus.minX, ...xs.map((x) => x - side)), maxX: Math.max(focus.maxX, ...xs.map((x) => x + side)), minY: focus.minY - roof, maxY: focus.maxY };
}

/** Screen rect the UI leaves free for the map: below the HUD; beside the region card (desktop, a phone held sideways). `left`, `right`: the edges the UI keeps to (a notch). */
export function freeRect(viewW, viewH, { reserveCard = true, left = 0, right = viewW } = {}) {
  if (isLowScreen(viewW, viewH)) { // the card is at the side at every width there, and the HUD is flat (styles/components/lowscreen.css)
    const card = reserveCard ? Math.min(300, (right - left) * 0.46) + 8 : 0;
    return { x0: left + 16, y0: 66, x1: right - card - 16, y1: viewH - 12 };
  }
  const hudBottom = isNarrowScreen(viewW) ? 106 : viewW <= 640 ? 72 : 92; // two rows on a narrow phone (styles/components/narrowscreen.css)
  if (viewW <= 640) return { x0: 10, y0: hudBottom, x1: viewW - 10, y1: viewH - 16 };
  const cardW = viewH < 520 ? 300 : 360;
  const x1 = reserveCard ? Math.max(viewW * 0.45, viewW - cardW - 36) : viewW - 24;
  return { x0: 24, y0: hudBottom, x1, y1: viewH - 20 };
}

/**
 * The view to show on entering the world and after a conquest: every region the player owns plus the
 * NEAREST frontier regions, added while the framing stays readable (>= `minReadable` px per hex);
 * always at least the nearest frontier region, so there is something to attack in view. Distant
 * frontier regions of a big realm are simply left for the player to pan to.
 * A realm too wide for the screen (on a phone from about five regions on) is not shown whole: below `floor` the signs that say how hard a region is
 * are gone (labels.js SIGN_ZOOM) and most of an upright phone shows sea. Then the view is the part around `near`, with as many frontier regions as
 * stay readable (PLAN-PHASE23 23E). With nothing left to attack it is the whole realm.
 * `first`: a region that comes before the nearest one (the one a new realm's first hint points at: on a phone held sideways it lay under the HUD).
 * `near`: the region of the battle just fought; without one, the region won last.
 * `next`: on coming back to a game, the region that can be taken most easily: it is in view before all others (PLAN-PHASE24 24H).
 * @returns {{minX:number,minY:number,maxX:number,maxY:number}}
 */
export const HEX_MARGIN = 1.4; // world units: one hex plus the height of what stands on it

export function realmFraming(state, world, camera, rect, { minReadable = 18, padding = 24, first = -1, near = -1, next = -1, floor = 0 } = {}) {
  const owned = world.regions.filter((r) => state.owner[r.id] === PLAYER_FACTION);
  let b = unionBounds(owned.map((r) => r.bbox)) || world.regions[world.startRegion].bbox;
  const zoomFor = (bounds) => frameInRect(camera, bounds, rect, { padding, maxZoom: 1e9 }).zoom;
  // A region's bbox is its tile CENTRES: the outer hexes (a full hex wide, plus mountains and trees rising above
  // their tops) hang beyond it. Without this margin the frontier region's far edge sat on the screen edge on a phone.
  const grown = (r) => ({ minX: r.minX - HEX_MARGIN, minY: r.minY - HEX_MARGIN, maxX: r.maxX + HEX_MARGIN, maxY: r.maxY + HEX_MARGIN });
  const byDistance = () => {
    const cx = (b.minX + b.maxX) / 2;
    const cy = (b.minY + b.maxY) / 2;
    const far = (id) => (id === first || id === next ? -1 : Math.hypot(world.regions[id].centroid.x - cx, world.regions[id].centroid.y - cy));
    return frontier(state, world).sort((p, q) => far(p) - far(q));
  };
  let ids = byDistance();
  const tooWide = ids.length > 0 && zoomFor(grown(unionBounds([b, world.regions[ids[0]].bbox]))) < floor;
  if (tooWide) {
    b = (world.regions[near] || wonLast(state, owned) || world.regions[world.startRegion]).bbox;
    ids = byDistance();
  }
  ids.forEach((id, i) => {
    const cand = unionBounds([b, world.regions[id].bbox]);
    if (tooWide ? zoomFor(grown(cand)) >= floor : i === 0 || zoomFor(cand) >= minReadable) b = cand;
    else if (i === 0) b = world.regions[id].bbox; // far from where the last battle was: show where the next one can be
  });
  return grown(b);
}

/** The player's region that was won last. */
function wonLast(state, owned) {
  const at = (r) => (state.conqueredAt && Number.isFinite(state.conqueredAt[r.id]) ? state.conqueredAt[r.id] : -Infinity);
  return owned.reduce((best, r) => (!best || at(r) > at(best) ? r : best), null);
}

/**
 * Every scene sets its own zoom limits on enter; `fitZoom` clamps to whatever
 * limits are active, so a scene must first open the limits wide before asking
 * "what zoom fits these bounds?" or it inherits the previous scene's clamp.
 */
export function openCameraLimits(camera) {
  camera.setBounds(null);
  camera.setZoomLimits(0.05, 200);
}
