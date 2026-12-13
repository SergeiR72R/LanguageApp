# Brief: Hebrew course A1–B1 (repo /home/user/LanguageApp)

The app is a personal language trainer for Russian speakers (React + TS). It has a complete German course; now a
**Hebrew course A1 → B1** is added with the same depth. The learner (an adult man, native Russian, currently around
A1: knows some letters and a few words) must really reach B1 (roughly ulpan levels Aleph → Bet). All explanations for
the learner are in **Russian**; all learning material is in **modern Israeli Hebrew** (natural everyday usage, not
biblical). Content must be original (no copying of textbooks).

## Read first
- `src/content/types.ts` — the schema. **The Hebrew course uses the same types**: fields named `de` / `...De` hold
  HEBREW text (historical names). Follow the schema exactly.
- German examples of the format: `src/content/a1/u01.ts` (letters unit with `phonics`), `src/content/a1/u08.ts`,
  `src/content/a1/words/u08.ts`, `src/content/a1/more/u08.ts`, `src/content/b1/u01.ts`, `src/content/b1/more/u01.ts`,
  `src/content/exams/a2-1.ts`, `src/content/rektion/a2.ts`.
- The test your files must pass: `src/content/he/he.test.ts` → run `npx vitest run src/content/he`.

## Files (all under `src/content/he/`)
- `<lvl>/uNN.ts` → `export const unit: Unit = {...}`, `id: '<lvl>-NN'`, `level: 'A1'|'A2'|'B1'`, `order: N`
  (`lvl` = `a1`, `a2`, `b1`; NN = 01..20). Import: `import type { Unit } from '../../types';`
- `<lvl>/words/uNN.ts` → `export const words: VocabItem[] = [...]` (extra word bank). Import `'../../../types'`.
- `<lvl>/more/uNN.ts` → `export const more: UnitMore = {...}` (extra exercises, reading, listening). Import `'../../../types'`.
- `exams/<lvl>-<n>.ts` → `export const exam: MockExam` with `id: '<lvl>-exam-<n>'` (2 per level).
- `rektion/<lvl>.ts` → `export const rektion: RektionItem[]` (verbs with their prepositions).
- `placement.ts` → `export const placementItems: PlacementItem[]`.

## Hebrew writing conventions (important — the app grades typed answers by comparing text)
- **Spelling: always ktiv male** (full spelling as in everyday Israeli writing: `שולחן`, `חולצה`, `דיברתי`, `מילה`,
  `תיק`). When nikud is added, it is added ON TOP of the full spelling (as in modern ulpan books):
  `שׁוּלְחָן`, `חוֹלְצָה`, `דִּיבַּרְתִּי`, `מִילָּה`. The app strips nikud before comparing, so the unpointed form of every
  answer must be exactly what a learner types on a Hebrew keyboard.
- **Nikud (vowel points)**:
  - A1: FULL nikud on all Hebrew text the learner reads (vocab `de` and `example`, grammar examples, exercise prompts and
    options, texts, questions, readAloud, phonics). Answers in `answers`/`gapAnswer` may be with or without nikud.
  - A2: nikud on vocab items (`de`, `example`), grammar examples, phonics-like notes and new/hard words; reading and
    listening texts, exercises and questions WITHOUT nikud (ktiv male).
  - B1: no nikud (the `pronRu` transliteration gives the pronunciation). Exception: a word whose reading is ambiguous
    may get nikud in vocab `de`.
  - Nikud must be CORRECT (dagesh, shva, kamatz/patach, holam male `וֹ`, shuruk `וּ`, shin/sin dot). If unsure of a
    form, choose a different, common word.
- **Transliteration `pronRu`** (REQUIRED for every vocab item in all levels, also word banks, phonics examples):
  Cyrillic, syllables with hyphens, stressed syllable in CAPITALS: `ша-ЛОМ`, `то-ДА ра-БА`, `бэ-ва-ка-ША`,
  `лиф-ГОШ`. Conventions: ה → Latin «h» (`hа-БА-йт`, `hу`), ח and כ/ך without dagesh → «х»,
  כּ → «к», ק → «к», ע/א → not written (apostrophe only between two vowels: `ми-ша-'А-ле`), ר → «р» (note once in
  unit 1 that it is a guttural r), שׁ → «ш», שׂ/ס → «с», צ → «ц», ט/ת → «т», ו consonant → «в», י consonant → «й»,
  segol/tsere → «э» (after a consonant at word start you may write «е» only for «йе»), patach/kamatz → «а», holam → «о»,
  hirik → «и», kubutz/shuruk → «у», vocal shva → «э» (`бэ-ва-ка-ША`) or omitted if silent, ג׳ → «дж», ז׳ → «ж»,
  צ׳ → «ч». Most Hebrew words are stressed on the LAST syllable; mark exceptions carefully (`БА-йт`, `ЙЕ-лед`,
  `СЭ-фэр`, `МА-им`, `ШЭ-мэш`, segolates and `-ַיִם` endings).
