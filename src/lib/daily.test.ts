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

import { useStore, type Card } from './store';
import { buildPlan } from './daily';

const due = (n: number) =>
  Object.fromEntries(
    Array.from({ length: n }, (_, i) => [`v:b1-01:${i}`, { id: `v:b1-01:${i}`, kind: 'vocab', unitId: 'b1-01', index: i, srs: { due: '2000-01-01', interval: 1, ease: 2.5, reps: 1, lapses: 0 } } as Card]),
  );

it('adds new words only while the review queue is within the daily limit', () => {
  const s0 = useStore.getState();
  useStore.setState({ startUnitId: 'b1-01', cards: due(10), settings: { ...s0.settings, reviewLimit: 80 } });
  expect(buildPlan(useStore.getState()).some((i) => i.kind === 'words')).toBe(true);
  useStore.setState({ cards: due(120) });
  const plan = buildPlan(useStore.getState());
  expect(plan.some((i) => i.kind === 'words')).toBe(false);
  expect(plan[0].kind).toBe('review');
});

it('a finished review stays checked when new cards become due later the same day', async () => {
  const { isPlanItemDone, planItemKey } = await import('./daily');
  const { today } = await import('./date');
  useStore.setState({ cards: {}, plan: { date: today(), items: [{ kind: 'review' }] } });
  expect(isPlanItemDone(useStore.getState(), { kind: 'review' })).toBe(true);
  useStore.getState().markPlanDone([planItemKey({ kind: 'review' })]);
  useStore.setState({ cards: due(5) }); // words learned in a unit step later today
  expect(isPlanItemDone(useStore.getState(), { kind: 'review' })).toBe(true);
});

it('cards answered "again" (due again today) do not keep the review item open', async () => {
  const { isPlanItemDone } = await import('./daily');
  const { today } = await import('./date');
  const d = today();
  const again = { id: 'v:b1-01:9', kind: 'vocab', unitId: 'b1-01', index: 9, added: d, srs: { due: d, interval: 0, ease: 2.3, reps: 0, lapses: 1, last: d } } as Card;
  useStore.setState({ cards: { [again.id]: again }, plan: { date: d, items: [{ kind: 'review' }] } });
  expect(isPlanItemDone(useStore.getState(), { kind: 'review' })).toBe(true);
});
