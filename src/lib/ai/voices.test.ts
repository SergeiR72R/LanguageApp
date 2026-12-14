import { describe, expect, it, vi } from 'vitest';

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

import { genderOfLabel, geminiVoicesFor, speakerGenders, GEMINI_VOICE_GENDER } from './voices';
import { azureVoicesFor, geminiTtsPrompt } from './tts';
import { useStore } from '../store';

describe('speaker genders', () => {
  it('reads speaker descriptions', () => {
    expect(genderOfLabel('Dr. Miriam Ost, Hausärztin')).toBe('f');
    expect(genderOfLabel('Tobias Brandl, Fitnesstrainer')).toBe('m');
    expect(genderOfLabel('Moderatorin')).toBe('f');
    expect(genderOfLabel('Moderator')).toBe('m');
    expect(genderOfLabel('Herr Weber, Lehrer')).toBe('m');
    expect(genderOfLabel('Kunde')).toBe('m');
    expect(genderOfLabel('Freundin')).toBe('f');
    expect(genderOfLabel('Termin')).toBeUndefined();
  });

  it('finds the narrator of a talk from a self-introduction', () => {
    expect(speakerGenders('Guten Abend! Ich bin Martin Haas und ich arbeite als Arzt in einem Schlaflabor.', false).N).toBe('m');
    expect(speakerGenders('Hallo, hier ist Sabine Krüger. Ich habe eine neue Nummer.', false).N).toBe('f');
    expect(speakerGenders('Achtung auf Gleis 3: Der Zug hat Verspätung.', false).N).toBeUndefined();
  });

  it('uses how the speakers address each other in a dialog', () => {
    const text = 'A: Guten Morgen, Herr Petrow. Was fehlt Ihnen?\nB: Guten Morgen, Frau Doktor. Ich habe Husten.';
    expect(speakerGenders(text, true)).toEqual({ A: 'f', B: 'm' });
    expect(speakerGenders('A: Max, hast du Zeit?\nB: Klar, Opa.', true)).toEqual({ A: 'm', B: 'm' });
  });

  it('a task description wins over hints in the text', () => {
    const text = 'A: Hallo, Herr Brandl.\nB: Hallo.';
    expect(speakerGenders(text, true, { B: 'Lisa Brandl' }).B).toBe('f');
  });
});

describe('voices by gender', () => {
  it('keeps the chosen voices when they fit or nothing is known', () => {
    expect(geminiVoicesFor(['A', 'B'], {}, ['Kore', 'Puck'])).toEqual({ A: 'Kore', B: 'Puck' });
    expect(geminiVoicesFor(['A', 'B'], { A: 'f', B: 'm' }, ['Kore', 'Puck'])).toEqual({ A: 'Kore', B: 'Puck' });
  });

  it('swaps a voice of the wrong gender, preferring the other chosen voice', () => {
    expect(geminiVoicesFor(['A', 'B'], { A: 'm', B: 'f' }, ['Kore', 'Puck'])).toEqual({ A: 'Puck', B: 'Kore' });
    expect(geminiVoicesFor(['N'], { N: 'm' }, ['Kore', 'Aoede'])).toEqual({ N: 'Charon' });
  });

  it('two speakers of the same gender get two different voices of that gender', () => {
    const v = geminiVoicesFor(['A', 'B'], { A: 'm', B: 'm' }, ['Kore', 'Puck']);
    expect(v.A).not.toBe(v.B);
    expect(GEMINI_VOICE_GENDER[v.A]).toBe('m');
    expect(GEMINI_VOICE_GENDER[v.B]).toBe('m');
  });

  it('Azure: a three-person discussion gets voices by gender', () => {
    useStore.getState().updateSettings({ azureVoice: 'de-DE-SeraphinaMultilingualNeural', azureVoiceB: 'de-DE-FlorianMultilingualNeural' });
    const text = 'A: Willkommen.\nB: Danke.\nC: Guten Abend.';
    const { voices } = azureVoicesFor(text, true, { speakers: { A: 'Moderator', B: 'Tobias Brandl, Fitnesstrainer', C: 'Dr. Miriam Ost, Hausärztin' } });
    expect(voices.A).toMatch(/Florian|Conrad|Klaus|Killian/);
    expect(voices.B).toMatch(/Florian|Conrad|Klaus|Killian/);
    expect(voices.A).not.toBe(voices.B);
    expect(voices.C).toMatch(/Seraphina|Katja|Amala|Louisa/);
  });
});

describe('Gemini TTS request text', () => {
  it('keeps notes in English under headings and the text alone under TRANSCRIPT', () => {
    const text = 'A: Guten Morgen, Herr Petrow.\nB: Guten Morgen, Frau Doktor.';
    const p = geminiTtsPrompt(text, true, { A: 'f', B: 'm' }, { situation: 'Beim Hausarzt.' });
    expect(p.endsWith(`## TRANSCRIPT\n${text}`)).toBe(true);
    expect(p).toMatch(/Speaker A: a woman/);
    expect(p).toMatch(/Speaker B: a man/);
    expect(p).not.toMatch(/Lies|wiederholen/);
  });
});
