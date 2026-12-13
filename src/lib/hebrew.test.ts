import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkAnswer, normalize } from './grading';
import { setLangForTests, stripNikud } from './lang';

afterEach(() => setLangForTests(null));

describe('Hebrew support', () => {
  it('grades Hebrew answers without nikud, German unchanged', () => {
    expect(checkAnswer('לכתוב', ['לִכְתּוֹב'])).toBe('correct');
    expect(checkAnswer('בית ספר', ['בֵּית־סֵפֶר'])).toBe('correct');
    expect(checkAnswer('לכתב', ['לִכְתּוֹב'])).toBe('almost');
    expect(checkAnswer('שלומ', ['שָׁלוֹם'])).toBe('almost');
    expect(checkAnswer('כתבתי', ['כתבו'])).toBe('wrong');
    expect(normalize('Ich heiße Anna.')).toBe('ich heiße anna');
    expect(checkAnswer('Strasse', ['Straße'])).toBe('almost');
    expect(normalize('E-Mail')).toBe('e-mail');
  });

  it('strips nikud but keeps the maqaf', () => {
    expect(stripNikud('בֵּית־סֵפֶר')).toBe('בית־ספר');
  });

  it('loads the Hebrew course for a Hebrew profile', async () => {
    setLangForTests('he');
    vi.resetModules();
    const c = await import('../content');
    expect(c.levels).toEqual(['A1', 'A2', 'B1']);
    for (const u of c.allUnits) {
      expect(['A1', 'A2', 'B1']).toContain(u.level);
      expect(/[א-ת]/.test(u.title), u.id).toBe(true);
    }
    vi.resetModules();
  });

  it('checks Hebrew speech transcripts', async () => {
    setLangForTests('he');
    const { looksGerman, looksHebrew } = await import('./ai/stt');
    expect(looksHebrew('שלום, מה שלומך?')).toBe(true);
    expect(looksHebrew('Привет, как дела')).toBe(false);
    expect(looksGerman('שלום')).toBe(true); // language check follows the course
  });

  it('Hebrew verb + preposition exercises need no case', async () => {
    setLangForTests('he');
    const { rektionExercise, rektionLabel } = await import('./rektion');
    const r = {
      id: 'r:לחכות:ל',
      level: 'A1' as const,
      verb: 'לְחַכּוֹת',
      prep: 'לְ־',
      ru: 'ждать',
      example: 'אֲנִי מְחַכֶּה לָאוֹטוֹבּוּס.',
      exampleRu: 'Я жду автобус.',
      gap: 'אֲנִי מְחַכֶּה ___ (הָאוֹטוֹבּוּס).',
      gapAnswer: 'לָאוֹטוֹבּוּס',
    };
    expect(rektionLabel(r)).toBe('לְחַכּוֹת לְ־');
    const kinds = [0, 1, 2, 3].map((n) => rektionExercise(r, n));
    expect(kinds.map((k) => k.type)).toEqual(['choice', 'gap', 'transform', 'gap']);
    const choice = kinds[0];
    if (choice.type === 'choice') expect(choice.options[choice.answer]).toBe('לְ־');
    const recall = kinds[2];
    if (recall.type === 'transform') expect(checkAnswer('לחכות ל', recall.answers)).toBe('correct');
  });
});
