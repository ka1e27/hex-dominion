// World-scene region labels (DESIGN §7.5, PLAYFEEL §2): name at the centroid,
// a difficulty chip under frontier regions, a crown glyph on rival capitals,
// fading out past a zoom threshold. Browser only; pure drawing — the scene
// resolves difficulty/ownership and hands over a plain data array.
import { ACCENTS } from './palette.js';
import { drawCrownPips } from './crownPips.js';
import { drawSabotageMark } from './intelMarks.js';
import { DIFFICULTY_COLORS, WORLD_SCENE } from '../scenes/timing.js';
import { drawTypeIcon, drawTwistGlyph, drawPerkGlyph, PERK_GLYPHS, drawPlagueMark, drawUnrestMark } from './featureGlyphs.js';
import { bake, blit, ctxScale, textWidth } from './spriteCache.js';

// Phase 8 perf: a region's name (outlined, an owned one with a soft shadow) and its difficulty chip are baked once per look and size and blitted while
// the zoom holds still; during a zoom they are drawn live (every frame a new size: a bake would be wasted).
let lastFontPx = 0;
let stableFrames = 0;

function labelAlpha(zoom) {
  const { labelFadeStartZoom: a, labelFadeEndZoom: b } = WORLD_SCENE;
  if (zoom <= a) return 1;
  if (zoom >= b) return 0;
  return 1 - (zoom - a) / (b - a);
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawCrown(ctx, x, y, size, color) {
  const w = size;
  const h = size * 0.62;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.strokeStyle = 'rgba(20,16,10,0.55)';
  ctx.lineWidth = Math.max(1, size * 0.08);
  ctx.beginPath();
  ctx.moveTo(-w / 2, h * 0.15);
  ctx.lineTo(-w / 2, -h * 0.1);
  ctx.lineTo(-w * 0.28, h * 0.2);
  ctx.lineTo(0, -h * 0.55);
  ctx.lineTo(w * 0.28, h * 0.2);
  ctx.lineTo(w / 2, -h * 0.1);
  ctx.lineTo(w / 2, h * 0.15);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const px of [-w * 0.28, 0, w * 0.28]) {
    ctx.beginPath();
    ctx.arc(px, -h * 0.05, size * 0.055, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * @typedef {Object} RegionLabelDatum
 * @property {number} x @property {number} y world-unit anchor
 * @property {string} name
 * @property {boolean} [isCapital] rival capital: crown glyph
 * @property {{label: 'Easy'|'Fair'|'Hard'|'Deadly', word?: string, surrender?: boolean}} [difficulty] omit for owned/non-frontier regions; `word`: what the chip says (progression.js labelWord)
 * @property {number} [priority] lower places first (0 selected, 1 frontier, 2 rival capital, 3 owned, 4 rest)
 * @property {number} [crowns] owned regions: crowns earned (0-3), drawn as gold pips under the name
 * @property {number} [sabotage] rival/free regions: sabotage steps (0-2), a torch right of the name
 * @property {string} [occupied] a region of yours the enemy occupies (DESIGN 10.2): the occupier's colour; a hatched badge left of the name
 * @property {string} [type] a region type (DESIGN 10.13): its icon in a round badge left of the name (left of the crown on a capital)
 * @property {string} [perk] the region's perk (DESIGN 3.5): its sign at the front of the difficulty chip (a capital's Throne has none)
 * @property {string} [twist] a battle twist (DESIGN 10.13): its glyph at the front of the difficulty chip, after the perk's
 * @property {boolean} [contract] a win there fulfils a contract (PLAN-PHASE24 24J): a gold dot on the corner of the chip
 * @property {boolean} [plague] a plagued rival's region (DESIGN 10.13): the plague mark right of the name
 * @property {number} [unrest] a frontier region in Unrest (PLAN-PHASE11b): 2 thinning, 1 recovering; the Unrest mark right of the name
 */

/** "Occupied" (DESIGN 10.2): a small square in the occupier's colour, hatched, with a dark rim: the same hatching as the region on the map. */
function drawOccupiedBadge(ctx, x, y, size, color) {
  const s = size * 0.9;
  ctx.save();
  ctx.translate(x, y);
  roundRect(ctx, -s / 2, -s / 2, s, s, s * 0.22);
  ctx.fillStyle = 'rgba(10,12,18,0.85)';
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.2, s * 0.16);
  for (let k = -s; k <= s; k += s * 0.34) { ctx.beginPath(); ctx.moveTo(k - s / 2, s / 2); ctx.lineTo(k + s / 2, -s / 2); ctx.stroke(); }
  ctx.restore();
  roundRect(ctx, -s / 2, -s / 2, s, s, s * 0.22);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, s * 0.1);
  ctx.stroke();
  ctx.restore();
}

