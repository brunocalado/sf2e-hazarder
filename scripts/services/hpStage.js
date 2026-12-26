/*!
 * SF2e Hazarder
 * 2026 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */
const ORDER = { ok: 0, broken: 1, destroyed: 2 };

/**
 * Where a hazard's hit points put it: 'destroyed' at 0, 'broken' at or below its Broken Threshold
 * (half its maximum unless stated), else 'ok'. Hazards without hit points are always 'ok'.
 */
export function hpStage(hp) {
  const max = hp?.max ?? 0;
  if (!(max > 0)) return 'ok';
  const value = hp.value ?? max;
  if (value <= 0) return 'destroyed';
  const threshold = hp.brokenThreshold ?? Math.floor(max / 2);
  return value <= threshold ? 'broken' : 'ok';
}

/** "6 HP each", "(per mannequin)": the actor's hit points are one part's. "25 HP for each" of a 100 HP total is not. */
export function hpIsPerPart(hp) {
  const note = String(hp?.details ?? '');
  if (!/\b(?:each|per)\b/i.test(note)) return false;
  const stated = note.match(/(\d+)\s*HP/i);
  return !stated || Number(stated[1]) === hp.max;
}

/**
 * The hit points a hazard had before an update that damages it, or null when the update is anything
 * else: healing, undone healing, temporary hit points, a new maximum (which can lower the value too).
 */
export function hpBeforeDamage(hp, changes, options = {}) {
  const next = changes?.system?.attributes?.hp;
  if (typeof next?.value !== 'number' || options.damageUndo) return null;
  if (next.max != null && next.max !== hp?.max) return null;
  return next.value < hp?.value ? hp.value : null;
}

/** Whether going from `prev` to `next` is damage crossing a line (not healing or no change). */
export const stageWorsened = (prev, next) => (ORDER[next] ?? 0) > (ORDER[prev] ?? 0);