- **Gender**: Hebrew nouns need `gender: 'm' | 'f'` (test enforces), `plural` = full plural form with nikud
  (`סְפָרִים`; irregular plurals especially important: `נָשִׁים`, `אֲנָשִׁים`, `עָרִים`, `שָׁנִים`). Adjectives: `forms`
  with the 4 forms (`גָּדוֹל, גְּדוֹלָה, גְּדוֹלִים, גְּדוֹלוֹת`). Verbs: `de` = infinitive (`לִכְתּוֹב`); `root` = `כ-ת-ב`;
  `forms` = binyan + present forms (A1), + past/future 3rd person (A2/B1), e.g.
  `פָּעַל; כּוֹתֵב, כּוֹתֶבֶת, כּוֹתְבִים, כּוֹתְבוֹת; עָבָר: כָּתַב; עָתִיד: יִכְתּוֹב`. No German `article` field ever.
- The learner is male. In first-person sentences use masculine forms unless a female speaker is clear from the
  context. In exercises where gender changes the answer, the prompt must make the gender clear (name, pronoun,
  "(היא)", or Russian hint), and `answers` must list every correct variant.
- Punctuation: Hebrew uses . , ? ! as usual; do not use Latin quote marks inside Hebrew sentences unless needed
  (prefer «» or "" consistently). Use geresh `׳` for ג׳ ז׳ צ׳ and abbreviations, gershayim `״` (e.g. `ת״א`, `בי״ס`).
- Speaker lines in dialogs: every line starts with `A: ` / `B: ` (Latin letter + colon + space), then Hebrew.
  Discussions in `more`/exams may use `C: ` / `D: `.
- `speaking.aiRole` and exam `aiRole`: in **English** (instructions for the AI partner: who it is, situation, to speak
  simple Hebrew at the level). `opener`: the AI's first line in Hebrew (A1 with nikud). `scenarioRu`, `tasksRu`: Russian.
- Unit `title`: Hebrew (with nikud at A1/A2); `titleRu` Russian. `grammar.topic`: Hebrew name of the topic
  (`בִּנְיַן פִּיעֵל — הוֹוֶה`), `topicRu` Russian.
- Tasks of type `tf`: leave `tfLabels` out — the app shows «נָכוֹן / לֹא נָכוֹן» by default for Hebrew.
- Instructions (`instructionDe`) in Hebrew (A1: very simple + nikud, e.g. `קִרְאוּ אֶת הַטֶּקְסְט וְעִנוּ עַל הַשְּׁאֵלוֹת.`),
  `instructionRu` Russian.

## Content rules (same depth as the German course)
- Hebrew must be 100 % correct, natural, and **strictly within the level** (use only grammar taught in this or earlier
  units in the core material; see curriculum). Unknown words in texts should be rare and guessable.
- Russian explanations: simple, friendly, step by step, with many examples; explain every term ("биньян — модель, по
  которой из корня строится глагол"). Point out typical mistakes of Russian speakers (no "to be" in the present, gender
  of verbs in the present and of "you", את before a definite object, prefixes ב/ל/מ/ו/ה/ש written together with the
  word, stress on the last syllable, ח vs ה, the article merging into ב/ל/כ: `בַּבַּיִת`, not `בְּהַבַּיִת`).
  `grammar.explanationRu`: 700–1800 characters (A1), 900–2200 (A2/B1); simple markdown (**bold**, "- " lists, blank
  lines); a `table` is recommended (conjugation tables!). Hebrew words inside Russian text are fine.
- `grammar.examples`: 5–8, Hebrew + Russian. `grammar.exercises`: 12, mixed types (choice, gap, transform, order).
- Every exercise needs `explanationRu` (Russian, 1–2 sentences: why).
- Gap: exactly one `___`; list ALL acceptable answers (with and without an optional word, both genders if the prompt
  allows both, short/long spelling variants if both are common). Choice: exactly ONE correct option, options unique
  (also after removing nikud!). Order: chunks in correct reading order, ≥ 4 chunks, punctuation attached to the last
  chunk; avoid sentences with two possible orders. Transform: instruction in Russian, e.g. «Поставьте в прошедшее
  время», «Сделайте женский род», «Замените на местоимение».
