// A chosen region stays in sight beside its card (DESIGN §7.5): scenes/cardRoom.js with the real camera, the real free part of the screen and a stand-in for the
// card's dock. On an upright phone it used to lie UNDER its own card: the camera's southern limit pulled the map back, the card grew after the map had made room,
// and the card's place was measured while it was still sliding in. The wiring in the running game is checked by tools/robustChecks.mjs (part 11).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCamera } from '../render/camera.js';
import { createCardRoom } from '../scenes/cardRoom.js';
import { freeRect } from '../scenes/worldLayers.js';

const LAND = { minX: 0, minY: 0, maxX: 60, maxY: 60 };
const near = (got, want, what) => assert.ok(Math.abs(got - want) < 0.01, `${what}: ${got.toFixed(2)}, not ${want}`);

/** A screen with a map of 60 by 60 hexes at 16 px a hex, and a region tapped at (x, y) CSS px. `ui`: where the interface begins (a notch). */
function screen({ w = 390, h = 664, region = { x: 30, y: 30 }, tapped = { x: 195, y: 500 }, ui = { left: 0, top: 0 } } = {}) {
  const camera = createCamera({ minZoom: 1, maxZoom: 60 });
  camera.resize(w, h);
  camera.setBounds(LAND, 2);
  camera.zoom = 16;
  camera.x = region.x - (tapped.x - w / 2) / 16;
  camera.y = region.y - (tapped.y - h / 2) / 16;
  const dock = {
    hidden: true, offsetParent: null, offsetWidth: 0, offsetLeft: 0, offsetTop: 0,
    getBoundingClientRect: () => ({ left: ui.left + dock.offsetLeft, top: ui.top + dock.offsetTop + 40, width: dock.offsetWidth }), // still sliding in
  };
  const interfaceBox = { getBoundingClientRect: () => ui };
  const s = {
    camera, dock, finger: false, chosen: region,
    /** The card opens or changes: a sheet that begins at `top`, or a column that begins at `left`. */
    card({ top = 80, left = 8, width = w - 16 }) { Object.assign(dock, { hidden: false, offsetParent: interfaceBox, offsetWidth: width, offsetLeft: left, offsetTop: top }); },
    close() { Object.assign(dock, { hidden: true, offsetParent: null, offsetWidth: 0, offsetLeft: 0, offsetTop: 0 }); },
    /** As the scene does it (scenes/world.js). */
    seconds(sec) { for (let i = 0; i < sec * 60; i += 1) { s.room.follow(); camera.update(1 / 60); } },
    at: () => camera.worldToScreen(region.x, region.y),
  };
  s.room = createCardRoom({ camera, dock, free: () => freeRect(w, h, { reserveCard: false }), anchor: () => s.chosen, pressing: () => s.finger });
  return s;
}

test('a phone: the region tapped where its card comes up is moved into the part that stays free', () => {
  const s = screen();
  s.card({ top: 244 });
  s.room.make();
  s.seconds(2);
  // free: 72 (the gold bar) to 232 (the card less 12). Its last comfortable place is 176; half the way from there to the middle (152) is 164.
  near(s.at().y, 164, 'the name');
  near(s.at().x, 195, 'and across');
});

test('a region at the southern edge of the land does not slide back under its card', () => {
  const s = screen({ region: { x: 30, y: 59 }, tapped: { x: 195, y: 284 } }); // the map as far up as it goes without a card
  near(s.camera.y, 62, 'the camera at its southern limit');
  s.card({ top: 244 });
  s.room.make();
  s.seconds(0.5);
  near(s.at().y, 164, 'the name when the map has made room');
  s.seconds(4);
  near(s.at().y, 164, 'and it stays there');
  s.close();
  s.seconds(4);
  near(s.at().y, 284, 'the card closed, the map comes back inside its limit');
});

test('a tablet or a phone held sideways: the card stands at the side, the region goes to the left of it', () => {
  const s = screen({ w: 768, h: 1024, tapped: { x: 640, y: 500 } });
  s.card({ top: 92, left: 360, width: 360 });
  s.room.make();
  s.seconds(2);
  // free: 24 to 344 (the card less 16). Its last comfortable place is 288; half the way from there to the middle (184) is 236.
  near(s.at().x, 236, 'the name');
  assert.deepEqual([s.camera._coverX, s.camera._coverY], [408, 0], 'so much of the map lies under the card: at the right, not at the bottom');
});

test('a region at the eastern edge of the land does not slide back towards a card at the side', () => {
  const s = screen({ w: 683, h: 768, region: { x: 59, y: 30 }, tapped: { x: 389.5, y: 500 } }); // half of a small laptop's screen, the map as far to the left as it goes
  near(s.camera.x, 56, 'the camera');
  s.card({ top: 92, left: 311, width: 360 });
  s.room.make();
  s.seconds(0.5);
  near(s.at().x, 199.25, 'the name when the map has made room'); // free: 24 to 295; 239, and half the way to 159.5
  s.seconds(4);
  near(s.at().x, 199.25, 'and it stays there');
  s.close();
  s.camera.panBy(-1000, 0);
  s.seconds(4);
  near(s.at().x, 293.5, 'the card closed, the middle of the screen is the limit again');
});

