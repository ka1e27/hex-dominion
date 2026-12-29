// The "Save the map" button (DESIGN §5.9): one full-width secondary button that turns the finished realm into a Tapestry PNG. "Watch your conquest" beside it is
// the same button with another icon and name (`glyph`, `name`): busy while its module loads.
// Used twice, so it is one component: at the foot of the Chronicle in the Realm panel, and in the Found a Dynasty
// confirmation (the last chance to keep a picture of the old continent). Browser only; no game-logic imports: the words
// arrive from the scene (`saveText(...)` in game/meta/keepsake.js, from config), the work is done by the callback.
//
//   const save = createSaveMapButton({ onSave: () => worldScene.onSaveMap() });
//   realmBody.append(save.el);
//   save.update({ label: saveText('button'), busyLabel: saveText('busy'), busy: false });
//
// Built once and patched in place: a refresh between pointerdown and pointerup never recreates the button, so a tap is never
// swallowed. While `busy` it is aria-disabled and shows `busyLabel`; a second press cannot start a second render. Not `disabled`: that takes the focus off it,
// and who pressed it with a key was left nowhere in the panel.
import { h, setText } from './dom.js';
import { icon } from './icons.js';
import { pressSafeTimeout } from './press.js';

/**
 * @param {{ onSave?: () => void, variant?: 'primary'|'secondary', glyph?: string, name?: string }} [callbacks]
 */
export function createSaveMapButton({ onSave, variant = 'secondary', glyph = 'map', name = 'save' } = {}) {
  let busy = false;
  const labelEl = h('span.keepsake-save-label', {}, 'Save the map');
  const el = h(`button.btn.btn-${variant}.btn-block.keepsake-${name}`, {
    type: 'button',
    onClick: () => { if (busy) return; setStatus(''); onSave?.(); }, // (what the last press said is over)
  }, icon(glyph, 16), labelEl);

  // The result of a save is said beside the button that was pressed (it lives in a dialog: a toast would sit over it). The caller mounts `statusEl` after `el`.
  const statusEl = h(`p.keepsake-status.keepsake-${name}-status`, { role: 'status', 'aria-live': 'polite' }, '');
  let keepStatus = () => {}; // calls off the line's going away
  function setStatus(message, kind = 'success') {
    keepStatus();
    statusEl.textContent = message || '';
    statusEl.dataset.kind = kind;
    statusEl.hidden = !message;
    if (message) keepStatus = pressSafeTimeout(() => { statusEl.textContent = ''; statusEl.hidden = true; }, 6000); // what is under it moves up
  }
  statusEl.hidden = true;

  /** @param {{ label?: string, busyLabel?: string, busy?: boolean }} data */
  function update(data) {
    if (!data) return;
    if (data.busy != null) busy = !!data.busy;
    const text = busy ? (data.busyLabel ?? labelEl.textContent) : (data.label ?? labelEl.textContent);
    setText(labelEl, text);
    for (const name of ['aria-busy', 'aria-disabled']) if (el.getAttribute(name) !== String(busy)) el.setAttribute(name, String(busy));
  }

  function destroy() {
    el.replaceChildren();
  }

  return { el, statusEl, setStatus, update, destroy, get busy() { return busy; } };
}
