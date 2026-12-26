/*!
 * SF2e Hazarder
 * 2026 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */
import { MODULE_ID } from './constants.js';

export function registerSettings() {
  const common = { scope: 'world', config: true, type: Boolean };
  game.settings.register(MODULE_ID, 'publicFlavorCard', {
    ...common,
    name: 'SF2E_HAZARDER.Settings.PublicFlavorCard.Name',
    hint: 'SF2E_HAZARDER.Settings.PublicFlavorCard.Hint',
    default: false,
  });
  game.settings.register(MODULE_ID, 'skipDisabledTurns', {
    ...common,
    name: 'SF2E_HAZARDER.Settings.SkipDisabledTurns.Name',
    hint: 'SF2E_HAZARDER.Settings.SkipDisabledTurns.Hint',
    default: true,
  });
  game.settings.register(MODULE_ID, 'removeDisabledFromCombat', {
    ...common,
    name: 'SF2E_HAZARDER.Settings.RemoveDisabled.Name',
    hint: 'SF2E_HAZARDER.Settings.RemoveDisabled.Hint',
    default: false,
  });
  game.settings.register(MODULE_ID, 'triggerReaction', {
    scope: 'world',
    config: true,
    type: String,
    name: 'SF2E_HAZARDER.Settings.TriggerReaction.Name',
    hint: 'SF2E_HAZARDER.Settings.TriggerReaction.Hint',
    choices: {
      ask: 'SF2E_HAZARDER.Settings.TriggerReaction.Ask',
      always: 'SF2E_HAZARDER.Settings.TriggerReaction.Always',
      never: 'SF2E_HAZARDER.Settings.TriggerReaction.Never',
    },
    default: 'ask',
  });
  game.settings.register(MODULE_ID, 'askOnDamage', {
    ...common,
    name: 'SF2E_HAZARDER.Settings.AskOnDamage.Name',
    hint: 'SF2E_HAZARDER.Settings.AskOnDamage.Hint',
    default: true,
  });
  game.settings.register(MODULE_ID, 'enforceProficiency', {
    ...common,
    name: 'SF2E_HAZARDER.Settings.EnforceProficiency.Name',
    hint: 'SF2E_HAZARDER.Settings.EnforceProficiency.Hint',
    default: true,
  });
  game.settings.register(MODULE_ID, 'endOfTurnAbilities', {
    ...common,
    name: 'SF2E_HAZARDER.Settings.EndOfTurnAbilities.Name',
    hint: 'SF2E_HAZARDER.Settings.EndOfTurnAbilities.Hint',
    default: true,
  });
  // Whether the GM keeps the stat block on hazard cards unfolded.
  game.settings.register(MODULE_ID, 'statsOpen', {
    scope: 'client',
    config: false,
    type: Boolean,
    default: true,
  });
  game.settings.register(MODULE_ID, 'debug', {
    scope: 'client',
    config: true,
    type: Boolean,
    name: 'SF2E_HAZARDER.Settings.Debug.Name',
    hint: 'SF2E_HAZARDER.Settings.Debug.Hint',
    default: false,
  });
}
