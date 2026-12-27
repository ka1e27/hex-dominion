// The service worker's logic (sw.js), run in Node against a small fake CacheStorage and a fake GitHub Pages (every file of a deploy carries the same
// Last-Modified). PLAN-PHASE17 17K: one deploy, one cache; a page never gets files of two versions. And as before: only OUR caches are ever deleted
// (ka1e27.github.io is one origin for every GitHub Pages project of the owner), and bad answers (a 5xx, a captive portal's HTML) never enter a cache.
// The real-browser half is tools/check.mjs --base=temp.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SOURCE = readFileSync(new URL('../../sw.js', import.meta.url), 'utf8');
const ORIGIN = 'https://pages.test';
const SITE = `${ORIGIN}/temp/`;
const MAIN = `${SITE}game/main.js`;
const HEX = `${SITE}game/core/hex.js`;
const A = 'Mon, 12 Oct 2026 21:39:43 GMT';
const B = 'Tue, 13 Oct 2026 08:00:00 GMT';
const setName = (stamp) => `hexdominion-v2-6 ${stamp}`;
const urlOf = (r) => (typeof r === 'string' ? r : r.url);

function fakeCaches(initial = {}) {
  const stores = new Map(Object.entries(initial).map(([name, files]) => [name, new Map(Object.entries(files))]));
  const find = (name, req, opts = {}) => {
    const u = new URL(urlOf(req));
    for (const [k, v] of stores.get(name) || []) {
      const ku = new URL(k);
      if (k === u.href || (opts.ignoreSearch && ku.origin + ku.pathname === u.origin + u.pathname)) return v.clone();
    }
    return undefined;
  };
  const handle = (name) => ({
    async match(req, opts) { return find(name, req, opts); },
    async put(req, res) { stores.get(name).set(new URL(urlOf(req)).href, res); },
    async keys() { return [...stores.get(name).keys()].map((u) => ({ url: u })); },
  });
  return {
    stores,
    async open(name) { if (!stores.has(name)) stores.set(name, new Map()); return handle(name); },
    async keys() { return [...stores.keys()]; },
    async delete(name) { return stores.delete(name); },
    async match(req, opts = {}) {
      for (const name of opts.cacheName ? [opts.cacheName] : stores.keys()) { const hit = stores.has(name) && find(name, req, opts); if (hit) return hit; }
      return undefined;
    },
  };
}

/** Loads sw.js into a sandbox with a fake `self`; returns the registered listeners and the pieces a test needs. */
function loadWorker({ caches, fetchImpl, timeoutMs = 30, now = () => Date.now() }) {
  const listeners = {};
  const self = {
    location: { origin: ORIGIN },
    registration: { scope: SITE },
    clients: { claim: async () => {} },
    skipWaiting: () => {},
    addEventListener: (type, fn) => { listeners[type] = fn; },
  };
  const FakeDate = { now };
  const ctx = vm.createContext({
    self, caches, fetch: fetchImpl, Request, Response, URL, Promise, Map, Set, console, Date: FakeDate,
    // the worker waits 3.5 s for a slow network: the test waits milliseconds
    setTimeout: (fn, ms) => setTimeout(fn, ms >= 3000 ? timeoutMs : ms),
    clearTimeout,
  });
  vm.runInContext(SOURCE, ctx);
  return { listeners, self };
}

/** Sends one request through the worker: a page's own (`page: id`, a navigation) or a file a page asks for (`from: id`). Waits for the worker's background work too. */
async function ask(worker, url, { page, from, cache = 'default', settle = true } = {}) {
  const pending = [];
  let responded = null;
  // a Request cannot be made with mode 'navigate', so an event carries a plain object with the fields the worker reads
  const request = { url, method: 'GET', mode: page ? 'navigate' : 'cors', destination: page ? 'document' : '', cache };
  worker.listeners.fetch({ request, clientId: from || '', resultingClientId: page || '', respondWith: (p) => { responded = p; }, waitUntil: (p) => { pending.push(p); } });
  const response = responded ? await responded : null;
  if (settle) await Promise.allSettled(pending);
  return response;
}
const textOf = async (p) => (await p).text();

