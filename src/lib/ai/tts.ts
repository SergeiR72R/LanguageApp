import { useStore } from '../store';
import { AiError } from './llm';
import { isHebrew, lang, stripNikud } from '../lang';
import { assignVoices, geminiVoicesFor, speakerGenders, type Gender, type Speaker } from './voices';

/** What the content knows about a text: who speaks (descriptions like "Dr. Miriam Ost, Hausärztin") and the situation. */
export interface SpeechHints {
  speakers?: Partial<Record<Speaker, string>>;
  situation?: string;
}
/**
 * Hebrew voices are trained on ordinary unpointed text: full nikud makes them stumble ("תּוֹדָה" read as "tavoda").
 * The text is spoken without nikud — except letters and syllables in the alphabet lessons, where the vowel sign
 * is the very thing to hear.
 */
export function ttsText(text: string, keepNikud = false): string {
  return isHebrew() && !keepNikud ? stripNikud(text) : text;
}

/** Silence before the first word: audio devices (Bluetooth above all) wake up late and swallow the first sound. */
const LEAD_IN_S = 0.3;

const hintsKey = (h?: SpeechHints) => (h?.speakers || h?.situation ? JSON.stringify(h) : '');
const speakersIn = (text: string): Speaker[] => [...new Set((text.match(/^\s*([ABCD])(?=:)/gm) ?? []).map((x) => x.trim() as Speaker))];

// ---------------- Browser speechSynthesis ----------------

/** Browser voices of the course language (German, or Hebrew — some systems still tag it "iw"). */
export function germanVoices(): SpeechSynthesisVoice[] {
  if (typeof speechSynthesis === 'undefined') return [];
  const prefixes = isHebrew() ? ['he', 'iw'] : ['de'];
  return speechSynthesis
    .getVoices()
    .filter((v) => prefixes.some((p) => v.lang.toLowerCase().startsWith(p)))
    .sort((a, b) => score(b) - score(a));
}

/** Prefer natural/neural voices (Edge "Online (Natural)", Google, Apple premium). */
function score(v: SpeechSynthesisVoice): number {
  const n = v.name.toLowerCase();
  let s = 0;
  if (n.includes('natural') || n.includes('neural') || n.includes('online')) s += 10;
  if (n.includes('google')) s += 5;
  if (n.includes('premium') || n.includes('enhanced')) s += 6;
  if (v.lang === lang().locale) s += 2;
  return s;
}

export function onVoicesReady(cb: () => void): () => void {
  if (typeof speechSynthesis === 'undefined') return () => {};
  cb();
  speechSynthesis.addEventListener('voiceschanged', cb);
  return () => speechSynthesis.removeEventListener('voiceschanged', cb);
}

function pickVoice(name: string, fallbackIndex = 0): SpeechSynthesisVoice | undefined {
  const voices = germanVoices();
  return voices.find((v) => v.name === name) ?? voices[fallbackIndex % Math.max(1, voices.length)];
}

/**
 * Chrome loads its voice list lazily: right after page load getVoices() is empty and the first utterance
 * is spoken by a default (often non-German) voice. Wait until German voices are available (max ~2.5 s).
 */
let voicesPromise: Promise<void> | null = null;
export function voicesReady(): Promise<void> {
  if (typeof speechSynthesis === 'undefined' || germanVoices().length) return Promise.resolve();
  voicesPromise ??= new Promise<void>((resolve) => {
    const finish = () => {
      clearInterval(poll);
      clearTimeout(timer);
      speechSynthesis.removeEventListener('voiceschanged', check);
      resolve();
    };
    const check = () => germanVoices().length && finish();
    speechSynthesis.addEventListener('voiceschanged', check);
    const poll = setInterval(check, 100); // some browsers never fire voiceschanged
    const timer = setTimeout(finish, 2500);
    speechSynthesis.getVoices();
  }).finally(() => (voicesPromise = null));
  return voicesPromise;
}

// start loading the voice list as soon as the app starts
if (typeof speechSynthesis !== 'undefined') void voicesReady();

