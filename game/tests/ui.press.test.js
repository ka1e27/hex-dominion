// ui/press.js (PLAN-PHASE17 17L): a change that a timer makes to a panel waits for the press that is on; a press acts only on what was there when it began.
// The rules in the game itself (a double tap on Continue, Reroll, a chip of the tray...) are checked in the browser: tools/pressChecks.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';

const on = {};
globalThis.window = { addEventListener: (type, fn) => { on[type] = fn; } };
// a screen of boxes, the last one on top: what lies under a point, and what Enter would press
let screen = [];
globalThis.document = { activeElement: null, elementFromPoint: (x, y) => [...screen].reverse().find((e) => x >= e.x && x < e.x + e.w && y >= e.y && y < e.y + e.h) || null };
const box = (name, x, y, w, h, { control = true, inside = null } = {}) => ({
  name, x, y, w, h, inside,
  closest(sel) { assert.match(sel, /button/); for (let e = this; e; e = e.inside) if (e.isControl) return e; return null; },
  contains(o) { for (let e = o; e; e = e.inside) if (e === this) return true; return false; },
  getBoundingClientRect() { return { left: this.x, top: this.y }; },
  isControl: control,
});
const { pressSafeTimeout, pressing, clickDue, isDoublePress, isStaleKey, renewed, cameUp } = await import('../ui/press.js');

const map = box('map', 0, 0, 400, 800, { control: false });
const attack = box('Attack', 50, 560, 300, 44);
const pause = box('Pause', 50, 560, 300, 44);

/** One event; true when it got through to the page. */
function send(type, props) {
  let stopped = 0;
  on[type]({ type, isTrusted: true, button: 0, preventDefault() { stopped += 1; }, stopImmediatePropagation() { stopped += 1; }, ...props });
  assert.ok(stopped === 0 || stopped === 2, 'stopped whole or not at all');
  return stopped === 0;
}
const at = (x, y) => document.elementFromPoint(x, y);
const down = (x, y) => send('pointerdown', { pointerId: 1, clientX: x, clientY: y, target: at(x, y) });
const up = () => send('pointerup', { pointerId: 1 });
/** The click of a press: on whatever is under the pointer NOW (a phone looks again when the tap is over). */
const click = (x, y, props = {}) => send('click', { detail: 1, target: at(x, y), ...props });
/** Presses at a place and lets go; returns what the click reached, or null. */
function press(t, x, y, { ms = 60, during = () => {} } = {}) {
  down(x, y);
  t.mock.timers.tick(ms);
  up();
  during();
  const target = at(x, y);
  return click(x, y) ? target.name : null;
}
/** A long time without a press. */
const rest = (t) => t.mock.timers.tick(5000);

let clock = 1e6;
const start = (t) => { clock += 1e6; t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: clock }); };

test('with nobody pressing it is a plain timeout, and can be called off', (t) => {
  start(t);
  let ran = 0;
  pressSafeTimeout(() => { ran += 1; }, 2500);
  const off = pressSafeTimeout(() => { ran += 100; }, 2500);
  t.mock.timers.tick(2499);
  assert.equal(ran, 0);
  off();
  t.mock.timers.tick(1);
  assert.equal(ran, 1);
});

test('due while a finger or a key is down, it waits for the release and for the click that comes after it', (t) => {
  start(t);
  for (const [down, up] of [
    [() => on.pointerdown({ pointerId: 7, button: 0 }), () => on.pointerup({ pointerId: 7 })],
    [() => on.pointerdown({ pointerId: 7, button: 0 }), () => on.pointercancel({ pointerId: 7 })],
    [() => on.pointerdown({ pointerId: 7, button: 0 }), () => { on.pointermove({ pointerId: 7, buttons: 1 }); on.pointermove({ pointerId: 7, buttons: 0 }); }], // its release never came
    [() => on.keydown({ key: ' ' }), () => on.keyup({ key: ' ' })],
    [() => on.keydown({ key: 'Enter' }), () => on.blur({})], // the release went to another window
  ]) {
    let ran = 0;
    pressSafeTimeout(() => { ran += 1; }, 1000);
    t.mock.timers.tick(900);
    down();
    t.mock.timers.tick(3000);
    assert.equal(ran, 0, 'held');
    up();
    t.mock.timers.tick(200);
    assert.equal(ran, 0, 'just lifted: the click is still to come');
    t.mock.timers.tick(200);
    assert.equal(ran, 1, 'then at once');
    t.mock.timers.tick(5000);
    assert.equal(ran, 1, 'and once');
  }
});