- **Audio exercises** (the app plays the Hebrew `audio` text with a Hebrew TTS voice):
  - `{ type: 'choice', audio: 'שָׁלוֹם', prompt: 'Что вы слышите?', options: [...], answer, explanationRu }`
  - dictation: `{ type: 'gap', audio: 'בַּיִת', prompt: 'Напишите слово, которое слышите: ___', answers: ['בית'] }`
  - numbers: `{ type: 'gap', audio: 'שְׁלוֹשׁ', prompt: 'Напишите число цифрами: ___', answers: ['3'] }`
  - With `audio`, `prompt` may be a short Russian question. `audio` must be Hebrew (with nikud — helps the TTS).
  A1: 3–4 of the 12 core and 5–7 of the 20 extra exercises are audio exercises; A2: 2 core / 3–4 extra; B1: 1 / 2.
- Vocab (unit.vocab): exactly 20 items, theme-related, no duplicates within the course (check with grep in
  `src/content/he` before adding — compare without nikud). Example sentences short (A1: 3–7 words, A2 4–10, B1 6–14).
- Listening (unit.listening): A1 40–100 words, A2 80–150, B1 140–250 (Hebrew words; prefixes are attached so texts
  look short — that is fine). Dialog lines `A: `/`B: ` only. 5 MCQ questions (A1 units 1–6: questions may be in
  Russian; from unit 7 in Hebrew with nikud). Options short.
- Writing: A1 `minWords` 15–30 (note, SMS, short message, form-like text), A2 35–60 (e-mail, message, short post),
  B1 60–100 (e-mail, letter, forum post with opinion). `points` 3 items (Hebrew), `usefulPhrases` 5–8 (Hebrew),
  `taskRu` explains the task in Russian, `taskDe` = the task in Hebrew.
- Speaking: `readAloud` 3–5 sentences (A1: 3–6 words each, with nikud), `tasksRu` 3–4, `aiRole` English (see above),
  the AI speaks simply at the level (A1: very short sentences, offers two options if the learner is stuck).
- Word banks (words/uNN.ts): A1 20–26 items, A2 45–55, B1 62–72; theme-related, not duplicating core vocab or other
  banks (grep `src/content/he` without nikud: e.g. `grep -rn "ספר" src/content/he` – remember the files contain nikud,
  so also grep a distinctive pointed form). Every item: `gender` for nouns, `pronRu`, `example` + `exampleRu`. A1 and
  A2 banks with nikud on `de` and `example`; B1 without.
- More (more/uNN.ts):
  - `exercises`: 20, easy → harder, on the unit grammar + 3 review items of earlier units; include audio exercises.
  - `reading`: 2 texts with exam-style tasks (A1: notes, signs, SMS, ads, short e-mails, 40–120 words per reading;
    A2: 70–200; B1: 150–320 — articles, blog posts, letters, ads, forum posts). Every task item needs `explanationRu`.
    Task kinds: `tf`, `mc` (≥ 3 options), `match` (with `options`). 
  - `listening`: 2 texts (A1 30–90 words, A2 60–160, B1 120–260), `playCount` 2 for A1/A2, 1 or 2 for B1; tasks tf/mc
    with explanationRu; `situation` in Hebrew. Kinds: monolog (announcement, voicemail, radio), dialog, discussion.
- Units with **steps** in the curriculum must set `steps` exactly as given.

## Curriculum A1 (20 units) — ulpan Aleph, first part
Units 1–4 are letters & reading units: `steps: ['phonics', 'vocab', 'grammar', 'listening', 'speaking', 'test']`,
a `phonics` lesson (see below), `grammar` = reading rules with mostly audio exercises, `writing` present in data
(minWords 12, very simple) but not shown, `speaking.aiRole: ''` (read-aloud only, `readAloud` 5 short items),
`more` with ≥ 18 exercises (mostly audio: hear & choose, "which letter is this", dictation, "как читается"),
`reading: []`, `listening` ≥ 1 short text.
**Phonics in Hebrew**: the app shows every `grapheme` in print AND automatically in handwritten cursive (כתב יד) next
to it, so `noteRu` should describe the cursive shape when it differs a lot from print (א, ג, ד, ה, ז, ט, כ, ל, מ, ס, ע,
פ, צ, ק, ת …: «прописная א похожа на …»). `say`: what the TTS should say when the tile is clicked — the letter name
with nikud (`אָלֶף`, `בֵּית`, `גִּימֶל`…) or, for vowel tiles, a syllable (`בָּ`, `מִי`). `soundRu`: the sound in
Russian terms. `examples`: 2–4 SHORT words (with nikud) that contain the letter, `pronRu` for each.
1. **אָלֶף־בֵּית (1)** — Hebrew writes right to left; only consonants are letters, vowels are dots/lines (nikud);
   first letters: א בּ ב ג ד ה ו ז ח ט י (with vowel "а" — kamatz/patach — so syllables can be read: בָּא, דָּג, גַּג).
   Letter names. Print vs cursive (handwriting: Israelis write by hand in cursive; we read print, write cursive).
   Vocab: first words and greetings (שָׁלוֹם, תּוֹדָה, כֵּן, לֹא, בְּבַקָּשָׁה, אַבָּא, אִמָּא, …). Grammar topic:
   «Направление письма, первые буквы, звук а».
