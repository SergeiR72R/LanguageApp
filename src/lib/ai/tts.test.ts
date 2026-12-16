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
import { geminiChecked, plausibleDuration, splitForTts } from './tts';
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

import { voiceReason, voiceFor } from './tts';
import { useStore } from '../store';
describe('voice label reason', () => {
  const set = (p: object) => useStore.getState().updateSettings(p as never);
  it('explains why a three-person discussion is read by Azure', () => {
    set({ ttsProvider: 'gemini', keys: { ...useStore.getState().settings.keys, gemini: 'g', azure: 'a' } });
    const text = 'A: Hallo.\nB: Guten Tag.\nC: Ich bin auch da, und ich habe eine ganz andere Meinung zu diesem Thema.';
    expect(voiceFor(text, true)).toBe('azure');
    expect(voiceReason(text, true)).toMatch(/два голоса/);
    expect(voiceReason('A: Hallo.\nB: Guten Tag, wie geht es dir heute?', true)).toBe('');
  });
  it('says when Azure was chosen in the settings', () => {
    set({ ttsProvider: 'azure' });
    expect(voiceReason('A: Hallo.\nB: Tag.', true)).toBe('выбран в Настройках');
  });
});

import { ttsText } from './tts';
import * as langMod from '../lang';
describe('Hebrew TTS text', () => {
  it('strips nikud for Hebrew unless asked to keep it', () => {
    const spy = vi.spyOn(langMod, 'isHebrew').mockReturnValue(true);
    expect(ttsText('תּוֹדָה רַבָּה!')).toBe('תודה רבה!');
    expect(ttsText('בָּ', true)).toBe('בָּ');
    spy.mockReturnValue(false);
    expect(ttsText('Guten Tag!')).toBe('Guten Tag!');
    spy.mockRestore();
  });
});

describe('Gemini TTS: a short text keeps one voice', () => {
  /** silence of `sec` seconds as Gemini returns it (16-bit PCM, 24 kHz, base64) */
  const audio = (sec: number) => ({
    candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;rate=24000', data: btoa('\0'.repeat(Math.round(sec * 24000) * 2)) } }] } }],
  });
  it('a garbled conversation reply is re-read whole by the same model, not in halves', async () => {
    useStore.setState((st) => ({ settings: { ...st.settings, geminiTtsModel: 'gemini-3.8-flash-tts', keys: { ...st.settings.keys, gemini: 'k' } } }));
    const text = 'Ja, natürlich. Sie können am Donnerstag um zehn Uhr kommen. Bringen Sie bitte Ihre Versichertenkarte mit. Haben Sie Fieber oder Halsschmerzen? Und seit wann genau fühlen Sie sich schlecht?';
    const calls: { model: string; prompt: string }[] = [];
    vi.stubGlobal('fetch', async (url: string, init: { body: string }) => {
      const model = decodeURIComponent(/models\/([^:]+):/.exec(url)![1]);
      calls.push({ model, prompt: JSON.parse(init.body).contents[0].parts[0].text });
      if (calls.length === 1) return new Response(JSON.stringify(audio(40)), { status: 200 }); // read twice
      if (model === 'gemini-3.8-flash-tts' && calls.length === 2) return new Response(JSON.stringify(audio(text.length / 14)), { status: 200 });
      return new Response('{}', { status: 429 });
    });
    const r = await geminiChecked(text, false);
    vi.unstubAllGlobals();
    expect(calls).toHaveLength(2);
    expect(calls.every((c) => c.model === 'gemini-3.8-flash-tts')).toBe(true);
    expect(calls[1].prompt).toContain(text);
    expect(r.model).toBe('gemini-3.8-flash-tts');
  });
});
