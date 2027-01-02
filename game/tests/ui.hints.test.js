// Tutorial hints: the pure placement geometry (PLAYFEEL §4 placement rules), the shared target boxes, the save migration from the old linear
// tutorial, and the controls card. The real-browser half is tools/hints.mjs (every viewport, real input) and the per-frame monitor it loads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { placeHint, TIP_GAP } from '../ui/coach.js';
import { siteBox, siteHalf, regionLabelBox, unionBox, distPointBox, overlapArea, visibleFraction, boxOfRect, pickHintRegion } from '../app/hintTargets.js';
import { migrateTutorial } from '../meta/save.js';
import { CONTROLS, liveKey } from '../ui/controls.js';
import { KEY_ACTIONS, defaultBindings, keyLabel, setBindings, withKeys } from '../ui/keymap.js';
import { TUTORIAL_STEPS, HINT_PACE } from '../scenes/timing.js';
import { RULES, createMoments } from '../app/tutorialRules.js';
import { POWER_IDS } from '../meta/upgrades.js';

const VIEWPORTS = [[1280, 720], [1440, 900], [1920, 1080], [1339, 863], [390, 844], [844, 390], [768, 1024]];
const BUBBLES = [{ w: 280, h: 58 }, { w: 232, h: 84 }, { w: 190, h: 110 }, { w: 156, h: 150 }];

