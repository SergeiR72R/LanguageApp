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

import { chat, REQUEST_TIMEOUT_MS } from './llm';
import { useStore } from '../store';

afterEach(() => vi.useRealTimers());

it('a model that never answers is given up after the time limit and the next model answers', async () => {
  vi.useFakeTimers();
  const s = useStore.getState();
  s.updateSettings({ llmProvider: 'gemini', llmModel: 'gemini-2.5-flash' });
  s.setKey('gemini', 'k');
  const seen: string[] = [];
  vi.stubGlobal('fetch', (_url: string, init: RequestInit) => {
    const model = JSON.parse(String(init.body)).model as string;
    seen.push(model);
    if (model === 'gemini-2.5-flash')
      return new Promise((_, reject) => init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))));
    return Promise.resolve(new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), { status: 200 }));
  });
  const p = chat([{ role: 'user', content: 'hi' }]);
  await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS + 10);
  await expect(p).resolves.toBe('ok');
  expect(seen).toEqual(['gemini-2.5-flash', 'gemini-3.8-flash']);
  vi.unstubAllGlobals();
});
