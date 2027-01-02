// `launch()` of tools/cdp.js in Safari's engine (PLAN-PHASE17 17U). Practically every browser on an iPhone has that engine, and Chrome is no witness for it. By hand only, on Linux: the
// deploy does not run this, and the project needs none of it.
//
//   sudo apt-get install webkit2gtk-driver xvfb
//   npm start
//   node tools/check.mjs --engine=webkit --only=textaudit,goldbar      (TEXTAUDIT_ONLY=390x844 and the like as always; WEBKIT_SLOW=2.5 on a slow machine)
//
// It is WebKitGTK by WebDriver, which has no phone to offer: the game runs in a frame of the phone's size, and `through()` puts a server of its own before the game's that tells a
// touch page it is one ((pointer: coarse), pointerType 'touch') and writes down the page's errors. What to know when something fails:
//   - It draws without a graphics card: 100 to 190 ms a frame where Chrome takes 17, more with two or three runs side by side. Every pause of a check is `SLOW` times as long for
//     that. A press sent before the picture has changed is part of the press before it (game/ui/press.js), so one waits here until the last answer is drawn. The section `presses`,
//     which is about just that, says nothing here.
//   - There is no notch (the section `sideways` leaves its iPhone out), no throttling and no time zone here; a second finger is made of events, not of a touch.
import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const SLOW = Number(process.env.WEBKIT_SLOW) || 1.7;

// ------------------------------------------------------------------ the server before the game's
let front = '';
const inits = new Map(); // what a page runs first (Page.addScriptToEvaluateOnNewDocument), by the page's id
const blocked = new Map(); // what it cannot load (Network.setBlockedURLs), by the same: it says who asks with a cookie
const paused = new Map(); // what waits for a word (Fetch.enable): { urls, hold(go) }
const pattern = (u) => new RegExp(`^${u.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`);
const COARSE = /\((?:any-)?pointer:\s*coarse\)|\(hover:\s*none\)/g;
const FINE = /\((?:any-)?pointer:\s*fine\)|\(hover:\s*hover\)/g;
const asPhone = (css) => css.replace(COARSE, '(min-width: 0px)').replace(FINE, '(max-width: 0px)');
/** In the page, before anything else: what it says to its console and throws is kept for the next `eval`, which empties the list; bindings too. (A name no check takes for its own: a check's `__said` was emptied with it.) */
const LISTEN = () => {
  window.__wkSaid = [];
  const tell = (method, params) => window.__wkSaid.push({ method, params });
  const thrown = (text) => tell('Runtime.exceptionThrown', { exceptionDetails: { text } });
  addEventListener('error', (e) => thrown(`${e.message || `not loaded: ${e.target && (e.target.src || e.target.href)}`} ${e.filename || ''}:${e.lineno || ''}`), true);
  addEventListener('unhandledrejection', (e) => thrown(`rejection: ${(e.reason && (e.reason.stack || e.reason.message)) || e.reason}`));
  const { error } = console;
  console.error = (...args) => { tell('Runtime.consoleAPICalled', { type: 'error', args: args.map((x) => ({ value: String((x && x.stack) || x).slice(0, 400) })) }); error.apply(console, args); };
  window.__bind = (name) => { window[name] = (payload) => tell('Runtime.bindingCalled', { name, payload }); };
  window.__import = (url) => import(url); // (WebDriver's own scripts cannot import)
  // Safari on a Mac and on an iPhone gives a pressed button, link or tick box no focus (one with a tabindex of its own takes it); the engine's Linux build does. As there: whatever around it can have it, or nobody
  addEventListener('mousedown', (e) => {
    const on = e.target instanceof Element && e.target.closest('button, a[href], summary, input[type="checkbox"], input[type="radio"]');
    if (!on || on.hasAttribute('tabindex')) return;
    e.preventDefault();
    const around = on.parentElement && on.parentElement.closest('[tabindex]');
    if (around) around.focus({ preventScroll: true }); else if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  }, true);
};
const TOUCH = `{ const real = window.matchMedia.bind(window); window.matchMedia = (q) => real(q.replace(${COARSE}, '(min-width: 0px)').replace(${FINE}, '(max-width: 0px)'));
  Object.defineProperty(PointerEvent.prototype, 'pointerType', { get: () => 'touch' }); Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 });
  const hold = Element.prototype.setPointerCapture; window.__held = new Map(); // (a finger made of events, 100 and up, is no pointer the browser knows: \`gesture\` sends it to who holds it)
  Element.prototype.setPointerCapture = function (id) { if (id < 100) hold.call(this, id); else window.__held.set(id, this); }; }`;