/** The page says that it runs, and what it uses (index.html, once hdBoot is done). */
async function started(worker, id, urls) {
  const pending = [];
  worker.listeners.message({ data: { type: 'precache', urls }, source: { id }, waitUntil: (p) => pending.push(p) });
  await Promise.all(pending);
}

const TYPES = { js: 'text/javascript', css: 'text/css', woff2: 'font/woff2', png: 'image/png', svg: 'image/svg+xml', webmanifest: 'application/manifest+json' };
/**
 * A fake GitHub Pages. `site.deploy` is the version it serves: every file answers "<path> of <version>" under that version's stamp. `site.slow` and
 * `site.broken` map a path to milliseconds / a status; `site.down` is no network at all. `site.asked` lists the paths asked for.
 */
function fakeSite(stamps = { one: A, two: B }) {
  const site = { deploy: Object.keys(stamps)[0], slow: {}, broken: {}, down: false, asked: [], bodies: {} };
  site.fetch = async (req) => {
    const url = new URL(urlOf(req));
    const path = url.pathname.replace('/temp/', './');
    site.asked.push(path);
    const { deploy } = site;
    if (site.slow[path]) await new Promise((r) => setTimeout(r, site.slow[path]));
    if (site.down) throw new TypeError('Failed to fetch');
    if (site.broken[path]) return new Response('<h1>error</h1>', { status: site.broken[path], headers: { 'Content-Type': 'text/html' } });
    const type = path.endsWith('/') || path.endsWith('.html') ? 'text/html; charset=utf-8' : TYPES[path.split('.').pop()] || 'text/plain';
    return new Response(site.bodies[path] || `${path} of ${deploy}`, { status: 200, headers: { 'Content-Type': type, ...(stamps[deploy] ? { 'Last-Modified': stamps[deploy] } : {}) } });
  };
  return site;
}
/** A device that has played deploy "one": its page and files are in a complete cache. */
async function visited(files = [MAIN, HEX], opts = {}) {
  const caches = fakeCaches(opts.caches);
  const site = fakeSite(opts.stamps);
  const worker = loadWorker({ caches, fetchImpl: (r, o) => site.fetch(r, o), ...opts.worker });
  await ask(worker, SITE, { page: 'tab-1' });
  for (const f of files) await ask(worker, f, { from: 'tab-1' });
  await started(worker, 'tab-1', files);
  site.asked.length = 0;
  return { caches, site, worker };
}
const isComplete = async (caches, name) => !!(await caches.match(`${SITE}__complete`, { cacheName: name }));

test('activation deletes our caches of the old format and nothing else (the origin is shared with the owner\'s other projects)', async () => {
  const caches = fakeCaches({ 'hexdominion-v1': {}, 'hexdominion-v2-5': { [MAIN]: new Response('old') }, [setName(A)]: {}, 'other-app-v3': {}, 'workbox-precache': {} });
  const w = loadWorker({ caches, fetchImpl: async () => new Response('') });
  const pending = [];
  w.listeners.activate({ waitUntil: (p) => pending.push(p) });
  await Promise.all(pending);
  assert.deepEqual(await caches.keys(), [setName(A), 'other-app-v3', 'workbox-precache']);
});

test('after an update a file that is slow to come is waited for: the page never gets the version before it', async () => {
  const { site, worker } = await visited();
  site.deploy = 'two';
  site.slow['./game/core/hex.js'] = 200; // far longer than the worker waits for a page (30 ms here)
  assert.equal(await textOf(ask(worker, SITE, { page: 'tab-2' })), './ of two');
  const [main, hex] = await Promise.all([textOf(ask(worker, MAIN, { from: 'tab-2' })), textOf(ask(worker, HEX, { from: 'tab-2' }))]);
  assert.deepEqual([main, hex], ['./game/main.js of two', './game/core/hex.js of two']);
});

