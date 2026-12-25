// Real-browser checks of a deploy (PLAN-PHASE17 17K): the service worker (sw.js) and the page's boot guard (index.html) while the site changes under a player.
// Until 17K a visitor who came back over a slow connection after a deploy could get modules of two versions, and any file that did not arrive left
// "Charting the continent…" on screen for ever. Found by reading, reproduced with the version that was live at the time.
//
// It brings its own server, a small model of GitHub Pages: every file of a deploy carries the same Last-Modified, and "not modified" is answered. A second
// deploy is the same tree with an export renamed in the three files that use it, so files of two versions cannot link and the version that runs can be told.
//
// Imported and run by tools/check.mjs (in the --base run, or --only=update). Usage: await updateChecks({ launch, ok, sleep, allErrors })
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const RENAMED = /\/game\/(ui\/welcome|main|scenes\/world)\.js$/;

/** The model of GitHub Pages. `site.set({ deploy, slow: { path: ms }, broken: { path: times }, down })` changes what it does; `site.asked` lists requests. */
async function pagesModel() {
  const site = { deploy: 1, slow: {}, broken: {}, down: false, asked: [] };
  const sockets = new Set();
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/$/, '/index.html');
    if (site.down) { req.socket.destroy(); return; }
    site.asked.push(path);
    if (site.broken[path] > 0) { site.broken[path] -= 1; res.writeHead(503, { 'Content-Type': 'text/html' }).end('<h1>503</h1>'); return; }
    const { deploy } = site;
    if (site.slow[path]) await new Promise((r) => setTimeout(r, site.slow[path]));
    try {
      let body = await readFile(join(ROOT, path));
      if (deploy > 1 && RENAMED.test(path)) body = Buffer.from(body.toString('utf8').replace(/mergeWelcome/g, `mergeWelcome${deploy}`));
      const etag = `"${deploy}-${body.length}"`;
      const head = { 'Last-Modified': new Date(Date.UTC(2026, 0, deploy)).toUTCString(), ETag: etag, 'Cache-Control': 'no-cache' };
      if (req.headers['if-none-match'] === etag) res.writeHead(304, head).end();
      else res.writeHead(200, { ...head, 'Content-Type': MIME[extname(path)] || 'application/octet-stream' }).end(req.method === 'HEAD' ? undefined : body);
    } catch { res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found'); }
  });
  server.on('connection', (c) => { sockets.add(c); c.on('close', () => sockets.delete(c)); });
  await new Promise((r) => { server.listen(0, r); });
  site.origin = `http://localhost:${server.address().port}`;
  site.set = (o) => { Object.assign(site, { slow: {}, broken: {}, down: false }, o); if (site.down) for (const c of sockets) c.destroy(); };
  site.stop = () => { for (const c of sockets) c.destroy(); server.close(); };
  return site;
}

