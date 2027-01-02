// "Watch your conquest" (DESIGN §5.9, PLAN-PHASE20 20A): the continent as it changed hands, from the first day to today. Loaded lazily (import()) by the world
// scene, whose frame hands over while it plays: the same renderer and the same map, drawn with the owners of the moment on show; no second canvas, and the
// game's state is only read. The controls are ui/replay.js, the story is meta/timeline.js.
//
//   const replay = createReplay({ renderer, camera, sfx, reduceMotion });   document.body.append(replay.el)
//   await replay.play(replayScript(state, world, now), { state, world })     resolves once it is closed
//   replay.playing ? replay.frame(dt, t, nowMs) : ...                        every frame of the world scene
import { createReplayControls } from '../ui/replay.js';
import { drawRegionLabels } from '../render/labels.js';
import { factionColor, factionColorLight } from '../render/palette.js';
import { PLAYER_FACTION } from '../meta/state.js';
import { beginFlood, drawFlood } from './flood.js';
import { createSiteDrawer, regionLabelAnchors, frameInRect, openCameraLimits, unionBounds, HEX_MARGIN } from './worldLayers.js';
import { isNarrowScreen } from '../ui/screen.js';
import { matches as keyMatches } from '../ui/keymap.js';
import { REPLAY, WORLD_SCENE } from './timing.js';

/**
 * @param {{ renderer: object, camera: object, sfx: object, reduceMotion: () => boolean }} deps
 */
