import { describe, expect, it } from 'vitest';
import type { Exercise, ListeningText, MockExam, PlacementItem, ReadingText, RektionItem, Task, Unit, UnitMore, VocabItem } from '../types';

// Hebrew course (A1–B1): same structure as the German one; "de" fields hold Hebrew.
const unitMods = import.meta.glob<{ unit: Unit }>('./{a1,a2,b1}/u*.ts', { eager: true });
const wordMods = import.meta.glob<{ words: VocabItem[] }>('./{a1,a2,b1}/words/u*.ts', { eager: true });
const moreMods = import.meta.glob<{ more: UnitMore }>('./{a1,a2,b1}/more/u*.ts', { eager: true });
const examMods = import.meta.glob<{ exam: MockExam }>('./exams/*.ts', { eager: true });
const rektionMods = import.meta.glob<{ rektion: RektionItem[] }>('./rektion/*.ts', { eager: true });
const placementMods = import.meta.glob<{ placementItems: PlacementItem[] }>('./placement.ts', { eager: true });

const units = Object.values(unitMods).map((m) => m.unit);
const HEB = /[א-ת]/;
const NIKUD = /[\u05B0-\u05BC\u05C1\u05C2\u05C7]/;
const strip = (s: string) => s.replace(/[\u0591-\u05BD\u05BF-\u05C7]/g, '');
const lemma = (v: VocabItem) => strip(v.de).replace(/\s+/g, ' ').trim();

const MIN_BANK: Record<string, number> = { a1: 15, a2: 35, b1: 55 };
const MIN_LISTEN: Record<string, number> = { a1: 30, a2: 60, b1: 100 };
const MIN_READING: Record<string, number> = { a1: 30, a2: 55, b1: 90 };
const levelOf = (where: string) => /\/(a1|a2|b1)[/-]|\b(a1|a2|b1)-/.exec(where)?.slice(1).find(Boolean) ?? 'b1';
/** Hebrew word count (maqaf-joined words count as one) */
const wc = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;

function checkExercise(ex: Exercise, where: string) {
  switch (ex.type) {
    case 'choice':
      expect(ex.options.length, where).toBeGreaterThanOrEqual(3);
      expect(ex.answer, where).toBeGreaterThanOrEqual(0);
      expect(ex.answer, where).toBeLessThan(ex.options.length);
      expect(new Set(ex.options.map(strip)).size, `${where} duplicate options`).toBe(ex.options.length);
      if (ex.audio !== undefined) expect(HEB.test(ex.audio), `${where} audio must be Hebrew`).toBe(true);
      break;
    case 'gap':
      expect(ex.prompt.split('___').length - 1, `${where} must contain exactly one ___`).toBe(1);
      expect(ex.answers.length, where).toBeGreaterThan(0);
      if (ex.audio !== undefined) expect(HEB.test(ex.audio), `${where} audio must be Hebrew`).toBe(true);
      break;
    case 'order':
      expect(ex.words.length, where).toBeGreaterThanOrEqual(4);
      break;
    case 'transform':
      expect(ex.answers.length, where).toBeGreaterThan(0);
      expect(ex.instructionRu.length, where).toBeGreaterThan(3);
      break;
    default:
      throw new Error(`${where}: unknown exercise type`);
  }
  expect(ex.explanationRu.length, `${where} explanationRu`).toBeGreaterThan(5);
}

function checkVocab(v: VocabItem, where: string, needNikud: boolean) {
  const w = `${where} ${v.de}`;
  expect(HEB.test(v.de), `${w}: de must be Hebrew`).toBe(true);
  expect(v.article, `${w}: no German articles in Hebrew`).toBeUndefined();
  if (v.pos === 'noun') expect(['m', 'f'], `${w}: noun needs gender`).toContain(v.gender);
  expect(v.ru.length, w).toBeGreaterThan(0);
  expect(HEB.test(v.example), `${w}: example must be Hebrew`).toBe(true);
  expect(v.exampleRu.length, w).toBeGreaterThan(2);
  expect(v.pronRu, `${w}: pronRu (Cyrillic transliteration) required`).toBeTruthy();
  expect(/[А-ЯЁ]{1,}/.test(v.pronRu!), `${w}: pronRu must mark the stress in CAPITALS`).toBe(true);
  if (needNikud) expect(NIKUD.test(v.de), `${w}: A1/A2 words need nikud`).toBe(true);
}