test('two fingers: the last one counts; a right click and other keys do not hold it up; called off while it waits, it never runs', (t) => {
  start(t);
  let ran = 0;
  on.pointerdown({ pointerId: 1, button: 0 });
  on.pointerdown({ pointerId: 2, button: 0 });
  on.pointerup({ pointerId: 2 });
  pressSafeTimeout(() => { ran += 1; }, 1000);
  t.mock.timers.tick(2000);
  assert.equal(ran, 0, 'the first finger is still down');
  on.pointerup({ pointerId: 1 });
  t.mock.timers.tick(400);
  assert.equal(ran, 1);

  on.pointerdown({ pointerId: 1, button: 2 }); // its release may go to the menu
  on.keydown({ key: 'a' });
  pressSafeTimeout(() => { ran += 1; }, 1000);
  t.mock.timers.tick(1000);
  assert.equal(ran, 2);

  on.pointerdown({ pointerId: 1, button: 0 });
  const off = pressSafeTimeout(() => { ran += 1; }, 1000);
  t.mock.timers.tick(1500);
  off();
  on.pointerup({ pointerId: 1 });
  t.mock.timers.tick(5000);
  assert.equal(ran, 2, 'called off while it waited');
});

test('pressing(within): only a press on something inside it, and the moment after', (t) => {
  start(t);
  const card = box('card', 0, 0, 200, 200, { control: false });
  const attack = box('Attack', 20, 100, 160, 44, { inside: card });
  const chip = box('chip', 300, 0, 100, 44);
  screen = [card, attack, chip];
  down(320, 10);
  assert.deepEqual([pressing(), pressing(card)], [true, false]);
  up();
  assert.deepEqual([pressing(), pressing(card)], [true, false], 'its click may still come');
  t.mock.timers.tick(260);
  assert.equal(pressing(), false);
  down(30, 110);
  t.mock.timers.tick(3000);
  assert.equal(pressing(card), true, 'as long as it is held');
  up();
  t.mock.timers.tick(240);
  assert.equal(pressing(card), true);
  t.mock.timers.tick(20);
  assert.equal(pressing(card), false);
});

test('clickDue(within): over as soon as the click has come, for what the press itself changes', (t) => {
  start(t);
  const tray = box('tray', 0, 0, 200, 200, { control: false });
  const row = box('row', 20, 100, 160, 44, { inside: tray });
  const chip = box('chip', 300, 0, 100, 44);
  screen = [tray, row, chip];
  down(30, 110);
  t.mock.timers.tick(900);
  assert.deepEqual([clickDue(), clickDue(tray), clickDue(chip)], [true, true, false], 'as long as it is held');
  up();
  assert.equal(clickDue(tray), true, 'its click is still to come');
  assert.equal(click(30, 110), true);
  assert.deepEqual([clickDue(tray), pressing(tray)], [false, true], 'the battle it opens is laid out at once');
  rest(t);
  down(30, 110);
  up(); // a press that no click follows
  t.mock.timers.tick(240);
  assert.equal(clickDue(tray), true);
  t.mock.timers.tick(20);
  assert.equal(clickDue(tray), false, 'none will come any more');
});

