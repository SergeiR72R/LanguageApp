import type { Exercise, Level, Unit } from '../../content/types';
import { MISTAKE_CATEGORIES, type MistakeCategory } from '../store';
import { chat, chatJson, type ChatMessage } from './llm';
import { structuralProblem } from '../exerciseCheck';
import { correctionHunks, isCovered } from '../textDiff';
import { checkAnswer, normalize } from '../grading';
import { isHebrew } from '../lang';
import * as HE from './promptsHe';

const CATS = MISTAKE_CATEGORIES.join(' | ');


/** One level up, for "improved version" suggestions. */
const nextLevel = (l: Level): Level => (({ A1: 'A2', A2: 'B1', B1: 'B2', B2: 'C1', C1: 'C1' }) as const)[l];

/** Beginners: grade by what is expected at their level and keep explanations very simple. */
const beginnerNote = (l: Level) =>
  isHebrew()
    ? HE.beginnerNote(l)
    : l === 'A1' || l === 'A2'
    ? `
Der Lernende ist Anfänger (${l}). Bewerte nach den Erwartungen für ${l} (kurze, einfache Sätze sind völlig in Ordnung), erkläre jeden Fehler sehr einfach (auf Russisch, ohne komplizierte Fachbegriffe) und konzentriere dich auf die wichtigsten Fehler (Verbform, Wortstellung, Artikel, Rechtschreibung).`
    : '';

export interface AiError {
  original: string;
  correction: string;
  category: MistakeCategory;
  explanationRu: string;
  /** the rule in a few words, e.g. «helfen + Dativ» */
  ruleRu?: string;
}

/** Shared instructions for how each error must be described. */
const ERROR_STYLE = `Für JEDEN Fehler:
- "original": NUR der fehlerhafte Ausschnitt, wörtlich aus dem Text des Lernenden (2–8 Wörter, so viel Kontext wie nötig) — nicht die ganze Äußerung.
- "correction": derselbe Ausschnitt korrigiert.
- "ruleRu": die Regel in wenigen Worten auf Russisch (z.B. «helfen + Dativ», «Verb im Nebensatz am Ende», «Adjektivendung nach dem bestimmten Artikel»).
- "explanationRu": 2–3 Sätze auf Russisch: was genau falsch ist, warum (Regel), und ein kurzes zusätzliches Beispiel oder eine Merkhilfe.
Fasse gleiche Fehler nicht zu einem langen Satz zusammen, jeder Fehler ein eigener Eintrag. Erfinde keine Fehler: wenn etwas korrekt ist, nicht aufführen.`;

/**
 * Models tend to list only some errors of a long text. Every difference between the text and the corrected
 * version must appear: corrections the model didn't describe are explained in a short second request.
 */
