// The boot guard (index.html, PLAN-PHASE17 17K): what a player sees when the game does not start. The real script is taken out of the page and run in a sandbox
// with a small fake page. A module that did not arrive, or files of two versions after an update, used to leave "Charting the continent…" up for ever.
// The real-browser half is tools/updateChecks.mjs (tools/check.mjs --only=update).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const HTML = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const SCRIPT = /<script id="boot-guard">([\s\S]*?)<\/script>/.exec(HTML)[1];
const URL0 = 'https://pages.test/temp/';

/** One load of the page. `session` is the tab's sessionStorage (it outlives a reload), `online` what a HEAD request finds, `whole` a complete older version. */
function load({ session = new Map(), online = true, whole = false, saved = false, protocol = 'https:', noSession = false } = {}) {
  const log = { reloads: 0, fetched: [], dropped: [] };
  const on = {}; // window listeners
  const onDoc = {};
  let now = 0;
  const timers = [];
  const el = (tag, cls = '') => ({ tag, className: cls, textContent: '', disabled: false, focused: false, style: { setProperty(k, v) { this[k] = v; } }, focus() { this.focused = true; } });
  const box = { kids: [el('h1'), Object.assign(el('p'), { textContent: 'Charting the continent…' }), el('div', 'bar')] };
  const pick = (sel) => box.kids.filter((k) => sel.split(',').some((s) => { const t = s.trim(); return t[0] === '.' ? k.className.split(' ').includes(t.slice(1)) : k.tag === t; }));
  Object.assign(box, {
    querySelector: (sel) => pick(sel)[0] || null, querySelectorAll: pick,
    removeChild(n) { box.kids = box.kids.filter((k) => k !== n); }, appendChild(n) { box.kids.push(n); },
  });
  const preloads = ['./game/core/hex.js', './game/ui/hud.js'].map((p) => ({ rel: 'modulepreload', href: new URL(p, URL0).href }));
  const entry = { src: `${URL0}game/main.js` };
  const document = {
    hidden: false,
    addEventListener: (type, fn) => { onDoc[type] = fn; },
    createElement: (tag) => el(tag),
    querySelector: (sel) => (sel === '#boot > div' ? box : sel === '#boot .bar' ? box.querySelector('.bar') : null),
    querySelectorAll: (sel) => (/type="module"/.test(sel) ? [...preloads, entry] : preloads),
  };
  const store = (map) => ({ getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => { map.set(k, v); }, removeItem: (k) => { map.delete(k); } });
  const win = {
    document, console, Promise, String, Math, SyntaxError, Error,
    location: { protocol, origin: 'https://pages.test', href: URL0, reload: () => { log.reloads += 1; } },
    addEventListener: (type, fn) => { on[type] = fn; },
    localStorage: store(new Map(saved ? [['hexdominion.v2', '{}']] : [])),
    get sessionStorage() { if (noSession) throw new Error('SecurityError'); return store(session); },
    caches: { delete: async (n) => { log.dropped.push(n); return true; }, match: async () => (whole ? {} : undefined) },
    fetch: async (url, opts = {}) => {
      if (opts.method === 'HEAD') { if (!online) throw new TypeError('Failed to fetch'); return { ok: true }; }
      log.fetched.push(`${url.replace(URL0, './')} ${opts.cache}`);
      return { ok: true };
    },
    setTimeout: (fn, ms) => { timers.push({ at: now + ms, fn }); },
    setInterval: (fn, ms) => { const t = { at: now + ms, fn, every: ms }; timers.push(t); return t; },
    clearInterval: (t) => { const i = timers.indexOf(t); if (i >= 0) timers.splice(i, 1); },
  };
  win.window = win;
  vm.createContext(win);
  vm.runInContext(SCRIPT, win);
  const self = vm.runInContext('window', win); // the sandbox's own name for its window: an error event's target
  const settle = async () => { for (let i = 0; i < 12; i++) await null; };
  const p = {
    log, win, session,
    /** Lets `ms` pass. */
    async wait(ms) {
      for (const end = now + ms; ;) {
        const next = timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!next) { now = end; break; }
        now = next.at;
        if (next.every) next.at += next.every; else timers.splice(timers.indexOf(next), 1);
        next.fn();
        await settle();
      }
      await settle();
    },
    async missing(target = { tagName: 'SCRIPT', type: 'module' }) { on.error({ target }); await settle(); },
    /** An uncaught error of one of the game's files (a module that would not link is one). */
    async threw(error, file = `${URL0}game/scenes/world.js`) { on.error({ target: self, error, message: error.message, filename: file }); await settle(); },
    arrived(n) { for (let i = 0; i < n; i++) onDoc.load({ target: preloads[i] }); },
    text: () => box.kids.filter((k) => k.tag !== 'h1' && !k.className.startsWith('bar')).map((k) => k.textContent).join(' | '),
    bar: () => box.querySelector('.bar'),
    button: () => box.querySelector('button'),
  };
  return p;
}
const linkError = () => new SyntaxError("The requested module '../ui/welcome.js' does not provide an export named 'mergeWelcome'");

test('a module that does not arrive: the page loads again by itself once, then says so and offers the button', async () => {
  const first = load({ saved: true });
  await first.missing();
  assert.equal(first.log.reloads, 1, 'the first failure is retried');
  assert.equal(first.text(), 'Charting the continent…', 'without a word');
  assert.equal(first.log.fetched.length, 0, 'what did arrive is not fetched again');
  const second = load({ session: first.session, saved: true });
  await second.missing();
  assert.equal(second.log.reloads, 0, 'never a loop');
  assert.equal(second.text(), 'The game did not finish loading | Check your connection, then try again. Your realm is safe: it is saved on this device. | Try again');
  assert.ok(second.button().focused, 'the button has the focus');
  assert.equal(second.bar(), null, 'nothing is loading any more');
  second.button().onclick();
  await second.wait(0);
  assert.equal(second.log.reloads, 1, 'Try again loads the page again');
});