function checkTask(t: Task, where: string) {
  expect(t.instructionDe.length, where).toBeGreaterThan(5);
  expect(t.instructionRu.length, where).toBeGreaterThan(5);
  expect(t.items.length, where).toBeGreaterThan(0);
  for (const [i, it] of t.items.entries()) {
    const w = `${where} item ${i}`;
    if (it.kind === 'mc') {
      expect(it.options.length, w).toBeGreaterThanOrEqual(3);
      expect(it.answer, w).toBeGreaterThanOrEqual(0);
      expect(it.answer, w).toBeLessThan(it.options.length);
    } else if (it.kind === 'tf') {
      expect(typeof it.answer, w).toBe('boolean');
    } else if (it.kind === 'match') {
      expect(t.options?.length, `${w}: match needs Task.options`).toBeGreaterThan(1);
      if (it.answer === -1) expect(t.allowNone, `${w}: -1 needs allowNone`).toBe(true);
      else expect(it.answer, w).toBeLessThan(t.options!.length);
    } else throw new Error(`${w}: unknown kind`);
  }
}

function checkReading(r: ReadingText, where: string) {
  expect(r.texts.length, where).toBeGreaterThan(0);
  const words = r.texts.reduce((a, t) => a + wc(t.body), 0);
  expect(words, `${where} too short`).toBeGreaterThan(MIN_READING[levelOf(where)]);
  r.tasks.forEach((t, i) => checkTask(t, `${where} task ${i}`));
}

function checkListening(l: ListeningText, where: string) {
  expect(wc(l.text), `${where} too short`).toBeGreaterThan(20);
  expect(HEB.test(l.text), `${where} must be Hebrew`).toBe(true);
  if (l.kind !== 'monolog') {
    for (const line of l.text.split('\n').filter((x) => x.trim())) {
      expect(/^[ABCD]: /.test(line), `${where} line must start with "A: ".."D: ": ${line.slice(0, 40)}`).toBe(true);
    }
  }
  expect([1, 2]).toContain(l.playCount);
  l.tasks.forEach((t, i) => checkTask(t, `${where} task ${i}`));
}

describe('Hebrew units', () => {
  for (const [path, mod] of Object.entries(unitMods)) {
    describe(path, () => {
      const u = mod.unit;
      const lvl = path.split('/')[1];
      it('has consistent id/level', () => {
        expect(u, 'module must export const unit').toBeDefined();
        expect(u.level.toLowerCase()).toBe(lvl);
        expect(u.id).toBe(`${lvl}-${String(u.order).padStart(2, '0')}`);
        expect(path.endsWith(`/u${String(u.order).padStart(2, '0')}.ts`)).toBe(true);
        expect(HEB.test(u.title), `${u.id}: title in Hebrew`).toBe(true);
      });
      it('has grammar', () => {
        expect(u.grammar.explanationRu.length).toBeGreaterThan(300);
        expect(u.grammar.examples.length).toBeGreaterThanOrEqual(4);
        for (const e of u.grammar.examples) expect(HEB.test(e.de), `${u.id} example ${e.de}`).toBe(true);
        expect(u.grammar.exercises.length).toBeGreaterThanOrEqual(10);
        u.grammar.exercises.forEach((ex, i) => checkExercise(ex, `${u.id} ex ${i}`));
      });
      it('has 20 vocab items', () => {
        expect(u.vocab.length).toBe(20);
        u.vocab.forEach((v) => checkVocab(v, u.id, lvl !== 'b1'));
        expect(new Set(u.vocab.map(lemma)).size, `${u.id} duplicate vocab`).toBe(20);
      });
      it('has listening', () => {
        expect(wc(u.listening.text)).toBeGreaterThan(MIN_LISTEN[lvl]);
        expect(HEB.test(u.listening.text)).toBe(true);
        expect(u.listening.questions.length).toBe(5);
        for (const q of u.listening.questions) expect(q.answer).toBeLessThan(q.options.length);
        if (u.listening.kind === 'dialog') {
          for (const line of u.listening.text.split('\n').filter((l) => l.trim())) {
            expect(/^[AB]: /.test(line), `${u.id} dialog line: ${line.slice(0, 30)}`).toBe(true);
          }
        }
      });
      it('has writing and speaking', () => {
        if (!u.steps || u.steps.includes('writing')) {
          expect(u.writing.points.length).toBeGreaterThanOrEqual(3);
          expect(u.writing.minWords).toBeGreaterThan(lvl === 'a1' ? 10 : lvl === 'a2' ? 30 : 50);
        }
        expect(u.speaking.readAloud.length).toBeGreaterThanOrEqual(3);
        for (const r of u.speaking.readAloud) expect(HEB.test(r), `${u.id} readAloud ${r}`).toBe(true);
        if (u.speaking.aiRole.trim()) {
          expect(u.speaking.tasksRu.length).toBeGreaterThanOrEqual(3);
          expect(HEB.test(u.speaking.opener), `${u.id} opener must be Hebrew`).toBe(true);
        }
      });
      if (u.steps?.includes('phonics') || u.phonics) {
        it('has a letters & sounds lesson', () => {
          expect(u.steps).toContain('phonics');
          expect(u.phonics!.groups.length).toBeGreaterThan(0);
          for (const g of u.phonics!.groups)
            for (const it of g.items) {
              expect(it.examples.length, `${u.id} ${it.grapheme}`).toBeGreaterThanOrEqual(2);
              for (const e of it.examples) expect(e.pronRu, `${u.id} ${e.de}`).toBeTruthy();
            }
        });
      }
    });
  }
});

