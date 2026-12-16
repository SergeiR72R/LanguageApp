import type { ChoiceExercise, GapExercise, Unit, VocabItem } from '../content/types';
import { allUnits, wordBank } from '../content';
import { shuffle } from './grading';
import { isHebrew, lang } from './lang';

export const withArticle = (v: VocabItem) => (v.article ? `${v.article} ${v.de}` : v.de);

/** ru → de multiple choice; distractors from the same unit (same part of speech preferred). */
export function vocabChoice(unit: Unit, idx: number, seed = idx): ChoiceExercise {
  return vocabChoiceFrom(unit.vocab, idx, seed);
}

/** ru → de multiple choice from any word list. */
export function vocabChoiceFrom(list: VocabItem[], idx: number, seed = idx): ChoiceExercise {
  const v = list[idx];
  const pool = list.filter((x, k) => k !== idx && withArticle(x) !== withArticle(v));
  const same = pool.filter((x) => x.pos === v.pos);
  const distract = shuffle(same.length >= 3 ? same : pool, seed).slice(0, 3);
  const options = shuffle([v, ...distract], seed + 1).map(withArticle);
  return {
    type: 'choice',
    prompt: `Как ${lang().inRu}: «${v.ru}»?`,
    options,
    answer: options.indexOf(withArticle(v)),
    explanationRu: `${withArticle(v)}${v.plural ? ` (мн. ч. ${v.plural})` : ''}${v.forms ? ` — ${v.forms}` : ''}. Пример: ${v.example}`,
  };
}

const iso = (x: string) => (isHebrew() ? `\u2068${x}\u2069` : x);

/** de → ru multiple choice ("what does it mean?"): recognition, the easier direction. */
export function meaningChoiceFrom(list: VocabItem[], idx: number, seed = idx): ChoiceExercise {
  const v = list[idx];
  const pool = list.filter((x, k) => k !== idx && x.ru !== v.ru);
  const same = pool.filter((x) => x.pos === v.pos);
  const distract = shuffle(same.length >= 3 ? same : pool, seed).slice(0, 3);
  const options = shuffle([v, ...distract], seed + 1).map((x) => x.ru);
  return {
    type: 'choice',
    // Hebrew: isolate the word (and start the explanation in Russian) so the line keeps left-to-right order
    prompt: `Что значит «${iso(withArticle(v))}»?`,
    options,
    answer: options.indexOf(v.ru),
    explanationRu: `«${v.ru}» — ${iso(withArticle(v))}. Пример: ${iso(v.example)}`,
  };
}

/** ru → de, typed from memory: the hardest and most effective direction. Article optional (it is trained separately). */
export function spellWord(v: VocabItem): GapExercise {
  const first = [...v.de][0];
  return {
    type: 'gap',
    prompt: `«${v.ru}» — ___`,
    answers: v.article ? [withArticle(v), v.de] : [v.de],
    hintRu: `Напишите ${lang().inRu}; начинается на «${first}…»${v.article ? ', артикль можно не писать' : ''}`,
    explanationRu: `${withArticle(v)}. Пример: ${v.example}`,
  };
}

const GENDER_OPTS = ['мужской род (זָכָר)', 'женский род (נְקֵבָה)'];

/** Hebrew: «זָכָר / נְקֵבָה» */
export const genderLabel = (v: VocabItem) => (v.gender === 'm' ? 'м. р.' : v.gender === 'f' ? 'ж. р.' : '');

export function articleChoice(v: VocabItem): ChoiceExercise {
  if (!v.article && v.gender) {
    return {
      type: 'choice',
      prompt: `${v.de} (${v.ru}) — какого рода это слово?`,
      options: GENDER_OPTS,
      answer: v.gender === 'm' ? 0 : 1,
      explanationRu: `${v.de} — ${v.gender === 'm' ? 'мужской' : 'женский'} род${v.plural ? `, мн. ч. ${v.plural}` : ''}. ${v.example}`,
    };
  }
  const opts = ['der', 'die', 'das'];
  return {
    type: 'choice',
    prompt: `___ ${v.de} (${v.ru})`,
    options: opts,
    answer: opts.indexOf(v.article ?? 'der'),
    explanationRu: `${withArticle(v)}, мн. ч.: ${v.plural ?? '—'}. ${v.example}`,
  };
}

export function findVocab(unitId: string, index: number, bank = false): { unit: Unit; v: VocabItem } | undefined {
  const unit = allUnits.find((u) => u.id === unitId);
  const v = bank ? wordBank(unitId)[index] : unit?.vocab[index];
  return unit && v ? { unit, v } : undefined;
}

const UMLAUT: Record<string, string> = { a: 'ä', o: 'ö', u: 'ü', A: 'Ä', O: 'Ö', U: 'Ü' };

/** Umlaut the last stem vowel: Lauf → Läuf, Vertrag → Verträg, Mutter → Mütter. */
function umlautLast(word: string): string {
  const m = /(au|[aou])[^aeiouäöü]*(e[rln]?)?$/i.exec(word);
  if (!m) return word;
  const i = m.index;
  return word.slice(0, i) + (UMLAUT[word[i]] ?? word[i]) + word.slice(i + 1);
}

/** Human-readable plural: "-¨e" on "Lebenslauf" → "die Lebensläufe"; "–" → "нет мн. ч." */
export function pluralForm(v: VocabItem): string | undefined {
  const p = v.plural?.trim();
  if (!p) return undefined;
  if (isHebrew()) return p;
  if (p === '–' || p === '—' || /^(kein|нет|ohne)/i.test(p)) return 'нет мн. ч.';
  if (/nur\s*pl|только/i.test(p)) return 'только мн. ч.';
  // strip any article for the singular part
  const base = v.de.replace(/^(der|die|das)\s+/i, '');
  if (p === '-' || p === '-/-') return `die ${base}`;
  const m = /^-\s*(¨|̈|")?\s*(.*)$/.exec(p);
  if (m) {
    const stem = m[1] ? umlautLast(base) : base;
    return `die ${stem}${m[2]}`;
  }
  return p.startsWith('die ') ? p : `die ${p}`;
}
