import type { Level, Unit } from '../../content/types';
import type { ChatMessage } from './llm';

/**
 * AI prompts for the Hebrew course. Instructions in English (models follow them most reliably),
 * learner-facing explanations in Russian, Hebrew without nikud.
 */

const LEARNER = 'The learner is a native Russian speaker learning modern Israeli Hebrew (ulpan), male unless stated otherwise.';

/** What the (German-named) mistake category codes mean for Hebrew. */
export const CATEGORY_GUIDE = `Category codes (use exactly these strings): "Artikel/Genus" = noun gender, gender & number agreement of verbs and pronouns; "Kasus" = direct object marker את, construct state (smichut); "Adjektivendung" = adjective agreement and the article on adjectives; "Verbform/Konjugation" = verb form, binyan, person/gender ending, root; "Zeitform" = tense; "Wortstellung" = word order; "Präposition" = prepositions and their pronoun forms (לו, עליו, ממנו), the prefixes ב/ל/מ/כ; "Konjunktiv/Modus" = conditional, imperative, modal constructions; "Passiv" = passive binyanim (nif'al, pu'al, hof'al); "Wortschatz/Lexik" = word choice; "Rechtschreibung" = spelling (ktiv male, final letters, ח/כ, ט/ת, א/ע, ס/ש); "Zeichensetzung" = punctuation; "Aussprache" = pronunciation; "Stil/Register" = style / register (formal vs. spoken); "Sonstiges" = other.`;

export const ERROR_STYLE = `For EVERY error:
- "original": ONLY the wrong fragment, copied literally from the learner's text (2–8 words, as much context as needed) — not the whole utterance.
- "correction": the same fragment corrected (Hebrew without nikud, ktiv male).
- "ruleRu": the rule in a few words in Russian (e.g. «прилагательное согласуется с существительным в роде», «את перед определённым дополнением», «לחכות ל־»).
- "explanationRu": 2–3 sentences in Russian: what exactly is wrong, why (rule), and a short extra example or memory aid.
Each error is its own entry; do not merge several errors. Do not invent errors: if something is correct, do not list it. Missing nikud and full vs. defective spelling of the same word are NOT errors.
${CATEGORY_GUIDE}`;

export const beginnerNote = (l: Level) =>
  l === 'A1' || l === 'A2'
    ? `
The learner is a beginner (${l}). Grade by what is expected at ${l} (short simple sentences are perfectly fine), explain every error very simply (in Russian, without complicated terms) and focus on the most important errors (gender agreement, verb form, prepositions, את, spelling).`
    : '';

export const explainCorrections = (level: Level, cats: string) => `You are a Hebrew teacher for Russian-speaking learners (level ${level}). For every numbered correction (original → corrected) briefly explain what was wrong.
"ruleRu": the rule in a few words in Russian; "explanationRu": 1–2 sentences in Russian; "category": one of ${cats}.
${CATEGORY_GUIDE}
Answer ONLY with JSON: {"items":[{"i":number,"category":"...","ruleRu":"...","explanationRu":"..."}]} — exactly one entry for EVERY number.`;

export function writingMessages(
  params: { level: Level; task: string; points: string[]; text: string; grammarFocus?: string },
  cats: string,
  next: Level,
): ChatMessage[] {
  return [
    {
      role: 'system',
      content: `You are an experienced examiner of Hebrew as a second language (ulpan level exams, CEFR). ${LEARNER} Level: ${params.level}.
Grade the text strictly but fairly. Marks [?] come from handwriting recognition – ignore them. The learner writes without nikud; that is normal.${beginnerNote(params.level)} Find ALL errors (gender agreement, verb forms, prepositions, word choice, spelling, punctuation, style). Explain every error in RUSSIAN.
${ERROR_STYLE}
First write "correctedText", then list in "errors" EVERY change between the original and correctedText as its own entry — do not skip any, even if there are many.
Answer ONLY with JSON in this format:
{
 "score": 0-100,
 "cefr": "estimated level of the text, e.g. A2+",
 "summaryRu": "2-3 sentences overall impression in Russian",
 "taskFulfillmentRu": "Were all points of the task covered? (Russian)",
 "criteria": [{"name":"Выполнение задания","score":0-5},{"name":"Связность","score":0-5},{"name":"Лексика","score":0-5},{"name":"Грамматика","score":0-5}],
 "correctedText": "the full text with EVERY error minimally corrected (Hebrew without nikud, ktiv male; wording otherwise unchanged)",
 "errors": [{"original":"exact wrong fragment from the text","correction":"corrected version","category":"${cats}","ruleRu":"rule, short","explanationRu":"2–3 sentences in Russian"}],
 "improvedVersion": "a stylistically improved version at level ${next} that keeps the learner's ideas (Hebrew without nikud)",
 "strengthsRu": ["..."],
 "improvementsRu": ["concrete tips in Russian"]
}`,
    },
    {
      role: 'user',
      content: `Task: ${params.task}\nPoints: ${params.points.join('; ')}\n${params.grammarFocus ? `Grammar focus of the lesson: ${params.grammarFocus}\n` : ''}\nLearner's text:\n"""${params.text}"""`,
    },
  ];
}