async function speakBrowser(text: string, rate: number, voiceName: string, fallbackIndex: number, signal: AbortSignal, pitch = 1): Promise<void> {
  await voicesReady();
  if (signal.aborted) return;
  return new Promise((resolve, reject) => {
    if (typeof speechSynthesis === 'undefined') return reject(new AiError('Браузер не поддерживает синтез речи.'));
    // Chrome cuts long utterances – split by sentences. A short phrase stays one utterance: Chrome's online voices
    // sometimes fail on a sentence and the next one comes in another (local) voice.
    const chunks = text.length <= 250 ? [text] : (text.match(/[^.!?…]+[.!?…]*\s*/g) ?? [text]);
    const voice = pickVoice(voiceName, fallbackIndex);
    let i = 0;
    const next = () => {
      if (signal.aborted) return resolve();
      if (i >= chunks.length) return resolve();
      const u = new SpeechSynthesisUtterance(chunks[i++].trim());
      u.lang = voice?.lang ?? lang().locale; // without a voice object the browser still picks one by lang
      if (voice) u.voice = voice;
      u.rate = rate;
      u.pitch = pitch;
      u.onend = next;
      u.onerror = (e) => (e.error === 'interrupted' || e.error === 'canceled' ? resolve() : reject(new AiError(`TTS: ${e.error}`)));
      speechSynthesis.speak(u);
    };
    signal.addEventListener('abort', () => speechSynthesis.cancel());
    next();
  });
}

// ---------------- Gemini TTS ----------------

const audioCache = new Map<string, string>();

/** Current TTS models first; the 2.5 previews are being retired by Google (shutdown announced for 18.12.2026). */
export const GEMINI_TTS_FALLBACKS = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts', 'gemini-2.5-flash-preview-tts', 'gemini-2.5-pro-preview-tts'];
export const GEMINI_TTS_RETIRED = ['gemini-2.5-flash-preview-tts', 'gemini-2.5-pro-preview-tts', 'gemini-3.1-flash-tts-preview'];

/** Models to try, in order: the chosen one (unless it is a retired preview), then the known alternatives. */
export function ttsCandidates(chosen: string): string[] {
  const c = chosen?.trim();
  const first = c && !GEMINI_TTS_RETIRED.includes(c) ? [c] : [];
  return [...new Set([...first, ...GEMINI_TTS_FALLBACKS, ...(c ? [c] : [])])];
}