function withTimeout<T>(ms: number, p: Promise<T>): Promise<T> {
  return Promise.race([p, new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);
}

async function completeErrors(text: string, corrected: string, describedRaw: AiError[], level: Level): Promise<AiError[]> {
  if (!corrected.trim()) return describedRaw;
  // self-check: an error whose "correction" isn't in the corrected text contradicts the model's own correction
  const described = describedRaw.filter((e) => consistentWithCorrection(e, corrected));
  const missing = correctionHunks(text, corrected).filter((h) => !isCovered(h, described));
  let extra: AiError[] = [];
  if (missing.length) {
    let notes: { i?: number; category?: string; ruleRu?: string; explanationRu?: string }[] = [];
    try {
      // a bonus: if it takes too long, the corrections are shown without an explanation
      const r = await withTimeout(45_000, chatJson<{ items?: typeof notes }>(
        [
          {
            role: 'system',
            content: isHebrew()
              ? HE.explainCorrections(level, CATS)
              : `Du bist Deutschlehrer für russischsprachige Lernende (Niveau ${level}). Zu jeder nummerierten Korrektur (Original → korrigiert) erkläre kurz, was falsch war.
"ruleRu": die Regel in wenigen Worten auf Russisch; "explanationRu": 1–2 Sätze auf Russisch; "category": eine aus ${CATS}.
Antworte NUR mit JSON: {"items":[{"i":Nummer,"category":"...","ruleRu":"...","explanationRu":"..."}]} — für JEDE Nummer genau ein Eintrag.`,
          },
          { role: 'user', content: missing.map((h, i) => `${i + 1}. ${h.original} → ${h.correction}`).join('\n') },
        ],
        0.2,
      ));
      notes = Array.isArray(r.items) ? r.items : [];
    } catch {
      /* the corrections are still shown, without an explanation */
    }
    extra = missing.map((h, i) => {
      const n = notes.find((x) => Number(x.i) === i + 1);
      const category = (MISTAKE_CATEGORIES as string[]).includes(String(n?.category)) ? (n!.category as MistakeCategory) : 'Sonstiges';
      return {
        original: h.original,
        correction: h.correction,
        category,
        ruleRu: n?.ruleRu ? String(n.ruleRu) : '',
        explanationRu: n?.explanationRu ? String(n.explanationRu) : 'Пояснение не пришло — нажмите «Проверить снова», чтобы получить его.',
      };
    });
  }
  // in the order of the text
  const at = (e: AiError) => {
    const i = text.indexOf(e.original);
    return i < 0 ? Number.MAX_SAFE_INTEGER : i;
  };
  return [...described, ...extra].sort((a, b) => at(a) - at(b));
}

const squash = (t: string) =>
  t
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** The correction appears in the AI's corrected text (otherwise the error entry is wrong, e.g. reversed). */
export function consistentWithCorrection(e: { correction: string }, corrected: string): boolean {
  const c = squash(e.correction);
  return !c || ` ${squash(corrected)} `.includes(` ${c} `);
}

function sanitizeErrors(list: unknown): AiError[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter((e) => e && typeof e.original === 'string' && typeof e.correction === 'string')
    .filter((e) => e.original.trim() !== e.correction.trim())
    .map((e) => ({
      original: String(e.original),
      correction: String(e.correction),
      category: (MISTAKE_CATEGORIES as string[]).includes(e.category) ? e.category : 'Sonstiges',
      explanationRu: String(e.explanationRu ?? e.explanation ?? ''),
      ruleRu: e.ruleRu ? String(e.ruleRu) : undefined,
    }));
}

// ---------------- Writing ----------------

export interface WritingFeedback {
  score: number;
  cefr: string;
  summaryRu: string;
  taskFulfillmentRu: string;
  errors: AiError[];
  correctedText: string;
  improvedVersion: string;
  strengthsRu: string[];
  improvementsRu: string[];
  criteria: { name: string; score: number }[];
}

export async function checkWriting(params: {
  level: Level;
  task: string;
  points: string[];
  text: string;
  grammarFocus?: string;
}): Promise<WritingFeedback> {
  const messages: ChatMessage[] = isHebrew() ? HE.writingMessages(params, CATS, nextLevel(params.level)) : [
    {
      role: 'system',
      content: `Du bist ein erfahrener Prüfer für Deutsch als Fremdsprache (Goethe/telc, GER). Der Lernende ist russischer Muttersprachler und lernt auf Niveau ${params.level}.
Bewerte den Text streng, aber fair. Markierungen [?] stammen aus der Handschrifterkennung – ignoriere sie.${beginnerNote(params.level)} Finde ALLE Fehler (Grammatik, Wortschatz, Rechtschreibung, Zeichensetzung, Stil). Erkläre jeden Fehler auf RUSSISCH.
${ERROR_STYLE}
Schreibe zuerst "correctedText", danach in "errors" JEDE Änderung zwischen dem Originaltext und correctedText als eigenen Eintrag — auch bei vielen Fehlern keinen auslassen.
Antworte NUR mit JSON in diesem Format:
{
 "score": 0-100,
 "cefr": "geschätztes Niveau des Textes, z.B. B1+",
 "summaryRu": "2-3 Sätze Gesamteindruck auf Russisch",
 "taskFulfillmentRu": "Wurden alle Punkte der Aufgabe behandelt? (Russisch)",
 "criteria": [{"name":"Aufgabenerfüllung","score":0-5},{"name":"Kohärenz","score":0-5},{"name":"Wortschatz","score":0-5},{"name":"Grammatik","score":0-5}],
 "correctedText": "der vollständige Text, in dem JEDER Fehler minimal korrigiert ist (Wortlaut sonst unverändert)",
 "errors": [{"original":"exakter fehlerhafter Ausschnitt aus dem Text","correction":"korrigierte Version","category":"${CATS}","ruleRu":"Regel kurz","explanationRu":"2–3 Sätze auf Russisch"}],
 "improvedVersion": "eine stilistisch verbesserte Version auf Niveau ${nextLevel(params.level)}, die die Ideen des Lernenden beibehält",
 "strengthsRu": ["..."],
 "improvementsRu": ["konkrete Tipps auf Russisch"]
}`,
    },
    {
      role: 'user',
      content: `Aufgabe: ${params.task}\nPunkte: ${params.points.join('; ')}\n${params.grammarFocus ? `Grammatikschwerpunkt der Lektion: ${params.grammarFocus}\n` : ''}\nText des Lernenden:\n"""${params.text}"""`,
    },
  ];
  const r = await chatJson<Partial<WritingFeedback>>(messages, 0.2, 'medium');
  const corrected = String(r.correctedText ?? '');
  return {
    score: Number(r.score ?? 0),
    cefr: String(r.cefr ?? ''),
    summaryRu: String(r.summaryRu ?? ''),
    taskFulfillmentRu: String(r.taskFulfillmentRu ?? ''),
    errors: await completeErrors(params.text, corrected, sanitizeErrors(r.errors), params.level),
    correctedText: String(r.correctedText ?? ''),
    improvedVersion: String(r.improvedVersion ?? ''),
    strengthsRu: Array.isArray(r.strengthsRu) ? r.strengthsRu.map(String) : [],
    improvementsRu: Array.isArray(r.improvementsRu) ? r.improvementsRu.map(String) : [],
    criteria: Array.isArray(r.criteria) ? r.criteria.map((c) => ({ name: String(c.name), score: Number(c.score) })) : [],
  };
}

// ---------------- Conversation ----------------

export interface ConversationTurn {
  role: 'ai' | 'user';
  text: string;
  errors?: AiError[];
  tipRu?: string;
  betterVersion?: string;
  /** short pronunciation feedback for a spoken turn (Azure) */
  pron?: { score: number; weak: { word: string; accuracy: number }[]; tip?: string };
}

export interface TurnResult {
  reply: string;
  errors: AiError[];
  betterVersion: string;
  tipRu: string;
}

/** Role prompt for the conversation partner: plain spoken replies, no analysis (that is a separate request). */
export function conversationSystemPrompt(level: Level, role: string, tasks: string[]): string {
  if (isHebrew()) return HE.conversationPrompt(level, role, tasks);
  return `${role}
Du führst ein mündliches Gespräch mit einem Deutschlernenden (Muttersprache Russisch, Niveau ${level}).
Regeln:
- Bleib in deiner Rolle und reagiere INHALTLICH auf das, was der Lernende zuletzt gesagt hat (gehe auf seine Aussage ein, beziehe dich auf Details).
- Antworte natürlich und gesprochen, 1–3 kurze Sätze, passend zum Niveau ${level}. Stelle meist eine passende Rückfrage, damit das Gespräch weitergeht.${
    level === 'A1'
      ? `
- WICHTIG, Anfänger (A1): Sprich sehr einfach und langsam: höchstens 2 sehr kurze Sätze (3–8 Wörter), nur Präsens, nur sehr häufige Wörter, eine einfache Frage pro Antwort. Wenn der Lernende nicht weiterweiß, Russisch schreibt oder nur ein Wort sagt, hilf ihm: gib zwei einfache Antwortmöglichkeiten zur Auswahl (z. B. „Tee oder Kaffee?“).`
      : level === 'A2'
        ? `
- WICHTIG, Niveau A2: Sprich einfach: kurze Sätze, Alltagswörter, Präsens und Perfekt, keine komplizierten Nebensätze. Wenn der Lernende Schwierigkeiten hat, formuliere die Frage einfacher.`
        : ''
  }
- Wiederhole NIEMALS deine eigene Begrüßung oder eine frühere Frage wörtlich. Wiederhole oder korrigiere NICHT die Sätze des Lernenden – Fehler werden separat besprochen.
- Wenn der Lernende etwas Unklares sagt, frag freundlich nach, was er meint.
- Der Text des Lernenden stammt aus einer Spracherkennung: fehlende Satzzeichen oder einzelne falsch erkannte Wörter sind normal.
- Gesprächsziele des Lernenden (zur Orientierung): ${tasks.join('; ')}
Antworte nur mit deiner Gesprächsreplik als reinem Text, ohne Anführungszeichen, ohne Erklärungen, ohne JSON.`;
}

const norm = (x: string) => x.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim();

/** The reply just echoes the learner or repeats an earlier partner line → regenerate. */
function isEcho(reply: string, history: ConversationTurn[]): boolean {
  const r = norm(reply);
  if (!r) return true;
  const lastUser = [...history].reverse().find((t) => t.role === 'user');
  if (lastUser) {
    const u = norm(lastUser.text);
    if (r === u || (u.length > 15 && (r.includes(u) || u.includes(r)))) return true;
  }
  return history.some((t) => t.role === 'ai' && norm(t.text) === r);
}

/** Separate tutor request: analyse only the learner's last utterance (instructions in Russian → Russian explanations). */
const utterancePromptDe = (level: Level) =>
  `Ты опытный преподаватель немецкого языка для русскоговорящих (уровень ученика ${level}). Ученик устно ответил собеседнику; текст получен распознаванием речи.
Найди ошибки ученика: грамматика, порядок слов, падежи, предлоги, окончания, выбор слов, неуместный регистр (например, «du» на собеседовании).
НЕ считай ошибками: отсутствие знаков препинания, заглавные/строчные буквы, явно неверно распознанные слова.
${ERROR_STYLE}
ВАЖНО: поля "ruleRu" и "explanationRu" пиши ТОЛЬКО по-русски. "original" и "correction" — по-немецки.
Если ошибок нет — пустой список.
Ответь ТОЛЬКО JSON:
{"errors":[{"original":"...","correction":"...","category":"${CATS}","ruleRu":"...","explanationRu":"..."}],"betterVersion":"вся реплика ученика в исправленном, естественном виде (по-немецки)","tipRu":"необязательный совет по-русски (полезное выражение), иначе пустая строка"}`;

async function analyseUtterance(level: Level, question: string, answer: string): Promise<Omit<TurnResult, 'reply'>> {
  const r = await chatJson<Partial<TurnResult>>(
    [
      {
        role: 'system',
        content: isHebrew()
          ? HE.analyseUtterance(level, CATS)
          : utterancePromptDe(level),
      },
      { role: 'user', content: `Реплика собеседника: «${question}»\nОтвет ученика: «${answer}»` },
    ],
    0.2,
    'medium',
  );
  return {
    errors: sanitizeErrors(r.errors),
    betterVersion: String(r.betterVersion ?? ''),
    tipRu: String(r.tipRu ?? ''),
  };
}

export interface TurnFeedback {
  errors: AiError[];
  betterVersion: string;
  tipRu: string;
}

/** After the conversation: one request analyses every learner turn (numbered, with the partner line it answered). */
export async function analyseConversation(level: Level, history: ConversationTurn[]): Promise<Map<number, TurnFeedback>> {
  const items = history.flatMap((t, idx) => (t.role === 'user' ? [{ idx, question: [...history.slice(0, idx)].reverse().find((x) => x.role === 'ai')?.text ?? '', answer: t.text }] : []));
  const out = new Map<number, TurnFeedback>();
  if (!items.length) return out;
  const single = isHebrew() ? HE.analyseUtterance(level, CATS) : utterancePromptDe(level);
  const system = `${single.split('Ответь ТОЛЬКО JSON:')[0].replace('Ученик устно ответил собеседнику', 'Ученик провёл устный диалог; ниже пронумерованы ВСЕ его реплики, каждая вместе с репликой собеседника, на которую он отвечал')}Проверь КАЖДУЮ реплику ученика отдельно.
Ответь ТОЛЬКО JSON:
{"turns":[{"i":номер реплики,"errors":[{"original":"...","correction":"...","category":"${CATS}","ruleRu":"...","explanationRu":"..."}],"betterVersion":"вся реплика ученика в исправленном, естественном виде","tipRu":"необязательный совет по-русски (полезное выражение), иначе пустая строка"}]} — для КАЖДОГО номера ровно один элемент.`;
  const r = await chatJson<{ turns?: { i?: number; errors?: unknown; betterVersion?: string; tipRu?: string }[] }>(
    [
      { role: 'system', content: system },
      { role: 'user', content: items.map((x, n) => `${n + 1}. Собеседник: «${x.question}»\n   Ученик: «${x.answer}»`).join('\n') },
    ],
    0.2,
    'medium',
  );
  for (const t of Array.isArray(r.turns) ? r.turns : []) {
    const item = items[Number(t.i) - 1];
    if (item) out.set(item.idx, { errors: sanitizeErrors(t.errors), betterVersion: String(t.betterVersion ?? ''), tipRu: String(t.tipRu ?? '') });
  }
  return out;
}

/** The partner's reply. With `analyse`, the learner's last turn is also checked right away (otherwise: analyseConversation at the end). */
/** A conversation partner's reply is short: a model that needs longer is stuck – the next one answers. */
const REPLY_TIMEOUT_MS = 25_000;

export async function conversationTurn(system: string, history: ConversationTurn[], level: Level = 'B1', analyse = true): Promise<TurnResult> {
  const messages: ChatMessage[] = [
    { role: 'system', content: system },
    // many models expect the dialogue to start with a user turn
    ...(history[0]?.role === 'ai' ? [{ role: 'user' as const, content: isHebrew() ? '(השיחה מתחילה.)' : '(Das Gespräch beginnt.)' }] : []),
    ...history.map<ChatMessage>((t) => ({ role: t.role === 'ai' ? 'assistant' : 'user', content: t.text })),
  ];
  const lastUser = [...history].reverse().find((t) => t.role === 'user')?.text ?? '';
  const lastAi = [...history].reverse().find((t) => t.role === 'ai')?.text ?? '';

  const replyTask = (async () => {
    let reply = (await chat(messages, 0.8, REPLY_TIMEOUT_MS)).trim().replace(/^["„“»«]+|["“”«»]+$/g, '');
    if (isEcho(reply, history)) {
      reply = (
        await chat(
          [
            ...messages,
            {
              role: 'system',
              content: isHebrew()
                ? 'Your last answer repeated the learner or yourself. Now react in Hebrew to the content of his last statement in a NEW way and ask a new question.'
                : 'Deine letzte Antwort hat den Lernenden oder dich selbst wiederholt. Reagiere jetzt inhaltlich NEU auf seine letzte Aussage und stelle eine neue Frage.',
            },
          ],
          0.9,
          REPLY_TIMEOUT_MS,
        )
      ).trim();
    }
    return reply;
  })();
  // analysis is optional: a failure there must not break the conversation
  const none = { errors: [], betterVersion: '', tipRu: '' };
  const analysisTask = analyse ? analyseUtterance(level, lastAi, lastUser).catch(() => none) : Promise.resolve(none);

  const [reply, analysis] = await Promise.all([replyTask, analysisTask]);
  return { reply: reply || (isHebrew() ? 'סליחה, אתה יכול להגיד את זה שוב?' : 'Entschuldigung, können Sie das noch einmal sagen?'), ...analysis };
}

export interface ConversationSummary {
  cefr: string;
  summaryRu: string;
  grammarRu: string;
  vocabularyRu: string;
  fluencyRu: string;
  taskRu: string;
  recommendationsRu: string[];
  usefulPhrases: string[];
}

export async function summarizeConversation(level: Level, topic: string, history: ConversationTurn[]): Promise<ConversationSummary> {
  const transcript = history.map((t) => `${t.role === 'ai' ? 'Partner' : 'Lernender'}: ${t.text}`).join('\n');
  const r = await chatJson<Partial<ConversationSummary>>(
    [
      {
        role: 'system',
        content: isHebrew()
          ? HE.summarizeConversation(level, topic)
          : `Du bist Prüfer für mündliche Prüfungen Deutsch (GER). Bewerte die Leistung des Lernenden (Russisch als Muttersprache, Zielniveau ${level}) im folgenden Gespräch zum Thema „${topic}“. Der Text stammt aus einer Spracherkennung. Antworte NUR mit JSON:
{"cefr":"geschätztes Niveau","summaryRu":"Gesamteindruck auf Russisch","grammarRu":"Grammatik: typische Fehler und Muster (Russisch)","vocabularyRu":"Wortschatz (Russisch)","fluencyRu":"Flüssigkeit, Satzlänge, Interaktion (Russisch)","taskRu":"Wurde die Gesprächsaufgabe erfüllt? (Russisch)","recommendationsRu":["3-5 konkrete Empfehlungen auf Russisch"],"usefulPhrases":["5 nützliche deutsche Redemittel für dieses Thema"]}`,
      },
      { role: 'user', content: transcript },
    ],
    0.3,
  );
  return {
    cefr: String(r.cefr ?? ''),
    summaryRu: String(r.summaryRu ?? ''),
    grammarRu: String(r.grammarRu ?? ''),
    vocabularyRu: String(r.vocabularyRu ?? ''),
    fluencyRu: String(r.fluencyRu ?? ''),
    taskRu: String(r.taskRu ?? ''),
    recommendationsRu: Array.isArray(r.recommendationsRu) ? r.recommendationsRu.map(String) : [],
    usefulPhrases: Array.isArray(r.usefulPhrases) ? r.usefulPhrases.map(String) : [],
  };
}

// ---------------- Pronunciation (read aloud) ----------------

export interface PronunciationFeedback {
  feedbackRu: string;
  problemWords: { word: string; tipRu: string }[];
}

export async function pronunciationFeedback(expected: string, recognized: string, unclear: string[]): Promise<PronunciationFeedback> {
  const r = await chatJson<Partial<PronunciationFeedback>>(
    [
      {
        role: 'system',
        content: isHebrew()
          ? HE.pronunciationFeedback()
          : `Du bist Aussprachetrainer für Deutsch (Lernende mit Muttersprache Russisch). Du bekommst den Zieltext und das, was eine Spracherkennung beim Vorlesen verstanden hat. Abweichungen deuten oft auf Ausspracheprobleme hin (z.B. ü/ö, ch [ç]/[x], r, Vokallänge, h, Endungen, Wortakzent). Antworte NUR mit JSON: {"feedbackRu":"2-4 Sätze auf Russisch: was gut war, was wahrscheinlich unklar ausgesprochen wurde","problemWords":[{"word":"Wort","tipRu":"konkreter Aussprachetipp auf Russisch, ggf. mit Lautschrift"}]}`,
      },
      { role: 'user', content: `Zieltext: ${expected}\nErkannt: ${recognized}\nUnsicher erkannte Stellen: ${unclear.join(' | ') || '—'}` },
    ],
    0.3,
  );
  return {
    feedbackRu: String(r.feedbackRu ?? ''),
    problemWords: Array.isArray(r.problemWords) ? r.problemWords.map((p) => ({ word: String(p.word), tipRu: String(p.tipRu) })) : [],
  };
}

// ---------------- Exercise generation ----------------

const EXERCISE_FORMAT = `Formate (genau eines pro Übung):
{"type":"choice","prompt":"Satz mit ___","options":["a","b","c","d"],"answer":Index,"explanationRu":"..."}
{"type":"gap","prompt":"Satz mit genau einem ___","answers":["richtige Lösung","Alternative"],"hintRu":"Hinweis","explanationRu":"..."}
{"type":"transform","instructionRu":"Anweisung auf Russisch","prompt":"Ausgangssatz","answers":["vollständiger korrekter Satz.","Variante."],"explanationRu":"..."}
{"type":"order","words":["Wörter","in","RICHTIGER","Reihenfolge."],"translationRu":"Übersetzung","explanationRu":"..."}
Bei "transform": die Lösung ergibt sich eindeutig aus der Anweisung; bei "Исправьте …" enthält der Ausgangssatz wirklich einen Fehler.
Bei "order": "words" exakt in der richtigen Reihenfolge, erstes Wort großgeschrieben, Satzzeichen am letzten Wort; die Erklärung nennt genau diesen Satz.`;

function sanitizeExercises(list: unknown): Exercise[] {
  if (!Array.isArray(list)) return [];
  const out: Exercise[] = [];
  for (const e of list as Record<string, unknown>[]) {
    const explanationRu = String(e.explanationRu ?? '');
    if (e.type === 'choice' && Array.isArray(e.options) && typeof e.answer === 'number' && e.answer < e.options.length)
      out.push({ type: 'choice', prompt: String(e.prompt), options: e.options.map(String), answer: e.answer, explanationRu });
    else if (e.type === 'gap' && Array.isArray(e.answers) && String(e.prompt).includes('___'))
      out.push({ type: 'gap', prompt: String(e.prompt), answers: e.answers.map(String), hintRu: e.hintRu ? String(e.hintRu) : undefined, explanationRu });
    else if (e.type === 'transform' && Array.isArray(e.answers))
      out.push({ type: 'transform', instructionRu: String(e.instructionRu ?? ''), prompt: String(e.prompt), answers: e.answers.map(String), explanationRu });
    else if (e.type === 'order' && Array.isArray(e.words) && e.words.length >= 3) {
      // a sentence starts with a capital letter and ends with punctuation (the check ignores case and punctuation)
      const words = e.words.map((w) => String(w).trim()).filter(Boolean);
      words[0] = words[0].charAt(0).toUpperCase() + words[0].slice(1);
      if (!/[.!?]$/.test(words[words.length - 1])) words[words.length - 1] += '.';
      out.push({ type: 'order', words, translationRu: String(e.translationRu ?? ''), explanationRu });
    }
  }
  return out.filter((ex) => !structuralProblem(ex));
}

/**
 * Independent check: a second request solves every exercise WITHOUT seeing the key.
 * Exercises where the solver disagrees with the key are dropped.
 */
export async function verifyExercises(level: Level, list: Exercise[]): Promise<Exercise[]> {
  if (!list.length) return list;
  const tasks = list.map((ex, i) => {
    if (ex.type === 'choice') return { i, type: 'choice', sentence: ex.prompt, options: ex.options };
    if (ex.type === 'gap') return { i, type: 'gap', sentence: ex.prompt };
    // transformations: the solver does the task itself (without the key) and says whether it makes sense
    if (ex.type === 'transform') return { i, type: 'transform', task: ex.instructionRu, source: ex.prompt };
    // word order: the solver builds the sentence itself and names every correct order
    return { i, type: 'order', words: [...ex.words].sort(() => Math.random() - 0.5), meaning: ex.translationRu };
  });
  const r = await chatJson<{ results: { i: number; answer?: number | string; correct?: boolean; orders?: string[]; valid?: boolean }[] }>(
    [
      {
        role: 'system',
        content: isHebrew()
          ? HE.verifyExercises(level)
          : `Du bist ein sehr genauer Deutschlehrer (Muttersprachler). Löse die Aufgaben (Niveau ${level}) selbst, ohne Lösungsschlüssel:
- "choice": Welche Option (Index ab 0) passt grammatisch korrekt in die Lücke ___? Achte darauf, dass im Satz nach dem Einsetzen kein Wort doppelt steht.
- "gap": Welches Wort / welche Wörter gehören in die Lücke ___? Gib nur den Lückentext zurück.
- "check": Ist "proposed" eine korrekte Lösung der Aufgabe (bzw. ein korrekter, natürlicher deutscher Satz)? true/false.
- "transform": Führe die Anweisung "task" (Russisch) am Satz "source" aus und gib in "answer" den vollständigen Ergebnissatz. Wenn die Aufgabe keinen Sinn ergibt (z. B. "korrigiere den Fehler", aber "source" ist schon korrekt; oder man müsste ein Wort durch ein ganz anderes Wort ersetzen), gib "valid": false.
- "order": Bilde aus ALLEN Wörtern einen korrekten Satz mit der Bedeutung "meaning". Gib in "orders" ALLE grammatisch korrekten und natürlichen Wortfolgen an (z. B. auch mit Zeitangabe oder Ortsangabe am Satzanfang), höchstens 4.
Antworte NUR mit JSON: {"results":[{"i":0,"answer":2},{"i":1,"answer":"hat"},{"i":2,"correct":true},{"i":3,"orders":["Ich wohne im ersten Stock.","Im ersten Stock wohne ich."]},{"i":4,"valid":true,"answer":"Das Haus wird gebaut."}]}`,
      },
      { role: 'user', content: JSON.stringify(tasks) },
    ],
    0,
    'medium',
  );
  const byI = new Map((r.results ?? []).map((x) => [Number(x.i), x]));
  const out: Exercise[] = [];
  list.forEach((ex, i) => {
    const v = byI.get(i);
    if (!v) return;
    if (ex.type === 'choice') {
      if (Number(v.answer) === ex.answer) out.push(ex);
    } else if (ex.type === 'gap') {
      if (typeof v.answer === 'string' && checkAnswer(v.answer, ex.answers) !== 'wrong') out.push(ex);
    } else if (ex.type === 'order') {
      // keep only if the key is one of the correct orders; all other correct orders are accepted too
      const key = normalize(ex.words.join(' '));
      const same = (s: string) => normalize(s).split(' ').sort().join(' ') === key.split(' ').sort().join(' ');
      const orders = (Array.isArray(v.orders) ? v.orders.map(String) : []).filter(same);
      if (orders.some((o) => normalize(o) === key)) out.push({ ...ex, alternatives: orders.filter((o) => normalize(o) !== key) });
    } else if (ex.type === 'transform') {
      // the solver's own result must match the key; a task without a sensible answer is dropped
      if (v.valid !== false && typeof v.answer === 'string' && checkAnswer(v.answer, ex.answers) !== 'wrong') out.push(ex);
    } else if (v.correct === true) out.push(ex);
  });
  return out;
}

/** Generate, filter structurally, verify independently; keeps `count` good exercises. */
async function generateVerified(level: Level, make: (n: number) => Promise<Exercise[]>, count: number): Promise<Exercise[]> {
  const raw = await make(count + 4);
  let good: Exercise[];
  try {
    // the check is a bonus: if it takes too long, the exercises are used with the structural checks only
    good = await withTimeout(60_000, verifyExercises(level, raw));
  } catch {
    good = raw; // verifier unavailable (e.g. rate limit) or slow: structural checks still applied
  }
  return good.slice(0, count);
}

export async function generateExercises(params: {
  level: Level;
  topic: string;
  explanation?: string;
  count: number;
  vocab?: string[];
  focusRu?: string;
}): Promise<Exercise[]> {
  return generateVerified(params.level, (n) => generateExercisesRaw({ ...params, count: n }), params.count);
}

async function generateExercisesRaw(params: {
  level: Level;
  topic: string;
  explanation?: string;
  count: number;
  vocab?: string[];
  focusRu?: string;
}): Promise<Exercise[]> {
  const r = await chatJson<{ exercises: unknown }>(
    [
      {
        role: 'system',
        content: isHebrew()
          ? HE.generateExercises(params.level)
          : `Du erstellst Grammatikübungen für Deutschlernende (Muttersprache Russisch), Niveau ${params.level}. Alle deutschen Sätze müssen 100% korrekt und natürlich sein. Prüfe jede Lösung doppelt: setze die Lösung in den Satz ein und lies ihn ganz — kein Wort darf doppelt stehen, die Lücke enthält nur, was im Satz fehlt. Bei "choice" darf genau EINE Option korrekt sein. Bei mehreren korrekten Lösungen (gap/transform) alle angeben. Mische die Formate. Antworte NUR mit JSON: {"exercises":[...]}.
${EXERCISE_FORMAT}`,
      },
      {
        role: 'user',
        content: isHebrew()
          ? HE.generateExercisesUser(params)
          : `Thema: ${params.topic}\n${params.focusRu ? `Schwerpunkt: ${params.focusRu}\n` : ''}${params.vocab?.length ? `Verwende nach Möglichkeit diese Wörter: ${params.vocab.join(', ')}\n` : ''}Anzahl: ${params.count} neue Übungen (andere Sätze als im Lehrbuch).`,
      },
    ],
    0.8,
    'medium',
  );
  return sanitizeExercises(r.exercises);
}

export async function generateMistakeDrill(mistakes: { original: string; correction: string; category: string }[], level: Level): Promise<Exercise[]> {
  return generateVerified(level, () => generateMistakeDrillRaw(mistakes, level), 10);
}

async function generateMistakeDrillRaw(mistakes: { original: string; correction: string; category: string }[], level: Level): Promise<Exercise[]> {
  const r = await chatJson<{ exercises: unknown }>(
    [
      {
        role: 'system',
        content: isHebrew()
          ? HE.mistakeDrill(level)
          : `Du bist Deutschlehrer. Der Lernende (Russisch, Niveau ${level}) macht wiederholt die unten aufgeführten Fehler. Erstelle 14 gezielte Übungen, die genau diese Fehlermuster trainieren (nicht dieselben Sätze kopieren). Alle Sätze 100% korrekt.
Korrekturaufgaben ("transform" mit "Исправьте …"): der Ausgangssatz enthält GENAU den trainierten Fehler, die Lösung ändert nur die fehlerhafte Form — niemals ein Wort durch ein anderes Wort mit anderer Bedeutung ersetzen. Antworte NUR mit JSON: {"exercises":[...]}.
${EXERCISE_FORMAT}`,
      },
      { role: 'user', content: mistakes.map((m) => `[${m.category}] ${m.original} → ${m.correction}`).join('\n') },
    ],
    0.7,
    'medium',
  );
  return sanitizeExercises(r.exercises);
}

// ---------------- Extra listening ----------------

export interface GeneratedListening {
  title: string;
  kind: 'monolog' | 'dialog';
  text: string;
  questions: { question: string; options: string[]; answer: number }[];
}

export async function generateListening(unit: Unit): Promise<GeneratedListening> {
  const len = { A1: '50-90', A2: '100-160', B1: '180-250', B2: '250-350', C1: '320-420' }[unit.level];
  const r = await chatJson<GeneratedListening>(
    [
      {
        role: 'system',
        content: isHebrew()
          ? HE.listening(unit, len)
          : `Du schreibst Hörtexte für Deutschlernende auf Niveau ${unit.level}. Schreibe einen neuen, natürlichen Hörtext (${len} Wörter) zum Thema „${unit.title}“, der den Grammatikschwerpunkt „${unit.grammar.topic}“ und Wörter aus dieser Liste verwendet: ${unit.vocab
          .map((v) => v.de)
          .join(', ')}. Bei einem Dialog beginnt JEDE Zeile mit "A: " oder "B: ". Dazu 5 Multiple-Choice-Fragen auf Deutsch (je 3-4 Optionen). Antworte NUR mit JSON: {"title":"...","kind":"dialog" oder "monolog","text":"...","questions":[{"question":"...","options":["..."],"answer":Index}]}`,
      },
      { role: 'user', content: isHebrew() ? 'Please write a new listening text.' : 'Bitte einen neuen Hörtext erstellen.' },
    ],
    0.9,
  );
  return {
    title: String(r.title ?? unit.title),
    kind: r.kind === 'dialog' ? 'dialog' : 'monolog',
    text: String(r.text ?? ''),
    questions: (Array.isArray(r.questions) ? r.questions : []).filter(
      (q) => Array.isArray(q.options) && typeof q.answer === 'number' && q.answer < q.options.length,
    ),
  };
}

// ---------------- Placement writing sample ----------------

export async function assessSample(text: string): Promise<{ cefr: string; commentRu: string }> {
  const r = await chatJson<{ cefr: string; commentRu: string }>(
    [
      {
        role: 'system',
        content: isHebrew()
          ? HE.assessSample()
          : 'Du bist zertifizierter Prüfer (GER). Schätze das Sprachniveau (A2, B1, B1+, B2, B2+, C1, C1+) des folgenden kurzen deutschen Textes eines russischsprachigen Lernenden. Antworte NUR mit JSON: {"cefr":"...","commentRu":"3-4 Sätze auf Russisch: Stärken, typische Fehler, Begründung"}',
      },
      { role: 'user', content: text },
    ],
    0.2,
  );
  return { cefr: String(r.cefr ?? '?'), commentRu: String(r.commentRu ?? '') };
}

// ---------------- Exam evaluation ----------------

export interface ExamSpeakingFeedback {
  score: number;
  criteria: { name: string; score: number }[];
  feedbackRu: string;
  tipsRu: string[];
}

/** Rate a speaking task (from a speech-recognition transcript) on the Goethe scale, 0–100. */
export async function evaluateSpeaking(params: {
  level: Level;
  instruction: string;
  situation: string;
  points: string[];
  mode: string;
  transcript: string;
}): Promise<ExamSpeakingFeedback> {
  const r = await chatJson<Partial<ExamSpeakingFeedback>>(
    [
      {
        role: 'system',
        content: isHebrew()
          ? HE.evaluateSpeaking(params.level)
          : `Du bist zertifizierter Prüfer für das Goethe-Zertifikat ${params.level} (Modul Sprechen). Bewerte die Leistung des Kandidaten (Muttersprache Russisch) streng nach den offiziellen Kriterien dieses Niveaus: Erfüllung der Aufgabe, Kohärenz/Interaktion, Flüssigkeit, Wortschatz, Strukturen. Die Aussprache kann aus einem Transkript nicht beurteilt werden — ignoriere sie. Das Transkript stammt aus einer Spracherkennung (fehlende Satzzeichen ignorieren). Zu kurze oder themenfremde Beiträge erhalten wenige Punkte. Antworte NUR mit JSON:
{"score":0-100 (60 = gerade bestanden auf Niveau ${params.level}),"criteria":[{"name":"Aufgabenerfüllung","score":0-5},{"name":"Kohärenz","score":0-5},{"name":"Wortschatz","score":0-5},{"name":"Strukturen","score":0-5}],"feedbackRu":"3-5 Sätze auf Russisch: Was war gut, was fehlte für mehr Punkte","tipsRu":["konkrete Tipps auf Russisch"]}`,
      },
      {
        role: 'user',
        content: `Aufgabe (${params.mode}): ${params.instruction}\nSituation: ${params.situation}\nPunkte: ${params.points.join('; ')}\n\nTranskript:\n${params.transcript}`,
      },
    ],
    0.2,
    'medium',
  );
  return {
    score: Math.max(0, Math.min(100, Number(r.score ?? 0))),
    criteria: Array.isArray(r.criteria) ? r.criteria.map((c) => ({ name: String(c.name), score: Number(c.score) })) : [],
    feedbackRu: String(r.feedbackRu ?? ''),
    tipsRu: Array.isArray(r.tipsRu) ? r.tipsRu.map(String) : [],
  };
}