/** A small deterministic generator so the cases are the same on every run. */
function lcg(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

test('placeHint: whenever it places a hint, every rule holds (tip within 8 px, bubble off the target and on screen, tail on the bubble edge)', () => {
  const rnd = lcg(7);
  let placed = 0;
  let total = 0;
  for (const [vw, vh] of VIEWPORTS) {
    for (let i = 0; i < 400; i++) {
      const tw = 24 + rnd() * 330;
      const th = 24 + rnd() * 90;
      const t = { x: rnd() * (vw - tw), y: rnd() * (vh - th), w: tw, h: th };
      const b = BUBBLES[Math.floor(rnd() * BUBBLES.length)];
      const obstacles = rnd() < 0.5 ? [{ x: 0, y: 0, w: vw, h: 76 }, { x: vw - 380, y: 84, w: 368, h: 380 }] : [];
      total += 1;
      const p = placeHint(b, t, { w: vw, h: vh }, { obstacles });
      if (!p) continue;
      placed += 1;
      const box = { x: p.x, y: p.y, w: b.w, h: b.h };
      const where = `${vw}x${vh} target ${JSON.stringify(t)} bubble ${b.w}x${b.h} -> ${JSON.stringify(p)}`;
      assert.ok(p.x >= 7.5 && p.y >= 7.5 && p.x + b.w <= vw - 7.5 && p.y + b.h <= vh - 7.5, `on screen: ${where}`);
      assert.equal(overlapArea(box, t, 0), 0, `never covers the target: ${where}`);
      assert.ok(distPointBox({ x: p.tail.tipX, y: p.tail.tipY }, t) <= 8, `the tip ends within 8 px: ${where}`);
      assert.ok(distPointBox({ x: p.tail.tipX, y: p.tail.tipY }, t) >= TIP_GAP - 0.5 || overlapArea({ x: p.tail.tipX, y: p.tail.tipY, w: 0.1, h: 0.1 }, t, 0) === 0, `the tip stops short of the target: ${where}`);
      // the tail sits on the bubble's edge that faces the target and points at it
      if (p.tail.side === 'up') assert.ok(Math.abs(p.tail.y + p.tail.len - p.y) < 0.6 && p.tail.tipY < p.y, where);
      if (p.tail.side === 'down') assert.ok(Math.abs(p.tail.y - (p.y + b.h)) < 0.6 && p.tail.tipY > p.y + b.h, where);
      if (p.tail.side === 'left') assert.ok(Math.abs(p.tail.x + p.tail.len - p.x) < 0.6 && p.tail.tipX < p.x, where);
      if (p.tail.side === 'right') assert.ok(Math.abs(p.tail.x - (p.x + b.w)) < 0.6 && p.tail.tipX > p.x + b.w, where);
    }
  }
  assert.ok(placed / total > 0.85, `most targets can be pointed at (${placed} of ${total})`);
});

test('placeHint: a target at the very edge of the screen still gets a legal bubble (the tail slides along the edge)', () => {
  const v = { w: 1440, h: 900 };
  const gear = { x: 1372, y: 24, w: 42, h: 42 }; // the HUD's last button, hard against the right edge
  const p = placeHint({ w: 280, h: 60 }, gear, v, {});
  assert.ok(p);
  assert.ok(p.x + 280 <= v.w - 8 + 0.5);
  assert.ok(distPointBox({ x: p.tail.tipX, y: p.tail.tipY }, gear) <= 8);
});

test('placeHint: prefers the requested side when it is legal, and flips when it is not', () => {
  const v = { w: 1440, h: 900 };
  const t = { x: 700, y: 400, w: 60, h: 40 };
  assert.equal(placeHint({ w: 240, h: 60 }, t, v, { prefer: 'left' }).side, 'left');
  assert.equal(placeHint({ w: 240, h: 60 }, t, v, { prefer: 'above' }).side, 'above');
  // a target flush against the left edge cannot have a bubble on its left
  assert.notEqual(placeHint({ w: 240, h: 60 }, { x: 4, y: 400, w: 60, h: 40 }, v, { prefer: 'left' }).side, 'left');
});

test('placeHint: a bubble that cannot avoid a panel beside the target goes to the side where it covers nothing', () => {
  const v = { w: 1440, h: 900 };
  const button = { x: 1100, y: 400, w: 300, h: 44 }; // a card's Attack button on the right
  const card = { x: 1084, y: 90, w: 340, h: 380 }; // 16 px of padding round the button
  const p = placeHint({ w: 250, h: 50 }, button, v, { prefer: 'left', obstacles: [card] });
  assert.equal(p.side, 'left', 'beside the card, not over its text');
  assert.ok(p.overlap < 400, `at most the card's padding (${p.overlap} px squared)`);
});

test('shared target boxes: a settlement box scales with the zoom and never shrinks below a finger; union, distance, overlap and visibility behave', () => {
  assert.equal(siteHalf(10), 22);
  assert.ok(siteHalf(100) > siteHalf(40));
  const b = siteBox({ x: 100, y: 200 }, 64);
  assert.equal(b.w, 2 * siteHalf(64));
  assert.deepEqual(unionBox({ x: 0, y: 0, w: 10, h: 10 }, { x: 20, y: 5, w: 10, h: 10 }), { x: 0, y: 0, w: 30, h: 15 });
  assert.equal(distPointBox({ x: 5, y: 5 }, { x: 0, y: 0, w: 10, h: 10 }), 0);
  assert.equal(distPointBox({ x: 13, y: 14 }, { x: 0, y: 0, w: 10, h: 10 }), 5);
  assert.equal(overlapArea({ x: 0, y: 0, w: 10, h: 10 }, { x: 10, y: 0, w: 10, h: 10 }, 0), 0);
  assert.ok(overlapArea({ x: 0, y: 0, w: 10, h: 10 }, { x: 9, y: 0, w: 10, h: 10 }, 0) > 0);
  assert.equal(visibleFraction({ x: -5, y: 0, w: 10, h: 10 }, 100, 100), 0.5);
  assert.equal(visibleFraction({ x: 200, y: 0, w: 10, h: 10 }, 100, 100), 0);
  assert.deepEqual(boxOfRect({ left: 1, top: 2, width: 3, height: 4 }), { x: 1, y: 2, w: 3, h: 4 });
  assert.equal(regionLabelBox({ x: 100, y: 100 }).w, 104);
});

test('migrateTutorial: the old linear tutorial becomes a set of seen steps, and a finished one keeps what it taught', () => {
  assert.deepEqual(migrateTutorial(undefined), { seen: {}, done: false });
  assert.deepEqual(migrateTutorial({ step: 0, done: false }), { seen: {}, done: false });
  assert.deepEqual(Object.keys(migrateTutorial({ step: 3, done: false }).seen).sort(), ['W0', 'W1', 'W2', 'W3']);
  assert.deepEqual(Object.keys(migrateTutorial({ step: 4, done: false }).seen).sort(), ['B1', 'W0', 'W1', 'W2', 'W3']);
  const finished = migrateTutorial({ step: 6, done: true });
  assert.equal(finished.done, false, 'a player who finished the old tutorial still gets the NEW steps when they become relevant');
  assert.deepEqual(Object.keys(finished.seen).sort(), ['B1', 'B3', 'B5', 'M1', 'W0', 'W1', 'W2', 'W3']);
  // the new shape passes through, junk is dropped
  assert.deepEqual(migrateTutorial({ seen: { W0: true, B2: true, nonsense: true, X: false }, done: true }), { seen: { W0: true, B2: true }, done: true });
  // so does the time of a hint that is not over (PLAN-PHASE18 18L)
  assert.deepEqual(migrateTutorial({ seen: { W0: true }, done: false, sec: { M3: 12.5, W0: 3, nonsense: 4, B2: '9', B4: -1, B5: NaN, C1: Infinity } }), { seen: { W0: true }, done: false, sec: { M3: 12.5 } });
  for (const sec of [null, 7, 'M3', [1, 2], {}]) assert.deepEqual(migrateTutorial({ seen: {}, sec }), { seen: {}, done: false });
});

test('the step table and the rules agree: every step has a rule, a scene and a way to be seen; ids are unique', () => {
  const ids = TUTORIAL_STEPS.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const s of TUTORIAL_STEPS) {
    assert.ok(RULES[s.id], `a rule for ${s.id}`);
    assert.ok(s.scene === 'world' || s.scene === 'battle' || (!s.scene && s.id === 'F1'), `${s.id} has a scene (a war band comes in both)`);
    // a step is seen by something the player does (`seenOn`) or by its own timeout (C2 leaves after 6 s, per PLAYFEEL §4)
    assert.ok(s.text.length > 10 && (s.seenOn.length > 0 || s.timeoutSec > 0), s.id);
    for (const a of s.after || []) assert.ok(ids.indexOf(a) >= 0 && ids.indexOf(a) < ids.indexOf(s.id), `${s.id} comes after ${a} in the table`);
  }
  assert.deepEqual(Object.keys(RULES).sort(), [...ids].sort());
  // a hint about a region gives its turn away while that region is not on the screen: the controller asks with the fact that has the anchor's name (PLAN-PHASE18 18L)
  const world = readFileSync(new URL('../scenes/world.js', import.meta.url), 'utf8');
  const anchors = TUTORIAL_STEPS.filter((s) => s.scene === 'world' && /region$/i.test(s.anchor) && s.id !== 'W2').map((s) => s.anchor); // (W2 flies to its region)
  assert.ok(anchors.length >= 8, anchors.join(' '));
  for (const anchor of anchors) assert.match(world, new RegExp(`\\n {6}${anchor}: `), `the map reports ${anchor}`);
});

