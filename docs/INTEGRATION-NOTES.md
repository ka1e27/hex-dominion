# Integration notes — what each module actually exports and the gotchas

Collected by the lead from the module engineers' final reports, then corrected by the integration
engineer against the running game. Where this file and `ARCHITECTURE.md` disagree, this file
describes the code as built; fix the code or this file, never leave them disagreeing.

## World (`game/world/generate.js`, `game/core/*`)
- `generateWorld(seed, opts?) → World` (ARCHITECTURE §4). ~70–100 ms for 48×36.
- `tile.cost` is FINAL: terrain cost, + river penalty, replaced by road cost on road tiles
  (bridges). Nothing downstream adds river/road logic.
- `region.faction` is the ORIGINAL owner; live ownership is `state.owner[regionId]`.
- `hexDistance(q1, r1, q2, r2)` takes four scalars. `lineBetween(a, b)` takes `{q, r}`.
- `core/format.js`: `formatNum` (3 significant digits: 950, 1.23K, 12.3K, 123K, 1.20M),
  `formatRate`, `formatDuration`, `formatPct`. `core/rng.js`: `createRng`, `hash32`.
- Round 2 added `game/world/{connectivity,rivers,lakes,perks}.js`. Inland lakes are
  `terrain: 'shallows'`, `land: false`, inside the landmass. Only rival sectors are guaranteed
  contiguous (the Free Folk may not be).
- **`tile.height` on WATER tiles is plain noise, not depth.** Never shade the sea from it (see
  "Water" below).

## Camera (`game/render/camera.js`)
- `createCamera({minZoom, maxZoom})`; fields `x, y, zoom, viewW, viewH, shakeX, shakeY`.
- `resize, worldToScreen(x, y, view?), screenToWorld, visibleBounds(margin), panBy, zoomAt(factor, sx, sy),
  setBounds(bounds|null, padding), cover(right, bottom), setZoomLimits, fitZoom(bounds, paddingPx),
  flyTo({x,y,zoom}|{bounds,padding}, ms, ease) → Promise<{cancelled}>, fitTo, cancelFlight,
  fling, isMoving, update(dt)`.
- Pointerdown / pan / zoom cancels an in-flight `flyTo` (always resolves, never rejects).
- `cover(right, bottom)`: a card lies over so many px at the right (a column) or at the bottom (a phone's sheet) of the view. The eastern and the southern pan limit then go by the middle
  of what it leaves free, or a region at that edge slides back under its own card. `scenes/cardRoom.js` says it in every frame, before `update`; `setBounds` forgets it, so no other
  scene inherits it (17AJ, 17AK).
- `goal()`: `{x, y, zoom, ms}` the view that a flight under way will end with and the ms it has left; without one, the view as it is. Whoever wants something in sight asks for its place THERE
  (`worldToScreen(x, y, camera.goal())`) and flies on at that zoom: judged by the view of the moment, a second flight cuts the first one short halfway (17AK).
- **`camera.resize(w, h)` must be called whenever the canvas size changes and before anything asks
  `fitZoom`** (`main.js` does it in `doResize`, and `renderer.beginFrame` re-syncs it every frame).
- **`fitZoom` TRAP:** it clamps its result to the CURRENT zoom limits. A scene entering with the
  previous scene's limits still active gets a wrong "fit". Every scene first calls
  `openCameraLimits(camera)` (`scenes/worldLayers.js`: `setBounds(null)` + limits 0.05..200), asks for
  the fit, then sets its own limits. `flyTo` also clamps its target zoom to the limits.
- **Shake: use `fx.shake()` / `fx.shakeOffset()` (canonical, has per-event duration).
  Ignore `camera.shake`.** `renderer.beginFrame(camera, fx.shakeOffset())` translates all following
  drawing; never feed the offset into hit testing. It moves by whole device pixels, and two pictures that are laid
  edge to edge meet on one (`arenaLayer.js` drawDim): a column that each of them covers in part is a line over the
  whole screen (PLAN-PHASE18 18H). What belongs to the screen and not to the land (mists, Night, snow) calls
  `unshaken(ctx)` (`spriteCache.js`) between save and restore; what lies round the arena reaches 24 px past the view.
- Derive zoom limits from the framing at scene entry (world: `0.85 × fitZoom(world.bounds)`; battle:
  0.75× / 1.3× the arena framing, capped 70 desktop / 50 phone).

## Input (`game/input/pointer.js`, `game/input/clock.js`)
- `createInput(canvas, camera, handlers) → { setEnabled, destroy }`. The `handlers` object is
  captured by reference: scenes rebuild its keys on enter (`main.js` exposes it as `input.handlers`).
- Handlers: `onHover(sx,sy,wx,wy)` · `onTap(sx,sy,wx,wy,{button,shift,pointerType})` ·
  `onLongPress(...)` (never for a mouse; `false` = nothing to do there, and the press stays a tap: with any other answer, or none, no tap follows) ·
  `canStartDrag(wx,wy,{pointerType,button,shift,ctrl,alt}) → 'send'|'lasso'|'pan'` (falsy = pan; asked at EVERY pointerdown, also of a tap: it answers and changes
  nothing, PLAN-PHASE18 18N) · `onDragStart(kind, sx,sy,wx,wy)` (the finger has moved: ORIGINAL down point) ·
  `onDragMove(kind, sx,sy,wx,wy)` · `onDragEnd(kind, sx,sy,wx,wy,{cancelled})` · `onCancel()` ·
  `onKey(key, event)`. 'pan' drags are handled by the input layer itself (with fling, by the last 120 ms before the release: held still first, no glide).
- Two fingers always become pan/pinch and cancel a send/lasso (`cancelled: true`).
- A trackpad's pinch arrives as `wheel` events with `ctrlKey` and deltaY = -100 ln(scale) in small steps (`trackpadPinch`: pixels, under 40 a step; a wheel's notch with Ctrl held is larger and keeps the wheel's
  speed), in Safari on a Mac as `gesturestart` / `gesturechange` with `scale` since the start (`onGesture`: around the last place of the mouse, never while a pointer is down, because an iPhone sends them beside
  its fingers' pointers). PLAN-PHASE18 18O.
- `createClock().tick(nowMs) → dt` (clamped 0.25 s); `createFixedStepper(step, cap=12)
  .advance(dt, speed, stepFn) → alpha`. `alpha` is the fraction of the NEXT tick already elapsed.
- **Hit-test settlements in SCREEN space**: project the anchor with `worldToScreen`, then
  test the click against the sprite's screen box (extended upward for tall sprites) with a
  zoom-independent tolerance (`max(minWorld, 26px / zoom)`). Pass anchors lifted by the tile's
  elevation (`y - elevOffset(tile, 1)`), because that is where the sprite is drawn.
- Tile picking on the world map must honour raised tops: `scenes/worldLayers.js pickLandTile`
  tries the cell under the pointer and the cells whose raised face could cover it; the frontmost
  (largest row) wins, matching draw order.

## Art (`game/render/palette.js`, `tiles.js`, `sprites.js`, `clouds.js`)
- **Elevation contract:** everything except the tile-taking terrain calls is elevation-
  agnostic. For tints, edges, settlements, banners, badges, squads, rings, pass
  `topY = cy - elevOffset(tile, s)` (in world units: `elevOffset(tile, 1)`). `drawCoastFoam` is
  drawn at the unshifted baseline `cy`.
- Per-frame order: blit chunks → `drawWaterGlints` on visible water tiles (sparse) → territory →
  cloud shadows → settlements → banners → squads → fx → cloud puffs → labels.
- Settlements: `drawSettlement(ctx, type, cx, topY, s, faction, {highlight, selected, dim})` —
  cache the plain sprite per (type, faction, s-bucket). `drawSettlement` draws NO flag: draw
  `drawBanner(ctx, x + BANNER_ANCHOR[type].dx*s, topY + BANNER_ANCHOR[type].dy*s, s*0.46, faction,
  t, {phase})`. **Always pass a STABLE `phase`** (site id / tile index): without it drawBanner
  derives its flutter from the banner's SCREEN position and flags shimmer while the camera pans.
  `drawSquad(..., dirX, dirY, {phase})` takes the same option. The integration layer renders site
  banners from baked 36-frame strips (`render/sites.js`) instead of redrawing them each frame.
- `drawTroopBadge(ctx, x, y, count, faction, s, {pulse, h})` (`h`: its height in px; without it, the size of its settlement: see "The troop numbers of the map" at the end), `drawDragArrow(ctx, x1, y1, x2, y2,
  color, t)`, `drawRangeCircle`, `drawEmblem`, `drawSelectionRing`.
- Hills' colour is deliberately overridden to `#7e9450` (DESIGN's swatch was lighter than grass).
  `drawHexTint` blends with 'overlay' — which only works against real terrain pixels (see
  Territory: it is baked INTO the terrain chunk, or blitted with 'overlay' when live).
- Clouds: `makeCloudField(seed, bounds) → puffs`, `getPuffSprite(radiusPx, seed) →
  {canvas, size, radius}` (cheap blits), `drawCloudPuff` for a few hero puffs, `drawCloudShadow`.
  The sprite's baked size is `size`, its puff radius `radius` px: draw it at
  `size * wantedRadius / radius`.
- Bake cost: ~26 ms / 2000 tiles at s=14, ~30 ms at s=36.

### Terrain chunks: the PARTITION recipe (`render/terrainCache.js`)
The original "one canvas per 8×8-tile block, each starting with an opaque ocean base and a margin"
recipe is WRONG: a later chunk's opaque margin paints ocean over its neighbour's land and raised
mountain tops get clipped, leaving dark blocks along chunk borders. What ships:
1. The chunk grid is a rectangular partition of the WORLD PLANE (8 tiles wide/high, plus `SEA_PAD` = 8
   units of open sea on every side of the tile grid).
2. A chunk bakes EVERY tile whose drawing can touch its rect (reach `LAND_REACH`: 1.5 sideways, 2.9 up, 1.3 down),
   in global row-major order, onto a canvas of the rect plus a 2 px overscan. Every pixel therefore
   comes from the same draw sequence a single whole-world render would use; neighbours overlap by
   a few identical pixels, so there are no seams.
3. Per chunk: sea (see Water) → land tiles: `drawTileBase` → `drawCoastFoam` → `drawRiver` →
   `drawRoad` → `drawFarmFields` (the plots of a land tile next to a hamlet/village/town: `farmPlots`, `render/fields.js`) → `drawTileDecor` (keeps off road, river and plots: `clearings.js`) →
   territory (tint, bands, borders: `render/territory.js`).
4. Buckets are DEVICE px per world unit (8, 11, 16, 22, 32, 45, 64, 90 = `BUCKETS`), so DPR 2 gets a sharp
   bake. A chunk is blitted at the exact zoom (`zoom / bucket`); rebakes to a new bucket only happen
   once the zoom has been still for 0.16 s, time-boxed (7 ms/frame); ownership-change rebakes are
   time-boxed too (9 ms, at least one chunk/frame). A pixel budget (46 MP, 24 on a phone or tablet) lets go of the
   chunks seen longest ago, never of one in view. A chunk that comes into view while the camera zooms out is baked at the
   smaller of the bucket in use and the one it is seen at.
5. `terrain.draw(ctx, camera, owners)`: `owners` is region id → faction (`-1`/missing = no
   territory). Territory is baked into chunks keyed by an owner signature. Fogged regions and the
   region under attack are passed as `-1`.

### Off-screen canvases (`render/canvas.js`; PLAN-PHASE17 17AB, 17AC)
An iPhone or iPad up to iOS 16 allows all canvases of a page together 224 to 384 MB and then answers null to `getContext('2d')`; a canvas that is
only dropped still counts until the garbage collector comes by, minutes later. So whatever keeps a baked picture goes by this:
- **Make** it with `makeCanvas(w, h)`, which counts it for all caches of the page together, never with `new OffscreenCanvas` or `createElement('canvas')`. Take its
  context with `contextOf(canvas)`: it answers null when the browser refuses. Then leave that picture out of this frame (keep the old one if there is one), never throw,
  and ask again in the next frame. A picture put together from others asks for all of them first: one refused, and the next one may fit all the same.
- **Give it back** with `freeCanvas(canvas)` or `freeAll(map)` at the moment it is replaced, evicted or no longer needed. A canvas that was given back has no
  size, and drawing it throws: take it out of every list first (`sites.js` keeps two).
- **On a phone or tablet** (`setHandheld`, told by `main.js` at boot: more than one touch point) `roomLeft()` counts down from 48 MP. A cache that can spare pictures
  registers with `giveWay(fn)` (the land does), and `makeCanvas` asks it before it makes one there is no room for. `onHandheld()` picks the smaller budgets of the other caches.
- **After a refusal** `renderer.beginFrame` sees `refusals()` changed and calls `makeRoom()`: everything that is not in view goes, and the allowance is 15 % below what was held.
- **At the end:** a cache made for one world has `dispose()`; `renderer.setWorld` and `renderer.dispose` call them all. The saved picture of the map is drawn by a renderer of its own;
  `renderWorldImage` throws when anything was refused meanwhile (no picture rather than one with holes), and `saveTapestry` answers `{ ok: false }`.