/** From this zoom on a region's signs (how hard it is, its crowns) travel with its name; further out they would pile onto the neighbours' names. The map's home view stays above it (worldLayers.js realmFraming). */
export const SIGN_ZOOM = 9;

const NUDGES = [0, 0.25, -0.25, 0.5, -0.5]; // fractions of the label's own height (PLAYFEEL: up to 0.5)
const FAR_NUDGES = [...NUDGES, 0.75, -0.75, 1, -1]; // off the garrisons scouts report
const CHOSEN_NUDGES = [...FAR_NUDGES, 1.5, -1.5, 2, -2]; // the selected region's: far out its settlements stand close together
const SIDESTEPS = [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9]; // fractions of half the label's width: where no height is free of numbers, a name steps aside
const PAD = 2;
const EASIEST = ['Easy', 'Fair', 'Hard', 'Deadly'];
/** PLAN-PHASE27 27A: seen from far, the map answers "where next?": a region that can be attacked shows how hard it is and no name, the easiest first; regions of yours show nothing. The chosen one keeps its name. */
function fromFar(labelData) {
  const rank = (d) => (d.difficulty ? (d.difficulty.surrender ? 0 : 1 + EASIEST.indexOf(d.difficulty.label)) : 9);
  return labelData.filter((d) => d.priority === 0 || d.kind !== 3)
    .map((d) => (d.priority === 0 || !d.difficulty ? d : { x: d.x, y: d.y, name: '', difficulty: d.difficulty, contract: d.contract, improved: d.improved, kind: d.kind, priority: 1 }))
    .sort((a, b) => rank(a) - rank(b));
}

function overlaps(a, b) {
  return a.x0 < b.x1 + PAD && a.x1 > b.x0 - PAD && a.y0 < b.y1 + PAD && a.y1 > b.y0 - PAD;
}

/**
 * Draws region labels with greedy, priority-ordered collision avoidance: labels are placed in
 * priority order (selected > frontier > rival capital > owned > the rest); a label whose box
 * (name + crown + difficulty chip, which always travel together) overlaps one already placed is
 * first nudged up/down by up to half its height and only then skipped. Near garrison numbers it may go further, and aside.
 * @param {CanvasRenderingContext2D} ctx screen-space
 * @param {object} camera
 * @param {RegionLabelDatum[]} labelData
 * @param {{fade?: number, time?: number, garrisons?: {x:number, y:number, w:number, h:number, chosen?:boolean}[]}} [opts] garrisons: the badges on scouted regions
 *   (render/intelMarks.js), a label hides as little of them as it can, and one that would lie on those of the selected region (`chosen`) is left out; fade: extra 0..1 opacity (labels ease in with the mists);
 *   targets: far out (under SIGN_ZOOM) only what can be attacked is marked (fromFar); time: seconds, flickers the sabotage torch (omit for Reduce Motion: a still torch)
 */