test('a double click acts only on what its first click could see: Continue never picks a Boon', (t) => {
  start(t);
  const go = box('Continue', 50, 560, 300, 44);
  const boon = box('Boon', 20, 520, 360, 120);
  for (const gap of [40, 150, 300]) {
    rest(t);
    screen = [map, go];
    assert.equal(press(t, 200, 580), 'Continue');
    assert.equal(isDoublePress(), false);
    screen = [map, boon]; // the result card made way for the draft
    t.mock.timers.tick(gap);
    assert.equal(press(t, 204, 584), null, `the second click, ${gap} ms later, is not the player's choice`);
    assert.equal(isDoublePress(), true);
    t.mock.timers.tick(400);
    assert.equal(press(t, 204, 584), 'Boon', 'a press of its own is');
  }
});

test('a button pressed again and again counts every time, and so does its neighbour that was there all along', (t) => {
  start(t);
  const buy = box('Buy', 0, 0, 100, 44);
  const half = box('50%', 100, 0, 60, 44);
  screen = [buy, half];
  for (let i = 0; i < 6; i++) { assert.equal(press(t, 90, 20), 'Buy'); t.mock.timers.tick(60); }
  assert.equal(press(t, 106, 20), '50%', 'a finger further, at once');
});

test('a neighbour that slides into the place of what was pressed was not there: Heal goes, and Respec is not paid for', (t) => {
  start(t);
  const heal = box('Heal', 100, 500, 100, 44);
  const respec = box('Respec', 206, 500, 110, 44);
  screen = [map, heal, respec];
  assert.equal(press(t, 192, 520), 'Heal', 'near its edge, a fingertip from Respec');
  screen = [map, respec];
  respec.x = 100;
  t.mock.timers.tick(90);
  assert.equal(press(t, 192, 520), null, 'the second click of a double click finds Respec there');
  rest(t);
  assert.equal(press(t, 192, 520), 'Respec', 'a click of its own');

  // what is pressed is meant wherever it goes, and a neighbour that only shook (a pressed button shrinks a little) has not gone anywhere
  rest(t);
  const buy = box('Buy', 100, 300, 100, 44);
  const next = box('Next one', 206, 300, 100, 44);
  screen = [map, buy, next];
  assert.equal(press(t, 192, 335), 'Buy');
  buy.y += 20;
  next.y += 3;
  t.mock.timers.tick(90);
  assert.equal(press(t, 192, 335), 'Buy', 'a line came in above it');
  t.mock.timers.tick(90);
  assert.equal(press(t, 208, 335), 'Next one');
  rest(t);
  const label = box('its label', 100, 100, 150, 30);
  label.control = box('a switch', 260, 100, 40, 30);
  screen = [map, label, label.control];
  assert.equal(press(t, 120, 115), 'its label');
  label.y += 12;
  label.control.y += 12;
  t.mock.timers.tick(90);
  assert.equal(press(t, 120, 118), 'its label', 'the row went down a little: it is still the same switch');
});

test('one tap on the map opens a card under the finger: the tap itself presses nothing on it, nor opens its list', (t) => {
  start(t);
  const scout = box('Scout', 20, 700, 180, 44);
  const label = box('Scout words', 40, 710, 60, 20, { control: false, inside: scout });
  screen = [map];
  down(60, 715);
  t.mock.timers.tick(70);
  up();
  screen = [map, scout, label]; // the map answers the release; the tap's mouse events and click come after it
  assert.equal(send('mousedown', { target: at(60, 715) }), false);
  assert.equal(click(60, 715), false);
  t.mock.timers.tick(1000);
  assert.equal(press(t, 60, 715), 'Scout words', 'the next tap is meant for the card');
});

test('somebody who taps on and on is answered: a new control counts once it has been there for a while', (t) => {
  start(t);
  const skip = box('Skip', 0, 0, 100, 44);
  const go = box('Continue', 0, 0, 100, 44);
  screen = [skip];
  assert.equal(press(t, 50, 20), 'Skip');
  screen = [go];
  const got = [];
  for (let i = 0; i < 5; i++) { t.mock.timers.tick(190); got.push(press(t, 50, 20)); }
  assert.deepEqual(got, [null, null, null, 'Continue', 'Continue'], 'taps a quarter of a second apart');
});

