/**
 * Word-level differences between a learner's text and its corrected version.
 * Used to make sure every correction appears in the error list, even if the AI forgot to describe it.
 */

export interface Hunk {
  /** fragment of the learner's text (with one word of context when needed) */
  original: string;
  correction: string;
  /** index of the first word in the learner's text (for ordering) */
  pos: number;
}

const tokens = (t: string) => t.split(/\s+/).filter(Boolean);
/** compare words ignoring surrounding punctuation and typographic quotes, but keeping case (German nouns!) */
const core = (w: string) => w.replace(/^[„“"'«(]+|[.,;:!?…»“"')]+$/g, '');

/** Longest-common-subsequence alignment of two word lists. */
function align(a: string[], b: string[]): [number, number][] {
  const n = a.length;
  const m = b.length;
  const dp: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) dp[i][j] = core(a[i]) === core(b[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const pairs: [number, number][] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (core(a[i]) === core(b[j])) {
      pairs.push([i, j]);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  return pairs;
}

/**
 * Changed fragments, merged when they are at most one word apart.
 * Pure punctuation changes are ignored (they are listed only when the AI mentions them itself).
 */
export function correctionHunks(original: string, corrected: string): Hunk[] {
  const a = tokens(original);
  const b = tokens(corrected);
  if (!a.length || !b.length || a.length * b.length > 400_000) return [];
  const pairs = [...align(a, b), [a.length, b.length] as [number, number]];
  const raw: { a0: number; a1: number; b0: number; b1: number }[] = [];
  let pi = 0;
  let pj = 0;
  for (const [i, j] of pairs) {
    if (i > pi || j > pj) raw.push({ a0: pi, a1: i, b0: pj, b1: j });
    pi = i + 1;
    pj = j + 1;
  }
  // merge neighbours separated by a single unchanged word ("meines groseß Bild and" → one fragment)
  const merged: typeof raw = [];
  for (const h of raw) {
    const last = merged[merged.length - 1];
    const sentenceEnd = last && a.slice(last.a0, h.a0).some((w) => /[.!?]$/.test(w));
    if (last && !sentenceEnd && h.a0 - last.a1 <= 1 && h.b0 - last.b1 <= 1 && h.a1 - last.a0 <= 6) Object.assign(last, { a1: h.a1, b1: h.b1 });
    else merged.push({ ...h });
  }
  return merged.map((h) => {
    // pure insertion/deletion: show one word of context so the fragment can be found in the text
    let { a0, a1, b0, b1 } = h;
    if (a0 === a1 || b0 === b1) {
      if (a0 > 0 && b0 > 0) {
        a0--;
        b0--;
      } else if (a1 < a.length && b1 < b.length) {
        a1++;
        b1++;
      }
    }
    return { original: a.slice(a0, a1).join(' '), correction: b.slice(b0, b1).join(' '), pos: h.a0 };
  });
}

const norm = (t: string) =>
  t
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Is this correction already described by the AI? Every changed word of the fragment must be mentioned. */
export function isCovered(h: Hunk, described: { original: string; correction: string }[]): boolean {
  const o = tokens(h.original).map(core).filter(Boolean);
  const c = tokens(h.correction).map(core).filter(Boolean);
  const wrong = o.filter((w) => !c.includes(w)); // removed or changed words (case matters: wohnung ≠ Wohnung)
  const added = c.filter((w) => !o.includes(w)); // for pure insertions (missing article etc.)
  const inOriginals = new Set(described.flatMap((e) => tokens(e.original).map(core)));
  const inCorrections = new Set(described.flatMap((e) => tokens(e.correction).map(core)));
  if (wrong.length) return wrong.every((w) => inOriginals.has(w));
  if (added.length) return added.every((w) => inCorrections.has(w));
  // only the order changed: covered if one entry mentions all these words
  return described.some((e) => {
    const n = norm(e.original);
    return o.every((w) => n.includes(w.toLowerCase()));
  });
}
