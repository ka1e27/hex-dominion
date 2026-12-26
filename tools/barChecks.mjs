// The gold bar at every width (docs/PLAN-PHASE17.md 17T), run by tools/check.mjs (`--only=goldbar`). Its five buttons (Generals, War Council, Regions, Realm, Settings)
// are the way to every panel, and the numbers beside them grow for months: from Dynasty II on, on phones of 421 to 480 px, the stars and a long income pushed Settings
// out of the bar and the other buttons aside. Every other section plays the first hours on five screens; here the real bar is given the numbers of a whole life, on the
// widths between and around those screens, at each text size.
import { makeOpen } from './robustChecks.mjs';

/** [width, height]: folded and small phones, every bound the stylesheets have and the pixel before it, phones held sideways, tablets, small windows. */
const SCREENS = [[280, 653], [300, 640], [320, 568], [344, 882], [359, 740], [360, 740], [375, 667], [380, 740], [381, 740], [390, 844], [412, 915], [430, 932], [480, 854], [520, 854], [521, 854], [540, 720],
  [600, 960], [640, 900], [641, 900], [719, 900], [720, 900], [768, 1024], [820, 1180], [960, 700], [961, 700], [1024, 768], [1280, 720], [592, 280], [667, 331], [740, 310], [844, 340]];
const SIZES = ['normal', 'large', 'larger'];
/** Gold, gold a second, Renown (0: not shown yet), the dynasty's stars: a new realm, a rich one, and as far as a player gets (campaigns earn a median of 121 Renown each). */
const LIFE = [[90, 1.2, 0, 0], [98765432, 7.9, 8, 3], [98765432, 123, 45, 3], [98765432, 22600, 250, 28], [98765432, 1234567, 2500, 128]];
const USUAL = 3; // the first three of them: a realm's first weeks

/** In the page: the real bar with these numbers, measured before its next update. */
const measure = (life, usual) => {
  const { hud } = window.__hd.services.ui;
  const q = (s) => document.querySelector(`.hud ${s}`);
  const shown = (e) => !!e && e.getClientRects().length > 0;
  const words = (e) => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); };
  const letters = (e) => parseFloat(getComputedStyle(e).fontSize);
  /** Their size as the stylesheet wants it, where there is room. */
  const full = (name) => { const i = document.createElement('i'); i.style.fontSize = `var(${name})`; document.querySelector('.hud').appendChild(i); const px = letters(i); i.remove(); return px; };
  const faults = { buttons: [], numbers: [] };
  let first = null; // where the buttons stand with the first numbers
  let moved = 0;
  let end = 0;
  let small = 99;
  let share = 1; // the smallest part of its full size that a number is set in, with the usual numbers
  for (const [i, [gold, incomePerSec, renown, dynastyStars]] of life.entries()) {
    hud.update({ gold, incomePerSec, renown, showRenown: renown > 0, dynastyStars, quiet: true });
    const as = `${q('.hud-gold-value').textContent} gold, ${q('.hud-income').textContent}, ${renown} Renown, ${dynastyStars} stars`;
    const bar = document.querySelector('.hud').getBoundingClientRect();
    const buttons = [...document.querySelectorAll('.hud-actions > *')].filter(shown);
    const boxes = buttons.map((b) => b.getBoundingClientRect());
    if (buttons.length !== 5) faults.buttons.push(`${buttons.length} buttons`);
    boxes.forEach((r, k) => {
      const name = buttons[k].getAttribute('aria-label');
      if (r.right > bar.right - 3 || r.left < bar.left + 3 || r.right > innerWidth || r.top < bar.top || r.bottom > bar.bottom) faults.buttons.push(`${name} out of the bar by ${Math.round(r.right - bar.right)} px (${as})`);
      if (r.width < 43.5 || (matchMedia('(pointer: coarse)').matches && r.height < 43.5)) faults.buttons.push(`${name} is ${Math.round(r.width)}x${Math.round(r.height)} px`);
      if (k && r.left < boxes[k - 1].right + 1.5) faults.buttons.push(`${name} touches the button beside it`);
      const word = buttons[k].querySelector('.hud-btn-label');
      if (shown(word)) {
        const w = words(word);
        if (w.right > r.right - 4 || w.left < r.left + 4) faults.buttons.push(`"${word.textContent}" is cut (${as})`);
        small = Math.min(small, letters(word));
      }
    });
    if (q('.hud-gold-value').textContent !== q('.hud-gold-text > .visually-hidden').textContent.split(' ')[0]) faults.numbers.push(`the gold is still on its way (${as}): this measures nothing`);
    const numbers = [['the gold', q('.hud-gold-value')], ['the income', q('.hud-income')], ['the Renown', q('.hud-renown-value')]].filter(([, e]) => shown(e)).map(([n, e]) => ({ n, e, r: words(e) }));
    const chip = q('.hud-stars');
    const stars = shown(chip) ? chip.getBoundingClientRect() : null;
    for (const { n, e, r } of numbers) {
      if (r.left < bar.left || r.right > bar.right || r.bottom > bar.bottom + 1 || r.top < bar.top - 1) faults.numbers.push(`${n} out of the bar (${as})`);
      for (const [what, b] of [...boxes.map((b, k) => [buttons[k].getAttribute('aria-label'), b]), ...(stars ? [['the stars', stars]] : [])]) {
        if (Math.min(r.right, b.right) - Math.max(r.left, b.left) > -1 && Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 0) faults.numbers.push(`${n} runs into ${what} (${as})`);
      }
      small = Math.min(small, letters(e));
    }
    if (i < usual) share = Math.min(share, letters(q('.hud-gold-value')) / full('--hud-gold') / 0.75, letters(q('.hud-income')) / full('--fs-xs')); // (the gold may be a quarter smaller: it is the largest by far)
    const [coin, gold1] = [q('.hud-gold-icon svg'), q('.hud-gold-value')].map((e) => e.getBoundingClientRect());
    if (coin.height > gold1.height + 1.5) faults.numbers.push(`the coin is ${(coin.height - gold1.height).toFixed(1)} px higher than the gold's line`);
    if (gold > 1e6 && gold1.width > numbers[0].r.width + 12) faults.numbers.push(`a big gain would throw the gold aside: it grows about the middle of ${Math.round(gold1.width)} px, its letters have ${Math.round(numbers[0].r.width)}`);
    if (stars && boxes.some((b) => b.left < stars.right + 2 && b.top < stars.bottom && b.bottom > stars.top)) faults.numbers.push(`the stars run into the buttons (${as})`);
    const [income, laurel] = [numbers.find((x) => x.n === 'the income'), numbers.find((x) => x.n === 'the Renown')];
    if (laurel) {
      const lower = (laurel.r.top + laurel.r.bottom - income.r.top - income.r.bottom) / 2;
      if (Math.abs(lower) > 0.75) faults.numbers.push(`the Renown stands ${lower.toFixed(1)} px below the income's line`);
      if (laurel.r.left < income.r.right + 3) faults.numbers.push(`the Renown runs into the income (${as})`);
    }
    first = first || boxes;
    moved = Math.max(moved, ...boxes.map((r, k) => Math.max(Math.abs(r.left - first[k].left), Math.abs(r.right - first[k].right), Math.abs(r.top - first[k].top))));
    end = Math.max(end, bar.bottom);
  }
  return { ...faults, moved, end, small, share, rows: document.querySelector('.hud-actions').getBoundingClientRect().top >= document.querySelector('.hud-gold-block').getBoundingClientRect().bottom - 1 ? 2 : 1 };
};