/** TTS models this key can use, from the model list (names change over time). */
let listedTts: Promise<string[]> | null = null;
function listTtsModels(key: string): Promise<string[]> {
  listedTts ??= fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000', { headers: { 'x-goog-api-key': key } })
    .then((r) => (r.ok ? r.json() : { models: [] }))
    .then((d: { models?: { name: string }[] }) =>
      (d.models ?? []).map((m) => m.name.replace(/^models\//, '')).filter((n) => /tts/i.test(n)),
    )
    .catch(() => []);
  return listedTts;
}

function pcmToWavUrl(pcm: Uint8Array, sampleRate = 24000): string {
  const header = new ArrayBuffer(44);
  const v = new DataView(header);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF');
  v.setUint32(4, 36 + pcm.length, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, 'data');
  v.setUint32(40, pcm.length, true);
  return URL.createObjectURL(new Blob([header, pcm], { type: 'audio/wav' }));
}

interface Pcm {
  pcm: Uint8Array;
  rate: number;
  /** the Gemini model that read it */
  model?: string;
}

/**
 * Gemini TTS sometimes goes off script on long texts: it reads half, then starts over (or stops early).
 * Compare the audio length with what the text needs: German ≈ 14 characters per second, Hebrew ≈ 12,
 * plus a short pause per dialog line. `maxRatio` = how much longer than expected is still believable.
 */
export function plausibleDuration(seconds: number, text: string, dialog: boolean, maxRatio: number): boolean {
  const lines = text.split('\n').filter((l) => l.trim());
  const spoken = text
    .replace(/^[ABCD]:\s*/gm, '')
    .replace(/[\u0591-\u05BD\u05BF-\u05C7]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const expected = spoken.length / (isHebrew() ? 12 : 14) + (dialog ? lines.length * 0.5 : 0);
  return seconds <= expected * maxRatio + 3 && seconds >= expected * 0.45;
}

/** Pieces of about `max` characters — whole dialog lines, or whole sentences of a monologue. */
export function splitForTts(text: string, dialog: boolean, max = 500): string[] {
  const units = dialog
    ? text.split('\n').map((l) => l.trim()).filter(Boolean)
    : (text.match(/[^.!?…]+[.!?…]*["»“)]*\s*/g) ?? [text]).map((x) => x.trim()).filter(Boolean);
  const out: string[] = [];
  let cur = '';
  for (const u of units) {
    if (cur && cur.length + u.length + 1 > max) {
      out.push(cur);
      cur = '';
    }
    cur = cur ? `${cur}${dialog ? '\n' : ' '}${u}` : u;
  }
  if (cur) out.push(cur);
  return out;
}

const seconds = (r: Pcm) => r.pcm.length / 2 / r.rate;

function joinPcm(parts: Pcm[], gap = 0.4): Pcm {
  const rate = parts[0].rate;
  const silence = new Uint8Array(Math.round(gap * rate) * 2);
  const total = parts.reduce((n, p) => n + p.pcm.length, 0) + silence.length * (parts.length - 1);
  const pcm = new Uint8Array(total);
  let o = 0;
  parts.forEach((p, i) => {
    if (i) {
      pcm.set(silence, o);
      o += silence.length;
    }
    pcm.set(p.pcm, o);
    o += p.pcm.length;
  });
  return { pcm, rate };
}

/**
 * The request text for Gemini TTS. Notes are in English under headings and the text to read stands alone under
 * TRANSCRIPT — German notes next to a German text were sometimes read aloud as part of it.
 */
export function geminiTtsPrompt(text: string, dialog: boolean, genders: Partial<Record<Speaker | 'N', Gender>>, hints?: SpeechHints): string {
  const language = isHebrew() ? 'modern Israeli Hebrew' : 'standard German';
  const who = (g?: Gender) => (g === 'f' ? 'a woman' : g === 'm' ? 'a man' : '');
  const people = dialog
    ? speakersIn(text)
        .map((sp) => {
          const desc = [who(genders[sp]), hints?.speakers?.[sp]].filter(Boolean).join(', ');
          return desc ? `- Speaker ${sp}: ${desc}` : '';
        })
        .filter(Boolean)
    : genders.N
      ? [`- The narrator is ${who(genders.N)}.`]
      : [];
  return [
    `# AUDIO PROFILE`,
    `A listening exercise for language learners, recorded in ${language}.`,
    hints?.situation ? `\n## THE SCENE (background only, do not read aloud)\n${hints.situation}` : '',
    people.length ? `\n## SPEAKERS\n${people.join('\n')}` : '',
    `\n## DIRECTOR'S NOTES`,
    `Natural, clear delivery at a normal pace. Speak only the transcript below, every line exactly once and in order.`,
    `Never read these notes, the headings or the speaker labels aloud.`,
    `\n## TRANSCRIPT`,
    text,
  ]
    .filter((x) => x !== '')
    .join('\n');
}

/** Gemini voices for this text: the chosen ones, swapped for a voice of the right gender where the speaker's is known. */
function geminiVoices(text: string, dialog: boolean, hints?: SpeechHints) {
  const s = useStore.getState().settings;
  const genders = speakerGenders(text, dialog, hints?.speakers);
  const voices = dialog ? geminiVoicesFor(['A', 'B'], genders, [s.geminiVoice, s.geminiVoiceB]) : geminiVoicesFor(['N'], genders, [s.geminiVoice, s.geminiVoiceB]);
  return { genders, voices };
}

/** `only` = this model and no other: pieces of one text must sound like one voice, a fallback model sounds different. */
async function geminiPcm(text: string, dialog: boolean, hints?: SpeechHints, only?: string): Promise<Pcm> {
  const s = useStore.getState().settings;
  const key = s.keys.gemini;
  if (!key) throw new AiError('Для Gemini TTS нужен ключ Google AI Studio (Настройки).');
  const { genders, voices } = geminiVoices(text, dialog, hints);
  const voice = (name: string) => ({ prebuiltVoiceConfig: { voiceName: name } });
  const speechConfig = dialog
    ? {
        multiSpeakerVoiceConfig: {
          speakerVoiceConfigs: [
            { speaker: 'A', voiceConfig: voice(voices.A) },
            { speaker: 'B', voiceConfig: voice(voices.B) },
          ],
        },
      }
    : { voiceConfig: voice(voices.N) };
  const prompt = geminiTtsPrompt(text, dialog, genders, hints);
  // Model names change and each model has its own quota: try the chosen one, then the alternatives.
  const tried = new Set<string>();
  let res: Response | undefined;
  let lastErr = '';
  let lastStatus = 0;
  let quotaDay = false;
  let quotaHit = false;
  const attempt = async (model: string): Promise<'ok' | 'next' | 'stop'> => {
    tried.add(model);
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseModalities: ['AUDIO'], speechConfig },
        }),
      });
    } catch {
      lastStatus = 0;
      lastErr = 'нет связи с Google';
      return 'next';
    }
    if (res.ok) {
      if (model !== s.geminiTtsModel) useStore.getState().updateSettings({ geminiTtsModel: model });
      return 'ok';
    }
    lastStatus = res.status;
    lastErr = await res.text().catch(() => '');
    if (res.status === 401 || res.status === 403 || (res.status === 400 && /API key/i.test(lastErr))) return 'stop';
    if (res.status === 429) {
      quotaHit = true;
      if (/PerDay|per day|daily/i.test(lastErr)) quotaDay = true;
    }
    // 404 unknown model, 400 model can't do audio, 429 this model's quota, 5xx overloaded: the next model may work
    return 'next';
  };
  let outcome: 'ok' | 'next' | 'stop' = 'next';
  let used = '';
  for (const model of only ? [only] : ttsCandidates(s.geminiTtsModel)) {
    used = model;
    outcome = await attempt(model);
    if (outcome !== 'next') break;
  }
  if (outcome === 'next' && !only) {
    for (const model of await listTtsModels(key)) {
      if (tried.has(model)) continue;
      used = model;
      outcome = await attempt(model);
      if (outcome !== 'next') break;
    }
  }
  if (outcome !== 'ok' || !res) {
    if (lastStatus === 401 || lastStatus === 403 || (lastStatus === 400 && /API key/i.test(lastErr)))
      throw new AiError('Ключ Gemini не принят для озвучки. Проверьте его в настройках.');
    if (quotaHit) {
      throw Object.assign(new AiError(quotaDay ? 'Дневной лимит Gemini TTS исчерпан.' : 'Лимит Gemini TTS в минуту исчерпан.'), { quota: quotaDay ? 'day' : 'minute' });
    }
    const detail = (/"message":\s*"([^"]+)"/.exec(lastErr)?.[1] ?? lastErr).slice(0, 160);
    throw new AiError(`Gemini TTS ${lastStatus || ''}: ${detail}`);
  }
  const data = await res.json();
  const part = data?.candidates?.[0]?.content?.parts?.find((p: { inlineData?: { data: string } }) => p.inlineData);
  if (!part) throw new AiError('Gemini TTS не вернул аудио.');
  const mime: string = part.inlineData.mimeType ?? '';
  const rate = Number(/rate=(\d+)/.exec(mime)?.[1] ?? 24000);
  const bin = atob(part.inlineData.data);
  const pcm = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) pcm[i] = bin.charCodeAt(i);
  return { pcm, rate, model: used };
}