test('a file that cannot be had after an update is an error, not the version before it (the boot guard deals with it)', async () => {
  const { site, worker } = await visited();
  site.deploy = 'two';
  site.broken['./game/core/hex.js'] = 503;
  await ask(worker, SITE, { page: 'tab-2' });
  const res = await ask(worker, HEX, { from: 'tab-2' });
  assert.equal(res.status, 503);
  assert.doesNotMatch(await res.text(), /of one/);
});

test('without a new deploy a visit asks the network for the page only: its files are the ones we have', async () => {
  const { site, worker } = await visited();
  await ask(worker, SITE, { page: 'tab-2' });
  assert.equal(await textOf(ask(worker, MAIN, { from: 'tab-2' })), './game/main.js of one');
  assert.equal(await textOf(ask(worker, HEX, { from: 'tab-2' })), './game/core/hex.js of one');
  assert.deepEqual(site.asked, ['./']);
  // the boot guard's fetch with cache: 'reload' gets the network's copy, should ours be bad
  await ask(worker, MAIN, { from: 'tab-2', cache: 'reload' });
  assert.deepEqual(site.asked, ['./', './game/main.js']);
});

test('offline, or with a page that is slow to come or an error, everything comes from the last complete version', async () => {
  const { site, worker } = await visited();
  site.down = true;
  assert.equal(await textOf(ask(worker, SITE, { page: 'tab-2' })), './ of one');
  assert.equal(await textOf(ask(worker, MAIN, { from: 'tab-2' })), './game/main.js of one');
  // the network is back with a new deploy but the page takes too long: the old page, so the old files, though the new ones could be had
  site.down = false;
  site.deploy = 'two';
  site.slow['./'] = 200;
  assert.equal(await textOf(ask(worker, SITE, { page: 'tab-3', settle: false })), './ of one');
  assert.equal(await textOf(ask(worker, MAIN, { from: 'tab-3', settle: false })), './game/main.js of one');
  // or the server answers with an error page: that is not the game
  site.slow = {};
  site.broken['./'] = 503;
  assert.equal(await textOf(ask(worker, SITE, { page: 'tab-4' })), './ of one');
});

test('a page that came too late brings its deploy for the next visit: modules, later modules, letters and stylesheets with their imports', async () => {
  const { caches, site, worker } = await visited();
  site.deploy = 'two';
  site.slow['./'] = 60;
  site.bodies['./'] = '<link rel="preload" href="./game/styles/fonts/nunito.woff2" as="font" crossorigin><link rel="stylesheet" href="./game/styles/main.css"><link rel="modulepreload" href="./game/core/hex.js"><meta name="hd-lazy" content="./game/ui/codex.js"><script type="module" src="./game/main.js"></script>';
  site.bodies['./game/styles/main.css'] = "/* @import pulls in the parts */ @import url('./tokens.css'); @import \"./parts/hud.css\";";
  await ask(worker, SITE, { page: 'tab-2' }); // (waits for the background work)
  assert.ok(await isComplete(caches, setName(B)), 'the new deploy is complete');
  const have = [...caches.stores.get(setName(B)).keys()].map((u) => u.replace(SITE, './'));
  for (const f of ['./game/main.js', './game/core/hex.js', './game/ui/codex.js', './game/styles/main.css', './game/styles/tokens.css', './game/styles/parts/hud.css', './game/styles/fonts/nunito.woff2']) assert.ok(have.includes(f), `${f} is stored`);
  assert.ok(!have.some((f) => /pulls/.test(f)), 'a word in a comment is no import');
  site.down = true;
  assert.equal(await textOf(ask(worker, MAIN.replace('main', 'core/hex'), { page: '', from: 'tab-2' })), './game/core/hex.js of one', 'the page that runs keeps its version');
  await ask(worker, SITE, { page: 'tab-3' });
  assert.equal(await textOf(ask(worker, MAIN, { from: 'tab-3' })), './game/main.js of two', 'the next one starts the new version, offline too');
});