const BARS = '<style>::-webkit-scrollbar { display: none !important; }</style>'; // (a phone's scroll bars take no room and no press; the ones here are 21 px wide and take both)

/** Starts the server that stands before `base`, and returns the address to use in its place. */
export async function through(base) {
  const at = new URL(base);
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, at.origin);
    if (url.pathname === '/__frame') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end('<!doctype html><body style="margin:0;background:#444"><iframe id="f" style="position:fixed;left:0;top:0;border:0" src="about:blank"></iframe>');
      return;
    }
    const touch = url.searchParams.get('__touch') === '1';
    const page = url.searchParams.get('__page');
    const init = inits.get(page) || '';
    const asks = page || (/__page=([\w-]+)/.exec(req.headers.cookie || '') || [])[1];
    if ((blocked.get(asks) || []).some((r) => r.test(url.pathname))) { req.socket.destroy(); return; } // (as without a network: no answer at all)
    for (const k of ['__touch', '__page']) url.searchParams.delete(k);
    const wait = paused.get(asks);
    if (wait && wait.urls.some((r) => r.test(url.pathname))) await new Promise((go) => { wait.hold(go); });
    try {
      const got = await fetch(url, { method: req.method });
      const type = got.headers.get('content-type') || 'application/octet-stream';
      let body = Buffer.from(await got.arrayBuffer());
      if (type.startsWith('text/html')) {
        const first = `<script>(${LISTEN})();${touch ? TOUCH : ''}${init}</script>${touch ? BARS : ''}`;
        body = body.toString().replace('<head>', () => `<head>${first}`);
        if (touch) body = body.replace(/(<link[^>]*href="\.[^"]*\.css)(")/g, '$1?__touch=1$2');
      } else if (touch && type.startsWith('text/css')) {
        body = asPhone(body.toString()).replace(/(@import\s+(?:url\()?["'][^"']+\.css)(["'])/g, '$1?__touch=1$2');
      }
      res.writeHead(got.status, { 'content-type': type, 'cache-control': 'no-store', ...(page ? { 'set-cookie': `__page=${page}; Path=/` } : {}) });
      res.end(body);
    } catch { res.writeHead(502); res.end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  server.unref();
  front = `http://127.0.0.1:${server.address().port}`;
  return front + at.pathname.replace(/\/$/, '');
}

// ------------------------------------------------------------------ a screen, the driver, a page
const children = new Set();
process.on('exit', () => { for (const c of children) c.kill(); });
const start = (cmd, args, env) => {
  const c = spawn(cmd, args, { stdio: 'ignore', env });
  c.on('error', () => { console.error(`webkit.js: no ${cmd} here: sudo apt-get install webkit2gtk-driver xvfb`); process.exit(1); });
  children.add(c);
  return c;
};

/** A screen for each page: on one they share, a press in one window takes the focus from the others, and a page that loses it lets go of what is held (`blur` in game/ui/press.js). */
async function screen() {
  let n = 0;
  do n = 100 + Math.floor(Math.random() * 60000); while (existsSync(`/tmp/.X11-unix/X${n}`));
  const xvfb = start('Xvfb', [`:${n}`, '-screen', '0', '1600x1400x24', '-nolisten', 'tcp'], process.env);
  for (let i = 0; i < 100 && !existsSync(`/tmp/.X11-unix/X${n}`); i++) await sleep(50);
  return { xvfb, display: `:${n}` };
}

function browserPath() {
  if (process.env.WEBKIT_PATH) return process.env.WEBKIT_PATH;
  for (const lib of ['/usr/lib', '/usr/libexec']) {
    for (const dir of existsSync(lib) ? ['', ...readdirSync(lib).filter((d) => /-linux-gnu$/.test(d))] : []) {
      for (const v of ['4.1', '6.0', '4.0']) { const p = `${lib}/${dir}/webkit2gtk-${v}/MiniBrowser`; if (existsSync(p)) return p; }
    }
  }
  console.error('webkit.js: no MiniBrowser here (it comes with webkit2gtk-driver); WEBKIT_PATH names one');
  return process.exit(1);
}

const BUTTON = { left: 0, middle: 1, right: 2 };
const KEYS = { Escape: '\uE00C', Enter: '\uE007', Tab: '\uE004', Backspace: '\uE003', Delete: '\uE017', Home: '\uE011', End: '\uE010', PageUp: '\uE00E', PageDown: '\uE00F', ArrowLeft: '\uE012', ArrowUp: '\uE013', ArrowRight: '\uE014', ArrowDown: '\uE015', Shift: '\uE008', Control: '\uE009', Alt: '\uE00A' };
let ids = 0;

/** A page like the one tools/cdp.js gives, with the same calls: eval, send (what of the DevTools protocol the checks use), on, mouse, drag, goto, screenshot, close. */
export async function launch({ url = 'about:blank', width = 1280, height = 800 } = {}) {
  if (!front) throw new Error('webkit.js: through(base) comes first');
  const { xvfb, display } = await screen();
  const env = { ...process.env, DISPLAY: display, WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS: '1', LIBGL_ALWAYS_SOFTWARE: '1', GDK_BACKEND: 'x11', NO_AT_BRIDGE: '1',
    GALLIUM_OVERRIDE_CPU_CAPS: process.env.GALLIUM_OVERRIDE_CPU_CAPS || 'avx' }; // (the software driver took a virtual machine's processor for more than it was: "page crash or hang" at once, "trap invalid opcode" in dmesg)
  for (const k of Object.keys(env)) if (/^(https?|all)_proxy$/i.test(k)) delete env[k];
  const port = 20000 + Math.floor(Math.random() * 20000);
  const proc = start('WebKitWebDriver', [`--port=${port}`], env);
  const call = async (method, path, body) => {
    const r = await fetch(`http://127.0.0.1:${port}${path}`, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const { value } = await r.json();
    if (value && value.error) throw new Error(`${path.replace(/session\/[^/]+/, '')}: ${value.error}: ${String(value.message).slice(0, 300)}`);
    return value;
  };
  for (let i = 0; i < 100; i++) { try { await call('GET', '/status'); break; } catch { await sleep(100); } }
  const { sessionId } = await call('POST', '/session', { capabilities: { alwaysMatch: { 'webkitgtk:browserOptions': { binary: browserPath(), args: ['--automation'] } } } });
  const s = `/session/${sessionId}`;
  await call('POST', `${s}/timeouts`, { script: 120000, pageLoad: 120000, implicit: 0 });
  await call('POST', `${s}/url`, { url: `${front}/__frame` });

  const id = `p${process.pid}-${ids += 1}`;
  const listeners = [];
  const held = new Map(); // requests that wait (Fetch.enable)
  let touch = false;
  let init = '';
  let frame = null;
  let inside = false;
  let down = false; // the mouse, which is a touch page's first finger
  let fingers = [];
  const outside = async () => { if (inside) { await call('POST', `${s}/frame`, { id: null }); inside = false; } };
  const element = async () => { frame ||= await call('POST', `${s}/element`, { using: 'css selector', value: '#f' }); return frame; };
  const inner = async () => { if (!inside) { await call('POST', `${s}/frame`, { id: await element() }); inside = true; } };
  let bar = 0; // what the window's own rows take of its height: the one with its buttons, and one more once something was downloaded
  let asked = [width, height]; // the frame
  let high = height; // what the window has left for it, as the page last saw it
  /** The frame, and a window just as high: of one that is higher a picture has its lower part only, and black above it. */
  const size = async (w, h) => {
    await outside();
    asked = [w, h];
    for (let i = 0; i < 6; i++) { // (the window answers late when the machine is busy)
      await call('POST', `${s}/window/rect`, { x: 0, y: 0, width: Math.max(700, w), height: h + bar });
      await sleep(300);
      const lacks = h - await call('POST', `${s}/execute/sync`, { script: 'return innerHeight', args: [] });
      if (!lacks) break;
      bar += lacks;
    }
    high = h;
    await call('POST', `${s}/execute/sync`, { script: 'const f = document.getElementById("f"); f.style.width = `${arguments[0]}px`; f.style.height = `${arguments[1]}px`;', args: [w, h] });
  };
  // one thing after the other: going into the frame and out of it must not mix
  let line = Promise.resolve();
  const alone = (fn) => { const r = line.then(fn, fn); line = r.catch(() => {}); return r; };

  const evaluate = async (fn, args) => {
    await inner();
    const text = fn.toString().replace(/\bimport\(/g, 'window.__import(');
    const list = args.map((a) => (a === undefined ? 'undefined' : JSON.stringify(a))).join(',');
    const got = JSON.parse(await call('POST', `${s}/execute/async`, {
      script: `const done = arguments[arguments.length - 1]; const said = () => (window.__wkSaid ? window.__wkSaid.splice(0) : []); const high = parent.innerHeight;
        (async () => (${text})(${list}))().then((v) => done(JSON.stringify({ v, high, said: said() })), (x) => done(JSON.stringify({ x: String(x) + ' ' + String((x && x.stack) || ''), high, said: said() })));`,
      args: [],
    }));
    for (const { method, params } of got.said) for (const tell of listeners) tell(method, params);
    high = got.high;
    if (got.x !== undefined) throw new Error(got.x);
    return got.v;
  };
  const act = (actions) => call('POST', `${s}/actions`, { actions });
  /** A download gives the window one more row (120 px): the frame's lower part is out of reach then, so the window grows by as much. */
  const room = async () => { if (high < asked[1]) { await size(...asked); await inner(); } };
  const pointer = (...steps) => act([{ type: 'pointer', id: 'mouse', parameters: { pointerType: 'mouse' }, actions: steps }]);
  const to = (x, y) => ({ type: 'pointerMove', duration: 0, x: Math.round(x), y: Math.round(y), origin: 'viewport' }); // (of the window, where the frame lies in the corner)
  const press = (button = 0) => ({ type: 'pointerDown', button });
  const lift = (button = 0) => ({ type: 'pointerUp', button });
  const modifiers = (p, type) => [[8, 'Shift'], [2, 'Control'], [1, 'Alt']].filter(([bit]) => p.modifiers & bit).map(([, k]) => ({ type, value: KEYS[k] }));
  /** Nobody presses what they cannot see yet: the last answer is drawn before the next press (see the head of this file). */
  const drawn = () => evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))), []);
  /** Two fingers and more: events, for the mouse is one finger only. */
  const gesture = (type, points) => evaluate((kind, list) => {
    for (const p of list) {
      const pointerId = 100 + p.id;
      (window.__held.get(pointerId) || document.elementFromPoint(p.x, p.y) || document.body).dispatchEvent(new PointerEvent(kind, { pointerId, clientX: p.x, clientY: p.y, bubbles: true, cancelable: true, isPrimary: p.id === 1, button: kind === 'pointermove' ? -1 : 0, buttons: /up|cancel/.test(kind) ? 0 : 1 }));
      if (/up|cancel/.test(kind)) window.__held.delete(pointerId);
    }
  }, [type, points]);
  /** The right button: events too, for the driver lets go of the left one in its place, and the right one then counts as held for ever. */
  const rightButton = (types, p) => evaluate((list, x, y) => {
    for (const type of list) (document.elementFromPoint(x, y) || document.body).dispatchEvent(new (/^pointer/.test(type) ? PointerEvent : MouseEvent)(type, { clientX: x, clientY: y, bubbles: true, cancelable: true, button: 2, buttons: /(up|menu)$/.test(type) ? 0 : 2, ...(/^pointer/.test(type) && { pointerId: 1, pointerType: 'mouse', isPrimary: true }) }));
  }, [types, p.x, p.y]);

  const turned = { x: 0, y: 0 }; // the wheel, since the page was opened
  const answers = {
    'Emulation.setDeviceMetricsOverride': (p) => size(p.width, p.height),
    'Emulation.setTouchEmulationEnabled': (p) => { touch = p.enabled; },
    'Page.addScriptToEvaluateOnNewDocument': (p) => { init += `;${p.source};`; inits.set(id, init); },
    'Runtime.addBinding': (p) => { init += `;window.__bind(${JSON.stringify(p.name)});`; inits.set(id, init); },
    'Page.navigate': (p) => go(p.url),
    'Network.setBlockedURLs': (p) => { blocked.set(id, p.urls.map(pattern)); },
    'Fetch.enable': (p) => { paused.set(id, { urls: p.patterns.map((x) => pattern(x.urlPattern)), hold: (go) => { const requestId = `h${held.size}`; held.set(requestId, go); for (const tell of listeners) tell('Fetch.requestPaused', { requestId }); } }); },
    'Fetch.continueRequest': (p) => { held.get(p.requestId)?.(); },
    'Fetch.disable': () => { paused.delete(id); for (const go of held.values()) go(); },
    'Page.captureScreenshot': async () => { await outside(); return { data: await call('GET', `${s}/element/${Object.values(await element())[0]}/screenshot`) }; },
    'Input.dispatchTouchEvent': async (p) => {
      await inner();
      await room();
      const points = p.touchPoints || [];
      if (points.length > 1 || fingers.length) {
        const others = (list) => (down ? list.slice(1) : list); // a first finger that came alone is the mouse, and stays it until all are lifted
        if (p.type === 'touchStart') { const there = new Set(fingers.map((f) => f.id)); await gesture('pointerdown', others(points).filter((f) => !there.has(f.id))); fingers = points; }
        else if (p.type === 'touchMove') { fingers = points; if (down) await pointer(to(points[0].x, points[0].y)); await gesture('pointermove', others(points)); }
        else { await gesture(p.type === 'touchCancel' ? 'pointercancel' : 'pointerup', others(fingers)); fingers = []; if (down) { down = false; await pointer(lift()); } }
      } else if (p.type === 'touchStart') { down = true; await drawn(); await pointer(to(points[0].x, points[0].y), press()); } else if (p.type === 'touchMove') await pointer(to(points[0].x, points[0].y));
      else if (down) { down = false; await (p.type === 'touchCancel' ? pointer(to(2, 2), lift()) : pointer(lift())); } // (a cancelled touch clicks nothing)
    },
    'Input.dispatchMouseEvent': async (p) => {
      await inner();
      await room();
      if (p.type === 'mousePressed' && p.modifiers) await act([{ type: 'key', id: 'keys', actions: modifiers(p, 'keyDown') }]);
      if (p.type === 'mouseWheel' && p.modifiers) { // (an event: the driver's own wheel says nothing of the keys that are held)
        await evaluate((x, y, deltaX, deltaY, keys) => {
          (document.elementFromPoint(x, y) || document.body).dispatchEvent(new WheelEvent('wheel', { clientX: x, clientY: y, deltaX, deltaY, ctrlKey: !!(keys & 2), shiftKey: !!(keys & 8), altKey: !!(keys & 1), bubbles: true, cancelable: true }));
        }, [p.x, p.y, p.deltaX || 0, p.deltaY || 0, p.modifiers]);
      } else if (p.type === 'mouseWheel') {
        // The driver tells the page how far a wheel stands from where the last call left it, not how far this one turns it: a turn there and back came as one there and two back.
        turned.x += p.deltaX || 0; turned.y += p.deltaY || 0;
        await act([{ type: 'wheel', id: 'wheel', actions: [{ type: 'scroll', duration: 0, x: Math.round(p.x), y: Math.round(p.y), deltaX: Math.round(turned.x), deltaY: Math.round(turned.y), origin: 'viewport' }] }]);
      } else if (p.button === 'right' && p.type !== 'mouseMoved') await rightButton(p.type === 'mousePressed' ? ['pointerdown', 'mousedown', 'contextmenu'] : ['pointerup', 'mouseup'], p);
      else if (p.type === 'mouseMoved') await pointer(to(p.x, p.y));
      else if (p.type === 'mousePressed') {
        const b = BUTTON[p.button] ?? 0;
        if (p.clickCount > 1) await pointer(to(p.x, p.y), press(b), lift(b), press(b)); // (every call counts its clicks from one again: the second click of a double click brings its first along)
        else { await drawn(); await pointer(to(p.x, p.y), press(b)); }
      } else if (p.type === 'mouseReleased') { await pointer(to(p.x, p.y), lift(BUTTON[p.button] ?? 0)); if (p.modifiers) await act([{ type: 'key', id: 'keys', actions: modifiers(p, 'keyUp') }]); }
    },
    'Input.dispatchKeyEvent': async (p) => {
      await inner();
      const up = p.type === 'keyUp';
      const held = modifiers(p, up ? 'keyUp' : 'keyDown');
      const key = { type: up ? 'keyUp' : 'keyDown', value: KEYS[p.key] || p.key };
      await act([{ type: 'key', id: 'keys', actions: up ? [key, ...held] : [...held, key] }]);
    },
  };
  async function go(where) {
    let src = 'about:blank';
    if (where !== 'about:blank') { const u = new URL(where); u.searchParams.set('__page', id); if (touch) u.searchParams.set('__touch', '1'); src = u.href; }
    await outside();
    await call('POST', `${s}/execute/async`, { script: 'const [src, done] = arguments; const f = document.getElementById("f"); f.onload = () => done(true); f.src = src; setTimeout(() => done(false), 60000);', args: [src] });
    await sleep(500);
  }

  const page = {
    on: (fn) => { listeners.push(fn); },
    eval: (fn, ...args) => alone(() => evaluate(fn, args)),
    send: (method, params = {}) => alone(async () => (answers[method] ? (await answers[method](params)) || {} : {})),
    mouse: (type, x, y, button = 'left') => page.send('Input.dispatchMouseEvent', { type, x, y, button }),
    drag: async (from, end, steps = 12, button = 'left') => {
      await page.mouse('mouseMoved', from.x, from.y);
      await page.mouse('mousePressed', from.x, from.y, button);
      for (let i = 1; i <= steps; i++) { await page.mouse('mouseMoved', from.x + ((end.x - from.x) * i) / steps, from.y + ((end.y - from.y) * i) / steps); await sleep(12); }
      await page.mouse('mouseReleased', end.x, end.y, button);
    },
    goto: (where) => alone(() => go(where)),
    screenshot: async (path) => { const { writeFile } = await import('node:fs/promises'); await writeFile(path, Buffer.from((await page.send('Page.captureScreenshot')).data, 'base64')); return path; },
    close: async () => { await alone(() => call('DELETE', s)).catch(() => {}); for (const c of [proc, xvfb]) { c.kill(); children.delete(c); } inits.delete(id); blocked.delete(id); paused.delete(id); },
    sleep,
  };
  await size(width, height);
  if (url !== 'about:blank') await page.goto(url);
  return page;
}
