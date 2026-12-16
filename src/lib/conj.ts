import type { Binyan, ChoiceExercise, Exercise, GapExercise, Level } from '../content/types';
import { conjugations, levels, getUnit, type ConjEntry } from '../content';
import { shuffle } from './grading';
import { stripNikud } from './lang';
import { today } from './date';
import { currentUnitId, type AppState } from './store';

export const BINYANIM: Binyan[] = ['paal', 'nifal', 'piel', 'pual', 'hifil', 'hufal', 'hitpael'];

export const BINYAN_HE: Record<Binyan, string> = {
  paal: 'פָּעַל',
  nifal: 'נִפְעַל',
  piel: 'פִּיעֵל',
  pual: 'פּוּעַל',
  hifil: 'הִפְעִיל',
  hufal: 'הוּפְעַל',
  hitpael: 'הִתְפַּעֵל',
};

export const BINYAN_RU: Record<Binyan, string> = {
  paal: 'паа́ль',
  nifal: 'нифъа́ль',
  piel: 'пиэ́ль',
  pual: 'пуа́ль',
  hifil: 'hифъи́ль',
  hufal: 'hуфъа́ль',
  hitpael: 'hитпаэ́ль',
};

/** What the pattern looks like and what it usually means. */
export const BINYAN_HINT: Record<Binyan, string> = {
  paal: 'базовый биньян; настоящее כּוֹתֵב, прошедшее כָּתַב, будущее יִכְתּוֹב',
  nifal: 'часто пассив или «само собой»; настоящее и прошедшее начинаются с נִ־: נִכְנָס, נִכְנַס, будущее יִיכָּנֵס',
  piel: 'активный, часто «интенсивный»; удвоенная средняя буква: מְדַבֵּר, דִּיבֵּר, יְדַבֵּר',
  pual: 'пассив от пиэля (без повелительного): מְסוּדָּר, סוּדַּר',
  hifil: 'часто «заставить / сделать»; настоящее מַ־…ִי־: מַזְמִין, прошедшее הִזְמִין, будущее יַזְמִין',
  hufal: 'пассив от hифъиля (без повелительного): מוּזְמָן, הוּזְמַן',
  hitpael: 'часто возвратный или взаимный («-ся»): מִתְלַבֵּשׁ, הִתְלַבֵּשׁ, יִתְלַבֵּשׁ',
};

/** Russian first: the line then stays left-to-right in a Russian sentence. */
export const binyanLabel = (b: Binyan) => `${BINYAN_RU[b]} · ${BINYAN_HE[b]}`;

export type Tense = 'present' | 'past' | 'future' | 'imperative';
export const TENSES: Tense[] = ['present', 'past', 'future', 'imperative'];
export const TENSE_RU: Record<Tense, string> = { present: 'настоящее', past: 'прошедшее', future: 'будущее', imperative: 'повелительное' };
export const TENSE_HE: Record<Tense, string> = { present: 'הוֹוֶה', past: 'עָבָר', future: 'עָתִיד', imperative: 'צִיוּוּי' };

/** Who each form is for, in the order of the data. */
export const PERSONS: Record<Tense, { he: string; ru: string }[]> = {
  present: [
    { he: 'אֲנִי / אַתָּה / הוּא', ru: 'м. р., ед. ч.' },
    { he: 'אֲנִי / אַתְּ / הִיא', ru: 'ж. р., ед. ч.' },
    { he: 'אֲנַחְנוּ / אַתֶּם / הֵם', ru: 'м. р., мн. ч.' },
    { he: 'אֲנַחְנוּ / אַתֶּן / הֵן', ru: 'ж. р., мн. ч.' },
  ],
  past: [
    { he: 'אֲנִי', ru: 'я' },
    { he: 'אַתָּה', ru: 'ты (м.)' },
    { he: 'אַתְּ', ru: 'ты (ж.)' },
    { he: 'הוּא', ru: 'он' },
    { he: 'הִיא', ru: 'она' },
    { he: 'אֲנַחְנוּ', ru: 'мы' },
    { he: 'אַתֶּם', ru: 'вы (м.)' },
    { he: 'אַתֶּן', ru: 'вы (ж.)' },
    { he: 'הֵם / הֵן', ru: 'они' },
  ],
  future: [
    { he: 'אֲנִי', ru: 'я' },
    { he: 'אַתָּה', ru: 'ты (м.)' },
    { he: 'אַתְּ', ru: 'ты (ж.)' },
    { he: 'הוּא', ru: 'он' },
    { he: 'הִיא', ru: 'она' },
    { he: 'אֲנַחְנוּ', ru: 'мы' },
    { he: 'אַתֶּם / אַתֶּן', ru: 'вы' },
    { he: 'הֵם / הֵן', ru: 'они' },
  ],
  imperative: [
    { he: 'אַתָּה', ru: 'ты (м.)' },
    { he: 'אַתְּ', ru: 'ты (ж.)' },
    { he: 'אַתֶּם / אַתֶּן', ru: 'вы' },
  ],
};

