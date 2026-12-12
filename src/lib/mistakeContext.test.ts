import { expect, it, vi } from 'vitest';

vi.hoisted(() => {
  const mem = new Map<string, string>();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
    clear: () => mem.clear(),
    key: () => null,
    length: 0,
  };
});

import { correctedSentence, mistakeContext, sentenceAround } from './mistakeContext';
import { isReviewableMistake, type Mistake } from './store';

const text = 'Liebe Anna,\n\nSie hat zwei Katzen. Am erster Stock wohne die Familie mit ein kleines Kind. Ich lade dich ein.';

it('finds the learner sentence around a mistake', () => {
  const c = sentenceAround(text, 'ein kleines')!;
  expect(c.before).toBe('Am erster Stock wohne die Familie mit ');
  expect(c.after).toBe(' Kind.');
  expect(correctedSentence(c, 'einem kleinen')).toBe('Am erster Stock wohne die Familie mit einem kleinen Kind.');
});

it('old mistakes without stored context find it in the saved texts', () => {
  const m = { id: '1', date: 'd', source: 'writing', original: 'Am erster Stock wohne', correction: 'Im ersten Stock wohnt', category: 'Kasus', explanationRu: '', unitId: 'b1-02' } as Mistake;
  expect(mistakeContext(m, [{ id: 'w', date: 'd', unitId: 'b1-02', task: 't', text }])?.after).toBe(' die Familie mit ein kleines Kind.');
});

it('fragments glued across two sentences are not drilled', () => {
  expect(isReviewableMistake({ source: 'writing', category: 'Wortstellung', original: 'Am ersten Stock wohne', correction: 'darf. Im ersten Stock wohnt' })).toBe(false);
});

it('self-check: a reversed correction that contradicts the corrected text is recognised', async () => {
  const { contradictsCorrection } = await import('./mistakeContext');
  const text = 'Meine Frau hat die neue Arbeit gefunden, deshalb kann sie nicht meint Tochter aus die Kindergarten abholen.';
  const writings = [{ id: 'w', date: 'd', task: 't', text, feedback: { correctedText: 'Meine Frau hat eine neue Arbeit gefunden, deshalb kann sie meine Tochter nicht aus dem Kindergarten abholen.' } }];
  const m = (original: string, correction: string) => ({ id: 'x', date: 'd', source: 'writing', original, correction, category: 'Kasus', explanationRu: '' }) as Mistake;
  expect(contradictsCorrection(m('kann', 'bin'), writings)).toBe(true);
  expect(contradictsCorrection(m('aus die Kindergarten', 'aus dem Kindergarten'), writings)).toBe(false);
});

it('a mistake card counts the own sentence with just the highlighted fix; capital letters matter, dashes do not', async () => {
  const { checkMistakeAnswer } = await import('./mistakeContext');
  const own = 'Mein Homeoffice hat viele forteilen für die Firma, zum Beispiel – ich kann früher arbeiten anfangen and mehr Überstunden machen.';
  const full = 'Mein Homeoffice hat viele Vorteile für die Firma, zum Beispiel – ich kann früher mit der Arbeit beginnen und mehr Überstunden machen.';
  const typed = 'Mein Homeoffice hat viele forteilen für die Firma, zum Beispiel - ich kann früher arbeiten anfangen and mehr Überstunden machen.';
  expect(checkMistakeAnswer(typed, 'Beispiel –', own, full)).toBe('correct');
  expect(checkMistakeAnswer('Beispiel', 'Beispiel –', own, full)).toBe('correct');
  expect(checkMistakeAnswer('beispiel', 'Beispiel –', own, full)).not.toBe('correct');
  expect(checkMistakeAnswer(typed.replace('Beispiel', 'beispiel'), 'Beispiel –', own, full)).not.toBe('correct');
  expect(checkMistakeAnswer('mit einem kleinen Kind', 'einem kleinen', 'Am erster Stock wohne die Familie mit einem kleinen Kind.', '')).toBe('correct');
});
