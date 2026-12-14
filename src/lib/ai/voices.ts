/**
 * Who speaks — a man or a woman — so each speaker gets a voice of the right gender.
 * Sources, strongest first: the speaker description of a listening task ("Dr. Miriam Ost, Hausärztin"),
 * self-introductions in the text ("Ich heiße Anna", "ich arbeite als Arzt", "אני מורה"), and how the other
 * person addresses the speaker ("Frau Doktor", "Herr Petrow"). Unknown stays unknown: then the chosen voices are used.
 */

export type Gender = 'f' | 'm';
export type Speaker = 'A' | 'B' | 'C' | 'D';
/** N = the narrator of a monologue */
export type Genders = Partial<Record<Speaker | 'N', Gender>>;

const FEMALE_NAMES = new Set(
  (
    'anna maria julia lena laura sarah sara lisa katharina katja sophie sophia hannah hanna emma mia lea leonie marie ' +
    'johanna clara klara paula nina sabine petra monika claudia andrea susanne birgit karin ursula helga renate ' +
    'stefanie christina christine nicole melanie sandra tanja anja jana miriam eva ines elena olga natascha natalia ' +
    'svetlana swetlana irina tatjana tatiana galina ljudmila ludmila ekaterina jekaterina marina alina daria darja ' +
    'ksenia xenia polina vera nadja nadeschda ana sofia lucia carmen fatma ayse leyla aylin selin zeynep emine ' +
    'jasmin yasmin elif mila greta frieda ida marta martha ilse gerda heike silke anke jutta brigitte gabriele ' +
    'barbara elisabeth franziska charlotte luisa louisa amelie alexandra veronika simone kerstin doris ' +
    'lenka michal noa noga shira tamar yael dana ruti rachel rivka sarit orly liat keren hila avital'
  ).split(' '),
);
const MALE_NAMES = new Set(
  (
    'peter paul thomas michael andreas stefan stephan markus marcus martin klaus hans jürgen juergen uwe frank ' +
    'jens jan tim tobias lukas lucas jonas leon felix max maximilian david daniel florian christian sebastian ' +
    'alexander philipp moritz simon benjamin matthias johannes karl heinz werner wolfgang dieter günter gunter ' +
    'manfred helmut horst rolf bernd ralf rainer kai lars sven olaf erik eric fabian julian niklas nico patrick ' +
    'oliver robert georg jakob konstantin anton emil ben elias noah luca finn mehmet ahmet ali mustafa murat emre ' +
    'can hasan ivan iwan sergej sergei dmitri dmitrij alexej aleksej wladimir vladimir nikolai mikhail michail ' +
    'boris igor oleg pavel pawel juri yuri andrej viktor anatoli pjotr piotr tomasz marek carlos jose luis ' +
    'ahmed omar karim tarek yusuf yossi yosef moshe avi dani danny ron itai omer eitan noam yonatan guy amir eli'
  ).split(' '),
);
const HE_FEMALE_NAMES = ['מיכל', 'נועה', 'שירה', 'תמר', 'יעל', 'דנה', 'רותי', 'רחל', 'רבקה', 'שרה', 'אורלי', 'ליאת', 'קרן', 'הילה', 'אביטל', 'מאיה', 'נגה', 'רינה', 'אסתר', 'לאה', 'אולגה', 'אנה', 'מרינה', 'סבטה', 'טניה', 'נטשה', 'לנה'];
const HE_MALE_NAMES = ['יוסי', 'משה', 'אבי', 'דני', 'רון', 'איתי', 'עומר', 'איתן', 'נועם', 'יונתן', 'גיא', 'אמיר', 'אלי', 'דוד', 'יוסף', 'אורי', 'עמית', 'בוריס', 'סרגיי', 'איגור', 'דימה', 'אלכס', 'מיכאל', 'אריאל', 'שלום', 'חיים', 'יעקב', 'אברהם'];

/** German nouns ending in -in that are not female forms */
const NOT_FEMININE = new Set(['termin', 'medizin', 'magazin', 'benzin', 'berlin', 'urin', 'vitamin', 'kamin', 'protein', 'pinguin', 'disziplin', 'rubin', 'cousin']);

function nameGender(word: string): Gender | undefined {
  const w = word.toLowerCase().replace(/[^a-zäöüß]/g, '');
  if (FEMALE_NAMES.has(w)) return 'f';
  if (MALE_NAMES.has(w)) return 'm';
  if (HE_FEMALE_NAMES.includes(word)) return 'f';
  if (HE_MALE_NAMES.includes(word)) return 'm';
  return undefined;
}

