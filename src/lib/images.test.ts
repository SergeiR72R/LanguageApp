import { expect, it } from 'vitest';
import { wordSlug } from './images';

it('builds file-name slugs', () => {
  expect(wordSlug('Lebenslauf')).toBe('lebenslauf');
  expect(wordSlug('sich bewerben')).toBe('sich-bewerben');
  expect(wordSlug('Größe')).toBe('groesse');
  expect(wordSlug('auf jeden Fall')).toBe('auf-jeden-fall');
});

import { wordImage } from './images';
import type { VocabItem } from '../content/types';
import { HE_PICTURES } from '../content/he/pictures';
import { stripNikud } from './lang';
import { unitModules, wordModules } from '../content/he/course';
it('every Hebrew picture link points to an existing German picture and a Hebrew course word', () => {
  const words = new Set([...Object.values(unitModules).flatMap((m) => m.unit.vocab), ...Object.values(wordModules).flatMap((m) => m.words)].map((v) => stripNikud(v.de).trim()));
  for (const [w, slug] of Object.entries(HE_PICTURES)) {
    expect(wordImage({ de: w } as VocabItem), slug).toBeTruthy();
    expect(words.has(w), w).toBe(true);
  }
});