test('the first lesson of a battle is short on a phone: more than two lines of it lie over the enemy\'s keep on the narrowest ones (17U)', () => {
  const b1 = TUTORIAL_STEPS.find((s) => s.id === 'B1');
  assert.ok(b1.textTouch.length <= 63, `${b1.textTouch.length} letters: "${b1.textTouch}"`); // 320 px: two lines hold 63 of these
  assert.match(b1.textTouch, /Drag from your War Camp/);
});

test('the controls card lists every control, in both columns', () => {
  const all = (rows) => rows.map(([k, v]) => `${k} ${v}`).join(' | ');
  const mouse = all(CONTROLS.mouse);
  const touch = all(CONTROLS.touch);
  for (const need of ['Drag', 'Scroll', 'Shift-drag', 'Ctrl-drag', 'Auto', 'Q W E R T', 'Space', 'Right-click / Esc', '1 2 3 4', 'A ']) assert.ok(mouse.includes(need), `mouse column mentions ${need}`);
  for (const need of ['Pinch', 'Long-press', 'Auto', 'Tap', 'Powers', 'Pause and speed', 'Size bar']) assert.ok(touch.includes(need), `touch column mentions ${need}`);
  assert.match(mouse, /supply line/);
  assert.match(touch, /supply line/);
  for (const [name, column] of [['mouse', mouse], ['touch', touch]]) assert.match(column, /General's/, `${name} column mentions the General's ability`);
});

test('the controls card names every key of the key map, and the player\'s own once it is changed', () => {
  const shown = () => CONTROLS.mouse.map(([k]) => liveKey(k)).join(' ').split(/[ ()]+/);
  try {
    for (const a of KEY_ACTIONS) {
      setBindings(defaultBindings());
      assert.ok(shown().includes(keyLabel(a.def)), `${a.label}: ${keyLabel(a.def)}`);
      setBindings({ ...defaultBindings(), [a.id]: 'F9' });
      assert.ok(shown().includes('F9'), `${a.label}, moved to F9`);
    }
  } finally { setBindings(defaultBindings()); }
});

// PLAN-PHASE18 18O: the hints, the notice about the sound and the ability's button kept naming Q, W, G, M and Space after the player had given those another key.
test('a hint that names a key names the player\'s own', () => {
  const words = TUTORIAL_STEPS.flatMap((s) => [s.text, s.textTouch, s.textAim].filter(Boolean).map((text) => ({ id: s.id, scene: s.scene, text })));
  const said = (id) => withKeys(TUTORIAL_STEPS.find((s) => s.id === id).text);
  try {
    setBindings(defaultBindings());
    assert.match(said('B2'), /: press 1–4 or tap the bar\.$/);
    assert.match(said('B4'), /shift-drag to lasso, A for all/);
    assert.match(said('B5'), / Press Q or tap Rally, /);
    assert.match(said('C3'), /^Space pauses\. /);
    assert.match(said('P1'), /^Firestorm: press W /);
    for (const [id, key] of [['P3', 'T'], ['P4', 'R'], ['P5', 'E']]) assert.ok(said(id).includes(`ress ${key} or tap it`), `${id}: ${said(id)}`);
    assert.match(said('G1'), /: press G or tap the ability /);
    for (const { id, scene, text } of words) {
      assert.doesNotMatch(withKeys(text), /[{}]/, `${id}: every key it asks for exists`);
      assert.doesNotMatch(text, /\b[Pp]ress ([A-Z0-9]|Space)\b|\b[A-Z] for all|\bSpace pauses/, `${id} asks the key map instead of naming a key itself`);
      if (scene !== 'battle') assert.doesNotMatch(text, /[{}]/, `${id}: only a battle's hints go through the key map (scenes/battle.js)`);
    }
    const moved = { send25: 'KeyZ', power1: 'KeyX', power2: 'KeyC', ability: 'KeyH', selectAll: 'KeyJ', pause: 'KeyP' };
    setBindings({ ...defaultBindings(), ...moved });
    assert.match(said('B2'), /: press Z, 2, 3, 4 or tap the bar\.$/);
    assert.match(said('B4'), /shift-drag to lasso, J for all/);
    assert.match(said('B5'), / Press X or tap Rally, /);
    assert.match(said('C3'), /^P pauses\. /);
    assert.match(said('P1'), /^Firestorm: press C /);
    assert.match(said('G1'), /: press H or tap the ability /);
    assert.equal(withKeys('nothing to say {here}'), 'nothing to say {here}', 'only the names of the key map mean a key');
    assert.equal(withKeys('{power1}, then {power2}'), 'X, then C', 'every one of a sentence');
  } finally { setBindings(defaultBindings()); }
});

