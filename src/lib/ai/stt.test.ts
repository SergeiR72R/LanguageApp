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
import { looksGerman, transcribeWhisper } from './stt';

afterEach(() => vi.unstubAllGlobals());

it('recognises German and rejects other languages', () => {
  expect(looksGerman('Ich wohne seit drei Jahren in Köln, und es gefällt mir sehr.')).toBe(true);
  expect(looksGerman('Я живу в Кёльне уже три года.')).toBe(false);
  expect(looksGerman('Thank you.')).toBe(false);
});

it('retries with the larger model when Whisper answers in another language; prompts are always German', async () => {
  useStore.getState().setKey('groq', 'gsk_test');
  const sent: { model: string; prompt: string }[] = [];
  vi.stubGlobal('fetch', async (_url: string, init: { body: FormData }) => {
    const model = String(init.body.get('model'));
    sent.push({ model, prompt: String(init.body.get('prompt')) });
    const text = model === 'whisper-large-v3' ? 'Ich habe am Wochenende meine Eltern besucht.' : 'Я на выходных навестила родителей.';
    return new Response(JSON.stringify({ text, segments: [] }), { status: 200 });
  });
  const t = await transcribeWhisper(new Blob(['x'], { type: 'audio/webm' }), 'Разговор о выходных');
  expect(t.text).toBe('Ich habe am Wochenende meine Eltern besucht.');
  expect(sent.map((x) => x.model)).toEqual(['whisper-large-v3-turbo', 'whisper-large-v3']);
  expect(sent.every((x) => x.prompt === 'Ein Gespräch auf Deutsch.')).toBe(true);
});
