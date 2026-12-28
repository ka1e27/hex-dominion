// What is written on the map, as it stands on the screen: a canvas has no words a check could ask for. WORDS_INIT (a page's init script) makes a note of every fillText,
// and follows a picture made in advance (render/spriteCache.js bakes the still ones) to the place and the size it is drawn at. `wordsOf(page)` gives one frame's words.
// Used by tools/numbersChecks.mjs.

/** In the page, before anything of the game's runs. */
export const WORDS_INIT = `(() => {
  const baked = new WeakMap(); // a canvas that is not on the page -> the words drawn on it, in its own pixels
  const at = (m, x, y) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];
  const note = (ctx, w) => {
    if (ctx.canvas.id === 'world') { if (window.__words) window.__words.push(w); return; }
    if (!baked.has(ctx.canvas)) baked.set(ctx.canvas, []);
    baked.get(ctx.canvas).push(w);
  };
  for (const P of [window.CanvasRenderingContext2D, window.OffscreenCanvasRenderingContext2D].filter(Boolean).map((C) => C.prototype)) {
    const { fillText, drawImage } = P;
    P.fillText = function (text, x, y, ...rest) {
      const m = this.getTransform();
      const k = Math.hypot(m.a, m.b);
      const w = this.measureText(text).width;
      const left = x - (this.textAlign === 'center' ? w / 2 : this.textAlign === 'right' || this.textAlign === 'end' ? w : 0);
      const px = parseFloat(this.font.match(/([\\d.]+)px/)[1]);
      const mid = y + (this.textBaseline === 'middle' ? 0 : this.textBaseline === 'top' ? px / 2 : -px * 0.35);
      const [cx, cy] = at(m, left + w / 2, mid);
      if (this.globalAlpha > 0.05) note(this, { text: String(text), x: cx, y: cy, w: w * k, px: px * k });
      return fillText.call(this, text, x, y, ...rest);
    };
    P.drawImage = function (img, ...a) {
      const words = baked.get(img);
      if (words && (a.length === 2 || a.length === 4)) {
        const [dx, dy, dw = img.width, dh = img.height] = a;
        const m = this.getTransform();
        const k = Math.hypot(m.a, m.b);
        for (const o of words) {
          const [x, y] = at(m, dx + (o.x * dw) / img.width, dy + (o.y * dh) / img.height);
          note(this, { text: o.text, x, y, w: (o.w * dw * k) / img.width, px: (o.px * dh * k) / img.height });
        }
      }
      return drawImage.call(this, img, ...a);
    };
  }
})();`;

/** In the page: the words of one whole frame, in CSS px: [{text, x, y (its middle), w, px (the size of its letters)}]. */
const FRAME = async () => {
  const frame = () => new Promise((r) => requestAnimationFrame(r));
  for (let i = 0; i < 20; i++) {
    await frame();
    window.__words = [];
    await frame();
    const words = window.__words;
    window.__words = null;
    const canvas = document.querySelector('#world');
    const k = canvas.width / canvas.getBoundingClientRect().width;
    if (words.length) return words.map((w) => ({ text: w.text, x: w.x / k, y: w.y / k, w: w.w / k, px: w.px / k }));
  }
  return [];
};
export const wordsOf = (page) => page.eval(FRAME);
