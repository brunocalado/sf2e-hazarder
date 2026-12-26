/*!
 * SF2e Hazarder
 * 2026 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */
import { MODULE_ID, UPSTREAM_MODULE_ID } from './constants.js';
import { registerSettings } from './settings.js';
import { registerHooks } from './hooks/registration.js';
import { buildApi, createRunner } from './api.js';

Hooks.once('init', () => {
  registerSettings();
  const runner = createRunner();
  registerHooks(runner);
  game.modules.get(MODULE_ID).api = buildApi(runner);
  console.log(`${MODULE_ID} | Initialized`);
});

// Both modules read the same rolls: each would post its own tracker and count every check.
Hooks.once('ready', () => {
  if (game.user !== game.users.activeGM || !game.modules.get(UPSTREAM_MODULE_ID)?.active) return;
  ui.notifications.warn('SF2E_HAZARDER.Errors.UpstreamActive', { localize: true, permanent: true });
});
