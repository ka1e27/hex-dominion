// The Free Folk strike back (PLAN-PHASE23 23F): what the battle scene says for it. The sim is battle/strikeBack.js; there is nothing to draw, the squad and
// the "Falls in 6 s" chip of the settlement it marches on are the battle's own.
//
//   const strike = createBattleStrike(deps);  strike.reset(battle)
//   strike.onEvent(ev, nowMs)   strikeBack (the call to arms); LOOKS at the `send` that follows it. Returns true only for the events it alone handles.
//   strike.target()             the settlement of yours under the strike, or null (hint V6's anchor)
import { PLAYER_OWNER } from '../battle/owner.js';
import { strikeBackTarget } from '../battle/strikeBack.js';
import { STRIKE_BACK_LINES } from '../config/leaders.js';
import { leaderFor } from '../meta/leaders.js';
import { ACCENTS, factionColorLight } from '../render/palette.js';
import { announce } from '../ui/live.js';

/**
 * @param {{ renderer: object, sfx: object, siteWorldPos: (site) => {x:number,y:number}, siteName: (site) => string, getState: () => object,
 *   leaderLine?: (d: object) => void }} deps
 */
export function createBattleStrike(deps) {
  const { renderer, sfx } = deps;
  let battle = null;
  let lineN = Math.floor(Math.random() * STRIKE_BACK_LINES.length); // presentation only, never the sim

  function reset(b) { battle = b; }

  function onEvent(ev) {
    if (!battle) return false;
    if (ev.type === 'strikeBack') {
      const fx = renderer.fx;
      const keep = deps.siteWorldPos(battle.sites[ev.site]);
      const to = battle.sites[ev.to];
      const p = deps.siteWorldPos(to);
      fx.spawn('floatText', keep.x, keep.y - 0.95, { text: 'To arms!', color: factionColorLight(battle.arena.enemyFaction), size: 0.42 });
      fx.spawn('shockwave', keep.x, keep.y, { color: factionColorLight(battle.arena.enemyFaction), growth: 2.6, duration: 0.7, thickness0: 0.1, thickness1: 0.02 });
      fx.spawn('shockwave', p.x, p.y, { color: ACCENTS.bad, growth: 1.8, duration: 0.7, thickness0: 0.08, thickness1: 0.02 });
      sfx.play('rally', { pitch: 0.75, volume: 0.7 });
      announce(`They strike back: half the keep's men gather to march on your ${deps.siteName(to).toLowerCase()}.`);
      const st = deps.getState();
      const who = leaderFor(st.seed, st.dynasty && st.dynasty.level, battle.arena.enemyFaction);
      deps.leaderLine?.({ line: STRIKE_BACK_LINES[lineN++ % STRIKE_BACK_LINES.length], name: who ? who.name : '', title: who ? who.title : 'Reeve', faction: battle.arena.enemyFaction });
      return true;
    }
    if (ev.type === 'send' && ev.strikeBack && ev.owner !== PLAYER_OWNER) sfx.play('march', { pitch: 0.8, volume: 0.6 });
    return false;
  }

  return { reset, onEvent, target: () => strikeBackTarget(battle) };
}