// PLAN-PHASE23 23B: only Rally and Firestorm had a hint; the powers decide most battles, and a player could own all five and never be told what three of them are for.
test('every power is told of in the first battle where it helps, Levy before the others, and each moment outlasts a blink', () => {
  const taught = Object.fromEntries(POWER_IDS.map((id) => [id, TUTORIAL_STEPS.find((s) => s.anchor === id && s.seenOn.includes(id) && s.lesson)]));
  for (const id of POWER_IDS) assert.ok(taught[id], `${id} has a lesson, which ends once it is cast`);
  const at = (id) => TUTORIAL_STEPS.indexOf(taught[id]);
  assert.ok(at('levy') < at('firestorm') && at('firestorm') < at('march') && at('march') < at('bulwark'));
  const ready = { live: true, levyReady: true, marchReady: true, bulwarkReady: true };
  const due = (id, c) => !!RULES[taught[id].id]({ ...ready, ...c });
  assert.ok(due('levy'), 'any moment is right for a Levy');
  assert.ok(!due('levy', { levyReady: false }));
  assert.ok(!due('march') && due('march', { onRoad: true }) && !due('march', { onRoad: true, marchReady: false }), 'Forced March while squads are on the road');
  assert.ok(!due('bulwark') && due('bulwark', { underAttack: true }) && !due('bulwark', { underAttack: true, bulwarkReady: false }), 'Bulwark while something of yours is attacked');
  for (const id of ['levy', 'march', 'bulwark']) assert.ok(!due(id, { live: false, onRoad: true, underAttack: true }));
  const lately = createMoments(HINT_PACE.momentSec);
  const b = { t: 10 };
  assert.ok(!lately(b, 'road', false) && lately(b, 'road', true) && !lately(b, 'attack', false), 'each moment for itself');
  b.t += 2;
  assert.ok(lately(b, 'road', false), 'the last squad arrived two seconds ago: the hint stands');
  assert.ok(!lately({ t: 12 }, 'road', false), 'another battle, another moment');
  const c = { t: 0 };
  lately(c, 'road', true);
  c.t = 30;
  assert.ok(!lately(c, 'road', false), 'long past');
});

