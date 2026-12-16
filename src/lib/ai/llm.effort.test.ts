import { afterEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  const mem = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  };
});
import { chat } from './llm';
import { useStore } from '../store';

describe('Gemini thinking limit', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('sends reasoning_effort and retries without it when a model rejects it', async () => {
    useStore.setState((st) => ({ settings: { ...st.settings, llmProvider: 'gemini', llmModel: 'gemini-3.8-flash', keys: { ...st.settings.keys, gemini: 'k', groq: '' } } }));
    const bodies: Record<string, unknown>[] = [];
    vi.stubGlobal('fetch', async (_u: string, init: { body: string }) => {
      const b = JSON.parse(init.body);
      bodies.push(b);
      if ('reasoning_effort' in b) return new Response('{"error":{"message":"Unknown name \\"reasoning_effort\\""}}', { status: 400 });
      return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), { status: 200 });
    });
    expect(await chat([{ role: 'user', content: 'hi' }])).toBe('ok');
    expect(bodies[0].reasoning_effort).toBe('low');
    expect(bodies[1].model).toBe('gemini-3.8-flash');
    expect('reasoning_effort' in bodies[1]).toBe(false);
  });
});
