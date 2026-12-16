// Content schema for the German A1–C1 course and the Hebrew A1–B1 course (src/content/he).
// All explanations/translations for the learner are in Russian; learning material is in German (or Hebrew).
// Hebrew content uses the same fields: "de" holds the Hebrew text, "...De" fields hold Hebrew.

export type Level = 'A1' | 'A2' | 'B1' | 'B2' | 'C1';

/** Steps a unit can have (see lib/steps.ts). Default for all units: everything except 'phonics'. */
export type UnitStepId = 'phonics' | 'vocab' | 'grammar' | 'reading' | 'listening' | 'writing' | 'speaking' | 'test';

export type PartOfSpeech = 'noun' | 'verb' | 'adj' | 'adv' | 'phrase' | 'prep' | 'conj' | 'other';

export interface VocabItem {
  /** Lemma without article, e.g. "Bewerbung", "sich bewerben", "nachhaltig" */
  de: string;
  /** Only for nouns */
  article?: 'der' | 'die' | 'das';
  /** Only for nouns, e.g. "-en", "-¨e", "–" (no plural) or full form */
  plural?: string;
  /** Optional extra grammar info: verb forms "bewirbt, bewarb, hat beworben", government "+ Akk", "auf + Akk" */
  forms?: string;
  pos: PartOfSpeech;
  ru: string;
  /** Natural German example sentence using the word */
  example: string;
  exampleRu: string;
  /** A1/A2: approximate pronunciation in Cyrillic with the stressed syllable in CAPITALS, e.g. "ГУ-тэн МОР-ген" */
  pronRu?: string;
  /** Hebrew nouns (and adjectives given in one form): grammatical gender */
  gender?: 'm' | 'f';
  /** Hebrew: root, e.g. "כ-ת-ב" */
  root?: string;
}

export interface ChoiceExercise {
  type: 'choice';
  /** German sentence with ___ for the gap or a question. With `audio`, may be a short Russian question ("Какое слово вы слышите?") */
  prompt: string;
  /** German text played by TTS (listening exercise): "hear and choose" */
  audio?: string;
  options: string[];
  /** index into options */
  answer: number;
  explanationRu: string;
}

export interface GapExercise {
  type: 'gap';
  /** German sentence containing exactly one ___ (with `audio`: e.g. "Напишите слово: ___") */
  prompt: string;
  /** German text played by TTS: dictation ("hear and write") */
  audio?: string;
  /** Accepted answers (case-insensitive compare, trimmed). First is canonical. */
  answers: string[];
  hintRu?: string;
  explanationRu: string;
}

export interface OrderExercise {
  type: 'order';
  /** Words/chunks of the correct sentence IN CORRECT ORDER (app shuffles). Punctuation attached to last word. */
  words: string[];
  /** other fully correct orders (e.g. with the time phrase first) — accepted as well */
  alternatives?: string[];
  translationRu: string;
  explanationRu: string;
}

export interface TransformExercise {
  type: 'transform';
  /** Instruction in Russian, e.g. "Переделайте в пассив" */
  instructionRu: string;
  /** Source German sentence */
  prompt: string;
  /** Accepted full-sentence answers. First is canonical. */
  answers: string[];
  explanationRu: string;
}

export type Exercise = ChoiceExercise | GapExercise | OrderExercise | TransformExercise;

export interface MCQ {
  question: string; // German
  options: string[]; // German
  answer: number;
}

/** A1 starter units: letters and sounds, taught with audio (TTS) and example words. */
export interface PhonicsItem {
  /** what is written, e.g. "A a", "ei", "sch", "ä" */
  grapheme: string;
  /** what the TTS should say for it (letter name like "Be", or a short word); default: first example word */
  say?: string;
  /** how it sounds, explained in Russian, e.g. "как русское «ай»" */
  soundRu: string;
  noteRu?: string;
  /** 2–4 short example words */
  examples: { de: string; ru: string; pronRu: string }[];
}

export interface PhonicsLesson {
  /** short explanation in Russian (simple markdown) */
  introRu: string;
  groups: { titleRu: string; items: PhonicsItem[] }[];
}

