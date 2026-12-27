// A region's card lies over part of the map, on an upright phone over more than half of it: the region it is about stays in sight beside it (DESIGN §7.5).
// world.js: `make` when a card opens or the phone was turned, `follow` in every frame, before the camera's own step; `reveal` for the keyboard's cursor.

const GAP = { sheet: 12, column: 16 }; // CSS px kept free between the region's name and the card
const INSET = 56; // … and from the name to any edge of the free part of the screen, where there is room for it
const EDGE = 24; // CSS px from that edge at which the keyboard's cursor still counts as seen

/**
 * @param {object} deps
 * @param {object} deps.camera
 * @param {HTMLElement} deps.dock what holds the card: a sheet at the bottom of an upright phone, a column at the right elsewhere
 * @param {() => {x0: number, y0: number, x1: number, y1: number}} deps.free the part of the screen the rest of the interface leaves to the map
 * @param {() => ({x: number, y: number}|undefined)} deps.anchor where the name of the chosen region is on the map
 * @param {() => boolean} deps.pressing
 */
export function createCardRoom({ camera, dock, free, anchor, pressing }) {
  let roomFor = 0; // the map has made room for a card that lies over so many CSS px at the bottom of the screen

  /** Where the card is, or will be once it has slid in: offsets know nothing of that movement. (#ui, which they count from, keeps clear of a notch.) */
  function place() {
    if (dock.hidden || !dock.offsetParent) return null;
    const ui = dock.offsetParent.getBoundingClientRect();
    return { sheet: dock.offsetWidth > camera.viewW * 0.7, left: ui.left + dock.offsetLeft, top: ui.top + dock.offsetTop };
  }

  /** CSS px at the bottom of the screen that lie under a card: none beside a column. */
  const under = (card) => (card && card.sheet ? camera.viewH - card.top : 0);

  /** The part of the screen that is the map's: what the interface leaves free, less the card if one is open. */
  function room(card) {
    const rect = free();
    if (card && card.sheet) rect.y1 = Math.min(rect.y1, card.top - GAP.sheet);
    else if (card) rect.x1 = Math.min(rect.x1, card.left - GAP.column);
    return rect;
  }

  /** The map flies until a place is at (x, y) on the screen: at the zoom it is flying to already, and in the time that flight had left. */
  function bring(a, x, y, goal, ms, ease) {
    const { zoom } = goal;
    camera.flyTo({ x: a.x - (x - camera.viewW / 2) / zoom, y: a.y - (y - camera.viewH / 2) / zoom, zoom }, Math.max(ms, goal.ms), ease);
  }

  /** Moves the map until the chosen region is seen beside its card, with a comfortable inset. One that is seen well already, or will be when a flight has landed, stays. */
  function make() {
    const a = anchor();
    const card = place();
    if (!a || !card) return;
    roomFor = under(card);
    const rect = room(card);
    const cx = (rect.x0 + rect.x1) / 2;
    const cy = (rect.y0 + rect.y1) / 2;
    const goal = camera.goal();
    const p = camera.worldToScreen(a.x, a.y, goal);
    const inside = (v, lo, hi) => { const inset = Math.min(INSET, (hi - lo) / 2); return Math.max(lo + inset, Math.min(hi - inset, v)); };
    const tx = inside(p.x, rect.x0, rect.x1);
    const ty = inside(p.y, rect.y0, rect.y1);
    if (Math.abs(tx - p.x) < 1 && Math.abs(ty - p.y) < 1) return;
    // Aim halfway to the middle of the free part, not at its edge, so the region sits comfortably.
    bring(a, tx + (cx - tx) * 0.5, ty + (cy - ty) * 0.5, goal, 420, 'outCubic');
  }

  /**
   * The camera's limits go by what the card leaves free, however it opens, closes or grows, or a region at the edge of the land slides back under it. When a
   * phone's card grows too near to a region that could be seen (the room for "Attack!" is 101 px), the map makes room again: not under a press, and not if the
   * player has taken the map elsewhere.
   */
  function follow() {
    const card = place();
    const px = under(card);
    camera.cover(card && !card.sheet ? camera.viewW - card.left : 0, px);
    if (px > roomFor) {
      if (pressing() || camera.isMoving()) return;
      const a = anchor();
      const p = a && camera.worldToScreen(a.x, a.y);
      const seen = p && p.x > 0 && p.x < camera.viewW && p.y < camera.viewH - roomFor;
      if (seen && p.y > camera.viewH - px - GAP.sheet - INSET) make();
    }
    roomFor = px;
  }

  /** Another place on the map (the keyboard's cursor) that is out of sight, under a bar or under the card: it goes to the middle of what is free. */
  function reveal(a) {
    const { x0, y0, x1, y1 } = room(place());
    const goal = camera.goal();
    const p = camera.worldToScreen(a.x, a.y, goal);
    if (p.x >= x0 + EDGE && p.x <= x1 - EDGE && p.y >= y0 + EDGE && p.y <= y1 - EDGE) return;
    bring(a, (x0 + x1) / 2, (y0 + y1) / 2, goal, 350);
  }

  return { make, follow, reveal };
}
