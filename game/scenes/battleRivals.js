// The rivals' own moves in battle (PLAN-PHASE25 25C): what the battle scene draws and says for the Legion's Charge, the Covenant's Eye and the Horde's Riders.
// The sim is battle/rivalMoves.js; the drawing is render/rivalFx.js. What stands on the field is read from the battle itself, so a battle opened again shows it again.
//
//   const rivals = createBattleRivals(deps);  rivals.reset(battle)
//   rivals.onEvent(ev, nowMs)   rivalMove; LOOKS at (never consumes) a `send` that belongs to a move. Returns true only for the events it alone handles.
//   rivals.drawGround(t)        under the settlements: the ways of a called move, its target, the light under the Eye
//   rivals.drawAir(t, nowMs)    over the squads: the Eye
//   rivals.target(move)         hint anchors: the settlement of yours a called Charge or the Riders are meant for, the one the Eye rests on; null otherwise
//   rivals.info()               for the checks: { move, stage, calls, eye: {x, y, open} | null }
import { RIVAL_MOVES } from '../config/rivalMoves.js';
import { MOVE_LINES } from '../config/leaders.js';
import { PLAYER_OWNER } from '../battle/owner.js';
import { leaderFor } from '../meta/leaders.js';
import { ACCENTS, factionColorLight } from '../render/palette.js';
import { drawMarch, drawTarget, drawWatched, drawEye } from '../render/rivalFx.js';
import { announce } from '../ui/live.js';

const EYE = { lift: 1.02, size: 0.3, minPx: 12, shutSec: 1.1, hintSec: 3 }; // world units, px, s: where the Eye floats over its settlement, how large, how long it takes to close, when a hint may point at it
const RING = { r: 0.95, minPx: 25 }; // world units, px: round a settlement and its number, on a phone too
const SAID = {
  charge: (b, name) => `The horn: every settlement of theirs will charge your ${name(b.sites[b.move.to[0]])}.`,
  riders: (b, name) => `Riders are coming for your ${b.move.to.map((id) => name(b.sites[id])).join(', your ')}.`,
};

/**
 * @param {{ ctx: CanvasRenderingContext2D, camera: object, renderer: object, sfx: object, reduceMotion: () => boolean, siteWorldPos: (site) => {x:number,y:number},
 *   siteName: (site) => string, getState: () => object, leaderLine?: (d: object) => void }} deps
 */
