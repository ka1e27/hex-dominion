// What the page itself asks for (index.html and game/styles): all of it comes from the game's own site. PLAN-PHASE17 17AH: the letters came from Google, by a
// stylesheet the browser waits for before it paints anything or runs a script, so the screen stayed black for as long as that server did not answer.
// The real-browser half is in tools/check.mjs --base=... (deployChecks), where no other server ever answers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, ROOT), 'utf8');
const HTML = read('index.html').replace(/<!--[\s\S]*?-->/g, '');
const STYLES = [...readdirSync(new URL('game/styles/', ROOT), { recursive: true }).filter((f) => f.endsWith('.css')).map((f) => `game/styles/${f}`), 'game/app/app.css'];

test('the page and its styles ask no other server for anything', () => {
  const asked = [...HTML.matchAll(/<(?:link|script|img|iframe|source|video|audio)\b[^>]*?\s(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(asked.length > 250 && STYLES.length > 25, `it looks at all of them (${asked.length} files, ${STYLES.length} stylesheets)`);
  assert.deepEqual(asked.filter((url) => !url.startsWith('./')), []);
  for (const file of STYLES) {
    const css = read(file).replace(/\/\*[\s\S]*?\*\//g, '');
    const urls = [...css.matchAll(/url\(\s*['"]?([^'")]+)|@import\s+['"]([^'"]+)/g)].map((m) => m[1] || m[2]);
    assert.deepEqual(urls.filter((url) => !/^(\.\.?\/|data:|#)/.test(url)), [], file);
  }
});

test('both typefaces are the game\'s own files, preloaded, with their licence beside them', () => {
  const tokens = read('game/styles/tokens.css');
  const faces = [...tokens.matchAll(/@font-face \{([^}]*)\}/g)].map(([, face]) => ({ family: /font-family: '([^']+)'/.exec(face)[1], file: /url\('\.\/([^']+)'\)/.exec(face)[1] }));
  const first = (token) => new RegExp(`${token}: '([^']+)'`).exec(tokens)[1];
  assert.deepEqual(faces.map((f) => f.family), [first('--font-ui'), first('--font-title')]);
  for (const { family, file } of faces) {
    assert.equal(readFileSync(new URL(`game/styles/${file}`, ROOT)).toString('latin1', 0, 4), 'wOF2', `${family} is a font file`);
    // (without `crossorigin` the browser would load it twice)
    assert.ok(HTML.includes(`<link rel="preload" href="./game/styles/${file}" as="font" type="font/woff2" crossorigin>`), `the page preloads ${family}`);
    assert.match(read('game/styles/fonts/OFL.txt'), new RegExp(`^${file.split('/').pop().replace('.', '\\.')}: Copyright .*${family}`, 'm'), `the licence names ${family}`);
  }
});
