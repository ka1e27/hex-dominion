// Marching war bands on the world map (DESIGN 10.1): every incoming raid walks visibly from the region it left towards the region of yours it marches on, in
// its faction's colour, with its strength on a badge. Browser canvas only; pure drawing.
//
//   drawWarBands(ctx, camera, bands, { time })
//   bands: [{ from: {x, y}, to: {x, y}, progress: 0..1, color, strength, label }] in world units (keep to keep)
// `time` undefined (Reduce Motion): no bobbing, the dashes stand still.
import { formatNum } from '../core/format.js';
import { arcPoints, drawLongboat, drawSeaLane } from './seaMarks.js';

/** The first of these places ([x, y] of its corner) for a pill of w x h px where nothing of `avoid` is; if there is none, the one that hides least. */
function freePlace(places, p, w, h, avoid) {
  const [x, y] = places.map(([dx, dy]) => {
    const [x0, y0] = [p.x + dx, p.y + dy];
    const hides = avoid.reduce((n, o) => n + Math.max(0, Math.min(o.x1, x0 + w) - Math.max(o.x0, x0)) * Math.max(0, Math.min(o.y1, y0 + h) - Math.max(o.y0, y0)), 0);
    return [dx, dy, hides];
  }).reduce((best, at) => (at[2] < best[2] - 0.5 ? at : best));
  return [x, y];
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} camera
 * @param {{ from: {x:number,y:number}, to: {x:number,y:number}, progress: number, color: string, strength?: number }[]} bands
 * @param {{ time?: number, avoid?: {x0:number, x1:number, y0:number, y1:number}[] }} [opts] avoid: the boxes of what is written on the map already (names, garrisons)
 */
export function drawWarBands(ctx, camera, bands, { time, avoid = [] } = {}) {
  if (!bands || !bands.length) return;
  for (const b of bands) {
    if (b.sea) { drawSeaBand(ctx, camera, b, time, avoid); continue; }
    const k0 = 0.3; // the band sets out from its border, not from the middle of its region (where the region's name sits)
    const a0 = camera.worldToScreen(b.from.x, b.from.y);
    const z = camera.worldToScreen(b.to.x, b.to.y);
    const a = { x: a0.x + (z.x - a0.x) * k0, y: a0.y + (z.y - a0.y) * k0 };
    const k = Math.max(0, Math.min(1, b.progress));
    const px = a.x + (z.x - a.x) * k;
    const py = a.y + (z.y - a.y) * k;
    ctx.save();
    // the road ahead: dashes from the band to the target, marching towards it
    ctx.setLineDash([7, 6]);
    ctx.lineDashOffset = time == null ? 0 : -(time * 14) % 13;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(8, 10, 16, 0.55)';
    ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(z.x, z.y); ctx.stroke();
    ctx.strokeStyle = b.color;
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(z.x, z.y); ctx.stroke();
    ctx.setLineDash([]);
    // an arrowhead at the target
    const ang = Math.atan2(z.y - py, z.x - px);
    ctx.translate(z.x, z.y);
    ctx.rotate(ang);
    ctx.beginPath(); ctx.moveTo(2, 0); ctx.lineTo(-9, -6); ctx.lineTo(-9, 6); ctx.closePath();
    ctx.fillStyle = b.color; ctx.strokeStyle = 'rgba(8, 10, 16, 0.8)'; ctx.lineWidth = 1.5;
    ctx.fill(); ctx.stroke();
    ctx.restore();

    // the band itself: a cluster of troop dots under a banner, bobbing as it marches
    ctx.save();
    ctx.translate(px, py);
    const bob = time == null ? 0 : Math.sin(time * 7) * 1.2;
    const dots = [[-7, 3], [0, 5], [7, 3], [-3.5, -1], [3.5, -1]];
    for (const [dx, dy] of dots) {
      ctx.beginPath(); ctx.arc(dx, dy + bob, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = b.color; ctx.fill();
      ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(8, 10, 16, 0.85)'; ctx.stroke();
    }
    // banner pole and flag
    ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(0, -2 + bob); ctx.lineTo(0, -20 + bob); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -20 + bob); ctx.lineTo(11, -16.5 + bob); ctx.lineTo(0, -13 + bob); ctx.closePath();
    ctx.fillStyle = b.color; ctx.fill(); ctx.strokeStyle = 'rgba(8, 10, 16, 0.85)'; ctx.lineWidth = 1.2; ctx.stroke();
    // strength badge
    if (b.strength != null) {
      const text = formatNum(Math.round(b.strength));
      ctx.font = '800 11px Nunito, system-ui, sans-serif';
      const w = ctx.measureText(text).width + 10;
      const hgt = 15; const r = 7.5;
      // below the band, else beside it or above, where no name of a region (labels.js returns its boxes) and no garrison's number is
      const places = [[-w / 2, 9], [12, -hgt / 2], [-w - 12, -hgt / 2], [-w / 2, -24 - hgt], [-w / 2, 22], [0, 22], [-w, 22], [14, -26], [-w - 5, -26],
        [-w / 2, 36], [-w / 2, -40 - hgt], [28, -hgt / 2], [-w - 28, -hgt / 2], [24, 16], [-w - 24, 16]]; // (and, among many numbers, a step further off)
      const [x0, top] = freePlace(places, { x: px, y: py }, w, hgt, avoid);
      const y0 = top + bob;
      ctx.beginPath();
      ctx.moveTo(x0 + r, y0); ctx.arcTo(x0 + w, y0, x0 + w, y0 + hgt, r); ctx.arcTo(x0 + w, y0 + hgt, x0, y0 + hgt, r); ctx.arcTo(x0, y0 + hgt, x0, y0, r); ctx.arcTo(x0, y0, x0 + w, y0, r);
      ctx.fillStyle = 'rgba(14, 18, 28, 0.9)'; ctx.fill();
      ctx.strokeStyle = b.color; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = '#f3ead7'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(text, x0 + w / 2, y0 + hgt / 2 + 0.5);
    }
    ctx.restore();
  }
}