2. **אָלֶף־בֵּית (2)** — כּ כ ך ל מ ם נ ן ס ע פּ פ ף צ ץ ק ר שׁ שׂ ת; the 5 final forms (ך ם ן ף ץ) at word end;
   dagesh changes ב/כ/פ (б/в, к/х, п/ф); similar sounds (ט/ת, כ/ק, ס/שׂ, ח/כ, א/ע). Vocab: numbers 0–10 (counting
   forms: אֶפֶס, אַחַת, שְׁתַּיִם, …) + a few words. Grammar topic: «Остальные буквы, конечные формы, дагеш».
3. **נִיקּוּד** — all vowels: a (ַ ָ), e (ֶ ֵ), i (ִ, ִי), o (ֹ, וֹ), u (ֻ, וּ), shva (silent/«э»), hataf vowels;
   ו and י as vowel letters (וֹ, וּ, ִי); stress (mostly last syllable). Reading syllables and words. Vocab: people,
   family basics, simple nouns. Grammar topic: «Огласовки и чтение слогов». Tiny phrases: מָה שְׁלוֹמְךָ? 
4. **קְרִיאָה בְּלִי נִיקּוּד וּכְתַב יָד** — reading without nikud (ktiv male, how ו/י help, common word shapes);
   similar-looking letters in print and in cursive (ב/כ, ד/ר/ך, ה/ח/ת, ו/ז/ן, ט/מ, ס/ם, ע/צ); letters with geresh
   ג׳ ז׳ צ׳ for loan words (גִּ׳ירָפָה, ז׳ָקֶט, צִ׳יפְּס); first sentences: אֲנִי …, זֶה …. Vocab: everyday objects &
   loan words (טֶלֶפוֹן, קָפֶה, אוֹטוֹבּוּס …). Grammar topic: «Чтение без огласовок, похожие буквы, письменный шрифт».
5. **שָׁלוֹם! אֲנִי …** — introducing oneself. Personal pronouns (אֲנִי, אַתָּה, אַתְּ, הוּא, הִיא, אֲנַחְנוּ, אַתֶּם,
   אַתֶּן, הֵם, הֵן); no verb "to be" in the present (אֲנִי סְטוּדֶנְט); מָה שִׁמְךָ/שְׁמֵךְ? מֵאַיִן אַתָּה? אֲנִי מֵרוּסְיָה;
   question words מִי, מָה, אֵיפֹה, מֵאַיִן.
6. **מִסְפָּרִים, גִּיל, טֶלֶפוֹן** — numbers 0–20 (counting / feminine forms), age (בֶּן כַּמָּה אַתָּה? אֲנִי בֶּן …/בַּת …),
   phone number, address; זֶה / זֹאת / אֵלֶּה; יֵשׁ / אֵין.
7. **הַמִּשְׁפָּחָה שֶׁלִּי** — family. Possession: שֶׁל + pronoun (שֶׁלִּי, שֶׁלְּךָ, שֶׁלָּךְ, שֶׁלּוֹ, שֶׁלָּהּ …); יֵשׁ לִי / אֵין לִי;
   yes/no questions with intonation and הַאִם (passive).
8. **הַבַּיִת וְהַדִּירָה** — home, rooms, furniture. Gender of nouns (‑ָה, ‑ת = f), plural ‑ִים / ‑וֹת, definite article
   הַ־, adjective after the noun with agreement, הַבַּיִת הַגָּדוֹל (article on both).
9. **אוֹכֶל וּשְׁתִיָּה** — food & drinks. Present tense, binyan pa'al regular (אוֹכֵל, אוֹכֶלֶת, אוֹכְלִים, אוֹכְלוֹת) +
   ל״ה verbs (שׁוֹתֶה, רוֹצֶה, קוֹנֶה); אוֹהֵב/רוֹצֶה + infinitive (לֶאֱכוֹל, לִשְׁתּוֹת).
10. **בַּסּוּפֶּרְמַרְקֶט וּבַשּׁוּק** — shopping, prices (₪ שְׁקָלִים), numbers to 100, כַּמָּה זֶה עוֹלֶה?; direct object
    marker אֶת before definite objects (אֲנִי קוֹנֶה אֶת הַלֶּחֶם vs אֲנִי קוֹנֶה לֶחֶם).
