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

test('no phone lays a box of its own over what a finger touches: a blue one with sharp corners lay on every tab in Chrome, and an iPhone greys all that listens for clicks (18I)', () => {
  assert.equal(saidOf('../styles/base.css', 'html').get('-webkit-tap-highlight-color'), 'transparent'); // (every element inherits it)
  const others = SHEETS.flatMap((file) => blocksOf(file).filter(([selector]) => selector !== 'html').flatMap(([selector, declarations]) => declarations.filter(([name]) => name === '-webkit-tap-highlight-color').map(() => `${file.split('/').pop()} ${selector}`)));
  assert.deepEqual(others, [], 'and nothing says otherwise');
});

test('every control shows that it is pressed: by a look of its own, or it dims (18I)', () => {
  const pressed = blocksOf('../styles/base.css').filter(([selector]) => /^:where\(button:not\(.*\)\):active$/.test(selector));
  assert.equal(pressed.length, 1, 'one rule for all of them, weaker than any look of their own');
  const [[selector, declarations]] = pressed;
  const dims = Number(new Map(declarations).get('opacity'));
  assert.ok(dims >= 0.5 && dims <= 0.8, `it dims to be seen, and not until it is gone (${dims})`);
  const own = selector.match(/:not\((.*)\)\):active$/)[1].split(',').map((x) => x.trim()).filter((x) => x.startsWith('.'));
  const all = SHEETS.flatMap((file) => blocksOf(file)); const says = (kind, name) => all.some(([list, d]) => list.split(',').some((x) => new RegExp(`^\\${kind}(:not\\(:disabled\\))?:active$`).test(x.trim())) && new Map(d).has(name));
  assert.ok(own.length >= 1);
  for (const kind of own) assert.ok(says(kind, 'transform'), `${kind} is left out, so it has a pressed look of its own`);
});