test('a cache is complete once its page has started and every file is stored; until then the last complete one is what starts offline', async () => {
  const { caches, site, worker } = await visited();
  assert.ok(await isComplete(caches, setName(A)));
  // an update that never started: nobody sent the list
  site.deploy = 'two';
  await ask(worker, SITE, { page: 'tab-2' });
  await ask(worker, MAIN, { from: 'tab-2' });
  assert.ok(!(await isComplete(caches, setName(B))));
  site.down = true;
  assert.equal(await textOf(ask(worker, SITE, { page: 'tab-3' })), './ of one');
  // it starts, but one of its files cannot be stored: still not complete
  site.down = false;
  site.broken['./game/core/hex.js'] = 503;
  await ask(worker, SITE, { page: 'tab-4' });
  await started(worker, 'tab-4', [MAIN, HEX]);
  assert.ok(!(await isComplete(caches, setName(B))), 'a file is missing');
  site.broken = { './game/core/gone.js': 404 };
  await started(worker, 'tab-4', [MAIN, HEX, `${SITE}game/core/gone.js`]);
  assert.ok(await isComplete(caches, setName(B)), 'complete (a file that does not exist is not missing)');
  site.down = true;
  assert.equal(await textOf(ask(worker, SITE, { page: 'tab-5' })), './ of two');
});

test('the first visit: a page loaded before there was a worker hands over its list, and nothing of another origin is stored', async () => {
  const caches = fakeCaches();
  const site = fakeSite();
  const worker = loadWorker({ caches, fetchImpl: (r) => site.fetch(r) });
  assert.equal(await textOf(ask(worker, MAIN, { from: 'tab-1' })), './game/main.js of one', 'before the list comes, the network answers');
  await started(worker, 'tab-1', [`${SITE}?dev=1`, MAIN, 'https://elsewhere.test/x.js']);
  assert.deepEqual(await caches.keys(), [setName(A)]);
  assert.ok(await isComplete(caches, setName(A)));
  assert.ok(![...caches.stores.get(setName(A)).keys()].some((u) => u.includes('elsewhere')));
  site.down = true;
  assert.equal(await textOf(ask(worker, SITE, { page: 'tab-2' })), './ of one', 'a reload works offline');
  assert.equal(await textOf(ask(worker, MAIN, { from: 'tab-2' })), './game/main.js of one');
});

test('the caches of other deploys go at a later visit; those of other apps never do', async () => {
  const { caches, site } = await visited(undefined, { caches: { 'other-app-v3': {} } });
  site.deploy = 'two';
  const later = loadWorker({ caches, fetchImpl: (r) => site.fetch(r) }); // the browser stopped the worker in between: it knows no pages
  await ask(later, SITE, { page: 'tab-2' });
  assert.ok((await caches.keys()).includes(setName(A)), 'the last complete version stays while the new one is not complete');
  await started(later, 'tab-2', [MAIN, HEX]);
  const later2 = loadWorker({ caches, fetchImpl: (r) => site.fetch(r) });
  await ask(later2, SITE, { page: 'tab-3' });
  assert.deepEqual((await caches.keys()).sort(), [setName(B), 'other-app-v3'].sort());
});

test('a worker that was stopped answers a long-open page from the complete version (a module it loads later, like the Codex)', async () => {
  const { caches, site } = await visited([MAIN, HEX, `${SITE}game/ui/codex.js`]);
  site.deploy = 'two'; // deployed while the tab stayed open
  const again = loadWorker({ caches, fetchImpl: (r) => site.fetch(r) });
  assert.equal(await textOf(ask(again, `${SITE}game/ui/codex.js`, { from: 'tab-1' })), './game/ui/codex.js of one');
});

