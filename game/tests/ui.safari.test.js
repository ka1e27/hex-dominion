// What Safari, whose engine practically every browser on an iPhone has, must be told in the stylesheets (PLAN-PHASE17 17U): it knows some properties by their prefixed name only, and it changes a page's
// letters by itself. The half that needs a page (what a double click marks, what only an iPhone is told) is tools/mapPanelChecks.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const SHEETS = ['../app/app.css', ...['../styles/', '../styles/components/'].flatMap((dir) => readdirSync(new URL(dir, import.meta.url)).filter((f) => f.endsWith('.css')).map((f) => dir + f))];
/** Every innermost block of a stylesheet: [selector, its declarations as [name, value] pairs]. */
const blocksOf = (file) => [...readFileSync(new URL(file, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{};]+)\{([^{}]*)\}/g)]
  .map(([, selector, body]) => [selector.trim(), body.split(';').map((d) => d.split(/:(.*)/s).map((x) => (x || '').trim())).filter(([name]) => name)]);

test('what Safari knows by its prefixed name only is said under both names, with one value, wherever it is said', () => {
  const wrong = [];
  let pairs = 0;
  for (const file of SHEETS) {
    for (const [selector, declarations] of blocksOf(file)) {
      const said = new Map(declarations);
      for (const name of ['user-select', 'backdrop-filter', 'text-size-adjust']) {
        if (!said.has(name) && !said.has(`-webkit-${name}`)) continue;
        pairs += 1;
        if (said.get(name) !== said.get(`-webkit-${name}`)) wrong.push(`${file.split('/').pop()} ${selector}: ${name}: ${said.get(name)}, -webkit-${name}: ${said.get(`-webkit-${name}`)}`);
      }
    }
  }
  assert.ok(pairs >= 14, `the scan reads the stylesheets (${pairs} places)`);
  assert.deepEqual(wrong, []);
});

/** What a stylesheet says of one selector, all its blocks together; a selector in a list counts. */
const saidOf = (file, selector) => new Map(blocksOf(file).filter(([list]) => list.split(',').some((x) => x.trim() === selector)).flatMap(([, declarations]) => declarations));

test('no browser makes the letters of a phone held sideways larger by itself, nor reloads the page when a panel is pulled down at its top', () => {
  const said = saidOf('../styles/base.css', 'html');
  assert.equal(said.get('-webkit-text-size-adjust'), '100%');
  assert.equal(said.get('overscroll-behavior'), 'none');
});

test('a finger held on the game marks no words and opens no bubble; in a box to write in it does both', () => {
  for (const selector of ['body', 'button']) assert.deepEqual(['user-select', '-webkit-touch-callout'].map((k) => saidOf('../styles/base.css', selector).get(k)), ['none', 'none'], selector);
  // (a box that takes `none` from the body cannot be written in at all in some Safaris)
  for (const selector of ['textarea', 'input']) assert.deepEqual(['user-select', '-webkit-touch-callout'].map((k) => saidOf('../styles/base.css', selector).get(k)), ['text', 'default'], selector);
});

test("Settings' scrollbar has its room from the start: coming later it narrowed the banner styles, and Safari on a Mac kept their buttons too low for the words", () => {
  assert.equal(saidOf('../styles/components/overlays.css', '.settings-body').get('overflow-y'), 'scroll');
});

test("a Deed's pips may go under its name: Safari breaks the line before a box like theirs only where it is told to, and at Larger text they pushed 7 of 15 cards wide", () => {
  assert.match(readFileSync(new URL('../ui/deedsPanel.js', import.meta.url), 'utf8'), /nameText, h\('wbr'\), pips\)/);
});
