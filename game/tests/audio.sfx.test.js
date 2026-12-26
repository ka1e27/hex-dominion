// The sound effects' own context (game/audio/sfx.js): what a press does to it, whatever state the browser has put it in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSfx } from '../audio/sfx.js';

/** As much of an AudioContext as unlock() touches. It starts silent, as in a browser, and counts how often it is asked to go on. */
class FakeContext {
  constructor() { this.state = 'suspended'; this.asked = 0; this.currentTime = 0; this.sampleRate = 8000; this.destination = {}; FakeContext.last = this; }

  resume() { this.asked += 1; this.state = 'running'; return Promise.resolve(); }

  createGain() { return { gain: { value: 1 }, connect() {} }; }

  createDynamicsCompressor() { const p = () => ({ value: 0 }); return { threshold: p(), knee: p(), ratio: p(), attack: p(), release: p(), connect() {} }; }

  createBuffer(channels, length) { return { getChannelData: () => new Float32Array(length) }; }
}

test('a press brings the sound back whenever the browser has taken it away: at the start, and after a call or a locked screen (PLAN-PHASE17 17U)', () => {
  const real = globalThis.AudioContext;
  globalThis.AudioContext = FakeContext;
  try {
    const sfx = createSfx();
    assert.equal(sfx.getContext(), null, 'nothing before the first press');
    sfx.unlock();
    const ctx = FakeContext.last;
    assert.equal(ctx.asked, 1);
    sfx.unlock();
    assert.equal(ctx.asked, 1, 'while it runs a press costs nothing');
    for (const state of ['suspended', 'interrupted']) { // (the second is Safari's word for a phone call; Chrome uses it too by now)
      ctx.state = state; ctx.asked = 0;
      sfx.unlock();
      assert.equal(ctx.asked, 1, state);
      assert.equal(FakeContext.last, ctx, 'with the same context: the score hangs on it');
    }
    ctx.state = 'closed'; ctx.asked = 0;
    sfx.unlock();
    assert.equal(ctx.asked, 0, 'a closed one cannot go on (resume() would throw)');
  } finally { globalThis.AudioContext = real; }
});
