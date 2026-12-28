// A copy of the realm kept outside the browser (PLAN-PHASE18 18A). Safari and every browser of an iPhone delete what a page has stored once nobody has visited it for a
// week. Settings says so beside the save code; a player who never opens Settings lost a realm of many hours without a word. The map says it in time
// (scenes/world.js), and counts from the last copy: what has been played since then is what would be lost. No DOM.
import { KEEP_COPY } from '../config/pacing.js';

/**
 * How this browser keeps a realm. `forgets`: it deletes one that nobody visits for a week; the name of the place where a copy of the game has a store and a count of its own
 * ('Home Screen' on an iPhone, 'Dock' on a Mac), or null. `ownStore`: this is such a copy, and it starts empty.
 * @param {{ vendor?: string, standalone?: boolean }} nav  `navigator` (only an iPhone's knows `standalone`)
 * @param {boolean} appWindow  is the page shown as an app (`display-mode: standalone`)?
 */
export function storeOf(nav, appWindow) {
  const apple = /^Apple/.test(nav.vendor || '');
  const added = !!nav.standalone || appWindow;
  return { forgets: !apple || added ? null : 'standalone' in nav ? 'Home Screen' : 'Dock', ownStore: apple && added };
}

/** Has enough been played since the save code was last copied (or the player last told) to speak of it? */
export function copyDue({ stats }) {
  return stats.playSec - stats.copiedSec >= (stats.copiedSec > 0 ? KEEP_COPY.againSec : KEEP_COPY.firstSec);
}

/** The save code is being copied, or the player told of it: counted from here on. */
export function noteCopy({ stats }) {
  stats.copiedSec = stats.playSec;
}
