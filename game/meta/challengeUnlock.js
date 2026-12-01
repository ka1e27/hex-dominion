// When the Challenges open (PLAN-PHASE9): after CHALLENGE_MODE.unlockConquests conquests in the main game, or from Dynasty 2 on. A module
// of its own so the boot can ask (the title's Challenges button) without the challenge kit, which loads a few seconds later (PLAN-PHASE17
// 17G). meta/challengesState.js re-exports it. Pure: reads the state only.
import { CHALLENGE_MODE } from '../config/challenges.js';

/** Are the Challenges open for this main-game state? */
export function challengesUnlocked(mainState) {
  if (!mainState || typeof mainState !== 'object') return false;
  const level = mainState.dynasty && Number.isFinite(mainState.dynasty.level) ? mainState.dynasty.level : 1;
  const conquered = mainState.stats && Number.isFinite(mainState.stats.regionsConquered) ? mainState.stats.regionsConquered : 0;
  return level > 1 || conquered >= CHALLENGE_MODE.unlockConquests;
}