// PLAN-PHASE18 18O: "Ctrl-drag (or long-press, or switch on Auto)" told a player with a mouse to do what only a finger can (input/pointer.js: a mouse has no long press).
test('a hint tells a mouse only what a mouse can do, and a finger only what a finger can', () => {
  for (const s of TUTORIAL_STEPS) {
    if (s.textTouch) assert.doesNotMatch(s.text, /long-press|\bfinger|two fingers/i, `${s.id}, for a mouse: "${s.text}"`);
    assert.doesNotMatch(s.textTouch || s.text, /[Cc]trl|[Ss]hift-|[Rr]ight-click|\bEsc\b|\bpress (\{|Tab)|\b[Cc]lick\b|[Ss]croll/, `${s.id}, for a finger: "${s.textTouch || s.text}"`);
  }
  const c1 = TUTORIAL_STEPS.find((s) => s.id === 'C1');
  assert.match(c1.text, /Ctrl-drag/);
  assert.match(c1.textTouch, /long-press a settlement, then drag/);
  assert.match(c1.textAim, /^Auto is on: drag /, 'once Auto is on it says what comes next (PLAN-PHASE23 23E)');
});

test('placeHint: the longer tail passes between two controls where there is room for it (17S: on a narrow phone the gold stands above the five buttons)', () => {
  const v = { w: 320, h: 568 };
  const gold = { x: 14, y: 15, w: 160, h: 28 };
  const row = [0, 1, 2, 3, 4].map((i) => ({ x: 15 + i * 61.5, y: 49, w: 44, h: 44 }));
  const across = (p, list) => list.filter((o) => p.tail.y < o.y + o.h && p.tail.y + p.tail.len > o.y && p.tail.tipX + 5 > o.x && p.tail.tipX - 5 < o.x + o.w);
  const p = placeHint({ w: 280, h: 64 }, gold, v, { obstacles: row });
  assert.ok(p && p.overlap === 0 && p.side === 'below', JSON.stringify(p));
  assert.ok(p.y >= 93, 'the bubble covers no button');
  assert.deepEqual(across(p, row), [], `the tail at ${p.tail.tipX} goes through no button`);
  assert.ok(p.tail.tipX > gold.x && p.tail.tipX < gold.x + gold.w && Math.abs(p.tail.tipY - (gold.y + gold.h)) <= 8, 'and it still ends at the gold');
  // no gap wide enough (a folded phone, 280 px): it goes the straight way, as it always did
  const tight = [0, 1, 2, 3, 4].map((i) => ({ x: 15 + i * 51.5, y: 49, w: 44, h: 44 }));
  const q = placeHint({ w: 264, h: 64 }, gold, { w: 280, h: 653 }, { obstacles: tight });
  assert.ok(q && q.overlap === 0 && Math.abs(q.tail.tipX - (gold.x + gold.w / 2)) < 1, JSON.stringify(q));
  // the same beside a target: a column of buttons between the bubble and what it is about
  const card = { x: 300, y: 100, w: 60, h: 200 };
  const column = [100, 162, 224].map((y) => ({ x: 366, y, w: 44, h: 44 }));
  const r = placeHint({ w: 200, h: 120 }, card, { w: 900, h: 600 }, { prefer: 'right', obstacles: column });
  assert.ok(r && r.side === 'right' && r.overlap === 0, JSON.stringify(r));
  assert.ok(column.every((o) => r.tail.tipY + 5 <= o.y || r.tail.tipY - 5 >= o.y + o.h), `the tail at ${r.tail.tipY} goes through no button`);
});

test('placeHint: a control sitting between the bubble and its target is crossed by a longer tail, not covered by the bubble', () => {
  const v = { w: 390, h: 844 };
  const rally = { x: 20, y: 770, w: 54, h: 54 }; // a power button on the bottom row
  const sizeRow = { x: 12, y: 690, w: 366, h: 56 }; // the send-size buttons right above it
  const otherPowers = { x: 82, y: 770, w: 296, h: 54 }; // the four other power buttons beside it
  const p = placeHint({ w: 232, h: 84 }, rally, v, { prefer: 'above', obstacles: [sizeRow, otherPowers] });
  assert.ok(p, 'a legal spot exists');
  assert.equal(p.overlap, 0, 'the bubble covers nothing');
  assert.ok(p.tail.len > 10, `the tail reaches across the row (${p.tail.len} px)`);
  assert.ok(distPointBox({ x: p.tail.tipX, y: p.tail.tipY }, rally) <= 8);
});

// PLAN-PHASE17 17V: at Larger text on a 320 px phone a commander's ability and Auto stand above the send sizes, three rows of buttons over "Stuck? Rally everything at once.": it covered the ability.
test('placeHint: a hint may stand further off, but only where it is asked to, and no further than it must', () => {
  const v = { w: 320, h: 568 };
  const rally = { x: 5, y: 482, w: 52, h: 73 };
  const rows = [{ x: 104, y: 361, w: 44, h: 44 }, { x: 155, y: 357, w: 60, h: 52 }, { x: 64, y: 416, w: 192, h: 52 }, { x: 68, y: 482, w: 247, h: 73 }];
  const at = (far, obstacles = rows) => placeHint({ w: 156, h: 98 }, rally, v, { prefer: 'above', far, obstacles });
  assert.ok(at(false).overlap > 0, 'within the usual reach it covers the ability');
  const p = at(true);
  assert.equal(p.overlap, 0, JSON.stringify(p));
  assert.ok(Math.abs(p.y + 98 - 355) < 0.1, `right above the highest row, not anywhere above it (it ends at ${p.y + 98})`);
  assert.ok(Math.abs(p.tail.tipY - rally.y) <= 8 && p.tail.tipX + 7 <= 64, 'and the tail ends at Rally, past the rows');
  assert.deepEqual(at(true, rows.slice(3)), at(false, rows.slice(3)), 'where the usual place is free, it is the same place');
  // a place that just fits: the first lesson of a battle between the battle's line and the enemy's keep (360x640, Larger text), where a step more or less covered one of the two
  const line = { x: 8, y: 60, w: 344, h: 52 };
  const keep = { x: 171, y: 214, w: 44, h: 44 };
  const camp = { x: 100, y: 283, w: 44, h: 44 };
  const down = (o, by) => ({ ...o, y: o.y + by });
  const lesson = (far, by = 0) => placeHint({ w: 280, h: 98 }, down(camp, by), { w: 360, h: 640 }, { far, obstacles: [line, keep, { x: 0, y: 330, w: 360, h: 310 }].map((o) => down(o, by)) });
  assert.ok(lesson(false).overlap > 0, 'no step fits');
  assert.ok(Math.abs(lesson(true).y - 114) < 0.1, JSON.stringify(lesson(true)));
  for (let k = 0; k < 40; k++) assert.equal(lesson(true, k / 7).overlap, 0, `wherever on the screen the gap is (${k}/7 px lower)`);
  // and a gap beside the target's middle, right next to it
  const gap = [{ x: 0, y: 300, w: 130, h: 70 }, { x: 250, y: 300, w: 110, h: 70 }, { x: 0, y: 425, w: 360, h: 215 }];
  const q = placeHint({ w: 112, h: 60 }, { x: 60, y: 380, w: 200, h: 44 }, { w: 360, h: 640 }, { far: true, prefer: 'above', obstacles: gap });
  assert.ok(q.overlap === 0 && Math.abs(q.y - 306) < 0.1 && q.x >= 132 && q.x + 112 <= 248, JSON.stringify(q));
  // under a notice, which goes by itself, rather than a hair over something that stays
  const tight = [{ x: 0, y: 400, w: 320, h: 84 }, { x: 0, y: 340, w: 320, h: 58, weight: 0.03 }, { x: 0, y: 527, w: 125, h: 41 }, { x: 192, y: 486, w: 128, h: 82 }];
  const r = placeHint({ w: 100, h: 40 }, { x: 130, y: 500, w: 60, h: 44 }, { w: 320, h: 568 }, { far: true, prefer: 'above', obstacles: tight });
  assert.ok(r.covers === 0 && r.overlap > 0 && r.side === 'above', JSON.stringify(r));
});

// PLAN-PHASE17 17L: "Found a Dynasty" looked for a button named "Realm" ("Realm stats" in the HUD): picked, never shown, and every later calm hint waited behind it.
test('a hint that points at a HUD button names one that is there', () => {
  const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
  const asked = [...read('../scenes/world.js').matchAll(/hudBtn\('([^']+)'\)/g)].map((m) => m[1]);
  const hud = read('../ui/hud.js');
  const there = [...hud.matchAll(/h\('button[^']*\.hud-btn[^']*',.*?'aria-label': '([^']+)'/g)].map((m) => m[1]);
  assert.ok(asked.length >= 2 && there.length >= 4, `${asked.length} asked for, ${there.length} in the HUD`);
  for (const label of asked) assert.ok(there.filter((x) => x.startsWith(label)).length === 1, `"${label}" begins the name of one of: ${there.join(', ')}`);
  // a button that changes its name (PLAN-PHASE24 24G: "Realm: a dynasty can be founded") is still found by what both begin with
  const named = [...hud.matchAll(/const label = [^;]*? \? ['`]([^'`]+)['`] : '([^']+)'/g)].map((m) => [m[1], m[2]]);
  assert.ok(named.length >= 1, 'no button changes its name');
  for (const [now, was] of named) for (const label of asked) if (was.startsWith(label)) assert.ok(now.startsWith(label), `"${label}" no longer finds the button once it is called "${now}"`);
});

/** Runs `fn` with a page of elements that have a place and nothing else (what game/ui/coach.js and dom.js touch): 320x568, a bubble of 43 px for one line and 65 for two. */
async function onSmallPhone(fn) {
  class Item {
    constructor(tagName, box = [0, 0, 0, 0], more = {}) { Object.assign(this, { tagName, box, children: [], style: {}, dataset: {}, classList: { add() {} }, isConnected: true, hidden: false, scrollHeight: 0, clientHeight: 0, overflowY: 'visible' }, more); }
    get words() { return this.children[0]?.textContent || ''; }
    get offsetWidth() { return Math.min(/three lines/.test(this.words) ? 400 : 280, parseFloat(this.style.maxWidth) || 280); }
    get offsetHeight() { for (let p = this; p; p = p.parentElement) if (p.hidden) return 0; return /three lines/.test(this.words) ? (this.offsetWidth > 300 ? 75 : 98) : /two lines/.test(this.words) ? 65 : 43; }
    appendChild(c) { c.parentElement = this; this.children.push(c); return c; }
    setAttribute() {}
    addEventListener() {}
    getBoundingClientRect() { const [left, top, width, height] = this.box; return { left, top, width, height, right: left + width, bottom: top + height }; }
    getClientRects() { return [this.box]; }
    closest() { return null; }
    contains(o) { for (let p = o; p; p = p.parentElement) if (p === this) return true; return false; }
    querySelectorAll() { return this.children.flatMap((c) => [c, ...c.querySelectorAll()]).filter((c) => c.tagName === 'button' || c.tagName === 'select'); }
  }
  const names = ['document', 'window', 'Node', 'getComputedStyle'];
  const real = names.map((n) => [n, Object.getOwnPropertyDescriptor(globalThis, n)]);
  const put = (n, value) => Object.defineProperty(globalThis, n, { value, configurable: true, writable: true });
  let target = null;
  try {
    put('Node', Item);
    put('getComputedStyle', (e) => ({ overflowY: e.overflowY, getPropertyValue: () => '' }));
    put('window', { innerWidth: 320, innerHeight: 568 });
    put('document', {
      createElement: (t) => new Item(t), createElementNS: (_ns, t) => new Item(t), createTextNode: (t) => new Item('#text', undefined, { textContent: t }),
      getElementById: () => null, elementFromPoint: () => target, body: new Item('body'), documentElement: new Item('html'),
    });
    const { createCoach } = await import('../ui/coach.js');
    /** Shows a hint above `at` and says where it stands. */
    const show = (coach, text, at, avoid = []) => {
      target = at;
      coach.update({ visible: true, text, target: { find: () => at }, prefer: 'above', avoid: avoid.map((o) => () => o) });
      const top = parseFloat(coach.bubble.style.top);
      return { wide: coach.bubble.offsetWidth, top, bottom: top + coach.bubble.offsetHeight };
    };
    fn({ Item, createCoach, show });
  } finally {
    for (const [n, d] of real) { if (d) Object.defineProperty(globalThis, n, d); else delete globalThis[n]; }
  }
}

// PLAN-PHASE17 17V: on a 320 px phone the region card's list is short and scrolls. Its drop-down of commanders, below the list's edge where nobody sees it, pushed "Attack!" 30 px up, onto the card's rows.
test('a hint keeps off the controls a player can see, not off one that its panel\'s list has scrolled away; and it says how high it will be before it shows', () => onSmallPhone(({ Item, createCoach, show }) => {
  const card = new Item('div', [8, 128, 304, 432]);
  const list = card.appendChild(new Item('div', [25, 145, 270, 250], { overflowY: 'auto', scrollHeight: 340, clientHeight: 250 })); // its lower edge: 395
  list.appendChild(new Item('button', [25, 300, 124, 44]));
  const row = list.appendChild(new Item('div', [25, 440, 270, 44]));
  const commanders = row.appendChild(new Item('select', [136, 440, 159, 44]));
  const attack = card.appendChild(new Item('button', [25, 499, 270, 44]));
  const coach = createCoach({ selfTick: false, obstacles: () => [card] });
  const text = 'Attack! In two lines.';
  assert.equal(coach.heightOf(text), 65, 'measured with its own words, while it is still hidden');
  assert.equal(coach.el.hidden, true, 'and hidden it stays');
  assert.notEqual(coach.bubble.children[0].textContent, text, 'the hint before it keeps its words');
  assert.equal(show(coach, text, attack).bottom, 499 - 14, 'right above its button: the drop-down under the list\'s edge is in nobody\'s way');
  list.box = [25, 145, 270, 290]; // a longer list: the first 10 px of the drop-down are in view
  commanders.box = [136, 425, 159, 44];
  assert.equal(show(coach, 'Attack!', attack).bottom, 499 - 14, 'only the part of it that can be seen counts');
  list.box = [25, 145, 270, 340]; // and all of it
  assert.ok(show(coach, 'Attack!', attack).bottom <= 425, 'clear of a drop-down that can be seen');
}));

// PLAN-PHASE17 17V: near its target and wide; else near and narrower; else further off; and a notice in the way, which goes by itself, is worth no control and no keep.
test('a hint stands near its target if it can, at any width, and further off only to cover less of what stays', () => onSmallPhone(({ Item, createCoach, show }) => {
  const power = new Item('button', [138, 499, 44, 44]);
  const coach = createCoach({ selfTick: false });
  const at = (...avoid) => { const { wide, bottom } = show(coach, 'Stuck?', power, avoid); return { wide, bottom }; };
  const wall = (from, to, weight) => ({ x: 0, y: from, w: 320, h: to - from, weight });
  assert.deepEqual(at(), { wide: 280, bottom: 485 });
  assert.deepEqual(at({ x: 0, y: 380, w: 60, h: 105 }), { wide: 232, bottom: 485 }, 'narrower, and still right above its target');
  assert.deepEqual(at(wall(380, 485)), { wide: 280, bottom: 378 }, 'nothing is clear near by: above what is in the way, at its full width');
  assert.deepEqual(at(wall(380, 485, 0.03)), { wide: 280, bottom: 378 }, 'the same behind a notice');
  assert.ok(at(wall(330, 485, 0.03)).bottom > 330, 'no room behind it within reach: under the notice');
  assert.ok(at(wall(370, 485, 0.03), wall(250, 325)).bottom > 368, 'nor onto what stays, behind the notice');
  assert.deepEqual(at(wall(418, 486), wall(330, 413, 0.03)), { wide: 280, bottom: 416 }, 'under a notice rather than a hair over a control');
  const least = at(wall(372, 486), wall(200, 330)); // 38 px between the two, and the bubble has 43
  assert.ok(least.wide === 156 && least.bottom >= 370 && least.bottom <= 375, `where no place is clear: the one that covers least, even further off (${JSON.stringify(least)})`);
  const long = (...avoid) => { const { wide, top } = show(coach, 'three lines at 280 px, two at 304', power, avoid); return { wide, top }; };
  assert.deepEqual(long(), { wide: 280, top: 387 });
  assert.deepEqual(long(wall(300, 400), wall(100, 250)), { wide: 304, top: 410 }, 'too low a place for three lines: flatter, as wide as the screen lets it be');
}));

// PLAN-PHASE17 17AD: on a phone, with a long notice under the offer, there was no room below, and the hint went above the button: half of it lay under the offer it is about.
test('a hint never stands under the notice it points into: that one stays until it is answered', () => onSmallPhone(({ Item, createCoach, show }) => {
  const offer = new Item('div', [8, 60, 304, 119]);
  const button = offer.appendChild(new Item('button', [170, 130, 130, 44], { closest: (s) => (s === '.toast' ? offer : null) }));
  const coach = createCoach({ selfTick: false });
  const notices = (to) => ({ x: 0, y: 52, w: 320, h: to + 20 - 52, weight: 0.03 }); // all of them, as main.js counts them
  assert.ok(show(coach, 'An offer, in two lines.', button, [notices(179)]).top >= 199, 'alone: under it, clear of it');
  assert.ok(show(coach, 'An offer, in two lines.', button, [notices(400)]).top >= 179, 'with a long one below it: under that one, which goes by itself, and not under the offer');
}));

test('a hint that could mean any of several regions names one the player can see (PLAN-PHASE26 26I)', () => {
  const tier = { 25: 2, 27: 4, 29: 3 };
  const pick = (seen, last) => pickHintRegion([25, 27, 29], (id) => tier[id], (id) => seen.includes(id), last);
  assert.equal(pick([25, 27, 29]), 25, 'the lowest tier');
  assert.equal(pick([27, 29]), 29, 'the lowest tier lies under the top bar: the next one on the map');
  assert.equal(pick([]), 25, 'none in view: the lowest tier, which the hint then waits for');
  assert.equal(pick([25, 27, 29], 27), 27, 'the one named stays named while it is in view');
  assert.equal(pick([25, 29], 27), 25, 'and not once it is out of view');
  assert.equal(pick([25, 29], 99), 25, 'nor when it is no longer one of them');
  assert.equal(pickHintRegion([], () => 1, () => true, 25), -1, 'there is none');
});
