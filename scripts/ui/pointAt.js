/*!
 * SF2e Hazarder
 * 2026 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */

/** Ping a token on this client's canvas, if it is the scene on screen. The players see nothing. */
export function pointAt(tokenDoc) {
  const canvas = globalThis.canvas;
  if (!canvas?.ready || tokenDoc?.parent?.id !== canvas.scene?.id || !tokenDoc.object) return;
  // `drawPing` draws here only; `canvas.ping` would send it to the players. The pulse style has
  // no colour of its own, so the user's is what makes it visible.
  canvas.controls.drawPing(tokenDoc.object.center, { user: game.user });
}
