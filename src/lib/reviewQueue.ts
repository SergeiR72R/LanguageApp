import { lemmaKey } from '../content';
import { findVocab } from './vocab';
import type { Card, Mistake } from './store';

const norm = (t: string) =>
  t
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * What a card asks, independent of its id: the same word learned in two units, or the same mistake saved
 * twice (e.g. after "check again"), is one task.
 */
export function contentKey(c: Card, mistakes: Mistake[]): string {
  if (c.kind === 'vocab' && c.unitId && c.index !== undefined) {
    const v = findVocab(c.unitId, c.index, !!c.bank)?.v;
    if (v) return `w:${lemmaKey(v)}`;
  }
  if (c.kind === 'mistake' && c.mistakeId) {
    const m = mistakes.find((x) => x.id === c.mistakeId);
    if (m) return `m:${norm(m.correction)}`;
  }
  if (c.kind === 'rektion' && c.rektionId) return `r:${c.rektionId}`;
  if (c.kind === 'conj' && c.conjId) return c.conjId;
  return c.id;
}

/** One card per task; the duplicates are graded together with it. */
export function dedupeCards(cards: Card[], mistakes: Mistake[]): { cards: Card[]; twins: Map<string, string[]> } {
  const seen = new Map<string, Card>();
  const twins = new Map<string, string[]>();
  for (const c of cards) {
    const k = contentKey(c, mistakes);
    const first = seen.get(k);
    if (!first) seen.set(k, c);
    else twins.set(first.id, [...(twins.get(first.id) ?? []), c.id]);
  }
  return { cards: [...seen.values()], twins };
}
