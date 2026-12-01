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

type Span = { a0: number; a1: number; b0: number; b1: number };

/** Word diff of one sentence pair; offsets are added to get positions in the whole text. */
function sentenceHunks(a: string[], b: string[], ao: number, bo: number): Span[] {
  const pairs = [...align(a, b), [a.length, b.length] as [number, number]];
  const raw: Span[] = [];
  let pi = 0;
  let pj = 0;
  for (const [i, j] of pairs) {
    if (i > pi || j > pj) raw.push({ a0: pi, a1: i, b0: pj, b1: j });
    pi = i + 1;
    pj = j + 1;
  }
  // a word that left one place and reappeared in another = word order: show the whole stretch as one correction
  const low = (w: string) => core(w).toLowerCase();
  const removed = (h: Span) => new Set(a.slice(h.a0, h.a1).map(low));
  const inserted = (h: Span) => new Set(b.slice(h.b0, h.b1).map(low));
  let merged: Span[] = [...raw];
  for (let changed = true; changed; ) {
    changed = false;
    outer: for (let x = 0; x < merged.length; x++)
      for (let y = x + 1; y < merged.length; y++) {
        const [p, q] = [merged[x], merged[y]];
        const moved = [...removed(p)].some((w) => inserted(q).has(w)) || [...removed(q)].some((w) => inserted(p).has(w));
        const close = q.a0 - p.a1 <= 1 && q.b0 - p.b1 <= 1 && q.a1 - p.a0 <= 6;
        if (moved || close) {
          merged = [...merged.slice(0, x), { a0: p.a0, a1: q.a1, b0: p.b0, b1: q.b1 }, ...merged.slice(x + 1, y), ...merged.slice(y + 1)].filter((h, k, arr) => !(k > x && h.a0 >= p.a0 && h.a1 <= q.a1 && arr.indexOf(h) !== x));
          changed = true;
          break outer;
        }
      }
  }
  return merged.map((h) => {
    // pure insertion/deletion: one word of context so the fragment can be found in the text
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
    return { a0: a0 + ao, a1: a1 + ao, b0: b0 + bo, b1: b1 + bo };
  });
}

const sentences = (words: string[]) => {
  const out: string[][] = [[]];
  for (const w of words) {
    out[out.length - 1].push(w);
    if (/[.!?…]["»“)]?$/.test(w)) out.push([]);
  }
  return out.filter((x) => x.length);
};

/**
 * Changed fragments between the learner's text and the corrected version, sentence by sentence
 * (a correction never spans two sentences; moved words make one correction).
 */
export function correctionHunks(original: string, corrected: string): Hunk[] {
  const a = tokens(original);
  const b = tokens(corrected);
  if (!a.length || !b.length || a.length * b.length > 400_000) return [];
  const sa = sentences(a);
  const sb = sentences(b);
  // same number of sentences: compare them pairwise; otherwise the whole text at once
  const pairs: [string[], string[]][] = sa.length === sb.length ? sa.map((x, i) => [x, sb[i]]) : [[a, b]];
  const out: Hunk[] = [];
  let ao = 0;
  let bo = 0;
  for (const [x, y] of pairs) {
    for (const h of sentenceHunks(x, y, ao, bo)) {
      const original = a.slice(h.a0, h.a1).join(' ');
      const correction = b.slice(h.b0, h.b1).join(' ');
      if (original.replace(/[^\p{L}\p{N}]/gu, '') !== correction.replace(/[^\p{L}\p{N}]/gu, '')) out.push({ original, correction, pos: h.a0 });
    }
    ao += x.length;
    bo += y.length;
  }
  return out;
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