export async function updateChecks({ launch, ok, sleep, allErrors }) {
  console.log('\n== update: the site changes while a player has the game cached ==');
  const site = await pagesModel();
  const page = await launch({ url: 'about:blank', width: 1280, height: 800 });
  let errors = [];
  let loads = 0;
  page.on((method, params) => {
    if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails?.exception?.description || params.exceptionDetails?.text);
    else if (method === 'Page.frameNavigated' && !params.frame.parentId) loads += 1;
  });
  const waitFor = async (fn, timeout = 20000, ...args) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      try { if (await page.eval(fn, ...args)) return true; } catch { /* navigating */ }
      await sleep(80);
    }
    return false;
  };
  const START = `${site.origin}/?dev=1&seed=7&sw=1`;
  const visit = async (url = START) => {
    await page.eval(() => { window.__before = true; }).catch(() => {});
    errors = []; loads = 0; site.asked = [];
    await page.send('Page.navigate', { url }).catch(() => {});
  };
  const runs = (timeout) => waitFor(() => !window.__before && !!window.__hd && window.__hd.scene === 'title', timeout);
  /** The deploy whose code runs: 1, or the number its renamed export ends in. */
  const version = () => page.eval(async () => Number(/mergeWelcome(\d*)/.exec(Object.keys(await import(new URL('game/ui/welcome.js', document.baseURI).href)).join())[1] || 1));
  const complete = (n) => waitFor(async (stamp) => {
    for (const name of await caches.keys()) if (name.endsWith(stamp) && await caches.match('./__complete', { cacheName: name })) return true;
    return false;
  }, 20000, new Date(Date.UTC(2026, 0, n)).toUTCString());
  const words = () => page.eval(() => { const b = document.getElementById('boot'); return b ? b.textContent.replace(/\s+/g, ' ').trim() : ''; });
  const modules = () => site.asked.filter((p) => /^\/game\/.*\.(js|css)$/.test(p)).length;

  try {
    // a) the first visit, and a return with nothing new
    await visit();
    ok(await runs() && await version() === 1, 'the first visit runs');
    ok(await complete(1), 'and leaves a complete copy of the game (modules, styles, icons)');
    const styles = await page.eval(async () => { const name = (await caches.keys())[0]; return (await (await caches.open(name)).keys()).filter((r) => /\.css$/.test(new URL(r.url).pathname)).length; });
    ok(styles > 20, `with the stylesheets that main.css imports (${styles})`);
    await visit();
    ok(await runs(), 'a return visit runs');
    ok(modules() === 0, `and asks the network for no module or stylesheet (${modules()} asked)`);

    // b) a deploy, and one of its files takes longer than the few seconds the worker gives the page: files of two versions would not link
    site.set({ deploy: 2, slow: { '/game/ui/welcome.js': 4500 } });
    await visit();
    ok(await runs() && await version() === 2, 'after a deploy with one slow file the NEW version runs');
    ok(loads === 1 && errors.length === 0, `at the first load, without an error (${loads} loads${errors.length ? `; ${errors[0]}` : ''})`);
    ok(await complete(2), 'and its copy is complete');

    // c) a file fails once: the page loads again by itself
    site.set({ deploy: 3, broken: { '/game/battle/combat.js': 2 } }); // (the preload asks, then the import)
    await visit();
    ok(await runs() && await version() === 3 && loads === 2, `a file that fails once: the page loads again by itself and the game runs (${loads} loads)`);
    ok(await page.eval(() => sessionStorage.getItem('hexdominion.bootRetry') === null), 'a later failure gets its own retry');
    ok(await complete(3), 'the third version is complete');

    // d) a file fails every time: the page says so, on a small phone too, and its button works
    site.set({ deploy: 4, broken: { '/game/battle/combat.js': 1e6 } });
    await visit();
    ok(await waitFor(() => !!document.querySelector('#boot button'), 15000), 'a file that fails every time: the page offers a button instead of loading for ever');
    ok(/The game did not finish loading/.test(await words()) && loads === 2, `it says what happened ("${await words()}"), after one retry (${loads} loads)`);
    await page.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 1, mobile: false });
    const fit = await page.eval(() => {
      const inside = (r) => r.left >= 0 && r.right <= innerWidth + 0.5 && r.top >= 0 && r.bottom <= innerHeight + 0.5;
      const parts = [...document.querySelectorAll('#boot h1, #boot p, #boot button')].map((n) => n.getBoundingClientRect());
      return { ok: parts.every(inside), button: Math.round(document.querySelector('#boot button').getBoundingClientRect().height), focus: document.activeElement.tagName };
    });
    ok(fit.ok && fit.button >= 44 && fit.focus === 'BUTTON', `the message fits a 320 px phone, its button is ${fit.button} px high and has the focus`);
    await page.send('Emulation.clearDeviceMetricsOverride');
    await waitFor(() => innerWidth > 1000, 3000);
    await sleep(300); // the button is where it will be pressed

    // e) the network goes while that update is unfinished: the last complete version starts, from the button and at a new visit
    site.set({ down: true });
    const press = async () => {
      const c = await page.eval(() => { const r = document.querySelector('#boot button').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      await page.mouse('mouseMoved', c.x, c.y, 'none', 0);
      await page.mouse('mousePressed', c.x, c.y, 'left', 1);
      await page.mouse('mouseReleased', c.x, c.y, 'left', 0);
    };
    await page.eval(() => { window.__before = true; });
    await press();
    ok(await runs() && await version() === 3, 'OFFLINE with an unfinished update: Try again starts the last complete version');
    await visit();
    ok(await runs() && await version() === 3 && errors.length === 0, 'and so does a new visit');

    // f) back online, the update finishes
    site.set({ deploy: 4 });
    await visit();
    ok(await runs() && await version() === 4 && loads === 1, 'back online the new version runs');
    ok(await complete(4), 'and is complete');

    // g) a module the game loads later fails once (no worker here: its cache would answer): the next press asks for it again
    await page.eval(async () => {
      for (const reg of await navigator.serviceWorker.getRegistrations()) await reg.unregister();
      for (const name of await caches.keys()) await caches.delete(name);
    });
    site.set({ deploy: 4, broken: { '/game/ui/codex.js': 1 } });
    await visit(START.replace('&sw=1', ''));
    ok(await runs(), 'without a worker the game runs too');
    const openCodex = () => page.eval(() => window.__hd.services.openCodex('income'));
    const codexShows = (ms) => waitFor(() => { const c = document.querySelector('.codex'); return !!c && !c.hidden && c.getBoundingClientRect().height > 50; }, ms);
    await openCodex();
    ok(!(await codexShows(300)) && await page.eval(() => /could not be opened/.test(document.body.textContent)), 'the Codex whose file did not arrive says so');
    await openCodex();
    ok(await codexShows(5000), 'and opens at the next press');
  } catch (err) {
    ok(false, `unexpected error in the update checks: ${err && err.message}`);
  } finally {
    allErrors.push(...errors.map((e) => `[update] ${e}`));
    await page.close();
    site.stop();
  }
}