test('once a day a complete version is checked against the site, unless a newer deploy is out', async () => {
  let time = 1000;
  const { caches, site, worker } = await visited(undefined, { worker: { now: () => time } });
  const visitAgain = async (id) => { site.asked.length = 0; await ask(worker, SITE, { page: id }); await started(worker, id, [MAIN, HEX]); return site.asked.filter((p) => /\.js$/.test(p)).length; };
  assert.equal(await visitAgain('tab-2'), 0, 'the same day: nothing to ask');
  time += 25 * 3600 * 1000;
  assert.equal(await visitAgain('tab-3'), 2, 'a day later both modules are asked for');
  assert.equal(await visitAgain('tab-4'), 0, 'and then not again');
  time += 25 * 3600 * 1000;
  await ask(worker, SITE, { page: 'tab-5' });
  site.deploy = 'two'; // just now
  await started(worker, 'tab-5', [MAIN, HEX]);
  assert.equal(await (await caches.match(MAIN, { cacheName: setName(A) })).text(), './game/main.js of one', 'the files of the new deploy stay out of the old cache');
});

test('a server that sends no stamp: one cache, the network first, the cache for a 503, a slow network and a captive portal; a 404 is passed on', async () => {
  const { caches, site, worker } = await visited(undefined, { stamps: { one: '', two: '' } });
  assert.deepEqual(await caches.keys(), ['hexdominion-v2-6']);
  const main = async () => { await ask(worker, SITE, { page: 'tab-2' }); return ask(worker, MAIN, { from: 'tab-2' }); };
  site.deploy = 'two';
  assert.equal(await textOf(main()), './game/main.js of two', 'the newer file');
  assert.equal(await (await caches.match(MAIN, { cacheName: 'hexdominion-v2-6' })).text(), './game/main.js of two', 'and it is stored');
  site.deploy = 'one';
  site.broken['./game/main.js'] = 503;
  assert.equal(await textOf(main()), './game/main.js of two', 'a 503 serves our copy');
  site.broken = {};
  site.slow['./game/main.js'] = 200;
  assert.equal(await textOf(main()), './game/main.js of two', 'a slow network loses to our copy');
  site.slow = {};
  const real = site.fetch;
  site.fetch = async (req) => (/main\.js|woff2/.test(urlOf(req)) ? new Response('<html>Sign in to the Wi-Fi</html>', { status: 200, headers: { 'Content-Type': 'text/html' } }) : real(req));
  assert.equal(await textOf(main()), './game/main.js of two', 'a portal\'s page in place of a script is not served');
  assert.equal(await (await caches.match(MAIN, { cacheName: 'hexdominion-v2-6' })).text(), './game/main.js of two', 'nor stored');
  await ask(worker, `${SITE}game/styles/fonts/nunito.woff2`, { from: 'tab-2' });
  assert.equal(await caches.match(`${SITE}game/styles/fonts/nunito.woff2`), undefined, 'nor is one in place of the letters');
  site.fetch = real;
  site.broken['./game/main.js'] = 404;
  assert.equal((await main()).status, 404, 'the file is really gone');
});

test('nothing cached and no network is a 503; broken cache storage leaves the network', async () => {
  const site = fakeSite();
  site.down = true;
  const empty = loadWorker({ caches: fakeCaches(), fetchImpl: (r) => site.fetch(r) });
  assert.equal((await ask(empty, MAIN)).status, 503);
  assert.equal((await ask(empty, SITE, { page: 'tab-1' })).status, 503);
  site.down = false;
  const dead = async () => { throw new Error('UnknownError: Unexpected internal error'); };
  const broken = loadWorker({ caches: { keys: dead, match: dead, open: dead, delete: dead }, fetchImpl: (r) => site.fetch(r) });
  assert.equal(await textOf(ask(broken, SITE, { page: 'tab-1' })), './ of one');
  assert.equal(await textOf(ask(broken, MAIN, { from: 'tab-1' })), './game/main.js of one');
});
