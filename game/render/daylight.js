// The light of the day over the finished map (config/daylight.js): one wash over the whole picture, then a warm light at every settlement. Names, chips and the interface are drawn after it.
//
//   const day = createDaylight();
//   day.setHour(21.5);                                            // the scene reads the clock, not this file
//   day.draw(ctx, camera, { sites, visible, t });                 // after the land, the settlements and the clouds; `sites`: [{ tile, s }] as scenes/worldLayers.js has them
//   day.draw(ctx, camera, { strength: 0.4 });                     // the wash alone, fading
import { DAYLIGHT } from '../config/daylight.js';
import { makeCanvas, contextOf, freeCanvas } from './canvas.js';
import { elevOffset } from './tiles.js';

/**
 * The light at an hour of the day.
 * @param {number} hour 0 to 24, with its minutes as a fraction
 * @returns {{ tint: number[], lamps: number }}
 */
export function lightAt(hour) {
  const h = ((hour % 24) + 24) % 24;
  const list = DAYLIGHT.hours;
  const i = list.findIndex((x) => x.at > h);
  const a = list[i - 1];
  const b = list[i];
  const k = (h - a.at) / (b.at - a.at);
  const mix = (x, y) => x + (y - x) * k;
  return { tint: a.tint.map((c, n) => Math.round(mix(c, b.tint[n]))), lamps: mix(a.lamps, b.lamps) };
}

const GLOW_PX = 64; // the radius of the one picture every light is drawn from

export function createDaylight() {
  let light = lightAt(12);
  let glow = null;

  function glowSprite() {
    if (glow) return glow;
    const canvas = makeCanvas(GLOW_PX * 2, GLOW_PX * 2);
    const ctx = contextOf(canvas);
    if (!ctx) return null;
    const [r, g, b] = DAYLIGHT.glow;
    const grad = ctx.createRadialGradient(GLOW_PX, GLOW_PX, 0, GLOW_PX, GLOW_PX, GLOW_PX);
    for (const [at, a] of [[0, 1], [0.18, 0.78], [0.45, 0.3], [0.75, 0.07], [1, 0]]) grad.addColorStop(at, `rgba(${r},${g},${b},${a})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, GLOW_PX * 2, GLOW_PX * 2);
    glow = canvas;
    return glow;
  }

  function drawTint(ctx, w, h, strength) {
    const [r, g, b] = light.tint.map((c) => Math.round(255 - (255 - c) * strength));
    if (r + g + b >= 765) return;
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(-24, -24, w + 48, h + 48); // (the field may be shaken: renderer.js beginFrame)
    ctx.restore();
  }

  function drawLamps(ctx, camera, sites, visible, strength, t) {
    const lit = light.lamps * strength * DAYLIGHT.strength;
    if (lit < 0.01) return;
    const sprite = glowSprite();
    if (!sprite) return;
    const { zoom } = camera;
    const vb = camera.visibleBounds(3);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const { s, tile } of sites) {
      if (tile.y < vb.minY || tile.y > vb.maxY || tile.x < vb.minX || tile.x > vb.maxX || (visible && !visible(tile.region))) continue;
      const p = camera.worldToScreen(tile.x, tile.y);
      const r = Math.max(DAYLIGHT.minReachPx, DAYLIGHT.reach[s.type] * zoom);
      ctx.globalAlpha = lit * (t == null ? 1 : 1 + DAYLIGHT.flicker * Math.sin(t * 2.3 + tile.i * 1.7));
      ctx.drawImage(sprite, p.x - r, p.y - elevOffset(tile, zoom) - zoom * 0.25 - r, r * 2, r * 2);
    }
    ctx.restore();
  }

  return {
    setHour(hour) { light = lightAt(hour); },
    get light() { return light; },
    /**
     * @param {CanvasRenderingContext2D} ctx
     * @param {object} camera
     * @param {{ sites?: { s: { type: string }, tile: object }[], visible?: (regionId: number) => boolean, strength?: number, t?: number }} [opts]
     *   `strength` 1: the hour's own light, 0: plain day (a battle that begins or ends fades between the two); `t` seconds, none: the lights stand still
     */
    draw(ctx, camera, { sites = null, visible = null, strength = 1, t } = {}) {
      drawTint(ctx, camera.viewW, camera.viewH, strength);
      if (sites) drawLamps(ctx, camera, sites, visible, strength, t);
    },
    dispose() { if (glow) freeCanvas(glow); glow = null; },
  };
}