export function createReplay({ renderer, camera, sfx, reduceMotion }) {
  let script = null;
  let state = null;
  let world = null;
  let finish = null; // resolves play()
  let index = 0;
  let running = false;
  let done = false;
  let wasRunning = false; // before a hand took the bar
  let leftMs = 0; // of the moment on show
  let stepMs = 0;
  let flood = null;
  let siteDrawer = null;
  let anchors = [];
  let shown = []; // region id -> seen at the moment on show
  let hidden = [];
  let view = null; // where the camera goes
  let back = null; // where it was
  let room = null;
  const visual = { owners: [], levels: [] };

  const controls = createReplayControls({ onToggle: toggle, onSeek: seek, onClose: close });
  const still = () => !!reduceMotion();

  /** Regions the realm could see: its own and those beside them. */
  function seenWith(owners) {
    const own = (id) => owners[id] === PLAYER_FACTION;
    return world.regions.map((r) => own(r.id) || r.neighbors.some(own));
  }

  /** What the picture is about at this moment: the realm and what lies beside it. With Reduce Motion the whole continent, and nothing moves. */
  function aim() {
    const seen = still() ? world.regions : world.regions.filter((r) => shown[r.id]);
    const b = unionBounds(seen.map((r) => r.bbox));
    const bounds = { minX: b.minX - HEX_MARGIN, minY: b.minY - HEX_MARGIN, maxX: b.maxX + HEX_MARGIN, maxY: b.maxY + HEX_MARGIN };
    if (!room) room = controls.room();
    const rect = { x0: 0, y0: room.top, x1: camera.viewW, y1: room.bottom };
    view = frameInRect(camera, bounds, rect, { padding: REPLAY.paddingPx, maxZoom: isNarrowScreen(camera.viewW) ? REPLAY.maxZoomPhone : REPLAY.maxZoomDesktop });
  }

  const words = () => {
    const s = script.steps[index];
    return { title: script.title, steps: script.steps.length, index, year: s.year, count: s.count, text: done ? script.end : s.text, playing: running, done };
  };

  /** Shows a moment; `flows`: as part of the story, with the colour flooding in, or at once (the bar, Reduce Motion). */
  function show(i, flows) {
    const nowMs = performance.now();
    const before = shown;
    index = i;
    const s = script.steps[i];
    shown = seenWith(s.owners);
    hidden = world.regions.filter((r) => !shown[r.id]).map((r) => r.id);
    leftMs = i === 0 ? REPLAY.openingMs : stepMs;
    flood = null;
    if (flows && !still()) {
      const keep = world.tiles[world.settlements[world.regions[s.region].keep].tile];
      flood = beginFlood(world, s.region, s.from, nowMs, { owner: s.owners[s.region], msPerHex: REPLAY.floodMsPerHex });
      renderer.fx.spawn('shockwave', keep.x, keep.y, { color: factionColor(s.owners[s.region]), growth: 4.5, duration: 0.7, thickness0: 0.12, thickness1: 0.03 });
      if (s.kind === 'capital') renderer.fx.spawn('burst', keep.x, keep.y, { color: factionColor(PLAYER_FACTION) });
      for (const r of world.regions) if (shown[r.id] && !before[r.id]) renderer.clouds.revealRegion(r.id, nowMs);
    }
    if (flows) sfx.play(s.kind === 'lost' ? 'lost' : 'capture', { volume: REPLAY.volume, pitch: 0.92 + 0.3 * (i / script.steps.length) });
    controls.update(words());
    room = null; // the line may take one row or two
    aim();
  }

  /** Play and pause. The picture (`byPicture`) does not begin the story again: who taps it at the end wants to look, or to leave. */
  function toggle(byPicture) {
    if (done && byPicture) return;
    if (done) { done = false; running = true; renderer.clouds.stopReveals(); show(0, false); return; }
    running = !running;
    controls.update(words());
  }

  /** The pause key, wherever the focus is: a mouse's press leaves none on the button it pressed (main.js). A button that has it answers the key by itself. */
  function onKey(e) {
    if (!keyMatches('pause', e) || e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.target?.closest?.('button')) return;
    e.preventDefault();
    toggle();
  }

  /** The bar: any moment, at once. The story waits while the hand is on it and goes on from there. */
  function seek(i, letGo) {
    if (!letGo && running) { wasRunning = true; running = false; }
    done = false;
    if (i !== index) { renderer.clouds.stopReveals(); show(Math.max(0, Math.min(script.steps.length - 1, i)), false); }
    if (letGo && wasRunning) { wasRunning = false; running = true; }
    controls.update(words());
  }

  function close() {
    if (!finish) return;
    const f = finish;
    finish = null;
    running = false;
    flood = null;
    renderer.clouds.stopReveals();
    window.removeEventListener('resize', measure);
    window.removeEventListener('keydown', onKey);
    document.documentElement.removeAttribute('data-ending');
    controls.el.hidden = true;
    camera.x = back.x; camera.y = back.y; camera.zoom = back.zoom;
    script = null;
    f();
  }

  const measure = () => { room = null; if (script) requestAnimationFrame(() => { if (script) { room = null; aim(); } }); };

  /** Plays the story; resolves once it is closed. */
  function play(next, realm) {
    if (finish) return Promise.resolve();
    script = next;
    state = realm.state;
    if (world !== realm.world) { world = realm.world; siteDrawer = createSiteDrawer(world); anchors = regionLabelAnchors(world); }
    camera.cancelFlight();
    back = { x: camera.x, y: camera.y, zoom: camera.zoom };
    stepMs = Math.max(REPLAY.minStepMs, Math.min(REPLAY.maxStepMs, REPLAY.storyMs / Math.max(1, script.steps.length - 1)));
    document.documentElement.setAttribute('data-ending', ''); // the game's own controls step aside (styles/components/crown.css)
    controls.el.hidden = false;
    window.addEventListener('resize', measure);
    window.addEventListener('keydown', onKey);
    room = null;
    done = false;
    running = true;
    shown = [];
    controls.update({ title: script.title, steps: script.steps.length, index: 0, year: '', text: '', count: '', playing: true, done: false });
    show(0, false);
    openCameraLimits(camera);
    camera.x = view.x; camera.y = view.y; camera.zoom = view.zoom;
    return new Promise((resolve) => { finish = resolve; });
  }

  function advance(dt) {
    if (!running) return;
    leftMs -= dt * 1000;
    if (leftMs > 0) return;
    if (index < script.steps.length - 1) { show(index + 1, true); return; }
    running = false;
    done = true;
    if (script.whole) sfx.play('victory', { volume: REPLAY.volume });
    controls.update(words());
  }

  /** One picture of the map, in the world scene's place. */
  function frame(dt, t, nowMs) {
    advance(dt);
    openCameraLimits(camera); // the map's own limits come back with it (a turned phone sets them again)
    const k = still() ? 1 : 1 - Math.exp(-dt / REPLAY.cameraSec);
    camera.x += (view.x - camera.x) * k;
    camera.y += (view.y - camera.y) * k;
    camera.zoom = Math.exp(Math.log(camera.zoom) + (Math.log(view.zoom) - Math.log(camera.zoom)) * k);

    const { ctx } = renderer;
    const { owners } = script.steps[index];
    const tm = still() ? 0 : t;
    const visible = (id) => shown[id];
    for (let i = 0; i < owners.length; i++) {
      visual.owners[i] = shown[i] ? owners[i] : -1; // as on the map: nothing of a rival's shows through the clouds
      visual.levels[i] = owners[i] === PLAYER_FACTION && state.prosperity ? state.prosperity[i] | 0 : 0;
    }
    visual.owners.length = owners.length;
    visual.levels.length = owners.length;
    if (flood) { visual.owners[flood.regionId] = flood.oldOwner; visual.levels[flood.regionId] = 0; }

    renderer.beginFrame(camera);
    renderer.terrain.draw(ctx, camera, visual.owners, visual.levels);
    renderer.terrain.drawGlints(ctx, camera, tm);
    renderer.clouds.drawShadows(ctx, camera, tm);
    flood = drawFlood(ctx, camera, renderer.fx, flood, nowMs);
    if (renderer.sea) {
      const own = (id) => owners[id] === PLAYER_FACTION;
      renderer.sea.drawLanes(ctx, camera, { usable: (l) => own(l.regionA) && own(l.regionB), visible: (id) => id >= 0 && !!shown[id], color: factionColorLight(PLAYER_FACTION), t: still() ? undefined : t });
      renderer.sea.drawHarbours(ctx, camera, { ownerOf: (id) => visual.owners[id], visible: (id) => id >= 0 && !!shown[id], t: still() ? undefined : t });
    }
    siteDrawer.draw(ctx, renderer, camera, owners, tm, visible, { hideHamlets: camera.zoom < 12 });
    renderer.fx.update(dt);
    renderer.fx.draw(ctx, camera);
    renderer.clouds.draw(ctx, camera, hidden, tm, nowMs, 1);
    renderer.daylight.draw(ctx, camera, { sites: siteDrawer.order, visible, t: still() ? undefined : t });
    const r = world.regions[script.steps[index].region];
    const zoom = Math.max(REPLAY.nameZoom, Math.min(camera.zoom, WORLD_SCENE.labelFadeStartZoom)); // the name of the region it is about: written as if the map were this near, to be read
    drawRegionLabels(ctx, { worldToScreen: (x, y) => camera.worldToScreen(x, y), zoom, viewW: camera.viewW, viewH: camera.viewH },
      [{ x: anchors[r.id].x, y: anchors[r.id].y, name: r.name, regionId: r.id, priority: 0 }]);
  }

  return {
    el: controls.el, play, frame, close,
    get playing() { return !!finish; },
    /** Checks: where it stands. */
    get index() { return index; },
    get running() { return running; },
    get done() { return done; },
  };
}
