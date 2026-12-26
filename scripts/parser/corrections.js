/*!
 * SF2e Hazarder
 * 2026 https://github.com/brunocalado
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3.
 */
import { EFFECT } from '../constants.js';
import { stripHtml } from './inline.js';

/**
 * A short fingerprint (FNV-1a) of a hazard's disable text. Only its letters and digits count, so an
 * actor whose text was saved again by the editor still matches.
 */
export function fingerprint(html) {
  let hash = 0x811c9dc5;
  for (const char of stripHtml(html)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

const every = (effect) => (component) => {
  for (const d of component.disables) d.effect = effect;
};

const only = (skills, effect) => (component) => {
  for (const d of component.disables) if (skills.includes(d.skill)) d.effect = effect;
};

/**
 * Published hazards whose wording is one of a kind, read by hand: a parser rule would serve that one
 * hazard and could misread others. Each is found by the fingerprint of its disable text, so when the
 * system rewrites the hazard its correction stops applying and the parser's reading is used
 * (`npm run hazards:report` lists the ones no longer in use). `trigger` names the reaction that
 * starts the hazard.
 */
export const CORRECTIONS = [
  {
    // Each success raises the round's flat check DC of 9 by 4, and 21 ends the hazard.
    name: 'Collapsing Structure',
    text: 'f9272ef0',
    fix: (c) => {
      every(EFFECT.WITHIN_ROUND)(c);
      c.sharedSuccesses = 3;
    },
  },
  { name: 'Micro Black Hole', text: '265f8f8f', fix: every(EFFECT.ONE_ROUND) },
  { name: 'Wailing Rings', text: 'd5a0c763', fix: every(EFFECT.ONE_ROUND) },
  { name: 'Antigravity Swell', text: '159bc51d', fix: every(EFFECT.ONE_ROUND) },
  { name: 'Unholy Vortex', text: 'a3746302', fix: every(EFFECT.ONE_ROUND) },
  { name: 'Heinous Surroundings', text: 'a1273d08', fix: every(EFFECT.ONE_TARGET) },
  {
    // Piloting gets one vehicle out of the way; the three successes come from the other skills.
    name: 'Quaking Footfalls',
    text: 'a13c8494',
    fix: (c) => {
      c.disables.find((d) => d.skill === 'piloting').effect = EFFECT.ONE_TARGET;
    },
  },
  {
    name: 'Toxic Exhaust Vents',
    text: '721d1b80',
    fix: (c) => {
      c.name = 'vent';
      c.count = 2;
    },
  },
  {
    // Six sensors, each disabled on its own. Acrobatics gets whoever rolls it past one of them.
    name: 'Laser Web',
    text: '15b1eba9',
    fix: (c) => {
      c.name = 'sensor';
      c.count = 6;
      only(['acrobatics'], EFFECT.ONE_TARGET)(c);
    },
  },
  {
    // Thievery opens the way out of the room and does nothing to the mannequins.
    name: 'Missy Moon Mannequins',
    text: 'c9f4afb8',
    fix: (c, plan) => {
      const [doors] = c.disables.splice(
        c.disables.findIndex((d) => d.skill === 'thievery'),
        1,
      );
      doors.effect = EFFECT.OTHER;
      plan.components.push({
        ...c,
        id: 'c2',
        name: 'doors',
        count: 1,
        actionsEach: 0,
        disables: [doors],
      });
    },
  },
  {
    // The rank after "any Science Lore" is the arcana check's too.
    name: 'Logic Crucible',
    text: '4efe2d77',
    trigger: 'Ominous Request',
    fix: (c) => {
      c.disables.find((d) => d.skill === 'arcana').minRank = 2;
    },
    warnings: ['more-skills'],
  },
  {
    // The second counteract names two spells and no link.
    name: 'Rip in Reality',
    text: '91385a45',
    fix: (c) => {
      c.counteracts.push({
        spellUuid: null,
        name: 'Planar Seal or Planar Tether',
        rank: 7,
        dc: 33,
      });
    },
  },
  {
    // One success per battle station on board, which only the GM knows. The text names six.
    name: 'Possessed Battle Stations',
    text: 'd5bfc856',
    fix: (c) => {
      c.sharedSuccesses = 6;
    },
    warnings: ['success-per-station'],
  },
  { name: 'Blood Rend', text: 'f22da38e', warnings: ['more-skills'] },
  { name: 'Boiling Rivers', text: 'd95f8bf2', fix: every(EFFECT.ONE_TARGET) },
  { name: 'Ancient Security Measures', text: '3a1f1e2b', fix: every(EFFECT.ONE_TARGET) },
  {
    // Reviving a creature frees that creature; the other checks work on the projection itself.
    name: "Devourer's Temptation",
    text: '4486fec9',
    fix: only(['athletics', 'medicine'], EFFECT.ONE_TARGET),
  },
  {
    // Waking or treating a creature frees that creature; the other checks banish the spirits.
    name: 'Palliative Dissociation',
    text: 'c1550ffa',
    fix: only(['athletics', 'medicine'], EFFECT.ONE_TARGET),
  },
  // These can be read either way (protecting whoever makes the check, or ending the hazard), so the
  // GM is asked: a wrong reading made silently would disable the hazard too early.
  { name: 'Pyroclastic Flow', text: 'a296f5b3', warnings: ['one-creature'] },
  { name: 'Meteorfall', text: '00cc6300', warnings: ['one-creature'] },
  { name: 'Ravaging Windstorm', text: '574edaf7', warnings: ['one-creature'] },
  { name: 'Poison Fog', text: 'a97013b5', warnings: ['one-creature'] },
  { name: 'Simulated Blizzard', text: 'd64ad5a5', warnings: ['one-creature'] },
];

export function correctionFor(disableHtml) {
  const text = fingerprint(disableHtml);
  return CORRECTIONS.find((c) => c.text === text) ?? null;
}
