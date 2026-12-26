/*!
 * SF2e Hazarder
 * 2026 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */
// Area Fire and Auto-Fire are two-action activities that roll no attack.
export const AREA_ATTACKS = new Set(['area-fire', 'auto-fire']);

/**
 * How many of a hazard's actions a chat message represents, so the turn card can count
 * spent actions automatically. Pure: callers extract the fields from the message.
 */
export function actionCost({ contextType, originType, actionType, actions, hazarderCost } = {}) {
  if (hazarderCost != null) return hazarderCost;
  if (contextType === 'attack-roll') return 1;
  if (AREA_ATTACKS.has(contextType)) return 2;
  if (originType === 'action' && actionType === 'action') return actions ?? 1;
  return 0;
}

// "one bolt per action", "a number of targets equal to the number of actions": each target is an action.
const PER_TARGET = /\bper action\b|\btargets equal to the number of actions\b/i;

/**
 * Cost of posting a save from the turn card. A routine save is one action, since one save covers
 * everyone in an area, unless the routine gives each action its own target. A save that belongs to
 * an action is free here because posting or using that action is counted on its own.
 */
export function saveRequestCost({ fromItem, targets, routine = '' }) {
  if (fromItem) return 0;
  return PER_TARGET.test(routine) ? Math.max(1, targets) : 1;
}
