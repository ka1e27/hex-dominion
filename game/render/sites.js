// Settlement rendering: sprite cache per (type, faction, zoom bucket), plus
// the live per-frame overlays (banner, troop badge, hover/selection) drawn on
// top of the cached bitmap, and screen-space hit testing (INTEGRATION-NOTES
// "Input"). Browser only; no game-state mutation — callers pass plain data.
import { drawSettlement, drawBanner, drawTroopBadge, drawSelectionRing, BANNER_ANCHOR, bannerStyleVersion } from './sprites.js';
import { ACCENTS, rgba } from './palette.js';
import { nearestBucket } from '../scenes/timing.js';
import { lookVersion } from './accessibility.js';
import { makeCanvas, contextOf, freeCanvas, freeAll, onHandheld } from './canvas.js';

const HANDHELD_CAP_PX = 6e6; // 24 MB of settlements and flags on a phone or tablet: the sizes of other zooms go when there are more

// Must mirror sprites.js's own (unexported) building-footprint geometry so the
// live highlight glow / selection ring line up with the cached sprite exactly.
const SETTLEMENT_SCALE = 1.2;
const HOVER_LIGHT = 0.16; // how much of its own light a settlement gets on top while the mouse lies over it (or a power is aimed at it)
function footprintOf(type, s) {
  const bs = s * SETTLEMENT_SCALE;
  const baseY = bs * 0.16;
  const footprint = type === 'gate' ? bs * 1.3 : type === 'keep' ? bs * 1.05 : type === 'fort' ? bs * 1.1 : bs * 0.85;
  return { bs, baseY, footprint };
}

// Generous upward tap-target extension (world-unit-ish, × zoom) per type —
// covers the banner pole + flag + tall building silhouettes (tower/keep/fort).
const HIT_EXTEND_UP = { hamlet: 1.3, village: 1.4, town: 2.0, fort: 2.1, tower: 2.9, keep: 2.3, camp: 1.5, bandit: 1.5, gate: 2.3, shrine: 2.0, ancientTower: 3.1, harbour: 1.6 };