const GARBLED = 'Gemini прочитал текст с повтором или не до конца — использую другой голос.';

/** One piece read by Gemini and checked; a garbled piece is re-read in smaller pieces, then once more as is. */
/** Shorter texts (a conversation reply, a few sentences) are never cut into separately read pieces. */
const SPLIT_FROM = 600;

/**
 * One piece read by Gemini and checked; a garbled long text is re-read in smaller pieces, a short one once more as is.
 * All pieces are read by the model that read the first attempt: a piece from another model sounds like another person.
 */
export async function geminiChecked(text: string, dialog: boolean, hints?: SpeechHints, depth = 0, only?: string): Promise<Pcm> {
  const r = await geminiPcm(text, dialog, hints, only);
  if (plausibleDuration(seconds(r), text, dialog, 1.6)) return r;
  const model = only ?? r.model;
  const pieces =
    depth < 2 && text.length >= SPLIT_FROM ? splitForTts(text, dialog, Math.max(250, Math.floor(text.length / 2.5))) : [text];
  if (pieces.length > 1) {
    const parts: Pcm[] = [];
    for (const p of pieces) parts.push(await geminiChecked(p, dialog, hints, depth + 1, model));
    if (parts.some((x) => x.rate !== parts[0].rate)) throw new AiError(GARBLED);
    return { ...joinPcm(parts), model };
  }
  const again = await geminiPcm(text, dialog, hints, model);
  if (plausibleDuration(seconds(again), text, dialog, 1.8)) return again;
  throw new AiError(GARBLED);
}

