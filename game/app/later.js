// A module the game loads after the start, on first use (PLAN-PHASE24 24M). Chrome asks for it again when its first load failed; Safari's engine does not: whatever once failed to
// load stays failed there until the page is opened anew, and "Try again when you are online" was not true on an iPhone. So the network is asked with ordinary requests first, for the
// module and for whatever it needs that the page has not loaded yet; import() comes only when all of it is there, and takes it from the browser's cache.
//
//   importLater(path, import.meta.url).then((m) => ..., () => { /* not now: ask again later */ });   (the path in quotes: tools/modulepreload.mjs reads the calls)
const NEEDS = /(?:^|\n)[ \t]*(?:import|export)\s+(?:[^'";]*?\sfrom\s*)?['"](\.{1,2}\/[^'"]+)['"]/g; // (static imports, as in tools/modulepreload.mjs)
const loadedAtStart = () => [...document.querySelectorAll('link[rel="modulepreload"]')].map((l) => l.href);

/**
 * @param {string} path relative to `from`
 * @param {string} from the asking module's import.meta.url
 * @param {{ ask?: typeof fetch, have?: () => string[], load?: (url: string) => Promise<object> }} [deps] the tests' own
 */
export async function importLater(path, from, { ask = typeof document === 'undefined' ? null : (u) => fetch(u), have = loadedAtStart, load = (u) => import(u) } = {}) {
  const url = new URL(path, from).href;
  if (ask) { // (none in the tests, which load from the disk)
    const seen = new Set(have());
    const reach = async (u) => {
      if (seen.has(u)) return;
      seen.add(u);
      const got = await ask(u);
      if (!got.ok) throw new TypeError(`${got.status} for ${u}`);
      await Promise.all([...(await got.text()).matchAll(NEEDS)].map((m) => reach(new URL(m[1], u).href)));
    };
    await reach(url);
  }
  return load(url);
}