/**
 * A raid that comes by sea (PLAN-PHASE12: the Sea Kings strike any coast of yours): a longboat on a dotted arc over the water from the
 * raiders' coast to your region, the strength badge beside it. `b.from` / `b.to` are world points; the arc bows out to sea.
 */
function drawSeaBand(ctx, camera, b, time, avoid) {
  const a = camera.worldToScreen(b.from.x, b.from.y);
  const z = camera.worldToScreen(b.to.x, b.to.y);
  const pts = arcPoints(a, z, 0.28, 24);
  const k = Math.max(0, Math.min(1, b.progress));
  const at = Math.min(pts.length - 2, Math.floor(k * (pts.length - 1)));
  const u = k * (pts.length - 1) - at;
  const p = { x: pts[at].x + (pts[at + 1].x - pts[at].x) * u, y: pts[at].y + (pts[at + 1].y - pts[at].y) * u };
  drawSeaLane(ctx, [p, ...pts.slice(at + 1)], b.color, time, { width: 2.2 });
  const dir = { x: pts[at + 1].x - pts[at].x, y: pts[at + 1].y - pts[at].y };
  drawLongboat(ctx, p.x, p.y, 24, dir.x, dir.y, b.color, time == null ? null : time);
  if (b.strength == null) return;
  ctx.save();
  const text = formatNum(Math.round(b.strength));
  ctx.font = '800 11px Nunito, system-ui, sans-serif';
  const w = ctx.measureText(text).width + 10;
  const hgt = 15; const r = 7.5;
  const places = [[-w / 2, 9], [16, -hgt / 2], [-w - 16, -hgt / 2], [-w / 2, -30 - hgt], [0, 22], [-w, 22], [14, -30], [-w - 14, -30]];
  const [x0, y0] = freePlace(places, p, w, hgt, avoid);
  ctx.translate(p.x, p.y);
  ctx.beginPath();
  ctx.moveTo(x0 + r, y0); ctx.arcTo(x0 + w, y0, x0 + w, y0 + hgt, r); ctx.arcTo(x0 + w, y0 + hgt, x0, y0 + hgt, r); ctx.arcTo(x0, y0 + hgt, x0, y0, r); ctx.arcTo(x0, y0, x0 + w, y0, r);
  ctx.fillStyle = 'rgba(14, 18, 28, 0.9)'; ctx.fill();
  ctx.strokeStyle = b.color; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = '#f3ead7'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x0 + w / 2, y0 + hgt / 2 + 0.5);
  ctx.restore();
}