async function geminiAudioUrl(text: string, dialog: boolean, hints?: SpeechHints): Promise<string> {
  const s = useStore.getState().settings;
  const cacheKey = `${s.geminiTtsModel}|${JSON.stringify(geminiVoices(text, dialog, hints).voices)}|${dialog}|${hintsKey(hints)}|${text}`;
  const cached = audioCache.get(cacheKey);
  if (cached) return cached;
  // one request for the whole text; only a reading that went wrong is redone in pieces (the free quota is small)
  const out = await geminiChecked(text, dialog, hints);
  const lead: Pcm = { pcm: new Uint8Array(Math.round(LEAD_IN_S * out.rate) * 2), rate: out.rate };
  const padded = joinPcm([lead, out], 0);
  const url = pcmToWavUrl(padded.pcm, padded.rate);
  audioCache.set(cacheKey, url);
  return url;
}

// ---------------- Azure neural voices ----------------

const AZURE_VOICES_DE: { id: string; ru: string }[] = [
  { id: 'de-DE-Seraphina:DragonHDLatestNeural', ru: 'Seraphina HD (жен., самая живая интонация)' },
  { id: 'de-DE-Florian:DragonHDLatestNeural', ru: 'Florian HD (муж., самая живая интонация)' },
  { id: 'de-DE-SeraphinaMultilingualNeural', ru: 'Seraphina (жен.)' },
  { id: 'de-DE-KatjaNeural', ru: 'Katja (жен.)' },
  { id: 'de-DE-AmalaNeural', ru: 'Amala (жен.)' },
  { id: 'de-DE-LouisaNeural', ru: 'Louisa (жен.)' },
  { id: 'de-DE-TanjaNeural', ru: 'Tanja (жен.)' },
  { id: 'de-DE-ElkeNeural', ru: 'Elke (жен.)' },
  { id: 'de-DE-FlorianMultilingualNeural', ru: 'Florian (муж.)' },
  { id: 'de-DE-ConradNeural', ru: 'Conrad (муж.)' },
  { id: 'de-DE-KillianNeural', ru: 'Killian (муж.)' },
  { id: 'de-DE-BerndNeural', ru: 'Bernd (муж.)' },
  { id: 'de-DE-KlausNeural', ru: 'Klaus (муж.)' },
  { id: 'de-DE-RalfNeural', ru: 'Ralf (муж.)' },
];

const AZURE_VOICES_HE: { id: string; ru: string }[] = [
  { id: 'he-IL-HilaNeural', ru: 'Hila (жен.)' },
  { id: 'he-IL-AvriNeural', ru: 'Avri (муж.)' },
  { id: 'he-IL-Hila:DragonLatestNeural', ru: 'Hila, новая модель (жен.)' },
];

/** Azure voices of the course language */
export const azureVoices = () => (isHebrew() ? AZURE_VOICES_HE : AZURE_VOICES_DE);
/** kept for older imports */
export const AZURE_VOICES = AZURE_VOICES_DE;

/** The chosen Azure voices; a voice of another language (settings copied from a German profile) is replaced. */
export function azureVoicePair(): [string, string] {
  const s = useStore.getState().settings;
  const loc = lang().locale;
  const ok = (v?: string) => (v && v.startsWith(loc) ? v : '');
  const [defA, defB] = isHebrew() ? ['he-IL-HilaNeural', 'he-IL-AvriNeural'] : ['de-DE-SeraphinaMultilingualNeural', 'de-DE-FlorianMultilingualNeural'];
  return [ok(s.azureVoice) || defA, ok(s.azureVoiceB) || defB];
}

const xml = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const azureGender = (id: string): Gender | undefined => {
  const v = [...AZURE_VOICES_DE, ...AZURE_VOICES_HE].find((x) => x.id === id);
  return v ? (/жен\./.test(v.ru) ? 'f' : /муж\./.test(v.ru) ? 'm' : undefined) : undefined;
};
const AZURE_DEFAULTS_DE: Record<Gender, string[]> = {
  f: ['de-DE-SeraphinaMultilingualNeural', 'de-DE-KatjaNeural', 'de-DE-AmalaNeural', 'de-DE-LouisaNeural'],
  m: ['de-DE-FlorianMultilingualNeural', 'de-DE-ConradNeural', 'de-DE-KlausNeural', 'de-DE-KillianNeural'],
};
const AZURE_DEFAULTS_HE: Record<Gender, string[]> = { f: ['he-IL-HilaNeural'], m: ['he-IL-AvriNeural'] };

