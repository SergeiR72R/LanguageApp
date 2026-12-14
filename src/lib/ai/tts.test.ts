import { describe, expect, it } from 'vitest';
import { plausibleDuration, splitForTts } from './tts';
import { unit as b1u04 } from '../../content/b1/u04';

const dialog = b1u04.listening.text;

describe('Gemini TTS sanity check', () => {
  it('splits a dialog into whole lines of limited size, keeping every line once', () => {
    const parts = splitForTts(dialog, true);
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(500 + 200);
    expect(parts.join('\n')).toBe(dialog.split('\n').map((l) => l.trim()).filter(Boolean).join('\n'));
  });

  it('splits a monologue by sentences without losing text', () => {
    const text = 'Erster Satz. Zweiter Satz! Dritter Satz? '.repeat(20).trim();
    const parts = splitForTts(text, false, 120);
    expect(parts.join(' ').replace(/\s+/g, ' ')).toBe(text.replace(/\s+/g, ' '));
  });

  it('accepts a normal reading, rejects one that restarts halfway or stops early', () => {
    const chars = dialog.replace(/^[AB]:\s*/gm, '').length;
    const normal = chars / 13; // a plausible German speaking rate
    expect(plausibleDuration(normal, dialog, true, 1.45)).toBe(true);
    expect(plausibleDuration(normal * 1.1, dialog, true, 1.45)).toBe(true);
    expect(plausibleDuration(normal * 1.8, dialog, true, 1.45)).toBe(false); // half read, then started over
    expect(plausibleDuration(normal * 0.4, dialog, true, 1.45)).toBe(false); // cut off
  });
});

import { ttsCandidates } from './tts';
describe('Gemini TTS model order', () => {
  it('skips a retired preview at first, but still tries it last', () => {
    const c = ttsCandidates('gemini-2.5-flash-preview-tts');
    expect(c[0]).toBe('gemini-3.8-flash-tts');
    expect(c).toContain('gemini-2.5-flash-preview-tts');
  });
  it('keeps a current model the learner chose in first place', () => {
    expect(ttsCandidates('gemini-3.8-flash-lite-tts')[0]).toBe('gemini-3.8-flash-lite-tts');
  });
});