test("what is no press of its own passes: a script's click, a field's click by its label, an assistive click, one after a scroll", (t) => {
  start(t);
  const a = box('A', 0, 0, 100, 44);
  const b = box('B', 0, 0, 100, 44);
  screen = [a];
  assert.equal(press(t, 50, 20), 'A');
  screen = [b];
  assert.equal(click(50, 20, { isTrusted: false }), true, 'a hold button lets its own click through');
  assert.equal(click(50, 20), true, 'a second click of the same press: the field a label stands for');
  assert.equal(click(50, 20, { detail: 0 }), true, 'no pointer and no key: a screen reader');
  rest(t);
  screen = [a];
  down(50, 20);
  send('pointercancel', { pointerId: 1 }); // the finger scrolled the list
  screen = [b];
  assert.equal(click(50, 20), true);
  // what holds the pressed thing was there with it: a drag from one word of a panel to another clicks on the panel
  const panel = box('panel', 0, 0, 300, 300, { control: false });
  const word = box('word', 10, 10, 40, 20, { control: false, inside: panel });
  screen = [panel, word];
  rest(t);
  down(20, 20);
  up();
  assert.equal(click(200, 200), true);
});

test('Enter held acts only where it began; pressed again it counts, however quick; Tab and the arrows start afresh', (t) => {
  start(t);
  const go = box('Frostborough', 0, 0, 10, 10);
  const next = box('Attack', 0, 0, 10, 10);
  const key = (k, repeat = false) => { const ok = send('keydown', { key: k, repeat }); return ok && k === 'Enter' ? send('click', { detail: 0, target: document.activeElement }) : ok; };
  const release = () => send('keyup', { key: 'Enter' });
  document.activeElement = go;
  assert.equal(key('Enter'), true);
  document.activeElement = next; // the card it opened takes the focus
  t.mock.timers.tick(500);
  for (let i = 0; i < 60; i++) { assert.equal(key('Enter', true), false, 'held, however long'); t.mock.timers.tick(33); }
  release();
  t.mock.timers.tick(150);
  assert.equal(key('Enter'), true, 'a press of its own');
  release();
  rest(t);

  // held a little too long, then pressed again: whether it did one thing or a dozen
  for (const each of [false, true]) {
    document.activeElement = go;
    assert.equal(key('Enter'), true);
    if (!each) document.activeElement = next;
    for (let i = 0; i < 15; i++) { t.mock.timers.tick(33); assert.equal(key('Enter', true), each); }
    document.activeElement = next;
    release();
    t.mock.timers.tick(100);
    assert.equal(key('Enter'), true, 'let go and pressed again');
    release();
    rest(t);
  }

  // a player who knows the way: Enter opens the card, Enter attacks
  for (const gap of [80, 150, 250, 350]) {
    document.activeElement = go;
    assert.equal(key('Enter'), true);
    document.activeElement = next;
    release();
    t.mock.timers.tick(gap);
    assert.equal(key('Enter'), true, `again ${gap} ms later`);
    release();
    rest(t);
  }

  document.activeElement = go;
  assert.equal(key('Enter'), true);
  for (let i = 0; i < 5; i++) assert.equal(key('Enter', true), true, 'held on one button it goes on, as before');
  release();
  t.mock.timers.tick(60);
  key('Tab');
  document.activeElement = next;
  assert.equal(key('Enter'), true, 'the player went there');
  release();
  rest(t);

  // Space clicks as it is let go
  document.activeElement = go;
  send('keydown', { key: ' ' }); send('keyup', { key: ' ' });
  assert.equal(send('click', { detail: 0, target: go }), true);
  document.activeElement = next;
  t.mock.timers.tick(150);
  send('keydown', { key: ' ' }); t.mock.timers.tick(80); send('keyup', { key: ' ' });
  assert.equal(send('click', { detail: 0, target: next }), true);
});