/** Azure voices for the speakers of a text (by gender where known) and a pitch shift for a voice used twice. */
export function azureVoicesFor(text: string, dialog: boolean, hints?: SpeechHints): { voices: Record<string, string>; pitch: Record<string, string> } {
  const [a, b] = azureVoicePair();
  const genders = speakerGenders(text, dialog, hints?.speakers);
  const he = isHebrew();
  const defaults = he ? AZURE_DEFAULTS_HE : AZURE_DEFAULTS_DE;
  const who: (Speaker | 'N')[] = dialog ? (['A', 'B', 'C', 'D'] as Speaker[]).filter((x, i) => i < 2 || speakersIn(text).includes(x)) : ['N'];
  // Hebrew has one voice per gender: a second speaker of the same gender gets the same voice with another pitch
  const voices = assignVoices(who, genders, he ? [a, b] : [a, b, 'de-DE-AmalaNeural', 'de-DE-KlausNeural'], azureGender, defaults);
  const pitch: Record<string, string> = {};
  const seen = new Map<string, number>();
  for (const w of who) {
    const n = seen.get(voices[w]) ?? 0;
    seen.set(voices[w], n + 1);
    if (n) pitch[w] = n === 1 ? '-12%' : '+12%';
  }
  return { voices, pitch };
}

/** Azure Speech TTS (same key as pronunciation assessment, region westeurope): fast even for long texts. */
async function azureAudioUrl(text: string, dialog: boolean, hints?: SpeechHints): Promise<string> {
  const s = useStore.getState().settings;
  const key = s.keys.azure?.trim();
  if (!key) throw new AiError('Для голосов Azure нужен ключ Azure Speech (Настройки).');
  const { voices, pitch } = azureVoicesFor(text, dialog, hints);
  const cacheKey = `azure|${JSON.stringify(voices)}|${dialog}|${text}`;
  const cached = audioCache.get(cacheKey);
  if (cached) return cached;
  const body = dialog
    ? text
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line) => {
          const m = /^([ABCD]):\s*(.*)$/.exec(line);
          const sp = (m?.[1] ?? 'A') as Speaker;
          const voice = voices[sp] ?? voices.A;
          const said = xml(m ? m[2] : line);
          const p = pitch[sp];
          return `<voice name="${voice}">${p ? `<prosody pitch="${p}">${said}</prosody>` : said}<break time="350ms"/></voice>`;
        })
        .join('')
    : `<voice name="${voices.N}">${xml(text)}</voice>`;
  let res: Response;
  try {
    res = await fetch('https://westeurope.tts.speech.microsoft.com/cognitiveservices/v1', {
      method: 'POST',
      headers: { 'Ocp-Apim-Subscription-Key': key, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3' },
      body: `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xmlns:mstts="https://www.w3.org/2001/mstts" xml:lang="${lang().locale}">${body.replace(/^<voice name="([^"]+)">/, `<voice name="$1"><mstts:silence type="Leading-exact" value="${LEAD_IN_S * 1000}ms"/>`)}</speak>`,
    });
  } catch {
    throw new AiError('Нет связи с Azure TTS.');
  }
  if (res.status === 401 || res.status === 403) throw new AiError('Azure не принял ключ. Проверьте его в настройках.');
  if (res.status === 429) throw new AiError('Лимит Azure TTS исчерпан (429). Использую голос браузера.');
  if (!res.ok) throw new AiError(`Azure TTS ${res.status}`);
  const url = URL.createObjectURL(await res.blob());
  audioCache.set(cacheKey, url);
  return url;
}

// ---------------- Notice when a neural voice fails ----------------