test('the card opens while the map is flying: where the region will be counts, not where it is just then', () => {
  const lands = (tapped, to, card, size = { w: 390, h: 844 }) => { // back from a battle with the card still open: the map pulls back to the whole realm
    const s = screen({ ...size, tapped });
    const { viewW, viewH } = s.camera;
    s.camera.flyTo({ x: 30 - (to.x - viewW / 2) / 10, y: 30 - (to.y - viewH / 2) / 10, zoom: 10 }, 1100);
    s.seconds(1 / 60);
    s.card(card);
    s.room.make();
    s.seconds(1);
    assert.equal(s.camera.isMoving(), true, 'it takes the time that the flight had left');
    s.seconds(3);
    assert.equal(s.camera.zoom, 10, 'the zoom it was flying to');
    return [s.at().x, s.at().y].map(Math.round);
  };
  const sheet = { top: 318 }; // free: 72 to 306, its middle 189; the last comfortable place is 250
  assert.deepEqual(lands({ x: 195, y: 200 }, { x: 195, y: 500 }, sheet), [195, 220], 'in sight now, but not when it has landed');
  assert.deepEqual(lands({ x: 195, y: 500 }, { x: 180, y: 150 }, sheet), [180, 150], 'hidden now, but in sight when it has landed: the flight goes on');
  const column = { top: 92, left: 900, width: 360 }; // free: 24 to 884 and 92 to 780, its middle 454, 436; the last comfortable place across is 828
  assert.deepEqual(lands({ x: 300, y: 400 }, { x: 1000, y: 436 }, column, { w: 1280, h: 800 }), [641, 436], 'under a card at the side');
});

test('the interface begins beside a notch: the card is measured from there', () => {
  const s = screen({ ui: { left: 0, top: 47 } });
  s.card({ top: 200 });
  s.room.make();
  s.seconds(2);
  assert.deepEqual([s.camera._coverX, s.camera._coverY], [0, 664 - 247], 'so much of the map lies under the card');
  near(s.at().y, 166.25, 'the name'); // free: 72 to 235; 179, and half the way to 153.5
  const t = screen({ w: 844, h: 390, tapped: { x: 700, y: 200 }, ui: { left: 47, top: 0 } });
  t.card({ top: 66, left: 400, width: 300 });
  t.room.make();
  t.seconds(2);
  near(t.at().x, 299.25, 'the name beside a column'); // free: 16 to 431; 375, and half the way to 223.5
});

test('a strip too narrow for the inset: the region goes to its middle, not under the card', () => {
  const s = screen({ w: 320, h: 568, tapped: { x: 160, y: 400 } });
  s.card({ top: 150 });
  s.room.make();
  s.seconds(2);
  near(s.at().y, 122, 'the name'); // free: 106 (two rows of the gold bar) to 138
});

test('a region that sits well is left where it is; without a region or a card nothing moves', () => {
  const s = screen({ tapped: { x: 195, y: 150 } });
  s.card({ top: 244 });
  s.room.make();
  assert.equal(s.camera.isMoving(), false, 'it sits well');
  const t = screen();
  t.room.make();
  assert.equal(t.camera.isMoving(), false, 'no card is up');
  t.card({ top: 244 });
  t.chosen = undefined;
  t.room.make();
  assert.equal(t.camera.isMoving(), false, 'no region is chosen');
});

test("the camera's limit goes by what the card covers, in every frame", () => {
  const s = screen({ region: { x: 30, y: 59 }, tapped: { x: 195, y: 284 } });
  const covered = () => { s.seconds(1 / 60); return s.camera._coverY; };
  assert.equal(covered(), 0, 'no card');
  s.card({ top: 244 });
  assert.equal(covered(), 420);
  s.card({ top: 143 });
  assert.equal(covered(), 521, 'it has grown');
  s.card({ top: 244 });
  s.room.make();
  s.seconds(2);
  const { y } = s.camera;
  s.camera.setBounds(LAND, 2); // the browser's bar comes or goes: the scene sets its limits again
  s.seconds(1);
  near(s.camera.y, y, 'the map, which does not slip');
  s.dock.offsetParent = null; // the whole interface is hidden
  assert.equal(covered(), 0);
  s.close();
  assert.equal(covered(), 0, 'it is closed');
});

