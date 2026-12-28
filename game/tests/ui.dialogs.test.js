// The dialog manager's rules that need no page (ui/dialogs.js); the rest is tried with real keys and presses: tools/dialogChecks.mjs, tools/controlsChecks.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isTab } from '../ui/dialogs.js';

test('Tab is known by its place too: with Shift held, Safari\'s engine on Linux calls it "Unidentified" (PLAN-PHASE18 18R)', () => {
  assert.equal(isTab({ key: 'Tab', code: 'Tab' }), true);
  assert.equal(isTab({ key: 'Unidentified', code: 'Tab', shiftKey: true }), true);
  assert.equal(isTab({ key: 'Tab', code: '' }), true, 'a phone\'s keyboard names no place');
  assert.equal(isTab({ key: 'Unidentified', code: 'KeyT' }), false);
  assert.equal(isTab({ key: 't', code: 'KeyT' }), false);
});
