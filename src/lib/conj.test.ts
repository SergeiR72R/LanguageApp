import { describe, expect, it } from 'vitest';
import type { ConjEntry } from '../content';
import { binyanExercise, conjPractice, formChoiceExercise, formGapExercise, identifyExercise } from './conj';
import { stripNikud } from './lang';

const lamad: ConjEntry = {
  id: 'c:ללמוד', inf: 'לִלְמוֹד', ru: 'учиться', root: 'ל-מ-ד', binyan: 'paal', level: 'A1',
  present: ['לוֹמֵד', 'לוֹמֶדֶת', 'לוֹמְדִים', 'לוֹמְדוֹת'],
  past: ['לָמַדְתִּי', 'לָמַדְתָּ', 'לָמַדְתְּ', 'לָמַד', 'לָמְדָה', 'לָמַדְנוּ', 'לְמַדְתֶּם', 'לְמַדְתֶּן', 'לָמְדוּ'],
  future: ['אֶלְמַד', 'תִּלְמַד', 'תִּלְמְדִי', 'יִלְמַד', 'תִּלְמַד', 'נִלְמַד', 'תִּלְמְדוּ', 'יִלְמְדוּ'],
  imperative: ['לְמַד', 'לִמְדִי', 'לִמְדוּ'],
};
const key = (s: string) => stripNikud(s);

describe('conjugation exercises', () => {
  it('form choice: correct answer present, options distinct in writing', () => {
    for (let seed = 0; seed < 40; seed++) {
      const ex = formChoiceExercise(lamad, seed);
      expect(ex.answer).toBeGreaterThanOrEqual(0);
      expect(new Set(ex.options.map(key)).size).toBe(ex.options.length);
      expect(ex.options).toHaveLength(4);
    }
  });
  it('identify: forms that look the same are one option (future ты (м.) = она)', () => {
    for (let seed = 0; seed < 40; seed++) {
      const ex = identifyExercise(lamad, seed);
      expect(ex.options[ex.answer]).toBeTruthy();
      expect(new Set(ex.options).size).toBe(4);
      if (ex.prompt.includes('תִּלְמַד')) expect(ex.options[ex.answer]).toContain('/');
    }
  });
  it('binyan: the right binyan is among four options', () => {
    const ex = binyanExercise(lamad, 3);
    expect(ex.options[ex.answer]).toContain('פָּעַל');
    expect(ex.options).toHaveLength(4);
  });
  it('typed form accepts the unvocalised spelling', () => {
    const ex = formGapExercise(lamad, 5, 'past');
    expect(ex.answers.some((a) => a === stripNikud(a))).toBe(true);
  });
  it('practice respects the tense filter', () => {
    const set = conjPractice([lamad], 'form', 'future', 10, 1);
    expect(set).toHaveLength(10);
    for (const ex of set) expect('prompt' in ex && ex.prompt.includes(', будущее,')).toBe(true);
  });
});
