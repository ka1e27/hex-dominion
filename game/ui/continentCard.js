// "The continent is yours" (PLAN-PHASE24 24G): the card after the last region has fallen. Browser only; its words come from app/continent.js.
import { h, setText } from './dom.js';
import { icon } from './icons.js';
import { createModal } from './modal.js';

/**
 * @typedef {Object} ContinentWatch "Watch your conquest"
 * @property {string} label
 * @property {string} busyLabel  while it loads
 * @property {string} failed     said in the card when it could not be loaded
 * @property {() => Promise<boolean>} load
 * @property {() => void} play
 */

/**
 * @param {{ lines: string[], onFound: () => void, watch?: ContinentWatch|null, onStay?: () => void }} data `watch`: null where there is no story to play
 * @returns {{ el: HTMLElement, destroy: () => void }}
 */
export function showContinentCard({ lines, onFound, watch, onStay }) {
  const close = (then) => () => { modal.destroy(); then?.(); };
  const statusEl = h('p.keepsake-status', { role: 'status', 'aria-live': 'polite', 'data-kind': 'warning', hidden: true }, '');
  let busy = false;
  /** The card stays until the story is there to play: closed before, it left the map free for a battle, and the story then played over it. */
  async function watchNow({ currentTarget: button }) {
    if (busy) return;
    const say = (on) => { busy = on; setText(button, on ? watch.busyLabel : watch.label); button.setAttribute('aria-busy', String(on)); button.setAttribute('aria-disabled', String(on)); };
    statusEl.hidden = true;
    say(true);
    const loaded = await watch.load();
    if (!modal.el.isConnected) return; // closed meanwhile
    if (loaded) { close(watch.play)(); return; }
    say(false);
    statusEl.textContent = watch.failed;
    statusEl.hidden = false;
  }
  const modal = createModal({
    byItself: true,
    title: 'The continent is yours',
    body: h('div.continent-card', {}, h('span.continent-crown', { 'aria-hidden': 'true' }, icon('crown', 54)), ...lines.map((line) => h('p', {}, line)), statusEl),
    actions: [
      { label: 'Stay a while', variant: 'secondary', onClick: close(onStay) },
      ...(watch ? [{ label: watch.label, variant: 'secondary', onClick: watchNow }] : []),
      { label: 'Found a Dynasty', variant: 'primary', onClick: close(onFound) },
    ],
  }, { onDismiss: close(onStay) });
  modal.el.classList.add('is-continent');
  document.body.appendChild(modal.el);
  return modal;
}
