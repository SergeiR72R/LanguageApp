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

import { useStore } from '../store';
import { voiceFor } from './tts';

const long = 'Das ist ein langer Hörtext. '.repeat(10);
const discussion = 'A: Hallo.\nB: Guten Tag.\nC: Ich finde das gut.\nD: Ich nicht.';

it('Gemini reads long texts and two-person dialogs; discussions and short phrases go to Azure, else the browser', () => {
  const s = useStore.getState().settings;
  useStore.setState({ settings: { ...s, ttsProvider: 'gemini', geminiLongOnly: true, keys: { ...s.keys, gemini: 'g', azure: '' } } });
  expect(voiceFor(long)).toBe('gemini');
  expect(voiceFor('A: Hallo.\nB: Hi.', true)).toBe('gemini');
  expect(voiceFor(discussion, true)).toBe('browser');
  expect(voiceFor('Guten Morgen!')).toBe('browser');
  useStore.setState({ settings: { ...useStore.getState().settings, keys: { ...s.keys, gemini: 'g', azure: 'a' } } });
  expect(voiceFor(discussion, true)).toBe('azure');
  expect(voiceFor('Guten Morgen!')).toBe('azure');
  expect(voiceFor(long)).toBe('gemini');
});