test('a button that stays but means something else now (the next price, another offer) is not paid twice by a double click', (t) => {
  start(t);
  const reroll = box('Reroll', 0, 0, 100, 44);
  const card = box('Card', 0, 44, 100, 60);
  const word = box('Reroll words', 20, 10, 40, 20, { control: false, inside: reroll });
  screen = [reroll, card, word];
  const offer = () => { renewed(reroll); renewed(card); };
  assert.equal(press(t, 30, 28), 'Reroll words');
  offer();
  t.mock.timers.tick(120);
  assert.equal(press(t, 30, 28), null, 'the second click');
  t.mock.timers.tick(120);
  assert.equal(press(t, 44, 42), null, 'nor one that slipped to its edge');
  t.mock.timers.tick(100);
  assert.equal(press(t, 36, 48), null, 'nor on to the new card below it');
  t.mock.timers.tick(400);
  assert.equal(press(t, 30, 20), 'Reroll words', 'a press of its own pays again');
  // changed by itself under a finger that was already down: that press meant the old one
  rest(t);
  down(30, 20);
  offer();
  t.mock.timers.tick(60);
  up();
  assert.equal(click(30, 20), false);
  // the keyboard: Enter held, and pressed again
  rest(t);
  document.activeElement = reroll;
  const enter = (repeat = false) => { send('keydown', { key: 'Enter', repeat }); return send('click', { detail: 0, target: reroll }); };
  assert.equal(enter(), true);
  offer();
  for (let i = 0; i < 50; i++) { t.mock.timers.tick(33); assert.equal(enter(true), false, 'held'); }
  send('keyup', { key: 'Enter' });
  t.mock.timers.tick(150);
  assert.equal(enter(), true, 'the next one is meant');
  send('keyup', { key: 'Enter' });
});

test('a card that comes up by itself takes no press that was on its way: one in its first moment, or one begun before it', (t) => {
  start(t);
  const card = box('card', 0, 300, 400, 300, { control: false });
  const retry = box('Retry', 50, 500, 300, 44, { inside: card });
  const key = (repeat = false) => send('keydown', { key: 'Enter', repeat }) && send('click', { detail: 0, target: document.activeElement });
  const release = () => send('keyup', { key: 'Enter' });
  const comes = () => { rest(t); screen = [map, card, retry]; document.activeElement = retry; cameUp(card); }; // (a dialog takes the focus)
  for (const late of [1, 100, 290]) {
    rest(t);
    screen = [map];
    assert.equal(press(t, 60, 100), 'map', 'a send, elsewhere, long before');
    comes();
    t.mock.timers.tick(late);
    assert.equal(press(t, 200, 520), null, `a tap ${late} ms after the card came`);
    t.mock.timers.tick(250);
    assert.equal(press(t, 200, 520), 'Retry', 'a second try counts: the player has seen it by now');
    comes();
    t.mock.timers.tick(late);
    assert.equal(key(), false, `Enter ${late} ms after`);
    for (let i = 0; i < 60; i++) { t.mock.timers.tick(33); assert.equal(key(true), false, 'nor as it is held, however long'); }
    release();
    t.mock.timers.tick(450);
    assert.equal(key(), true);
    release();
  }
  comes();
  t.mock.timers.tick(310);
  assert.equal(press(t, 200, 520), 'Retry', 'nobody has to wait who has seen it');
  // begun before it: the finger was down already, or taps on and on at one place
  rest(t);
  screen = [map];
  down(200, 520);
  t.mock.timers.tick(100);
  screen = [map, card, retry];
  cameUp(card);
  t.mock.timers.tick(60);
  up();
  assert.equal(click(200, 520), false);
  rest(t);
  screen = [map];
  assert.equal(press(t, 200, 520), 'map');
  t.mock.timers.tick(100);
  screen = [map, card, retry];
  cameUp(card);
  const got = [];
  for (let i = 0; i < 5; i++) { t.mock.timers.tick(190); got.push(press(t, 200, 520)); }
  assert.deepEqual(got, [null, null, null, 'Retry', 'Retry'], 'answered once it has been there for a while');
});

