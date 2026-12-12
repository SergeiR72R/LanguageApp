import type { Mistake, WritingEntry } from './store';
import { consistentWithCorrection } from './ai/prompts';
import { checkAnswer, type CheckResult } from './grading';

export interface InContext {
  before: string;
  fragment: string;
  after: string;
}

/** The sentence of `text` that contains `fragment` (case-insensitive), split around the fragment. */
export function sentenceAround(text: string, fragment: string): InContext | null {
  if (!text || !fragment.trim()) return null;
  let i = text.indexOf(fragment);
  if (i < 0) i = text.toLowerCase().indexOf(fragment.toLowerCase());
  if (i < 0) return null;
  const end = i + fragment.length;
  // sentence boundaries: . ! ? or a line break (greeting lines of a letter)
  let start = i;
  while (start > 0 && !/[.!?\n]/.test(text[start - 1])) start--;
  let stop = end;
  while (stop < text.length && !/[.!?\n]/.test(text[stop])) stop++;
  if (stop < text.length && /[.!?]/.test(text[stop])) stop++;
  const clip = (s: string, n: number, fromEnd: boolean) => (s.length <= n ? s : fromEnd ? `…${s.slice(-n)}` : `${s.slice(0, n)}…`);
  return {
    before: clip(text.slice(start, i).replace(/^\s+/, ''), 120, true),
    fragment: text.slice(i, end),
    after: clip(text.slice(end, stop).replace(/\s+$/, ''), 120, false),
  };
}

/** Context sentence of a mistake: stored with it, or found again in the learner's saved texts. */
export function mistakeContext(m: Mistake, writings: WritingEntry[] = []): InContext | null {
  if (m.context) return sentenceAround(m.context, m.original);
  const texts = [...writings.filter((w) => w.unitId && w.unitId === m.unitId), ...writings].map((w) => w.text);
  for (const t of texts) {
    const c = sentenceAround(t, m.original);
    if (c) return c;
  }
  return null;
}

/** The learner's sentence with the mistake corrected. */
export const correctedSentence = (c: InContext, correction: string) => `${c.before}${correction}${c.after}`.trim();

/** The whole sentence (as text) around a fragment, to store with a mistake. */
export function sentenceOf(text: string, fragment: string): string | undefined {
  const c = sentenceAround(text, fragment);
  return c ? `${c.before}${c.fragment}${c.after}`.trim() : undefined;
}

/** The fully corrected sentence: stored with the mistake, or found in the AI's corrected text of the saved writing. */
export function fixedSentence(m: Mistake, writings: WritingEntry[] = []): string | undefined {
  if (m.contextFixed) return m.contextFixed;
  for (const w of writings) {
    const corrected = (w.feedback as { correctedText?: string } | undefined)?.correctedText;
    if (corrected && sentenceAround(w.text, m.original)) {
      const s = sentenceOf(corrected, m.correction);
      if (s) return s;
    }
  }
  return undefined;
}

/** A saved writing mistake that contradicts the AI's own corrected text of that writing (e.g. a reversed correction). */
export function contradictsCorrection(m: Mistake, writings: WritingEntry[] = []): boolean {
  if (m.source !== 'writing') return false;
  for (const w of writings) {
    const corrected = (w.feedback as { correctedText?: string } | undefined)?.correctedText;
    if (corrected && sentenceAround(w.text, m.original)) return !consistentWithCorrection(m, corrected);
  }
  return false;
}

/** Words only: punctuation and dashes don't count, capital letters do (German nouns!). */
const words = (t: string) =>
  t
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Answer to a mistake card. Correct: the fixed fragment; the learner's own sentence with just this fix
 * (other mistakes of the sentence may stay — only the highlighted part is asked); the fully corrected
 * sentence; or a piece of either that contains the fix.
 */
export function checkMistakeAnswer(input: string, correction: string, ownWithFix: string, fullyFixed: string): CheckResult {
  const n = words(input);
  if (!n) return 'wrong';
  const c = words(correction);
  for (const target of [ownWithFix, fullyFixed].filter(Boolean).map(words)) {
    if (n === c || n === target) return 'correct';
    if (c && n.includes(c) && target.includes(n)) return 'correct';
  }
  if (n === c) return 'correct';
  // spelling slips (umlauts, ß, one typo) → "almost"
  const r = checkAnswer(input, [correction, ownWithFix, fullyFixed].filter(Boolean));
  return r === 'correct' ? 'almost' : r;
}
