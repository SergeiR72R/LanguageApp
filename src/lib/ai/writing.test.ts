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
import { checkWriting } from './prompts';

afterEach(() => vi.unstubAllGlobals());
const reply = (content: unknown) => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(content) } }] }), { status: 200 });

it('lists every correction even when the model describes only a few', async () => {
  const s = useStore.getState().settings;
  useStore.setState({ settings: { ...s, llmProvider: 'groq', keys: { ...s.keys, groq: 'g' } } });
  const text = 'Ich habe letze Woche nac die neue Wohnung umgezogen. Die wohnung ist zehr groß. Mit freundliche Grüße';
  const calls: string[] = [];
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const body = String(init.body);
    calls.push(body);
    if (calls.length === 1)
      return reply({
        score: 55,
        correctedText: 'Ich bin letzte Woche in die neue Wohnung umgezogen. Die Wohnung ist sehr groß. Mit freundlichen Grüßen',
        errors: [
          { original: 'letze', correction: 'letzte', category: 'Rechtschreibung', explanationRu: 'буква t' },
          { original: 'zehr', correction: 'sehr', category: 'Rechtschreibung', explanationRu: 'sehr' },
        ],
      });
    // second request: explain the rest
    const lines = JSON.parse(body).messages[1].content.split('\n') as string[];
    return reply({
      errors: lines.map((l) => {
        const [o, c] = l.replace(/^\d+\.\s*/, '').split(' → ');
        return { original: o, correction: c, category: 'Kasus', ruleRu: 'правило', explanationRu: 'объяснение' };
      }),
    });
  });
  const r = await checkWriting({ level: 'B1', task: 't', points: [], text });
  const list = r.errors.map((e) => `${e.original} → ${e.correction}`);
  expect(calls).toHaveLength(2);
  expect(list.some((x) => x.includes('nac') && x.includes(' in'))).toBe(true);
  expect(list.some((x) => x.includes('wohnung') && x.includes('Wohnung'))).toBe(true);
  expect(list.some((x) => x.includes('freundliche Grüße') && x.includes('freundlichen Grüßen'))).toBe(true);
  expect(r.errors.length).toBeGreaterThanOrEqual(5);
  // in the order of the text
  expect(r.errors.findIndex((e) => e.original.includes('zehr'))).toBeLessThan(r.errors.findIndex((e) => e.original.includes('freundliche')));
});
