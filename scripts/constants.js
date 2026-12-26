/*!
 * SF2e Hazarder
 * 2026 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */
export const MODULE_ID = 'sf2e-hazarder';
/** The module that carries the shared look; its class on a root brings the tokens, fonts and parts. */
export const TOOLKIT_ID = 'sf2e-toolkit';
/** The module this one was forked from: only ever checked for being active at the same time. */
export const UPSTREAM_MODULE_ID = 'pf2e-hazarder';
export const PLAN_VERSION = 1;
export const STATE_VERSION = 1;
export const TAG_PREFIX = 'hazarder:instance:';

export const STATUS = Object.freeze({
  ARMED: 'armed',
  TRIGGERED: 'triggered',
  ACTIVE: 'active',
  DISABLED: 'disabled',
  RESET: 'reset',
});

/** The system's proficiency ranks by number (0 = untrained … 4 = legendary). */
export const RANKS = Object.freeze(['untrained', 'trained', 'expert', 'master', 'legendary']);

export const DEGREE = Object.freeze({ CRIT_FAIL: 0, FAIL: 1, SUCCESS: 2, CRIT_SUCCESS: 3 });

/**
 * What a success on a disable option does when it does not simply count toward disabling the hazard:
 * - WITHIN_ROUND: it counts, but is lost when the hazard's turn ends;
 * - ONE_ROUND: it holds the hazard off until its turn ends, and never disables it;
 * - ONE_TARGET: it ends the hazard for one creature or vehicle, and never disables it;
 * - OTHER: it works toward something else, such as an unlocked door, and never disables it.
 */
export const EFFECT = Object.freeze({
  WITHIN_ROUND: 'within-round',
  ONE_ROUND: 'one-round',
  ONE_TARGET: 'one-target',
  OTHER: 'other',
});

export const OUTCOME_TO_DEGREE = Object.freeze({
  criticalFailure: DEGREE.CRIT_FAIL,
  failure: DEGREE.FAIL,
  success: DEGREE.SUCCESS,
  criticalSuccess: DEGREE.CRIT_SUCCESS,
});

/** Every dialog takes the shared window frame; `themed theme-dark` keeps core's variables dark. */
export const DIALOG_CLASSES = Object.freeze([
  MODULE_ID,
  TOOLKIT_ID,
  'sf-window',
  'themed',
  'theme-dark',
]);