export async function barChecks({ launch, BASE, ok, sleep, allErrors }) {
  console.log(`\n== the gold bar: ${SCREENS.length} screens from 280 to 1280 px, ${SIZES.length} text sizes, the numbers of a whole life ==`);
  const t = await makeOpen(launch, sleep)(`${BASE}/index.html?dev=1&seed=7`, { width: 390, height: 844, mobile: true });
  const tag = (s) => `gold bar: ${s}`;
  try {
    ok(await t.atTitle() && await t.clickText('button', 'New Realm') && await t.waitFor(() => window.__hd.scene === 'world', 40000), tag('the world is up'));
    await t.page.eval(() => { const hd = window.__hd; hd.hideDev(true); hd.state.settings.hints = false; hd.state.settings.leaderVoices = false; hd.state.settings.reduceMotion = true; document.documentElement.classList.add('reduce-motion'); }); // (the numbers do not roll)
    await sleep(600);
    for (const [width, height] of SCREENS) {
      await t.page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true });
      const all = [];
      for (const size of SIZES) {
        await t.page.eval((s) => window.__hd.setOption('textSize', s), size);
        await sleep(60);
        all.push([size, await t.page.eval(measure, LIFE, USUAL)]);
      }
      const say = (key) => all.filter(([, m]) => m[key].length).map(([size, m]) => `; ${size} text: ${[...new Set(m[key])].slice(0, 3).join(' | ')}`).join('');
      const where = `${width}x${height}`;
      ok(!say('buttons'), tag(`${where}: the five buttons are whole, in the bar and at least 44 px wide, whatever the numbers and the text size${say('buttons')}`));
      ok(!say('numbers'), tag(`${where}: the numbers stand clear of the buttons and of each other, the Renown on the income's line${say('numbers')}`));
      const moved = Math.max(...all.map(([, m]) => m.moved));
      ok(moved <= 0.5, tag(`${where}: the buttons stay where they are as the numbers grow${moved > 0.5 ? ` (they move by ${moved.toFixed(1)} px)` : ''}`));
      const share = Math.min(...all.map(([, m]) => m.share));
      ok(share >= 0.99, tag(`${where}: the usual numbers have their full size, or near it${share >= 0.99 ? '' : ` (${Math.round(share * 100)} % of what they should have)`}`));
      const [small, end, rows] = [Math.min(...all.map(([, m]) => m.small)), Math.max(...all.map(([, m]) => m.end)), all.map(([, m]) => m.rows)];
      const most = width < 360 ? 104 : height <= 480 ? 69 : width <= 640 ? 84 : 96; // where the panels start (--low-hud on a low screen); above 640 px they do not start under it
      ok(small >= 11.95 && end <= most && rows.every((n) => n === (width < 360 ? 2 : 1)), tag(`${where}: its smallest letters have ${small.toFixed(1)} px, its ${width < 360 ? 'two rows' : 'one row'} end ${Math.round(end)} px down (at least 12, at most ${most}${rows.some((n) => n !== rows[0]) ? `; rows: ${rows.join(', ')}` : ''})`));
    }
    const errs = t.unexpected();
    ok(errs.length === 0, tag(`no console errors${errs.length ? `: ${errs.slice(0, 2).join(' | ')}` : ''}`));
    allErrors.push(...errs.map((e) => `[gold bar] ${e}`));
  } catch (e) {
    ok(false, tag(`unexpected error: ${e && e.stack}`));
  } finally { await t.page.close(); }
}