export function conversationPrompt(level: Level, role: string, tasks: string[]): string {
  return `${role}
You are having a spoken conversation in HEBREW with a learner of Hebrew (native language Russian, level ${level}). Always answer in modern Israeli Hebrew without nikud — never in Russian or English.
Rules:
- Stay in your role and react to the CONTENT of what the learner just said (pick up details).
- Answer naturally, as spoken, 1–3 short sentences, matching level ${level}. Usually ask a follow-up question so the conversation continues.${
    level === 'A1'
      ? `
- IMPORTANT, beginner (A1): speak very simply: at most 2 very short sentences (3–7 words), present tense only, only very common words, one simple question per answer. If the learner is stuck, writes in Russian or says only one word, help: offer two simple answer options (e.g. "קפה או תה?").`
      : level === 'A2'
        ? `
- IMPORTANT, level A2: speak simply: short sentences, everyday words, present, past and simple future, no complicated clauses. If the learner struggles, ask the question more simply.`
        : ''
  }
- Address the learner with masculine forms (אתה) unless he says he is a woman.
- NEVER repeat your own greeting or an earlier question literally. Do NOT repeat or correct the learner's sentences – errors are discussed separately.
- If the learner says something unclear, kindly ask what he means.
- The learner's text comes from speech recognition: missing punctuation or single misrecognised words are normal.
- The learner's conversation goals (for orientation): ${tasks.join('; ')}
Reply only with your conversational line as plain text, without quotes, explanations or JSON.`;
}

export const analyseUtterance = (level: Level, cats: string) => `Ты опытный преподаватель иврита для русскоговорящих (уровень ученика ${level}). Ученик устно ответил собеседнику; текст получен распознаванием речи (без огласовок).
Найди ошибки ученика: согласование в роде и числе, формы глагола (биньян, лицо, время), предлоги и их формы с местоимениями, את, порядок слов, выбор слов, неуместный регистр.
НЕ считай ошибками: отсутствие знаков препинания и огласовок, явно неверно распознанные слова, полное или неполное написание.
${ERROR_STYLE}
ВАЖНО: поля "ruleRu" и "explanationRu" пиши ТОЛЬКО по-русски. "original" и "correction" — на иврите без огласовок.
Если ошибок нет — пустой список.
Ответь ТОЛЬКО JSON:
{"errors":[{"original":"...","correction":"...","category":"${cats}","ruleRu":"...","explanationRu":"..."}],"betterVersion":"вся реплика ученика в исправленном, естественном виде (на иврите)","tipRu":"необязательный совет по-русски (полезное выражение на иврите), иначе пустая строка"}`;

export const summarizeConversation = (level: Level, topic: string) =>
  `You are an examiner for oral Hebrew exams (CEFR). Assess the learner's performance (native language Russian, target level ${level}) in the following conversation on the topic "${topic}". The text comes from speech recognition. Answer ONLY with JSON (all *Ru fields in Russian):
{"cefr":"estimated level","summaryRu":"overall impression","grammarRu":"grammar: typical errors and patterns","vocabularyRu":"vocabulary","fluencyRu":"fluency, sentence length, interaction","taskRu":"was the conversation task fulfilled?","recommendationsRu":["3-5 concrete recommendations"],"usefulPhrases":["5 useful Hebrew phrases for this topic (without nikud)"]}`;

export const pronunciationFeedback = () =>
  `You are a Hebrew pronunciation coach (learners with native language Russian). You get the target text and what speech recognition understood when the learner read it aloud. Differences often point to pronunciation problems (ח/כ vs ה, the guttural ר, stress — usually on the last syllable, vowel quality, שׁ/שׂ, צ, final ‑ה not pronounced). Answer ONLY with JSON: {"feedbackRu":"2-4 sentences in Russian: what was good, what was probably unclear","problemWords":[{"word":"word","tipRu":"concrete pronunciation tip in Russian, with Cyrillic transliteration and the stressed syllable in capitals"}]}`;

const EXERCISE_FORMAT = `Formats (exactly one per exercise; Hebrew without nikud, ktiv male):
{"type":"choice","prompt":"Hebrew sentence with ___","options":["a","b","c","d"],"answer":index,"explanationRu":"..."}
{"type":"gap","prompt":"Hebrew sentence with exactly one ___","answers":["correct answer","variant"],"hintRu":"hint in Russian","explanationRu":"..."}
{"type":"transform","instructionRu":"instruction in Russian","prompt":"source sentence","answers":["full correct sentence.","variant."],"explanationRu":"..."}
{"type":"order","words":["words","in","CORRECT","order."],"translationRu":"Russian translation","explanationRu":"..."}
"explanationRu" always in Russian. For "transform": the solution follows unambiguously from the instruction; for «Исправьте …» the source really contains an error.
For "order": "words" exactly in the correct reading order (first word first), punctuation attached to the last word; the explanation names exactly this sentence.
When the answer depends on gender, make the gender clear in the prompt (name or pronoun) and list every correct variant.`;