11. **הַיּוֹם שֶׁלִּי** — time (מָה הַשָּׁעָה? שָׁלוֹשׁ וָחֵצִי, רֶבַע לְ…), daily routine; prefixes בְּ, לְ, מִ, וְ, and the
    article inside them (בַּבֹּקֶר, לַעֲבוֹדָה, מֵהַבַּיִת); בְּשָׁעָה …
12. **בָּעִיר** — places, directions: אֵיפֹה …? prepositions of place (לְיַד, מוּל, בֵּין, עַל, מִתַּחַת לְ, לִפְנֵי,
    אַחֲרֵי); יָמִינָה / שְׂמֹאלָה / יָשָׁר; צָרִיךְ + infinitive.
13. **תַּחְבּוּרָה** — bus, train, taxi, tickets. Motion verbs ע״ו in present (בָּא, גָּר, קָם, שָׁב) and הוֹלֵךְ, נוֹסֵעַ,
    חוֹזֵר; לְ / אֶל / מִ / בְּ with places and vehicles (נוֹסֵעַ בָּאוֹטוֹבּוּס לְתֵל אָבִיב).
14. **פְּנַאי וְתַחְבִּיבִים** — hobbies. Binyan pi'el present (מְדַבֵּר, מְטַיֵּיל, מְבַשֵּׁל, מְשַׂחֵק) + modal-like
    verbs/words (יָכוֹל, צָרִיךְ, רוֹצֶה, אוֹהֵב + infinitive); גַּם, רַק, אֲבָל.
15. **בְּגָדִים וּצְבָעִים** — clothes & colours; colour adjectives with agreement (אָדוֹם, אֲדוּמָּה, …); אֵיזֶה / אֵיזוֹ /
    אֵילוּ; זֶה / זֹאת + adjective vs הַ… הַזֶּה.
16. **הַגּוּף וְהַבְּרִיאוּת** — body, doctor. כּוֹאֵב לִי / כּוֹאֶבֶת לִי; לְ + pronoun suffixes (לִי, לְךָ, לָךְ, לוֹ, לָהּ,
    לָנוּ, לָכֶם, לָהֶם); יֵשׁ לִי חֹם; קוּפַּת חוֹלִים.
17. **עֲבוֹדָה וּמִקְצוֹעוֹת** — professions m/f (רוֹפֵא/רוֹפְאָה, מוֹרֶה/מוֹרָה, מְהַנְדֵּס/מְהַנְדֶּסֶת), workplace;
    binyan hif'il present (מַתְחִיל, מַסְבִּיר, מַזְמִין, מֵבִין); עוֹבֵד בְּ… / בְּתוֹר.
18. **יָמִים, חוֹדָשִׁים, מֶזֶג אֲוִויר** — days, months, dates, seasons, weather; past tense of הָיָה (הָיִיתִי, הָיָה,
    הָיְתָה …) and הָיָה לִי; אֶתְמוֹל, לִפְנֵי שָׁבוּעַ.
19. **חַגִּים וְהַזְמָנוֹת** — Shabbat, holidays, birthday, invitations (accept/decline). Past tense pa'al, full
    paradigm (כָּתַבְתִּי … כָּתְבוּ) for regular verbs; אֶת + pronoun suffixes (אוֹתִי, אוֹתְךָ, אוֹתָךְ, אוֹתוֹ, אוֹתָהּ …).
20. **חֲזָרָה וּמִבְחָן A1** — review: sentence types, gender & number agreement, present tense, past of pa'al,
    prepositions; forms, notes, signs, short messages.

## Curriculum A2 (20 units) — ulpan Aleph, second part
1. **קוֹרוֹת חַיִּים** — biography. Past tense pa'al review + ל״ה and ע״ו in the past (קָנִיתִי, רָצִיתִי, גַּרְתִּי, קַמְתִּי).
2. **יַלְדוּת וְזִכְרוֹנוֹת** — childhood. Past tense pi'el (דִּיבַּרְתִּי, טִיַּילְתִּי) and hif'il (הִתְחַלְתִּי, הִזְמַנְתִּי);
   habitual past הָיִיתִי + present participle (הָיִיתִי הוֹלֵךְ).
3. **מִשְׁפָּחָה וְיַחֲסִים** — relationships. עִם + suffixes (אִיתִּי, אִיתְּךָ, אִיתּוֹ …), שֶׁל + suffixes review;
   reasons: כִּי, בִּגְלַל, בִּגְלַל שֶׁ…, לָמָּה? — כִּי …
4. **דִּירָה וּמַעֲבָר דִּירָה** — renting, moving. Future tense pa'al (אֶכְתּוֹב, תִּכְתּוֹב, יִכְתּוֹב …), אֶגְמוֹר; future of
   הָיָה (אֶהְיֶה, יִהְיֶה).