test('the scene looks at the card before the camera takes its step: after a resize the map would slip for one frame', () => {
  const world = readFileSync(new URL('../scenes/world.js', import.meta.url), 'utf8');
  assert.match(world, /function frame\(dt, t, nowMs\) \{\s+if \(replay\?\.playing\) \{ replay\.frame\(dt, t, nowMs\); return; \}\s+cardRoom\.follow\(\);\s+camera\.update\(dt\);/); // (the replay has a camera of its own)
});

test('the card grows over a region that could be seen: the map makes room again', () => {
  const s = screen({ region: { x: 30, y: 59 }, tapped: { x: 195, y: 284 } });
  s.card({ top: 253 });
  s.room.make();
  s.seconds(2);
  near(s.at().y, 170.75, 'the name at first'); // free: 72 to 241
  s.card({ top: 152 }); // the room for "Attack!"
  s.seconds(2);
  near(s.at().y, 106, 'and with the card grown'); // free: 72 to 140, its middle
  s.card({ top: 253 }); // the hint is gone again
  s.seconds(2);
  near(s.at().y, 106, 'a shorter card moves nothing');
  s.card({ top: 236 });
  s.seconds(2);
  near(s.at().y, 106, 'nor does one that grows far below it'); // the nearest a card may come to it is 68 px: 174
  s.card({ top: 172 });
  s.seconds(2);
  near(s.at().y, 116, 'but one that comes too near'); // free: 72 to 160, its middle
});

test('the card grows while the map is still making room for it: that counts too', () => {
  const s = screen();
  s.card({ top: 253 });
  s.finger = true; // a tap counts as one for a moment longer
  s.room.make();
  s.seconds(0.1);
  s.finger = false;
  s.card({ top: 152 });
  s.seconds(0.1);
  assert.equal(s.camera.isMoving(), true, 'the first move is still on');
  s.seconds(2);
  near(s.at().y, 106, 'the name');
});

test('a map taken in hand while it is still making room stays where it is taken', () => {
  const s = screen();
  s.finger = true;
  s.card({ top: 253 });
  s.room.make();
  s.seconds(0.1);
  s.camera.panBy(0, 400 - s.at().y);
  s.seconds(0.5);
  s.finger = false;
  s.seconds(2);
  near(s.at().y, 400, 'the name, under the card');
});

test('the card grows under a press: the map waits for the finger, then makes room', () => {
  const s = screen();
  s.card({ top: 253 });
  s.room.make();
  s.seconds(2);
  s.finger = true;
  s.card({ top: 152 });
  s.seconds(1);
  near(s.at().y, 170.75, 'the name while the finger is down');
  s.finger = false;
  s.seconds(1);
  near(s.at().y, 106, 'and after it');
});

test('a map the player has taken elsewhere stays there when the card grows', () => {
  for (const [what, x, y] of [['off to the left', -40, 150], ['off to the right', 430, 150], ['under the gold bar', 195, 40], ['under the card', 195, 300]]) {
    const s = screen();
    s.card({ top: 253 });
    s.room.make();
    s.seconds(2);
    const p = s.at();
    s.camera.panBy(x - p.x, y - p.y);
    s.seconds(1);
    s.card({ top: 152 });
    s.seconds(2);
    near(s.at().x, x, `the region ${what}: across`);
    near(s.at().y, y, `the region ${what}: down`);
  }
});

test("the keyboard's cursor: a region under the open card, under a bar or off the screen comes to the middle of what is free; one in sight moves nothing", () => {
  const goes = (at, card, size = { w: 1280, h: 800 }) => {
    const s = screen({ ...size, tapped: at });
    s.camera.setBounds(null);
    if (card) s.card(card);
    s.room.reveal(s.chosen);
    s.seconds(1);
    return [Math.round(s.at().x), Math.round(s.at().y)];
  };
  const column = { top: 84, left: 900, width: 360 };
  for (const [x, y] of [[50, 120], [640, 400], [1000, 400], [1230, 750]]) assert.deepEqual(goes({ x, y }), [x, y], 'no card is open: in sight');
  for (const [what, x, y] of [['the left edge', 40, 400], ['the right edge', 1240, 400], ['the gold bar', 640, 100], ['the bottom edge', 640, 770]]) {
    assert.deepEqual(goes({ x, y }), [640, 436], `under or beyond ${what}`);
  }
  assert.deepEqual(goes({ x: 850, y: 400 }, column), [850, 400], 'beside the open card');
  assert.deepEqual(goes({ x: 1000, y: 400 }, column), [454, 436], 'under it');
  assert.deepEqual(goes({ x: 195, y: 500 }, { top: 440 }, { w: 390, h: 844 }), [195, 250], 'under a sheet');
});

test("the keyboard's cursor goes on while the map still follows it: where the next region will be counts", () => {
  const s = screen({ w: 1280, h: 800, region: { x: 30, y: 30 }, tapped: { x: 200, y: 400 } });
  s.camera.setBounds(null);
  s.room.reveal({ x: 97.5, y: 30 }); // a region at the right edge: the map goes 640 px that way
  s.seconds(0.05);
  assert.ok(s.at().x > 180, 'the one before is still in sight');
  s.room.reveal(s.chosen); // and back to it
  s.seconds(1);
  near(s.at().x, 640, 'it is not carried off the screen');
});
