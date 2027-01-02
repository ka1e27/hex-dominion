// Notices: the same words never stand twice (PLAN-PHASE21 21A). The map saved twice said so in two notices, one under the other, and on a small phone they hid the hint below.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { find, putPage, takePageAway } from './ui.standin.js';

const ui = {};
before(async () => { putPage(); Object.assign(ui, await import('../ui/toasts.js')); });
after(takePageAway);

test('a notice that says what one on the screen says already takes that one\'s place and stays its whole time', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  globalThis.requestAnimationFrame = (fn) => setTimeout(fn, 16); // (its entrance)
  t.after(() => { delete globalThis.requestAnimationFrame; });
  const toasts = ui.createToasts();
  document.documentElement.appendChild(toasts.el);
  const up = () => find(toasts.el, 'toast').filter((n) => !n.classList.contains('is-out'));
  const words = () => up().map((n) => find(n, 'toast-message')[0].textContent);
  const post = (message, more = {}) => { toasts.update({ message, duration: 4000, ...more }); t.mock.timers.tick(100); };
  post('Map saved: realm.png');
  post('Battle resumed');
  post('Map saved: realm.png');
  assert.deepEqual(words(), ['Map saved: realm.png', 'Battle resumed']);
  t.mock.timers.tick(3850); // the first one's time would be over
  assert.deepEqual(words(), ['Map saved: realm.png'], 'said again, it starts again');
  t.mock.timers.tick(200);
  assert.deepEqual(words(), []);
  // once it has gone, it is news again
  post('Map saved: realm.png');
  assert.equal(up().length, 1);
  // other words are other news; and a notice with a name of its own is that one's, whatever it says
  post('Map saved: other.png');
  post('Map saved: realm.png', { id: 'mine' });
  post('Map saved: realm.png', { id: 'mine' });
  assert.deepEqual(up().map((n) => n.dataset.id === 'mine'), [false, false, true]);
});

test('several pieces of news in one notice stand on a line each, with their own icons (PLAN-PHASE25 25B)', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  globalThis.requestAnimationFrame = (fn) => setTimeout(fn, 16);
  t.after(() => { delete globalThis.requestAnimationFrame; });
  const toasts = ui.createToasts();
  document.documentElement.appendChild(toasts.el);
  const lines = [{ icon: 'laurel', type: 'success', message: '+2 Renown' }, { icon: 'shield', type: 'warning', message: 'Torben is wounded · rests' }, { message: 'Deed earned' }];
  const up = () => find(toasts.el, 'toast').filter((n) => !n.classList.contains('is-out'));
  const rows = () => find(up()[0], 'toast-line').map((r) => [r.classList.contains('is-success'), r.classList.contains('is-warning'), r.children.filter((c) => c.tagName.toLowerCase() === 'svg').length, r.textContent]);
  const want = [[true, false, 1, '+2 Renown'], [false, true, 1, 'Torben is wounded\u00a0· rests'], [false, false, 1, 'Deed earned']];
  toasts.update({ id: 'digest-1', aliases: ['renown'], type: 'warning', icon: 'flame', message: lines.map((l) => l.message).join(' · '), lines, duration: 6000 });
  t.mock.timers.tick(100);
  assert.deepEqual(rows(), want);
  assert.equal(up()[0].children.filter((c) => c.tagName.toLowerCase() === 'svg').length, 0, 'and no icon of the whole beside them');
  assert.equal(up()[0].dataset.message, '+2 Renown · Torben is wounded · rests · Deed earned');
  toasts.setHeld(true); // a dialog opens: it steps back, and comes again as it was
  assert.equal(up().length, 0);
  toasts.setHeld(false);
  for (const ms of [300, 100]) t.mock.timers.tick(ms);
  assert.deepEqual(rows(), want);
  toasts.update({ message: 'One thing', icon: 'star' });
  t.mock.timers.tick(100);
  assert.deepEqual([find(up()[1], 'toast-line').length, up()[1].children[0].tagName.toLowerCase() === 'svg'], [0, true], 'one piece of news is as it was');
});
