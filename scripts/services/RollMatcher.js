/*!
 * SF2e Hazarder
 * 2026 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */
import { STATUS, TAG_PREFIX } from '../constants.js';
import { instanceKey } from './RulesEngine.js';

/**
 * The roll option that ties a check to the disable option it was clicked for. It names the scene
 * too: a duplicated scene's tokens keep their ids, so the token id alone could mean two hazards.
 */
export function buildTag(tokenId, componentId, index, disableId, sceneId = null) {
  const token = sceneId ? `${sceneId}.${tokenId}` : tokenId;
  return `${TAG_PREFIX}${token}:${componentId}:${index}:${disableId}`;
}

export function parseTag(options = []) {
  const tag = options.find((o) => typeof o === 'string' && o.startsWith(TAG_PREFIX));
  if (!tag) return null;
  const [token, componentId, index, disableId] = tag.slice(TAG_PREFIX.length).split(':');
  // Checks rolled before the tag named a scene have the token id alone.
  const [tokenId, sceneId = null] = token.split('.').reverse();
  if (!tokenId || !componentId || index === undefined || !disableId) return null;
  return { sceneId, tokenId, instanceKey: instanceKey(componentId, Number(index)), disableId };
}

export function extractCheck(context = {}) {
  const options = Array.isArray(context.options) ? context.options : [];
  const stat = options.find(
    (o) => o.startsWith('check:statistic:') && !o.startsWith('check:statistic:base:'),
  );
  const dc = context.dc?.value;
  return {
    statistic: stat ? stat.slice('check:statistic:'.length) : null,
    dc: Number.isFinite(dc) ? dc : null,
    options,
  };
}

/** Whether a check is the one a disable option asks for: its statistic and, when it has one, its DC. */
export function fitsDisable(check, disable) {
  return check.statistic === disable.skill && (disable.dc == null || check.dc === disable.dc);
}

/** The open disable options an untagged check could be for. */
export function matchCheck(check, candidates) {
  if (!check.statistic || check.dc == null) return { kind: 'none', matches: [] };
  const matches = [];
  for (const { tokenId, sceneId = null, plan, state } of candidates) {
    if (!plan || !state || state.status === STATUS.DISABLED) continue;
    for (const comp of plan.components) {
      for (const d of comp.disables) {
        if (d.skill !== check.statistic || d.dc !== check.dc) continue;
        for (const inst of state.instances) {
          if (inst.componentId !== comp.id || inst.disabled) continue;
          matches.push({
            tokenId,
            sceneId,
            instanceKey: instanceKey(comp.id, inst.index),
            disableId: d.id,
          });
        }
      }
    }
  }
  if (matches.length === 0) return { kind: 'none', matches };
  return { kind: matches.length === 1 ? 'unique' : 'ambiguous', matches };
}