export interface TtsNotice {
  engine: 'gemini' | 'azure';
  message: string;
  /** 'day' / 'minute' for quota errors */
  quota?: 'day' | 'minute';
  /** which voice was used instead */
  fallback: 'azure' | 'browser';
}
let notice: TtsNotice | null = null;
const noticeListeners = new Set<(n: TtsNotice | null) => void>();
export function getTtsNotice() {
  return notice;
}
export function setTtsNotice(n: TtsNotice | null) {
  notice = n;
  noticeListeners.forEach((l) => l(n));
}
export function onTtsNotice(l: (n: TtsNotice | null) => void): () => void {
  noticeListeners.add(l);
  return () => void noticeListeners.delete(l);
}

// ---------------- Public API ----------------

let current: AbortController | null = null;
let currentAudio: HTMLAudioElement | null = null;

export function stopSpeaking() {
  current?.abort();
  current = null;
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
}

export interface SpeakOptions {
  /** Hebrew letters and syllables: speak with the vowel signs (normally they are removed, see ttsText) */
  keepNikud?: boolean;
  /** who speaks and where — picks voices of the right gender and gives Gemini the scene */
  hints?: SpeechHints;
  /** text with lines "A: ..." / "B: ..." – read with two voices */
  dialog?: boolean;
  rate?: number;
  onError?: (e: Error) => void;
  /** always use the engine chosen in the settings (voice test), ignoring the quota-saving rules */
  force?: boolean;
  /**
   * Live conversation: every reply in the same, quickly generated voice — Azure when there is a key
   * (fast, large free quota), otherwise the chosen engine for every length.
   */
  live?: boolean;
  /** 'preparing' while a neural voice generates the audio, 'playing' once sound starts */
  onStatus?: (s: 'preparing' | 'playing' | 'blocked') => void;
}

type Engine = 'azure' | 'gemini' | 'browser';

/**
 * Which voice reads this text.
 * Gemini: long texts and dialogs of up to two speakers. What Gemini can't or shouldn't read (discussions with
 * speakers C/D — Gemini has only two voices; short phrases when saving the quota) goes to Azure if there is a key,
 * otherwise to the browser voice. `force` = always the chosen engine (voice test).
 */
function engineFor(text: string, dialog: boolean, force = false, live = false): Engine {
  const s = useStore.getState().settings;
  const azure = !!s.keys.azure?.trim();
  if (live) return azure ? 'azure' : s.ttsProvider === 'gemini' && s.keys.gemini ? 'gemini' : 'browser';
  if (s.ttsProvider === 'azure' && azure) return 'azure';
  // Hebrew: Azure's Israeli voices are reliable; Gemini only without an Azure key
  if (s.ttsProvider === 'gemini' && isHebrew() && azure) return 'azure';
  if (s.ttsProvider === 'gemini' && s.keys.gemini) {
    const moreThanTwo = dialog && /^[CD]:/m.test(text);
    if (moreThanTwo) return azure ? 'azure' : 'browser';
    if (force || !s.geminiLongOnly || dialog || text.length >= 150) return 'gemini';
    return azure ? 'azure' : 'browser';
  }
  return 'browser';
}

/** Why this text gets another voice than the one chosen in the settings (empty when it's the chosen one). */
export function voiceReason(text: string, dialog = false): string {
  const s = useStore.getState().settings;
  const engine = engineFor(text, dialog);
  if (engine === s.ttsProvider) return s.ttsProvider === 'azure' && s.keys.gemini ? 'выбран в Настройках' : '';
  if (s.ttsProvider === 'gemini') {
    if (!s.keys.gemini) return 'нет ключа Gemini';
    if (isHebrew()) return 'для иврита';
    if (dialog && /^[CD]:/m.test(text)) return 'больше двух собеседников — у Gemini только два голоса';
    return 'короткий текст — экономия лимита Gemini';
  }
  if (s.ttsProvider === 'azure') return 'нет ключа Azure';
  return '';
}

/** The engine that will read a text — shown next to listening players. */
export function voiceFor(text: string, dialog = false): Engine {
  return engineFor(text, dialog);
}
/** In-flight and finished generations, so a click during prefetch waits for it instead of starting again. */
const pending = new Map<string, Promise<string>>();
function remoteUrl(engine: Engine, text: string, dialog: boolean, hints?: SpeechHints): Promise<string> {
  const s = useStore.getState().settings;
  const k = `${engine}|${engine === 'azure' ? azureVoicePair().join('|') : `${s.geminiVoice}|${s.geminiVoiceB}`}|${dialog}|${hintsKey(hints)}|${text}`;
  let p = pending.get(k);
  if (!p) {
    p = engine === 'azure' ? azureAudioUrl(text, dialog, hints) : geminiAudioUrl(text, dialog, hints);
    pending.set(k, p);
    p.catch(() => pending.delete(k));
  }
  return p;
}

