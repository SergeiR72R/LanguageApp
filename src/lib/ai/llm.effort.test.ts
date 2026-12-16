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

  it('a live reply does not wait out a per-minute limit: the next model answers at once', async () => {
    useStore.setState((st) => ({ settings: { ...st.settings, llmProvider: 'groq', llmModel: 'openai/gpt-oss-120b', keys: { ...st.settings.keys, groq: 'k', gemini: '' } } }));
    const models: string[] = [];
    vi.stubGlobal('fetch', async (_u: string, init: { body: string }) => {
      const b = JSON.parse(init.body);
      models.push(b.model);
      if (b.model === 'openai/gpt-oss-120b') return new Response('rate limit', { status: 429, headers: { 'retry-after': '20' } });
      return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), { status: 200 });
    });
    const t0 = Date.now();
    expect(await chat([{ role: 'user', content: 'hi' }], 0.8, 25_000)).toBe('ok');
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(models).toEqual(['openai/gpt-oss-120b', 'openai/gpt-oss-20b']);
  });

  it('a live reply gives up on a hanging model after its short timeout', async () => {
    vi.useFakeTimers();
    useStore.setState((st) => ({ settings: { ...st.settings, llmProvider: 'groq', llmModel: 'openai/gpt-oss-120b', keys: { ...st.settings.keys, groq: 'k', gemini: '' } } }));
    const models: string[] = [];
    vi.stubGlobal('fetch', (_u: string, init: { body: string; signal: AbortSignal }) => {
      const b = JSON.parse(init.body);
      models.push(b.model);
      if (b.model === 'openai/gpt-oss-120b')
        return new Promise((_, rej) => init.signal.addEventListener('abort', () => rej(new Error('aborted'))));
      return Promise.resolve(new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), { status: 200 }));
    });
    const p = chat([{ role: 'user', content: 'hi' }], 0.8, 25_000);
    await vi.advanceTimersByTimeAsync(25_100);
    expect(await p).toBe('ok');
    expect(models).toEqual(['openai/gpt-oss-120b', 'openai/gpt-oss-20b']);
    vi.useRealTimers();
  });
});