test('a scroll or a drag is no press: the tap after it, at the same place, is the first one of its own', (t) => {
  start(t);
  const one = box('Buy walls', 0, 0, 100, 44);
  const two = box('Buy towers', 0, 0, 100, 44);
  screen = [one];
  down(50, 20);
  t.mock.timers.tick(60);
  send('pointercancel', { pointerId: 1 }); // a finger on a list
  screen = [two];
  t.mock.timers.tick(150);
  assert.equal(press(t, 50, 20), 'Buy towers');
  rest(t);
  screen = [map];
  for (const [far, second] of [[4, true], [14, false], [200, false]]) { // (the map takes 10 px for a drag)
    down(200, 300);
    t.mock.timers.tick(120);
    send('pointerup', { pointerId: 1, clientX: 200 + far, clientY: 300 });
    t.mock.timers.tick(100);
    assert.equal(press(t, 205, 300), 'map');
    assert.equal(isDoublePress(), second, `${far} px`);
    rest(t);
  }
  // a click on a button may slip as far as the button goes
  screen = [map, attack];
  down(100, 580);
  send('pointerup', { pointerId: 1, clientX: 120, clientY: 580 });
  assert.equal(click(120, 580), true);
  screen = [map, pause];
  t.mock.timers.tick(100);
  assert.equal(press(t, 110, 580), null);
});

test('a moment that listens for Enter itself: a press meant for it skips it, one that was on its way does not', (t) => {
  start(t);
  const go = box('Continue', 0, 0, 100, 44);
  const relic = box('relic', 0, 0, 400, 800, { control: false }); // takes no focus
  const enter = (repeat = false) => { send('keydown', { key: 'Enter', repeat }); return isStaleKey(relic); };
  const release = () => send('keyup', { key: 'Enter' });
  document.activeElement = map;
  cameUp(relic);
  t.mock.timers.tick(1000);
  assert.equal(enter(), false, 'a second later it skips');
  release();
  rest(t);
  cameUp(relic);
  t.mock.timers.tick(100);
  assert.equal(enter(), true, 'too soon to have been seen');
  release();
  rest(t);
  // Enter on Continue uncovers it
  document.activeElement = go;
  enter();
  cameUp(relic);
  release();
  document.activeElement = map;
  t.mock.timers.tick(150);
  assert.equal(enter(), true, 'the second of two');
  release();
  const got = [];
  for (let i = 0; i < 4; i++) { t.mock.timers.tick(200); got.push(enter()); release(); }
  assert.deepEqual(got, [true, true, false, false], 'on and on: answered once it has been there for a while');
  rest(t);
  document.activeElement = go;
  enter();
  cameUp(relic);
  for (let i = 0; i < 60; i++) { t.mock.timers.tick(33); assert.equal(enter(true), true, 'held'); }
  release();
});

test('Escape: what comes up by itself is not closed by one that was on its way; it presses nothing', (t) => {
  start(t);
  const card = box('ending', 0, 0, 400, 800, { control: false });
  const panel = box('War Council', 0, 0, 400, 800, { control: false });
  const skip = box('Skip', 300, 0, 80, 44, { inside: card });
  const escape = (repeat = false) => { send('keydown', { key: 'Escape', repeat }); return isStaleKey(card); };
  const release = () => send('keyup', { key: 'Escape' });
  document.activeElement = map;
  // pressed for something else, and it comes up; pressed again as soon as it can be seen
  escape();
  release();
  t.mock.timers.tick(50);
  cameUp(card);
  document.activeElement = skip;
  t.mock.timers.tick(100);
  assert.equal(escape(), true, 'the second of two');
  release();
  rest(t);
  cameUp(card);
  t.mock.timers.tick(250);
  assert.equal(escape(), true, 'too soon to have been seen');
  release();
  t.mock.timers.tick(500);
  assert.equal(escape(), false, 'one of its own');
  release();
  rest(t);
  // held since before it came
  escape();
  t.mock.timers.tick(500);
  cameUp(card);
  for (let i = 0; i < 60; i++) { t.mock.timers.tick(33); assert.equal(escape(true), true, 'held'); }
  release();
  t.mock.timers.tick(450);
  assert.equal(escape(), false, 'let go, and pressed again');
  assert.equal(isStaleKey(panel), false, 'a panel somebody opened is closed at once');
  assert.equal(pressing(), false, 'nothing waits for it as for a press');
  assert.equal(send('click', { detail: 0, target: attack }), true, 'nor is a click of a screen reader its own');
  release();
});