export const formsOf = (c: ConjEntry, t: Tense): string[] => (t === 'imperative' ? (c.imperative ?? []) : c[t]);

interface Slot {
  tense: Tense;
  i: number;
  form: string;
}
const key = (s: string) => stripNikud(s).trim();
const iso = (x: string) => `⁨${x}⁩`;

function slots(c: ConjEntry, tenses: Tense[] = TENSES): Slot[] {
  return tenses.flatMap((tense) => formsOf(c, tense).map((form, i) => ({ tense, i, form })));
}

/** "прошедшее · мы" for one slot */
const slotRu = (s: Pick<Slot, 'tense' | 'i'>) => `${TENSE_RU[s.tense]} · ${PERSONS[s.tense][s.i].ru}`;

/** Forms that look the same (future «ты (м.)» = «она») are one answer: all their labels. */
function groups(c: ConjEntry): { form: string; labels: string[] }[] {
  const out = new Map<string, { form: string; labels: string[] }>();
  for (const s of slots(c)) {
    const k = key(s.form);
    const g = out.get(k) ?? out.set(k, { form: s.form, labels: [] }).get(k)!;
    g.labels.push(slotRu(s));
  }
  return [...out.values()];
}

function pick<T>(list: T[], seed: number): T {
  return list[Math.abs(seed) % list.length];
}

/** Which binyan? */
export function binyanExercise(c: ConjEntry, seed = 0): ChoiceExercise {
  // a verb mixing two binyanim would teach a wrong pattern
  if (c.mixed) return identifyExercise(c, seed);
  const common: Binyan[] = ['paal', 'piel', 'hifil', 'hitpael', 'nifal'];
  const others = shuffle(
    (common.includes(c.binyan) ? common : BINYANIM).filter((b) => b !== c.binyan),
    seed,
  ).slice(0, 3);
  const options = shuffle([c.binyan, ...others], seed + 1).map(binyanLabel);
  return {
    type: 'choice',
    prompt: `К какому биньяну относится «${iso(c.inf)}» (${c.ru})?`,
    options,
    answer: options.indexOf(binyanLabel(c.binyan)),
    explanationRu: `${binyanLabel(c.binyan)}, корень ${iso(c.root)}: ${iso(c.present[0])} — ${iso(c.past[3])} — ${iso(c.future[3])}. ${BINYAN_HINT[c.binyan]}.`,
  };
}

/** Which tense and person is this form? */
export function identifyExercise(c: ConjEntry, seed = 0): ChoiceExercise {
  const g = groups(c);
  // the present m.sg form serves three persons: not a good question
  const askable = g.filter((x) => !(x.labels.length === 1 && x.labels[0].startsWith('настоящее · м. р., ед')) || g.length < 4);
  const target = pick(askable, seed);
  const others = shuffle(g.filter((x) => x !== target), seed + 3).slice(0, 3);
  const label = (x: { labels: string[] }) => x.labels.join(' / ');
  const options = shuffle([target, ...others], seed + 5).map(label);
  return {
    type: 'choice',
    prompt: `Какое время и лицо: «${iso(target.form)}» (глагол ${iso(c.inf)})?`,
    options,
    answer: options.indexOf(label(target)),
    explanationRu: `${label(target)}: ${iso(target.form)}. Биньян ${binyanLabel(c.binyan)}.`,
  };
}

function targetSlot(c: ConjEntry, seed: number, tense?: Tense): Slot {
  const all = slots(c, tense ? [tense] : TENSES.filter((t) => formsOf(c, t).length));
  return pick(all.length ? all : slots(c), seed);
}

const formPrompt = (c: ConjEntry, s: Slot) =>
  `Глагол ${iso(c.inf)}, ${TENSE_RU[s.tense]}, «${iso(PERSONS[s.tense][s.i].he)}» (${PERSONS[s.tense][s.i].ru}): ___`;

