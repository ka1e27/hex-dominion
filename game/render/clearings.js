// What stands on a tile stands beside its road, its river and its fields, not on them (PLAN-PHASE26 26E, 26F). Trees and hills used to be drawn over both: a road through a forest was a row of dashes, and a river vanished.
const STEP = Math.sqrt(3) / 2;
const MID = [0, -60, -120, 180, 120, 60].map((d) => [Math.cos((d * Math.PI) / 180) * STEP, Math.sin((d * Math.PI) / 180) * STEP]); // the middle of each edge, as DIRS: E NE NW W SW SE
const HALF_WIDTH = Object.freeze({ road: 0.13, river: 0.16 }); // tiles.js draws them twice as wide
const PLOT_ROOM = 1.4; // a crown may hang a little over the edge of a field, not over a road
const ROOM = 0.74; // no further out than this from the middle of the tile (hex sizes)

/** Points along everything that runs through a tile, in hex sizes round its middle: [x, y, half its width, which way is across it (x, y)]. */
export function courses(tile) {
  const out = [];
  for (const key of ['river', 'road']) {
    const ends = MID.filter((_, d) => ((tile[key] || 0) >> d) & 1);
    const along = (a, b) => { // (the curve through the middle: its control point is 0, 0)
      for (let k = 0; k <= 16; k++) {
        const t = k / 16, u = 1 - t, dx = t * b[0] - u * a[0], dy = t * b[1] - u * a[1], d = Math.hypot(dx, dy) || 1;
        out.push([u * u * a[0] + t * t * b[0], u * u * a[1] + t * t * b[1], HALF_WIDTH[key], -dy / d, dx / d]);
      }
    };
    if (ends.length === 1) along(ends[0], [0, 0]);
    for (let k = 1; k < ends.length; k++) along(ends[k - 1], ends[k]);
  }
  return out;
}

/**
 * @param {{ river: number, road: number }} tile
 * @param {{ rot: number, u0: number, u1: number, v0: number, v1: number }[]} [plots] the tile's farmland (fields.js): nothing that grows wild stands on it
 * @returns {(x: number, y: number, r: number) => [number, number] | null} where a thing of radius `r` that was to stand at (x, y) stands so that nothing that runs through the tile is under it
 *   (hex sizes round the tile's middle); null when there is no room for it
 */
export function clearing(tile, plots = []) {
  const lanes = tile.river || tile.road ? courses(tile) : [];
  if (!lanes.length && !plots.length) return (x, y) => [x, y];
  return (x, y, r) => {
    for (let tries = 0; tries < 8; tries++) {
      let most = -Infinity, out = null; // how far it stands into the nearest lane or plot, and which way is out
      for (const [lx, ly, half, ax, ay] of lanes) {
        const over = half + r - Math.hypot(x - lx, y - ly);
        if (over > most) { most = over; const side = (x - lx) * ax + (y - ly) * ay < 0 ? -1 : 1; out = [side * ax, side * ay]; } // across the lane, to the side it is on
      }
      for (const p of plots) {
        const over = intoPlot(p, x, y, r * PLOT_ROOM);
        if (over[0] > most) [most, ...out] = over;
      }
      if (most <= 0.01) return Math.hypot(x, y) <= ROOM ? [x, y] : null;
      x += out[0] * (most + 0.01);
      y += out[1] * (most + 0.01);
    }
    return null;
  };
}

/** How far a thing of radius `r` at (x, y) reaches into a plot (negative: not at all), and the way out over its nearest side. */
export function intoPlot(p, x, y, r) {
  const c = Math.cos(p.rot), n = Math.sin(p.rot), u = x * c + y * n, v = y * c - x * n;
  const sides = [[u - p.u0 + r, -1, 0], [p.u1 - u + r, 1, 0], [v - p.v0 + r, 0, -1], [p.v1 - v + r, 0, 1]];
  const [over, du, dv] = sides.reduce((a, b) => (b[0] < a[0] ? b : a));
  return [over, du * c - dv * n, du * n + dv * c];
}