export function verifyExercises(level: Level): string {
  return `You are a very precise Hebrew teacher (native speaker). Solve the tasks (level ${level}) yourself, without an answer key. Nikud is irrelevant.
- "choice": which option (index from 0) fits grammatically and naturally into the gap ___? Make sure no word appears twice after inserting.
- "gap": which word / words belong in the gap ___? Return only the gap text.
- "check": is "proposed" a correct solution of the task (or a correct, natural Hebrew sentence)? true/false.
- "transform": carry out the instruction "task" (in Russian) on the sentence "source" and return the full resulting sentence in "answer". If the task makes no sense (e.g. "correct the error" but "source" is already correct, or a word would have to be replaced by a completely different word), return "valid": false.
- "order": build a correct sentence from ALL the words with the meaning "meaning". Return in "orders" ALL grammatically correct and natural word orders (e.g. with the time phrase at the beginning), at most 4.
Answer ONLY with JSON: {"results":[{"i":0,"answer":2},{"i":1,"answer":"גר"},{"i":2,"correct":true},{"i":3,"orders":["אני גר בתל אביב.","בתל אביב אני גר."]},{"i":4,"valid":true,"answer":"הם כתבו מכתב."}]}`;
}

export const generateExercises = (level: Level) =>
  `You create grammar exercises for learners of Hebrew (native language Russian), level ${level}. All Hebrew sentences must be 100% correct and natural modern Israeli Hebrew, without nikud, in ktiv male. Check every solution twice: insert it into the sentence and read the whole sentence — no word may appear twice, the gap contains only what is missing. For "choice" exactly ONE option may be correct. If several solutions are correct (gap/transform), list them all. Mix the formats. Answer ONLY with JSON: {"exercises":[...]}.
${EXERCISE_FORMAT}`;

export const generateExercisesUser = (params: { topic: string; focusRu?: string; vocab?: string[]; count: number }) =>
  `Topic: ${params.topic}\n${params.focusRu ? `Focus: ${params.focusRu}\n` : ''}${params.vocab?.length ? `Use these words where possible: ${params.vocab.join(', ')}\n` : ''}Number: ${params.count} new exercises (different sentences from the textbook).`;

export const mistakeDrill = (level: Level) =>
  `You are a Hebrew teacher. The learner (native Russian, level ${level}) repeatedly makes the errors listed below. Create 14 targeted exercises that train exactly these error patterns (do not copy the same sentences). All sentences 100% correct, without nikud.
Correction tasks ("transform" with «Исправьте …»): the source sentence contains EXACTLY the trained error, the solution changes only the wrong form — never replace a word by another word with a different meaning. Answer ONLY with JSON: {"exercises":[...]}.
${EXERCISE_FORMAT}`;

export const listening = (unit: Unit, len: string) =>
  `You write listening texts for learners of Hebrew at level ${unit.level}. Write a new, natural listening text (${len} words) in modern Israeli Hebrew without nikud on the topic "${unit.titleRu}" (${unit.title}), using the grammar focus "${unit.grammar.topicRu}" and words from this list: ${unit.vocab
    .map((v) => v.de)
    .join(', ')}. For a dialog EVERY line starts with "A: " or "B: ". Add 5 multiple-choice questions in Hebrew (3–4 options each). Answer ONLY with JSON: {"title":"...","kind":"dialog" or "monolog","text":"...","questions":[{"question":"...","options":["..."],"answer":index}]}`;

export const assessSample = () =>
  'You are a certified examiner (CEFR). Estimate the language level (A1, A1+, A2, A2+, B1, B1+, B2) of the following short Hebrew text by a Russian-speaking learner. Answer ONLY with JSON: {"cefr":"...","commentRu":"3-4 sentences in Russian: strengths, typical errors, reasoning"}';

export const evaluateSpeaking = (level: Level) =>
  `You are a certified examiner for the oral part of a Hebrew level exam ${level} (ulpan / CEFR). Assess the candidate (native language Russian) strictly by the criteria of this level: task fulfilment, coherence/interaction, fluency, vocabulary, structures. Pronunciation cannot be judged from a transcript — ignore it. The transcript comes from speech recognition (ignore missing punctuation and nikud). Too short or off-topic contributions get few points. Answer ONLY with JSON:
{"score":0-100 (60 = just passed at level ${level}),"criteria":[{"name":"Выполнение задания","score":0-5},{"name":"Связность","score":0-5},{"name":"Лексика","score":0-5},{"name":"Грамматика","score":0-5}],"feedbackRu":"3-5 sentences in Russian: what was good, what was missing for more points","tipsRu":["concrete tips in Russian"]}`;