/** Put the verb into a form: choose among the verb's own other forms. */
export function formChoiceExercise(c: ConjEntry, seed = 0, tense?: Tense): ChoiceExercise {
  const s = targetSlot(c, seed, tense);
  const same = key(s.form);
  const pool = slots(c).filter((x) => key(x.form) !== same);
  // first the same tense (other persons), then the same person in other tenses
  const near = shuffle(pool.filter((x) => x.tense === s.tense), seed + 7);
  const far = shuffle(pool.filter((x) => x.tense !== s.tense), seed + 11);
  const picked: string[] = [];
  for (const x of [...near.slice(0, 2), ...far, ...near.slice(2)]) {
    if (picked.length >= 3) break;
    if (!picked.some((p) => key(p) === key(x.form))) picked.push(x.form);
  }
  const options = shuffle([s.form, ...picked], seed + 13);
  return {
    type: 'choice',
    prompt: formPrompt(c, s),
    options,
    answer: options.indexOf(s.form),
    explanationRu: `${slotRu(s)}: ${iso(PERSONS[s.tense][s.i].he + ' ' + s.form)} (${binyanLabel(c.binyan)}).${c.noteRu ? ` ${c.noteRu}` : ''}`,
  };
}

/** The same, typed from memory (nikud not required). */
export function formGapExercise(c: ConjEntry, seed = 0, tense?: Tense): GapExercise {
  const s = targetSlot(c, seed, tense);
  return {
    type: 'gap',
    prompt: formPrompt(c, s),
    answers: [s.form, key(s.form)],
    hintRu: 'Напишите форму на иврите, огласовки не обязательны',
    explanationRu: `${slotRu(s)}: ${iso(PERSONS[s.tense][s.i].he + ' ' + s.form)} (${binyanLabel(c.binyan)}).${c.noteRu ? ` ${c.noteRu}` : ''}`,
  };
}

/** Review: the task gets harder as the verb is repeated. */
export function conjReviewExercise(c: ConjEntry, reps: number, seed = 0): Exercise {
  const kind = reps % 4;
  if (reps < 2) return kind === 0 ? formChoiceExercise(c, seed) : identifyExercise(c, seed);
  return kind === 1 ? identifyExercise(c, seed) : kind === 3 ? binyanExercise(c, seed) : formGapExercise(c, seed);
}

/** After learning new verbs: binyan + one form + one identification each. */
export function conjIntroQuiz(list: ConjEntry[]): Exercise[] {
  return list.flatMap((c, k) => [binyanExercise(c, k), formChoiceExercise(c, k * 5 + 1), identifyExercise(c, k * 3 + 2)]);
}

export type PracticeMode = 'mix' | 'binyan' | 'identify' | 'form' | 'type';

/** Free practice: `n` tasks over the given verbs, optionally one tense only. */
export function conjPractice(list: ConjEntry[], mode: PracticeMode, tense: Tense | 'all', n = 15, seed = Date.now() % 100000): Exercise[] {
  const verbs = list.filter((c) => tense === 'all' || formsOf(c, tense).length);
  if (!verbs.length) return [];
  const t = tense === 'all' ? undefined : tense;
  const out: Exercise[] = [];
  const order = shuffle(verbs, seed);
  for (let k = 0; k < n; k++) {
    const c = order[k % order.length];
    const m = mode === 'mix' ? (['form', 'identify', 'form', 'binyan', 'type'] as const)[k % 5] : mode;
    const sd = seed + k * 7;
    out.push(
      m === 'binyan'
        ? binyanExercise(c, sd)
        : m === 'identify'
          ? identifyExercise(c, sd)
          : m === 'type'
            ? formGapExercise(c, sd, t)
            : formChoiceExercise(c, sd, t),
    );
  }
  return out;
}

/** Verbs up to the learner's level (all levels if no unit is started). */
export function conjUpToLevel(s: Pick<AppState, 'units' | 'startUnitId'>): ConjEntry[] {
  const cur = currentUnitId(s);
  const lvl: Level = (cur ? getUnit(cur)?.level : undefined) ?? levels[levels.length - 1];
  const max = levels.indexOf(lvl);
  return conjugations.filter((c) => levels.indexOf(c.level) <= max);
}

/** Verbs not yet in review, up to the learner's level. */
export function conjQueue(s: Pick<AppState, 'cards' | 'units' | 'startUnitId'>, limit = Infinity): ConjEntry[] {
  return conjUpToLevel(s)
    .filter((c) => !s.cards[c.id])
    .slice(0, limit);
}

export function conjLeftToday(s: AppState): number {
  return Math.max(0, s.settings.newVerbsPerDay - (s.activity[today()]?.newVerbs ?? 0));
}