- **After a loss** (the browser's graphics process was started again: every canvas is blank for good) `losses()` has changed: by the event `contextrestored` of any canvas that `contextOf` has seen, or by
  a look at the land's parts (`lookForLosses`, every 5 s where the browser has no such event, and in every browser after 5 s without a frame; it answers false when there is no room for its
  own small canvas: `makeRoom()`, and once more). `renderer.beginFrame` then drops everything baked, and the frame bakes what it needs. **Whatever paints a canvas once and keeps it** outside these caches (the rival's seal, the icons of the region card) has `losses()` in the key
  it paints by, and in whatever decides that it is asked at all (the card's `update` leaves out data it has shown already). A part of the land must stay opaque in its middle, or it is taken for lost.
- `terrain.stats().holes` says how many parts of the last frame's view were not there. `render.canvasMemory.test.js` holds each of these rules; `ROBUST_ONLY=8` plays a
  phone, a tablet and a page that may hold only 60 MB, with dropped canvases counted for good; `ROBUST_ONLY=9` empties every canvas of a running page.

### Water (`render/seaField.js`; `tiles-water.js` is no longer used for the baked sea)
`drawWaterSplat` shades from `tile.height`, which on water is noise (unrelated to the coast), and
overlapping radial splats leave a faint honeycomb (coverage differs between tile centres and
corners). `seaField.js` instead gives every water tile a depth from its hex distance to land
(turquoise shallows with a surf band hugging every shore → deep blue offshore, plus the world's own
noise as gentle variation), on an extended grid so the depth keeps deepening past the map edge,
smooths it over a global 6-samples/unit lattice and paints each chunk's slice as a small image scaled
with bilinear smoothing. It is a function of WORLD position only, so chunks agree exactly and the open sea outside the
world (`renderer.beginFrame` fills the same vertical gradient) is indistinguishable from the sea inside.

### Territory (`render/territory.js`)
- Player and rivals: moderate 'overlay' tint (weaker on mountain/snow so rock does not turn purple)
  plus a whisper of flat colour (overlay alone turns azure-on-grass teal), an inner BAND about 0.38 hex
  deep along every edge facing another owner or the sea (owner's light colour, fading inward), and a
  3 px border with a dark hairline. Rivals get a slightly weaker band. Free Folk: 2 px border only.
  Same-owner region seams: thin dashed light lines.
- Live (battle) territory uses the same code through `drawTerritory(target, world, tiles, ownerOf, ...)`
  into two transparent canvases (`tint` blitted with 'overlay', `over` normally): `render/arenaLayer.js`.
- **Fog hides territory:** the world scene passes `-1` for every region that is not revealed (unless its
  clouds are still parting), so no border or tint shows through the mists.

### Frontier / selection overlays (`render/overlays.js`)
- Region outlines are continuous closed loops in a cached `Path2D` (world units, on the raised tops).
- Frontier regions: a soft cream-gold glow BAND ~0.36 hex deep inside the border (never a fill; gold
  alone vanishes on sand and collides with the Amber Horde), a dark casing and a dashed cream core,
  baked once per region and bucket into a small bitmap; the pulse (0.35 ↔ 0.85, 2.2 s) is just the
  `drawImage` alpha. Doing this live (clipped wide strokes over a many-segment path) cost ~10 ms per
  frame on a hi-dpi GPU. The selected region is drawn live in gold with a light fill.
- **Region outline states (all intentional; one state per look, so a colour tells you which):** frontier = cream-gold dashed
  band, pulsing; **selected** = bright gold outline (`#ffe9a6`, breathing) with a soft gold inner glow, drawn live;
  **hover (desktop mouse only)** = `drawHover`: a +8% white tint (`WORLD_SCENE.hoverBrighten`) and a thin CREAM-WHITE rim
  (`rgba(255,250,235,0.9)`, 2 px over a dark casing). A plain white outline on a region with no card open is therefore the
  hover rim, not a bug: the pointer is resting on it (touch has no hover). The `hook3-living-level3.png` frame showed it
  on Thistlefield because the screenshot tour clicked the region twice (select, deselect) and left the mouse there; the
  tour now parks the pointer over the sea before that frame. No other region state draws a white tint or outline (the conquest
  flood and a just-conquered region are the owner tint and border).

### Fog (`render/cloudLayer.js`)
Hidden regions get a milky haze over their silhouette plus a dense bank of puff sprites, composed
at HALF resolution into an offscreen buffer and blitted once (fog is soft; this is a third of the fill
cost on hi-dpi). Reveal: puffs scale ×1.6 and fade over 1.4 s, staggered.

## FX + audio (`game/render/fx.js`, `game/audio/sfx.js`)
- `createFx({maxParticles, reduceMotion}) → { spawn(kind, x, y, opts), update(dt),
  draw(ctx, cam), shake(strength, duration), shakeOffset(), setReduceMotion, clear, count }`.
  World units in; `cam` needs `worldToScreen` and `zoom`.
- Kinds: dust, sparks, burst, shockwave, floatText, coins (`opts.toScreen`), embers, smoke,
  scorch, arrow (`opts.to`), fireball (`opts.delay`, self-explodes), confetti, ripple, levy,
  shield (`opts.duration`), rally (`opts.to`), and (round 2) `telegraph`, `fireBloom`, `flood`.
- Round-2 options: `telegraph` is auto-spawned with every `fireball` unless `opts.telegraph:
  false`; `fireball` takes `radius` and `telegraphColor`; `burst` takes `flashSize`, `ringGrowth`,
  `sparkleCount`; `sparks` takes `dustCount`, `dustColor`; `floatText` `size` is a true multiplier;
  `shockwave` takes `growth`, `duration`, `thickness0/1`, `alpha`.
- Deterministic FX QA: stub `requestAnimationFrame`, spawn into a fresh fx instance, `update(0.05)`
  N times, draw once, screenshot.
- `createSfx() → { unlock(), play(name, {volume, pitch, pan}), setMuted, isMuted, setVolume }`.
  Cues: send clash capture lost arrow fireball rally bulwark march levy coin upgrade click
  hover victory defeat reveal error. Call `unlock()` on every press: it does nothing while the sound is on.
- Event mapping: send → dust at source (+`send` sfx for the player only); clash → sparks
  (+ small shake if the player is involved) + `clash`; capture → burst (new owner colour) +
  shockwave + floatText + shake + `capture`/`lost`; arrow → arrow fx + `arrow`; power rally →
  rally fx from each player site to the target + `rally`; bulwark → shield + `bulwark`;
  march → `march`; levy → levy fx on each player site + `levy`; firestorm → fireball at
  (x, y) with delay + `fireball`; surrender → staggered burst + shockwave per site;
  end win → confetti + `victory`; end lose → `defeat`.

## Meta (`game/meta/*`)
- `state.js`: `createGame(seed, world, now)`, `resetRegions`, `PLAYER_FACTION`.
- `economy.js`: `regionIncome`, `incomePerSec(state, world)`, `tickIncome(state, world, dt)`,
  `offlineEarnings(state, world, now)` — **mutates** (adds gold, advances `lastSeen`) and
  returns `{seconds, gold}`; `bounty`.
- `upgrades.js`: `UPGRADES`, `UPGRADE_TABS`, `POWER_IDS`, `upgradesByTab`, `levelOf`,
  `upgradeCost`, `canBuy`, `buy`, `buyMax`.
- `progression.js`: `playerBattleStats`, `enemyBattleStats`, `frontier`, `revealed`,
  `conquer(state, world, id, now) → {bounty, perk, decapitated?}` (does NOT touch battle
  counters — the integration layer updates battlesWon/Lost, surrenders, settlementsTaken,
  troopsSent), `difficulty`, `perkTotals`, `canFoundDynasty`,
  `foundDynasty(state, newSeed, world?)`.
- `save.js`: `serialize, deserialize, exportCode, importCode, recordOfCode, saveTo(storage, state),
  loadFrom(storage), hasValidOwnerTable`, key `'hexdominion.v2'`. **`deserialize`, `importCode` and
  `loadFrom` return `null` for anything that is not JSON, not an object or has no valid owner table**
  (a non-empty array of non-negative integers) — never a blank default state. Missing OPTIONAL
  fields still migrate to defaults; `migrate(raw)` itself stays tolerant.
  **Every top-level state field must be carried by `withDefaults`** or it is silently dropped on save/load
  (this is what turned 4 round-trip tests red when `crowns`/`metFactions` landed). It now carries
  `crowns` (per region: null or three booleans), `metFactions` (unique non-negative ints), `intel`
  (`sanitizeIntel`) and `prosperity` (small non-negative ints, junk becomes 0), each with junk-proofing
  tests in meta.save.test.js; `resetRegions` gives a new realm/dynasty `intel: {}` and `prosperity: []`.
  Adding a field means: default in `state.js`, sanitiser in `save.js`, a round-trip test.

## UI (`game/ui/*`, `game/styles/main.css`)
- Link `game/styles/main.css` (then `game/app/app.css`, the integration layer's own positioning:
  region-card dock, title scrim, battle extras); needs `<div id="ui">` (CSS makes it fixed, inset
  0, pointer-events none; children opt in). `.reduce-motion` class on `<html>`.
- `base.css`: `:where(#ui *) { pointer-events: auto }` is a ZERO-specificity default so a component's
  own `pointer-events: none` (`.coach`, `.tooltip`, ...) wins; `.passthrough, .battle-hud, .toasts,
  .coach-ring` are declared `none` there. **It turns the CONTENTS of such a layer back on**, one element at a time: words in it need
  a rule of their own (the last one there: a hint, "Paused", a battle's banners, the reason of a refused send), or they swallow the press meant for the map (17V). A global `[hidden] { display: none !important }` lives there too
  (the kit shows/hides panels with the `hidden` attribute).
- Components: `createHud({onCouncil,onRealm,onSettings})`, `createRegionCard({onAttack,
  onSurrender})`, `createCouncil({onBuy,onBuyMax,onClose})`, `createBattleHud({onSendFraction,
  onPower,onPauseToggle,onSpeed,onRetreat})`, `createResults({onContinue,onRetry,
  onBackToMap})`, `createTitle({onContinue,onNewRealm,onSettings})`, `createModal`,
  `createToasts()` (each `update` pushes a toast), `createSettings({...})`,
  `createRealm({onFoundDynasty,onClose})`, `createCoach({onDismiss})` (`update({visible,
  text, target:{x,y}|{el}})`), `createWelcome({onCollect})`, `createDevPanel({...})`,
  `createTooltip()`. All return `{ el, update(data), destroy() }`; exact data shapes are in
  each file's JSDoc.
- **THE CLICK RULE (found three times: region card, intel panel, battle HUD).** A real press is pointerdown then
  pointerup 60-150 ms later. If a UI refresh REPLACES the element under the pointer in between (a button, or the icon
  or text node inside it), the browser fires no click at all: the press just does nothing. Anything a player can press
  must survive refreshes: build once, then patch: words with `setText(el, words)` of ui/dom.js, which writes INTO the text
  that is there (Safari drops the click when the text was replaced, even by the same words, PLAN-PHASE17 17X: `textContent =`
  is for what is being built, and for a live region that says the same thing again); an icon only when its NAME changes, e.g.
  the `setIcon` helper in battleHud.js / regionCard.js. The battle HUD used to rebuild every
  power button's icon and the pause icon every 66 ms, so most real presses on Rally, Firestorm and Pause were lost
  (`element.click()` in a test still worked, which is why nothing caught it). tools/check.mjs has `pressAudit`:
  N presses held 130 ms while the game refreshes, muted handlers, and every press must arrive as a click.
- **Region card is built once and patched in place** (`regionCard.js`): the world scene refreshes it about
  once a second, and anything that recreated its buttons could land between pointerdown and pointerup and
  swallow the click (Attack included: the click then targets the container). Text/styles change only when
  they differ, the buttons and mounted child components (crown row; later the intel panel) are never
  recreated, an update whose data is identical to the last does nothing, and Attack / Accept Surrender are
  two persistent buttons whose `hidden` flips (query `.region-card-action:not([hidden])`). check.mjs holds
  the press 150 ms with a forced refresh in the middle and asserts the button node survived.
- Crowns and leaders (docs/briefs/crowns-leaders-hookup.md, wired): `results.js` takes `crowns, parSec,
  crownBonus, bonusPct, firstVictory` (crown row + one static caption on the FIRST victory card only, no coach
  z-index games); the frontier card shows three open medals on desktop and one "Par 1:00 · crowns +N% bounty
  each" line on the phone sheet (both in the DOM, CSS picks; N is NEVER typed: `game/app/crownCopy.js` derives `CROWN_BONUS_PCT` from
  `BOUNTY_FRACTION_PER_CROWN` in `game/config/crowns.js`, the scenes hand it to the cards as `crownBonusPct` / `bonusPct`, `ui.crowncopy.test.js`
  guards against a typed number and `tools/check.mjs` reads the same config value from the page and compares it with the desktop label, the phone
  line and every earned medal tag); owned cards show the earned crowns (no row when
  the region has no crowns record); the Realm panel has "Crowns, lifetime" and "Dynasty crowns"; labels wear
  pips (0.72 x label font, 11-16 px, travel with their label in the collision pass). `services.speak(trigger,
  factionId, regionId, scope)` is the one gate for leader lines (setting, hint on screen, once per battle,
  15 s gap; `keepLost`/`decapitation` are gap-exempt) and returns the line or null; `ui.coach.update` is
  wrapped so a hint hides a banner, and the banner is hidden on every scene change (it is placed under the
  chrome of the scene it spoke in). Starting neighbours are seeded as met on entering the world.
  `coach.update({ avoid })` and a point target's `side: 'up'|'down'` keep bubbles off what they would cover.
- Scout and Sabotage (docs/briefs/intel-hookup.md, wired): `regionCard` mounts `intelPanel` under the difficulty bar
  (frontier only; data `intelPanelData`, callbacks `onScout`/`onSabotage` on `worldScene`). The panel patches its own
  DOM; its button labels/costs are rebuilt only when the value changes (a rebuild between pointerdown and pointerup
  would swallow the click, same trap as the card). World scene: `derived.scouted` (300 ms refresh) feeds
  `drawScoutedGarrisons` (badges, zoom fade 8 to 11; forced for the SELECTED region) and the
  weak-point ring (selected scouted region only); `labels.js` draws the torch right of a sabotaged region's name
  (reserved in the collision box, flickers unless Reduce Motion). Toasts on scout/sabotage; the `scouted` leader
  line speaks on purchase, `sabotaged` speaks at the BATTLE START and replaces `battleStart`/`capitalBattleStart`,
  with a "Your agents weakened the garrisons (-N%)" toast when the fight goes live (not on resume). Intel clears on
  conquest: `clearRegionIntel` is called in `world.onSurrender` and `battle.onResultsContinue` right after
  `conquer()` (progression.js untouched; harmless if balance later calls it inside `conquer`), and on a new realm or
  dynasty through `resetRegions`. The difficulty bar does not move after a sabotage until balance applies
  `sabotageTroopMult` in `enemyBattleStats`. When a purchase makes the card higher, the map makes room for its region again (`scenes/cardRoom.js`, 17AJ).
- Region card layout budget (phone sheet, 390 x 844): the owner chip sits in the header row (name, owner, tier),
  income and bounty share one wrapping row, rows use an 8 px gap below 640 px, bar labels read "Your power / Their
  strength" (weighted power, not troop counts), and the dock scrolls under its cap. Measured: unscouted 40 %,
  scouted about 50 %, maxed sabotage about 48 % of the screen height.
- Results: zero stats ("0 lost", "0 killed") are muted neutral, never red (`.results-stat.is-zero`). The phone Realm
  panel sits under the HUD bar and scrolls its body (it used to cover the HUD).
- Battle HUD: power buttons take `shortName` (phones, CSS at <= 640 px, show Rally / Storm / Bulwark /
  March / Levy instead of an ellipsis); below 840 px the region pill drops under the button cluster in a
  compact two-line form, and up to 960 px the Retreat button loses its word (they collided at 640-800 px).
- Round-2 additions: `battleHud.update()` `powers[i]` also takes `name`, `cooldownSec` (remaining
  seconds) and `armed` (target-picking pulse); `hud.update()` takes `pulse` (big gold flash; also
  automatic on ≥ 5 % jumps) and `quiet` (idle drift: no pulse or flash at all; tiny changes apply
  directly, a running roll is re-aimed instead of restarted — feed it every few hundred ms);
  new `lock` icon; `ui/format.js` `shortNumber` delegates to `core/format.js` `formatNum`; the UI
  gallery has `?bare=1&mode=<kit|composition|battle|title>` for chrome-free shots.
- `coach.update()` is safe to call every frame (it only swaps text/target; the placement loop starts
  and stops with visibility). A screen POINT target gets a fixed-size ring, an element target a ring
  sized to it — point at a full-width button by point, not element. `update({ avoid: el })` lifts the
  bubble clear of an element it would cover (the battle's Rally hint keeps off the send-fraction bar).
- battleHud owns keys 1–4 and the power hotkeys (Q W E R T) on a `window` keydown listener that is live in
  EVERY scene: the battle scene's callbacks must guard for "no battle active". battleHud/settings/realm
  append their own confirm modals to `document.body`.

## Battle (`game/battle/*`)
- Contract: ARCHITECTURE §6 (`buildArena`, `createBattle`, `step`, `issue`, `squadPosition`,
  `previewSend`, `estimateDifficulty`). Read `game/battle/sim.js` for the final export list and event
  payloads. `sim.js` never calls the AI: each tick `issue()` the commands `think(battle, battle.t)` returns,
  then `step()` at `TICK_SEC`.
- **`squadPosition(battle, squad, alpha)`: `alpha` OVERRIDES the squad's progress along its current
  segment. It is NOT a tick-interpolation factor.** `render/units.js` snapshots positions before each
  step and lerps "then" → "now" by the stepper's alpha itself.
- `battle.events` is cleared and refilled by every `step()`: send, clash, clashEnd, assault, capture
  (`{site, from, to, x, y}`), arrow, power, firestorm, surrender (`{sites}`), end. On a win the same
  step emits capture (keep) → surrender → end, and the sim has ALREADY flipped every site: the scene keeps
  a per-site owner snapshot from just before the tick to stage the cascade and flood.
- Squads carry `to` (site id) and `path` (tile indices): enemy intent lines follow the remaining path.

## Integration layer (`game/main.js`, `game/app/*`, `game/scenes/*`, `game/render/*Layer|sites|units|labels`)
- `main.js` builds every service once and wires scenes; `scenes/flow.js` sequences enter/exit.
  Scenes: `title` (clear continent, drifting camera, ambient clouds), `world`, `battle`.
- **State container** (`app/stateContainer.js`): `boot()` loads or creates; `newRealm(seed?)`, `restart()`
  (fresh game on the CURRENT world), `tryFoundDynasty()`, `replaceState(state)`. A world change means
  `services.applyWorld()` (rebuilds render caches and prebakes chunks).
- **Autosave** (`app/autosave.js`): every 5 s + on `visibilitychange`/`pagehide`, gated by `canSave` so an
  untouched realm shown behind the title never overwrites or creates a save. Idle income ticks on the
  UNCLAMPED wall-clock gap (≤ 2 s); longer gaps (tab hidden) are settled by `offlineEarnings` on
  `visibilitychange`.
- **World scene**: derived data (revealed/frontier/labels/difficulty) refreshes on a 300 ms timer or when
  marked dirty. Framing (`scenes/worldLayers.js`): `freeRect(w, h)` = the screen minus the HUD and, on
  desktop, the region-card column; `realmFraming` = owned regions + the nearest frontier regions that keep
  the zoom readable; `frameInRect` centres bounds in the rect. Labels (`render/labels.js`) are placed
  greedily by priority (selected > frontier > rival capital > owned > rest), nudging up to half their
  height before skipping.
- **Conquest choreography**: an instant surrender plays the flood + coins + clouds in the world scene;
  after a real battle the flood/cascade already happened on the arena, so `Continue` calls `conquer()`
  and enters the world with `{cameFromBattle, conquered}`: pull back, mists part (staggered), coins to the
  HUD counter (bounty credited when the first coin lands), newly attackable regions pulse extra bright.
- **Battle scene**: `battleThreat.js` (pure) says what becomes of each threatened player site, like `previewSend`: both play
  the battle on, on a scratch copy (PLAN-PHASE17 17N); `−14 · holds` / `falls, 6 short` chips under the badge, at ~4 Hz.
  The scene never plays one in one go: `createThreatWatch` (chips) and `createForecast().work(dt)` (the held drag) take a frame's
  share each (17AG); the last answer stands meanwhile, but no chip outlives its settlement, and another outcome is shown before its number is known. A forecast
  played in pieces needs a scratch copy of its own (`trialOf(battle, use)`): another one asked meanwhile would play on in the
  middle of it.
  `arenaOwnership.js` (pure): nearest-site Voronoi owner per tile, capture ripple, surrender cascade, victory flood.
  `render/arenaLayer.js`: live territory + a soft hex-outline dim mask baked once per battle.
  Enemy squads draw a dashed route to their target (`units.drawIntent`).
- **Dev hooks** (`?dev=1[&seed=N]` → `window.__hd`): `state, world, camera, renderer, scene, frameMs, perf,
  perfSample(ms), selectRegion, startBattle, winBattle, loseBattle, screenPosOfSite, siteInfo, battle,
  battlePhase, regionScreenPos, conquerRegions(n), conquerRegion(id), surrender(id), flyToRegion,
  grantGold, revealMap, reseed, startNewRealm, openCouncil, openSettings, hideUI, hideDev`.

## Living map and prosperity (docs/briefs/living-map-hookup.md, wired)
- **Terrain bake split** (`render/terrainCache.js`): per land tile, after `drawTileDecor`, `drawProsperityGround` (level I: haystacks,
  orchards, hedgerows on the existing farmland, so it takes the territory tint); then `drawChunkTerritory`; then a SECOND loop
  `drawProsperityStructures` (levels II-III: cottages, windmills, paving, market), so structures keep their natural colours.
  `groundOf(plots, level, info)` says what is left of a tile's fields once its region has built on it, and what nothing wild may stand on. The level is part of the chunk
  signature (`owner:level,`): a level-up re-bakes exactly the chunks that hold the region through the existing time-boxed ownership
  path. `terrain.draw(ctx, camera, owners, levels)` / `prebakeAll(devScale, owners, levels)`; omitted levels keep the last ones (the
  battle scene draws without them). `terrain.plan` is shared with the ambient layer.
- **Levels** (`meta/prosperity.js`): the world scene draws `visualLevels` (level of the VISUAL owner: 0 under fog and for a region
  mid-flood or not yours), from `state.prosperity` (the CREDITED level). main.js runs `updateProsperity` every 5 s on every scene
  except the title (wall-clock, like income); level-ups go to `services.pendingProsperity`, and ONLY the world scene celebrates
  (one region per 0.7 s: "<Region> prospers!" float text, a soft shimmer, a quiet chime). Boot and return-from-absence run, in
  this order: `baselineProsperity` at departure (silent), `offlineEarnings` (paid with the levels at departure: conservative),
  `updateProsperity` (levels gained while away, reported once). They go on the welcome card ("X and N other regions prospered
  while you were away") when there is a card, else to the celebration queue.
- **Ambient** (`render/ambient.js`, one per world, created in `renderer.setWorld`): world scene frame order is terrain, glints,
  overlays, shadows, flood, `ambient.update(dt)`, `drawGround` (caravans, boats: below settlements), settlements, intel marks,
  `drawAir` (smoke, sails, birds: above settlements and banners), fx, fog, labels. `rebuild({ owner: visualOwners, prosperity })` runs
  on the 300 ms timer; `setHiddenMask` = "not visible" so nothing draws over fog; `setEnabled(false)` in battle (time stands still)
  and true again on world `enter`; Reduce Motion through `renderer.setReduceMotion`; adaptive quality in main.js (frame EMA
  > 24 ms thins it, < 17.5 ms restores it, 2 s hold); `applyWorld` pre-populates the roads and prewarms the framing zoom bucket.
- Region card (owned): "Prosperity II · +10% income · next in 5h 29m" (ticks with the 1 s refresh). `app/income.js` (the display twin)
  multiplies by `prosperityIncomeMult`; `meta/economy.js` gets the same factor from balance, so until that lands the card can
  show a few percent more than the HUD credits.
- Dev hooks: `__hd.advanceTenure(hours)` (moves every held region's conquest time back, runs the clock, queues the level-ups),
  `__hd.lockAmbientQuality(q|null)`, `renderer.ambient.stats()`. `tools/shots.mjs --only=living` produces the hook3 frames.

## First-hint and top-stack rules
- The first frame at 390x844 fits home + the nearest frontier region whole: `realmFraming` adds `HEX_MARGIN` (1.4 world units: a
  region's bbox is its tile centres) on every side; checked on 8 seeds at 390x844.
- A hint anchored to the region card waits for the card's slide-in (`CARD_SETTLE_MS`, 520 ms) and the camera nudge.
- A NEW hint never appears sooner than 1.5 s after the previous hint first appeared (`COACH_MIN_SHOW_MS` in main.js's `ui.coach.update`
  wrapper; the same hint re-showing is exempt, hiding is immediate). Only what is drawn waits, the player is never blocked.
- On a phone (< 768 px) at most one top overlay: a toast that fires while a leader banner is up is queued until the banner hides
  (`ui.toasts.update` wrapper; queued toasts older than 9 s are dropped). Callers therefore call `speak` BEFORE `toasts.update`.
- The tutorial battle (measured on seeds 7, 11, 23, 42 in the real game, real clicks): the **War Camp starts at ~30.5 troops**; the player's
  own other sites inside the arena hold only a border garrison (`garrisonShare`): a keep 4.3, a village 2 to 2.1, which is where an early
  "4 vs 6" reading came from, not the camp. The enemy side is keep ~51, village 17.5, hamlet 11.6 to 11.7 (one seed also has a fort at 32).
  Step 3's arrow and coach both start at the camp. `tutorialArrowTarget()` (battle scene; `__hd.tutorialArrow()` returns {from, to} site ids)
  picks the nearest settlement the camp can take with room to spare (a capture leaving >= 20% of the sent troops, else any capture, else
  anything): a default 50% send (15) takes the hamlet with ~5.7 left but the 17.5 village with only ~1 left, so the hamlet is pointed at when
  there is one. Seeds whose only soft target is the village (23, 42) still point at it: the prediction says capture, and 75% or 100% is safe.
- **The send arrow is bold** (`drawDragArrow` in render/sprites.js): a solid shaft about 4.6 px at the usual battle zoom (it scales gently with `opts.zoom`, 3.6 to 6.2 px) in saturated
  green (capture, `#2bd46b`), red (not enough, `#ff4545`) or gold (over no target, reinforcing), inside a dark casing with a soft shadow, light dashes flowing toward the target and a big outlined
  head. The colours live in `DRAG_ARROW` (scenes/timing.js; check.mjs reads them from there). Checked over the game's own grass, forest, pine, snow, savanna, hills, mountain, beach and sea tiles at
  desktop (zoom 64) and phone (zoom 34) scale. The tutorial's step-3 arrow (gold) is the same bold arrow.
- **"Stuck?" coach hint** (`scenes/stuckHint.js`, config in `STUCK_HINT`, timing.js): up to three times in a battle and a minute apart (closed by hand: not again in that battle; PLAN-PHASE27 27C), hints on, never while the tutorial is in a battle step (3 to 5): after 60 s of battle time
  without a capture of ours (a capture restarts the clock and hides it), with Firestorm and/or Rally unlocked AND ready, the coach points at that power's button (Firestorm first) and says
  "Stuck? Firestorm their strongest site, or Rally everything at once." (only the ready ones are named); it leaves after 9 s and its × dismisses just this hint (the coach takes a per-update
  `onDismiss`; the default × still skips the tutorial step). Probed in the real game: never shown during a real tutorial battle, shown at t = 61 s otherwise, not with hints off.
- **"Best value"** (`game/app/bestValue.js`): the one Army-tab upgrade that raises Army Power the most per gold. Army Power is the region card's "Your power" (`difficulty().power`, built
  from `armyParts` by `meta/cardOdds.js` since PLAN-PHASE24 24B), averaged over the frontier regions, recomputed with the upgrade one level higher; the scene recomputes on open and purchase and at most once a second while the
  council is open, and passes the council a `bestValue` flag per card (the UI kit stays pure).
- **Intent lines** (render/units.js `intentWorthDrawing`): only hostile squads marching on a site that is not their owner's (ours: a threat; neutral: a race). An enemy reinforcing its own site is not drawn.
- Dynasty copy never promises "larger" (the generator realises the requested region count only roughly): the modal, the toast and the Realm text say "A new continent awaits, with tougher enemies".
  The step-2 hint says "Attack! Battles take a minute or two." and its bubble hangs clear of the card's bottom edge (`gap` on a coach point target).
- Step 3's wording is "Drag from your War Camp to a settlement. The arrow tells you if you'll take it." (lead decision: teach the preview, not the
  troop arithmetic, since strength includes attack and defence; the send stays 50% and 75% / 100% is the natural adjustment). It is literally true:
  while a send drag is held over a target the arrow is GREEN for a predicted capture, RED for "not enough", gold otherwise (`dragArrowColor`), and the
  tooltip says the same in words. `__hd.dragInfo()` returns {outcome, color} mid-drag and `tools/check.mjs` asserts both against `previewSend`.
  (docs/PLAYFEEL.md §4 row 3 and DESIGN §6 still quote the older wording.)
- Perk and dynasty-star card copy is derived, never typed: `game/app/perkInfo.js` builds each perk line by asking `perkAccumulate` (game/meta/perks.js,
  where the magnitudes live privately) what one owned region with that perk grants, and `dynastyStarText()` reads `DYNASTY` (game/config/meta.js); the
  Realm panel takes it as `dynasty.starText`. `ui.bonuscopy.test.js` compares every line with `perkMultipliers`, and `ui.crowncopy.test.js` fails on any
  typed "+N%" string in game/ui, game/scenes or game/app. (The shrine line now reads "−6%"; it used to say "−06%".) A star effect tuned to zero is
  left out (`starEffectsText`: "+3% income, +3% bounty", never "+0% attack/defence").
- Crown hints come from `CROWN_TEXT` (game/config/crowns.js) and reach the UI kit as DATA, because game/ui imports nothing from the game
  (`ui.features.test.js` holds that): the shell passes `crownTexts: CROWN_TEXTS` (game/app/crownCopy.js) to `createResults` and `createRegionCard`, which hand
  it to `createCrownRow({ texts })`; with no texts the row shows the names and no hint. Unbroken reads "...a settlement you started the battle with".
- The welcome-back card shows the REAL absence (`awaySec`, taken before `offlineEarnings` advances `lastSeen`; `offlineEarnings().seconds` is only the paid,
  capped part) and, when the absence ran past the cap, "Your treasury pays for up to N h away. Treasury upgrades raise it." with N from
  `offlineCapHours(state)` (game/app/income.js: `ECONOMY.offlineCapHours` + one per Treasury level). The Treasury line of the War Council reads the same
  config (`upgrades.js` `effectText`; it used to type a base of 8 h). `ui.bonuscopy.test.js` ties both to `offlineEarnings`.

## Tutorial hints: placement, steps and icon buttons (PLAYFEEL §4; round of 2026-09-30)
- **Placement is geometry, checked every frame** (`game/ui/coach.js`). `placeHint(bubbleSize, targetBox, viewport, { prefer, far, obstacles })` is pure and unit-tested
  (`game/tests/ui.hints.test.js`): it tries below / above / right / left of the target (the `prefer` side first), puts the tail on the bubble edge facing the
  target (it slides along the edge, clear of the rounded corners), keeps the tail tip `TIP_GAP` = 4 px from the target box (contract: 8), never overlaps the target,
  keeps the bubble fully on screen (8 px margin) and, when a pressable control sits between bubble and target (the send-size row above a power button), holds the
  bubble back and lengthens the tail (`REACH_STEPS`, up to 68 px more) instead of covering the control. Obstacles are soft (overlap x 1000 in the score) so a hint is
  always placed; the bubble width is squeezed (280 / 232 / 190 / 172 / 156), then flattened (340: fewer lines), before anything is overlapped. Where every width covers something within that reach, all of them are tried again with `far`
  (17V): every place that just fits before or behind an obstacle, up to `FAR` = 146 px away. It is taken when it is clear, or when it covers less of what stays (`covers`: a toast, which goes by itself, does not count; the one that holds the target stays until it is answered and counts fully, 17AD). Along the target's edge the bubble tries centred first, then slid as far either way as the
  tail can still reach the box, so it can step aside from a toast or panel beside its target (the C3 hint beside an arriving toast at 768 px).
- **Targets are live.** A hint's `target` is a function, never a snapshot: `{ el }`, `{ find }` (look the element up again each frame), `{ get }` (a box in screen px,
  e.g. a settlement's on-screen box from the camera), `{ find, get }` (a group: `get` for the box, `find` for the covered test) or `{ x, y }`. The coach re-reads it in
  `tick()`, which main.js calls at the END of every frame (after `sceneManager.frame`, `selfTick: false`), so a pan, a zoom or a camera flight is followed with no lag.
  While the target is off screen (< 50% visible) or something other than the map or the target itself is on top of its centre (a panel, the council), the hint is hidden
  and comes back when it is visible again. `card: true` is a small pointer-less card for hints about the map itself (pan/zoom). `avoid: [el | () => box]` adds more
  things to stay off (B1 passes the gold arrow and its destination settlement). Panels listed in main.js `obstacles` (HUD buttons, region card, send bar, council,
  realm, toasts with content, the leader banner while showing) are avoided; a panel that HOLDS the target is expanded into its other pressable controls, each as far as it can be SEEN
  (`seenPart`, 17V): on a small phone the card's list of commanders, scrolled out of view, pushed "Attack!" up over the income and the bounty.
- **Room for a hint inside a card** (`hintRoom` in scenes/world.js) is opened once, at the bubble's own height: `coach.heightOf(text)` measures it before it shows. Any later change moves the card's buttons again.
  Only a card that lies at the bottom of an upright phone opens it: that one grows upward, and Attack stays. A card at the side hangs from the top, so there the bubble goes under it or beside it, off its rows
  (`avoid: [regionCard.rows]`), and nothing in it moves (PLAN-PHASE18 18R).
- **Shared target boxes** live in `game/app/hintTargets.js` (`siteBox`, `regionLabelBox`, `unionBox`, `distPointBox`, `overlapArea`, `visibleFraction`); the game and the
  monitor import the same maths, but the monitor resolves WHAT a hint points at independently, from the hint's text (`tools/hintMonitor.js expectedFor`).
- **One hint at a time, new hint waits >= 1.5 s** (`COACH_MIN_SHOW_MS`, unchanged main.js wrapper). `tutorial.pick` returns one step; the coach shows one bubble.
- **The check** (`tools/hints.mjs`): plays a fresh profile at 1280x720, 1440x900, 1920x1080, 1339x863 (mouse), 390x844, 320x568, 844x390, 740x310, 768x1024 (touch) with REAL input
  (pan, pinch/wheel zoom, region tap, Attack, War Camp drag, send size, multi-select, Rally aim, pause, Firestorm, council, scouting, selection clear, dynasty), and
  `tools/hintMonitor.js` measures after EVERY game frame (`__hd.afterFrame`): tip within 8 px of the target box, bubble not over its target, not over another
  control (> 25% of it), not over the B1 arrow destination, fully on screen, one coach, hidden while the target is off screen or covered. Any violation exits 1. A run prints
  one line per distinct hint with frames measured and the worst tip distance (about 4 px everywhere); screenshots `screenshots/game/hints-<tag>-<viewport>-NN-*.png`
  (`--tag=before` runs against an older build without failing). `--text=larger` plays it at that text size (17V). `tools/check.mjs` runs the same monitor over the desktop and phone tutorial and fails on a miss.
- **Landscape phones**: PLAN-PHASE17 17Q gave them a layout of their own (`styles/components/lowscreen.css`, `ui/screen.js` `LOW_SCREEN`): the powers stand at the right edge and
  `frameRect()` (scenes/battle.js) frames the battle between the top row and the send row (every other screen: "The top of a battle", below).
  The region card's Attack row stands outside the part that scrolls, so W3 can always point at it; Scout and Build are scrolled into view for their hints (`revealHintTarget`).
- **Tutorial state is a set** (`state.tutorial = { seen: { W0: true, ... }, done }`; `game/meta/state.js` typedef, `save.js` `migrateTutorial`): an old `{ step, done }`
  save migrates to "every old step before `step` seen" (`OLD_ORDER` in `migrateTutorial`: [W0, W1], [W2], [W3], [B1], [B3], [B5], [M1]; an old `done` marks all of them), so a veteran
  is shown only the NEW steps (B2, B4, C*, P*, M2-M4) when their moment comes, and `done` becomes false again. Unknown ids and non-true values are dropped on load. `Settings > Replay tutorial` clears `seen`, `done` and turns hints on (`tutorial.replay()`; main.js `onReplayTutorial`).
- **Steps** (`TUTORIAL_STEPS` in scenes/timing.js: id, scene, anchor, text/textTouch/textAim, `after`, `needs`, `seenOn`, `timeoutSec`, `activeOnly`; conditions in
  `game/app/tutorialRules.js` `RULES`, pure functions of the scene's facts): W0 realm/gold, W1 pan+zoom, W2 glowing region, W3 Attack, B1 War Camp drag, B2 send size,
  B3 multi-select / lasso (`activeOnly`: shown only while the player has two or more sites), B4 Rally (button, then aiming), B5 keep, C1 supply lines, C2 blocked (front line),
  C3 pause/speed, P1 Firestorm, P2 clear selection, P3 Levy, P4 Forced March, P5 Bulwark (PLAN-PHASE23 23B), V6 the Free Folk's strike (23F), X1 to X3 the rivals' own moves (PLAN-PHASE25 25C), V7 the last settlement nobody can reach (24G), M1 council, M2 scout, M3 Region Works, M4 Found a Dynasty. `seenOn` lists the events that mark a step seen when the
  player does the thing: tap, panAndZoom, regionSelected, battleStart, send, sizeChanged, capture, multiSend, rally, supplyCreated, noRouteSeen, pauseOrSpeed, firestorm, levy, march, bulwark,
  selectionCleared, councilOpened, scouted, workBuilt, dynastyShown (the Realm opened while a dynasty can be founded; any look at the Realm used to count, and then the hint never came) (`tutorial.notify(event)`). Steps whose feature is not built are gated by `needs` in
  `game/app/features.js` (`FEATURES.supply`, `FEATURES.works`).
- **The `?` controls card** (`game/ui/controls.js`, data `CONTROLS`, `showControls()`): mouse/keyboard and touch columns for every control (drag to send, Ctrl-drag and
  long-press supply lines, Shift-drag lasso, A select all, 1-4 send size, Space pause, speed, Q/W/E/R/T powers, right-click/Esc cancel, pan, wheel/pinch zoom), reachable from the
  battle HUD (`?`) and Settings > Controls. `showControls({ touch })` puts the touch column first (both callers pass `isTouch()`, 17Z); `ui.hints.test.js` goes by `KEY_ACTIONS`, so a new key wants a row.
- **Touch targets and page zoom.** The viewport stays user-scalable (accessibility). On a coarse pointer the small x buttons (`.coach-dismiss` 24x14, `.toast-close` 20x20) keep their look but get a 44 px hit area (an invisible
  `::after`, overlays.css); `tools/iconMetrics.js` probes the REAL hit size with `elementFromPoint` and `iconcheck` fails under 44 px on touch. The whole `body` is `touch-action: pan-x pan-y` (sliders `pan-y`; until 21D only `#ui` and modal backdrops: under an open dialog the canvas is inert and the fingers land on the body), so a
  pinch that starts on the HUD, a card, a panel, a modal or a toast no longer zooms the page (it did: `visualViewport.scale` went to 5) while every panel still scrolls; the map zooms from the canvas (`touch-action: none`).
  `check.mjs` (phone) pinches over the HUD and an open council and asserts `visualViewport.scale === 1`, and taps 17 px off a toast x to dismiss it.
- **Icon-only buttons are centred by CSS, not by luck** (`game/styles/base.css` `.btn-icon`): `display: inline-flex; align-items/justify-content: center; line-height: 1;
  padding: 0`, the glyph `svg` is `display: block` with a `viewBox`. The HUD gear/close x/pause used a bare `<button class="btn-icon">` that was not flex, so the svg sat on the
  left (12-13 px off). `tools/iconcheck.mjs` opens the HUD, council, realm, settings, a modal, a toast, a hint and a battle at 1440x900, 390x844 and 844x390, and measures
  the SVG content's `getBBox` centre (through the viewBox) against the button's centre (<= 1 px), plus "the gear circle lies inside the HUD bar". `tools/check.mjs` measures the same thing in place (`tools/iconMetrics.js`) at desktop and phone.

## Supply lines, front lines and Region Works in the scenes (DESIGN §4.3, §4.4, §5.8; round of 2026-09-30)
- **Drag feedback** (`scenes/battle.js`): while a send is dragged, `drawReach` rings every settlement the drag could reach (soft gold breathing ring, stronger on the one under the pointer) and greys the
  ones with no route (a dark disc, dashed ring and a cross: `render/supplyLines.js` `drawReachGlow` / `drawNoRoute`). The arrow is green / red / gold by `previewSend().outcome` as before and **grey
  (`DRAG_ARROW.blocked`) for `'noRoute'`**, with the tooltip `NO_ROUTE_TEXT` ("No route: take a closer settlement first", one constant in `scenes/timing.js`); in a multi-source drag each source that cannot
  reach the target draws its own grey arrow while the others show the outcome, and the tooltip adds "(N cannot reach)". Letting go on such a target issues the send anyway: the sim answers with a
  `refused` event (`owner` = the player) and `onRefused` shakes the target (a 420 ms decaying wobble, off under Reduce Motion), plays the error cue and shows the same tooltip over the target for 2.6 s,
  and tells the tutorial (`noRouteSeen` fact).
- **Supply lines**: a **Ctrl-drag (or Alt-drag)** from a settlement (desktop), a **long press, then drag** (touch: after 450 ms the source shows a dashed ring and a hint tooltip; the drag that follows is the SAME
  press), or the **Auto toggle** in the battle HUD (`.battle-auto`, left of the send size: icon `supply`, the words "Auto" and "On"/"Off", gold when on, `aria-pressed`, key **S**). With Auto on, plain drags AND the
  tap-select-then-tap-target flow make lines; with Auto on, Ctrl/long-press gives the one-off send instead (the gestures flip the mode). The supply drag wears the player's colour (grey without a route) and its
  tooltip reads "Supply line: 50% every 3 s" (from `SUPPLY`) or "Remove supply line". `orderSupply(from, to)` issues `{type:'supply'}`, or `{type:'unsupply'}` when EVERY source already has a line to that target
  (the repeated gesture undoes it). Remove also by **right-click on the source** (a `pointerdown` listener on the canvas: pointer.js passes no position to `onCancel`) or, on touch, a **long press and let go without
  dragging** on a source that has a line (dragging on redirects it). The first line shows a one-time toast saying what it does and how to remove it.
- **Drawing the lines** (`drawSupplyLines`, before the units and intent lines, after the land): every line in `battle.supply` (the AI's too, when balance gives it any) as flowing chevrons
  (`render/supplyLines.js drawSupplyLine`) along `routeFor(...).points` (lifted by each tile's elevation like the settlements), in the owner's faction colour, on a faint dark track, inset from both settlements,
  about half the weight of the send arrow (chevron stroke ~2 px against the arrow's ~4.6 px shaft). A line whose route is cut by a moved front draws nothing (the sim keeps it). `send` events with `auto: true`
  spawn a 3-particle dust puff and play no `send` cue. `arrow` sfx is throttled to one per 140 ms (War Camp volleys from Watchtower Works share the cue).
- **A line that cannot fire WAITS, visibly.** The sim keeps a line whose route has closed (the front moved); `drawWaitingLines` (over the settlements, from `drawOverlays`) draws a short grey dashed stub from the
  source toward the target ending in a pale pause badge (`render/supplyLines.js drawWaitingLine`). It never spans the land in between, so no frame shows troops or chevrons crossing enemy land; when the route
  reopens the chevrons return by themselves. A very short hop between neighbouring settlements still gets its chevrons (the gaps shrink with the route; under 12 px nothing is drawn).
- **The tutorial's gold arrow (B1) never points at a settlement with no route** (`tutorialArrowTarget` skips `previewSend(...).outcome === 'noRoute'`; its arrival time reads 0, which used to win the ranking and aim it at an
  unreachable keep). `check.mjs` asserts `canRoute(camp, arrow target)`. `tools/supplyshots.mjs` photographs the whole supply UI with real input (`supply-desk-*`, `supply-phone-*`: the drag glow, a standing line with
  NO drag in progress along a corridor route, Auto, the grey no-route drag, the refusal, and a waiting line); the arenas are picked by scanning real ones with the sim's functions.
- **Display ownership is the simulation's own** (`scenes/arenaOwnership.js`): `tileOwner` asks `battle/territory.js tileOwner` for every tile the arena knows, so what is drawn as yours is exactly the land you may
  cross; the file keeps only the TIMING (capture ripple, surrender cascade, victory flood). Border-march corridors (`tile.link`, DESIGN §4.4) get no owner from the sim and are never in a settlement's ripple cell
  (`own.linkTiles`); `renderer.arena.setCorridors` / `drawCorridors` (render/arenaLayer.js) draws only a subtle dashed edge around them. Once the region is won they turn with it: `startFlood` (and a
  resumed win) calls `own.win()`, from then on they are the player's, and `drawCorridors(ctx, camera, { edge: false })` leaves their edge away (PLAN-PHASE25 25B). `startFlood`'s last argument is the least
  time the flood takes. **A battle's opening view** is `scenes/worldLayers.js battleBounds(focus, sites)`: the region's own hexes, and 0.8 of a hex beside every settlement.
  A strip that crosses a mountain ridge (arena tiles `pass: true`, `terrain: 'hills'`; the world tile stays `mountain`) is the second argument: `drawPass` lays
  a pale, untinted stone fill over the pass tiles. The third argument is the ROADS (`battle.js stripRoads()`): for every settlement the camp can route to at the
  start, the part of its `routeFor` route that runs over `link` tiles, from the camp tile to the first tile of the settlement's land; routes leaving the strip at
  the same tile share one road. Each road is drawn as a sandy dashed track ending at the edge of that land with a small cream arrowhead pointing at the nearest
  settlement it leads to, so a strip that serves two targets shows two roads with two arrows (never a road to nowhere). Proof frames:
  `screenshots/playtest-fix-after/mountain-pass-*.png` (seed 7, own 16 and 25, attack Wrenglen, region 21: the only seed-7 targets that need a pass are 21 and 11). Intent lines stay threat-only
  (`intentWorthDrawing` unchanged).
- **Tutorial C1 / C2** are on (`FEATURES.supply = true`): C1 points at the Auto toggle and is seen by the `supplyCreated` event (the sim's `supply` event, so a refused line never counts); C2 ("You can only attack
  where your land touches theirs...") shows on the first refusal or 20 s in, pointing at the blocked settlement nearest the camp, only while one exists (`hasBlocked` fact), and leaves after 6 s
  or on ×. `window.__hd.dragInfo()` now also returns `{ supply, unroutable }`, `__hd.supplyInfo()` returns `{ auto, lines, armed, refused }`.
- **Region Works** (`docs/briefs/works-hookup.md`, all sections wired): `state.works` + `save.js sanitizeWorks` together (round trips in `meta.save.test.js`); `works.css` imported; the owned card's last row is
  `createWorksPanel` (built once, patched in place; callbacks `onBuildWork / onUpgradeWork / onDemolishWork` from main.js to the world scene, which sounds, toasts (`worksToast`, `workName`) and runs
  `afterWorksChange`: `markDirty`, card refresh, HUD, autosave; `tutorial.notify('workBuilt')` on a build); `worksPanelData(state, world, id, Date.now())` rides in `regionCardData`; map marks
  (`derived.worksMarks = worksMarksData(...)` in `refreshDerived`, `drawWorksMarks` right after the settlements and before the garrison badges, clouds, fx and labels, hidden in fog, steady under Reduce Motion);
  `startBattle` calls `playerBattleStats(state, world, regionId)` and `app/income.js effectiveRegionIncome` multiplies by `worksIncomeMult`, so the fight and the card show what `incomePerSec` pays.
- **Works copy is derived, not typed** (`meta/works.js` `EFFECT_LINES`, `workEffectText`, `workBlurb`): one line of words per effect with `{n}`/`{level}` placeholders, the numbers read from `WORKS.effects`
  (Barracks: camp troops and camp growth; Stables: march speed, supply time and field-clash strength; Shrine; Watchtower; Market). `meta.works.test.js` fails when a numeric effect in `config/works.js` has no line, when a
  line's number is not the config's (every level), when a line outgrows a row, and when ANY string in `meta/works.js` (or a Works number in a scene, app or `ui/works*` file) contains a typed number.
  The battle's supply tooltips and toasts show the interval as this battle plays it (`supplySec()`: `SUPPLY.intervalSec` x `battle.player.supplyIntervalMult`, shorter with Stables next door).
  `tools/gallery/works.js` now uses the region card's own Works panel (`card.works`) instead of mounting a second one.
- **Watchtower free scout**: `meta/intel.js` now exports `isScoutedOrFree` (`intelOf(...).scouted || worksScoutedFree(...)`), used by `canScout`, `canSabotage` and `intelPanelData` (which adds
  `scoutedBy: 'watchtower'`; the panel shows a "Watchtower" tag beside the leader line); the world scene's garrison badges (`derived.scouted`) use the same predicate over the frontier.
- **M3** (`FEATURES.works = true`): after the third conquest, while no Work is standing (`worksTutorialDue`), pointing at the label of `worksTutorialRegion` (an owned region with a free slot bordering
  hostile land); once an OWNED card is open it follows `ui.regionCard.works.buildButton()` ("Tap Build to raise a Work here."), and with the chooser open `chooserRow('barracks')` ("Barracks add troops
  to your camp in the fights next door."); a card with no free slot has no target, so the hint hides. Completed by `workBuilt`; the monitor (`tools/hintMonitor.js`) resolves all three stages on its own.
  Like F4 and R1 it is `calm` and has `onCard: true`: once up it keeps its turn while the card of a region of the player's is open (fact `ownCard`; PLAN-PHASE18 18K).

## Music (`game/audio/music*.js`, docs/MUSIC.md; wired in main.js and battle.js)
- `createMusic(sfx, { seed, reverb })` in main.js (`?dev=1&music=noreverb` drops the convolver); it shares the
  sfx context and master gain, so master Sound mutes music too. `applyMusicSettings` sets volume 0 when
  `settings.music` is off; `music.setSeed(state.seed)` runs in `applyWorld()` (boot, import, reset, new dynasty);
  `visibilitychange`/`pagehide`/`pageshow` pause it; the three `goto` wrappers set the scene (title bed only
  plays if the first gesture leaves you on the title; a Continue click goes straight to the world bed).
- Battle scene: `music.setIntensity(battleIntensity(battle))` and `setAssault(battleAssault(battle))` every live
  frame (pure helpers in audio/musicIntensity.js), `stinger('victory', { resolveInSec })` armed when the
  sequence starts so the resolve lands on the existing `victory` fanfare (`victory.endMs`; Skip fires the fanfare
  early, the resolve still lands at its original time), `stinger('defeat')` beside `sfx.play('defeat')`, a retreat
  crossfades to the world bed, Retry sets the battle scene itself (it does not go through `goto.battle`).
- **Audio unlock on touch:** a touch is a user activation only when it ENDS, so a one-shot `pointerdown` listener
  never unlocked audio on phones. main.js offers every gesture (touchstart, pointerdown, pointerup, touchend, click,
  keydown) to `sfx.unlock()`, for as long as the game runs (17U): an iPhone takes the sound away again (a call, Siri, a
  locked screen: the context's state is `interrupted` then, which other browsers do not have) and need not give it
  back. The page coming back into view offers it too. check.mjs asserts music voices > 0 after the first click at desktop
  and phone size, and that a context suspended from outside is `running` again after a press and after a `visibilitychange`.
- Settings: Music toggle + volume slider (live while dragging, saved on release); defaults `music: true,
  musicVolume: 0.4` in `defaultSettings()`. Dev hook `__hd.music` (`getDebug()`: started, scene, pending, layers,
  activeVoices, errors).

## Accessibility, robustness, Keepsakes and the playtest fixes (rounds of 2026-10-01; DESIGN 7.5a)
**Dialogs and the keyboard** (`ui/dialogs.js`, `ui/live.js`, `styles/components/a11y.css`)
- Every panel that takes the screen is a *dialog*: `watchDialog(el)` (Settings, council, Realm, Regions, welcome, results) or `openDialog` (`createModal`). Opening moves focus in (the
  `data-autofocus` element, else the first action, else the close button), makes everything else `inert` (except `[data-keep-live]`: the toasts), sets `<html data-dialog>`, traps Tab, owns
  Escape (capture phase, topmost dialog only) and restores focus to the opener on close. `onDialogChange(count)` is how the battle pauses itself while a dialog is open.
- `data-dialog` is also what `input/pointer.js` and the global M-mute handler check: **no map shortcut fires inside a dialog or on a focused button/input** (Space and Enter on a
  button activate it, they never also pause). Letter shortcuts use `event.code`.
- A mouse or touch press blurs the button it pressed (`click.detail > 0`, `main.js`), so Space (pause) never re-presses "Speed"; keyboard activation keeps focus. A dialog that the mouse opened (`openedBy(button, true)`, from the same click)
  gives the focus back and takes it off again: Space pauses, Tab goes on from that button. (A finger's keeps it, for a screen reader; PLAN-PHASE18 18O. Safari gives a pressed button no focus, so `openedBy(button, false)` tells the dialog who opened it; 18Q.)
- Live regions: each toast message is its own polite status; `announce(text)` writes to one global polite region (the map cursor, the battle cursor, hints, results, import and copy
  messages); the gold counter is deliberately NOT live. Reduce Motion follows the OS until the player chooses (`reduceMotionSet`), cuts the camera (`camera.instant`) and stills every loop.
- `tools/a11ycheck.mjs [--only=desktop|phone|motion|keyboard]`: the browser's own accessibility tree (CDP `Accessibility.getFullAXTree`): no unnamed controls, dialogs trap and restore focus,
  touch targets >= 44 px on a phone, Reduce Motion under `prefers-reduced-motion`, and the **keyboard-only game**: New Realm, the map cursor, the Regions list, a card, Attack, a
  keyboard send, a win, Continue (about 30 assertions).

**The keyboard on the maps (B1, B2)**
- World: the `#world` canvas is `role=group aria-roledescription=map`, a tab stop only while the world scene is up (`tabIndex` 0/-1 in `enter`/`exit`). Arrow keys move a ring
  (`overlays.drawCursor`) to the revealed region that lies most nearly that way (neighbours preferred, 65 degree cone); `[` `]` cycle the regions you can attack (the list's order), Enter/Space
  open the card and put focus on its action, `+` `-` zoom, Shift+arrows pan; Escape from the card returns focus to the map. Every move is said through `announce` with the same sentence the
  Regions list uses (`app/regionsList.js regionSummary`). Enter and Space act only once the cursor has been used from the keyboard (a mouse player's Space does nothing new).
  The map follows the ring when it leaves what the bars and an open card leave free (`cardRoom.reveal`), and `setSelected` takes the cursor to every region whose card opens (17AJ).
- **Regions list** (`ui/regionsPanel.js`, HUD button "Regions"): every revealed region as one button named by a sentence; frontier first (easiest first, walled-off last), then the rivals' leaders, then yours (order since PLAN-PHASE24 24H).
  Choosing a row closes the panel and opens the card exactly like a map click. `world.js` keeps it fresh once a second while open. A row's room goes to its name first (17AK): the
  name's side gives way a million times faster than the status beside it (`flex-shrink`), but never below the width of the name; only then does the status take a second line.
- Battle: arrows move a ring between settlements (`battle.js moveSiteCursor`), Enter selects/deselects one of yours or sends to another from the selection (or from the War Camp when nothing is
  selected; Auto turns it into a supply line), an armed power targets the cursor site; the live region says what Enter would do (`previewSend` words). `activateSite` is the one function a click
  and Enter share. Dev hooks: `__hd.mapCursor()`, `__hd.siteCursor()`, `__hd.regionHintBox(id)`, `__hd.hintOutline()`.
- The send arrow is shape-coded (`render/sprites.js drawDragArrow`): solid + check + "Capture" (green), dashed + cross + "Not enough" (red), dotted + "No route" (grey); on touch the tooltip sits
  84 px above the finger. `dragInfo()` reports `shape`, `mark`, `word`.

**Colour-blind-safe factions** (`config/world.js`, `core/colorDistance.js`, `tests/ui.a11y.test.js`)
- CIEDE2000 under protanopia, deuteranopia and tritanopia (Machado 2009, severity 1) between every pair of faction colours must be >= 15 (a test fails below that) and >= 20 normally.
  Colours: azure `#3d7ef0` (you, unchanged), Free Folk `#a19c92` (was `#9a927f`), Crimson `#c63932` (was `#d8433f`), Violet `#6d1b99` (was `#9b5de5`: azure and violet were 1.9 apart for
  deuteranopes), amber `#f29e38` (unchanged). Minimums: normal 24.5, deutan 19.3, protan 22.5, tritan 22.8. Violet got a dark and a light variant (`#3b1058`, `#d3b5ff`); banners and
  emblems are about 25% bigger with a dark under-stroke, so the emblem (all five differ) carries as much as the colour.

**Robustness** (unit tests in `tests/robust.test.js`, real-browser assertions in `tools/robustChecks.mjs`, run by `check.mjs`)
- `scenes/flow.js`: a scene whose `enter` throws is exited and the previous scene entered again (`reverted: true`); `main.js` toasts it. Attack is also guarded by `attackable` and the card shows
  "No passable border: conquer a neighbour first" (`attackBlock`); the tutorial picks only among `attackableFrontier`.
- `app/stateContainer.js` keeps an `epoch` (boot, new realm, restart, dynasty, import): a pending welcome, prosperity cheer or idle pop carries its epoch and is dropped when it no longer matches.
  Settings survive New Realm and restart. An untouched realm behind the title never "earns" (`settleAbsence` returns while there is neither a session nor a save); a save with `lastSeen <= 0` counts as seen now.
- **Another realm without a reload** (Reset, import, founding, a challenge): `applyWorld()` in main.js resets whatever counts in the old one's play time, battle ids or region ids (goals, boons, pacer, tutorial, battles, frontier); what the world
  scene keeps by region id is dropped in its `ensureWorldCaches()`. New module state of that kind belongs in one of the two (PLAN-PHASE20 20D; `ROBUST_ONLY=12`).
  It also takes away every notice (`clearNotices`: on the screen, queued, waiting for a leader's banner, in the digest), but for those posted with `stays: true` (news of the player or the device) and, with `applyWorld({ founding: true })`, the Deeds.
- **Absences (PLAN-PHASE17 17AA).** `input/clock.js createPaidClock(now)` holds up to when the realm is paid (wall clock). The frame loop takes the seconds since the last frame (`paid.take()`) and pays them: up to 2 s as income, more
  through `settleAbsence(sec)` (offline pay, Prosperity, the raids, one Welcome-back card or one more absence on the card that waits). There is no `visibilitychange` handler for it. `autosave` stamps `lastSeen` with `paid.upTo`,
  never with the moment of saving. Dev hook: `__hd.away(hours)` settles an absence at once; to try the real thing move `Date.now` on and let a frame pass (`tools/robustChecks.mjs` part 7, `ROBUST_ONLY=7`).
- `app/autosave.js`: every write carries a rising `saveSeq`; before writing, a tab reads the stored one and, if another tab has written since, stops for good and shows a persistent banner with
  Reload (the `storage` event tells an idle tab at once); a tab that never entered a session never writes. A failed write toasts once.
- `meta/save.js`: `plausibleBattle` (version, arrays, arena region, tiles) decides whether a saved battle is kept; the resume path is wrapped (clears it and toasts "That saved battle couldn't be
  resumed" on any throw); a battle for an already-owned region is dropped. Every field is sanitised on load (finite, clamped, integer levels within their maximum, known upgrade ids,
  owner ids below the number of factions, settings whitelisted, dynasty level capped); `importCode` refuses more than 256 KB. `ui/format.js`, `renderer.js` (no 2D context) and the boot
  fallback (`textContent`, never `innerHTML`) are guarded.
- `sw.js` (since PLAN-PHASE17 17K one cache per deploy, `hexdominion-v2-6 <Last-Modified>`; this describes the one before it, `hexdominion-v2-5`): deletes only `hexdominion-*` caches (the origin is shared with the owner's other Pages projects), serves the cached copy for a 5xx, a slow network (3.5 s) or a
  captive portal's HTML (content type against destination), awaits and catches every cache write. `tools/serve.js --hooks` adds `?__respond=NNN` and `?__portal=1` for the real-browser check; the unit
  test (`tests/sw.test.js`) runs the worker in `vm` against a fake CacheStorage.

**Keepsakes wiring** (docs/briefs/keepsakes-hookup.md): `state.chronicle` (`createChronicle` in `createGame`, `sanitizeChronicle` in `withDefaults`, both imported from `meta/chronicleState.js`);
`chronicleOnConquest` in `battle.js onResultsContinue` and `world.js onSurrender`, `chronicleOnProsperity` through `main.js runProsperity` (every prosperity tick), `chronicleOnDynasty` in
`stateContainer.tryFoundDynasty`, each guarded so the story can never block a conquest; the Realm panel mounts the Chronicle, "Save the map" and the same button in the Found a Dynasty
confirmation; phones get a two-column stats grid below 480 px. `tools/keepsakeChecks.mjs` plays it for real on desktop and phone.

**Playtest fixes (2026-10-01)**
- Hint placement (PLAYFEEL 4): a hint about a REGION keeps clear of the region's whole on-screen extent (`app/hintTargets.js regionHintBox`, capped at 55% of the viewport), the region is outlined
  on the map (`overlays.drawHintRegion`, a bright pulsing outline; still under Reduce Motion), the coach's ring is off for it (`noRing`), and the bubble never takes a click (only its x does).
  `tools/hintMonitor.js` measures against the same box and also fails a bubble that covers card information (the "Attack!" bubble sits in a slot a phone's card opens above its button:
  `regionCard.setHintSpace`; elsewhere it goes under the card, or beside it).
- Region card: header, a body that scrolls inside, and a footer holding Attack/Accept Surrender (never over a row); compact below 420 px height; the bar is the CHANCE of winning with words
  ("about 1 in 5", `app/chanceWords.js`), power and strength as small print. Battle timer pill: "0:31 - Swift 0:43", dimmed and worded once missed (`crowns.swiftDeadlineSec`). Speed cycle
  1x/2x/3x, plus 0.5x with Settings > Slow battles (`settings.slowBattles`). Orders given while paused wait: ghost arrows and one toast. Phones zoom at most 28 px per unit.
- Smaller: the C1 supply hint waits for the first capture of that battle; the scout panel prints what "weak point" means; Works says "Helps battles in the regions next to this one"; the welcome
  card says "(capped at N h)" beside the figure; owned-region labels have a heavier outline; War Camp tents are about a third larger and tagged in the first battle; the landscape title is two
  columns; Settings > Copy says "Copied"; the council hint names the Best value buy; toasts pause while hovered or focused; a tap on anything that has only a `title` shows it in a toast; refused
  actions show a toast and shake the button; Effects volume slider and the M mute key; map chips and power names are at least 11 px.
- `tools/playtestChecks.mjs` (run by `check.mjs`, plain mode) asserts all of it with real input on desktop, phone and landscape phone.
- **No toast over an open dialog** (`ui/toasts.js setHeld`, wired in main.js to `onDialogChange`): while any modal dialog is open, new toasts wait in a queue (same
  id or same words merge, at most 4, oldest dropped) and toasts already on screen step back into it (those with more than 1.2 s left); they come out one by one
  250 ms after the last dialog closes. Feedback for actions taken INSIDE a dialog is shown inside it: the council's polite status line, which floats over the lower edge of its list beside the prices
  (`council.setStatus`: "Bought Steel, level 3", warnings in amber) plus the bought card's flash, Settings' Copied / Import lines, and "Map saved" beside the
  Save the map button that was pressed (`realm.setSaveStatus`, in the Realm panel or the Found a Dynasty confirmation). `tools/hintMonitor.js` fails any frame in
  which a toast overlaps an open `[aria-modal]` dialog (so `check.mjs` and `hints.mjs` both catch it); `check.mjs` also asserts the council status line.
- **An armed power never turns a send drag into a pan** (`battle.js canStartDrag`): a drag that starts on one of your settlements while Rally/Firestorm/Bulwark waits
  for its target stands the power down (a short toast) and sends. It does so in `onDragStart`, not at the press: a tap on one of your settlements is the power's target
  (PLAN-PHASE18 18N: standing down at the press made Bulwark impossible to cast by tap or click for three months; `check.mjs --only=powers` casts every power). Before, every drag while a power was armed was a map pan; on a phone a hint's x button sat on the
  enemy keep, ate the Rally target tap, and the battle could no longer be played (the RC2 playtest stall). Edge positions were measured with real touch at x = 40,
  20, 8, 2 and a camp half off screen: the hit test and the 10 px touch slop behave the same at the edge (no pan). `check.mjs` arms Rally and drags from the camp.
- **Battle hints keep off the enemy keep(s)** (soft obstacles added to every battle hint's `avoid`), and `hintMonitor` fails a bubble over an enemy keep.
- **Touch drag word**: on touch, while the drag tooltip is showing (it already states the outcome, 84 px above the finger), the canvas outcome word is not drawn;
  the shaft style and the check/cross stay. `dragInfo()` adds `wordDrawn` and `tooltip`; `check.mjs` asserts both cases.
- **Realm with the continent won**: the Dynasty section moves to the top of the Realm body (`.is-dynasty-ready`), so Found a Dynasty is on screen on a phone.
- **W2 framing** (`world.js frameForW2`): when hint W2 starts and its region is not comfortably in the free part of the screen (label outside, or under 70% of its
  extent inside), the camera flies (700 ms, instant under Reduce Motion) to frame the home region and it; the hint waits for the flight.
- Council effect lines stay on one line: when "+0 War Camp troops → +2 War Camp troops" does not fit, the current value keeps only its number (`.is-compact`).
- **Power names are never ellipsised** (`ui/battleHud.js fitNames`): a full name that overflows its box gets `.is-short` (the short form: "March"); if the
  visible form STILL overflows (phones always show the short form: "BULWARK" was 1 px too wide for its 58 px column at 390 px) it also gets `.is-tight`
  (letter-spacing -0.03em); phones use no extra tracking. `check.mjs` asserts no `.power-name` overflows in the desktop and phone battles.

## Deployment: the project subpath (https://ka1e27.github.io/temp/)
- The site is NEVER served from "/". `node tools/serve.js --base=/temp/` (also `--root=<dir>`, `--port=`) serves the repo
  under that prefix with nothing at "/" (404) and a 301 from `/temp` to `/temp/`, like Pages. In Git Bash write
  `--base=temp` or let the tools cope: MSYS rewrites `/temp/` into `C:/Program Files/Git/temp/`, and both serve.js and
  check.mjs read a drive-letter path as its last segment.
- `node tools/check.mjs --base=temp` runs the whole suite against that server (service worker registered via `?sw=1`,
  which index.html honours on localhost only) and then the deploy checks: every same-origin request resolves under the
  prefix with the right MIME type, the worker's scope and script, exactly one cache, every file the first load used is in
  it, manifest `start_url` / `scope` / icons (and their pixel sizes), `classic.html` boots the v1 game, and an OFFLINE
  reload straight after the FIRST visit boots the game from the cache and enters the world. "Offline" means the check STOPS
  its server: CDP's offline emulation covers only the page, not the worker's own fetch, so it passes even for a worker that
  cached nothing (verified: the previous worker, with no precache, fails this step). CI runs it as a second step.
- **sw.js**: network-first with a cache fallback, relative to its scope. A worker never controls the page that registered
  it, so nothing the FIRST load fetched was cached and an offline reload right after a first visit failed. Now the shell is
  cached at install and index.html posts the page's own resource list to the worker (a 'precache' message) once it is ready.
  (PLAN-PHASE17 17K: the list goes once the GAME runs, and each deploy has a cache of its own, named by its Last-Modified.)
- **Nothing comes from another server** (PLAN-PHASE17 17AH, page.test.js): a stylesheet elsewhere holds up the first picture and every script for as
  long as its server is silent. The letters are the game's own: `game/styles/fonts/`, one file for all weights of a family (Latin letters only),
  named in tokens.css and preloaded in index.html. They may still come after the first words are drawn. HTML follows by itself; what is
  drawn or measured on a canvas and kept has to be emptied when they come: `render/spriteCache.js` does it for its pictures and for `textWidth`.
- All shipped references are relative and case-exact (checked: 1106 relative references in js, css, html and the manifest;
  GitHub Pages is case-sensitive, Windows is not).

## Tooling
- `tools/pageshot.mjs` screenshots any served page; `tools/shots.mjs` is the tour of the real game;
  `tools/check.mjs` is the CI smoke test (real pointer/touch input, fresh profile). It asserts that a fresh
  realm's first frontier card offers Attack (a surrender is never offered before the first victory), presses
  Attack SLOWLY (150 ms between pointerdown and pointerup, with gold ticking and a forced card refresh in the
  middle: the button node must survive and the battle must start), checks the crown UI on the cards, the victory
  card and in the save, that music unlocked on the first gesture and follows the scenes, accepts a real-click
  surrender once one is on offer (growing the realm through the upgrade table if needed) and drives the
  music-volume slider and Leader-voices toggle. `tools/shots.mjs --only=battle` plays the battle frames (start,
  fight, capture, firestorm, victory, reveal, a rival fight with intent + threat chips, defeat) and
  `--only=hook` the crowns / leader banners / Realm / Settings frames, all with real input.
- `tools/playtest.mjs --variant=desktop|phone` plays a first session as a new player with real input (tutorial hints in order, first
  battle, victory and crowns, council shopping with "ECON" / "SHOP" lines (gold vs prices, scout and sabotage affordability), battles 2 and 3,
  3 h away and the welcome-back card past the cap, then the Found a Dynasty flow and the first D2 battle; `--dynasty=off` skips the last). Its
  bot reads the drag preview like a player (it sends only what `previewSend` says captures, and waits for the camp to refill otherwise) and prints a
  timeline of every panel that appeared, overlaps between panels, panels leaving the viewport, clipped text and console
  errors, with screenshots (`--prefix=qa`). It is read, not asserted; it is how the first-session bugs below were found.
- First-session rules found by it: a timed tutorial hint (step 0: 5 s, step 4: 10 s) counts down only while it is ON SCREEN
  (`main.js` calls `tutorial.update` only when the coach is visible; it used to run on the title screen, so step 0 was never
  seen); the welcome-back gold is credited at once but the HUD holds it back (`creditHold`, welcome flavour) until Collect
  sends the coins up (Escape or a scene change releases it); the Skip button of the victory sequence sits bottom-centre
  (top-centre belongs to the leader banner).
- `tools/shots.mjs --only=rc` writes the release-candidate gallery `screenshots/game/rc-*.png` (desktop, and `rc-phone-*`): title, first screen and first
  hint, frontier card, the tutorial battle with its arrow and a drag held over the soft target (green arrow), a fight, the victory card with its
  crowns, the next region's scouted card and a mid-game realm with prosperity III. The README's `docs/img/realm.jpg` and `battle.jpg` (1200x750 JPEGs)
  come from `tools/docshots.mjs` (since RC2): a mid-game realm with an owned card showing prosperity and Works, and a battle with no tutorial
  arrow and a held 100 % drag over a capturable settlement (the solid green "Capture" arrow); PNG copies go to `screenshots/game/doc-*.png`.
- **Launch assets** (`tools/launch-assets.mjs`, `tools/launch/launchArt.js`): `og.png` (1200x630), `icon-192.png`, `icon-512.png`,
  `icon-maskable-512.png`, `apple-touch-icon.png` (180), `favicon-32.png` and `favicon.svg` are rendered from the live game, never
  drawn separately. The icon composes `drawTileBase` (an island hex), `drawSettlement` (keep), `drawBanner` (player banner) and
  the real sea colour field (`seaRGB`), each size at its own resolution (vector drawing, so 48 px is crisp, not downscaled).
  Three kinds (`KINDS` in launchArt.js): `any` (rounded corners) and `apple` (full-bleed, opaque) have no safe zone to respect,
  so the island hex fills ~85% of the canvas height with a big keep and banner; `maskable` is full-bleed with everything inside
  the 80% safe circle, hence its small hex (contact sheet: `screenshots/game/launch-icons.png`). **`mini`** (`favicon-32.png`
  and the 64 px PNG inside `favicon.svg`, which keeps its name) is a simplified mark for 32 px and below: a deep-azure hex, the
  player banner as large as the hex allows with a cream halo (the azure cloth would melt into an azure hex without it), and
  the keep cut to a plain stone silhouette. Readability beats detail there. `og.png` is a real frame: `startNewRealm`, `conquerRegions(10)`, `advanceTenure(9)`, ambient at full
  quality, the camera on the lushest keep-and-windmill corner (`pickHero` scores owned regions), UI hidden, rendered at DPR 2
  and downscaled in page, with an HTML wordmark over it. `--seed` / `--zoom` / `--dx` / `--dy` / `--x` / `--y` reframe it;
  the committed card is seed 6. `--out` and `--preview` write elsewhere (a run with no `--out` overwrites the repo-root assets).
  `tools/shellcards.mjs` (the v1 generator, it would overwrite all of these with v1 art) is disabled unless `--v1` is passed.
  `docs/img/realm.jpg` and `battle.jpg` (README) live in `docs/` because `screenshots/` is git-ignored; retake them with `node tools/docshots.mjs`
  whenever the look changes (last retaken for RC2, after the colour-blind-safe faction colours). The service worker cache name was bumped (`hexdominion-v2-4`) and the shell now also precaches the maskable
  and apple icons.
- **`tools/cdp.js` launches Chrome with `--disable-gpu`: canvas work is rasterised on the CPU.** Frame
  times measured through it (shots.mjs, pageshot) are software-raster numbers and far worse than
  a real GPU (~2× at 1440×900); never use them as a pass/fail criterion. For real-GPU timings
  launch headless Chrome without `--disable-gpu` (e.g. `--use-angle=d3d11 --enable-gpu-rasterization`).
  Without a card the time inside the script says little: canvas calls are only noted, and painted after the script or in
  its middle (PLAN-PHASE18 18E). To know what a layer costs, read one pixel back after each of its calls.
- The Browser-pane preview does not run rAF while the pane is hidden. Pane screenshots come back
  cropped at DPR 1.75; prefer pageshot for full-resolution captures.
- In Git Bash never start a path with "/" (MSYS rewrites it); Node's own `fs` calls resolve `/tmp` to
  `C:\tmp`, while shell arguments are translated — pass scripts by path rather than reading `/tmp` from Node.


## The Living Frontier, integration side (round 4, Phase 1; ARCHITECTURE 10.1, 10.2, 10.5)
**The battle manager** (`game/app/battles.js`, `createBattleManager({ getState, getWorld, services })`, one in `main.js` as `services.battles`, dev `__hd.battles`)
- Owns every running battle: `state.battles` (BattleRun[]: `{ id, kind: 'attack'|'defense', regionId, battle, commander, auto, startedAt }` plus, for a defense,
  `fromRegionId, attackerFaction, raidId, first`). `main.js` calls `manager.tick(dt)` every frame BEFORE the scene, whatever scene is up, never behind the title.
  Each run has its own fixed stepper (interpolation: `alphaOf(id)`); speed and pause are global (`setSpeed`, `setPaused`), and any open dialog holds every
  battle (`setDialogHold`, wired to `onDialogChange` in main.js). `battleScene.waitForPlayer()` is the same pause, set by the game: main.js calls it BEFORE the battles' tick when more than `BATTLE_SCENE.awaySec` passed
  without a frame, the scene itself when Continue opens a saved battle; `waiting` in the HUD's data shows the words and the Resume button, and the hints stay away meanwhile (PLAN-PHASE24 24H).
- Per step and run: `beforeStep` (the view snapshots units and owners), the enemy `think()`, the steward for a run nobody watches or set to Auto
  (`battle/steward.js stewardDecide(battle, t, undefined, run.commander ? 'stalwart' : 'captain')`; its memo rides in `battle.steward`, so a resumed battle
  resumes its steward; `setStewardDecide(fn)` swaps it), `step()`, the crown tracker. Events go out per tick as `'events' (runId, events)`; the battle view plays
  fx/sfx only for its own run. `setGate(id, fn)`: the view holds its run while its fly-in, a hit-stop or its end sequence plays (exactly the old phase gate).
- A decided run emits `'ended'` once. The WATCHED run is finished by the view (its victory sequence / results card call `recordResult` then `finish`); an
  unwatched one is recorded and finished at once and emits `'remoteEnded' (id, { kind, regionId, result }, out)` (main.js: a toast; a won attack plays its
  conquest on the map where it is, `worldScene.onRemoteConquest`). `finish(id, { crownResult })`: an attack won -> `conquer` (which retakes an occupied
  region) + crowns + chronicle, moved here from the scene; an attack lost or retreated -> nothing; a defense won -> `defenseReward` (gold, militia drain,
  cooldown); a defense lost or RETREATED -> `occupy`. `recordResult` keeps the lifetime stats once per run. `busy()` is `meta/frontier.js busyFromState`.
- `start(spec)` refuses a fourth battle (`MAX_BATTLES` = 3) or a second battle on a region; it keeps a defense run's own id (drawn from `state.frontier.seq`).
- **Save** (`meta/save.js sanitizeBattles`): a legacy `state.battle` migrates into a one-element list (an attack, id 1). A run is kept only if `plausibleBattle`,
  its `regionId` matches its arena, an attack's region is still the enemy's and a defense's still yours; one run per region; at most 3; unique ids. `withDefaults`
  also sanitises `frontier`, `occupation`, `forts`, `militia` with the sim side's own sanitisers; `createGame` starts them empty (`defaultFrontier()`).

**The battle scene is a view** of `manager.focused()`: `switchTo(id)` (a camera flight, no intro; only while live, never mid end-sequence), `onMap` (the HUD's
**Map** button: the battle keeps running under its Captain; never offered in the very first battle), `enter({ runId })` opens a running battle from the map,
`enter({ resume })` the focused or first saved run. **Tab** on the battle map switches to the next battle (Shift+Tab the previous) and never wraps: from the
last one Tab moves focus on, so the keyboard is never trapped.
- **Defense runs:** site 0 is the ENEMY war-band camp (`campSite()` checks the owner, so the camp helpers, the tutorial arrow and the camp tag skip it);
  the timer pill shows `Hold m:ss` (the siege left) instead of Swift; Retreat asks "Abandon Fenwall?" (a retreat from a defense is a loss); the end has no
  conquest choreography: a fanfare and the **Defended** card (the reward it will pay on Continue) or the defeat cue and **Region lost** ("occupied by ...;
  retake it from the map", Back to Map only, no Retry). Walls draw a stone ring round the keep / forts in battle (`site.defMult > 1`). Attack arenas get
  `attackArenaOpts(state, world, regionId, manager.busy())` (busy sites and an occupier's captured fortifications).

**The tray** (`ui/battleTray.js`, `ui.tray`): one chip per run (kind icon and word, region, clock, a bar of your share of the troops, a red pulse when a settlement
of yours is outnumbered by what marches at it; still under Reduce Motion), built once per run and patched in place; the chip's name says everything. Beside it
the **Captain** toggle (`setAuto`; not called "Auto": the battle HUD's Auto is the supply-line switch). Shown on the map with one or more battles, in a battle
with two or more. `main.js updateTray()` feeds it 4x a second. Over a battle on a phone (battletray.css) it is one line: the other runs' chips (name and bar only) and
the watched run's Captain toggle; every part is still in the DOM, so a check must count what has `getClientRects()`. No row comes or goes during a press, except with `update({ now: true })`
(17W): `services.battleRows()` asks for the rows of a battle whose opening press may still be down.

**On the map:** crossed swords over every region being fought over (`render/battleMarkers.js`); incoming war bands marching keep to keep with their
strength (`render/warBands.js`, from `state.frontier.incoming`); occupied regions hatched in the occupier's colour (`render/occupation.js`) with a hatched
badge by the name (`labels.js occupied`); fortifications as structures (`render/fortMarks.js` from `fortsMarksData`). Region card: an owned region under
threat says "The X arrive in N s (Fair to hold)" with **Go**, or "Under attack: your Captain holds it" with **Watch**; an occupied one says "Occupied by the X:
retake it to restore its income, Prosperity II and 2 buildings" and its button reads **Retake**; a region already being fought "Watch the battle".

**The frontier loop** (`app/frontierLoop.js`, `services.frontier`): `tickFrontier` on ACTIVE time (the map or a battle up, the tab visible, no global pause, no
dialog). Announced raid -> a warning toast with **Go** and a live countdown (in place, once a second; on a phone the in-place update never waits behind a
leader banner), then the leader line. **Go** before arrival flies the map to the region and opens its card; the defense opens itself on arrival. Arrived ->
`defenseRunFor(state, world, raid, undefined, { nowMs, busy: manager.busy() })` + `manager.start`; unless Go was pressed, a toast "under attack: your
Captain holds it [Go]". The countdown posts the toast again every second, so it hears of the × by the toast's `onClose` and then leaves that raid alone (17Y);
`go()`, which the region card's Go calls too, takes that back. Dev/checks: `__hd.raid(toRegionId, { sec, first, mult })`.
**Fortifications panel:** the Works panel itself, parameterised (`createWorksPanel({ copy, iconFor })`, `createWorksChooser({ iconFor, listLabel })`), fed
`fortsPanelData`; callbacks `onBuildFort / onUpgradeFort / onDemolishFort` -> `meta/forts.js` + `fortsToast`. **Away report:** `resolveAway` after
`offlineEarnings` (boot and tab return), `awayReportText` on the welcome card (`.welcome-away`, a red rim when a region was lost; the card also shows for a
report alone). **Toasts** take one `action` button (`{ label, ariaLabel, onClick }`) and queue while a dialog is open (RC2).
**Tutorial** (F1 and F3 step aside after 12 s on the screen, as every `urgent` step does): F1 (on the map or in a battle, whichever comes first: a step without a `scene` shows in both;
PLAN-PHASE18 18M, there is no F2 any more): "A war band is coming! Press Go to defend it yourself, or let your Captain hold it." on the raid toast's Go; F3: "Two
battles at once: press Tab or pick one in the tray" on the chip of the battle you are not watching; F4: "Fortify your border..." on the raided region, then
its Fortifications Build, then the Arrow Tower row. `FEATURES.frontier` gates F1, F4 and the whole loop. `hintMonitor` resolves all of them on its own and
also fails a bubble over an enemy keep and a toast over an open dialog.
**Checks:** `check.mjs --only=frontier` (`tools/frontierChecks.mjs`, `tools/defenseChecks.mjs`), desktop and phone, real input: Map leaves a battle running and its
clock moves, a second attack, switching by chip and by Tab (never trapped), the unwatched battle steps, save and resume with two battles, the phone tray; a raid
toast with a countdown and Go, the defense opening on arrival with the enemy camp at site 0 and "Hold", the Captain commanding it unwatched, a defense won and
its reward, a defense lost -> occupied (forts, works, frozen prosperity moved), retaken with all of it back.

## Generals and Renown, integration side (round 4, Phase 2; DESIGN 10.11, 10.12; docs/briefs/phase2-hookup.md)
- **State:** `createGame` adds `generals` (`defaultGenerals(seed)`: the Marshal) and `renown`; `resetRegions` resets `renown` only; `save.js` sanitises both
  (`sanitizeGenerals(src.generals, seed)`, `sanitizeRenown`). The roster also survives New Realm and restart (`stateContainer.carryRoster`, regionId cleared);
  Settings > Reset wipes it (`newRealm(undefined, { keepGenerals: false })`).
- **Commanders:** an attack's commander is the card's pick (`world.js commanderPick`, a native select on the frontier card: the free Generals + the Militia
  Captain), else `bestFreeGeneral` (by `generalCredit(generalPart(...))`, 24I); `goto.battle({ regionId, commander })` -> `battle.js startBattle` -> `playerBattleStats(..., { commander })` and
  `manager.start({ ..., commander })`; Retry keeps it if still free. A defense gets `nearestFreeGeneral` at the announcement (`frontierLoop commanderFor`,
  in memory), re-checked at arrival. The tray row has a commander select: `sendCommander(run, id, state, world)` (meta/progression.js) mid-battle, which calls `assign` and lowers `run.labelAtAttack` when the attack is easier with the new one (PLAN-PHASE24 24K). The steward of an
  unwatched or Captain run is `stewardDecide(b, t, undefined, commanderStyle(g) ?? 'captain')`.
- **What a General is worth against a region** (PLAN-PHASE24 24I): `generalPart(general, world, regionId, foe, noPowers)` (meta/generalsState.js) is the one answer both `armyParts` and `bestFreeGeneral` use: null for who can do nothing there, else
  `{ kind, level, knows }`. `knowsFoe(general, factionId)` is the General's id, `champion:<faction>`; `playerBattleStats` multiplies the attack by it, the card by `DIFFICULTY.rivals.knows`; `knowsText` is the panel's and the recruit's line,
  `knowsThemText` the region card's. `catchUp(roster)` keeps everybody within `GENERALS.joinBelow` levels of the best: after any XP or Training (`recordGeneralLevels`), when a save is read and for a challenge's roster.
  Whoever makes a roster by hand (a tool, a test) calls it too, or the first load of that state changes it.
- **Endings:** `manager.finish` calls `settleCommander` for every decided run (`out.commander`, event `commanderSettled`); main.js `onDeeds(out)` (on every
  `'finished'`, and from a surrender) toasts the Renown (`crownAward.renown + result.renown + reward.renown`), level-ups and wounds, and shows the recruitment
  card when `result.recruited` (a modal with the champion's emblem, title, a line; a Chronicle entry of kind `recruit` with `data.text`).
- **UI:** HUD: a Renown laurel on the gold's second line (shown once Renown or a win exists) and a **Generals** button with a dot when a skill waits;
  `ui/generalsPanel.js` (dialog; cards built once per General: emblem, level and XP bar, passive, ability, status with Watch, skill picks with a confirm step,
  Train / Heal / Respec with costs and refusal words, Hire). Owned card: "Festival · N Renown" on the prosperity row (`festival` + `updateProsperity`, confetti),
  "Muster · 1" on a militia row. Battle HUD: the ability button (key **G**, spent after use; a Raid arms target mode and a tap on an enemy settlement fires it;
  fx on the `ability` event: a gold shockwave, its name, a burst on every shielded settlement); Foresight reveals every enemy march's intent line.
- **Tutorial:** G1 (battle, the ability button, after the first battle), G2 (the Generals button while a skill waits), R1 (a region whose Festival Renown can pay,
  then its Festival button). `hintMonitor` resolves them.
- **Checks:** `check.mjs --only=generals` (`tools/generalsChecks.mjs`), desktop and phone: the card's commander (default, keyboard change), Attack under it,
  the ability by press (and G on desktop), save/resume with the commander and the used ability, the tray picker changing the commander mid-battle (the used
  ability stays used), a skill pick with its confirm, Train, a Festival, a capital's champion recruited (card, roster, Chronicle), Found a Dynasty keeps the
  roster and resets Renown. Gallery: `tools/phase2shots.mjs` -> `screenshots/phase2/`.

## A varied map, integration side (round 4, Phase 3; DESIGN 10.13; docs/briefs/phase3-hookup.md)
- **State and callers (§3.3, §6, §7):** `createGame` / `resetRegions` add `boons` (`defaultBoons`) and `worldEvents` (`defaultWorldEvents`); `save.js`
  sanitises both. `canFoundDynasty(state, world)` at both world.js callers (the Lair is optional), `foundDynasty(state, seed, undefined, world)` in
  `stateContainer.tryFoundDynasty`. `app/income.js effectiveRegionIncome` multiplies by `typeIncomeMult(region)` (the card shows what a Gold Mine pays). The
  attack card's label and chance pass the card's commander: `difficulty(state, world, id, { commander })`.
- **Map:** `render/featureGlyphs.js` draws the type icons (pickaxe, bell tower, skull banner, broken arch, dragon head, in a round dark badge) and the twist
  glyphs (moon, snowflake, wave, haloed sun, gate, shrine). `labels.js` places the type badge left of the name (left of a capital's crown) and the twist glyph at
  the front of the frontier chip, inside the label's collision box. The label datum gets `type` (revealed regions) and `twist` (not owned). A plagued
  rival's revealed regions get a sickly yellow-green wash with dark hatching (`occupation.js tint`, a slow pulse unless Reduce Motion) and a plague mark
  beside their names (`featureGlyphs.drawPlagueMark`, label datum `plague`) while `plagueMult < 1`.
- **Card:** `regionCard.js` `features` rows (the map's own glyph on a 20 px canvas + name + one line): type (`typeText`; an owned region says what it still
  does, derived from `FEATURES.rewards`), twist (`twistText`, attack cards only), and "Boss: the dragon must fall" on a Lair. Realm panel: a boon line with
  `FEATURES.copy.dragonscale` while `state.boons.dragonscale`.
- **Battle:** `scenes/battleFeatures.js` (controller) + `render/battleFeatures.js` (drawing). Sprites for `bandit`, `gate`, `shrine` and the Ruins' tower
  (`spriteType`: `ancientTower` when `site.feature === 'ancientTower'`) in `sprites-buildings.js`. Night: a vignette, each tower's halved reach as a dashed ring,
  enemy badges read "?" until `isScoutedOrFree` or a neighbouring tile is yours (`drawTroopBadge` takes a string). Blizzard: a snow layer (sparse and still
  under Reduce Motion), Firestorm's pip reads "+50%". Flooded: high water over the region's river ribbons (one path per layer), planks where a road crosses.
  Holy Ground: every power button greyed with a lock (`is-holy`, aria "cannot be used on Holy Ground"); a press, or a `refused { reason: 'holy' }`, toasts why.
  Siege: the Gate is a gatehouse (curtain walls, portcullis, torches) with a "Gate" tag under it, and the keep it shuts wears a padlock
  (`drawTags`, after the badges); the keep's no-route words are "No route: take the Gate first"; the Gate's capture plays a "The Gate falls!" shockwave
  and the HUD line turns to "Gate breached: storm the keep!". Raid: a ring round each Shrine in its holder's colour, filling with the shared hold once all three are yours. Dragon: drawn perched (folded wings)
  or flying (a ground shadow, an arcing path), a health bar over it, a hit flash on `dragonHit`, the warning circle from `battle.dragon.breath` (fills as it
  nears, a countdown arc), a flame stream + fire bloom on `dragonBreath`, a fall (or flight) on `dragonFall`. The HUD's feature line under the timer: "Hold all 3
  Shrines · 2/3" (a bar; "hold N s" once all held), "Dragon" with its health bar ("fire incoming!" during a warning), "Siege: take the Gate first" / "the Gate is
  down", or the twist's name and effect.
- **World events:** `app/eventsLoop.js` ticks `tickEvents` after the frontier loop on the same active clock (not before the first won battle). An offer is a
  toast with a countdown, a primary button (Merchant "See deals", Duel "Accept"; the Plague, news already applied, just "OK") and a quieter "Decline"
  (`toasts.js` `secondary`, `has(id)`, `className: 'is-event'`: a wider toast with the buttons under the words, stacked below a leader line when one
  is up); a toast closed with its x stops re-opening. The Merchant opens a dialog with both deals (Renown for gold; a fortification
  level with region and type pickers and its `merchantFortPrice`), a refusal says so in the dialog. A Duel accepted builds `duelRunFor` (the free General
  nearest the region) and `manager.start`s it, then opens it. Chronicle entries (kind `event`, `data.text`) for every offer and outcome; the Duel speaks the
  rival's `battleStart` line. `manager.finish` has a Duel branch: `duelReward`, `out = { kind: 'duel', won, renown }`, never occupies, and a Duel lost settles
  no commander (no wound). The battle scene treats a Duel like a defense (Hold timer, "Yield the duel?") with its own result card (`duelWon` / `duelLost`).
- **Deeds:** `onDeeds` also toasts Dragonscale (and a highlighted Chronicle line) when `result.dragonscale`, and writes the Duel's Chronicle line.
- **Tutorial:** V1 (a typed or twisted frontier region), V2 (the first Siege: the Gate), V3 (the first Raid: a Shrine; the hold from the config), V4 (the Dragon's
  warning: the Bulwark button), V5 (a world event's toast), V6 (the settlement the Free Folk march on). `hintMonitor` resolves them.
- **Checks:** `check.mjs --only=variety` (`tools/varietyChecks.mjs`, seed 9), desktop and phone; `game/tests/integration.phase3.test.js` (save round-trip,
  card income parity, the manager's Duel branch, the steps). Gallery: `tools/phase3shots.mjs` -> `screenshots/phase3/`. Dev hooks: `__hd.offerEvent(kind)`,
  `__hd.events`, `__hd.featureInfo()`.

## Goals and Rivals, integration side (round 4, Phase 4; docs/PLAN-PHASE4.md; docs/briefs/phase4-hookup.md)
- **One glue file:** `app/goals.js createGoals({ getState, getWorld, ui, services })` (as `services.goals`) owns no rules. `tick(dt)` runs every frame after the
  frontier loop (throttled to 400 ms): `tickStreak`, `drainDeedNews` (a stamped toast + a Chronicle line per tier; held back while a battle is on screen),
  `drainGrudgeNews` (the `grudge` voice) and `ensureBounties` every 2 s. The battle manager's `'finished'` event calls `goals.onFinished(snapshot, out)`:
  `onBattleEnd` with `snapshot.summary` (`battles.js finish` builds it with `battleSummaryFor`), the streak, a Vendetta's end (Trophy toast, voice lines),
  a Duel's voice line. In a challenge too (PLAN-PHASE17 17AF: skipped there, a lost attack kept its streak); `goals.js guard` keeps the board out. `main.js onDeeds` calls
  `goals.onConquest` for every conquest (a surrender too); the world scene calls `onProsperity` (Festivals), `onFortBuilt`, `onScout`. **Rule:** every hook's completions go straight to `claim()` (`claimCompleted` + a seal-stamped toast + a Chronicle line).
- **The streak breaks only on an ATTACK lost or retreated** (Phase 5 §5E): a retreat from a defense already costs the region, so it costs no streak, and the
  defense's "Abandon?" confirm carries no streak warning. The attack's Retreat confirm adds `goals.retreatWarning()` while a streak is alive. `streakPays()` is false under Bounty
  Hunters and where no gold is paid (17AF): the chip, the warning and the word at its end are left out there; the streak itself counts.
- **UI choice (§2.2): the Bounty Board is the top of the Regions panel** (`regionsPanel.js` board, one row per slot, built once per slot and patched; the
  Reroll press survives refreshes). The HUD's Regions button carries a dot while a contract on the board is unseen (`hudData().boardNews`; opening the panel
  calls `markBoardSeen`). `wasUnlocked` is what the first look of a session found: a board still shut (also one that waits for the pacer's turn, below) lights the dot when it
  opens, one already open counts as seen (PLAN-PHASE17 17AF). Rival rows (met leaders, a Grudge meter each, `ui/grudgeMeter.js`) sit under the board; a rival's region card has the same meter.
- **HUD tabs** hang under the bar's left edge (`hud.tabsEl`): the streak's flame chip ("×1.2 · 3", a ring that drains with the window; static under Reduce
  Motion) and the envelope pip that reopens a closed world-event offer.
- **Realm panel:** `ui/deedsPanel.js` `createDeedsSection` (the grid: medal, pips per tier, a bar, "what the next tier asks · what it grants" from
  `app/goalsCopy.js deedGoalText`) and `createTrophySection` (a banner per Vendetta beaten, shown once a rival is met).
- **Vendettas:** the frontier loop's raid toast gets `className: 'is-vendetta'` (a red banner with the leader's pennant); the battle draws the Champion with
  the leader's pennant and plays "{Leader}'s champion has fallen!" (`battleHud.showChampionBanner`) on `championFell`.
- **Tutorial:** Q1 (the board has opened: the Regions button), Q2 (a Vendetta's Go). **Checks:** `check.mjs --only=goals` (`tools/goalsChecks.mjs`);
  gallery `tools/phase4shots.mjs` -> `screenshots/phase4/`. Dev hooks: `__hd.vendetta(faction, opts)`, `__hd.bounty(kind)`, `__hd.goals`,
  `__hd.conquerRegion(id, { hooks: true })`.

## Dynasties that change the rules, integration side (round 4, Phase 5; docs/PLAN-PHASE5.md; docs/briefs/phase5-hookup.md)
- **Worlds:** every `generateWorld` for a state goes through `worldOptsFor(state)` (`stateContainer` boot, found, import): Long Winter, Age of Dragons and
  Open Roads shape the continent, and a reload must regenerate the same one. `newRealm` makes the first continent itself (`{ shore: true }`; a new realm has no Edict).
- **Coast and rivers (PLAN-PHASE26):** `state.shore` says how this realm's continent was made. `createGame` takes it from `world.shore`, `foundDynasty` sets it for every next continent, `save.js` reads anything but `true` as
  `false` (a save from before), `worldOptsFor` passes it on. Whoever changes how a world is made does it behind such a field: the map of a realm in play must not move. `tools/campaign.mjs --coast=old` plays the older coast in every dynasty.
- **Glue:** `app/dynasty.js createDynasty(...)` (as `services.dynasty`) builds the ceremony's data, the Realm panel's `dynastyRules` (Edict, laurels) and
  `legacy` (the tree view: `legacyTreeText` + `legacyInfo`, states owned / affordable / short / locked with a reason), and `ui()` (the few UI facts:
  Iron Will, Lone Banner, ability uses, streak, raids, Bounty slots, Quick Conquest). It maps the config's icon names to the UI's own: an Edict crest per
  Edict (`edictIron` ... `edictRoads`), a medallion per Legacy branch (`legacyWar/Realm/Court`), a mark per Challenge (`challengeIronWill/Overrun/LoneBanner`,
  drawn inside the laurel). Legacy points use the `tree` icon.
- **The founding ceremony** (`ui/ceremony.js`, replaced the old confirm; `world.js onFoundDynasty`): a five-page stepper over the live map (a veil, a
  gold-rimmed panel; full screen below 600 px): summary (stats, stars, Legacy earned, the "Save the map" keepsake moved here from the old confirm), the
  Legacy tree, the Edict cards (a radio group; Next is refused until one is picked), the Challenge toggles (the "harder" warning lights when one is ticked),
  and "Found the House of {name}" with a recap. The House is named after the home region of the continent being left. **The seed is drawn when the
  ceremony opens** (`container.nextSeed()`): the Edicts are drawn for it and the new continent is made from it.
- **Ceremony Legacy is bought on a PREVIEW** (`dynasty.beginSession(seed)`: the real record + `legacyPointsForFounding`), because the points the founding
  grants exist only on the state `foundDynasty` returns. Heralds bought there redraws the Edicts (the preview's nodes). "Found" passes the buys as
  `legacyBuys` (`foundDynasty` applies them before the dynasty-start effects, so War Chest / Royal Treasury count at once); the container also buys any
  that did not land, in order. Closing the ceremony (×, Escape) discards the preview: nothing is spent.
- **Realm panel** (`ui/dynastyPanel.js`): the Edict (crest, name, gain and price lines) and the laurels at the TOP of the body; the Legacy tree (branch tabs,
  spend any time, `onBuyLegacy(id, 'realm')`) under the stats, once a founding has granted Legacy. Results are said under the tree, never as a toast.
- **Quick Conquest** (`app/quickConquest.js` as `services.quick`; `ui/quickOverlay.js`): `meta/quick.js` is imported lazily (no button until it loads).
  The card's `quick` datum is `cardData(regionId, commander)` (null = no button; greyed with a reason while the region is busy); the button sits beside
  Attack (`.region-card-actions-row`; icon-only on a phone). A press: `createQuickConquest` with the card's commander, then `stepQuickConquest(job, 600)`
  per animation frame (a hidden tab falls back to a 16 ms timer) while the overlay's bar fills over at least 1.1 s (0.5 s with Reduce Motion), then
  `finishQuickConquest` (ALL the meta bookkeeping, the Bounty Board included). The world scene then clears the region's intel, writes the Chronicle line,
  calls `onDeeds({ quick: true, ... })` (Renown, level-ups, a recruit; `quick` stops a second `goals.onConquest`), plays the conquest choreography, toasts
  "{region} is yours: Victory crown, +N gold". A loss calls `onDeeds` too (the commander's wound), `goals.onStreakEnded(out.streakEnded)` and shows a small card with
  "Attack it". Won or lost: `services.onBoonGold(out.boons)` (main.js; Plunderers, Privateers, Fortune Favours: the same notices as after a battle) and
  `goals.celebrateClaims(out.bounties)`. No battle of the manager's finishes here, so whatever listens to its `finished` must be called by hand (17Z).
- **Rules in the UI:** Iron Will: every power button locked with "No powers: Iron Will" (`powers[i].blocked`, drawn like Holy Ground) and a press or a
  sim `refused { reason: 'ironWill' }` toasts it. Lone Banner: `commanderFor` (meta/edicts.js) at every commander choice (card, battle start, defense
  auto-assign, tray); the pickers offer only the Militia Captain; no ability button (the sim gives none). Warrior Kings: the ability button reads
  "{name} · 2" and counts down (`abilityState().uses/left`). Bounty Hunters: no flame chip and no streak words on Retreat. Peace of the Crowns: no Grudge
  meters (card, rival rows); raids never fire. The Bounty Board renders however many slots the state has.
- **Tutorial:** D1, the first ceremony: drawn INSIDE the ceremony over the Edict cards (`ceremony.setEdictHint`; the coach layer is under dialogs), seen
  when an Edict is picked (its rule is always false, so the coach never picks it). D2: the card's Quick Conquest button, after M1, last in the table,
  12 s; it carries `afterDone: true`, a new step flag the controller honours (founding a dynasty sets `tutorial.done`, which silences ordinary steps).
- **Streak (§5E):** see the Phase 4 section: only an attack lost or retreated breaks it.
- **Checks:** `check.mjs --only=phase5` (`tools/phase5Checks.mjs`, desktop and phone, seed 7). Gallery: `tools/phase5shots.mjs` -> `screenshots/phase5/`.
  Dev hooks: `__hd.completeRealm()`, `__hd.grantLegacy(n)`, `__hd.dynasty` (`buy(id, 'realm')`, `realmData()`, `session`).

## Phase 6: the Ashen Host (2026-10-04)
Spec: `docs/PLAN-PHASE6.md`. Pure API: `docs/briefs/phase6-hookup.md`.

**Faction look**
- The Ashen Host is `FACTIONS[5]`: slate `#5c5b64`, dark `#2c2b33`, glow `#a9dfd6`, with bone `#e6dcc4` on the emblem and FX. CIEDE2000 separation is checked by `ui.a11y.test.js`.
- Its territory wash is drawn 1.9× stronger in `render/territory.js`, because slate disappears into the terrain otherwise.
- The emblem is `skullCrown` in `ui/icons.js`, and the same shape in `render/sprites.js` `drawEmblem`.
- Rotation: everything faction-indexed reads `world.factions`. Absent rivals have `absent: true`; never assume ids 2–4.

**Battle effects:** `scenes/battleAshen.js` (a controller wired into `scenes/battle.js`) draws with `render/ashenFx.js`.

| Event | What it shows |
|---|---|
| `fallenRose` | pale wisps and "+N risen". War band growth reads "+N join the Host"; a Gravewarden rise is drawn in your blue. |
| `fallenBurned` | ember wisps and "N burned". A Firestorm in an Ashen battle also draws its burning ground for `ASHEN.fallen.burnSec`. |
| `rising` | a 3 s ash-ring telegraph ("The dead stir…"). It is redrawn when a battle resumes mid-telegraph. |
| the rising `send` | a shockwave and "The dead rise! +N" |
| `risingCancelled` | "The Rising burns!" |
| `raiseFallen` | the Gravewarden's ability: wisps and "+N raised", on top of the shared ability effect |

Under Reduce Motion there are fewer wisps and no tails. Wisps are capped per site so the additive glow never blows out to white.

**Text and hints**
- An Ashen region card has a row from `fallenLine()`, so its number comes from config. A capital adds the Barrow Keep line.
- The Vendetta banner uses `championTitle()`, which gives "Barrow Knight" for the Ashen.
- Tutorial A1 (`ASHEN.copy.hint`) comes after M1 with `afterDone`. It points at the lowest-tier Ashen frontier region and is marked seen on `ashenCardOpened`.

**Checks and dev hooks**
- `tools/phase6Checks.mjs` runs as `check.mjs --only=phase6`.
- Dev hooks: `__hd.ashenInfo()` and `__hd.hintFacts()`.

**Known gaps** (both closed in Phase 7, §7C)
- ~~No live check exercises Raise the Fallen.~~ `phase6Checks` step 7: the Gravewarden commands an attack, troops fall, a real press on the ability raises them.
- ~~The burning ground isn't restored after a save and reload.~~ `battleAshen.js` now draws it from the sim's own `battle.fallen.burns`.

## Phase 7: Boons and Relics (2026-10-04)
Spec: `docs/PLAN-PHASE7.md`. Pure API: `docs/briefs/phase7-hookup.md`.

**Glue:** `app/boons.js createBoons(...)` (as `services.boons`) owns no rules. It maps every Boon, Duo and Relic id to its own icon in `ui/icons.js`
(`BOON_ICONS`, `RELIC_ICONS`; config icon names are only keys, unknown ids fall back to `boonCard` / `chest`; `ui.phase7.test.js` holds the mapping),
builds the plain data (`hudData` -> the chip, `realmData` -> the strip and the Reliquary, `relicCard` -> the card line, `relicMarks` -> the chests), and
drives the three moments (`ui.boonDraft`, `ui.duoReveal`, `ui.relicClaim`, all mounted in main.js's `ui`).

**The manager (`app/battles.js`):** attack wins call `conquer(..., { viaBattle: true, labelAtAttack: run.labelAtAttack })` (only Fair-or-harder, typed
or capital wins draft); every finished attack or defense calls `boonBattleEnd` (the result rides on the `'finished'` snapshot as `boons`; main.js toasts
Plunderers / Fortune Favours); `pausedCooldownTick` runs while paused or gated (the Sundial). `stateContainer` calls `syncRelics` on load and import.

**After a watched win (`battle.js onResultsContinue`):** Continue applies the win AT ONCE (`manager.finish`, so the offer exists), then
`boons.afterBattle({ before, regionName }, go)` plays the post-battle moments **one at a time, in this order**: the Relic claim (if the region held one)
-> held moments (a capital's recruit card: `battle.js` calls `boons.beginSequence()` before `finish`, and main.js `onDeeds` routes `showRecruit` through
`boons.holdMoment(fn(done))`) -> the Boon draft (if this battle made a new offer: `offerSig` before/after) -> `go()` (the fade and the map's conquest
choreography). Nothing is ever stacked. Off screen (a surrender, a Quick Conquest, a battle nobody watched) `boons.tick(scene)` gives a new offer one
toast and the chip, and plays a new Relic's claim on the map once no dialog is open.

**The draft (`ui/boonDraft.js`):** built once and patched; frames by `data-rarity` = common | rare | legendary | cursed (cursed wins over rarity, the
word says both); `.is-champion-eye` frame; Reroll shows its Renown price; "Decide later" / × / Escape leave it pending (the HUD's `.hud-boon-chip`
reopens it, so does the strip's "Choose your Boon"); a replaced offer shows `BOONS.copy.missed`. On a phone the cards become rows. An offer can hold two
Boons or one (`choices`, a late dynasty): the cards left over are hidden, `last` says so in words. `rerollBoonsInfo(state, world)` gives `reason`: 'none' |
'empty' (every Boon that is left lies on the table) | 'renown'. A pick plays
`celebrate` (~0.6 s, instant under Reduce Motion), then the Duo reveal when `pickBoon` returns `duo`.

**The strip and the Reliquary (`ui/boonsPanel.js`, Realm panel):** the strip sits under the Edict line (the War Council on a 360 px phone has no room);
Boons, active Duos (round teal) and held Relics (round gold); a tap/hover/focus shows the line under it. The Reliquary: 8 slots, found ones lit, the
ones held this dynasty ringed, unknown ones a dim chest.

**Map and card:** `render/relicMarks.js` draws a chest by the keep of every revealed region holding a Relic (24-44 px, gold halo, a steady spark
and a flash every ~2.6 s; still under Reduce Motion); `relicMarkPos` gives its screen point. The region card's features hold a `.region-card-relic`
line ("Relic: Sundial. ...") on the frontier.

**Battle:** `scenes/battleBoons.js` turns `boonTriggered` into small icon pops (at most 6, merged per place, 1.5 s) and draws Scorched Earth's ground
from `battle.boonFx.scorch` (so it survives a reload); Banner Bearer pulses the ability button.

**Tutorial:** K1 is a static line inside the first draft (rule always false, seen on `boonPicked`); L1 (R1 was taken by the Festival) points at the
lowest-tier frontier region holding a Relic, after M1, `afterDone`, 12 s, seen on `relicCardOpened`.

**Checks:** `check.mjs --only=phase7` (`tools/phase7Checks.mjs`, desktop and phone); gallery `screenshots/phase7/`. Under `check.mjs` and `hints.mjs`
(`?dev=1` only) `window.__HD_TEST_NO_BOON_MOMENTS` makes the claim and the post-battle draft wait on the chip, so the older flows' "Continue -> map"
still holds; phase7Checks turns it off. Dev hooks: `__hd.boons`, `offerBoons(ids | 'champion', source)`, `grantBoons(ids)`, `placeRelic(regionId,
relicId)`, `boonFxInfo()`.

## Phase 8: fast, clear, a bit more to find (2026-10-04)
Spec: `docs/PLAN-PHASE8.md`. Pure API of the content top-up: `docs/briefs/phase8-hookup.md`.

**Measuring: `tools/perf.mjs`** (CDP, no dependencies; `--only=load,frames,meta,save`, `--runs=N`, `--json=`, `--label=`, `--root=<dir>` to measure another copy
of the game, `--proto=h1`). It serves the repo the way Pages does (`tools/perfServer.js`: `/temp/`, gzip, HTTP/2 over TLS with a self-signed certificate made
once by openssl; Chrome runs with `--ignore-certificate-errors`). Over plain HTTP/1.1 Chrome opens 6 connections per host, so ~250 modules at a 165 ms round
trip queue for seconds no real visitor waits; `--proto=h1` shows that case. Load: a cold profile per run, Fast 4G (165 ms, 8.1 / 1.35 Mb/s) and 4x CPU;
"title" = the first frame with New Realm on screen and the splash gone, then the tool presses it at once and "map" = the second world frame (both from
navigation start, in the page). Frames: 4x CPU, 1440x900 DPR 1, **the GPU on** (`cdp.js launch({ gpu: true, args })`; frame times under `--disable-gpu`
are software-raster numbers), rAF interval median / p95 plus the frame's CPU work, on the map (a slow pan), a 14-squad battle, an Ashen fight with
wisps (Dynasty II, seed 7001) and a Dragon fight (seed 9). Meta: `perf.metaMs` (main.js now times autosave + idle + prosperity + frontier + events +
goals + Boons apart from the battles and the scene; `__hd.perfSample()` also returns `metaAvgMs`). Boot marks (`performance.mark`): `hd-modules`,
`hd-world`, `hd-setworld`, `hd-chunks`, `hd-baked`, `hd-first-frame`. In-page stages: `tools/perfStages.js`. New dev hook: `__hd.foundDynasty({ seed })`
(no ceremony). Measure on a quiet machine: the 4x throttle is relative to the host, and the same build measured 2x apart in one afternoon.

**What was slow and what changed**
- **`#ui:has(...)` rules restyled the UI every frame** (any text change inside `#ui`, e.g. the gold counter, re-matched them and restyled the toasts, the tray
  and the leader banner: ~4.6 ms a frame at 4x). main.js `syncUiFlags()` now sets `#ui[data-hud|battle|tray|tabs|toast|event-toast|banner-in]`, written only
  when one changes; the CSS rules use them with the SAME specificity (one repeated attribute per class/attribute of the old `:has()` argument). Smaller
  `:has()` rules scoped to one panel stay. **Never add a `#ui:has()` rule.**
- **Hint facts every frame:** `tutorial.anyPending(scene)` (steps left to show?) gates `hintFacts` in both scenes (a veteran's map gathers nothing), and the
  world's region-wide facts (Forts, Renown spends, every region) are recomputed at most every 250 ms (`slowHintFacts`). Toast lookups return early with no toast.
- **Squads** (`render/sprites.js`): the soldier figure (shadow + two dots) and a squad's banner are baked (`render/spriteCache.js`: device px, half-pixel
  quantised, capped 700, emptied when the web fonts arrive) and blitted; a still troop badge (pills on squads and settlements) is baked per label, colours
  and size, a pulsing one is drawn live (`opts.live` forces the old path). `drawSite` no longer save/restores per settlement.
- **Labels** (`render/labels.js`): the name (stroke, owned shadow, fill) and the difficulty chip are baked per look and size and blitted while the zoom
  holds still for 2 frames; during a zoom they are drawn live. Marks (torch, crown, type badge, pips) stay live.
- **Fog** (`render/cloudLayer.js`): the half-resolution fog buffer is reused for 120 ms while the camera (x, y, zoom, size), the hidden set and the fade
  are unchanged and nothing is parting.
- **Boot:** `<link rel="modulepreload">` for the whole boot graph (246 modules) in index.html, written by `tools/modulepreload.mjs` between two markers
  (`--check` fails when stale; check.mjs runs it). The browser fetches everything at once instead of level by level. The same block holds
  `<meta name="hd-lazy">`: the import() targets (the Codex, Quick Conquest, the bot), which index.html adds to the service worker's precache list so a lazily
  loaded module works offline after one visit. They are loaded with `importLater(path, import.meta.url)` (`game/app/later.js`, PLAN-PHASE24 24M), never with `import()` itself: in Safari's engine a module whose load once
  failed is not fetched again until the page is opened anew, so the network is asked first. Dev `?seed=N` no longer generates two worlds (`container.boot(seed)`). The sea field
  (`render/seaField.js`) smooths each lattice row on first use with a table-driven Gaussian (was: the whole lattice, ~19 exp() per sample, at boot).
  The boot no longer bakes every chunk before the title (`terrain.schedulePrebake` + `prebakeStep(4 ms)` per frame after the first) nor prewarms the
  ambient sprites (they bake in the ambient layer's budget); the title draws with `terrain.draw(..., { newBakeMs: 30 })`, so its chunks fill in over a few
  frames under the fading splash. New Realm, a dynasty and an import still `prebakeAll` behind their fades.

**Before / after** (`node tools/perf.mjs`, HEAD = the Phase 7 commit served from a `git archive` copy with `--root`, measured back to back with the Phase 8
tree on 2026-10-04; HEAD's dev `?seed=` boot generated two worlds, about 0.2 s of its title time; the Ashen row's "before" is the first session's run,
since HEAD has no `foundDynasty` hook):

| measure (Fast 4G, 4x CPU, cold / 4x CPU, GPU on) | before | after | budget |
|---|---|---|---|
| title interactive | 4183 ms | 2204 ms | < 3500 |
| map playable (New Realm pressed at once) | 5383 ms | 3537 ms | < 6000 |
| map, slow pan: median / p95 | 19.8 / 32.8 ms | 14.8 / 24.7 ms | < 20 / 33 |
| big battle (14 squads): median / p95 | 22.5 / 41.0 ms | 13.6 / 25.0 ms | < 20 / 33 |
| Ashen fight with wisps: median / p95 | 35.4 / 49.2 ms | 11.8 / 21.7 ms | < 20 / 33 |
| Dragon fight: median / p95 | 24.2 / 40.8 ms | 12.5 / 23.0 ms | < 20 / 33 |
| meta tick, late Dynasty II (avg) | 0.89 ms | 0.54 ms | < 2 |
| save, late Dynasty III (mid-battle) | 6.5 KB | 6.6 KB (11.9 KB) | < 200 |

**Preload scope (lead's question):** the block is the STATIC import graph of `game/main.js` only, i.e. exactly the modules the boot evaluates before the
title anyway (they were all fetched at HEAD too, just level by level). The `import()` targets (the Codex, `codexTopics`, `meta/quick.js`, `battle/bot.js`:
56 KB) are not preloaded. The post-boot panels the plan names as lazy candidates (ceremony, Boon draft, Duo reveal, Relic claim, Quick overlay, welcome,
Generals panel) are still static imports constructed at boot; making them lazy would take 7 modules / 50 KB out of 2532 KB (2%). A/B, same tree, back to
back, 3 cold runs each: with the preload block title 2190 ms / map 3918 ms; without it title 3218 ms / map 4849 ms.

**The Codex (§8B)**
- `game/app/codexTopics.js`: `CODEX_GROUPS` (the plan's nine), `CODEX_TOPICS` (34 pages: id, group, title, icon, 1-3 plain sentences, `numbers` built from
  config at load, and `seen(state)`, a defensive read of the save that never writes), `PANEL_TOPICS`, `codexData(state, asked?)` -> `{ groups, unlocked, total }`
  (a locked topic carries no text or numbers; `asked`, the page a panel's "?" names, is never locked). A page about what every continent has is open from the
  second dynasty on (`later(state)`): the save's own traces of a system start over with each founding (17Z). Any number on a page is a config value through `pct`, `secs`, `mins`, ... (never typed).
- `game/ui/codex.js` (`createCodex({ onClose, onRevisitHints })`, `open(data, topicId?, { revisit })`): a `watchDialog` panel appended to `document.body`,
  above every other panel (`z-index: --z-modal + 2`), so a panel's "?" opens it on top and Escape returns to that panel. The list is grouped buttons
  (`aria-current` on the open page, locked ones named "X: not yet discovered", arrows / Home / End move through it), the page has the icon, the title
  (focused when a topic is chosen from the list), the sentences and a `<dl>` of numbers. Below 640 px list and page take turns ("‹ All topics").
  Footer: the "Seen it before? Revisit the tutorial hints" switch (main.js `revisitHints`: on = `tutorial.replay()` after remembering the seen set, off =
  restores it).
- Entry points: Settings > Codex (`createSettings({ onCodex })`), and a "?" (`ui/codexHelp.js addHelpButton`, `.codex-help`) that main.js puts into the
  headers of the War Council (council), Realm (income), Regions (bounties), Generals, the Boon draft (boons) and the founding ceremony (founding).
  `services.openCodex(topicId)`. Both modules load on first use (`import()`); offline after one visit through `hd-lazy`.
- Tutorial H1 (last in `TUTORIAL_STEPS`, after M1, 10 s): "Forgot how something works? Settings has a Codex that explains every system." pointing at the
  HUD gear (`settingsBtn` anchor and fact), seen on `codexOpened`. Earlier steps always win (table order). `integration.app.test.js` lists the step order.
- Checks: `check.mjs --only=codex` (`tools/codexChecks.mjs`, desktop 1440x900 and a 360x740 phone): Settings > Codex by real presses, dialog semantics
  and focus, a locked topic with no numbers, Rally's numbers against `POWERS` read in the page, the arrows and Enter, fits 360 px, Back, revisit on/off,
  Escape back to Settings, the Council's "?" opens the Council page, the other panels carry a "?". Shots `screenshots/phase8/codex-*`.

**8C content UI** (`docs/briefs/phase8-hookup.md`)
- Icons (`ui/icons.js`, mapped in `app/boons.js`): Boons `boonVanguard` (spear), `boonWagon`, `boonRetreat`, `boonDrum`, `boonSapper` (pick at a tower),
  `boonSpoils` (sack under a crown), `boonLastStand` (keep behind a shield), `boonCartographer`; Duos `boonThunder`, `boonSiegeTrain`; Relics
  `relicScale`, `relicBell`, `relicTwinCrowns`, `relicSeal`.
- Events (`app/eventsLoop.js`): Deserters' toast offers both choices ("Muster everywhere" primary, "Weaken their next raid" secondary; the × just closes
  it, it lapses); the Harvest Festival's button carries its price and a refusal for want of gold says so and re-offers. Leader lines `deserters` (that
  rival) and `harvest` (the Merchant's grumbler). No `chronicle()` call for either (`acceptEvent` records them). The Merchant's fortification discount is
  read from `ev.deals[].priceShare` (the Merchant's Scale changes it).
- `scenes/battleBoons.js` pops for `vanguard`, `thunderCharge`, `supplyWagons` (+N), `warDrums`, `towerSappers` ("Sapped"), `lastStand`.
- Rearguard: `goals.js` toasts "Rearguard: the streak holds." when `onStreakBroken` returns `kept`.
- Gallery: `tools/phase8shots.mjs` -> `screenshots/phase8/` (event toasts, drafts of new Boons, the Realm strip and Reliquary, battle pops).

**The top lane (lead, after the Phase 8 review).** All top-centre notices share ONE column, each in its own slot: the leader banner first (placed under
the HUD / tabs / tray / battle top by `leaderBanner.js`'s `below` rule), then the toasts, event offers first (`.toasts > .toast.is-first { order: -1 }`),
then Deeds, contracts, Trophies, streak and Vendetta toasts in arrival order. main.js `layoutTopLane()` (inside `syncUiFlags`, before the coach measures)
pushes the toast column below the banner's layout box (`margin-top`, transitioned) while the banner is in or fading out. The old fixed offsets
(`#ui[data-toast] .leader-banner { 148px }`, `#ui[data-event-toast] ...`) are gone: they overlapped whenever the column was taller than one row.
A phone (< 768 px) shows at most two notices: `toasts.setMaxVisible(n)` (1 while the banner is in, else 2); toasts past the cap wait in the toasts' queue
and come out as others leave, and an event offer (it has a countdown) takes the slot of the newest ordinary toast, which steps back into the queue.
The column never moves UP under a pointer (THE CLICK RULE): when the banner leaves, the gap is kept while a pointer is down or a toast with a button (an offer,
a raid's or a Vendetta's Go) is on screen, and closes once it is safe; moving down for a new banner is immediate where no button is up (19D, below). The push is not transitioned (mid-slide
the toasts passed under the banner). Found by the goals check: the banner's fade ended mid-press, the column jumped ~100 px and the press on the
Vendetta's Go landed on the hint bubble that slid into its place. Urgent toasts (an action button or `is-event`) also take a phone slot from the newest
ordinary toast. Checks: `tools/hintMonitor.js` fails any frame in which two top notices' layout boxes intersect, or a phone shows more than two (so every check.mjs
variant and hints.mjs watch it), and `check.mjs --only=toplane` (`tools/topLaneChecks.mjs`, desktop and phone; the tabs on five screens) stages a toast, a leader line, a
Deserters offer, a Vendetta, a Deed and a contract and asserts no overlap, the order, the phone cap and the queue, before and after the banner leaves.

**The generals check's tray-picker flake** (failed 1 of 9 runs): the world scene's first frame moves focus to the map canvas when nothing visible holds it;
when the tray painted before that frame, the check's `focus()` on the picker was undone and ArrowDown went to the map (diagnosed: activeElement CANVAS).
The check now waits two frames, focuses the picker and asserts it holds focus before the key.

## Phase 9: the Daily Challenge and Scenarios (2026-10-04)
Spec: `docs/PLAN-PHASE9.md`. Pure API: `docs/briefs/phase9-hookup.md`.

**Sandbox = the container points elsewhere.** `app/stateContainer.js` gained `enterSandbox(pair)`, `leaveSandbox()`, `main()` and `inSandbox`. While a challenge is
played `container.get()` returns the challenge's own `{state, world}` (so the battle manager, the frontier loop, crowns, Boons, the world scene... run on it
unchanged) and the realm's pair waits parked; `leaveSandbox` points back at the very same objects. Both bump the epoch (stale welcome / idle pops are dropped;
`challengeMode` re-stamps the parked welcome card and prosperity cheers on the way back). Rules while `inSandbox`:
- autosave: `getState` is always `container.main().state` and `canSave` is false, so the realm's save is never written; the ONE exception is today's Daily
  paying its +1 Renown (`claimDailyReward`), saved at once with `autosave.save({ force: true })`. The realm is saved right before it is parked, so its save
  equals the parked state (the check compares both).
- skipped: the world-events loop, the Bounty Board (`goals.tick`, and `goals.js inChallenge()` for the board and all its hooks), hints (`tutorial.js hintsOn`, 17AF), prosperity ticks, offline earnings on
  `visibilitychange`, Found a Dynasty (hidden; `onFoundDynasty` refuses), a champion's recruitment card. The Codex and Settings > Export read the REALM; the code
  takes the challenges' record along (`challengeMode.recordForCode()`), and an import joins it with the one that is there (`takeRecord` -> `joinRecords`, then `syncBanners`; PLAN-PHASE17 17AD).
- said (PLAN-PHASE17 17AF): nothing there promises what only the realm keeps. `services.inChallenge()` in the scenes, `state.challenge` in the pure code: the Realm panel (`inChallenge`: its note, no lifetime records, no founding; `deeds`, `trophies`,
  `reliquary` arrive as null; `chronicle.single`: no "All time"), the War Council (an upgrade marked `whileAway` is not on its list, and what is not on the list is hidden: `listed`), the region card (`inChallenge`: not "forever"),
  `prosperityLevel` and `prosperityAt` (none by time), the claim of a Relic (`challenge`), the Boon strip.
- without gold (17AF): `paysGold(state)` (meta/economy.js, from the challenge's `incomeMult`) is false in a pure battle. The scenes then leave out what costs gold or brings it: the cards' `prosperity`, `works`, `forts` and `intel` (a region scouted by a
  Monastery or a Relic keeps its report, `offers: false`: no Sabotage), the "best value", the retreat's and the defeat's advice to buy (`defeatTip(..., { canBuy })`), the coins of a win. `regionCard` and `results` show income, bounty and reward only when
  they are more than 0, so nothing has to tell them; `council.update({ notice })` is a line on every tab (`powersNotice`, Iron Will's, is on Powers alone). A Bandit Hold's card has
  `FEATURES.copy.typeTextNoGold`, the notice of a surrender names gold only when some came.
- a loss that ends it (17AF): `lossEnds(state, world, spec, kind)` (meta/challengeGoals.js) asks `goalFailed` of a log with one more loss in it; `challengeMode.afterLoss(kind)` answers 'ends', 'over' (it had ended while this battle went on) or null.
  scenes/battle.js says it in the question before a battle is given up (in place of the wound and the streak, which end with it) and on the card, which gets `final` (no Retry).
- settings: the challenge state's `settings` IS the realm's object (a change made in a challenge is the player's); Settings hides the save code and Reset
  inside a challenge (an import or a reset leaves the challenge first).

**Modules.** `app/challengeMode.js` (boot graph, small): the entry, the run (play / resume / retry / leave), the loop (`tick` from main.js after the frontier:
`tickChallenge` on active time, the same `isActive` as raids), the battle log (`'ended'` stashes the run, `'finished'` calls `recordChallengeBattle`,
`'events'` -> `noteChallengeEvents`), the result, the record (`hexdominion.v2.record`) and the challenge save (`hexdominion.v2.challenge`, every 5 s and after
each battle; removed when a run ends; the hub offers "Resume" for one left by a reload, and `playAsked` asks before a new run ends it; `waitingLine(raw)` reads that save for the title without loading the kit). `app/challengeKit.js` (lazy, `import()` ~2.5 s after boot in an idle
moment, or on first use): re-exports the pure API and words it for the UI (`hubData`, `trackerData`, `resultData`, `starMarkText`); `ui/challengeHub.js`
(tabs Daily / Scenarios / Calendar / Banners, a `watchDialog`), `ui/challengeResult.js` (time, crowns, attempts, streak, stars, the share line with Copy:
`navigator.clipboard`, falling back to a selected textarea), `ui/goalTracker.js` (mounted in `ui.hud.tabsEl`, so the top lane already makes room; first of
the tabs, so that Leave stays where it is when another one comes or goes: PLAN-PHASE17 17Q). All three are lazy and listed in `hd-lazy` (index.html) for the service worker. Boot graph: 246 -> 248 modules (`challengeMode.js`, `config/challenges.js`).
- "Today" is `localToday()` (the local date); `?dev=1&today=yyyymmdd` pins it. Abandon / Retry record the run as it stands (an attempt) only when it was
  actually played (>= 1 s of active time or a battle): opening a Daily and leaving at once does not burn the first try.
- Entry: the title's Challenges button and Settings > Challenges (not from inside a battle), once `challengesUnlocked(realm)`. Back returns to where the hub
  was opened (the title, or the realm's map with `freshRealm`).
- The result waits for the watched battle's own results card and for any open dialog.

**Banner styles (§9C).** `render/sprites.js`: `BANNER_STYLES`, `setBannerStyle(id)`, `getBannerStyle()`, `bannerStyleVersion()`. Only the player's flags
(cloth colour = the player's azure) change: a two-tone hem, a bigger finial, a tinted emblem, a glow (ember, frost) and a fringe (ember, frost, bone). The
baked strips are rebaked when the version changes (`render/sites.js` clears its banner cache; the squad strips key on the style). The boot reads the stored
record's choice raw (`bannerOfRaw`) so the first frame already flies it. Chosen in Settings (and the hub's Banners tab); a locked style shows its rule.

**Codex and tutorial.** Codex group "Challenges" with `daily` and `scenarios` (numbers from `config/challenges.js` / `config/scenarios.js`); the hub's "?"
opens `daily`. Tutorial J1 (last in `TUTORIAL_STEPS`, after M1, `afterDone`, 10 s, the HUD gear, seen on `challengesOpened`): table order lets H1 (the
Codex) go first.

**Checks and gallery.** `check.mjs --only=challenges` (`tools/challengeChecks.mjs`). Dev hooks: `__hd.challenge` (play('daily', d) / play('scenario', id),
leave(), retry(), openHub(tab), record, kit, `dev.parkSig` / `dev.unparkSig` / `dev.lastOutcome`) and `__hd.challengeNext()`. Gallery: `screenshots/phase9/`
(the check's shots plus `tools/phase9shots.mjs`).

**The phase6 "Firestorm burns the dead" flake (step 5; found in the Phase 9 pass).** Not timing and not the sim: the Gravewarden's Lantern. A trace of a
failing run showed the burn covering the target the whole window, the assault trading (our squads dying) and `battle.fallen.acc[target]` never created,
i.e. `onAssaultTrade` never reached The Fallen Rise branch; by elimination `lanternGuards` (no rise, so no burn either, within 5 hexes of the War Camp).
The Relics a run holds by step 5 depend on which regions its earlier steps happened to conquer (logged: `[]`, `["dragonBanner"]`,
`["gravewardensLantern"]` across six runs), and the step's target (the Ashen settlement nearest a site of ours) sits inside the Lantern's radius. The
step now turns the Lantern off for its window and restores it after (`info` line prints the Relics held). Same pass: the A1 step read `hintFacts()` once
right after its dev conquests (the realm-wide facts are cached 250 ms), so it now waits for a fresh `ashenRegion`. `tools/hintMonitor.js` maps J1's text
to the HUD gear.

## Shared infrastructure: the post-battle queue and the top lane (Phase 10, 2026-10-05)
Every system since Phase 4 reaches the player through one of two queues. New moments and notices must go through them, never around them.

**The post-battle queue (modal moments, one at a time).** Owner: `app/boons.js`. A watched win's results card `Continue` (`battle.js onResultsContinue`)
applies the win at once (`manager.finish`, so any offer exists), then `boons.afterBattle({ before, regionName }, go)` plays, in this fixed order:
1. the Relic claim (`ui.relicClaim`, a veil, not a dialog; click or 3.6 s),
2. HELD moments: anything that would pop a modal while the battle is being finished. `battle.js` calls `boons.beginSequence()` BEFORE `finish`; while it
   collects, a caller passes `fn(done)` to `boons.holdMoment(fn)` (returns false when nothing is collecting: show it at once). Today: a capital's recruit card
   (main.js `onDeeds` -> `showRecruit`). `fn` MUST call `done()` exactly once when its card closes, or the queue stops,
3. the Boon draft, if this battle made a new offer (`offerSig` before/after),
4. `go()`: the fade and the map's conquest choreography.
Off screen (a surrender, a Quick Conquest, a battle nobody watched) `boons.tick(scene)` turns a new offer into ONE toast plus the HUD chip, and plays a new
Relic's claim on the map only while no dialog is open. Under `check.mjs` / `hints.mjs` (`?dev=1`) `window.__HD_TEST_NO_BOON_MOMENTS` parks the claim and the
draft on the chip. `tools/firstHourReport.mjs` treats results > relic > recruit > draft > duo that follow each other within 4 s as ONE moment (the only exception to
"20 s of play between two modal moments").

**Dialogs hold the rest.** `ui/dialogs.js` keeps the stack (`watchDialog` panels, `createModal` popups); `onDialogChange(count)` drives: the toasts' hold
(`toasts.setHeld`: new toasts queue, the ones on screen step back into the queue, out one by one 250 / 450 ms after the last dialog closes; same id or same words
merge, cap 4), the battles' hold (`battles.setDialogHold`), and, since Phase 10, the leader banner: while a dialog or a claim / Duo moment is up (`modalUp()` in
main.js) a new line waits (`heldLine`) and a banner already showing leaves; the waiting line is spoken 400 ms after the last card closed if it is younger than
`LINE_HOLD_MS` (8 s) and no hint is up (`syncHeldLine`, called from `syncUiFlags` every frame).

**The top lane (notices, never overlapping).** Owner: main.js `layoutTopLane()` (inside `syncUiFlags`, before the coach measures). One column under the top
chrome: the leader banner first (placed by `leaderBanner.js`'s `below` rule), then the toasts (event offers first via `order: -1`, then everything else in
arrival order). The toast column is pushed below the banner's layout box while it is in or fading out; it never moves UP under a pointer or while a toast
with a button is on screen (THE CLICK RULE), unless it no longer fits with the gap (17Y: then only a press holds it). **Nor DOWN, since PLAN-PHASE19 19D: a notice with a
button does not move by itself.** Every line goes through `ui.leaderBanner.update`: `lineWaits()` keeps it back (at most 8 s, `heldLine`) while a press is on the column, and, with a button in
the column, while an earlier line is up, with two buttons on a phone, or with no room under them (`leaderBanner.heightOf`); otherwise `bannerUnder` puts it under the notices, and it gives way when these grow. In `ui/toasts.js` an
offer leads the column (`is-first`) only where no button would be pushed; what leaves above a button by itself keeps its room (`carries`; `is-gone`: invisible, out of Tab's way) until that has gone,
the player's own press on it closes up, or the column no longer fits (`setTight`; if giving that room up is not enough, an offer under a "Go" does come to lead). A notice has its own width (360 px), so an offer that makes the column wider moves nothing sideways. Phones (< 768 px): at most two notices (`toasts.setMaxVisible`: 1 while the banner is in, else 2); a toast that
fires while the banner is up waits in main.js's `toastQueue` (dropped after 9 s; `dismissId(id)`, and a newer notice with the same id, take it off that list as well); urgent toasts (an action button or `is-event`) take the slot of the newest
ordinary toast. Callers `speak()` BEFORE `toasts.update()`. A toast with an `id` already on screen updates in place (no new notice).
`tools/hintMonitor.js` fails any frame where two top notices intersect or a phone shows more than two; `check.mjs --only=toplane` stages the mix.
What hangs above the column is measured since 17Q (`topChrome`, `pushUnder`): the gold bar, its tabs (two rows of them on a phone), the battles' rows, a battle's
top row; the battles' rows are pushed under the first two in the same way. "Under a pointer" is `clickDue()` (ui/press.js): until the press's click has come, not
only until the finger lifts. The flags on `#ui` that the notices and the battles' rows stand by (`data-hud`, `-battle`, `-tray`, `-tabs`) are not written either
while one of them is pressed. The column does not close up while the mouse is on a notice (`ui.toasts.mouseOn()`). On a phone held sideways the lane runs down
the left edge (`layoutLowLane`).
A toast that answers a press (a refusal, an instruction, what a tapped `title` says) carries `now: true`: it waits for no banner, takes the slot of the newest
ordinary toast at the cap, is one more beside nothing but urgent ones, comes first out of the queue and never goes back into it. It gets the class `is-answer`; on
a low screen `layoutLowLane` scrolls the column to it. An offer that its envelope brought back has `now` as well, but not that class: it leads the column, and it does go back into the queue (17Y). What an accepted offer brought (`eventsLoop.js answer`) is posted with `now`; the merchant's deal needs none (its dialog has ended the banner). Words that replace one another share an `id` (`refused`, `aim`, `auto`). `setMaxVisible` is asked every
frame, and a lower cap waits for a press on the column.
The region card's dock starts under what reaches over its place: `layoutTopLane` measures the gold bar, each of its tabs and the battles' rows and sets
`--dock-top` on `.hd-dock` (app.css; a phone's sheet takes its greatest height from it, a low screen has its own rule). Set as the card opens; after that not under a
press on the card or while the mouse is on it.
Beside an open card (not a phone's sheet) the column would come over it in windows under 1280 px: `layoutTopLane` then sets `--lane` on `#ui`, the width left of
the card, and `.toasts` and `.leader-banner` centre themselves in it. Not under a press on a notice or the mouse; back to the middle only once no toast with a button is up.

**The top of a battle** (PLAN-PHASE17 17R). `ui.battleHud.under` lists what comes up in the middle under the battle's line (the Paused tag, the ability's banner, the
champion's): `layoutUnderLine` in main.js gives each its `--under`, the lowest end of the line, the buttons, the battles' rows and of one another where they meet it
(a low screen has a fixed place for them). `topNews()` is `topChrome()` and the Paused tag: the toasts and the leader banner start under that. The two banners are gone within
3 s, so the toasts do not make room for them.
The battle's view: `applyBattleCamera` frames `arena.focus`, with 0.6 hexes for the roofs, between `.battle-top` and `.battle-sendrow` as they are laid out (the HUD is hidden during the
fly-in, so `frameRect` shows it for the measuring; `setupView` fills it first). `services.battleRows()` lays the running battles' rows out for this battle and returns their box, or
null; if a settlement would lie under them (`hidesSite`) the battle is framed below or beside them, whichever leaves it larger. `roomForRows()` asks again when a run is added while the
battle is watched, unless a press, an aim or a flight is on, or the view is no longer where it was put. A resize frames anew.
`check.mjs --only=battleline` (`tools/battleLineChecks.mjs`).

**A narrow screen** (PLAN-PHASE17 17S), under 360 px: `styles/components/narrowscreen.css`, imported after `lowscreen.css` and before `a11y.css`, with a second block for a
folded phone (under 320). Its bound in JavaScript is `NARROW_SCREEN` / `isNarrowScreen(w)` in ui/screen.js; a unit test compares the two, and the place where the panels start
(`top: 104px`) with the top of the free map (`freeRect` in scenes/worldLayers.js: 106), because both stand under a gold bar of two rows (86 to 92 px by the text size). What else
hangs under the bar is measured (the top lane, above) and needs nothing. A rule that must win over a doubled class or an attribute rule doubles its own.
The send row keeps to one line from 344 px up at every text size, and from 320 px at the usual and the Large one: Auto goes without its picture and the four sizes stand closer (at the
larger sizes by the rules up to 400 px in options.css). The Challenges' four tabs are of one width, each icon over its word, on every phone (challenges.css).
The Demolish question's two buttons go under its words where these would have less than 6rem beside them (works.css); the row is a flex row only while it asks.
Every notice with a button (`.toast:has(> .toast-action)`) has it under its words, the ✕ in the corner (PLAN-PHASE18 18P): beside a long region's name neither had room.
**The "·" between two facts** (18P): words that may take two lines go through `dotted(text)` (ui/format.js), which makes the space before each dot one that does not break. `setText` and `h` do not do it
by themselves: two components compare a button's words with what they are about to write. A dot that parts two elements belongs into the first one (the region card's Prosperity). The audit's `dots` finds the rest.
The coach's tail (`tailSpot` in ui/coach.js) stands at the middle of its target, or at the nearest spot where it passes between what lies in its way.
`calledName(name)` (meta/generals.js) is the one word a General goes by where there is no room for more: the first that is no honorific (`GENERALS.honorifics`).
A world is generated again from its seed at every load, and three tests pin existing worlds byte for byte: a region's name is never corrected afterwards.

**A mixed ground or frame needs a plain partner** (PLAN-PHASE17 17W): whatever sheet says `background` or `border…` with `color-mix()`, `styles/components/nomix.css` says it once more for the same
selector in plain colours, inside `@supports not (color: color-mix(…))`. With a variable in it an old Safari does not skip such a line for an earlier one, it takes it as not said (a clear ground, no
frame). `ui.safari.test.js` compares the two both ways; `color`, shadows and glows need none. To look at it: copy the game, rename `color-mix(` in every sheet, open it in Chrome.

**A set of tabs stands still** (PLAN-PHASE17 17S): choosing one moves none of them, nor what stands by them (`still` in tools/textAuditChecks.mjs plays every set). The War Council hangs
from the bottom of an upright phone, so it has one height for its three tabs (`height: min(72%, 40.5rem)` in council.css, `auto` again on a low screen); its hint where the best value
is has a fixed place in the toolbar (`flex-basis` 5.5rem, 4.2rem on a low screen), so the rows are the same with words in it and without.

**The gold bar's numbers never move its buttons** (PLAN-PHASE17 17T; `check.mjs --only=goldbar`, tools/barChecks.mjs). Up to 960 px the five buttons (`.hud-actions`) keep their size and
the gold's block takes what is left (`flex: 1 1 0; min-width: 0`). The block is a container (`container-type: inline-size`), so `cqw` is that room: the gold's letters and the second
line's are sized by it, the latter also by `--letters`, how many the income and the Renown have together (hud.js `countLetters`). `--hud-gold` and `--hud-coin` are the full sizes on each screen.
Both lines have a height of their own (`line-height` from the full size), so the bar is as high whatever fits. A box with `container-type` has no width of its own: it needs one from its
parent. Browsers without `cqw` get 12 px letters (the rules stand in `@supports (width: 1cqw)`); intel.css sizes Sabotage's button in the same way.

**Traps of 17T, each with a check:**
- A box placed with `position: absolute; left: 50%` and moved back by half its width gets only half of the screen for its words. It needs `width: max-content` and a `max-width` (the battle's
  two banners, goals.css and generals.css).
- `html.reduce-motion *` (base.css) jumps every animation to its LAST frame. One whose keyframes end at `opacity: 0` is then never seen: such a rule needs `html.reduce-motion <it> { animation: none; }`,
  and its owner takes it away by a timer (battleHud.js does).
- A size under 12 px is written `max(<size>, var(--fs-floor))`: the token is 12 px on a phone, upright or sideways, 0 elsewhere. ui.a11y.test.js works out every `font-size` of every stylesheet on ten
  phone screens and names what is smaller.
- Fading a whole control (`opacity`) fades its words too. `--btn-disabled-opacity` is 0.55 so that they keep 3 to 1; a locked Legacy node is dimmed by its colours instead. A glow or a bright rim behind words
  costs them as much: `--at` on `.boon-card` puts it behind the icon.
- Words straight on the map need an outline or a ground of their own (`.power-name`, `.duo-words`, `.relic-claim-words`): over snow a soft shadow leaves 1.5 to 1. A box that cuts what is wider than it
  (`overflow: hidden` for the ellipsis) cuts the outline as well and leaves a grey block: it gets padding with a negative margin of the same size (`overflow-clip-margin` is not in every browser).
- In a check, Reduce Motion is `state.settings.reduceMotion = true` and the class `reduce-motion` on `<html>`. Without it the gold rolls to its number, and what is measured is a number on its way.

**When a battle's tick fails, and what must always hold in one** (PLAN-PHASE18 18B):
- `stepRun` (app/battles.js) catches what `think` and `step` throw, logs it once in `FAIL_LOG_SEC` of the battle, and hands out the tick's events all the same: an `end` among them ends the battle for the
  scene. Whatever ends a battle inside `resolveCombat` must `break` after `endBattle`: `cascade` has given every site away and cleared the assault the loop stands in.
- `site.assault.squads` keeps the ids of the squads that fell in it. Never look its first id up: take the first squad of the field that is on the list.
- Nobody has to take an empty squad off the field: `step` does it once, after every rule of the step has taken its toll (`clearFallen` in battle/casualties.js, PLAN-PHASE22 22A; before, only with a Boon in the battle; the Dragon's breath clears its own dead before the fights of the step). It takes away the squads under `DEATH_THRESHOLD` and counts the rest of them as fallen. A new rule that takes troops off a squad belongs before it, and counts what it takes with `casualty`.
- `node tools/battleFuzz.mjs [--from= --n= --jobs= --sec=]` plays random battles against such rules (the head of the file lists them); `--only=N` plays one again and says what it was. A new rule of a battle that
  moves troops without an event has to be taught to `look`, a new field of the realm that a save writes differently is found by `settle`. `--cover` picks the few battles in which everything came up:
  the list of battle.fuzz.test.js, to be drawn again when a change of the rules moves what comes up.
- Deeds not told yet are in the save (`state.generals.deeds.news`, PLAN-PHASE18 18C): `sanitizeDeeds` writes them anew from the table. `systemsInState` (app/pacer.js) counts the Deeds as known only when
  none waits.

**A region remembers the attacks lost there** (PLAN-PHASE18 18D; DESIGN 5.3):
- `state.intel[regionId].beatenAt` (before Phase 24 `lost`, on another scale and not read any more): the Army Power each of them began with, oldest first, the last `INTEL.defeat.keep`. An entry may have only that: `scouted: false, sabotage: 0`. Everything that writes to
  an entry goes through `note` (meta/intel.js), which keeps the rest of it. `conquer` and a founding clear it with the scouting.
- `run.armyAtAttack` (also of a Quick Conquest's job) is `difficulty(...).power` of the moment the battle began, beside `labelAtAttack`; the save keeps it for running battles. A battle saved before it
  existed has none, and its loss is not remembered.
- Written by `rememberDefeat(state, run)` where an attack's end is applied: `finish` in app/battles.js and `finishQuickConquest`. The results card stands before that: `againText` in scenes/battle.js works on
  a copy of the state, with the defeat remembered and this attack's General resting, so that it says what the region's card will say a moment later. (Taking him out of the roster would not do:
  `ensureGenerals` puts the Marshal back.)
- Read by `chanceAgain(state, regionId, difficulty)` alone: null when a defeat says nothing (any more). `beatYouLine` (app/chanceWords.js) puts it in the card's words, '' where they would be the card's own.
- Never let it into `difficulty` itself: the label is what bounties, contracts, Quick Conquest, the Unrest's choice and the ▲ marks go by. A region would get "Deadly", and pay for it, by being lost to.
- The numbers are measured: `node tools/defeatAudit.mjs` (exit 1 when the law is off). To be run again after a change of the battle rules or of the odds.

**A frontier region's difficulty, read once** (PLAN-PHASE19 19F): the scene asks `readDifficulty(id)` (scenes/world.js), never `difficulty()` itself, for what the map, the card and the ▲ marks say: with the card's commander credited, no surrender while the
region's battle is being fought, and `word` = `labelWord(d)` (meta/progression.js), the one word written for it. The Regions list gets the same through `commanderFor` and `fighting`. `card.fightFor` (app/crownCopy.js `crownChoice`) = `{ surrender, battle }`, the
crowns either way pays, or null: with it the card shows "Fight" (`.region-card-fight`, `onAttack`) beside "Accept Surrender". `noteEasier` collects the regions of a whole visit to a panel (`easierNews`); `refreshDerived` empties it once no panel is open.

**The continent is whole** (PLAN-PHASE24 24G; DESIGN 5.4): `createWholeWatch()` (app/continent.js) is asked every frame of the map (`tickWhole`, scenes/world.js) and answers once per continent: true when the last region
fell while the player was there and the map is calm (no dialog, card, panel or banner; a battle's return included). `hush()` marks a continent that was whole already (a save opened, `__hd.completeRealm()` without `{ celebrate: true }`).
The fly-out, the glitter and the card's moment are `WHOLE` in scenes/timing.js; the card is `showContinentCard` (ui/continentCard.js), its words `wholeLines` from `wholeFacts()` (app/dynasty.js), the numbers founding pays.
The Realm button is found by its class (`.hud-realm`) or by what its name begins with ("Realm"): its name changes with the dot.

**A fight that is over** (PLAN-PHASE24 24G; DESIGN 4.4, 4.6): `beaten()` (battle/ai.js, `FINISH` in config/battle.js) keeps `plMost` and, while the player is down, `beatenAt` in `battle.ai.memo`; `holdout(battle)` (battle/routing.js)
is the settlement the enemy cannot come to (hint V7).

**Peaks and contracts** (PLAN-PHASE24 24J): `isPeak(region)` (meta/progression.js: a capital, or a type in `PEAKS.types`) is the one answer to "must it be fought": `difficulty().surrender` and `canQuickConquer` both ask it. `draftSourceOf(region)`
(meta/boons.js) names the kind of draft a win deals, one of `BOON_SOURCES`; every source but 'battle' deals with `champEyeWeights`. `winBringsRare(state, world, regionId, label)` is what the card promises. `ensureBounties(state, world, { fighting })` replaces
contracts that can no longer be done; pass `fighting` while any battle runs. `contractsAt(state, world, regionId, label)` gives the contracts a win there would fulfil; the UI reads them through `goals.contractsFor(regionId, label)` (`text` for lists, `here`
for the card: at most 30 letters, it has one line; `gold`, `renown`), and the label's datum gets `contract: true`, which is part of the chip's bake key. `sabotageHelps(now, then)` (app/chanceWords.js) decides whether the card offers Sabotage; none while the region's battle runs.
**What a commander brings** (24K): `playerBattleStats(...).led = { atk, growth }` is the part of `atk` and `growth` that is the General's (absent: the Militia Captain). It is kept in the battle as `battle.player.led` and divided out again by `assign`; anything new a General adds to either has to go through it.
**The card of a finished continent** (`showContinentCard({ lines, watch, … })`): `watch.load()` tells whether the story can be played, and the card closes only then. `endedByBattle(world, payload.conquered)` (app/continent.js) says whether the battle the map was entered from is the one that made it whole.
**What a win brings** (PLAN-PHASE24 24F; DESIGN 5.1): `conquestBounty(state, world, regionId, label)` (meta/progression.js) is the one place the pay is computed; give it the label of the attack (`run.labelAtAttack`; the card's own
label before one; the running battle's label while one is fought there), and none for a surrender. `oddsBounty(state, regionId, label)` is the factor in it, 1 for a retake. `winBringsBoon(state, world, regionId, label)` (meta/boons.js) is what
`conquer` itself asks before it deals a Boon; the card asks the same. The words come from `winLine({ label, mult, boon })` (app/winCopy.js): card `data.win = { text, boon } | null`, victory card `data.odds`. `card.fightFor` has `boon` too.
`oddsAfterSabotage` (meta/intel.js; was `chanceAfterSabotage`) gives the whole difficulty after the next step; `chanceThen(now, then)` takes two of them.

**A General's skills** (PLAN-PHASE19 19G): `general.skills` keeps the place (0 or 1) of each pick, never its id; read them with `skillIds(general)`, the options with `skillTiers(general)` or `nextPickOptions(general)` (meta/generalsState.js),
never from `GENERALS.kinds[..].skills` itself: an option listed there as an array is the first of them that no earlier pick has taken. A skill that can come twice must count twice (`thinkFast`: `** count` in battle/steward.js).
`meta.generals.test.js` walks every path and names each pick that changes nothing. `commanderName(state, id)` (meta/generals.js) is who commands, in a sentence: "Marshal Osric", "your Militia Captain".

**Who holds against a raid** (PLAN-PHASE19 19G; DESIGN 10.10, 10.11): live, `defenderNow(raid)` (app/frontierLoop.js) for the battle and for the odds on the card alike; in an absence, `resolveAway` asks `nearestFreeGeneral` at the hour of each raid. Both go
through `commanderFor` of meta/edicts.js (Lone Banner). A raid already marching keeps `first` and `deserted` in the absence.

**Perk signs** (PLAN-PHASE19 19H): `PERK_GLYPHS` and `drawPerkGlyph` (render/featureGlyphs.js) are the canvas shapes on a label (`datum.perk`, set by the scene for frontier regions only; part of the label's bake key); the interface uses the icons of
the same shapes in ui/icons.js. A row of the Regions list has `perk: { icon, name }` or null. `perkRows()` (app/perkInfo.js) builds the Codex page from the config; a number row of a Codex page may be `[name, text, icon]`.

**Hover** (PLAN-PHASE19 19I): input/pointer.js calls `handlers.onHover` while a mouse moves over the canvas with no button down and `handlers.onHoverEnd` when it leaves it; a scene that lights something in the first puts it out in the second.

**Unrest** (Phase 11b, PLAN-PHASE19 19E; DESIGN 5.3): `state.unrest = { idleSec, target, thin, toasted }`, no more. The target is thinning while `idleSec` has run out (`thins()` in meta/unrest.js), and only holds what it lost while it
has not: `tickUnrest` sets the clock to 0 while the target itself is the only region that reads Easy or Fair. It returns `eased` once, in the tick in which the thinning got it there.
- `createUnrestLoop` says it (`UNREST.copy.eased`, the notice's id is `easier`, like a purchase's) and calls `onEased`: `worldScene.markEased(id)`, whose 20 s begin on the map (`improvedUntilMs = Infinity` while a battle is in view).
- What refreshes an open region's card without a press of the player's calls `worldScene.refreshCardSoon()`, never `devRefreshCard()`: the refresh waits for a press on the card (THE CLICK RULE).

**Safari's engine** (PLAN-PHASE17 17U). Practically every browser of an iPhone has it. `node tools/check.mjs --engine=webkit --only=<sections>` runs the sections of check.mjs in it (tools/webkit.js says
what to install, what it cannot show, and what fails there for its own reasons; Linux only, by hand, no part of the deploy). ui.safari.test.js holds the rules that Chrome does not need:
- `user-select` counts there only as `-webkit-user-select`: both are written, and `-webkit-touch-callout` with them. The body marks nothing; a new box to write in, or a new text to copy, is added
  to the list of what can be marked (base.css).
- `text-size-adjust: 100%` on `html`: an iPhone held sideways enlarges wide blocks of text by itself. (`none` would take a visitor's own text size away.)
- An iPhone zooms into a box whose letters are under 16 px when it is chosen. main.js adds `maximum-scale=1` to the viewport line where `CSS.supports('-webkit-touch-callout', 'none')`, which is only
  iPhones and iPads: they let a visitor pinch all the same, every other browser would forbid it.
- `overscroll-behavior: none` on `html`: a panel pulled down at its top does not reload the page.
- `-webkit-tap-highlight-color: transparent` on `html`, and nowhere else (it is inherited): no box of the browser's over what a finger touches (PLAN-PHASE18 18I). A press shows in the game's own way: one
  rule in base.css dims every pressed `button` (with `:where()`, so any rule of its own is stronger); a control with a pressed look of its own is named in its `:not()`. An iPhone knows `:active` only on a
  page that listens for touches (main.js does, for the sound). In Chrome's imitated phone a finger never sets it: check it with a held mouse button.
- `storeOf(navigator, appWindow)` (app/keepCopy.js) → `{ forgets, ownStore }`. `forgets`: 'Home Screen' on an iPhone, 'Dock' on a Mac, null in any other browser and in a copy that was added there
  (`navigator.standalone`, `display-mode: standalone`); `ownStore`: this is such a copy. `createSettings({ forgets })`, `services.forgets`, `services.ownStore` (the title's `bringRealm`).
- The week without a visit on the map (PLAN-PHASE18 18A): `tellToKeepCopy` in scenes/world.js, asked every frame. `stats.copiedSec` is `playSec` when the save code was last made (`noteCopy`, in main.js
  `onExport`) or the player last told to; `copyDue` compares them by `KEEP_COPY` (config/pacing.js). `services.quietForMs(nowMs)`: how long nothing has touched the game (`rest.quietFor`, input/clock.js).
  `services.openSettings({ saveCode: true })` opens Settings at the code (`ui.settings.showSaveCode()`), which marks Copy as the control that gets the focus (`data-autofocus`).
- There is no line break between a word and an inline-flex box after it: a `<wbr>` makes one (the Deeds' pips).
- A panel whose scrollbar comes up later gets 8 px narrower, and Safari on a Mac keeps the old heights of its buttons: what always scrolls has its scrollbar from the start (`.settings-body`).
- Line heights are whole pixels there: the gold bar is 67 px high, in Chrome 68.6. What hangs under it is measured (17Q), never written down.
- `navigator.clipboard.writeText` must be called in the click itself, with nothing awaited before it (it is).
- A drop-down list draws its own arrow (`--list-arrow` in base.css, 18 px of room at its right): what paints a list says `background: var(--list-arrow), <colour>` and leaves the right padding alone.
- Whether words fit is asked of their boxes (`getBoundingClientRect` of the words against the room inside), never of `scrollWidth`: Safari leaves the padding out of it (`fitNames` in battleHud.js).
- A click is lost when the text under the mouse was replaced since the press (17X): `setText`, see THE CLICK RULE above.
- A button, a link or a tick box takes no focus from the mouse or a finger there, unless it has a tabindex; tools/webkit.js copies that. (main.js lets go of a clicked button in every browser.)
- Every button has a ground of the game's: `.btn` alone has none (`.btn-primary`, `.btn-secondary`, `.btn-danger`, or a style of its own). The text audit reports one without as `unpainted`.
- `ctx.roundRect` may be called anywhere: renderer.js teaches it to a canvas that has none (Safari before 16: an iPhone 6s or 7 ends at 15). Any other call newer than that needs a way around it.
- When every page of it dies at once ("session deleted because of page crash or hang") and `dmesg` says `llvmpipe ... trap invalid opcode`, it is the software graphics driver and not the game: tools/webkit.js holds it to plain AVX (`GALLIUM_OVERRIDE_CPU_CAPS`; `WEBKIT_DISABLE_COMPOSITING_MODE=1` helps as well).

**Notices** (17T): `setHeld` is asked every frame (`syncHeldLine`): a Relic's claim and a Duo's reveal hold them back as a dialog does. The column gets the room under its place as a greatest height
(`setLaneRoom` in main.js, the same for the battles' rows on a low screen) and scrolls when it is higher.

**The hint lane.** One coach bubble (`tutorial.pick` returns one step); a NEW hint waits `COACH_MIN_SHOW_MS` after the previous one first appeared (main.js
`ui.coach.update` wrapper); the coach wins a clash with the banner (it hides it); `speak` refuses while a hint is up.

**Measuring it.** `tools/firstHour.mjs` (Phase 10) plays the first hour as a new player and logs every hint, toast, leader line, modal moment and system
unlock (`tools/firstHourProbe.js` in the page); `tools/firstHourReport.mjs` prints the minute table, the unlock timeline and the targets.

## Phase 10: the first hour's pacing (2026-10-05)
Spec: `docs/PLAN-PHASE10.md`. Measured by `tools/firstHour.mjs` (before / after: `screenshots/phase10/firstHour-{before,after}.{json,txt,log}`).

**One new system at a time: `app/pacer.js`** (`services.pacer`, config `PACING.introGapSec` = 152 play seconds (lead: 150, +2 s for clock drift; was 190) in `config/pacing.js`). A system's FIRST appearance asks
`pacer.ready(name)` and, when it shows, calls `pacer.introduce(name)`; the next new system waits `introGapSec` of play (`state.stats.playSec`) behind it. In memory only:
`pacer.reset()` (from `applyWorld`) counts what the save already shows (`systemsInState`: Renown earned, the board open, Boons owned, a told Deed, a streak, the
tutorial steps already seen; from the second dynasty on everything every continent has, `EVERY_CONTINENT`, 17Z) as introduced, so a reload or a founding never holds anything back. Who asks:
- tutorial steps with `intro: '<system>'` (M2 scout, M3 works, F4 fortify, G2 generals, R1 festival, V1 variety, Q1 board, D2 quick, A1 ashen, L1 relics, H1 codex,
  J1 challenges): the controller (`app/tutorial.js`) skips them while the pacer waits and introduces the system when one becomes current;
- `app/goals.js`: the streak chip (`streakData` returns null; the streak itself counts all along), the first Deed toast (`flushDeeds` keeps the news), the board's
  opening (`refreshBoard` does not call `ensureBounties` while it waits; `devBounty` passes `'dev'` and always opens it);
- `app/boons.js`: the first Boon offer is held with no chip, toast or draft (`pacerHolds`); `tick()` announces it on the Boons' turn ("A Boon awaits"). A held offer is
  marked (`holdOffer`: `pending.unseen`), so a newer one does not cost it (17Z): `offerBoons` puts its source into `boons2.waiting`, and `tick()` deals it on the map
  (`dealWaiting`, "Another Boon awaits") once nothing is pending. `offerSeen` (the draft opens, the toast is posted, a reload) ends the mark;
- `app/eventsLoop.js`: the first world event's clock holds once its grace is over; `app/frontierLoop.js`: `tickFrontier(..., { holdVendettas })` (new pure
  option; `holdRaids` exists too but is not used) keeps the first Vendetta from setting out. The FIRST RAID is exempt (lead decision: core gameplay): it comes
  on its own grace (`raidGraceSec`: 20 active min, 10 from the second dynasty on; minRegions 4) and only restarts the clock;
- the first Boon's "A Boon awaits" toast is never shown over a battle: released there, it waits for the map;
- never waiting, but introducing: the Renown laurel (`scenes/world.js` HUD), a Relic claim, a raid's or Vendetta's announcement, an event offer.
Under `?dev=1` with `window.__HD_TEST_NO_PACING` (set by `tools/check.mjs`, `tools/hints.mjs` and the gallery tools, whose flows stage systems in seconds) the gap is 0,
`calmSec` is Infinity on a quiet map (with a card, a panel or a dialog open it is 0, as for a player: PLAN-PHASE18 18K), the hint gap is 0 and leader lines use the normal gap (`services.noPacing()`).
The flag is read live: a check can set it to false in the page and see what a player sees (`panels`, parts `hints` and `lessons`).

**Hints** (`HINT_PACE` in `scenes/timing.js`): a NEW step becomes current at most once per `newHintGapSec` (10) of play, except `urgent` steps (F1, F3, V2-V6, U2, Q2);
`calm` steps (M1 and the map's system hints) wait for `calmSec` (6) of quiet on the map (no card, panel or dialog; world facts `calmSec`); W3 "Attack!" waits until the
card has been open `attackHintDelaySec` (2.5: a player who presses Attack on their own never sees it); B2 (send size), B4 (multi-select) and B5 (Rally) moved to the
second battle (the tutorial battle teaches the drag and the keep). An `urgent` step that is due goes first and takes the turn of one that is not, which comes back after it
(18K); so it has to end by itself (`timeoutSec`, 12 at most; app.pacer.test.js). A `calm` step whose later words stand on a card says `onCard: true` (M3, F4, R1).
**Every step has a `timeoutSec` except what the game cannot go on without** (W2, W3, B1, M1, M4; the test lists them): one step is up at a time, so one without an end keeps all later ones away for as long
as it is ignored (18L). The time is counted in `state.tutorial.sec` (absent until something is on the screen; dropped with the step; `migrateTutorial` keeps it), so it goes on after a reload. `update(dt,
quietSec)` does not count on the map while nobody has touched the game for `HINT_PACE.hereSec` (whoever watches a battle is there), nor while the player is doing it (world fact `ownCard` for an `onCard`
step; battle fact `aiming`: Rally is armed). The world fact `outOfView(id)` is asked with the fact that has the name of the step's `anchor` (`worksRegion`, `fortRegion`, ...): a region whose label is not in the
free part of the map gives the turn away, because its bubble is hidden; so a new hint about a region names its anchor like its fact. A
`lesson: true` whose time is up is the last of its battle: the controller remembers the battle fact `battle` (the run's id). A check that needs a hint to last uses it within its time or sets `sec`;
one that waits for a hint on the map to end has to touch the game now and then (`here` in tools/hints.mjs).

**Toasts**: a toast posted with `digest: true` (Renown, a General's level / wound, Deeds, contracts, Plunderers / Fortune Favours) waits `TOASTS_DIGEST.windowMs` (900)
and merges with the others into one toast (`lines`: a row each with its own icon, PLAN-PHASE25 25B; `message`, which checks and `dataset.message` read, joins them with " · "; `aliases` keep `toasts.has(id)` / `dismissId(id)` working for every merged id). Sealed ones never
land over a battle: they wait for the map, and `goto.battle` also drops celebrations still queued behind a phone's banner (`dropQueuedCelebrations`).

**Leader lines**: in a realm's first `VOICE.earlyMinutes` (10) of play the gate uses `earlyGapSec` (60) and only `earlyGapExempt` (the Vendetta's oath) skips it
(`createVoiceGate.check(..., { early })`); and no banner over a modal card (see the shared-infrastructure section above).

## Phase 12: the Sea Kings (2026-10-05)
Spec: `docs/PLAN-PHASE12.md`. Pure API: `docs/briefs/phase12-hookup.md`.

**Faction look.** `FACTIONS[6]`: light sea-green `#3eefd8`, dark `#11786c`, white `#effffb`, emblem `trident` (`ui/icons.js` and the same SVG path through
`Path2D` in `render/sprites.js` `emblemTrident`). It is the only family left that clears the colour-blind bar against all six others (searched over HSL with
`core/colorDistance.js`): closest pairs, CIEDE2000, Free Folk 30.2 normal / 17.5 deutan / 18.1 protan, Your Realm 25.3 tritan (bars: 20 normal, 15 CVD;
`ui.a11y.test.js`). A darker sea-green fails against the Free Folk's grey under deuteranopia. Tokens `--faction-seakings`, `--sea-foam`.

**The archipelago on the map.**
- Fords (`tile.ford`: water, `land: false`, keep their `region`) are baked into the terrain chunks right after the sea (`terrainCache.js` collects them per chunk
  descriptor; `render/seaMarks.js drawSandbar`): a pale turquoise shallow wash over the hex plus one or two sand shoals. A first version drew sandbar ribbons
  toward every ford/land neighbour and read as a lattice of sand (a desert band, not a strait). No sea glints on fords. Fog (`cloudLayer.js`) skips ford tiles:
  a strait is never hazed, and a battle's arena (which borrows the fords touching its region) is never fogged by a hidden neighbour's ford. Region labels
  already skipped non-land tiles; the selection / frontier outlines DO include a region's fords (it fights over them).
- `render/seaLayer.js createSeaLayer(world)` (`renderer.sea`, null on land): harbour piers + two moored boats in the holder's colour (zoom >= 7), drawn out over the
  sea from the port's tile, and the world's port-to-port `seaLanes` as Chaikin-smoothed dotted arcs: bright and drifting in your light colour once you hold a
  port at both ends, faint while only seen (both ends revealed). World scene: after `ambient.drawGround`, before the settlements.
- A raid with `raid.landing` (the Sea Kings on a coast) is a longboat on a dotted arc (`warBands.js drawSeaBand`) from a point ~4 hexes offshore to the target's
  shore tile nearest the raiders' keep (`world.js landingLeg`, cached per raid); its toast reads "The Sea Kings sail on X: they land in N s" (plural names take a
  plural verb). `__hd.raid(id, { faction })` mirrors the landing rule.
- The quay site type `harbour` has a sprite (`sprites-buildings.js`: boathouse, crates, crane mast), a banner anchor and a hit box.

**Battle** (`scenes/battleSea.js`, drawing in `render/seaMarks.js` / `render/seaFx.js`): lanes (bright in your colour when `laneRoute` says you can sail it,
in the raider's when its longships can, faint otherwise), a pier at every port site, a squad with `squad.lane` drawn as a longboat (badge below), a squad on
a ford wading (ripples), a drag whose route is a lane shows the lane under the arrow. Events and what flies (`onEvent`, `drawAir`) are for every arena: Broadside reaches the coast of a land continent,
whose arena has no `sea` (17W). Only the ground's drawing asks for `arena.sea`.

| Event | What it shows |
|---|---|
| `tideRising` | a rising-water ring on every flooding tile (from the event's own `tiles`), "The tide rises…"; redrawn on resume from `battle.sea.tide` |
| `tideFlood` | flooded ford hexes (dark water, moving foam) until `until`, splashes, "The Tide!", a small shake |
| `tideEbb` | the water goes |
| `tideHit` | "−N swept away" pops merged per tile, red for yours |
| `seaReinforce` | "+N by sea" at the keep |
| `ability` broadside / `broadsideHit` | muzzle flashes over each coastal enemy site, "−N" pops |

**Text.** Card: `features.sea` rows from `seaLines` (fords, harbour, the Tide, raiders), an owned port says `laneLine()`; each row has its icon (`ford`, `harbour`,
`tide`, `trident`, `seaLane`). Ceremony: the summary and the recap carry `voyageLine(house)` ("sets sail: an archipelago awaits", `app/dynasty.js`) when
`archipelagoFor(nextSeed, level + 1)`; the island count depends on the Edict picked in the ceremony, so the count is given by the arrival toast after founding.
Tutorial S1 (after A1, `calm`, `intro: 'sea'`, `afterDone`, 12 s, anchor `fordRegion`, seen on `seaCardOpened`): `SEA.copy.hint`. Codex group "The sea":
`archipelago`, `seaLanes`, `seaKings`, `admiral`. Shipwreck: a two-button event toast (salvage for gold / search for a Relic; a found Relic plays its claim card
through `boons.tick`). Privateers' gold is a digest toast. Icons: `trident admiral broadside harbour seaLane ford tide shipwreck boonNavigator boonPrivateers
boonHarbourChain relicAstrolabe relicDrownedCrown` (+ the config names `helm chain astrolabe drownedCrown`). Admiral emblem: bicorne, `generals.css`.

**Checks and dev hooks.** `check.mjs --only=phase12` (`tools/phase12Checks.mjs`, desktop + phone); gallery `screenshots/phase12/`. `__hd.seaRealm(from)`
completes the realm and founds the next dynasty (at least III) on the first archipelago seed from `from`; `__hd.seaInfo()`.

**Polish after the gallery review.** Tide-loss pops within 0.6 s and 3 hexes merge into one ("−84 swept away", bigger and higher than the other pops;
`TIDE_MERGE` in battleSea.js, presentation only). Below 420 px the HUD's stars chip is hidden (`hud.css`): from Dynasty II gold + chip + five 44 px buttons
pushed the gear past the bar's right edge on a 390 px phone (it predates Phase 12; the Realm panel shows the stars). Victory over the Tide Fortress adds
"The Tide took N" (`battle.sea.drowned`) to the results card.

**Perf** (`node tools/perf.mjs`, new rows `archipelago map, slow pan` and `Tide Fortress fight`, 2026-10-06, second of two runs; the first ran on a busy machine
and put the unchanged land rows 2x over): title 2452 ms, map 3597 ms; map pan 16.7 / 19.8 ms; big battle 16.7 / 20.1; Ashen 16.9 / 23.6; Dragon 17.9 / 24.6;
archipelago pan 17.7 / 21.2; Tide Fortress 18.2 / 25.3 (median / p95, budgets 20 / 33); meta 0.52 ms; save 6.5 KB (13.4 KB mid-battle).

## Phase 13: the Crown of Ages (2026-10-06)
Spec: `docs/PLAN-PHASE13.md`. Pure API: `docs/briefs/phase13-hookup.md`.

**Faction look.** `FACTIONS[7]`, the Usurper: deep royal wine `#650824`, dark `#33020f`, light `#f2c4cf` (text on panels), the emblem `crownChains` (a crown
over two shackles and their chain: one evenodd path, `CROWN_CHAINS_D`, the same string in `ui/icons.js` and `render/sprites.js`). Searched over sRGB with
`core/colorDistance.js`: with eight factions only near-black/wine and a pale cream clear every bar. Closest pairs (CIEDE2000): Ashen Host 19.0 protan /
20.4 deutan, Violet Covenant 21.1 tritan, Crimson Legion 24.1 normal (bars 20 normal, 15 CVD; `ui.a11y.test.js`). Tokens `--faction-usurper`,
`--usurper-gold`. Its territory wash is drawn 1.8x (`render/territory.js` `USURPER_TINT`): dark wine sank into forest at the rivals' alpha.

**Glue: `app/crown.js createCrown(...)`** (as `services.crown`) owns no rules: `ceremony(house)` (the Crown choice when `crownOfAgesAvailable`, the Ascension
picker when `ascensionInfo().unlocked`; merged into `dynasty.ceremonyData`), `realm()` (the ladder, `crownPips = ascensionHighest`), `title()` (`crownLine`),
`tick(nowMs, calm)` and `playEnding()`. `stateContainer.tryFoundDynasty` passes `crownOfAges` and `ascension` to `foundDynasty`.

**The ceremony** (`ui/ceremony.js`): the Found page carries "A final choice" from the founding of dynasty 5 on (`CROWN.fromDynasty`; 7 until PLAN-PHASE23 23H): two radio cards, "A new continent" and the regal
wine-and-gold "Seek the Crown of Ages" (its lines, a warning, the panel's rim and the Found button turn wine). The Challenges page carries the Ascension
picker after the ending (Off, 1..maxChoice; the level's modifier, every one below it, and "+N% Legacy at the next founding"). The choice is
`{ edict, challenges, crownOfAges, ascension }`. Arrival toast: `CROWN.copy.ceremony` (+ "Ascension N."). Dev: `ceremony.pickCrown(on)`, `pickAscension(n)`.

**The Throne of Ages** (`scenes/battleThrone.js`, drawing in `render/throneFx.js`; reuses `seaFx.drawTideRing/drawFloodTile` and `ashenFx.drawAshRing`).
Handled FIRST in `battle.js handleEvent` (a borrowed `tideHit` is the Throne's even on a coast).

| Event | What it shows |
|---|---|
| (always) | three Champion banners on the Gate, in each Champion's colour and emblem; a fallen one leans over, torn and faded |
| `throneChampion` | gold shockwave, "The Barrow Knight has fallen!", a throne banner "... N Champions left" |
| `thronePhase` 2 / 3 | "The Gate falls! The Usurper reaches for borrowed power" / "The Usurper takes the field!" |
| `usurperBorrow` telegraph | "The Usurper borrows the Rising / the Tide / a Plague!"; the ash ring on the keep, tide rings on `arena.throne.tide`, plague rings on every site of yours |
| `usurperBorrow` strike / end | the flood (until `until`), the plague aura with its time arc, the Rising's shockwave; `end` clears them |
| `usurperField` / `usurperHit` | the Usurper-King drawn over his squad (`units.positionOf`, interpolated) or beside the site he holds, a wine health bar with a crown cap; hit flash |
| `usurperFell` | his fall (1.5 s, instant under Reduce Motion), embers, "The Usurper falls!" and the banner |

Banners use `battleHud.showChampionBanner(text, icon, 'throne')`, which now QUEUES (a banner finishes its 2.6 s before the next; at most 3 wait;
`clearBanners()` on reset). The HUD feature line: "3 Champions guard the Gate" (bar), "The Usurper borrows the Tide in 12 s", "The Tide in 3 s!",
"The Usurper-King" (his health), "The Usurper has fallen: take the keep!". The Usurper-King's `THRONE_LINES` go to the leader banner
(`services.leaderLine`, held while a card is up), at most one per 9 s except his field and his fall. Region card: `throneLines` as icon rows
(`throne`, `crownChains`) in the card's generic sea rows (`features.throne`). Dev: `__hd.throneInfo()`.

**The ending** (`ui/ending.js`, lazy: `import()` on first use, listed in `hd-lazy`). One `watchDialog` (so toasts, leader lines and battles wait), three
moments: a letterbox camera tour (home, rival capitals taken, the Throne, the whole continent; `ENDING.cinematicStops`; a repeat crowning tours only the
Throne and the continent), "The Chronicle of Your Reign" (a parchment scroll built from `endingRecord()`: the Crown, Edicts, Generals, Deeds, remembered
highlights via `chronicleText`; drifts slowly unless Reduce Motion or the reader scrolls), the credits (`ENDING.credits`). Skip (top right) and Escape end
it from any moment; `html[data-ending]` hides `#ui`. Trigger: the world scene's frame calls `crown.tick(nowMs, calm)` (no dialog, no conquest flood, not in a
challenge); it plays 1.6 s after the map is calm whenever `generals.crowned.times` exceeds the device's `hexdominion.v2.endingSeen` (so a reload never loses
it). Reduce Motion: camera cuts, no drift, no fades. Fits 360 px (the scroll goes full screen). After it: back over the realm, autosave.

**Title, Realm, Codex, hints.** The title shows a wine pill "Crowned in Year N" with a diamond pip per Ascension cleared (`title.update({ crown })`). Realm
panel: crown pips beside the title and the Ascension ladder (`ui/ascensionPanel.js`: ten rungs, highest on top, cleared / open / locked, the dynasty's
own marked). A new highest Ascension cleared toasts once (digest) with a Chronicle line. Codex group "The Crown of Ages": `crownOfAges`, `ascension`
(numbers from `config/crown.js` / `config/ascension.js`). Tutorial U1 (map, `calm`, `intro: 'crown'`, `afterDone`, anchor `usurperRegion`, seen on
`throneCardOpened`: `CROWN.copy.hint`) and U2 (battle, `urgent`, anchor `borrow`, the first borrowed weapon's ring, seen on `usurperStrike`). (C1/C2 were taken.)

**Checks and dev hooks.** `check.mjs --only=phase13` (`tools/phase13Checks.mjs`, desktop 1440x900 and a 360x740 phone; `PHASE13_ONLY`, `PHASE13_SHOTS=0`).
Dev: `__hd.crownRealm(choice)` (completes the realm at Dynasty VI+ and founds the Crown of Ages, seed 7 by default), `__hd.crown` (`playEnding()`,
`pending()`, `devForget()`), `__hd.throneInfo()`; `__hd.foundDynasty` passes `crownOfAges` / `ascension`. Gallery: `screenshots/phase13/`.

**Perf** (`node tools/perf.mjs`, 2026-10-06): title 2626 ms, map 5731 ms (budgets 3500 / 6000), meta 1.07 ms, save 6.6 KB (13.6 KB mid-battle): all within budget.
Every frame row was over 20 / 33 ms that evening, but on a slow machine: an A/B run back to back (`--only=frames`, HEAD b2d3faa from a `git archive` copy
via `--root`, then the Phase 13 tree) put HEAD at map 31.0 / 59.2, big battle 26.1 / 46.4, Ashen 25.1 / 51.4, Dragon 27.3 / 54.8, archipelago 20.2 / 38.1,
Tide Fortress 27.3 / 55.0 and the Phase 13 tree at 21.7 / 39.2, 23.5 / 43.1, 21.8 / 41.3, 23.5 / 41.2, 21.9 / 41.2, 33.4 / 57.3 (median / p95 ms): no
regression beyond run-to-run noise (the same HEAD measured 16-18 ms medians on 2026-10-06 morning). The ending module is lazy (not in the boot graph).

## Phase 14B: Play your way (accessibility and options, 2026-10-06)
Spec: `docs/PLAN-PHASE14.md` §14B. Checks: `node tools/check.mjs --only=options` (`tools/optionsChecks.mjs` + `optionsPresetChecks.mjs`,
`optionsControlChecks.mjs`, `optionsFitChecks.mjs`); unit tests `game/tests/ui.options.test.js`. Gallery `screenshots/phase14/`.

**Where the state lives.** The new options belong to the DEVICE, not the realm: `game/app/options.js` (`defaultOptions`, `sanitizeOptions`,
`loadOptions(storage)`, `saveOptions`), storage key `hexdominion.options.v1`, whitelisted and clamped on load. So they survive New Realm, Reset Save, an
import and a challenge, and a save code never carries them. Shape: `{ palette: 'default'|'deutan'|'tritan', patterns, textSize: 'normal'|'large'|'larger',
highContrast, effects: 'full'|'reduced'|'minimal', holdToConfirm, voicesVolume, muteHidden (default true), keys: {action: KeyboardEvent.code} }`. Sound, music
and effects volume, Reduce Motion, hints, slow battles and leader voices stay in `state.settings` (game/meta untouched). `main.js applyOptions()` applies
everything live (called from `applyWorld` and on every change); Settings rows call `onOption(key, value, final)` (sliders save on release). Dev hooks:
`__hd.options()`, `__hd.setOption(k, v)`, `__hd.voicesSaid()`, `__hd.sfxMuted()`.

**Colour-vision presets** (`game/config/palettes.js`, `game/render/accessibility.js`). Default = `config/world.js FACTIONS` unchanged. The two others remap all
eight factions (the player's azure included); names, emblems and patterns stay. Found by a seeded annealing search with `core/colorDistance.js` (identity =
normal-vision distance to the default colour). Minimum pair distances (CIEDE2000, Machado 2009 full severity): **deutan preset** deutan 27.5, protan 27.5,
normal 26.1; **tritan preset** tritan 28.0, normal 22.3; Default normal 24.1 (its CVD numbers are the 15+ of ui.a11y.test.js). Bars: `PALETTE_BAR` 25 for the
targeted vision, `PALETTE_NORMAL_BAR` 20. Applying a preset REPAINTS the faction records in place: the eight objects inside `FACTIONS` (the array is frozen, the
records are not), a world's `world.factions` copies (`paintWorld`, called in `applyWorld`) and the CSS `--faction-*` tokens; the defaults are snapshotted at
load and restored exactly. Colours never reach the sim or the save. `lookVersion()` bumps on a change of look: the terrain chunk signature, the arena's
territory bake and the site sprite / banner caches (`render/sites.js checkLook`) key on it, so the map re-bakes through the existing time-boxed path.
**Pattern overlay** (`render/territoryPatterns.js`, pass 1b of `territory.js`): one pattern per faction id (`PATTERNS`: yours plain, then dots, stripes,
cross-hatch, back-stripes, horizontal, vertical, grid), in the faction's dark ink (light ink for a dark faction), anchored to the world plane so it runs on
across tiles; works under any preset.

**Text size**: the root font size (`TEXT_SIZES` 100 / 112.5 / 125 %); every UI size is rem. **High contrast**: `html.high-contrast` (tokens.css: opaque
`#06080d` panels, 0.6-alpha borders, text 20.0, muted 16.3, dim 14.2 :1) plus component overrides in `styles/components/options.css` (no blur, 2 px borders on
panels, toasts, the coach, the leader card). **Effects** (`config/options.js EFFECTS`, read through `effects()`): particle counts (fx-kinds `n()`, at least one
speck), shake strength (`fx.shake`), Ashen wisps (`battleAshen.spawnWisps`), Boon pops on screen at once (`battleBoons`), confetti, and the map's birds and
dense smoke (`ambient.js`). Reduce Motion still applies on top.

**Controls.** `game/ui/keymap.js` (DOM-free): `KEY_ACTIONS` (send 25/50/75/100, powers 1-5, ability G, Auto S, select all A, pause Space, speed F (new),
mute M), `matches(action, e)` (a digit binding also answers to the numpad), `rebind` SWAPS when the key is taken (so the map never holds a conflict;
`findConflicts` and `sanitizeBindings` cover junk storage), reserved keys (Escape, Tab, Enter, arrows, brackets, plus, minus, modifiers) are refused.
battleHud, battle.js (pause, select all) and the M handler read it; the HUD relabels its key chips on `onBindingsChange`; the Controls card shows the player's
keys. **No sentence names a key itself** (PLAN-PHASE18 18O): `labelOf(action)` where code builds the words, `{power1}`, `{ability}`, `{pause}` ... and `{sends}` (the four sizes) in a battle's hints, which
battle.js passes through `withKeys(text)`; the map's hints name none (ui.hints.test.js holds both). The dialog is `ui/keybindings.js` (Settings > Keyboard controls). **Hold to confirm** (`ui/holdConfirm.js makeHoldButton`): wired once, reads the
option at press time (`html[data-hold-confirm]` shows the fill and the "Hold" word); a tap only nudges, an early release or blur cancels, Space/Enter hold
works. Applied to every `danger` modal action (Retreat, Delete forever), modal actions with `hold: true` (New Realm over a save) and the Works / Forts
Demolish buttons (wired in regionCard.js, so worksPanel keeps its import purity).

**Audio.** Voices volume drives `app/voiceSfx.js`: a short formant murmur pitched per faction under every leader line that reaches the screen (wrapper
on `ui.leaderBanner.update`), into the sfx master bus. Mute when hidden: `applyHiddenMute()` on `visibilitychange` (Sound off always wins). The Codex has
an Options group and topic (`codexTopics.js`, `PANEL_TOPICS.options`).

**Gotchas found while checking (Phase 14B).** The "Hold" word on a hold button is CSS `content` (`.hold-hint::after`), never a text node: the tools
match buttons by their exact text ("New Realm"), and a text node turned it into "New RealmHold" (robust 2 and the keepsakes check failed on it). A text-size
change dispatches a `resize` on the next frame, so the self-measuring layouts refit (the battle HUD's `fitNames`). At Large and Larger below 480 px the
council toolbar may wrap (and the battle send row on the narrowest phones: 17S), the send buttons are tighter and the power names take the 12 px floor (`options.css`), so Large fits a
360 px phone with nothing off screen or clipped and Larger wraps instead of overflowing (`optionsFitChecks.mjs` audits the Settings panel, the HUD and a
region card, a toast, the War Council and the battle HUD at each size). A slider's `change` after its `input` carries the same value: `onOption` still
plays the Voices sample and saves on release.

**Perf (2026-10-07).** `node tools/perf.mjs`: title 2374 ms, map 4472 ms, every frame row within 20 / 33 ms (map 14.9 / 27.2, big battle 11.3 / 24.3,
Ashen 10.5 / 20.1, Dragon 11.8 / 26.8, archipelago 12.8 / 23.8, Tide Fortress 14.9 / 30.5), meta 0.67 ms, save 6.6 KB (13.6 KB mid-battle). Effects A/B,
back to back, `--only=frames` with the option preset in localStorage (Full, then Minimal; median / p95 ms, cpu median): map 13.1 / 22.9 (6.9) vs 11.2 / 21.8
(5.9), big battle 10.9 / 23.5 (5.6) vs 11.3 / 24.8 (5.8), Ashen 11.2 / 21.5 (6.5) vs 10.3 / 19.5 (5.6), Dragon 11.2 / 28.4 vs 11.3 / 23.3, archipelago
10.5 / 22.2 vs 10.5 / 21.5, Tide 12.4 / 26.7 vs 12.1 / 25.3: Minimal is never slower beyond run-to-run noise and is cheaper where the effects are dense.

## Phase 15B: robustness on slow devices, Large text, the layout-shift guard (2026-10-07)
Spec: `docs/PLAN-PHASE15.md` §15B. Gallery `screenshots/phase15/` (`text-<w>x<h>-<size>-*.png`, `toplane-*-15b-mid-press{,-before}.png`).

**The layout-shift guard** (`tools/hintMonitor.js installShiftGuard`, wired in `tools/check.mjs launch`). Every page of every check section carries it from
document start (`Page.addScriptToEvaluateOnNewDocument`); at window capture phase it records the interactive element under each pointerdown (button, link,
input, tab, switch...) and at pointerup fails the press when that element's CENTRE moved more than 2 px, or it was hidden or removed (THE CLICK RULE).
It also reports words or a picture replaced inside the pressed control, and, on every page and without any press, the words of a visible control that are replaced while it stands there (17X: `setText` in
ui/dom.js is the way) and a picture in it that is built again four times in five seconds (a refresh that rebuilds what has not changed). What a press on the control itself changes within 1.5 s is its
own affair; so is another picture that a press elsewhere brings, one for each press (17AF: Retreat's question stops the battle, so Pause shows Play: a player who gives up, tries again and gives up
again within five seconds tripped it). The rule is tested on an empty page at the start of the section `presses` (`PRESSES_ONLY=guard`).
Violations reach Node through the CDP binding `__hdShift`; `section(name, fn)` in check.mjs asserts "[name] layout-shift guard" after each section. The centre,
not the edges: `.btn:active` drops 1 px and scales 0.98, a power button scales 0.94. Exempt: a hold-to-confirm button (`.is-hold` with
`html[data-hold-confirm]`) that completes and closes its dialog before the release. `--only=a,b` now runs several sections; check.mjs prints the first
console errors at the end.

**Real bugs found by the --cpu=4 sweep (fixed, with regression checks):**
- **A top notice pushed a pressed toast button away.** A leader line (or a new toast) arriving while a finger was down on a toast moved the whole column
  (a Duel's Decline slid 84-124 px and the decline was lost; on a phone the banner's arrival cut the lane to one toast and REMOVED the Duel toast under the
  finger). The checks had worked around it with retries ("press again"). Now `ui/toasts.js` holds the column still while a press is on a toast and for
  `PRESS_SETTLE_MS` (250) after: a new toast waits in the queue, a dismissed one keeps its invisible room, an updated message keeps its words; `pressHeld()`
  is exported and main.js's `ui.leaderBanner.update` wrapper parks a line in `heldLine` meanwhile (released by `syncHeldLine` once the press is over).
  Regression: `check.mjs --only=toplane` "15B:" (a held press on Decline while a line and a toast arrive: Decline moves at most 2 px, both wait, the release
  declines, then both show). Without the fix it fails 9 checks.
- **The battle tray threw on a saved battle that is broken inside** (a null squad): main.js `updateTray` mapped every run every 250 ms, on the title too,
  before Continue cleared the battle (a `frame error` each refresh). It now skips runs it cannot read and null sites / squads. Regression: robust 4 waits
  1.2 s on the title before Continue (deterministic without the fix at normal speed).

**Check staging (made robust, not weaker):** `robustChecks.mjs settledCentre(look, sleep, page)` aims at an element once two looks 120 ms apart agree (a toast's
or the results card's entrance animation moved buttons under presses made the instant they appeared) and, given the page, once it can be seen and its entrance
has run (17Y: a new notice stands still and unseen until the page's next frame, up to a second in Safari's engine on a busy machine); used by `makeOpen`'s
`clickText`/`clickSel` and every section's local `pressSel`. `look(page, sleep)` stands before a press on something that has just come up: half a second
from when the page has drawn it, as the press rule (17L) counts too; a slow page makes a card long before it shows it (17AI). The hint monitor returns 'pending' (no verdict) while its own lazy imports load (a slow page showed W2 first). The Relic claim
check records the claim's first and last frames in the page and proves the press ended it early. The raid countdown check waits for the tick: the countdown
counts ACTIVE seconds stepped by the frame clock, whose dt is clamped to 0.25 s (`input/clock.js MAX_DT`), so at 2-3 frames a second (1440x900 at --cpu=4
on the software rasteriser) game time runs slower than the wall clock, by design (open question for the lead); the frontier check's unwatched-battle
clock waits the same way. Also: the welcome-back Collect is aimed once the card's 420 ms pop has landed (`clickReal(..., { stable: true })`); the desktop
check aims at a frontier region once the camera has stopped; the first-note music wait scales with `--cpu`; robust 1 / playtest 9 wait for their toast and
robust 4 for the autosave; the phone raid toast may wait out a leader's banner (12 s). Music on a slow page: `audio/music.js` drops notes more than
`lateNoteDropSec` (0.08 s) late with a 0.15 s lookahead, so a main thread that stalls 250-400 ms per frame thins the score (peak voices 7 against 12 at
--cpu=4, 1440x900) though it never goes silent; an adaptive lookahead (grow it to about 1.5x the measured tick gap) would fix it (game/audio, not changed here).

**Every control, pressed once** (`tools/pressall.mjs`, by hand, no part of the deploy; about half an hour, `--only=raid,hub2 --device=phone` for some, `--device=keys` without a mouse): 48 screens on a desktop and a phone, each
staged by a small script of its own (`SCENES`), every press from the same state of the game. It compares the page and the state before, 0.28 s and 1.7 s after the press, leaves out what changes by
itself, and lists what does nothing (`NOTHING`) or is back a moment later (`UNDONE`: the ✕ of a raid's notice, 17Y). A new panel or notice wants a line in `SCENES`.

**A random player** (`tools/randomPlayer.mjs`, by hand, no part of the deploy; twelve games of five minutes in about twenty; PLAN-PHASE18 18G): real touches or a mouse and keys all over the running game, in
an order nobody thought of, against rules that must hold at every moment (its head lists them). It presses what it has pressed least; `EVENTS` brings what takes hours of play, `STARTS` the realms the games
begin with. `--upset=0.2` lets something come in between at any moment (`UPSETS`: away, turned, a Reset, an import, a founding; PLAN-PHASE21 21A). It writes a picture and what was done before to `--out` for each fault, and `--pics=50` pictures a game for the eye: the line across a battle (18H) was seen in those, no rule knew it.

**Large / Larger text audit** (`tools/textAuditChecks.mjs`, `--only=textaudit`): 360x740 and 390x844 touch phones, each at Large and Larger, the first at the usual size too (17AK): Settings,
Realm, Generals, War Council, Regions, the Codex list and a page, every Challenges hub tab, the five world-event offers, the Merchant's deals, a Duel's HUD
and results card, the Boon draft (opened from the HUD chip), a Relic claim with the longest Relic text, every ceremony page (Dynasty VII after a Crown:
the Ascension picker and both Crown choices), the ending's Chronicle and credits. `auditPanel` measures every text run by its Range boxes (clipped by a
non-scrolling ancestor, an ellipsis included, or off screen with no scroller to reach it) and scrolls every control into view (on screen and on top).
Since 17S also: 320x568 and a folded 280x653 (`TEXTAUDIT_ONLY=narrow`, or one page of it: `narrow-phone`, `narrow-cards`, `narrow-folded`, `narrow-foldedcards`), the title, the gold bar,
and the names a game can have at their longest (`longNames`). `auditPanel` returns one list for each kind of fault; its head says what each one means. New in 17S: the chosen words of
a list count too; two texts over one another, or a text under a button of its own panel (`over`); a word out of its button (`spill`) or at the very side of its box (`flush`); a control
that is not whole between the sides (`cut`), that a finger can hit over less than 44 px (`small`, which also says what is beyond it each way), or that has no name for a screen reader
(`unnamed`); a panel's X outside its corner (`corner`); a clipping box that focus can push (`pushed`: something hangs out of the list inside it); and a panel or list that is wider than
its place and so slides sideways (`sideways`: a box with `overflow-y: auto` scrolls the other way too; one that only a finger's reach (`::after`) hangs out of says `overflow: hidden auto`,
like the lane's columns in main.js). New in PLAN-PHASE18: seen from its edges inwards a control belongs to another one (`taken`, 18J: the finger's square of a ✕ lay over a notice's "Go"), and whether
words are cut above or below is measured on the letters (`inkOf`), not on the box of their line: a line is often a little higher than its row, and all of it is there.
Since 17T also a late realm (`lateRealm`: every Boon, Relic and Deed, nine Generals, the longest numbers) on six screens (`TEXTAUDIT_ONLY=late`, or one of them: `late-320x568`), words under 12 px
(`tiny`), a line that begins with the "·" between two facts (`dots`, PLAN-PHASE18 18P), and after each panel at 360 px its words against what is behind them (`wordContrast` in tools/contrast.mjs: two pictures, with the words and without, taken once nothing it reads is on its way in or out; what is too weak is read again until two readings agree). `overSnow` paints the map white for it: a
panel lets a tenth of the map through. Letters with an outline are judged by the middle of the pixels at them, all others by their worst tenth. What leaves by itself (a Relic's claim, a Duo's reveal)
is held on the screen for it (`holdMoments`): on a busy machine it had faded before its picture was taken. `--cpu=3` slows the page down three times and shows whether a check depends on the machine. `check.mjs --only=dialogs` (tools/dialogChecks.mjs, `DIALOGS_ONLY=360x740`) opens what no other section does, with the longest words, under the same audit.
The pages of a section that measures nothing by the clock run three at a time (`threeAtATime`). Each section has a time limit of its own, 20 minutes (`CHECK_SECTION_LIMIT_MIN`).
Fixed: the Council's effect line wraps between the values instead of an ellipsis (`council.css`; the compact rule is measured once, so a text-size change
used to leave it stale); a rival's name wraps (`goals.css`); below 480 px at Large/Larger a Regions row puts its status under a long name and a slider row
wraps its slider under the label (`options.css`).

## The troop numbers of the map (PLAN-PHASE19 19A)
Numbers in `config/badges.js`; where each stands and how large it is: `render/badgeLayout.js` (pure). `layoutBadges(sites, s, minFont)` gives one height for all of them and an offset for each: none over another, each at most half a hex from its place, and smaller again
only where that cannot be had. `spotBeside(box, w, h, taken, width)` finds the place for words about one; `onScreen(x, w, width)` keeps either whole at the screen's edge without a jump when its settlement leaves the screen.
- **A battle** asks `scenes/battleBadges.js`: `update(sites)` once a frame before anything is drawn, then `boxOf(site)` for the badge and `spotFor(site, w, h)` for whatever is written about it. `spotFor` remembers what it gave: what stays (the Gate's tag, "War Camp") asks first, what
  comes and goes (the threat chips) last. Anything new that is written at a settlement goes through it; `reset()` belongs to every new battle (a badge is as wide as the widest number it has shown).
- **Squads:** `renderer.units.draw(..., { storms: true })` leaves out the counts of the squads that storm a settlement, and `renderer.units.drawStorms(ctx, camera, battle, minFont, spot)` draws their sum at `spot(site, w, h)`: one without the other shows none, or both.
- **The world map:** `drawScoutedGarrisons` returns the boxes it drew. They go to `drawRegionLabels` as `garrisons` (`chosen`: of the selected region), and the names keep off them; both go to `drawWarBands` as `avoid`, for the strength of a band on its way.
- **What is written for a moment** (`floatText`, a Boon's icon and words) is kept on the screen by `onScreen` as well.
- **What stands on the canvas** can be asked in a check: `tools/canvasWords.mjs` (`WORDS_INIT` as the page's init script, `wordsOf(page)` for one frame's words with their places and sizes; it follows a baked sprite to where it is drawn).

## Watch your conquest (PLAN-PHASE20 20A; DESIGN 5.9)
- **The record** (`meta/timelineState.js`): `rememberOwner(state, world, regionId, faction, nowMs)` is called by `conquer` (progression.js) and `occupy` (frontierState.js) **before** they change `state.owner`. Whoever adds another way
  for a region to change hands calls it too. If one is forgotten the replay still ends right: `timelineOf` compares the record's last picture with `state.owner` and puts the record together anew from `conqueredAt` and `occupation` when
  they differ. `foundDynasty` sets it to null; `sanitizeTimeline` (save.js) drops what cannot be.
- **The story** (`meta/timeline.js`): `canReplay(state, world, nowMs)`, `replayScript(state, world, nowMs)`: steps with the owners after each and every word from `CHRONICLE.replay`. Pure.
- **The film** (`scenes/replay.js`, loaded with `import()` at the first press; `ui/replay.js` its controls): it draws on the game's own canvas with the game's own renderer. While `replay.playing`, the world scene's `frame` hands over
  to `replay.frame` in its first line and does nothing else, so nothing of the map's own life (labels, bands, the camera's limits) runs behind it. It never writes to the state. Its dialog holds battles as every dialog does
  (`html[data-dialog]`), and `html[data-ending]` hides the game's own panels.
- **While `html[data-ending]` stands, no dialog may open inside `#ui`:** it would be invisible and still make everything outside it inert (`ui/dialogs.js`), the film's ✕ included. What comes by itself waits: Boon drafts for
  `data-dialog`, the Welcome-back card in `settleAbsence` (main.js; `showHeldWelcome` shows it on the map later), notices in `ui/toasts.js`.
- `chronicleOnConquest` gets `t` from every caller: `state.conqueredAt` of a region won back (or under Spoils of War) lies in the past.
- The room of the picture is what the title and the panel leave (`controls.room()`): it is measured after the words are in, and again after a resize.
- `beginFlood` / `drawFlood` (`scenes/flood.js`) came out of the world scene; both use them.
- `createSaveMapButton` (ui/saveMapButton.js) makes both buttons. While busy it is `aria-disabled`, not `disabled`: a disabled button loses the focus.
- `closeDialog` (ui/dialogs.js): a dialog opened from a panel's button gives the focus back to that button while the panel is still open.

## Reduce Motion on the canvas (PLAN-PHASE20 20B)
Both scenes have two times: `t`, the real one, and `tm`, which stands still with Reduce Motion. **Everything that waves, pulses or flows by itself takes `tm`**; `t` is for what is the game itself (squads on the march, a fight, a
number that floats up once). The section `still` compares pictures dot for dot: a new effect drawn with `t` fails it.

## Where some rules live now (PLAN-PHASE20 20B)
- `isScoutedOrFree(state, world, regionId)` is in `meta/progression.js` (`difficulty` needs it); `meta/intel.js` passes it on.
- `shrineSites(world, regionId)` (`world/regionFeatures.js`) is what an arena uses: always three. `shrineTiles` is what the world is made with, and must not change: worlds are pinned.
- `vendettaTarget(state, world, faction, extraBusy, t)` keeps to `frontier.cooldown`; `resolveAway` reads it at the departure and writes what is left of a rest at the return.

## The gold of a returning player (PLAN-PHASE21 21B, 21E)
- `forSale(state, { challenge })` (`app/bestValue.js`) is the one list of what the War Council sells: no powers under Iron Will, nothing that works only while the player is away in a challenge. `levelsInReach` counts on it (the Welcome-back
  card, the dot, the row), `buyAll` (`meta/upgrades.js`) buys from it, always the cheapest next.
- `council.update({ buyAll })`: a number shows the "Buy all" row, `null` hides it, left out it stays as it is. The world scene decides once, in `onCouncilOpen` (`offersBuyAll`), whether the row is there; it does not come or go while the
  council is open. Its longest words keep their room (`data-room`).

## An iPhone's share sheet (PLAN-PHASE21 21C)
`shareCanvas(canvas, filename, navigator)` (`render/tapestry.js`) says `true` when the sheet took the picture (or the player closed it) and `false` when the caller should download it. It does not wait for the sheet to be closed.

## The page itself never zooms (PLAN-PHASE21 21D)
`body, body * { touch-action: pan-x pan-y; }` (base.css) is the whole rule. A `touch-action: auto` or `manipulation` anywhere lets two fingers zoom the page; the section `phone` looks for one.
The other way to a zoomed page is an iPhone's own: a touched field with letters under 16 px. On a touch screen of 320 px or more every `textarea` and `select` has at least 16 (a11y.css, last in the cascade); a list's longest entry has to fit at that size (`textaudit` narrow, upright, sideways); a new text field goes on that list, and `phone` looks.

## Raids that wait or turn back, absences, and battles left alone (PLAN-PHASE22 22C, 22E-22J)
- `tickFrontier` returns `calledOff` beside `announced` and `arrived`: bands whose faction has no way into the region any more; `app/frontierLoop.js` tells of them under an id of their own (`raid-off-<id>`: a notice updated in place keeps its
  old button). A band held up by a battle has `raid.waiting` (saved); `incomingOn(regionId)` passes it on to the card.
- `canBuildDefenseArena(world, owners, regionId, attacker, busy)`: with `busy` it answers for this moment and is not cached.
- Which General stands against which band is decided in one place, `defenders(raid)` in `app/frontierLoop.js`: ask it, not `nearestFreeGeneral`, or two bands count on the same one.
- `resolveAway` spares what `state.battles` holds, and leaves the bands it holds up in `frontier.incoming`. Whoever starts another kind of battle: put it there, with its `regionId`.
- `mendClock(state, nowMs)` (`meta/clockGuard.js`) runs at the start of `runProsperity` (boot, return, every 5 s) and mends wounds and militia only. A new wall-clock moment belongs there only if it does no harm when it is the clock of NOW that is wrong.
- `battle.cutOffAt` is there only while an attack is cut off for good (`battle/routing.js cutOffForGood`); the defeat card reads it. `rallyForNothing` (`battle/powers.js`) is asked by the interface only: the sim still spends such a Rally,
  so that saved battles and scripted ones go as they went.
- The steward's scratch state (`battle.steward`) has `lastAct`, the time of its last attack: with none, or after a gap in which the player led, it starts to count from that look. Ask it at every tick, as `app/battles.js` does.
- What comes up by itself and locks the page waits for `services.pendingWelcome`'s conditions in `settleAbsence` (main.js): the replay, the ending, a Relic's and a Duo Boon's moment. A new full-screen moment belongs on that list.

## What a battle starts with, the Free Folk's strike, and the powers' levels (PLAN-PHASE23 23D, 23F, 23G)
- **A garrison's troops at the start** come from `startTroops(type, base, enemy, { extra, capK })` (`battle/garrison.js`) for every attack: the attack arenas (land, sea, Throne), the odds and the Scout report ask it. The defense arena does not: the raider's own settlements beside the
  region (`battle/defenseArena.js`) keep the old formula, since raids keep their numbers. `arena.rising.keepTroops` and `arena.throne.keepTroops` may be far above the cap in an old save: whoever takes a share of them caps it first. What only thins or raises a garrison
  (Sabotage, Plague, the Kingslayer) goes into `enemy.startMult` or `extra`, which count after the cap; what makes the region itself stronger goes into `troopMult` and `capMult`.
- **The strike** (`battle/strikeBack.js`) runs once a tick inside `step()`, before the sea, only where `enemy.strikesBack` is set (`enemyBattleStats`, passive regions from `STRIKE_BACK.fromTier` on). Its state `battle.strikeBack` is plain JSON and
  saved with the battle; a battle saved before it existed has no `strikesBack` and plays on as it was. It sends through `sendFromSite`, so every rule of a squad holds for it.
- What the player sees of it is `scenes/battleStrike.js` (float text, waves, horn, the Reeve's line, `target()` for hint V6's anchor); the events are `strikeBack` and a `send` with `strikeBack: true`.
- **What a power does at a level** is asked of `battle/powerLevels.js`: the sim, the War Council's text, the HUD's rings, the Codex and the three bots. A number of `POWERS` read directly is the number of level 1.
- `services.leaderLine` (main.js, the lines leaders say inside a battle) is silent with "Leader voices" off and while a hint is up: whoever adds such a line goes through it.

## The map's home view, a press beside a panel, offers, and an attack called off (PLAN-PHASE23 23E)
- **`realmFraming(…, { near, floor })`** (`scenes/worldLayers.js`): with `floor` (the zoom from which signs are drawn, `SIGN_ZOOM` in `render/labels.js`) a realm too wide for the screen is framed around `near`, else around the region won last. The map
  scene takes `near` from `payload.regionId`: whoever leads from a battle to the map passes `regionId` along with `cameraFromBattle`. Without `floor` the function frames as it always did.
  `next` (24H): a region counted before all others; Continue passes `hintRegionId()`, the region the hint line names.
- **A dialog's `beside`** (`ui/dialogs.js`): asked whenever the dialog comes to lie on top; it returns what a press beside it does, by its place, or null for nothing. An invisible sheet under the dialog takes those presses. The panels of the map scene
  get theirs from `besidePanel(key)` (main.js, null outside the map), which asks `hud.buttonAt(x, y)`. A new HUD button needs nothing more than its place in `buttonAt`.
- **`tickEvents(…, { hold })`** (`meta/events.js`): while `hold` is true (a battle on the screen, and `EVENTS.afterBattleSec` after it) no offer comes up, and the time of one already there stands still.
- **`battles.canCallOff(id)` / `callOff(id)`** (`app/battles.js`): an attack in which nobody was sent, nothing is ordered and no power was cast ends without a result: no loss, no streak lost, no wounded General, and the region's Unrest goes on (`run.stirred`, the idle clock `calmUnrest` returned, goes back through `stirAgain`). The scene asks it before every
  retreat; a check that wants a real retreat sends a squad first (or sets `battle.stats.sent`).

## The rivals' own moves (PLAN-PHASE25 25C)
- **The sim** is `battle/rivalMoves.js`, once a tick inside `step()` after the Free Folk's strike, only where `enemy.move` is set (`enemyBattleStats`: the three rivals from tier 2 on, not in a Lair; a battle saved by an older version has none and plays on as it
  was). `battle.move` is plain JSON: `{ stage: 'wait' | 'called', at, to?, from?, for? }` for the Charge and the Riders (`for[i]` is where `from[i]` goes), `{ stage: 'rests' | 'glides' | 'blind' | 'shut', at, site, to? }` for the Eye, and every
  settlement of theirs then holds `eyeDef`, which `siteDefence` counts: so the odds on the drag preview, the AI and the Steward all see the same walls.
- **Events:** `rivalMove { move, stage: 'call', at, from, to }` and a `send` with `move` for every squad that leaves; `rivalMove { move: 'eye', stage: 'glide' | 'rest' | 'blind' | 'shut', site, to?, at? }`.
- **The AI** (`ai.js`) plays with `RIVAL_MOVES[move].between` over its personality, and opens no attack of its own while `gathering(battle)`.
- **The Steward** hears a call at once, whenever its next look would be (`memo.heard`), counts the called men as on their way (`calledSquads`), and sends the men of a settlement nothing can save out to strike.
- **What the player sees** is `scenes/battleRivals.js` (words, rings, sounds, the leader's line, `target(move)` for the hints' anchors `charge`, `eye`, `riders`) over `render/rivalFx.js`; what stands on the field is read from `battle.move`, so a battle opened
  again shows it again.
