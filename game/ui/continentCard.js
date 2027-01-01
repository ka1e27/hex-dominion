// "The continent is yours" (PLAN-PHASE24 24G): the card after the last region has fallen. Browser only; its words come from app/continent.js.
import { h } from './dom.js';
import { icon } from './icons.js';
import { createModal } from './modal.js';

/**
 * @param {{ lines: string[], onFound: () => void, onWatch?: (() => void)|null, onStay?: () => void }} data `onWatch`: null where there is no story to play
 * @returns {{ el: HTMLElement, destroy: () => void }}
 */
export function showContinentCard({ lines, onFound, onWatch, onStay }) {
  const close = (then) => () => { modal.destroy(); then?.(); };
  const modal = createModal({
    byItself: true,
    title: 'The continent is yours',
    body: h('div.continent-card', {}, h('span.continent-crown', { 'aria-hidden': 'true' }, icon('crown', 54)), ...lines.map((line) => h('p', {}, line))),
    actions: [
      { label: 'Stay a while', variant: 'secondary', onClick: close(onStay) },
      ...(onWatch ? [{ label: 'Watch your conquest', variant: 'secondary', onClick: close(onWatch) }] : []),
      { label: 'Found a Dynasty', variant: 'primary', onClick: close(onFound) },
    ],
  }, { onDismiss: close(onStay) });
  modal.el.classList.add('is-continent');
  document.body.appendChild(modal.el);
  return modal;
}
