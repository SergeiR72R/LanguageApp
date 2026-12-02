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

import { dedupeCards } from './reviewQueue';
import type { Card, Mistake } from './store';

const srs = { due: '2026-12-01', interval: 1, ease: 2.5, reps: 1, lapses: 0 };
const card = (p: Partial<Card>) => ({ srs, added: 'd', kind: 'vocab', ...p }) as Card;
const mistake = (id: string, original: string, correction: string) => ({ id, date: 'd', source: 'writing', original, correction, category: 'Kasus', explanationRu: '' }) as Mistake;

it('the same mistake saved twice is one task in a session, graded together', () => {
  const mistakes = [mistake('a', 'mit ein kleines', 'mit einem kleinen'), mistake('b', 'ein kleines', 'mit einem kleinen.'), mistake('c', 'zehr', 'sehr')];
  const cards = [card({ id: 'm:a', kind: 'mistake', mistakeId: 'a' }), card({ id: 'm:b', kind: 'mistake', mistakeId: 'b' }), card({ id: 'm:c', kind: 'mistake', mistakeId: 'c' })];
  const r = dedupeCards(cards, mistakes);
  expect(r.cards.map((c) => c.id)).toEqual(['m:a', 'm:c']);
  expect(r.twins.get('m:a')).toEqual(['m:b']);
});

it('different tasks stay separate', () => {
  const cards = [card({ id: 'v:b1-01:0', unitId: 'b1-01', index: 0 }), card({ id: 'v:b1-01:1', unitId: 'b1-01', index: 1 }), card({ id: 'g:x', kind: 'grammar' })];
  expect(dedupeCards(cards, []).cards).toHaveLength(3);
});