export function createBattleRivals(deps) {
  const { ctx, camera, renderer, sfx, reduceMotion } = deps;
  let battle = null;
  let spoke = false; // the leader says it once a battle
  let calls = 0;
  let eye = null; // where it is drawn now: { x, y (world), open 0..1, look }
  let seen = 0; // ms of the last frame: the Eye opens and closes in real time
  let lineN = Math.floor(Math.random() * 7); // presentation only, never the sim

  const at = (id) => deps.siteWorldPos(battle.sites[id]);
  const ringPx = () => Math.max(RING.minPx, RING.r * camera.zoom);
  const color = () => factionColorLight(battle.arena.enemyFaction);
  const moveOf = () => (battle && !battle.result && battle.enemy && battle.enemy.move && battle.move ? battle.enemy.move : null);

  function reset(b) { battle = b; spoke = false; calls = 0; eye = null; seen = 0; }

  function speak(move) {
    if (spoke) return;
    spoke = true;
    const lines = MOVE_LINES[move];
    const st = deps.getState();
    const who = leaderFor(st.seed, st.dynasty && st.dynasty.level, battle.arena.enemyFaction);
    if (who) deps.leaderLine?.({ line: lines[lineN++ % lines.length], name: who.name, title: who.title, faction: battle.arena.enemyFaction });
  }

  const say = (p, text, tint = color(), size = 0.42) => renderer.fx.spawn('floatText', p.x, p.y - 0.95, { text, color: tint, size });
  const ring = (p, tint, growth = 2) => renderer.fx.spawn('shockwave', p.x, p.y, { color: tint, growth, duration: 0.7, thickness0: 0.09, thickness1: 0.02 });

  function onEvent(ev) {
    if (!battle) return false;
    if (ev.type === 'send' && ev.move && ev.owner !== PLAYER_OWNER) { sfx.play('march', { pitch: ev.move === 'riders' ? 1.3 : 0.75, volume: 0.45 }); return false; }
    if (ev.type !== 'rivalMove') return false;
    calls += 1;
    if (ev.move === 'eye') {
      const p = at(ev.site);
      if (ev.stage === 'blind') { say(p, 'The Eye is blind!', ACCENTS.good); ring(p, color(), 2.6); sfx.play('reveal', { pitch: 0.7, volume: 0.5 }); announce('The settlement under the Eye has fallen: it is blind for a while.'); }
      else if (ev.stage === 'shut') { say(p, 'The Eye closes', color()); announce('Only one settlement is left to them: the Eye closes.'); }
      else if (ev.stage === 'glide') { sfx.play('reveal', { pitch: 1.25, volume: 0.25 }); speak('eye'); announce(`The Eye turns to their ${deps.siteName(battle.sites[ev.to])}.`); }
      return true;
    }
    for (const id of ev.from) ring(at(id), color(), 1.7);
    for (const id of ev.to) { say(at(id), ev.move === 'charge' ? 'Charge!' : 'Riders!', ACCENTS.bad); ring(at(id), ACCENTS.bad, 1.8); }
    sfx.play('rally', ev.move === 'charge' ? { pitch: 0.65, volume: 0.8 } : { pitch: 1.15, volume: 0.5 });
    announce(SAID[ev.move](battle, (s) => deps.siteName(s).toLowerCase()));
    speak(ev.move);
    return true;
  }

  function drawGround(t) {
    const move = moveOf();
    if (!move) return;
    const still = reduceMotion();
    const m = battle.move;
    const px = (id) => { const p = at(id); return camera.worldToScreen(p.x, p.y); };
    if (move === 'eye') {
      if (m.stage !== 'rests' || battle.sites[m.site].owner !== battle.arena.enemyFaction) return;
      const s = px(m.site);
      drawWatched(ctx, s.x, s.y, ringPx(), t, still, color());
      return;
    }
    if (m.stage !== 'called') return;
    const k = Math.max(0, Math.min(1, 1 - (m.at - battle.t) / RIVAL_MOVES[move].warnSec));
    for (const [i, from] of m.from.entries()) {
      const to = m.for ? m.for[i] : m.to[0];
      if (battle.sites[from].owner === battle.arena.enemyFaction) drawMarch(ctx, px(from), px(to), k, t, still, color(), move === 'riders');
    }
    for (const id of m.to) { if (battle.sites[id].owner !== PLAYER_OWNER) continue; const s = px(id); drawTarget(ctx, s.x, s.y, ringPx(), k, t, still, ACCENTS.bad); }
  }

  /** Where the Eye is now and whether it is open, from the battle's own record. */
  function eyeNow() {
    const m = battle.move;
    const over = (id) => { const p = at(id); return { x: p.x, y: p.y - EYE.lift }; };
    if (m.stage === 'rests') return { ...over(m.site), open: 1 };
    if (m.stage !== 'glides') return { ...over(m.site), open: 0 };
    const u = Math.max(0, Math.min(1, 1 - (m.at - battle.t) / RIVAL_MOVES.eye.glideSec));
    const e = u * u * (3 - 2 * u);
    const [a, b] = [over(m.site), over(m.to)];
    return { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e - Math.sin(Math.PI * e) * 0.5, open: 1, look: { x: Math.sign(b.x - a.x) * 0.9, y: Math.sign(b.y - a.y) * 0.6 } };
  }

  function drawAir(t, nowMs) {
    if (moveOf() !== 'eye') { eye = null; return; }
    const dt = seen ? Math.min(0.1, (nowMs - seen) / 1000) : 0;
    seen = nowMs;
    const now = eyeNow();
    const open = eye ? eye.open + Math.sign(now.open - eye.open) * Math.min(Math.abs(now.open - eye.open), dt / EYE.shutSec) : now.open;
    const still = reduceMotion();
    const look = now.look || (still ? { x: 0, y: 0 } : { x: Math.sin(t * 0.7) * 0.7, y: Math.sin(t * 0.43) * 0.5 });
    eye = { x: now.x, y: now.y, open, look };
    const s = camera.worldToScreen(eye.x, eye.y + (still ? 0 : Math.sin(t * 1.6) * 0.04));
    drawEye(ctx, s.x, s.y, Math.max(EYE.minPx, EYE.size * camera.zoom), { open, look, color: color(), alpha: now.open ? 1 : Math.min(1, open * 1.6) });
  }

  /** The settlement a hint points at while `move` shows; null otherwise. */
  function target(move) {
    if (moveOf() !== move) return null;
    const m = battle.move;
    if (move === 'eye') return m.stage === 'rests' && battle.t >= EYE.hintSec ? battle.sites[m.site] : null;
    const id = m.stage === 'called' ? m.to.find((x) => battle.sites[x].owner === PLAYER_OWNER) : undefined;
    return id === undefined ? null : battle.sites[id];
  }

  return { reset, onEvent, drawGround, drawAir, target, info: () => ({ move: moveOf(), stage: battle && battle.move ? battle.move.stage : null, calls, eye }) };
}