// A busy page (a slow phone builds a battle or the map for half a second) hears of a press late, and shows what it did later still.
/** Runs `fn` with a page that draws: `run(ms)` lets time pass, a frame every 10 ms; in `busy(ms)` there is none. */
function drawing(t, fn) {
  let due = [];
  globalThis.requestAnimationFrame = (f) => { due.push(f); };
  const busy = (ms) => t.mock.timers.tick(ms);
  const run = (ms) => { for (let i = 0; i < ms; i += 10) { t.mock.timers.tick(10); const now = due; due = []; for (const f of now) f(); } };
  try { fn(run, busy); run(50); } finally { delete globalThis.requestAnimationFrame; }
}
/** A press at a place, all of it `late` ms ago (the page hears of it now); returns what its click reached, or null. */
function heard(x, y, late = 0) {
  const timeStamp = performance.now() - late;
  send('pointerdown', { pointerId: 1, clientX: x, clientY: y, target: at(x, y), timeStamp });
  send('pointerup', { pointerId: 1, timeStamp });
  const target = at(x, y);
  return click(x, y, { timeStamp }) ? target.name : null;
}
test('a busy page: two taps of one double tap are still that when it hears of the second one late', (t) => {
  start(t);
  drawing(t, (run) => {
    screen = [map, attack];
    assert.equal(heard(200, 580), 'Attack');
    screen = [map, pause];
    run(1200); // (its picture is out long before the page hears of the second tap)
    assert.equal(heard(200, 580, 1000), null, 'made 200 ms after the first');
    assert.equal(isDoublePress(), true, 'and whoever asks is told');
    run(800);
    assert.equal(heard(200, 580), 'Pause');
    run(5000);
    assert.equal(heard(200, 580), 'Pause');
    renewed(pause); // it means something else now
    run(1200);
    assert.equal(heard(200, 580, 1000), null, 'nor is it paid twice');
    run(800);
    assert.equal(heard(200, 580), 'Pause');
    run(5000);
    screen = [map, attack];
    assert.equal(heard(200, 580), 'Attack');
    screen = [map, pause];
    run(700);
    assert.equal(heard(200, 580), 'Pause', 'made 700 ms after the first, it is a press of its own');
    assert.equal(isDoublePress(), false);
    run(5000);
    assert.equal(heard(200, 580, 1e7), 'Pause', 'a browser with some other clock');
    assert.equal(heard(200, 580, -1e7), 'Pause');
  });
});

test('a busy page: it hears of both taps before the click of the first one: each click is judged', (t) => {
  start(t);
  const taps = () => { for (const late of [200, 160, 50, 10]) send(late === 200 || late === 50 ? 'pointerdown' : 'pointerup', { pointerId: 1, clientX: 200, clientY: 580, target: at(200, 580), timeStamp: performance.now() - late }); };
  screen = [map, attack];
  taps();
  assert.equal(click(200, 580), true);
  screen = [map, pause];
  assert.equal(click(200, 580), false);
  rest(t);
  // a label's click is one on its field, wherever that is; the browser sends the field a click of its own after it
  const field = box('Switch', 300, 0, 40, 24);
  const label = Object.assign(box('Sound', 50, 560, 300, 44), { control: field });
  screen = [map, field, label];
  assert.equal(press(t, 200, 580), 'Sound');
  assert.equal(click(320, 10), true);
  rest(t);
  taps();
  for (let i = 0; i < 2; i++) { assert.equal(click(200, 580), true); assert.equal(click(320, 10), true); }
});