5. **סֵדֶר יוֹם וְעֲבוֹדוֹת בַּיִת** — household. Binyan hitpa'el present & past (מִתְלַבֵּשׁ, מִתְרַחֵץ, מִתְחַתֵּן,
   הִתְלַבַּשְׁתִּי), reflexive meaning.
6. **בְּמִסְעָדָה** — ordering, complaining. Construct state סְמִיכוּת (כּוֹס קָפֶה, בֵּית סֵפֶר, חֲדַר שֵׁינָה; article on
   the second word: בֵּית הַסֵּפֶר; feminine ‑ָה → ‑ַת: אֲרוּחַת בּוֹקֶר).
7. **קְנִיּוֹת וּבְגָדִים** — comparative and superlative (יוֹתֵר … מִ…, פָּחוֹת … מִ…, הֲכִי, כְּמוֹ); numbers with gender
   (שְׁלוֹשָׁה סְפָרִים / שָׁלוֹשׁ חוּלְצוֹת).
8. **עִיר וּכְפָר** — relative clauses with שֶׁ… (הַבַּיִת שֶׁאֲנִי גָּר בּוֹ — resumptive pronoun), שֶׁ in general.
9. **בְּרִיאוּת** — doctor, pharmacy, sick note. Future of pi'el and hif'il (אֲדַבֵּר, אַזְמִין); מוּתָּר, אָסוּר, צָרִיךְ,
   חַיָּיב, כְּדַאי + infinitive.
10. **עֲבוֹדָה** — job search light, workday. Conditions and time: אִם + future (אִם יִהְיֶה זְמַן, נֵלֵךְ), כְּשֶׁ… .
11. **לִימוּדִים** — courses, ulpan. Verbs with fixed prepositions (מְחַכֶּה לְ, חוֹשֵׁב עַל, מְדַבֵּר עִם, מְפַחֵד מִ,
    מִתְעַנְיֵין בְּ, עוֹזֵר לְ, מְבַקֵּשׁ מִ, שׁוֹאֵל אֶת) + inflected prepositions (עָלָיו, מִמֶּנּוּ, בּוֹ, לוֹ).
12. **טִיּוּלִים וְחוּפְשָׁה** — trip planning, hotel. Future tense (all forms, also פ״נ/ל״ה: נִסַּע, נִרְאֶה); direction
    ‑ָה (הַבַּיְתָה, צָפוֹנָה), לְ / אֶל / עַד.
13. **תַּחְבּוּרָה וּתְנוּעָה** — car, train, delays. Imperative (positive: כְּתוֹב! תִּכְתְּבִי! — and the spoken future
    form תִּכְתּוֹב!; negative: אַל + future: אַל תִּדְאַג); polite requests (אֶפְשָׁר לְ…? תּוּכַל לְ…?).
14. **תִּקְשׁוֹרֶת** — phone, internet, messages. Indirect speech: אָמַר שֶׁ…, שָׁאַל אִם…, שָׁאַל מָתַי/אֵיפֹה… (tense kept).
15. **חַגִּים וּמַתָּנוֹת** — gifts. אֶת + suffixes (אוֹתוֹ, אוֹתָהּ, אוֹתָם) vs לְ + suffixes (לוֹ, לָהּ, לָהֶם) with
    giving/telling verbs (נָתַתִּי לָהּ אוֹתוֹ).
16. **סְפּוֹרְט וּפְנַאי** — time expressions: לִפְנֵי, אַחֲרֵי, מֵאָז, כְּבָר, עֲדַיִין, עוֹד לֹא, בְּעוֹד, בְּמֶשֶׁךְ, כְּבָר
    … שָׁנִים (present for "уже X лет").
17. **טֶבַע וּסְבִיבָה** — weather, recycling, saving water. Binyan nif'al (introduction: נִפְתָּח, נִסְגַּר, נִכְנָס,
    נִשְׁאָר) present & past.
18. **מִשְׂרָדִים וְשֵׁירוּתִים** — bank, post office, משרד הפנים, ביטוח לאומי. Purpose: כְּדֵי לְ / כְּדֵי שֶׁ…,
    בִּשְׁבִיל; formal requests.
19. **תָּכְנִיּוֹת וַחֲלוֹמוֹת** — plans & wishes: future review, הָיִיתִי רוֹצֶה, אֲנִי מְקַוֶּוה שֶׁ…, אוּלַי, בֶּטַח.
20. **חֲזָרָה וּמִבְחָן A2** — review: all tenses of pa'al/pi'el/hif'il/hitpa'el, שֶׁ‑clauses, אִם/כְּשֶׁ, smichut,
    comparison; exam-like reading, listening, e-mail, planning together.

