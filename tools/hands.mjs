// What a player's hands do, for the checks that play as people do (powerChecks.mjs, controlsChecks.mjs): a press, a drag, a wheel, a pinch and a key, all through the browser's own
// input (a touch screen's on a phone, a mouse's otherwise), and a battle that stands still but for them.
export const QUICK = 70; // ms a press takes
export const SLOW = 700; // longer than the finger that means a supply line (game/input/pointer.js LONG_PRESS_MS)
export const MOD = Object.freeze({ alt: 1, ctrl: 2, shift: 8 }); // Input.dispatch*Event `modifiers`

/** @param t a page of robustChecks.mjs makeOpen */
export function hands(t, { mobile, sleep }) {
  const q = (fn, ...a) => t.page.eval(fn, ...a);
  const touch = (type, points) => t.page.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p, id) => ({ x: p.x, y: p.y, id: id + 1 })) });
  const mouse = (type, at, button, buttons, modifiers = 0) => t.page.send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button, buttons, clickCount: type === 'mouseMoved' ? 0 : 1, modifiers });
  const between = (a, b, i, n) => ({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n });

  /** A press of `ms`; `button` 'right' is the mouse's other one. */
  async function press(at, ms = QUICK, button = 'left') {
    if (mobile) { await touch('touchStart', [at]); await sleep(ms); await touch('touchEnd', []); return; }
    await mouse('mouseMoved', at, 'none', 0); await sleep(60);
    await mouse('mousePressed', at, button, button === 'right' ? 2 : 1); await sleep(ms);
    await mouse('mouseReleased', at, button, 0);
  }

  /** A drag; `after` ms of holding still before it moves, `modifiers` held (a mouse's), `onHold` called at its end before letting go. */
  async function drag(a, b, { after = 0, modifiers = 0, onHold = null, steps = 10 } = {}) {
    if (mobile) await touch('touchStart', [a]);
    else { await mouse('mouseMoved', a, 'none', 0, modifiers); await sleep(40); await mouse('mousePressed', a, 'left', 1, modifiers); }
    if (after) await sleep(after);
    for (let i = 1; i <= steps; i++) {
      await sleep(24);
      if (mobile) await touch('touchMove', [between(a, b, i, steps)]); else await mouse('mouseMoved', between(a, b, i, steps), 'left', 1, modifiers);
    }
    let held;
    if (onHold) { await sleep(180); held = await onHold(); }
    if (mobile) await touch('touchEnd', []); else await mouse('mouseReleased', b, 'left', 0, modifiers);
    return held;
  }

  /** Two fingers from `from` to `to`, each a pair of points. */
  async function twoFingers(from, to, steps = 8) {
    await touch('touchStart', [from[0]]); await sleep(50); await touch('touchStart', from);
    for (let i = 1; i <= steps; i++) { await sleep(30); await touch('touchMove', [between(from[0], to[0], i, steps), between(from[1], to[1], i, steps)]); }
    await touch('touchEnd', []);
  }

  const wheel = (at, deltaY, modifiers = 0) => t.page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: at.x, y: at.y, deltaX: 0, deltaY, modifiers });

  /** Two fingers on a laptop's trackpad, in the end `scale` times as far apart: what Chrome makes of them is a wheel turned with Ctrl held, -100 ln(scale) in small steps. */
  async function trackpad(at, scale, steps = 12) {
    for (let i = 0; i < steps; i++) { await wheel(at, (-100 * Math.log(scale)) / steps, MOD.ctrl); await sleep(16); }
  }

  async function key(k, code, vk, text, modifiers = 0) {
    for (const type of ['keyDown', 'keyUp']) { await t.page.send('Input.dispatchKeyEvent', { type, key: k, code, windowsVirtualKeyCode: vk, modifiers, ...(text && type === 'keyDown' ? { text } : {}) }); await sleep(40); }
  }

  /** A battle with everything ready again, no troops on the road, a hundred in every settlement; the rival sits still: nothing but what is pressed happens in it. */
  async function calm() {
    await q(() => {
      const b = window.__hd.battle;
      b.ai.nextThink = 1e9; b.ai.memo = {}; b.squads = []; b.pending = [];
      for (const id of Object.keys(b.cooldowns)) b.cooldowns[id] = 0;
      for (const s of b.sites) { s.troops = 100; s.bulwarkUntil = 0; }
      b.effects.marchUntil = 0;
      for (const x of document.querySelectorAll('.toasts .toast-close')) x.click();
    });
    await sleep(350);
  }

  /** The battle's settlements: the player's, and those clear of the controls and of one another (a finger's width). */
  const field = () => q(() => {
    const all = window.__hd.siteInfo().map((s) => ({ ...s, y: s.y + 4 }));
    const clear = (s) => { const n = document.elementFromPoint(s.x, s.y); return n && n.id === 'world' && !all.some((o) => o.id !== s.id && Math.hypot(o.x - s.x, o.y - s.y) < 30); };
    return { own: all.filter((s) => s.owner === 0), clear: all.filter(clear) };
  });

  /** A place on the map with nothing over it for `reach` px to its right and no settlement within `near` px; null when there is none. */
  const openGround = (near, reach) => q((n, r) => {
    const sites = window.__hd.scene === 'battle' ? window.__hd.siteInfo() : [];
    const free = (x, y) => document.elementFromPoint(x, y)?.id === 'world';
    for (let y = innerHeight * 0.3; y < innerHeight * 0.75; y += 14) for (let x = innerWidth * 0.12; x < innerWidth * 0.6; x += 14) if (free(x, y) && free(x + r, y) && sites.every((s) => Math.hypot(s.x - x, s.y - y) > n)) return { x, y };
    return null;
  }, near, reach);

  return { q, touch, press, drag, twoFingers, wheel, trackpad, key, calm, field, openGround };
}