export interface Unit {
  /** e.g. "b1-01" */
  id: string;
  level: Level;
  /** 1..N inside the level */
  order: number;
  /** German unit title */
  title: string;
  titleRu: string;
  /** Short Russian description of what the learner can do after the unit */
  goalsRu: string[];
  /** Override the unit's steps (A1 starter units). Default: vocab, grammar, reading, listening, writing, speaking, test */
  steps?: UnitStepId[];
  /** Letters & sounds lesson (step 'phonics') */
  phonics?: PhonicsLesson;
  grammar: {
    topic: string; // German name of topic
    topicRu: string;
    /** Clear explanation in Russian, may use simple markdown: **bold**, lists with "- ", blank lines between paragraphs. 150–350 words */
    explanationRu: string;
    /** Optional table: first row = header */
    table?: string[][];
    examples: { de: string; ru: string }[];
    /** 10–12 exercises, mixed types */
    exercises: Exercise[];
  };
  /** Exactly 20 items related to the unit theme */
  vocab: VocabItem[];
  listening: {
    title: string;
    /** 'monolog' or 'dialog'. For dialogs, each line starts with "A: " or "B: " */
    kind: 'monolog' | 'dialog';
    /** German text, 40–120 words (A1), 100–180 (A2), 150–300 (B1), 220–380 (B2), 280–450 (C1). Uses unit vocab & grammar. */
    text: string;
    /** 5 comprehension questions in German */
    questions: MCQ[];
  };
  writing: {
    taskRu: string;
    taskDe: string;
    /** Bullet points the text must address (German) */
    points: string[];
    minWords: number;
    usefulPhrases: string[];
  };
  speaking: {
    /** Scenario description for the learner in Russian */
    scenarioRu: string;
    /** Role the AI plays, in German, e.g. "Sie sind Personalchefin bei einer Firma in München..." Empty = only read-aloud practice */
    aiRole: string;
    /** First line the AI says (German) */
    opener: string;
    /** Things the learner should try to do/say (Russian) */
    tasksRu: string[];
    /** 3 sentences for read-aloud pronunciation practice (German) */
    readAloud: string[];
  };
}

/** Placement test item */
export interface PlacementItem {
  id: string;
  /** Difficulty band the item measures */
  band: 'A1' | 'A2' | 'B1' | 'B2' | 'C1';
  skill: 'grammar' | 'vocab' | 'reading' | 'listening';
  /** For reading items – short German text shown before the question */
  context?: string;
  /** For listening items – German text that will be played via TTS (not shown) */
  audio?: string;
  question: string;
  options: string[];
  answer: number;
}

// ======================================================================
// Expansion: word bank, extra practice, reading, more listening, mock exams
// Task formats follow the Goethe-Zertifikat task types (original content only).
// ======================================================================

export type TaskItem =
  /** multiple choice a/b/c(/d) */
  | { kind: 'mc'; question: string; options: string[]; answer: number; explanationRu?: string }
  /** richtig/falsch or ja/nein (labels via Task.tfLabels) */
  | { kind: 'tf'; statement: string; answer: boolean; explanationRu?: string }
  /** assign one of Task.options; answer -1 = "keine passende Lösung" (only when Task.allowNone) */
  | { kind: 'match'; prompt: string; answer: number; explanationRu?: string };

export interface Task {
  /** Exam-style instruction in German, e.g. "Lesen Sie den Text. Sind die Aussagen richtig oder falsch?" */
  instructionDe: string;
  instructionRu: string;
  /** Labels for tf items. Default ["Richtig", "Falsch"]; use ["Ja", "Nein"] for opinion tasks */
  tfLabels?: [string, string];
  /** Options for 'match' items (ads, headings, persons, sentences for gaps …). Shown as a), b), c) … */
  options?: string[];
  /** Match items may have no fitting option (answer -1), as in Goethe "Anzeigen" tasks */
  allowNone?: boolean;
  items: TaskItem[];
}

export interface ReadingText {
  title: string;
  /** e.g. "Blogbeitrag", "Zeitungsartikel", "Anzeigen", "Forumsbeiträge", "Hausordnung", "Fachtext" */
  textType: string;
  /** One or more texts. Ads/opinions get labels ("a", "b" … or person names). Gap texts mark gaps as [1], [2] … */
  texts: { label?: string; heading?: string; body: string }[];
  tasks: Task[];
}

export interface ListeningText {
  title: string;
  /** dialog/discussion: every non-empty line starts with "A: ", "B: ", "C: " or "D: " */
  kind: 'monolog' | 'dialog' | 'discussion';
  /** Who A/B/C/D are, e.g. { A: "Moderatorin", B: "Herr Weber, Lehrer" } */
  speakers?: Partial<Record<'A' | 'B' | 'C' | 'D', string>>;
  /** Situation shown before listening (German), e.g. "Sie hören eine Durchsage am Bahnhof." */
  situation?: string;
  text: string;
  /** How often the text may be played (Goethe: 1 or 2) */
  playCount: 1 | 2;
  tasks: Task[];
}

