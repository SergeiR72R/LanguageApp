import type { Level } from '../content/types';
import { activeProfile } from './profiles';

/**
 * The language the learner of this page studies. Every profile has its own course (German by default, or Hebrew).
 * Read once when the page loads – switching profiles reloads the page.
 */
export type LangCode = 'de' | 'he';

export interface LangConfig {
  code: LangCode;
  /** «немецкий» / «иврит» */
  nameRu: string;
  /** «немецкого» / «иврита» */
  nameRuGen: string;
  /** «по-немецки» / «на иврите» */
  inRu: string;
  /** English name for AI prompts */
  nameEn: string;
  flag: string;
  /** app title in the header */
  title: string;
  levels: Level[];
  /** BCP-47 locale for TTS / STT / pronunciation assessment */
  locale: string;
  /** Whisper language code */
  whisper: string;
  dir: 'ltr' | 'rtl';
  /** name of the level exam, e.g. "Goethe-Zertifikat B1" */
  examName: (level: Level) => string;
  /** short exam name for the plan: "Пробный экзамен Goethe B1" */
  examShort: (level: Level) => string;
}

const DE: LangConfig = {
  code: 'de',
  nameRu: 'немецкий',
  nameRuGen: 'немецкого',
  inRu: 'по-немецки',
  nameEn: 'German',
  flag: '🇩🇪',
  title: 'Deutsch A1–C1',
  levels: ['A1', 'A2', 'B1', 'B2', 'C1'],
  locale: 'de-DE',
  whisper: 'de',
  dir: 'ltr',
  examName: (l) => (l === 'A1' ? 'Goethe-Zertifikat A1: Start Deutsch 1' : `Goethe-Zertifikat ${l}`),
  examShort: (l) => `Goethe ${l}`,
};

const HE: LangConfig = {
  code: 'he',
  nameRu: 'иврит',
  nameRuGen: 'иврита',
  inRu: 'на иврите',
  nameEn: 'Hebrew',
  flag: '🇮🇱',
  title: 'Иврит A1–B1',
  levels: ['A1', 'A2', 'B1'],
  locale: 'he-IL',
  whisper: 'he',
  dir: 'rtl',
  examName: (l) => `Экзамен по ивриту ${l} (формат ульпана)`,
  examShort: (l) => `по ивриту ${l}`,
};

export const LANGS: Record<LangCode, LangConfig> = { de: DE, he: HE };

// test override, kept on globalThis so it survives vi.resetModules()
const g = globalThis as { __langOverride?: LangCode | null };

function detect(): LangCode {
  try {
    return activeProfile().lang === 'he' ? 'he' : 'de';
  } catch {
    return 'de';
  }
}

let current: LangCode | null = null;

/** Language of the course on this page. */
export function langCode(): LangCode {
  if (g.__langOverride) return g.__langOverride;
  if (current === null) current = detect();
  return current;
}

export function lang(): LangConfig {
  return LANGS[langCode()];
}

export const isHebrew = () => langCode() === 'he';

/** Tests only. */
export function setLangForTests(code: LangCode | null) {
  g.__langOverride = code;
}

// ---------------- Hebrew text helpers ----------------

/** Hebrew vowel points and cantillation marks (nikud) */
const NIKUD = /[\u0591-\u05BD\u05BF-\u05C7]/g; // not U+05BE (maqaf, a hyphen)
export const stripNikud = (s: string) => s.replace(NIKUD, '');
export const hasHebrew = (s: string) => /[א-ת]/.test(s);
const FINALS: Record<string, string> = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' };
/** final letter forms → regular forms (for "almost right" checks) */
export const unfinal = (s: string) => s.replace(/[ךםןףץ]/g, (c) => FINALS[c]);
