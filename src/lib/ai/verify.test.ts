import { afterEach, expect, it, vi } from 'vitest';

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
import { useStore } from '../store';
import { generateExercises } from './prompts';

afterEach(() => vi.unstubAllGlobals());

it('drops AI exercises with a structurally wrong key or a key the blind solver disagrees with', async () => {
  useStore.getState().setKey('groq', 'gsk_test');
  const generated = {
    exercises: [
      { type: 'choice', prompt: 'Er ___ sich gestern beworben.', options: ['hatte', 'hat', 'hatte sich', 'hat sich'], answer: 3, explanationRu: 'x' },
      { type: 'choice', prompt: 'Sie ___ gestern angekommen.', options: ['hat', 'ist', 'wird'], answer: 0, explanationRu: 'wrong key' },
      { type: 'gap', prompt: 'Wir ___ nach Berlin gefahren.', answers: ['sind'], explanationRu: 'ok' },
    ],
  };
  const calls: string[] = [];
  vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
    const body = JSON.parse(init.body);
    const sys: string = body.messages[0].content;
    calls.push(sys.includes('Löse die Aufgaben') ? 'verify' : 'generate');
    const content = sys.includes('Löse die Aufgaben')
      ? JSON.stringify({ results: [{ i: 0, answer: 1 }, { i: 1, answer: 'sind' }] }) // after structural filter: [choice "Sie ___", gap]
      : JSON.stringify(generated);
    return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
  });
  const out = await generateExercises({ level: 'B1', topic: 'Perfekt', count: 8 });
  expect(calls).toEqual(['generate', 'verify']);
  expect(out).toHaveLength(1);
  expect(out[0].type).toBe('gap');
});

it('word order: keeps the exercise only if its key is a correct order and accepts the other correct orders', async () => {
  useStore.getState().setKey('groq', 'gsk_test');
  const generated = {
    exercises: [
      // key with inversion, written in lower case without punctuation — as the model did
      { type: 'order', words: ['im', 'ersten', 'Stock', 'wohne', 'ich'], translationRu: 'Я живу на первом этаже.', explanationRu: 'Ich wohne im ersten Stock.' },
      // a key that is not a correct sentence at all
      { type: 'order', words: ['wohne', 'ich', 'Stock', 'im', 'ersten'], translationRu: 'Я живу на первом этаже.', explanationRu: 'x' },
    ],
  };
  vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
    const sys: string = JSON.parse(init.body).messages[0].content;
    const orders = ['Ich wohne im ersten Stock.', 'Im ersten Stock wohne ich.'];
    const content = sys.includes('Löse die Aufgaben') ? JSON.stringify({ results: [{ i: 0, orders }, { i: 1, orders }] }) : JSON.stringify(generated);
    return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
  });
  const out = await generateExercises({ level: 'A2', topic: 'Wortstellung', count: 8 });
  expect(out).toHaveLength(1);
  const ex = out[0];
  if (ex.type !== 'order') throw new Error('order expected');
  expect(ex.words[0]).toBe('Im');
  expect(ex.words[4]).toBe('ich.');
  expect(ex.alternatives).toEqual(['Ich wohne im ersten Stock.']);
});

it('transform: drops "correct the error" tasks without an error and keys the solver disagrees with', async () => {
  useStore.getState().setKey('groq', 'gsk_test');
  const generated = {
    exercises: [
      { type: 'transform', instructionRu: 'Исправьте род существительного и артикль.', prompt: 'ein großer Tisch', answers: ['eine große Tafel.'], explanationRu: 'x' },
      { type: 'transform', instructionRu: 'Исправьте артикль.', prompt: 'ein großes Tisch', answers: ['ein großer Tisch'], explanationRu: 'der Tisch' },
      { type: 'transform', instructionRu: 'Переделайте в пассив.', prompt: 'Man baut das Haus.', answers: ['Das Haus baut.'], explanationRu: 'wrong key' },
    ],
  };
  vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
    const sys: string = JSON.parse(init.body).messages[0].content;
    const content = sys.includes('Löse die Aufgaben')
      ? JSON.stringify({ results: [{ i: 0, valid: false }, { i: 1, valid: true, answer: 'ein großer Tisch' }, { i: 2, valid: true, answer: 'Das Haus wird gebaut.' }] })
      : JSON.stringify(generated);
    return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
  });
  const out = await generateExercises({ level: 'A2', topic: 'Adjektive', count: 8 });
  expect(out).toHaveLength(1);
  expect(out[0].type === 'transform' && out[0].prompt).toBe('ein großes Tisch');
});