## Curriculum B1 (20 units) — ulpan Bet (texts without nikud)
1. **עֲלִיָּה וְקְלִיטָה** — immigration, life in Israel. The 7 binyanim overview (meaning patterns), past/present/future
   review.
2. **עֲבוֹדָה וּקְרִיֵּרָה** — job interview, CV. Hitpa'el past & future fully (הִתְקַבַּלְתִּי, אֶתְכּוֹנֵן);
   metathesis (הִסְתַּדֵּר, הִצְטַלֵּם).
3. **דִּיּוּר** — renting, neighbours, building committee. Nif'al full (past/present/future, אֶכָּנֵס); passive meaning.
4. **רְפוּאָה** — health system. Passive binyanim pu'al and hof'al (participles: מְסוּדָּר, מוּזְמָן, מוּכָן; past
   סוּדַּר, הוּזְמַן).
5. **חִינּוּךְ** — school, university. Verbal nouns שֵׁם פְּעוּלָּה (כְּתִיבָה, לִימּוּד, הַזְמָנָה, הִתְנַהֲגוּת).
6. **תִּקְשׁוֹרֶת וַחֲדָשׁוֹת** — news. Indirect speech (advanced), reporting verbs (סִיפֵּר, הוֹדִיעַ, טָעַן, הִסְבִּיר),
   smichut with suffixes and double smichut.
7. **צְרִיכָה וְכֶסֶף** — consumption, shopping online. Numbers: hundreds/thousands, percentages, dates; numbers in
   smichut (שְׁלוֹשֶׁת הַיְּלָדִים).
8. **סְבִיבָה** — environment. Conditionals: real (אִם + future/present) and unreal (אִילוּ / לוּ … הָיִיתִי …,
   אִם הָיִיתִי יוֹדֵעַ, הָיִיתִי בָּא).
9. **תַּרְבּוּת וּמָסוֹרֶת** — culture, traditions. Relative clauses advanced (שֶׁ + preposition + resumptive pronoun:
   הָאִישׁ שֶׁדִּיבַּרְתִּי אִיתּוֹ, הָעִיר שֶׁגַּרְתִּי בָּהּ), הַ… שֶׁ…
10. **טֶכְנוֹלוֹגְיָה** — technology. Connectors: לַמְרוֹת שֶׁ…, אַף עַל פִּי שֶׁ…, מִכֵּיוָן שֶׁ…, לָכֵן, לְפִיכָךְ,
    אֲבָל / אוּלָם, בְּנוֹסָף.
11. **תַּיָּירוּת** — travel. Weak root groups in all tenses: פ״נ (נָסַע–יִסַּע, נָפַל), ל״ה (קָנָה–יִקְנֶה), ע״ו (קָם–יָקוּם),
    פ״י (יָשַׁב–יֵשֵׁב, יָצָא–יֵצֵא).
12. **יְחָסִים וּרְגָשׁוֹת** — feelings. Verbs with prepositions advanced (מִתְגַּעְגֵּעַ לְ, מְקַנֵּא בְּ, כּוֹעֵס עַל,
    סוֹמֵךְ עַל, מִתְאַהֵב בְּ); reciprocal זֶה אֶת זֶה, reflexive עַצְמִי / בְּעַצְמִי.
13. **עִיר וְתַחְבּוּרָה צִיבּוּרִית** — urban life. Impersonal sentences (אֶפְשָׁר, כְּדַאי, אָסוּר, צָרִיךְ, חֲבָל),
    impersonal 3rd plural (אוֹמְרִים שֶׁ…, מְסַפְּרִים), אֵין + infinitive.
14. **הַמִּטְבָּח הַיִּשְׂרְאֵלִי** — food culture. Possessive suffixes on nouns (formal: בֵּיתִי, אִשְׁתּוֹ, עִירָם) vs שֶׁל.
15. **סְפּוֹרְט וְאוֹרַח חַיִּים** — healthy lifestyle. Adverbs: בְּ + noun (בִּמְהִירוּת, בְּשֶׁקֶט, בִּזְהִירוּת), לְאַט,
    הַרְבֵּה, מְאוֹד, כָּל כָּךְ, דַּי.
16. **כֶּסֶף וּבַנְקִים** — bank, loans, salary slip. Gender agreement of numbers fully (masc./fem. 1–1000 with nouns),
    ordinals (רִאשׁוֹן…עֲשִׂירִי), fractions.
17. **הִיסְטוֹרְיָה וְחֶבְרָה** — history. Time clauses: לִפְנֵי שֶׁ…, אַחֲרֵי שֶׁ…, עַד שֶׁ…, בְּזְמַן שֶׁ…, מֵאָז שֶׁ…;
    habitual past הָיָה + participle.
