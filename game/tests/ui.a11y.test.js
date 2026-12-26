// Accessibility contracts that need no browser (DESIGN §7.5a): colour contrast of the text tokens, the faction text colours, the 12 px phone floor, the settings
// sanitiser. The real-browser half (the accessibility tree, focus, Reduce Motion, keyboard play) is tools/a11ycheck.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { sanitizeSettings } from '../meta/save.js';
import { defaultSettings } from '../meta/state.js';
import { FACTIONS } from '../config/world.js';

const css = readFileSync(new URL('../styles/tokens.css', import.meta.url), 'utf8');
const token = (name) => {
  const m = css.match(new RegExp(`--${name}:\\s*([^;]+);`));
  assert.ok(m, `token --${name} exists`);
  return m[1].trim();
};
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lin = (c) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const contrast = (a, b) => { const la = lum(a); const lb = lum(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); };
const over = (fg, bg, alpha) => fg.map((v, i) => v * alpha + bg[i] * (1 - alpha));

test('muted and dim text keep about 7:1 on the solid panel, and 4.5:1 or better over the worst map behind a 90% panel', () => {
  const solid = hex(token('panel-bg-solid'));
  const rgba = token('panel-bg').match(/rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)/);
  const alpha = Number(rgba[4]);
  assert.ok(alpha >= 0.9, `panels are about 90% opaque (got ${alpha})`);
  const panel = [Number(rgba[1]), Number(rgba[2]), Number(rgba[3])];
  const snow = over(panel, [240, 240, 235], alpha); // the lightest thing a panel sits over
  for (const name of ['text', 'text-muted', 'text-dim']) {
    const c = hex(token(name));
    const onSolid = contrast(c, solid);
    const onSnow = contrast(c, snow);
    assert.ok(onSolid >= (name === 'text' ? 12 : 7.5), `--${name} on the solid panel: ${onSolid.toFixed(2)}`);
    assert.ok(onSnow >= 4.5, `--${name} over snow behind the panel: ${onSnow.toFixed(2)}`);
  }
});

test('the light variant of every faction colour reads as text on the dark panel (4.5:1)', () => {
  const solid = hex(token('panel-bg-solid'));
  for (const f of FACTIONS) assert.ok(contrast(hex(f.colorLight), solid) >= 4.5, `${f.name} colorLight ${f.colorLight}: ${contrast(hex(f.colorLight), solid).toFixed(2)}`);
});

test('gold, good and bad text colours clear 4.5:1 on the solid panel', () => {
  const solid = hex(token('panel-bg-solid'));
  for (const name of ['gold', 'gold-bright', 'good', 'bad', 'warn']) assert.ok(contrast(hex(token(name)), solid) >= 4.5, `--${name}`);
});