describe('Hebrew word banks', () => {
  for (const [path, mod] of Object.entries(wordMods)) {
    it(path, () => {
      const lvl = path.split('/')[1];
      const n = path.match(/u(\d+)\.ts$/)![1];
      expect(units.some((u) => u.id === `${lvl}-${n}`), `${path}: no matching unit`).toBe(true);
      expect(Array.isArray(mod.words), `${path} must export const words`).toBe(true);
      expect(mod.words.length, `${path} has too few words`).toBeGreaterThanOrEqual(MIN_BANK[lvl]);
      mod.words.forEach((v) => checkVocab(v, path, lvl === 'a1'));
    });
  }
  it('after de-duplication every unit keeps enough words', () => {
    const seen = new Set<string>(units.flatMap((u) => u.vocab.map(lemma)));
    const sorted = [...units].sort((a, b) => a.id.localeCompare(b.id));
    for (const u of sorted) {
      const path = `./${u.level.toLowerCase()}/words/u${String(u.order).padStart(2, '0')}.ts`;
      const list = wordMods[path]?.words;
      if (!list) continue;
      let kept = 0;
      for (const v of list) {
        const k = lemma(v);
        if (seen.has(k)) continue;
        seen.add(k);
        kept++;
      }
      expect(kept, `${path}: too many duplicates of other units' words`).toBeGreaterThanOrEqual(Math.floor(MIN_BANK[u.level.toLowerCase()] * 0.9));
    }
  });
});

describe('Hebrew extra practice', () => {
  for (const [path, mod] of Object.entries(moreMods)) {
    it(path, () => {
      const m = mod.more;
      expect(m, `${path} must export const more`).toBeDefined();
      const unit = units.find((u) => `./${u.level.toLowerCase()}/more/u${String(u.order).padStart(2, '0')}.ts` === path);
      const steps = unit?.steps;
      expect(m.exercises.length, `${path} exercises`).toBeGreaterThanOrEqual(18);
      m.exercises.forEach((ex, i) => checkExercise(ex, `${path} ex ${i}`));
      expect(m.reading.length, `${path} reading`).toBeGreaterThanOrEqual(steps && !steps.includes('reading') ? 0 : 2);
      m.reading.forEach((r, i) => {
        checkReading(r, `${path} reading ${i}`);
        r.tasks.forEach((t) => t.items.forEach((it) => expect(it.explanationRu, `${path} reading ${i}: explanationRu required`).toBeTruthy()));
      });
      expect(m.listening.length, `${path} listening`).toBeGreaterThanOrEqual(steps ? 1 : 2);
      m.listening.forEach((l, i) => checkListening(l, `${path} listening ${i}`));
    });
  }
});

