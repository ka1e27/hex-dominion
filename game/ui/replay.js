// The controls of "Watch your conquest" (DESIGN §5.9): a dialog without a card, over the bare map that scenes/replay.js draws. The Year, what happened and
// how much is held; play and pause, a bar to look at any moment, close. Browser only; no game rules: the words come from meta/timeline.js.
import { h, setText } from './dom.js';
import { icon } from './icons.js';
import { watchDialog } from './dialogs.js';

/**
 * @param {{ onToggle: (byPicture?: boolean) => void, onSeek: (index: number, done: boolean) => void, onClose: () => void }} callbacks
 */
export function createReplayControls({ onToggle, onSeek, onClose }) {
  const titleEl = h('h2.replay-title', {}, '');
  const closeBtn = h('button.btn-icon.replay-close', { type: 'button', 'aria-label': 'Close', onClick: () => onClose() }, icon('close', 16));
  const yearEl = h('span.replay-year', {}, '');
  const textEl = h('p.replay-text', {}, '');
  const countEl = h('span.replay-count.nums', {}, '');
  const playBtn = h('button.btn-icon.replay-play', { type: 'button', 'aria-label': 'Pause', onClick: () => onToggle() }, h('span.replay-play-icon', {}, icon('play', 18)), h('span.replay-pause-icon', {}, icon('pause', 18)));
  const bar = h('input.settings-slider.replay-bar', { type: 'range', min: 0, max: 1, step: 1, value: 0, 'aria-label': 'Moment',
    onInput: (e) => onSeek(Number(e.target.value), false), onChange: (e) => onSeek(Number(e.target.value), true) });
  const statusEl = h('p.visually-hidden', { role: 'status', 'aria-live': 'polite' }, ''); // read out when it stands still, not at every region
  const panel = h('div.replay-panel.glass-panel', {},
    h('div.replay-line', {}, yearEl, countEl), textEl,
    h('div.replay-controls', {}, playBtn, bar));
  const head = h('div.replay-head', {}, titleEl, closeBtn);
  // the picture itself is pressed to hold it and to go on, as in every player of films
  const veil = h('div.replay-veil', { 'aria-hidden': 'true', onClick: () => onToggle(true) });
  const el = h('div.replay', {}, veil, head, panel, statusEl);
  el.hidden = true;
  watchDialog(el, { titleEl, onEscape: () => onClose(), initialFocus: () => playBtn });

  /**
   * @param {{ title: string, steps: number, index: number, year: string, text: string, count: string, playing: boolean, done: boolean }} d
   */
  function update(d) {
    setText(titleEl, d.title);
    setText(yearEl, d.year);
    setText(textEl, d.text);
    setText(countEl, d.count);
    bar.max = String(Math.max(1, d.steps - 1));
    if (bar.value !== String(d.index)) bar.value = String(d.index);
    bar.setAttribute('aria-valuetext', `${d.year}: ${d.text}`);
    playBtn.classList.toggle('is-playing', d.playing);
    playBtn.setAttribute('aria-label', d.playing ? 'Pause' : d.done ? 'Watch again' : 'Play');
    const said = d.playing ? '' : `${d.year}: ${d.text}. ${d.count}.`;
    setText(statusEl, said);
  }

  /** What the map keeps of the screen: between the title and the panel. */
  function room() {
    return { top: head.getBoundingClientRect().bottom, bottom: panel.getBoundingClientRect().top };
  }

  return { el, update, room };
}
