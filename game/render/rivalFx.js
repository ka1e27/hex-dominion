// The rivals' own moves on the battlefield (PLAN-PHASE25 25C): pure drawing, in screen px. The controller (scenes/battleRivals.js) owns positions and times.
//
//   drawMarch(ctx, a, b, k, t, still, color, quick)   the way a called move will take, from a to b ({x, y}): it grows with k (0..1), its chevrons run
//   drawTarget(ctx, x, y, r, k, t, still, color)      the settlement it is meant for: a ring that closes, and a countdown arc
//   drawWatched(ctx, x, y, r, t, still, color)        under the Eye: a dome of its light, the walls that hold more
//   drawEye(ctx, x, y, s, { open, look, color, alpha })   the Eye itself; open 0 (shut) .. 1, look {x, y} (-1..1) where the iris turns
import { rgba } from './palette.js';

const TAU = Math.PI * 2;
const DARK = 'rgba(12, 10, 18, 0.72)';
const RY = 0.86; // a ring on the ground, seen from above at the map's angle (as ashenFx.js)

export function drawMarch(ctx, a, b, k, t, still, color, quick = false) {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len < 24) return;
  const [ux, uy] = [(b.x - a.x) / len, (b.y - a.y) / len];
  const from = Math.min(18, len * 0.2);
  const to = from + (len - 2 * from) * Math.min(1, 0.25 + k);
  const step = quick ? 15 : 19;
  const size = quick ? 4.5 : 6;
  const run = still ? 0 : (t * (quick ? 62 : 26)) % step;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [width, style] of [[quick ? 4.6 : 6, DARK], [quick ? 2.2 : 3.2, color]]) {
    ctx.lineWidth = width;
    ctx.strokeStyle = style;
    ctx.beginPath();
    for (let d = from + run; d <= to; d += step) {
      const x = a.x + ux * d;
      const y = a.y + uy * d;
      ctx.moveTo(x - ux * size - uy * size * 0.8, y - uy * size + ux * size * 0.8);
      ctx.lineTo(x, y);
      ctx.lineTo(x - ux * size + uy * size * 0.8, y - uy * size - ux * size * 0.8);
    }
    ctx.stroke();
  }
  ctx.restore();
}

export function drawTarget(ctx, x, y, r, k, t, still, color) {
  const pulse = still ? 1 : 1 + 0.04 * Math.sin(t * 10);
  ctx.save();
  ctx.fillStyle = rgba(color, 0.1 + 0.14 * k);
  ctx.beginPath(); ctx.ellipse(x, y, r * pulse, r * RY * pulse, 0, 0, TAU); ctx.fill();
  const inner = r * (1.55 - 0.55 * k); // it closes on the settlement
  ctx.lineWidth = Math.max(1.5, r * 0.04);
  ctx.strokeStyle = rgba(color, 0.3 + 0.5 * k);
  ctx.beginPath(); ctx.ellipse(x, y, inner, inner * RY, 0, 0, TAU); ctx.stroke();
  ctx.lineWidth = Math.max(4, r * 0.13);
  ctx.strokeStyle = DARK;
  ctx.beginPath(); ctx.ellipse(x, y, r, r * RY, 0, 0, TAU); ctx.stroke();
  ctx.lineWidth = Math.max(2.5, r * 0.085);
  ctx.strokeStyle = color;
  ctx.beginPath(); ctx.ellipse(x, y, r, r * RY, 0, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - k)); ctx.stroke();
  ctx.restore();
}

export function drawWatched(ctx, x, y, r, t, still, color) {
  const breath = still ? 0.5 : 0.5 + 0.5 * Math.sin(t * 1.9);
  ctx.save();
  const g = ctx.createRadialGradient(x, y, r * 0.35, x, y, r);
  g.addColorStop(0, rgba(color, 0.06));
  g.addColorStop(0.75, rgba(color, 0.2 + 0.06 * breath));
  g.addColorStop(1, rgba(color, 0.42));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(x, y, r, r * RY, 0, 0, TAU); ctx.fill();
  ctx.lineWidth = Math.max(3.5, r * 0.09);
  ctx.strokeStyle = DARK;
  ctx.beginPath(); ctx.ellipse(x, y, r, r * RY, 0, 0, TAU); ctx.stroke();
  ctx.lineWidth = Math.max(2, r * 0.05);
  ctx.strokeStyle = rgba(color, 0.95);
  ctx.beginPath(); ctx.ellipse(x, y, r, r * RY, 0, 0, TAU); ctx.stroke();
  ctx.restore();
}

export function drawEye(ctx, x, y, s, { open = 1, look = { x: 0, y: 0 }, color, alpha = 1 } = {}) {
  if (alpha <= 0.01) return;
  const w = s;
  const h = s * 0.62 * open;
  const lids = () => { ctx.beginPath(); ctx.moveTo(x - w, y); ctx.quadraticCurveTo(x, y - h * 1.75, x + w, y); ctx.quadraticCurveTo(x, y + h * 1.75, x - w, y); ctx.closePath(); };
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const halo = ctx.createRadialGradient(x, y, s * 0.3, x, y, s * 1.7);
  halo.addColorStop(0, rgba(color, 0.55 * Math.max(0.25, open)));
  halo.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(x, y, s * 1.7, 0, TAU); ctx.fill();
  if (open > 0.12) {
    lids();
    ctx.fillStyle = '#f7efff';
    ctx.fill();
    ctx.save();
    ctx.clip();
    const [ix, iy] = [x + look.x * w * 0.38, y + look.y * s * 0.16];
    ctx.fillStyle = '#6d1b99';
    ctx.beginPath(); ctx.arc(ix, iy, s * 0.42, 0, TAU); ctx.fill();
    ctx.fillStyle = '#1b0629';
    ctx.beginPath(); ctx.arc(ix, iy, s * 0.21, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(ix - s * 0.13, iy - s * 0.14, s * 0.09, 0, TAU); ctx.fill();
    ctx.restore();
  }
  const shut = () => { ctx.beginPath(); ctx.moveTo(x - w, y); ctx.quadraticCurveTo(x, y + s * 0.5, x + w, y); for (const d of [-0.5, 0, 0.5]) { ctx.moveTo(x + d * w, y + s * (0.24 - 0.14 * Math.abs(d))); ctx.lineTo(x + d * w * 1.25, y + s * 0.5); } };
  for (const [width, style] of [[Math.max(3.4, s * 0.3), DARK], [Math.max(1.6, s * 0.13), color]]) {
    ctx.lineWidth = width;
    ctx.strokeStyle = style;
    if (open > 0.12) lids(); else shut();
    ctx.stroke();
  }
  ctx.restore();
}