/** Gender of a speaker description like "Moderatorin", "Herr Weber, Lehrer", "Dr. Miriam Ost, Hausärztin", "גברת כהן". */
export function genderOfLabel(label: string): Gender | undefined {
  if (/\b(Frau|Fr\.|Mutter|Oma|Tochter|Schwester|Tante|Mädchen|Mama|Ehefrau|Freundin)\b/.test(label)) return 'f';
  if (/\b(Herr|Hr\.|Vater|Opa|Sohn|Bruder|Onkel|Junge|Papa|Ehemann|Mann|Kunde|Kollege|Gast|Chef|Nachbar|Freund|Enkel)\b/.test(label)) return 'm';
  if (/גברת|גב'|אמא|סבתא|הבת|אחות|מורה\s*\(ה\)|רופאה|מוכרת|פקידה|מנהלת|שכנה|חברה/.test(label)) return 'f';
  if (/(^|\s)מר(\s|$)|אבא|סבא|הבן|אח(\s|$)|רופא(\s|$)|מוכר(\s|$)|פקיד(\s|$)|מנהל(\s|$)|שכן(\s|$)/.test(label)) return 'm';
  for (const w of label.split(/[\s,.;:()/-]+/)) {
    const g = nameGender(w);
    if (g) return g;
  }
  // a profession in its female form: Moderatorin, Ärztin, Lehrerin, Kollegin
  const words = label.split(/[\s,.;:()/-]+/).filter((w) => /^[A-ZÄÖÜ][a-zäöüß]{3,}$/.test(w));
  if (words.some((w) => /in$/.test(w) && !NOT_FEMININE.has(w.toLowerCase()))) return 'f';
  // a profession in its male form: Moderator, Arzt, Lehrer, Fitnesstrainer, Hausmeister
  if (words.some((w) => /(er|or|arzt|ent|ant|eur|mann|ist|ling|loge|at)$/.test(w))) return 'm';
  return undefined;
}

/** What a line tells about its own speaker: "Ich heiße Anna", "Ich bin Lehrerin", "als Arzt", "אני מורה". */
function selfGender(line: string): Gender | undefined {
  const name = /\b(?:ich heiße|ich bin|mein Name ist|hier ist|hier spricht|am Apparat ist)\s+(?:die |der )?(?:Frau |Herr |Dr\. )?([A-ZÄÖÜ][a-zäöüß]+)/i.exec(line)?.[1];
  if (name) {
    const g = nameGender(name);
    if (g) return g;
  }
  if (/\b(?:hier spricht|ich bin|mein Name ist)\s+Frau\b/i.test(line)) return 'f';
  if (/\b(?:hier spricht|ich bin|mein Name ist)\s+Herr\b/i.test(line)) return 'm';
  const role = /\b[Ii]ch (?:bin|arbeite als|bin von Beruf|arbeite hier als)\s+(?:eine?\s+|der\s+|die\s+)?([A-ZÄÖÜ][a-zäöüß]{3,})/.exec(line)?.[1];
  if (role) {
    if (/in$/.test(role) && !NOT_FEMININE.has(role.toLowerCase())) return 'f';
    if (/(er|or|arzt|ent|ant|eur|ist|loge)$/.test(role)) return 'm';
  }
  // Hebrew: "קוראים לי <name>", "שמי <name>", "אני <name>"
  const heName = /(?:קוראים לי|שמי|אני|מדבר|מדברת)\s+([א-ת]+)/.exec(line.replace(/[֑-ׇ]/g, ''))?.[1];
  if (heName) {
    const g = nameGender(heName);
    if (g) return g;
  }
  return undefined;
}

/** What a line tells about the person it speaks to: "Frau Doktor", "Herr Petrow", "liebe Anna". */
function addresseeGender(line: string): Gender | undefined {
  if (/\b(?:Frau\s+(?:Doktor|Dr\.|[A-ZÄÖÜ][a-zäöüß]+)|liebe\s+[A-ZÄÖÜ])/.test(line)) return 'f';
  if (/\b(?:Herr\s+(?:Doktor|Dr\.|[A-ZÄÖÜ][a-zäöüß]+)|lieber\s+[A-ZÄÖÜ])/.test(line)) return 'm';
  if (/(?:^|,\s*)(?:Oma|Mama|Mutti|Tante)(?=\s*[.!?,])/.test(line)) return 'f';
  if (/(?:^|,\s*)(?:Opa|Papa|Vati|Onkel)(?=\s*[.!?,])/.test(line)) return 'm';
  const greet = /^(?:Hallo|Hi|Hey|Guten (?:Morgen|Tag|Abend)|Tschüss|Danke|Servus|Moin),?\s+([A-ZÄÖÜ][a-zäöüß]+)/.exec(line)?.[1];
  if (greet) return nameGender(greet);
  // a name as address: "Max, hast du Zeit?", "Danke, Anna!"
  for (const m of line.matchAll(/(?:^|,\s*)([A-ZÄÖÜ][a-zäöüß]+)(?=\s*[,.!?])/g)) {
    const g = nameGender(m[1]);
    if (g) return g;
  }
  return undefined;
}

/**
 * Genders of the speakers of a text. `labels` are the speaker descriptions of a listening task, if any.
 * Contradictory hints leave a speaker unknown.
 */
export function speakerGenders(text: string, dialog: boolean, labels?: Partial<Record<Speaker, string>>): Genders {
  const out: Genders = {};
  const votes: Partial<Record<Speaker | 'N', Gender[]>> = {};
  const vote = (who: Speaker | 'N', g?: Gender) => g && (votes[who] ??= []).push(g);

  if (!dialog) {
    for (const sentence of text.split(/(?<=[.!?])\s+/)) vote('N', selfGender(sentence));
  } else {
    const lines = text
      .split('\n')
      .map((l) => /^([ABCD]):\s*(.*)$/.exec(l.trim()))
      .filter((m): m is RegExpExecArray => !!m);
    const present = [...new Set(lines.map((m) => m[1] as Speaker))];
    for (const m of lines) {
      const who = m[1] as Speaker;
      vote(who, selfGender(m[2]));
      // in a two-person dialog, an address names the other speaker
      if (present.length === 2) vote(present.find((p) => p !== who)!, addresseeGender(m[2]));
    }
  }
  for (const [who, gs] of Object.entries(votes) as [Speaker | 'N', Gender[]][]) {
    if (gs.length && gs.every((g) => g === gs[0])) out[who] = gs[0];
  }
  // a description in the task is the most reliable
  for (const [who, label] of Object.entries(labels ?? {}) as [Speaker, string][]) {
    const g = label && genderOfLabel(label);
    if (g) out[who] = g;
  }
  return out;
}

// ---------------- voices by gender ----------------

/** Gemini prebuilt voices */
export const GEMINI_VOICE_GENDER: Record<string, Gender> = {
  Zephyr: 'f', Puck: 'm', Charon: 'm', Kore: 'f', Fenrir: 'm', Leda: 'f', Orus: 'm', Aoede: 'f', Callirrhoe: 'f',
  Autonoe: 'f', Enceladus: 'm', Iapetus: 'm', Umbriel: 'm', Algieba: 'm', Despina: 'f', Erinome: 'f', Algenib: 'm',
  Rasalgethi: 'm', Laomedeia: 'f', Achernar: 'f', Alnilam: 'm', Schedar: 'm', Gacrux: 'f', Pulcherrima: 'f',
  Achird: 'm', Zubenelgenubi: 'm', Vindemiatrix: 'f', Sadachbia: 'm', Sadaltager: 'm', Sulafat: 'f',
};
const GEMINI_DEFAULTS: Record<Gender, string[]> = { f: ['Kore', 'Aoede', 'Leda', 'Despina'], m: ['Charon', 'Orus', 'Puck', 'Iapetus'] };

/**
 * Voices for speakers A, B, C, D (or the narrator): the learner's chosen voices where the gender fits or is unknown,
 * otherwise a voice of the right gender — the learner's other chosen voice first. Speakers get different voices.
 */
export function assignVoices(
  speakers: (Speaker | 'N')[],
  genders: Genders,
  chosen: string[],
  genderOf: (voice: string) => Gender | undefined,
  defaults: Record<Gender, string[]>,
): Record<string, string> {
  const out: Record<string, string> = {};
  const used = new Set<string>();
  speakers.forEach((who, i) => {
    const g = genders[who];
    const own = chosen[i % chosen.length];
    const fits = (v: string) => !g || genderOf(v) === g || genderOf(v) === undefined;
    const candidates = [own, ...chosen, ...(g ? defaults[g] : [...defaults.f, ...defaults.m])].filter(Boolean);
    const pick = candidates.find((v) => fits(v) && !used.has(v)) ?? candidates.find(fits) ?? own;
    out[who] = pick;
    used.add(pick);
  });
  return out;
}

export const geminiVoicesFor = (speakers: (Speaker | 'N')[], genders: Genders, chosen: string[]) =>
  assignVoices(speakers, genders, chosen, (v) => GEMINI_VOICE_GENDER[v], GEMINI_DEFAULTS);