test('a busy page: no answer, so the player taps again: that tap is about what is still to be seen', (t) => {
  start(t);
  const enter = (late = 0) => { const timeStamp = performance.now() - late; const ok = send('keydown', { key: 'Enter', timeStamp }) && send('click', { detail: 0, target: document.activeElement, timeStamp }); send('keyup', { key: 'Enter' }); return ok; };
  drawing(t, (run, busy) => {
    screen = [map, attack];
    assert.equal(heard(200, 580), 'Attack');
    busy(1500);
    screen = [map, pause];
    assert.equal(heard(200, 580, 500), null, 'a second after the first, half a second before the battle is on the screen');
    run(900);
    assert.equal(heard(200, 580), 'Pause', 'then a tap means the battle');
    run(5000);
    document.activeElement = attack;
    assert.equal(enter(), true);
    busy(1500);
    document.activeElement = pause;
    assert.equal(enter(500), false, 'Enter, the same');
    run(200);
    assert.equal(enter(), false, 'and just as the battle comes at last');
    run(100);
    assert.equal(enter(), false, 'and again');
    run(900);
    assert.equal(enter(), true);
    run(5000);
    document.activeElement = attack;
    assert.equal(enter(), true);
    document.activeElement = pause;
    assert.equal(enter(), false, 'at once: the first one is not on the screen yet');
    run(100);
    assert.equal(enter(), true, 'the page was quick, and so is the player: they know what comes');
    // how long they waited goes by the first press without an answer
    run(5000);
    document.activeElement = attack;
    assert.equal(enter(), true);
    busy(300);
    assert.equal(enter(), true, 'Attack is still what the key is on');
    busy(300);
    document.activeElement = pause;
    run(100);
    assert.equal(enter(), false, 'the battle has only just come, 0.6 s after the first press');
    run(500);
    assert.equal(enter(), true);
    // the map answers the key itself: no click comes of that
    run(5000);
    document.activeElement = map;
    assert.equal(send('keydown', { key: 'Enter' }), true);
    send('keyup', { key: 'Enter' });
    busy(700);
    document.activeElement = attack;
    assert.equal(enter(200), false, 'pressed while the card was not on the screen yet');
    run(100);
    assert.equal(enter(), false, 'and just as it came');
    run(500);
    assert.equal(enter(), true);
    // nor is a tap an answer to a picture that has only just come
    run(5000);
    screen = [map, attack];
    assert.equal(heard(200, 580), 'Attack');
    busy(600);
    screen = [map, pause];
    run(100);
    assert.equal(heard(200, 580), null, '0.7 s after the first, but the battle came on the screen less than 0.1 s ago');
    run(500);
    assert.equal(heard(200, 580), 'Pause', 'the next one is');
    // what was there all along counts, however busy the page
    run(5000);
    screen = [map, attack];
    assert.equal(heard(200, 580), 'Attack');
    busy(1500);
    assert.equal(heard(200, 580, 500), 'Attack');
  });
});

test('a busy page: a card that comes up by itself has not come before its first picture', (t) => {
  start(t);
  const card = box('card', 0, 300, 400, 300, { control: false });
  const retry = box('Retry', 50, 500, 300, 44, { inside: card });
  drawing(t, (run, busy) => {
    for (const [after, says] of [[0, null], [300, null], [440, 'Retry']]) {
      run(5000);
      screen = [map];
      heard(60, 100);
      run(1000);
      screen = [map, card, retry];
      cameUp(card);
      busy(900);
      run(after);
      assert.equal(heard(200, 520), says, `900 ms after it opened, ${after} ms after the page could draw it`);
    }
  });
});

test('isDoublePress is about the press in hand, not one long gone', (t) => {
  start(t);
  screen = [box('map', 0, 0, 400, 800, { control: false })];
  press(t, 100, 100);
  assert.equal(isDoublePress(), false);
  t.mock.timers.tick(100);
  press(t, 104, 100);
  assert.equal(isDoublePress(), true);
  t.mock.timers.tick(200);
  press(t, 200, 100);
  assert.equal(isDoublePress(), false, 'another place');
  t.mock.timers.tick(100);
  press(t, 200, 100);
  assert.equal(isDoublePress(), true);
  t.mock.timers.tick(2000);
  assert.equal(isDoublePress(), false, 'a key pressed later is no second click');
});
