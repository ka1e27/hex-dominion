// What stands on a tile stands beside its road and its river, not on them (PLAN-PHASE26 26E). Trees and hills used to be drawn over both: a road through a forest was a row of dashes, and a river vanished.
const STEP = Math.sqrt(3) / 2;
const MID = [0, -60, -120, 180, 120, 60].map((d) => [Math.cos((d * Math.PI) / 180) * STEP, Math.sin((d * Math.PI) / 180) * STEP]); // the middle of each edge, as DIRS: E NE NW W SW SE
const HALF_WIDTH = Object.freeze({ road: 0.13, river: 0.16 }); // tiles.js draws them twice as wide
const ROOM = 0.74; // no further out than this from the middle of the tile (hex sizes)

/** Points along everything that runs through a tile, in hex sizes round its middle: [x, y, half its width, which way is across it (x, y)]. */
function courses(tile) {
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
 * @returns {(x: number, y: number, r: number) => [number, number] | null} where a thing of radius `r` that was to stand at (x, y) stands so that nothing that runs through the tile is under it
 *   (hex sizes round the tile's middle); null when there is no room for it
 */
export function clearing(tile) {
  const lanes = tile.river || tile.road ? courses(tile) : [];
  if (!lanes.length) return (x, y) => [x, y];
  return (x, y, r) => {
    for (let tries = 0; tries < 8; tries++) {
      let most = -Infinity, near = null; // how far into the nearest lane it stands
      for (const lane of lanes) {
        const over = lane[2] + r - Math.hypot(x - lane[0], y - lane[1]);
        if (over > most) [most, near] = [over, lane];
      }
      if (most <= 0.01) return Math.hypot(x, y) <= ROOM ? [x, y] : null;
      const side = (x - near[0]) * near[3] + (y - near[1]) * near[4] < 0 ? -1 : 1; // out across the lane, to the side it is on
      x += side * near[3] * (most + 0.01);
      y += side * near[4] * (most + 0.01);
    }
    return null;
  };
}