test('files of two versions (a module that will not link): the retry drops the old mixed cache and asks for every module again first', async () => {
  const p = load();
  await p.threw(linkError());
  assert.equal(p.log.reloads, 0);
  await p.wait(1000);
  assert.deepEqual(p.log.dropped, ['hexdominion-v2-5']);
  assert.deepEqual(p.log.fetched, ['./game/core/hex.js reload', './game/ui/hud.js reload', './game/main.js reload']);
  assert.equal(p.log.reloads, 1);
});

test('a game that runs clears the retry, and nothing disturbs it afterwards', async () => {
  const p = load({ session: new Map([['hexdominion.bootRetry', '1']]) });
  let told = 0;
  p.win.hdBoot.ready(() => { told += 1; });
  await p.threw(new Error('a listener failed')); // an error that did not stop the game
  p.win.hdBoot.done();
  assert.equal(told, 1, 'the worker may have the file list now');
  p.win.hdBoot.ready(() => { told += 1; });
  assert.equal(told, 2);
  assert.equal(p.session.size, 0, 'a later failure gets its own retry');
  await p.missing();
  await p.wait(60000);
  assert.equal(p.log.reloads, 0);
  assert.equal(p.text(), 'Charting the continent…');
});

test('starting the game threw: one retry with fresh files, then the error is named', async () => {
  const first = load();
  first.win.hdBoot.failed(new Error('x is not a function'));
  await first.wait(0);
  assert.equal(first.log.reloads, 1);
  assert.equal(first.log.fetched.length, 3);
  const second = load({ session: first.session });
  second.win.hdBoot.failed(new Error('x is not a function'));
  assert.match(second.text(), /^Something went wrong \| The game could not start \(x is not a function\)\./);
  assert.ok(!/realm is safe/.test(second.text()), 'no word of a realm where none is saved');
});

test('offline: the last complete version is started if there is one; else the page says that there is no connection', async () => {
  const whole = load({ online: false, whole: true });
  await whole.missing();
  assert.equal(whole.log.reloads, 1);
  const none = load({ online: false });
  await none.missing();
  assert.equal(none.log.reloads, 0);
  assert.match(none.text(), /^No connection \| /);
  // a network that never answers counts as none
  const silent = load();
  silent.win.fetch = () => new Promise(() => {});
  await silent.missing();
  assert.equal(silent.text(), 'Charting the continent…');
  await silent.wait(8000);
  assert.match(silent.text(), /^No connection \| /);
});

test('a slow connection: the bar fills with what has arrived, and after 20 s on screen the page says that it takes longer, without giving up', async () => {
  const p = load();
  p.arrived(1);
  await p.wait(1000);
  assert.equal(p.bar().className, 'bar', 'a quick load keeps the moving bar');
  await p.wait(1000);
  assert.equal(p.bar().className, 'bar known');
  assert.equal(p.bar().style['--part'], '0.500');
  p.win.document.hidden = true;
  await p.wait(60000);
  assert.equal(p.text(), 'Charting the continent…', 'nobody is waiting in front of a hidden tab');
  p.win.document.hidden = false;
  await p.wait(18000);
  assert.match(p.text(), /^Still charting the continent… \| This is taking longer than usual/);
  assert.ok(p.bar(), 'the bar stays: the files are still coming');
  assert.equal(p.log.reloads, 0);
  p.button().onclick();
  assert.equal(p.log.reloads, 1);
});

test('what is no failure of the game is left alone: another script\'s error, a font, the file:// note, a browser without session storage never loops', async () => {
  const p = load();
  await p.threw(new Error('extension'), 'chrome-extension://abc/content.js');
  await p.missing({ tagName: 'LINK', rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Cinzel' });
  await p.missing({ tagName: 'LINK', rel: 'modulepreload', href: `${URL0}game/core/hex.js` }); // the module's own request decides
  await p.missing({ tagName: 'IMG', src: 'x' });
  await p.wait(5000);
  assert.equal(p.log.reloads, 0);
  assert.equal(p.text(), 'Charting the continent…');
  const css = load();
  await css.missing({ tagName: 'LINK', rel: 'stylesheet', href: `${URL0}game/styles/main.css` });
  assert.equal(css.log.reloads, 1, 'the game\'s own styles are part of the game');
  const file = load({ protocol: 'file:' });
  await file.missing();
  assert.equal(file.log.reloads, 0);
  assert.equal(file.text(), 'Charting the continent…');
  const blocked = load({ noSession: true });
  await blocked.missing();
  assert.equal(blocked.log.reloads, 0, 'no memory of a retry: ask the player instead');
  assert.match(blocked.text(), /^The game did not finish loading/);
});

test('the page and the game are wired to it', () => {
  const at = (s) => { const i = HTML.indexOf(s); assert.ok(i > 0, s); return i; };
  assert.ok(at('<script id="boot-guard">') < at('<link rel="modulepreload"'), 'the guard listens before the first module is asked for');
  assert.match(HTML, /hdBoot\.ready\(function \(\) \{\s*send\(\);/, 'the worker gets the file list of a game that runs');
  const main = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
  assert.match(main, /boot\(\);\s*window\.hdBoot\?\.done\(\);/);
  assert.match(main, /window\.hdBoot\?\.failed\(err\);/);
  const save = readFileSync(new URL('../meta/save.js', import.meta.url), 'utf8');
  const key = /export const SAVE_KEY = '([^']+)'/.exec(save)[1];
  assert.ok(SCRIPT.includes(`var SAVE = '${key}'`), 'the guard looks for the realm where it is saved');
});