export function drawRegionLabels(ctx, camera, labelData, opts = {}) {
  if (!labelData || labelData.length === 0) return [];
  const alpha = labelAlpha(camera.zoom) * (opts.fade ?? 1);
  if (alpha <= 0.01) return [];

  const fontPx = Math.max(11, Math.min(23, camera.zoom * 0.66));
  const far = !!opts.targets && camera.zoom < SIGN_ZOOM;
  const showChips = far || camera.zoom >= SIGN_ZOOM;
  const nameFont = `700 ${fontPx}px Cinzel, Georgia, serif`;
  const chipFont = Math.max(11, fontPx * 0.56); // never under 11 px (DESIGN 7.5a)
  const chipFontStr = `800 ${chipFont}px Nunito, system-ui, sans-serif`;
  const chipH = chipFont * 1.55;
  // Crown pips: 0.72 x the label font, clamped 11-16 px; they travel with their label.
  const pipPx = Math.max(11, Math.min(16, Math.round(fontPx * 0.72)));
  const W = camera.viewW;
  const H = camera.viewH;

  // Visible candidates with their unplaced boxes.
  const cands = [];
  for (const d of far ? fromFar(labelData) : labelData) {
    const p = camera.worldToScreen(d.x, d.y);
    if (p.x < -120 || p.x > W + 120 || p.y < -60 || p.y > H + 60) continue;
    const nameW = d.name ? textWidth(ctx, nameFont, d.name) : 0;
    const hasChip = !!(d.difficulty && showChips);
    const chipW = hasChip ? textWidth(ctx, chipFontStr, chipWord(d)) + chipFont * 1.1 + signW(d, chipFont) + (d.improved ? chipFont * 0.95 : 0) : 0;
    const hasPips = !!(d.crowns > 0 && showChips); // same zoom threshold as the difficulty chips
    const pipsW = hasPips ? d.crowns * pipPx + (d.crowns - 1) * Math.max(1, pipPx * 0.22) : 0;
    const torchW = (d.sabotage > 0 ? fontPx * 1.3 : 0) + (d.occupied ? fontPx * 1.3 : 0) + (d.plague ? fontPx * 1.3 : 0) + (d.unrest ? fontPx * 1.3 : 0); // right of the name / the occupied badge (the capital crown takes the left)
    const typeW = d.type ? fontPx * 1.35 : 0; // the type badge, left of the name (and of a capital's crown)
    const halfW = Math.max(nameW / 2 + (d.isCapital ? fontPx * 1.3 : 0) + typeW + torchW, chipW / 2, pipsW / 2);
    const baseY = d.name ? p.y - fontPx * 0.6 : p.y - fontPx * 0.5 - chipH / 2; // text baseline; a chip alone is centred on the place
    const top = d.name ? baseY - fontPx * 0.95 : baseY + fontPx * 0.5;
    let bottom = hasChip ? baseY + fontPx * 0.5 + chipH : baseY + fontPx * 0.3;
    if (hasPips) bottom = baseY + fontPx * 0.35 + pipPx * 0.8;
    cands.push({
      d, x: p.x, baseY, nameW, hasChip, hasPips, chipW, halfW, h: bottom - top, top,
      priority: d.priority ?? 4,
    });
  }
  cands.sort((a, b) => a.priority - b.priority);

  const placed = [];
  const out = [];
  for (const c of cands) {
    let chosen = null;
    const near = (opts.garrisons || []).filter((b) => Math.abs(b.x - c.x) < c.halfW + b.w && Math.abs(b.y - c.top - c.h / 2) < c.h * 2.5 + b.h);
    const own = c.priority === 0;
    const heights = near.length ? (own ? CHOSEN_NUDGES : FAR_NUDGES) : NUDGES;
    for (const [side, n] of (near.length ? SIDESTEPS : [0]).flatMap((s) => heights.map((k) => [s, k]))) {
      const dx = side * c.halfW;
      const dy = n * c.h;
      const box = { x0: c.x + dx - c.halfW, x1: c.x + dx + c.halfW, y0: c.top + dy, y1: c.top + dy + c.h };
      if (placed.some((o) => overlaps(box, o))) continue;
      let hides = 0;
      let taken = false;
      for (const b of near) {
        const part = Math.max(0, Math.min(box.x1, b.x + b.w / 2) - Math.max(box.x0, b.x - b.w / 2)) * Math.max(0, Math.min(box.y1, b.y + b.h / 2) - Math.max(box.y0, b.y - b.h / 2));
        hides += part;
        if (part >= 0.5 && b.chosen && !own) taken = true;
      }
      if (taken) continue;
      if (!chosen || hides < chosen.hides - 0.5) chosen = { box, dx, dy, hides };
      if (hides < 0.5) break;
    }
    if (!chosen) continue;
    placed.push(chosen.box);
    c.x += chosen.dx;
    out.push({ c, dy: chosen.dy });
  }

  if (fontPx === lastFontPx) stableFrames += 1; else { lastFontPx = fontPx; stableFrames = 0; }
  const useBakes = stableFrames >= 2;
  const dpr = useBakes ? ctxScale(ctx) : 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  for (const { c, dy } of out) {
    const { d } = c;
    const y = c.baseY + dy;
    const nameBake = useBakes && d.name ? bake(`label|${d.name}|${d.kind === 3 ? 1 : 0}|${d.priority === 0 ? 1 : 0}|${nameFont}`, dpr, () => {
      const pad = fontPx * 0.8 + 4;
      return { w: (c.nameW + pad * 2) * dpr, h: (fontPx * 1.5 + pad * 2) * dpr, ox: (c.nameW / 2 + pad) * dpr, oy: (fontPx * 1.05 + pad) * dpr };
    }, (bctx, ox, oy) => {
      bctx.scale(dpr, dpr);
      bctx.textAlign = 'center';
      bctx.textBaseline = 'alphabetic';
      bctx.lineJoin = 'round';
      drawName(bctx, d, ox / dpr, oy / dpr, fontPx, nameFont);
    }) : null;
    if (nameBake) blit(ctx, nameBake, c.x, y, dpr, dpr);
    else if (d.name) drawName(ctx, d, c.x, y, fontPx, nameFont);
    if (c.hasPips) drawCrownPips(ctx, c.x, y + fontPx * 0.35 + pipPx * 0.4, d.crowns, pipPx);
    drawMarks(ctx, c, d, y, fontPx, opts);
    if (c.hasChip) {
      const chipBake = useBakes ? bake(`chip|${chipWord(d)}|${d.perk || ''}|${d.twist || ''}|${d.improved ? 'up' : ''}|${d.contract ? 'deal' : ''}|${chipFontStr}|${c.chipW}`, dpr, () => ({ w: (c.chipW + 6) * dpr, h: (chipH + 6) * dpr, ox: (c.chipW / 2 + 3) * dpr, oy: 3 * dpr }), (bctx, ox, oy) => {
        bctx.scale(dpr, dpr);
        drawChip(bctx, c, d, ox / dpr, oy / dpr, chipFont, chipFontStr, chipH);
      }) : null;
      if (chipBake) blit(ctx, chipBake, c.x, y + fontPx * 0.5, dpr, dpr);
      else drawChip(ctx, c, d, c.x, y + fontPx * 0.5, chipFont, chipFontStr, chipH);
    }
  }
  ctx.restore();
  return placed; // the screen boxes the labels took ({ x0, x1, y0, y1 }): later map marks keep off them (war-band badges)
}