/** Generate a long text's audio in the background (e.g. when a listening task opens) so "play" starts instantly. */
let prefetchChain: Promise<unknown> = Promise.resolve();
export function prefetchSpeech(raw: string, opts: { dialog?: boolean; hints?: SpeechHints } = {}): void {
  const text = ttsText(raw);
  const engine = engineFor(text, !!opts.dialog);
  if (engine === 'browser') return;
  // one at a time: free tiers allow only a few requests per minute
  prefetchChain = prefetchChain.then(() => remoteUrl(engine, text, !!opts.dialog, opts.hints).catch(() => {}));
}

/** Audio that the browser refused to start on its own (it was generated too long after the click). */
let blocked: { audio: HTMLAudioElement; resolve: () => void } | null = null;
export function resumeSpeaking(): void {
  const b = blocked;
  if (!b) return;
  blocked = null;
  b.audio.play().catch(() => b.resolve());
}

/** Speak course-language text with the configured engine. Resolves when finished or stopped. */
export async function speak(raw: string, opts: SpeakOptions = {}): Promise<void> {
  const text = ttsText(raw, opts.keepNikud);
  stopSpeaking();
  const ctrl = new AbortController();
  current = ctrl;
  const s = useStore.getState().settings;
  const rate = opts.rate ?? s.speechRate;

  const first = engineFor(text, !!opts.dialog, opts.force, opts.live);
  // a failing Gemini falls back to Azure (if there is a key), then to the browser voice — and says so on screen
  const engines: Engine[] = first === 'gemini' && s.keys.azure?.trim() ? ['gemini', 'azure'] : first === 'browser' ? [] : [first];
  for (const engine of engines) {
    try {
      opts.onStatus?.('preparing');
      const url = await remoteUrl(engine, text, !!opts.dialog, opts.hints);
      if (ctrl.signal.aborted) return;
      const audio = new Audio(url);
      audio.playbackRate = rate;
      currentAudio = audio;
      await new Promise<void>((resolve, reject) => {
        audio.onended = () => resolve();
        audio.onplaying = () => opts.onStatus?.('playing');
        audio.onerror = () => reject(new AiError('Не удалось воспроизвести аудио'));
        ctrl.signal.addEventListener('abort', () => resolve());
        audio.play().catch((e: Error) => {
          // generated long after the click: the browser wants another click to start the sound
          if (e.name === 'NotAllowedError') {
            blocked = { audio, resolve };
            opts.onStatus?.('blocked');
          } else reject(e);
        });
      });
      if (engine === 'gemini' && getTtsNotice()?.engine === 'gemini') setTtsNotice(null); // Gemini works again
      return;
    } catch (e) {
      if (ctrl.signal.aborted) return;
      const err = e as Error & { quota?: 'day' | 'minute' };
      opts.onError?.(err);
      const next = engines[engines.indexOf(engine) + 1];
      if (engine !== 'azure' || first === 'azure')
        setTtsNotice({ engine: engine as 'gemini' | 'azure', message: err.message, quota: err.quota, fallback: next === 'azure' ? 'azure' : 'browser' });
    }
  }
  opts.onStatus?.('playing');

  if (opts.dialog) {
    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
    for (const line of lines) {
      if (ctrl.signal.aborted) return;
      const m = /^([ABCD]):\s*(.*)$/.exec(line);
      const speaker = m?.[1] ?? 'A';
      const content = m?.[2] ?? line;
      // A and B use the chosen voices; C and D take further German voices so each speaker sounds different
      const idx = 'ABCD'.indexOf(speaker);
      const name = idx === 0 ? s.browserVoice : idx === 1 ? s.browserVoiceB : '';
      // with few installed voices, shift the pitch so C/D still sound like different people
      const pitch = idx < 2 || germanVoices().length > idx ? 1 : idx === 2 ? 0.8 : 1.25;
      await speakBrowser(content, rate, name, idx, ctrl.signal, pitch);
    }
    return;
  }
  await speakBrowser(text, rate, s.browserVoice, 0, ctrl.signal);
}
