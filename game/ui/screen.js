// What the interface has to work with on this screen. Browser only (nothing runs on import, so the pure helper is testable in Node).
import { TEXT_SIZES } from '../config/options.js';

/**
 * A low, wide screen: a phone held sideways, where the browser's own bars leave 310 to 340 px (280 on a small one), or a desktop window at 200 % zoom.
 * The same bounds as `styles/components/lowscreen.css`; the unit test keeps the two together. Pure.
 */
export const LOW_SCREEN = Object.freeze({ maxHeight: 480, minWidth: 540, smallHeight: 299 });
export const isLowScreen = (w, h) => h <= LOW_SCREEN.maxHeight && w >= LOW_SCREEN.minWidth;
/** A small phone held sideways: too low for five powers in one column, or for two notices over a battle. */
export const isSmallLowScreen = (w, h) => isLowScreen(w, h) && h <= LOW_SCREEN.smallHeight;

/**
 * A narrow screen: an older small phone (320 px), one whose whole display is zoomed, a folded one. The gold bar has two rows there. The same bound as
 * `styles/components/narrowscreen.css`; a unit test keeps the two together. Pure.
 */
export const NARROW_SCREEN = Object.freeze({ maxWidth: 359 });
export const isNarrowScreen = (w) => w <= NARROW_SCREEN.maxWidth;

/**
 * The edges the interface keeps to, in viewport px: the whole screen, but for a notch and the corners of a phone held sideways at the left and right
 * (styles/base.css #ui) and an iPhone's home bar at the bottom (styles/tokens.css --safe-bottom).
 */
export function uiEdges() {
  const root = document.getElementById('ui');
  const r = root ? root.getBoundingClientRect() : null;
  const foot = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-bottom')) || 0;
  return { ...(r && r.width > 0 ? { left: r.left, right: r.right } : { left: 0, right: window.innerWidth }), bottom: window.innerHeight - foot };
}

/** Settings > Text size as a factor (main.js writes its name on the page): what is drawn on the map grows with it, as the interface does. */
export const textScale = () => TEXT_SIZES[document.documentElement.dataset.textSize] || 1;

/** One rem in px: 16, more with Settings > Text size. */
export const remPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