/** The region's name, centred on (x, y) at its baseline: outlined, an owned region's with a heavier, darker stroke and a soft shadow. */
function drawName(ctx, d, x, y, fontPx, nameFont) {
  ctx.font = nameFont;
  // a region of yours sits on the blue-green owned tint, where cream text needs more than the usual outline (it read poorly zoomed in): a heavier, darker
  // stroke and a soft shadow behind the name
  const owned = d.kind === 3;
  ctx.lineWidth = Math.max(2, fontPx * (owned ? 0.34 : 0.22));
  ctx.strokeStyle = owned ? 'rgba(6,20,38,0.92)' : 'rgba(20,16,10,0.75)';
  if (owned) { ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = Math.max(2, fontPx * 0.3); }
  ctx.strokeText(d.name, x, y);
  ctx.shadowBlur = 0;
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = d.priority === 0 ? ACCENTS.goldSoft : ACCENTS.cream;
  ctx.fillText(d.name, x, y);
}

/** What travels beside the name: the sabotage torch, the plague mark, the Unrest mark, the occupied badge, a capital's crown, the region type's badge. */
function drawMarks(ctx, c, d, y, fontPx, opts) {
  if (d.sabotage > 0) drawSabotageMark(ctx, c.x + c.nameW / 2 + fontPx * 0.8, y - fontPx * 0.32, fontPx * 1.15, opts.time);
  if (d.plague) drawPlagueMark(ctx, c.x + c.nameW / 2 + fontPx * (0.8 + (d.sabotage > 0 ? 1.3 : 0) + (d.occupied ? 1.3 : 0)), y - fontPx * 0.36, fontPx * 1.15);
  if (d.unrest) drawUnrestMark(ctx, c.x + c.nameW / 2 + fontPx * (0.8 + (d.sabotage > 0 ? 1.3 : 0) + (d.occupied ? 1.3 : 0) + (d.plague ? 1.3 : 0)), y - fontPx * 0.36, fontPx * 1.15, d.unrest === 2);
  if (d.occupied) drawOccupiedBadge(ctx, c.x + c.nameW / 2 + fontPx * (d.sabotage > 0 ? 2.1 : 0.8), y - fontPx * 0.32, fontPx * 1.05, d.occupied);
  if (d.isCapital) drawCrown(ctx, c.x - c.nameW / 2 - fontPx * 0.75, y - fontPx * 0.32, fontPx * 0.9, ACCENTS.gold);
  if (d.type) drawTypeIcon(ctx, d.type, c.x - c.nameW / 2 - fontPx * (d.isCapital ? 2.05 : 0.8), y - fontPx * 0.34, fontPx * 1.1);
}

