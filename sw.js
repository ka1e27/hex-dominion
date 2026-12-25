// Service worker: offline play, installability and quick returns for Hex Dominion 2.
//
// ONE DEPLOY, ONE CACHE (PLAN-PHASE17 17K). The game is about 290 modules. A page that gets some of them from before an update and some from after it does not
// start, or starts and is wrong; and any visitor who came back over a slow connection after a deploy could get that mix, because a file that took more than a
// few seconds was answered from the one cache there was, whatever version it held. So each deploy has a cache of its own, named by the stamp GitHub Pages puts
// on every file of a deploy (Last-Modified), and a page gets all its files from the deploy its HTML came from:
//   - the PAGE is network-first: a visit runs the newest deploy. Offline, after a 5xx, or when the network takes more than a few seconds, it comes from the
//     newest COMPLETE cache, and so does everything it asks for;
//   - its FILES come from its deploy's cache when they are there (the same deploy, so the same file: nothing to ask the network), else from the network,
//     however long that takes. A file that never comes is the boot guard's business (index.html).
// A cache is complete once a page of that deploy has STARTED and every file it uses is stored. Caches of other deploys go at the next visit.
// A server that sends no stamp (tools/serve.js without --base) has a single cache, and its files are network-first with that cache as the fallback.
//
// It deletes NOTHING BUT `hexdominion-*` caches: ka1e27.github.io is ONE origin shared by every GitHub Pages project of the same owner.
// Everything is relative to the worker's SCOPE, never to "/": the site lives under a project subpath (https://ka1e27.github.io/hex-dominion/).
const CACHE_PREFIX = 'hexdominion-';
const SET = 'hexdominion-v2-6'; // the cache of a deploy is named SET + ' ' + its stamp
const SHELL = ['./', './index.html', './manifest.webmanifest', './favicon.svg', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png'];
const NETWORK_TIMEOUT_MS = 3500; // with a cached page at hand, a network that has not answered by then loses
const COMPLETE = './__complete'; // the entry that marks a complete cache; it holds the time its files were last checked
const RECHECK_MS = 24 * 60 * 60 * 1000; // and once a day they are asked for again (cheap: "not modified"), should a host ever stamp its files another way

/** Client id -> { set, cached }: the cache a page takes its files from, and whether the page itself came from there. Lost when the browser stops the worker. */
const pages = new Map();
const pageOf = (id) => pages.get(id) || pages.get('last') || null; // 'last': browsers without resultingClientId

const isFontHost = (url) => url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
const inScope = (path) => new URL(path, self.registration.scope).href;
const after = (ms) => new Promise((resolve) => { setTimeout(() => resolve(null), ms); });

/**
 * Is `res` plausibly the thing `req` asked for? A captive portal or a broken proxy answers a `.js` request with an HTML page and a 200: caching or serving it
 * would break the game until the cache is cleared. Judged by what the request is for (its destination, else its extension) against the Content-Type.
 */
function plausible(req, res) {
  if (!res || res.type === 'opaque') return true; // fonts and the like: cannot be inspected
  const type = (res.headers.get('Content-Type') || '').toLowerCase();
  if (!type) return true;
  const path = new URL(req.url).pathname.toLowerCase();
  const dest = req.destination || '';
  const isHtml = type.includes('text/html');
  if (dest === 'script' || /\.m?js$/.test(path)) return type.includes('javascript') || type.includes('ecmascript');
  if (dest === 'style' || /\.css$/.test(path)) return type.includes('css');
  if (dest === 'image' || /\.(png|jpe?g|gif|webp|svg|ico)$/.test(path)) return type.startsWith('image/');
  if (/\.(json|webmanifest)$/.test(path) || dest === 'manifest') return type.includes('json');
  if (dest === 'document' || /\.html?$/.test(path) || path.endsWith('/')) return isHtml;
  return true;
}
const good = (req, res) => !!res && (res.ok || res.type === 'opaque') && plausible(req, res);
const gone = (res) => !!res && res.status >= 400 && res.status < 500; // a real 404/403: the file is gone, do not pretend otherwise

const offlineResponse = () => new Response('Offline, and this file was never cached.', {
  status: 503, headers: { 'Content-Type': 'text/plain' },
});

/** The cache of the deploy a page belongs to. */
function setOf(res) {
  const stamp = res.headers.get('Last-Modified');
  return stamp ? `${SET} ${stamp}` : SET;
}

/** Our copy of a file in one deploy's cache. (caches.match with a name: caches.open would create a cache that is not there.) */
const copyIn = async (set, req) => (set ? caches.match(req, { cacheName: set, ignoreSearch: true }) : undefined);

/** The cache a page can start from without the network: the newest complete one, else the newest. */
async function bestSet() {
  const sets = (await caches.keys()).filter((name) => name.startsWith(SET)).reverse();
  for (const set of sets) if (await copyIn(set, inScope(COMPLETE))) return set;
  return sets[0] || null;
}

/** Stores a file; false when it could not be (storage full). */
async function store(set, req, res) {
  try { await (await caches.open(set)).put(req, res); return true; } catch { return false; }
}

/** The network's answer, or null: it failed, or a copy is at hand and it was slow. */
async function ask(network, copy) {
  network.catch(() => {}); // nobody may be waiting for it any more
  try { return await (copy ? Promise.race([network, after(NETWORK_TIMEOUT_MS)]) : network); } catch { return null; }
}

async function answerPage(e) {
  const req = e.request;
  const id = e.resultingClientId || 'last';
  const best = await bestSet();
  const copy = await copyIn(best, req);
  const network = fetch(req, { cache: 'no-cache' });
  const res = await ask(network, copy);
  if (good(req, res)) {
    const set = setOf(res);
    pages.set(id, { set, cached: false });
    e.waitUntil(store(set, req, res.clone()).then(() => tidy([set, best])));
    return res;
  }
  if (!copy || gone(res)) return res || offlineResponse();
  pages.set(id, { set: best, cached: true });
  e.waitUntil(network.then((late) => updateFrom(req, late, best)).catch(() => {}));
  return copy;
}

async function answerFile(e) {
  const req = e.request;
  const page = pageOf(e.clientId);
  const set = page ? page.set : await bestSet();
  const copy = await copyIn(set, req);
  // the page's own deploy, so the file it wants. (cache: 'reload' is how the boot guard says that our copies may be bad.)
  if (copy && req.cache !== 'reload' && (set !== SET || (page && page.cached))) return copy;
  const res = await ask(fetch(req, { cache: 'no-cache' }), copy);
  if (good(req, res)) {
    if (set) e.waitUntil(store(set, req, res.clone()));
    return res;
  }
  return copy && !gone(res) ? copy : res || offlineResponse();
}

/** Google Fonts: the cached copy first (immutable URLs), so text renders offline too. */
async function answerFont(e) {
  const page = pageOf(e.clientId);
  const set = page ? page.set : await bestSet();
  const copy = await copyIn(set, e.request);
  if (copy) return copy;
  try {
    const res = await fetch(e.request);
    if (set && good(e.request, res)) e.waitUntil(store(set, e.request, res.clone()));
    return res;
  } catch {
    return new Response('', { status: 504 });
  }
}

/** The stylesheets a stylesheet imports. (The page's list may lack them: a browser need not report them when they came from its memory.) */
const importsOf = (href, css) => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/@import\s+(?:url\(\s*)?['"]?([^'")\s;]+)/g)].map((m) => new URL(m[1], href).href);

/** Makes sure that a cache holds `href` (and what it imports); false when it could not be had. */
async function hold(set, href, recheck, seen) {
  if (seen.has(href)) return true;
  seen.add(href);
  const url = new URL(href);
  const font = isFontHost(url);
  if (url.origin !== self.location.origin && !font) return true; // not ours to keep
  try {
    let copy = font || !recheck ? await copyIn(set, href) : null;
    if (!copy) {
      // 'no-cache': the browser's own copy will do if the server says it is current, so a first visit does not download the game twice
      const req = font ? new Request(href, { mode: 'no-cors' }) : new Request(href, { cache: 'no-cache' });
      const res = await fetch(req);
      if (!good(req, res)) return font || gone(res);
      copy = res.clone();
      if (!(await store(set, href, res))) return font;
    }
    if (font || !/\.css$/.test(url.pathname)) return true;
    return (await Promise.all(importsOf(href, await copy.text()).map((u) => hold(set, u, recheck, seen)))).every(Boolean);
  } catch {
    return font; // text renders without them
  }
}

/** Fetches what a cache lacks of the shell and of `urls`; when nothing is missing any more, the cache is complete. */
async function complete(set, urls) {
  const mark = await copyIn(set, inScope(COMPLETE));
  const recheck = !!mark && Date.now() - Number(await mark.text()) > RECHECK_MS;
  if (recheck) { // only while the site is still at this deploy: the files of a newer one belong in its own cache
    const req = new Request(self.registration.scope, { cache: 'no-cache' });
    const res = await fetch(req);
    if (!good(req, res) || setOf(res) !== set) return;
  }
  const seen = new Set();
  const held = await Promise.all([...SHELL, ...urls].map((u) => hold(set, inScope(u), recheck, seen)));
  if (held.every(Boolean) && (!mark || recheck)) await store(set, inScope(COMPLETE), new Response(String(Date.now())));
}

/** Every file of the site a page names: its modules, styles and icons, and the modules it loads later (the hd-lazy list, tools/modulepreload.mjs). */
function filesOf(html) {
  const lazy = /name="hd-lazy" content="([^"]*)"/.exec(html);
  return [...[...html.matchAll(/(?:href|src)="(\.\/[^"]+)"/g)].map((m) => m[1]), ...(lazy ? lazy[1].split(' ').filter(Boolean) : [])];
}

/** The network was too slow for this visit, but it brought the page of a newer deploy: fetch that deploy now, for the next one. */
async function updateFrom(req, res, have) {
  if (!good(req, res) || setOf(res) === have) return;
  const files = filesOf(await res.clone().text());
  if (await store(setOf(res), req, res)) await complete(setOf(res), files);
}

/** A page says that it runs, and what it uses. A first visit's page was loaded before there was a worker: its deploy is the one the site has now. */
async function started(id, urls) {
  let page = pageOf(id);
  if (!page) {
    const req = new Request(self.registration.scope, { cache: 'no-cache' });
    const res = await fetch(req);
    if (!good(req, res)) return;
    page = { set: setOf(res), cached: false };
    pages.set(id, page);
    await store(page.set, req, res);
  }
  if (!page.cached) await complete(page.set, urls);
}

/** Drops our caches that no page needs: all but the ones named and those of the pages this worker knows. */
async function tidy(keep) {
  const needed = new Set([...keep, ...[...pages.values()].map((page) => page.set)]);
  for (const name of await caches.keys()) if (name.startsWith(CACHE_PREFIX) && !needed.has(name)) await caches.delete(name);
}

self.addEventListener('install', () => { self.skipWaiting(); });

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith(CACHE_PREFIX) && !name.startsWith(SET)) await caches.delete(name);
    await self.clients.claim(); // the page hands its file list to a worker that takes it over (index.html), so a first visit can be reloaded offline
  })());
});

self.addEventListener('message', (e) => {
  const data = e.data;
  if (data && data.type === 'precache' && Array.isArray(data.urls)) e.waitUntil(started(e.source ? e.source.id : 'last', data.urls).catch(() => {}));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const font = isFontHost(url);
  if (url.origin !== self.location.origin && !font) return;
  const answer = font ? answerFont(e) : req.mode === 'navigate' ? answerPage(e) : answerFile(e);
  e.respondWith(answer.catch(() => fetch(req))); // a browser whose cache storage is broken still gets the game
});
