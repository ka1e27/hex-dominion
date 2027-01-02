// The crown of a round tree (the forest's, and the orchards' of a prosperous region): a clump of leaves in three tones, its shaded underside showing round the rim, the light on its upper left. It was one
// flat green with a dark half-disc across it, as green as the ground it stood on, and looked like an umbrella (PLAN-PHASE26 26G).
import { shade, mix } from './palette.js';

const CLUMP = Object.freeze([[0, -0.1, 0.48], [-0.38, 0.1, 0.34], [0.37, 0.12, 0.33], [0.02, 0.2, 0.4]]); // x, y and radius of its lobes, in crown sizes
const COATS = Object.freeze([ // one over the other: how large each lobe is, how far the whole is moved up and to the left
  { size: 1, dx: 0, dy: 0, tone: (t) => mix(t, '#173a1e', 0.55) },
  { size: 0.82, dx: -0.05, dy: -0.09, tone: (t) => shade(t, -0.09) },
  { size: 0.46, dx: -0.15, dy: -0.21, tone: (t) => shade(t, 0.13) },
]);

/**
 * @param {number} x @param {number} y the middle of the crown @param {number} r its size
 * @param {string} tone its green
 * @param {number} [uneven] -1..1: how lopsided this one is
 */
export function treeCrown(ctx, x, y, r, tone, uneven = 0) {
  for (const { size, dx, dy, tone: of } of COATS) {
    ctx.fillStyle = of(tone);
    ctx.beginPath();
    for (const [lx, ly, lr] of CLUMP) {
      const k = lr * size * (1 + uneven * lx * 0.5) * r, cx = x + (lx * (1 - uneven * 0.12) + dx) * r, cy = y + (ly + uneven * lx * 0.2 + dy) * r;
      ctx.moveTo(cx + k, cy);
      ctx.arc(cx, cy, k, 0, Math.PI * 2);
    }
    ctx.fill();
  }
}