/** Extra material for a unit, kept in separate files: words/uNN.ts and more/uNN.ts */
export interface UnitMore {
  /** ~20 additional grammar exercises on the unit's grammar topic (beyond the 12 core ones) */
  exercises: Exercise[];
  /** 2 reading texts with exam-style tasks */
  reading: ReadingText[];
  /** 2 additional listening texts with exam-style tasks */
  listening: ListeningText[];
}

export interface ExamReadingPart extends ReadingText {
  teil: number;
  minutes?: number;
}

export interface ExamListeningPart {
  teil: number;
  instructionDe: string;
  instructionRu: string;
  /** one or more recordings (e.g. 5 short texts in Teil 1) */
  segments: ListeningText[];
}

export interface ExamWritingTask {
  teil: number;
  instructionDe: string;
  instructionRu: string;
  /** Situation / input text (e.g. a forum post or an e-mail to answer) */
  situationDe: string;
  points: string[];
  minWords: number;
  register: 'informell' | 'formell' | 'halbformell';
  minutes: number;
  /** points this task is worth in the module (all tasks sum to 100) */
  maxPoints: number;
}

export interface ExamSpeakingTask {
  teil: number;
  mode: 'dialog' | 'presentation' | 'discussion';
  instructionDe: string;
  instructionRu: string;
  /** Topic / situation / slides content (German) */
  situationDe: string;
  points: string[];
  /** For dialog/discussion: role of the AI examiner/partner (German) and its first line */
  aiRole: string;
  opener: string;
  minutes: number;
  maxPoints: number;
}

export interface MockExam {
  /** e.g. "b1-exam-1" */
  id: string;
  level: Level;
  title: string;
  lesen: { minutes: number; parts: ExamReadingPart[] };
  hoeren: { minutes: number; parts: ExamListeningPart[] };
  schreiben: { minutes: number; tasks: ExamWritingTask[] };
  sprechen: { minutes: number; tasks: ExamSpeakingTask[] };
}

// ======================================================================
// Verb government (Rektion): verbs (and a few adjectives/nouns) with fixed prepositions or cases
// ======================================================================
export type RektionCase = 'Akk' | 'Dat' | 'Gen' | 'Akk+Dat';

export interface RektionItem {
  /** e.g. "warten", "sich interessieren", "teilnehmen" */
  verb: string;
  /** preposition, e.g. "auf"; omit for verbs that govern a pure case (helfen + Dat) */
  prep?: string;
  /** case after the preposition (or the object case if there is no preposition). Hebrew entries have none. */
  case?: RektionCase;
  /** Russian meaning with the Russian government, e.g. "ждать (кого? что?)" */
  ru: string;
  /** natural German example sentence */
  example: string;
  exampleRu: string;
  /** the example with the preposition replaced by ___ (or the article/pronoun for pure-case verbs), e.g. "Ich warte ___ den Bus." */
  gap: string;
  /** what fills the gap in `gap`, e.g. "auf" (or "dem" for "Ich helfe ___ Mann.") */
  gapAnswer: string;
  /** typical mistake of Russian speakers (Russian), optional */
  noteRu?: string;
}

/** Hebrew verb patterns (binyanim). */
export type Binyan = 'paal' | 'nifal' | 'piel' | 'pual' | 'hifil' | 'hufal' | 'hitpael';

/** Full conjugation of one Hebrew verb (with nikud, same spelling conventions as the course vocab). */
export interface HeConjugation {
  /** infinitive exactly as in the course vocab, e.g. "לְדַבֵּר" */
  inf: string;
  ru: string;
  /** root with hyphens, e.g. "ד-ב-ר" */
  root: string;
  binyan: Binyan;
  /** weak class if any, e.g. "ל״ה", "ע״ו", "פ״נ", "פ״י", "פ״א", "גְּרוֹנִית" */
  gizra?: string;
  level: Level;
  /** present: m.sg, f.sg, m.pl, f.pl */
  present: string[];
  /** past: אֲנִי, אַתָּה, אַתְּ, הוּא, הִיא, אֲנַחְנוּ, אַתֶּם, אַתֶּן, הֵם/הֵן */
  past: string[];
  /** future: אֲנִי, אַתָּה, אַתְּ, הוּא, הִיא, אֲנַחְנוּ, אַתֶּם/אַתֶּן, הֵם/הֵן */
  future: string[];
  /** imperative: m.sg, f.sg, pl — omitted for verbs without one (passive binyanim, modal verbs) */
  imperative?: string[];
  /** forms come from two binyanim (לְהַגִּיד: present/past from אָמַר): not asked in «which binyan?» */
  mixed?: boolean;
  /** irregularities worth knowing, in Russian */
  noteRu?: string;
}
