// How far words stand out from what is behind them, measured on the pixels (docs/DESIGN.md 7.5a: 4.5 to 1 over real map backdrops, 3 to 1 for big letters).
// Two pictures of the page, one with its words and one without them: the colour of each line against the pixels under and right beside its letters, a shadow or an outline
// of the letters included. Computed colours cannot tell this: a veil, a ground of 70 % and the map behind both have no colour of their own.
// Where something is faded as a whole (a greyed button), a third picture without the fading tells what the letters stood on before both were faded.

/** In the page: every visible line of words under `rootSel`: its colour, how much of it is left (`alpha` its own, `fade` every `opacity` above it), its size and its place. */
const wordLines = async (rootSel) => {
  // What is on its way in or out is waited for, a second at most: a notice that was read as it came up had letters of 1 to 1 (Safari's engine, PLAN-PHASE17 17W).
  const fading = () => [...document.querySelectorAll(rootSel)].flatMap((e) => e.getAnimations({ subtree: true })).filter((a) => a.transitionProperty === 'opacity' && a.playState === 'running');
  for (let on = fading(), end = performance.now() + 1000; on.length && performance.now() < end; on = fading()) await Promise.race([Promise.allSettled(on.map((a) => a.finished)), new Promise((r) => setTimeout(r, 1000))]);
  const out = [];
  for (const root of document.querySelectorAll(rootSel)) {
    if (!root.getClientRects().length) continue;
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const el = n.parentElement;
      const text = n.textContent.replace(/\s+/g, ' ').trim();
      if (!text || !el || !el.getClientRects().length || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const s = getComputedStyle(el);
      if (s.webkitBackgroundClip === 'text') continue; // (letters cut out of a picture: they have no colour)
      const c = (s.webkitTextFillColor || s.color).match(/[\d.]+/g).map(Number);
      const rgb = /^color\(/.test(s.webkitTextFillColor || s.color) ? c.slice(0, 3).map((x) => x * 255) : c.slice(0, 3);
      const alpha = c.length > 3 ? c[3] : 1;
      let fade = 1;
      let clip = { l: 0, t: 0, r: innerWidth, b: innerHeight };
      for (let e = el; e; e = e.parentElement) {
        const es = getComputedStyle(e);
        if (Number(es.opacity) < 1) { fade *= Number(es.opacity); e.dataset.faded = ''; }
        if (es.overflowX !== 'visible' || es.overflowY !== 'visible') { const r = e.getBoundingClientRect(); clip = { l: Math.max(clip.l, r.left), t: Math.max(clip.t, r.top), r: Math.min(clip.r, r.right), b: Math.min(clip.b, r.bottom) }; }
      }
      const range = document.createRange();
      range.selectNodeContents(n);
      const rects = [...range.getClientRects()].map((r) => [Math.max(r.left, clip.l), Math.max(r.top, clip.t), Math.min(r.right, clip.r), Math.min(r.bottom, clip.b)]).filter((r) => r[2] - r[0] >= 2 && r[3] - r[1] >= 4)
        .filter((r) => { const hit = document.elementFromPoint((r[0] + r[2]) / 2, (r[1] + r[3]) / 2); return !hit || hit === el || hit.contains(el) || el.contains(hit) || s.pointerEvents === 'none'; }); // (what lies under something else is not read)
      if (!rects.length) continue;
      const px = parseFloat(s.fontSize);
      out.push({ text: text.slice(0, 48), where: `${el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className ? `.${el.className.trim().split(/\s+/).join('.')}` : ''}`, rgb, alpha, fade, px, big: px >= 24 || (px >= 18.66 && Number(s.fontWeight) >= 700), off: !!el.closest('[aria-disabled="true"], :disabled, .is-locked, .is-holy, .is-used'), outline: / 0px 0px [1-9]/.test(s.textShadow), rects });
    }
  }
  return out;
};

/** In the page: the two pictures (base64 PNG) and the lines in, each line's contrast out: `low`, which a tenth of the pixels at its letters do not reach, `mid`, and the `under` share below what it needs. */
const measure = async (withWords, without, unfaded, lines) => {
  const pixels = async (b64) => {
    const bmp = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'image/png' }));
    const ctx = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bmp, 0, 0);
    return ctx.getImageData(0, 0, bmp.width, bmp.height);
  };
  const [a, b, full] = await Promise.all([pixels(withWords), pixels(without), unfaded ? pixels(unfaded) : null]);
  const k = a.width / innerWidth;
  const lin = new Float64Array(256).map((_, i) => (i / 255 <= 0.03928 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
  const lum = (r, g, bl) => 0.2126 * lin[r | 0] + 0.7152 * lin[g | 0] + 0.0722 * lin[bl | 0];
  return lines.map((l) => {
    const found = [];
    const on = l.fade < 1 && full ? full.data : b.data;
    const ink = (i, c) => b.data[i + c] + l.fade * l.alpha * (l.rgb[c] - on[i + c]); // the colour a whole pixel of a letter has here
    for (const [x0, y0, x1, y1] of l.rects) {
      const [L, T, R, B] = [Math.floor(x0 * k), Math.floor(y0 * k), Math.min(a.width, Math.ceil(x1 * k)), Math.min(a.height, Math.ceil(y1 * k))];
      const w = R - L;
      const letter = new Uint8Array(Math.max(0, w * (B - T)));
      for (let y = T; y < B; y += 1) for (let x = L; x < R; x += 1) {
        const i = (y * a.width + x) * 4;
        let dot = 0; let len = 0;
        for (let c = 0; c < 3; c += 1) { const to = ink(i, c) - b.data[i + c]; dot += to * (a.data[i + c] - b.data[i + c]); len += to * to; }
        if (len < 300 || dot > 0.35 * len) letter[(y - T) * w + x - L] = 1; // (a letter as good as invisible: every pixel of its place counts)
      }
      for (let y = T; y < B; y += 1) for (let x = L; x < R; x += 1) {
        let near = false;
        for (let dy = -1; dy <= 1 && !near; dy += 1) for (let dx = -1; dx <= 1 && !near; dx += 1) { const [yy, xx] = [y - T + dy, x - L + dx]; near = yy >= 0 && yy < B - T && xx >= 0 && xx < w && letter[yy * w + xx] === 1; }
        if (!near) continue;
        const i = (y * a.width + x) * 4;
        const [p, q] = [lum(...[0, 1, 2].map((c) => Math.min(255, Math.max(0, ink(i, c))))), lum(b.data[i], b.data[i + 1], b.data[i + 2])];
        found.push((Math.max(p, q) + 0.05) / (Math.min(p, q) + 0.05));
      }
    }
    found.sort((x, y) => x - y);
    const need = l.big ? 3 : 4.5;
    return { text: l.text, where: l.where, px: Math.round(l.px * 10) / 10, need, off: l.off, outline: l.outline, low: Math.round((found[Math.floor(found.length / 10)] ?? 99) * 10) / 10, mid: Math.round((found[found.length >> 1] ?? 99) * 10) / 10, under: found.length ? found.filter((c) => c < need).length / found.length : 0 };
  });
};

/**
 * Measures every line of words under `rootSel` of an open page (`page.eval` and `page.send`, tools/cdp.js). What is too weak is read once more, until two readings
 * agree: a notice that left while the pictures were taken was on the first of them only, and its letters had 1 to 1 (Safari's engine, PLAN-PHASE17 17AK).
 */
export async function wordContrast(page, rootSel) {
  for (let last = [], go = 1; ; go += 1) {
    const lines = await readContrast(page, rootSel);
    const weak = lines.filter((l) => weakWords([l]).length).map((l) => `${l.where} ${l.text}`);
    if (go === 4 || weak.every((l) => last.includes(l))) return lines;
    last = weak;
    await new Promise((r) => setTimeout(r, 400));
  }
}

async function readContrast(page, rootSel) {
  const lines = await page.eval(wordLines, rootSel);
  if (!lines.length) return [];
  const picture = async () => (await page.send('Page.captureScreenshot', { format: 'png' })).data;
  const style = (css) => page.eval((text) => {
    const e = document.getElementById('word-contrast') || document.head.appendChild(Object.assign(document.createElement('style'), { id: 'word-contrast' }));
    e.textContent = text;
    return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))));
  }, css);
  const NO_WORDS = '*, *::before, *::after { color: transparent !important; -webkit-text-fill-color: transparent !important; -webkit-text-stroke-color: transparent !important; transition: none !important; }';
  // What pulses stands still while the pictures are taken: at two moments of a ready power's golden glow its name was read as 4.4 to 1, and has 5.4 to 6.1 at any one of them (PLAN-PHASE17 17AF).
  await page.eval(() => { window.__held = document.getAnimations().filter((a) => a.animationName && a.playState === 'running'); for (const a of window.__held) a.pause(); });
  const withWords = await picture();
  await style(NO_WORDS);
  const without = await picture();
  let unfaded = null;
  if (lines.some((l) => l.fade < 1)) { await style(`${NO_WORDS} [data-faded] { opacity: 1 !important; }`); unfaded = await picture(); }
  await page.eval(() => {
    document.getElementById('word-contrast').remove();
    for (const e of document.querySelectorAll('[data-faded]')) delete e.dataset.faded;
    for (const a of window.__held) if (a.playState === 'paused') a.play();
    delete window.__held;
  });
  return page.eval(measure, withWords, without, unfaded, lines);
}

/** The lines that are hard to read, in words: a tenth of the pixels at their letters is under what they need (`low`), or half of them (`mid`) where the letters have an outline, which is soft at its rim. What is greyed is read at 3 to 1. */
export const weakWords = (lines) => lines.map((l) => ({ ...l, is: l.outline ? l.mid : l.low })).filter((l) => l.is < (l.off ? 3 : l.need)).map((l) => `"${l.text}" ${l.is} to 1 (${l.where})`);

/** Runs `fn` with snow in the place of the map: the lightest ground that words can come to stand on. */
export async function overSnow(page, fn) {
  await page.eval(() => {
    document.head.appendChild(Object.assign(document.createElement('style'), { id: 'all-snow', textContent: '#world { visibility: hidden !important; } html, body { background: rgb(240, 240, 235) !important; }' }));
    return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))));
  });
  try { return await fn(); } finally { await page.eval(() => document.getElementById('all-snow').remove()); }
}