test('no animation keeps its last frame on a control: it wins over every look of its own, and a Boon card showed neither a press nor that it was chosen (18I)', () => {
  const ui = new URL('../ui/', import.meta.url);
  const controls = new Set(readdirSync(ui).filter((f) => f.endsWith('.js')).flatMap((f) => [...readFileSync(new URL(f, ui), 'utf8').matchAll(/h\('button((?:\.[\w-]+)+)/g)].flatMap(([, kinds]) => kinds.slice(1).split('.'))));
  assert.ok(controls.has('boon-card') && controls.size > 60, `the scan reads the buttons (${controls.size} kinds)`);
  const keeps = (declarations) => declarations.some(([name, value]) => /^animation(-fill-mode)?$/.test(name) && /\b(both|forwards)\b/.test(value));
  const last = (selector) => [...selector.trim().split(/[\s>+~]+/).pop().split('::')[0].matchAll(/\.([\w-]+)/g)].map((m) => m[1]);
  const held = SHEETS.flatMap((file) => blocksOf(file).filter(([, declarations]) => keeps(declarations)).flatMap(([list]) => list.split(',').filter((x) => !x.includes('::') && last(x).some((kind) => controls.has(kind))).map((x) => `${file.split('/').pop()}: ${x.trim()}`)));
  assert.deepEqual(held, []);
});

test("Settings' scrollbar has its room from the start: coming later it narrowed the banner styles, and Safari on a Mac kept their buttons too low for the words", () => {
  assert.equal(saidOf('../styles/components/overlays.css', '.settings-body').get('overflow-y'), 'scroll');
});

test("a Deed's pips may go under its name: Safari breaks the line before a box like theirs only where it is told to, and at Larger text they pushed 7 of 15 cards wide", () => {
  assert.match(readFileSync(new URL('../ui/deedsPanel.js', import.meta.url), 'utf8'), /nameText, h\('wbr'\), pips\)/);
});

test("a drop-down list draws its own arrow: every browser's own takes a different room of the words, and a battle's row cut a General's name on an iPhone and in Safari", () => {
  const select = saidOf('../styles/base.css', 'select');
  assert.deepEqual([select.get('appearance'), select.get('-webkit-appearance')], ['none', 'none']);
  assert.match(saidOf('../styles/base.css', ':root').get('--list-arrow'), /^url\("data:image\/svg\+xml,.*no-repeat right 6px center/);
  // whatever paints a list keeps the arrow above its colour and the room for it at the right (18 px: the arrow is 9 wide, 6 from the edge)
  const lists = SHEETS.flatMap((file) => blocksOf(file).filter(([selector]) => /(^|[\s,])select$|(^|[\s,])\.tray-commander$/.test(selector)).map(([selector, declarations]) => [`${file.split('/').pop()} ${selector}`, new Map(declarations)]));
  assert.ok(lists.length >= 7, `the scan finds the lists (${lists.map(([name]) => name).join('; ')})`);
  for (const [name, said] of lists) {
    if (said.has('background')) assert.match(said.get('background'), /^var\(--list-arrow\)/, name);
    assert.ok(!said.has('background-image'), name);
    for (const edge of ['padding', 'padding-right', 'padding-inline']) if (said.has(edge)) assert.match(said.get(edge), /^0 18px 0 /, `${name}: ${edge}`);
  }
});

test('whether words fit is asked of their own boxes: Safari leaves the padding out of `scrollWidth`, and wrote "FORCED MA..." where March has room', () => {
  const dirs = ['../', '../app/', '../ui/', '../scenes/', '../render/'];
  const files = dirs.flatMap((dir) => readdirSync(new URL(dir, import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => dir + f));
  assert.ok(files.length > 100, `the scan reads the game (${files.length} files)`);
  assert.deepEqual(files.filter((f) => /\.scrollWidth\b/.test(readFileSync(new URL(f, import.meta.url), 'utf8'))), []);
});

test('a canvas that cannot draw round corners learns it before anything is drawn: an iPhone 7 has no newer Safari than 15, where the first padlock in a battle ended every frame', async () => {
  class Old {}
  class New { roundRect() { return 'its own'; } }
  const were = ['CanvasRenderingContext2D', 'OffscreenCanvasRenderingContext2D'].map((name) => [name, globalThis[name]]);
  Object.assign(globalThis, { CanvasRenderingContext2D: Old, OffscreenCanvasRenderingContext2D: New });
  try { await import('../render/renderer.js?an-old-browser'); } finally { for (const [name, was] of were) if (was) globalThis[name] = was; else delete globalThis[name]; }
  const drawn = [];
  const pen = Object.assign(new Old(), Object.fromEntries(['moveTo', 'arcTo', 'closePath'].map((k) => [k, (...at) => drawn.push([k, ...at])])));
  pen.roundRect(10, 20, 30, 8, 9); // (a corner is never larger than half the box)
  assert.deepEqual(drawn, [['moveTo', 14, 20], ['arcTo', 40, 20, 40, 28, 4], ['arcTo', 40, 28, 10, 28, 4], ['arcTo', 10, 28, 10, 20, 4], ['arcTo', 10, 20, 40, 20, 4], ['closePath']]);
  assert.equal(new New().roundRect(), 'its own');
});

test("a browser that cannot mix colours has a plain ground and frame wherever the others have a mixed one: on an iPhone 7 a rival's banner had its words on the bare map (17W)", () => {
  const PLAIN = '../styles/components/nomix.css';
  const plain = readFileSync(new URL(PLAIN, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').trim();
  assert.match(plain, /^@supports not \(color: color-mix\(in srgb, red, blue\)\) \{[^@]*\}$/, 'it is told to such a browser only');
  assert.equal(plain.split('color-mix(').length, 2, 'and mixes nothing itself');
  const said = (file, wanted) => blocksOf(file).flatMap(([list, declarations]) => list.split(',').flatMap((selector) => declarations.filter(([, value]) => wanted.test(value)).map(([name]) => [selector.trim(), name, file])));
  const mixed = SHEETS.filter((file) => file !== PLAIN).flatMap((file) => said(file, /color-mix\(/));
  const has = (rows, [selector, name]) => rows.some(([s, n]) => s === selector && n === name);
  const needed = mixed.filter(([, name]) => /^(background|border)/.test(name)); // words take the colour of those around them, a glow may go
  assert.ok(needed.length >= 38, `the scan finds the mixed colours (${needed.length})`);
  assert.deepEqual(needed.filter((row) => !has(said(PLAIN, /./), row)).map((row) => row.join(' ')), [], 'a mixed ground or frame with no plain one');
  assert.deepEqual(said(PLAIN, /./).filter((row) => !has(mixed, row)).map((row) => row.join(' ')), [], 'a plain colour for something no sheet mixes');
  const order = [...readFileSync(new URL('../styles/main.css', import.meta.url), 'utf8').matchAll(/@import url\('\.\/((?:components\/)?[\w-]+\.css)'\)/g)].map((m) => `../styles/${m[1]}`);
  for (const file of new Set(mixed.map((row) => row[2]))) assert.ok(order.indexOf(file) >= 0 && order.indexOf(file) < order.indexOf(PLAIN), `${file} comes before the plain colours`);
  assert.ok(order.indexOf(PLAIN) < order.indexOf('../styles/components/options.css'), 'and the sheets for a screen or a choice after them');
});

test('no button is left to the browser to paint: "Play" in the list of challenges had no ground of its own, a grey of 4.5 to 1 in Chrome and 1.5 to 1 in Safari', () => {
  const ui = readdirSync(new URL('../ui/', import.meta.url)).filter((f) => f.endsWith('.js'));
  const plain = ui.flatMap((f) => [...readFileSync(new URL(`../ui/${f}`, import.meta.url), 'utf8').matchAll(/h\(['`]button\.btn(?!\.btn-|-icon|\.\$\{)[^'`]*/g)].map(([made]) => `${f}: ${made}`));
  assert.deepEqual(plain, []); // (a button of a kind of its own is painted by its own style; the text audit in the browser looks at every one: `unpainted`)
});

test('every press offers the sound again for as long as the game runs, and a touch is listened for: an iPhone shows a pressed button only on a page that does', () => {
  const [, events, options] = readFileSync(new URL('../main.js', import.meta.url), 'utf8').match(/for \(const e of \[([^\]]*)\]\) window\.addEventListener\(e, sfx\.unlock, \{([^}]*)\}\)/);
  for (const e of ['touchstart', 'touchend', 'pointerdown', 'click', 'keydown']) assert.ok(events.includes(`'${e}'`), e); // (iPhones let a page sound at `touchend` and `click` only)
  assert.match(options, /capture: true/);
  assert.doesNotMatch(options, /once/);
});

test('words that change go INTO the text that is there: Safari sends no click when the text under the mouse has been replaced since the press, not even by the same words', async () => {
  const { setText } = await import('../ui/dom.js');
  const written = [];
  const textNode = (words) => ({ nodeType: 3, firstChild: null, lastChild: null, get data() { return words; }, set data(t) { words = t; written.push(t); }, get textContent() { return words; }, set textContent(t) { this.data = t; } });
  const element = (...nodes) => ({ nodeType: 1, nodes, get firstChild() { return this.nodes[0] || null; }, get lastChild() { return this.nodes.at(-1) || null; }, get textContent() { return this.nodes.map((n) => n.textContent).join(''); }, set textContent(t) { this.nodes = t ? [textNode(t)] : []; } });
  const price = element(textNode('33'));
  const text = price.firstChild;
  setText(price, '33');
  assert.deepEqual([price.firstChild === text, written], [true, []], 'the same words are left alone');
  setText(price, 59);
  assert.deepEqual([price.firstChild === text, price.textContent, written], [true, '59', ['59']]);
  setText(price, null);
  setText(price, 'MAX');
  assert.deepEqual([price.firstChild === text, price.textContent, written], [true, 'MAX', ['59', '', 'MAX']], 'and none at all goes the same way, there and back');
  const empty = element();
  setText(empty, '');
  assert.equal(empty.firstChild, null);
  setText(empty, 'Lv 1');
  assert.equal(empty.textContent, 'Lv 1');
  const mixed = element(element(textNode('Lv ')), textNode('2'));
  setText(mixed, 'Lv 2');
  assert.equal(mixed.nodes.length, 2, 'what says the words already is left as it is');
  setText(mixed, 'Locked');
  assert.deepEqual([mixed.nodes.length, mixed.textContent], [1, 'Locked']);
  setText(mixed.lastChild, 'Lv 3'); // (`el.lastChild` of an icon and its words)
  assert.equal(mixed.textContent, 'Lv 3');
  const picture = element(element());
  setText(picture, 'Go');
  assert.equal(picture.textContent, 'Go', 'an element alone is no text to write into');
});

test('nobody compares words and then replaces them: that is `setText`, and a copy of its own would lose clicks in Safari again', () => {
  const dirs = ['../', '../app/', '../ui/', '../scenes/'];
  const files = dirs.flatMap((dir) => readdirSync(new URL(dir, import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => dir + f));
  const found = [];
  let used = 0;
  for (const file of files) {
    const code = readFileSync(new URL(file, import.meta.url), 'utf8');
    used += (code.match(/(?<![\w.$])setText\(/g) || []).length;
    for (const [line] of code.matchAll(/\b([\w$.]+)\.textContent !== [^;\n]*\) *\{? *\1\.textContent = [^;\n]*/g)) found.push(`${file}: ${line}`);
  }
  assert.ok(used >= 150, `the scan reads the game (${used} uses of setText)`);
  assert.deepEqual(found, []);
});