const strip = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '');
const SHEETS = ['../app/app.css', ...['../styles/', '../styles/components/'].flatMap((dir) => readdirSync(new URL(dir, import.meta.url)).filter((f) => f.endsWith('.css')).map((f) => dir + f))];
/** Every rule of a stylesheet as [selector, declarations, media queries around it]; frames of an animation are left out. */
function rulesOf(text, media = []) {
  const out = [];
  for (let i = 0; i < text.length;) {
    const open = text.indexOf('{', i);
    if (open < 0) break;
    const head = text.slice(i, open).split(';').pop().trim().replace(/\s+/g, ' ');
    let end = open + 1;
    for (let depth = 1; depth; end += 1) depth += text[end] === '{' ? 1 : text[end] === '}' ? -1 : 0;
    const body = text.slice(open + 1, end - 1);
    if (/^@(media|supports)/.test(head)) out.push(...rulesOf(body, head.startsWith('@media') ? [...media, head.slice(6).trim()] : media));
    else if (!head.startsWith('@')) out.push([head, body, media]);
    i = end;
  }
  return out;
}
/** Does a phone of w x h answer to this media query? */
const answers = (query, w, h) => query.split(',').some((part) => part.split(' and ').every((c) => {
  const [, side, what, n] = c.match(/(max|min)-(width|height): (\d+)px/) || [];
  if (side) return side === 'max' ? (what === 'width' ? w : h) <= Number(n) : (what === 'width' ? w : h) >= Number(n);
  return /pointer: coarse|hover: none/.test(c);
}));
/** A CSS length in px at the usual text size, or null when a stylesheet alone does not tell (the parent's size, a container's). */
function lengthPx(expr, w, h, vars) {
  let s = expr;
  for (let k = 0; k < 9 && s.includes('var('); k += 1) s = s.replace(/var\((--[\w-]+)(?:,\s*([^()]*))?\)/g, (_, name, or) => `(${vars[name] ?? or ?? 'NaN'})`);
  if (/(\d)(em|cqw|%)|inherit/.test(s)) return null;
  s = s.replace(/([\d.]+)(px|rem|vw|vh)/g, (_, n, unit) => Number(n) * { px: 1, rem: 16, vw: w / 100, vh: h / 100 }[unit]).replace(/calc\(/g, '(').replace(/\b(min|max)\(/g, 'Math.$1(').replace(/clamp\(/g, 'CLAMP(');
  return new Function('CLAMP', `return ${s};`)((lo, x, hi) => Math.max(lo, Math.min(x, hi)));
}

test('phones keep a 12 px text floor, either way up and whatever the width; 44 px touch targets are a token', () => {
  assert.match(css, /@media \(max-width: 640px\)\s*\{\s*:root\s*\{[^}]*--fs-xs:\s*0\.8rem/);
  assert.equal(token('touch-target'), '44px');
  const SKIP = { // sizes that no words on such a screen have
    '.battle-ability-key': () => true, // the letter of a key: a phone has none (@media (hover: none) hides it)
    '.hud-btn': (w) => w < 720, // icons only
    '.hd-perf': () => true, // the developer's frame counter
  };
  const rules = SHEETS.flatMap((f) => rulesOf(strip(readFileSync(new URL(f, import.meta.url), 'utf8'))).map((r) => [...r, f.split('/').pop()]));
  const small = [];
  let read = 0;
  for (const [w, h] of [[280, 653], [320, 568], [344, 882], [360, 740], [430, 932], [600, 960], [540, 299], [592, 280], [740, 310], [844, 390]]) {
    const here = rules.filter(([, , media]) => media.every((m) => answers(m, w, h)));
    const vars = {};
    for (const root of [false, true]) for (const [selector, body] of here) if ((selector === ':root') === root) for (const [, name, value] of body.matchAll(/(--[\w-]+):\s*([^;]+)/g)) vars[name] = value.trim(); // (`.hud` has two of its own)
    for (const [selector, body, , file] of here) {
      for (const [, , size, short] of body.matchAll(/(^|[;\s])(?:font-size:\s*([^;]+)|font:\s*(?:\d+ )?([\d.]+(?:px|rem))[ /])/g)) {
        const px = lengthPx((size || short).replace('!important', '').trim(), w, h, vars);
        if (px == null || SKIP[selector]?.(w)) continue;
        read += 1;
        if (!(px >= 11.95)) small.push(`${file} ${selector}: ${(size || short).trim()} = ${px.toFixed(1)} px on ${w}x${h}`);
      }
    }
  }
  assert.ok(read > 3000, `the scan reads the stylesheets (${read} sizes)`);
  assert.deepEqual(small, []);
});

test('the outline of a power\'s name has room inside its box, which cuts off what is wider (17T), and that room moves nothing', () => {
  const body = rulesOf(strip(readFileSync(new URL('../styles/components/battlehud.css', import.meta.url), 'utf8'))).find(([selector, , media]) => selector === '.power-name' && !media.length)[1];
  const blur = Math.max(...[...body.match(/text-shadow:([^;]+)/)[1].matchAll(/0 0 (\d+)px/g)].map((m) => Number(m[1])));
  const [, high, wide] = body.match(/padding: (\d+)px (\d+)px/) || [];
  assert.ok(blur >= 3 && Number(wide) >= blur, `${wide} px at its sides for an outline of ${blur} px`);
  assert.ok(body.includes(`margin: -${high}px -${wide}px`) && /box-sizing: content-box/.test(body), 'the names stand where they stood, as wide as they were');
});

test('settings are whitelisted and clamped on load; an old explicit Reduce Motion counts as the player\'s own choice', () => {
  const d = defaultSettings();
  assert.deepEqual(sanitizeSettings(undefined), d);
  assert.deepEqual(sanitizeSettings('junk'), d);
  const s = sanitizeSettings({ sound: 'yes', musicVolume: 9, sfxVolume: -3, speed: 7, hints: false, evil: 1, reduceMotion: true });
  assert.equal(s.sound, true, 'a non-boolean falls back');
  assert.equal(s.musicVolume, 1, 'clamped to 1');
  assert.equal(s.sfxVolume, 0, 'clamped to 0');
  assert.equal(s.speed, 1, 'an unknown speed falls back');
  assert.equal(s.hints, false);
  assert.ok(!('evil' in s), 'unknown keys are dropped');
  assert.equal(s.reduceMotion, true);
  assert.equal(s.reduceMotionSet, true, 'an old save that stored it on keeps it: the OS never overrides it');
  assert.equal(sanitizeSettings({ speed: 0.5 }).speed, 0.5, 'the 0.5x assist speed is a real speed');
  assert.equal(sanitizeSettings({ musicVolume: NaN }).musicVolume, d.musicVolume);
});

// --- colour-blind-safe factions (DESIGN 7.5a) -----------------------------------------------------------------------------------------------------------
import { dist } from '../core/colorDistance.js';

test('every pair of faction colours is at least 15 CIEDE2000 apart under deuteranopia, protanopia and tritanopia, and clearly apart normally', () => {
  const rows = [];
  for (const kind of ['normal', 'deutan', 'protan', 'tritan']) {
    for (let i = 0; i < FACTIONS.length; i++) {
      for (let j = i + 1; j < FACTIONS.length; j++) {
        const d = dist(FACTIONS[i].color, FACTIONS[j].color, kind);
        rows.push(`${kind} ${FACTIONS[i].name} / ${FACTIONS[j].name}: ${d.toFixed(1)}`);
        assert.ok(d >= (kind === 'normal' ? 20 : 15), `${kind}: ${FACTIONS[i].name} and ${FACTIONS[j].name} are only ${d.toFixed(1)} apart`);
      }
    }
  }
  assert.equal(rows.length, (FACTIONS.length * (FACTIONS.length - 1)) / 2 * 4); // every faction pair, under 4 kinds of vision
});

test('every faction has its own emblem (colour is never the only cue), and the dark and light variants stay in the family', () => {
  assert.equal(new Set(FACTIONS.map((f) => f.emblem)).size, FACTIONS.length);
  for (const f of FACTIONS) {
    assert.ok(/^#[0-9a-f]{6}$/i.test(f.color) && /^#[0-9a-f]{6}$/i.test(f.colorDark) && /^#[0-9a-f]{6}$/i.test(f.colorLight), f.name);
    assert.ok(lum(hex(f.colorDark)) < lum(hex(f.color)) && lum(hex(f.color)) < lum(hex(f.colorLight)), `${f.name}: dark < colour < light`);
  }
});

// --- Reduce Motion (DESIGN 7.5a) ------------------------------------------------------------------------------------------------------------------------
test('with Reduce Motion no words stay unseen: base.css cuts every animation to an instant, so one that ends invisible would hide them for good (17T)', () => {
  const files = ['../app/app.css', ...['../styles/', '../styles/components/'].flatMap((dir) => readdirSync(new URL(dir, import.meta.url)).filter((f) => f.endsWith('.css')).map((f) => dir + f))];
  const all = files.map((f) => readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  const KEYFRAMES = /@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g;
  const gone = new Set();
  for (const [, name, frames] of all.matchAll(KEYFRAMES)) {
    const last = [...frames.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((f) => /(^|[\s,])(100%|to)([\s,]|$)/.test(f[1].trim())).map((f) => f[2]).join(';');
    if (/opacity:\s*0(?![.\d])|visibility:\s*hidden|scale\(0\)/.test(last)) gone.add(name);
  }
  for (const known of ['champion-banner', 'ability-banner', 'coin-burst-fly']) assert.ok(gone.has(known), `the scan reads the stylesheets: ${known}`);
  const EFFECT = /\.(duo-part-left|duo-part-right|duo-flash|crown-ring|crown-spark|coin-burst-piece|hud-gold-block\.is-flashing::before)$/; // sparks, rings and flashes: no words in them
  const rules = [...all.replace(KEYFRAMES, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, selectors, body]) => selectors.split(',').map((s) => [s.trim().replace(/\s+/g, ' '), body]));
  const uses = rules.filter(([, body]) => [...body.matchAll(/animation(?:-name)?:\s*([^;]+)/g)].some(([, value]) => value.split(/[\s,]+/).some((word) => gone.has(word))));
  const words = uses.map(([selector]) => selector).filter((selector) => !EFFECT.test(selector));
  assert.ok(words.includes('.battle-champion-banner.is-in') && words.includes('.battle-ability-banner.is-in'), words.join(' | '));
  const unseen = words.filter((selector) => !rules.some(([s, body]) => s === `html.reduce-motion ${selector}` && /animation:\s*none/.test(body)));
  assert.deepEqual(unseen, []);
});