describe('Hebrew mock exams', () => {
  for (const [path, mod] of Object.entries(examMods)) {
    it(path, () => {
      const e = mod.exam;
      expect(e, `${path} must export const exam`).toBeDefined();
      expect(path.endsWith(`/${e.id.replace('-exam-', '-')}.ts`), `${path}: id ${e.id} must match file name`).toBe(true);
      expect(e.lesen.parts.length).toBeGreaterThanOrEqual(3);
      e.lesen.parts.forEach((p, i) => checkReading(p, `${path} reading ${i}`));
      expect(e.hoeren.parts.length).toBeGreaterThanOrEqual(3);
      e.hoeren.parts.forEach((p, i) => {
        expect(p.segments.length).toBeGreaterThan(0);
        p.segments.forEach((s, k) => checkListening(s, `${path} listening ${i}.${k}`));
      });
      expect(e.schreiben.tasks.reduce((a, t) => a + t.maxPoints, 0), `${path} writing points`).toBe(100);
      expect(e.sprechen.tasks.reduce((a, t) => a + t.maxPoints, 0), `${path} speaking points`).toBe(100);
      for (const t of e.sprechen.tasks) expect(HEB.test(t.opener), `${path} speaking opener in Hebrew`).toBe(true);
    });
  }
});

describe('Hebrew verbs with prepositions', () => {
  for (const [path, mod] of Object.entries(rektionMods)) {
    it(path, () => {
      expect(Array.isArray(mod.rektion), `${path} must export const rektion`).toBe(true);
      expect(mod.rektion.length).toBeGreaterThanOrEqual(25);
      for (const r of mod.rektion) {
        const w = `${path} ${r.verb}`;
        expect(HEB.test(r.verb), w).toBe(true);
        expect(r.prep && HEB.test(r.prep), `${w}: prep`).toBe(true);
        expect(r.case, `${w}: no case in Hebrew`).toBeUndefined();
        expect(r.gap.split('___').length - 1, `${w}: gap needs exactly one ___`).toBe(1);
        expect(HEB.test(r.gapAnswer), `${w}: gapAnswer`).toBe(true);
        // the example is the gap sentence with the answer filled in
        const filled = strip(r.gap.replace('___', r.gapAnswer)).replace(/\s*\([^)]*\)\s*/g, ' ').replace(/[\s.,!?]+/g, ' ').trim();
        expect(filled, `${w}: example must equal gap with the answer filled in`).toBe(strip(r.example).replace(/[\s.,!?]+/g, ' ').trim());
      }
    });
  }
});

describe('Hebrew placement test', () => {
  const items = Object.values(placementMods)[0]?.placementItems ?? [];
  it('is well-formed', () => {
    if (!Object.keys(placementMods).length) return;
    expect(items.length).toBeGreaterThanOrEqual(30);
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
    for (const it of items) {
      expect(it.answer, it.id).toBeLessThan(it.options.length);
      if (it.skill === 'listening') expect(it.audio, it.id).toBeTruthy();
      if (it.skill === 'reading') expect(it.context, it.id).toBeTruthy();
    }
    for (const band of ['A1', 'A2', 'B1'] as const) expect(items.filter((i) => i.band === band).length, band).toBeGreaterThanOrEqual(10);
  });
});

describe('Hebrew completeness', () => {
  it('every unit has a word bank and extra practice; 2 exams per level', () => {
    for (const u of units) {
      const n = String(u.order).padStart(2, '0');
      const lvl = u.level.toLowerCase();
      expect(wordMods[`./${lvl}/words/u${n}.ts`], `${u.id} word bank`).toBeDefined();
      expect(moreMods[`./${lvl}/more/u${n}.ts`], `${u.id} extra practice`).toBeDefined();
    }
    for (const lvl of ['a1', 'a2', 'b1']) {
      if (!units.some((u) => u.level.toLowerCase() === lvl)) continue;
      expect(Object.keys(examMods).filter((p) => p.includes(`/${lvl}-`)).length, `${lvl} exams`).toBe(2);
    }
  });
});