18. **זְכוּיוֹת בָּעֲבוֹדָה** — rights at work, formal letters. Formal register, nominalisation, גַּם … וְגַם, לֹא רַק …
    אֶלָּא גַּם, לֹא … וְלֹא.
19. **דֵּעוֹת וְוִיכּוּחִים** — opinions, debates. Expressing opinion (לְדַעְתִּי, נִרְאֶה לִי שֶׁ…, אֲנִי מַסְכִּים עִם…),
    purpose כְּדֵי שֶׁ + future, concession and contrast.
20. **חֲזָרָה וּמִבְחָן B1** — review: binyanim & weak roots, conditionals, relative/time clauses, connectors,
    formal letter, discussion.

## Exams (MockExam, 2 per level), format "level exam like at the end of an ulpan course"
Same structure as the German mock exams: `lesen` (≥ 3 parts, 4 parts for B1), `hoeren` (≥ 3 parts), `schreiben`
(tasks summing to 100 points; A1: form/short note + short message; A2: 2 messages/e-mails; B1: e-mail + opinion post +
formal message), `sprechen` (tasks summing to 100; A1: introduce yourself + questions/answers + requests; A2: talk
about yourself, describe a situation, plan something together; B1: plan together, presentation of a topic, discussion).
Minutes realistic. Instructions in Hebrew (A1 with nikud) + Russian. `aiRole` English, `opener` Hebrew.
Texts: A1 everyday notes/signs/ads/SMS; A2 e-mails, ads, short articles; B1 articles, blogs, letters, interviews.

## Verbs with prepositions (`rektion/<lvl>.ts`, RektionItem without `case`)
`a1.ts` ≥ 25 entries, `a2.ts` ≥ 40, `b1.ts` ≥ 45 (most important for Russian speakers first; no duplicates across files).
`{ verb: 'לְחַכּוֹת', prep: 'לְ־', ru: 'ждать (кого? что?)', example: 'אֲנִי מְחַכֶּה לָאוֹטוֹבּוּס.', exampleRu: 'Я жду автобус.',
gap: 'אֲנִי מְחַכֶּה ___ (הָאוֹטוֹבּוּס).', gapAnswer: 'לָאוֹטוֹבּוּס', noteRu: 'По-русски «ждать что», на иврите обязательно לְ־: …' }`
- `verb`: infinitive with nikud; `prep`: the preposition in citation form with nikud (`לְ־`, `בְּ־`, `מִ־`, `עַל`, `עִם`,
  `אֶת`, `אֶל`, `עַל יַד`…).
- `gap`: the example with the WHOLE WORD(S) that contain the preposition replaced by `___`, followed by the base form in
  parentheses: the noun with its article or the personal pronoun (`(הָאוֹטוֹבּוּס)`, `(אַתָּה)`, `(הִיא)`), so the learner
  must build the prepositional form. `gapAnswer` = that word or words (`לָאוֹטוֹבּוּס`, `לְךָ`, `עָלֶיהָ`, `עַל הַמִּשְׁפָּחָה`).
  The test checks: gap with the answer filled in and the parentheses removed == example (ignoring nikud/punctuation).
  About half of the entries should use a pronoun (practising inflected prepositions: לִי, עָלָיו, מִמֶּנָּה, אִיתָּם, בּוֹ, אוֹתָהּ).
- `noteRu`: typical mistake of Russian speakers when the Russian government differs (ждать что → לְ, бояться чего → מִ,
  звонить кому → לְ, просить у кого → מִ, смотреть на → עַל, помогать кому → לְ, спрашивать кого → אֶת, играть во что → בְּ,
  верить во что → בְּ). Examples A1: present tense, very simple.

## Placement (`placement.ts`)
≥ 36 items: 12 A1, 12 A2, 12 B1 (`band`), skills mixed (vocab, grammar, reading with `context`, listening with
`audio`). The first A1 items are very easy (recognising letters/greetings, numbers) then solid A1. Questions may be
Russian for A1 items, Hebrew for A2/B1. ids `he-a1-1` …

## Done criteria for your part
1. Files exist, `npx tsc --noEmit -p .` shows no errors in your files.
2. `npx vitest run src/content/he` passes for your files (failures that are only about OTHER units' missing files or
   missing exams while others work are expected — mention them, don't fix other people's files).
3. Re-read your Hebrew once more: correctness, natural usage, nikud, ktiv male, gender agreement, level-appropriateness,
   that every gap/choice answer is really the only correct one. Report briefly (files, counts, doubts).
Do not edit app code, other agents' files, or run git commands.