const chipWord = (d) => d.difficulty.word || d.difficulty.label;

/** The room the signs at the chip's front take: the perk's, then the twist's. */
const signW = (d, chipFont) => (PERK_GLYPHS[d.perk] ? chipFont * 1.35 : 0) + (d.twist ? chipFont * 1.25 : 0);

/** The difficulty chip (with the perk's sign and the twist's glyph at its front), its top edge centred on (x, chipY). */
function drawChip(ctx, c, d, x, chipY, chipFont, chipFontStr, chipH) {
  const color = (d.difficulty.surrender ? DIFFICULTY_COLORS.Easy : DIFFICULTY_COLORS[d.difficulty.label]) || ACCENTS.muted; // it yields: nothing is easier
  ctx.font = chipFontStr;
  const chipW = c.chipW;
  roundRect(ctx, x - chipW / 2, chipY, chipW, chipH, chipH / 2);
  ctx.fillStyle = 'rgba(10,12,18,0.6)';
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const glyphW = signW(d, chipFont);
  const front = x - chipW / 2 + chipFont * 0.45;
  drawPerkGlyph(ctx, d.perk, front + chipFont * 0.6, chipY + chipH / 2, chipFont * 1.2);
  if (d.twist) drawTwistGlyph(ctx, d.twist, front + glyphW - chipFont * 0.625, chipY + chipH / 2, chipFont * 1.15);
  // an upgrade just made it easier (world.js noteEasier): a green "▲" after the label
  const upW = d.improved ? chipFont * 0.95 : 0;
  if (upW) {
    const ax = x + chipW / 2 - chipFont * 0.45 - upW / 2;
    const ay = chipY + chipH / 2;
    const s = chipFont * 0.3;
    ctx.beginPath();
    ctx.moveTo(ax, ay - s);
    ctx.lineTo(ax + s * 1.05, ay + s * 0.8);
    ctx.lineTo(ax - s * 1.05, ay + s * 0.8);
    ctx.closePath();
    ctx.fillStyle = DIFFICULTY_COLORS.Easy;
    ctx.fill();
  }
  ctx.fillStyle = color;
  ctx.fillText(chipWord(d), x + glyphW / 2 - upW / 2, chipY + chipH / 2 + 0.5);
  if (d.contract) { // on the corner the chip's round end leaves free, like the dot on a button of the bar
    ctx.beginPath();
    ctx.arc(x + chipW / 2 - chipH * 0.16, chipY + chipH * 0.12, Math.max(2.5, chipFont * 0.32), 0, Math.PI * 2);
    ctx.fillStyle = ACCENTS.gold;
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(10,12,18,0.9)';
    ctx.stroke();
  }
  ctx.textBaseline = 'alphabetic';
}
