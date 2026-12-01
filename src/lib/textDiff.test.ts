import { expect, it } from 'vitest';
import { correctionHunks, isCovered } from './textDiff';

const learner =
  'Ich habe letze Woche nac die neue Wohnung umgezogen und ich bin zehr zufrieden. Die wohnung ist zeher groß - drei zimmer, 100 Quadreatmetter! Ich habe meines groseß Bild and die Wand gehangen. Sie hat zwei katen, die ich darf streichen. Mit freundliche Grüße';
const corrected =
  'Ich bin letzte Woche in die neue Wohnung umgezogen und ich bin sehr zufrieden. Die Wohnung ist sehr groß - drei Zimmer, 100 Quadratmeter! Ich habe mein großes Bild an die Wand gehängt. Sie hat zwei Katzen, die ich streicheln darf. Mit freundlichen Grüßen';

it('finds every corrected fragment of a text', () => {
  const h = correctionHunks(learner, corrected);
  const all = h.map((x) => `${x.original} → ${x.correction}`);
  expect(all.some((x) => x.startsWith('habe letze') && x.includes('bin letzte'))).toBe(true);
  expect(all.some((x) => x.includes('nac →') && x.endsWith(' in'))).toBe(true);
  expect(all).toContain('zehr → sehr');
  expect(all.some((x) => x.startsWith('wohnung') && x.includes('→ Wohnung'))).toBe(true);
  expect(all.some((x) => x.includes('Quadreatmetter!') && x.endsWith('Quadratmeter!'))).toBe(true);
  expect(all.some((x) => x.includes('meines groseß Bild and') && x.includes('mein großes Bild an'))).toBe(true);
  expect(all.some((x) => x.includes('darf streichen') && x.includes('streicheln darf'))).toBe(true);
  expect(all).toContain('freundliche Grüße → freundlichen Grüßen');
  expect(h.length).toBeGreaterThanOrEqual(8);
});

it('knows which corrections the AI already described', () => {
  const [first] = correctionHunks('Ich bin zehr müde.', 'Ich bin sehr müde.');
  expect(isCovered(first, [{ original: 'zehr', correction: 'sehr' }])).toBe(true);
  expect(isCovered(first, [{ original: 'letze', correction: 'letzte' }])).toBe(false);
});

it('keeps word-order corrections in one piece and inside their sentence', () => {
  const h = correctionHunks(
    'Sie hat zwei katen, die ich darf streichen. Am erster Stock wohne die Familie. Ich lade dich zu meiner Party ein morgen.',
    'Sie hat zwei Katzen, die ich streicheln darf. Im ersten Stock wohnt eine Familie. Ich lade dich morgen zu meiner Party ein.',
  ).map((x) => `${x.original} → ${x.correction}`);
  expect(h).toContain('darf streichen. → streicheln darf.');
  expect(h).toContain('Am erster Stock wohne die → Im ersten Stock wohnt eine');
  expect(h).toContain('zu meiner Party ein morgen. → morgen zu meiner Party ein.');
  expect(h.some((x) => x.includes('streichen.') && x.includes('Im'))).toBe(false);
});