export function createSiteSpriteCache() {
  const cache = new Map(); // `${type}:${factionId}:${bucket}` -> { canvas, size, cx, cy, bucket }
  let dpr = 1;

  // Banners flutter on a ~3 s loop. Redrawing six-segment bezier cloth + emblem for every
  // settlement every frame is costly at hi-dpi. One full period is baked into a 36-frame
  // strip per (faction, bucket) and each site picks a frame from its own stable `opts.phase`.
  const BANNER_FRAMES = 36;
  const BANNER_SPEED = 2.1; // drawBanner's flutter speed (rad/s)
  const bannerCache = new Map(); // `${factionId}:${bucket}` -> { canvas, fw, fh, ox, oy, bucket }

  // Phase 8 perf: a few hundred settlements a frame ask for their sprite and banner at the same zoom: the bucket is worked out once per zoom and
  // numeric factions are looked up in plain arrays (no key string built per call)
  let lastS = -1;
  let lastBucket = 0;
  const bucketsUsed = new Set(); // the one drawn last at the end
  const bucketOf = (s) => {
    if (s !== lastS) { lastS = s; lastBucket = nearestBucket(s * dpr); bucketsUsed.delete(lastBucket); bucketsUsed.add(lastBucket); }
    return lastBucket;
  };
  const fastSprites = new Map(); // bucket -> type -> [factionId] -> entry
  const fastStrips = new Map(); // bucket -> [factionId] -> strip

  let styleVer = bannerStyleVersion();
  let look = lookVersion();
  /** A colour-vision preset repainted the factions (PLAN-PHASE14), or the realm's banner style changed (Phase 9): every settlement sprite and flag is baked again. */
  function checkLook() {
    if (look === lookVersion() && styleVer === bannerStyleVersion()) return;
    look = lookVersion();
    styleVer = bannerStyleVersion();
    dispose();
  }
  let px = 0; // of both caches
  function dispose() { freeAll(cache); fastSprites.clear(); freeAll(bannerCache); fastStrips.clear(); px = 0; }
  /** A new bake joins its cache. The two sizes drawn last always stay: a War Camp that drops in passes through the sizes beside the others'. */
  function keep(map, key, e) {
    map.set(key, e);
    px += e.canvas.width * e.canvas.height;
    for (const bucket of onHandheld() ? [...bucketsUsed].slice(0, -2) : []) {
      if (px <= HANDHELD_CAP_PX) break;
      for (const m of [cache, bannerCache]) for (const [k, o] of m) if (o.bucket === bucket) { px -= o.canvas.width * o.canvas.height; freeCanvas(o.canvas); m.delete(k); }
      fastSprites.delete(bucket);
      fastStrips.delete(bucket);
    }
    return e;
  }
  function getBannerStrip(factionId, s) {
    checkLook();
    const bucket = bucketOf(s);
    const numeric = typeof factionId === 'number';
    let row = null;
    if (numeric) {
      row = fastStrips.get(bucket);
      if (!row) { row = []; fastStrips.set(bucket, row); }
      if (row[factionId]) return row[factionId];
    }
    const key = `${numeric ? factionId : factionId && (factionId.id ?? factionId.color)}:${bucket}`;
    let e = bannerCache.get(key);
    if (e) { if (row) row[factionId] = e; return e; }
    const sb = bucket * 0.46;
    const fw = Math.ceil(1.8 * sb) + 2;
    const fh = Math.ceil(2.2 * sb) + 2;
    const ox = Math.ceil(0.16 * sb) + 1;
    const oy = Math.ceil(2.05 * sb) + 1;
    const canvas = makeCanvas(fw * BANNER_FRAMES, fh);
    const bctx = contextOf(canvas);
    if (!bctx) return null; // refused (canvas.js)
    for (let k = 0; k < BANNER_FRAMES; k++) {
      bctx.save();
      bctx.translate(k * fw, 0);
      drawBanner(bctx, ox, oy, sb, factionId, (k / BANNER_FRAMES) * ((Math.PI * 2) / BANNER_SPEED), { phase: 0 });
      bctx.restore();
    }
    e = keep(bannerCache, key, { canvas, fw, fh, ox, oy, bucket });
    if (row) row[factionId] = e;
    return e;
  }

  function getSprite(type, factionId, s) {
    checkLook();
    const bucket = bucketOf(s); // device px per world unit
    let row = null;
    if (typeof factionId === 'number') {
      let byType = fastSprites.get(bucket);
      if (!byType) { byType = new Map(); fastSprites.set(bucket, byType); }
      row = byType.get(type);
      if (!row) { row = []; byType.set(type, row); }
      if (row[factionId]) return row[factionId];
    }
    const key = typeof factionId === 'object' ? `${type}:${factionId && (factionId.id ?? factionId.color)}:${bucket}` : `${type}:${factionId}:${bucket}`;
    let entry = cache.get(key);
    if (entry) { if (row) row[factionId] = entry; return entry; }

    const { bs } = footprintOf(type, bucket);
    const size = Math.ceil(bs * 3.2);
    const canvas = makeCanvas(size, size);
    const ctx = contextOf(canvas);
    if (!ctx) return null; // refused
    const cx = size / 2;
    const cy = size * 0.62;
    drawSettlement(ctx, type, cx, cy, bucket, factionId, {});
    entry = keep(cache, key, { canvas, size, cx, cy, bucket });
    if (row) row[factionId] = entry;
    return entry;
  }

  /**
   * Draws one settlement: cached plain sprite (scaled to the exact `s`),
   * live banner + troop badge, and — as live overlays, never baked — an
   * optional hover glow and/or selection ring.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} screenX @param {number} screenY ground anchor (unraised cy already elevation-shifted by the caller)
   * @param {number} s current px-per-world-unit (camera.zoom)
   * @param {string} type @param {number|object} factionId
   * @param {number} troops @param {number} t seconds, for banner flutter / pulses
   * @param {{highlight?:boolean, selected?:boolean, dim?:boolean, pulse?:boolean, hideBadge?:boolean,
   *   phase?:number, bannerDrop?:number, flash?:number, badge?:{x:number, y:number, h:number}}} [opts]
   *   phase: stable per-site banner flutter offset (radians); bannerDrop 0..1 sinks the flag;
   *   flash 1..0 draws a fading red ring on the badge; badge: where that stands and its height, if not in the settlement's own size (scenes/battleBadges.js).
   *   (Threat chips: drawThreatChips.)
   */
  function drawSite(ctx, screenX, screenY, s, type, factionId, troops, t, opts = {}) {
    // `badgeOnly`: just the troop badge (and its flash), drawn in a second pass OVER the squads so a crowd at the gate never hides the number
    if (opts.badgeOnly) { drawBadgePart(ctx, screenX, screenY, s, troops, factionId, t, opts); return; }
    const sprite = getSprite(type, factionId, s);

    if (opts.highlight) {
      const { bs, baseY, footprint } = footprintOf(type, s);
      const g = ctx.createRadialGradient(screenX, screenY + baseY - bs * 0.3, 0, screenX, screenY + baseY - bs * 0.3, footprint * 1.6);
      g.addColorStop(0, rgba(ACCENTS.gold, 0.3));
      g.addColorStop(1, rgba(ACCENTS.gold, 0));
      ctx.save();
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(screenX, screenY + baseY - bs * 0.3, footprint * 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // (no save/restore unless it is dimmed: a few hundred settlements a frame, Phase 8 perf)
    const a0 = ctx.globalAlpha;
    if (opts.dim) ctx.globalAlpha = a0 * 0.42;
    if (sprite) {
      const scale = s / sprite.bucket;
      ctx.drawImage(
        sprite.canvas,
        screenX - sprite.cx * scale, screenY - sprite.cy * scale,
        sprite.size * scale, sprite.size * scale,
      );
      if (opts.highlight) { // the building itself in a stronger light: its own picture, added to itself
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = a0 * HOVER_LIGHT;
        ctx.drawImage(sprite.canvas, screenX - sprite.cx * scale, screenY - sprite.cy * scale, sprite.size * scale, sprite.size * scale);
        ctx.restore();
      }
    }
    if (opts.dim) ctx.globalAlpha = a0;

    if (opts.selected) {
      const { bs, baseY, footprint } = footprintOf(type, s);
      drawSelectionRing(ctx, screenX, screenY + baseY + bs * 0.06, footprint * 1.15, ACCENTS.gold, t);
    }

    const anchor = BANNER_ANCHOR[type] || { dx: 0, dy: -1 };
    const strip = getBannerStrip(factionId, s);
    const ph = ((((t * BANNER_SPEED + (opts.phase || 0)) / (Math.PI * 2)) % 1) + 1) % 1;
    const frame = Math.floor(ph * BANNER_FRAMES) % BANNER_FRAMES;
    const k = strip ? s / strip.bucket : 1;
    // `bannerDrop` 0..1: the flag sinks down its pole and fades (a defeated War Camp).
    const drop = Math.max(0, Math.min(1, opts.bannerDrop || 0));
    if (strip && drop < 1) {
      const b0 = ctx.globalAlpha;
      if (drop > 0) ctx.globalAlpha = b0 * (1 - drop * 0.85);
      ctx.drawImage(
        strip.canvas, frame * strip.fw, 0, strip.fw, strip.fh,
        screenX + anchor.dx * s - strip.ox * k,
        screenY + anchor.dy * s - strip.oy * k + drop * s * 1.15,
        strip.fw * k, strip.fh * k,
      );
      if (drop > 0) ctx.globalAlpha = b0;
    }

    if (!opts.hideBadge) drawBadgePart(ctx, screenX, screenY, s, troops, factionId, t, opts);
  }

  function drawBadgePart(ctx, screenX, screenY, s, troops, factionId, t, opts) {
    {
      const badgeX = opts.badge ? opts.badge.x : screenX;
      const badgeY = opts.badge ? opts.badge.y : screenY - s * 0.05;
      drawTroopBadge(ctx, badgeX, badgeY, troops, factionId, s * 0.95, {
        pulse: opts.pulse ? t : false,
        h: opts.badge ? opts.badge.h : undefined,
      });
      if (opts.flash) {
        // A brief red ring when the site was just lost, pulsing outward from the badge.
        const f = Math.max(0, Math.min(1, opts.flash));
        ctx.save();
        ctx.strokeStyle = `rgba(235,87,87,${0.85 * f})`;
        ctx.lineWidth = Math.max(2, s * 0.08);
        ctx.beginPath();
        ctx.arc(badgeX, badgeY, s * (0.42 + (1 - f) * 0.5), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  /**
   * Threat chips ("−14 · holds" green / "falls, 6 short" red) at the troop badges of threatened settlements.
   * Drawn as their OWN pass after squads and fx so nothing covers them.
   * @param {{y:number, s:number, threat:{text:string, holds:boolean}}[]} items y, s = the settlement's place and size
   * @param {number} minFont the least height of the words, in px
   * @param {(item:object, w:number, h:number) => {x:number, y:number}} spot the middle of a chip of that size (scenes/battleBadges.js)
   */
  function drawThreatChips(ctx, items, t, minFont, spot) {
    if (!items.length) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const it of items.slice().sort((p, q) => p.y - q.y)) {
      const font = Math.max(minFont, it.s * 0.3);
      const h = font * 1.55;
      ctx.font = `800 ${font}px Nunito, system-ui, sans-serif`;
      const w = ctx.measureText(it.threat.text).width + font * 1.1;
      const { x, y: cy } = spot(it, w, h);
      const color = it.threat.holds ? ACCENTS.good : ACCENTS.bad;
      ctx.globalAlpha = it.threat.holds ? 1 : 0.86 + 0.14 * Math.sin(t * 7);
      ctx.beginPath();
      ctx.roundRect(x - w / 2, cy - h / 2, w, h, h / 2);
      ctx.fillStyle = 'rgba(10,12,18,0.88)';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = color;
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.fillText(it.threat.text, x, cy + 0.5);
    }
    ctx.restore();
  }

  /** Sprites bake at device resolution so hi-dpi screens stay sharp. */
  function setPixelRatio(v) { if (v !== dpr) { dpr = v; lastS = -1; fastSprites.clear(); fastStrips.clear(); } }

  return { getSprite, drawSite, drawThreatChips, setPixelRatio, dispose };
}

/**
 * Screen-space hit test against a list of settlement-like candidates
 * (INTEGRATION-NOTES "Input"): project each anchor with `camera.worldToScreen`,
 * test against its screen box (extended upward for tall sprites), tolerance
 * `max(minWorld, 26px / zoom)` converted to screen px. Returns the closest hit's
 * `id`, or null.
 * @param {{id:*, x:number, y:number, type:string}[]} candidates world-unit anchor positions
 * @param {object} camera
 * @param {number} sx @param {number} sy
 * @param {{minWorld?: number}} [opts]
 */
export function hitTestSites(candidates, camera, sx, sy, opts = {}) {
  const minWorld = opts.minWorld ?? 0.32;
  const toleranceWorld = Math.max(minWorld, 26 / camera.zoom);
  const tolerancePx = toleranceWorld * camera.zoom;

  let best = null;
  let bestDist = Infinity;
  for (const c of candidates) {
    const p = camera.worldToScreen(c.x, c.y);
    const dx = sx - p.x;
    const dy = sy - p.y;
    const upExtendPx = (HIT_EXTEND_UP[c.type] ?? 1.5) * camera.zoom;
    const withinX = Math.abs(dx) <= tolerancePx;
    const withinY = dy <= tolerancePx * 0.9 && dy >= -(upExtendPx + tolerancePx * 0.5);
    if (!withinX || !withinY) continue;
    const dist = Math.hypot(dx, Math.max(0, dy));
    if (dist < bestDist) {
      bestDist = dist;
      best = c.id;
    }
  }
  return best;
}
