import type { VocabItem } from '../../../types';

// Word bank A1 · Unit 16 — הַגּוּף וְהַבְּרִיאוּת (тело и здоровье)
export const words: VocabItem[] = [
  // Части тела
  { de: 'אַף', pos: 'noun', gender: 'm', plural: 'אַפִּים', ru: 'нос', example: 'הָאַף שֶׁלּוֹ אָדוֹם.', exampleRu: 'У него красный нос.', pronRu: 'АФ' },
  { de: 'לֵב', pos: 'noun', gender: 'm', plural: 'לְבָבוֹת', ru: 'сердце', example: 'הַלֵּב שֶׁלְּךָ בָּרִיא.', exampleRu: 'У тебя здоровое сердце.', pronRu: 'ЛЭВ' },
  { de: 'כָּתֵף', pos: 'noun', gender: 'f', plural: 'כְּתֵפַיִים', ru: 'плечо', example: 'כּוֹאֶבֶת לִי הַכָּתֵף.', exampleRu: 'У меня болит плечо.', pronRu: 'ка-ТЭФ' },
  { de: 'בֶּרֶךְ', pos: 'noun', gender: 'f', plural: 'בִּרְכַּיִים', ru: 'колено', example: 'כּוֹאֶבֶת לְסַבָּא הַבֶּרֶךְ.', exampleRu: 'У дедушки болит колено.', pronRu: 'БЭ-рэх' },
  { de: 'אֶצְבַּע', pos: 'noun', gender: 'f', plural: 'אֶצְבָּעוֹת', ru: 'палец', example: 'יֵשׁ לָנוּ עֶשֶׂר אֶצְבָּעוֹת.', exampleRu: 'У нас десять пальцев.', pronRu: 'эц-БА' },
  { de: 'שֵׂעָר', pos: 'noun', gender: 'm', plural: '—', ru: 'волосы', example: 'יֵשׁ לָהּ שֵׂעָר אָרוֹךְ.', exampleRu: 'У неё длинные волосы.', pronRu: 'сэ-АР' },
  { de: 'צַוָּואר', pos: 'noun', gender: 'm', plural: 'צַוָּוארִים', ru: 'шея', example: 'כּוֹאֵב לִי הַצַּוָּואר.', exampleRu: 'У меня болит шея.', pronRu: 'ца-ВАР' },
  // Болезни
  { de: 'צִינּוּן', pos: 'noun', gender: 'm', plural: '—', ru: 'простуда, насморк', example: 'יֵשׁ לִי צִינּוּן.', exampleRu: 'У меня простуда.', pronRu: 'ци-НУН' },
  { de: 'שִׁיעוּל', pos: 'noun', gender: 'm', plural: '—', ru: 'кашель', example: 'יֵשׁ לוֹ שִׁיעוּל חָזָק.', exampleRu: 'У него сильный кашель.', pronRu: 'ши-УЛ' },
  { de: 'מַחֲלָה', pos: 'noun', gender: 'f', plural: 'מַחֲלוֹת', ru: 'болезнь', example: 'זֹאת לֹא מַחֲלָה קָשָׁה.', exampleRu: 'Это не тяжёлая болезнь.', pronRu: 'ма-ха-ЛА' },
  { de: 'קַר לִי', pos: 'phrase', ru: 'мне холодно', example: 'קַר לִי, אֲנִי לוֹבֵשׁ סְוֶודֶר.', exampleRu: 'Мне холодно, я надеваю свитер.', pronRu: 'кар ЛИ' },
  // У врача
  { de: 'דּוֹקְטוֹר', pos: 'noun', gender: 'm', plural: 'דּוֹקְטוֹרִים', ru: 'доктор (обращение, титул)', example: 'דּוֹקְטוֹר, כּוֹאֵב לִי פֹּה.', exampleRu: 'Доктор, у меня болит здесь.', pronRu: 'ДОК-тор' },
  { de: 'מִרְפָּאָה', pos: 'noun', gender: 'f', plural: 'מִרְפָּאוֹת', ru: 'поликлиника, медпункт', example: 'הַמִּרְפָּאָה פְּתוּחָה בַּבּוֹקֶר.', exampleRu: 'Поликлиника открыта утром.', pronRu: 'мир-па-А' },
  { de: 'מַדְחוֹם', pos: 'noun', gender: 'm', plural: 'מַדְחוֹמִים', ru: 'градусник', example: 'אֵיפֹה הַמַּדְחוֹם?', exampleRu: 'Где градусник?', pronRu: 'мад-ХОМ' },
  { de: 'בְּרִיאוּת', pos: 'noun', gender: 'f', plural: '—', ru: 'здоровье', example: 'הַבְּרִיאוּת חֲשׁוּבָה מְאוֹד.', exampleRu: 'Здоровье очень важно.', pronRu: 'бри-УТ' },
  { de: 'לִבְרִיאוּת', pos: 'phrase', ru: 'будь здоров! (когда чихают)', example: 'אַפְּצִ׳י! — לִבְרִיאוּת!', exampleRu: 'Апчхи! — Будь здоров!', pronRu: 'ли-ври-УТ' },
  // Ещё слова
  { de: 'מֵצַח', pos: 'noun', gender: 'm', plural: 'מְצָחִים', ru: 'лоб', example: 'הַמֵּצַח שֶׁלּוֹ חַם מְאוֹד.', exampleRu: 'У него очень горячий лоб.', pronRu: 'МЭ-цах' },
  { de: 'חָזֶה', pos: 'noun', gender: 'm', plural: '—', ru: 'грудь, грудная клетка', example: 'כּוֹאֵב לִי הֶחָזֶה.', exampleRu: 'У меня болит грудь.', pronRu: 'ха-ЗЭ' },
  { de: 'כַּף רֶגֶל', pos: 'noun', gender: 'f', plural: 'כַּפּוֹת רַגְלַיִים', ru: 'ступня', example: 'כּוֹאֶבֶת לִי כַּף הָרֶגֶל.', exampleRu: 'У меня болит ступня.', pronRu: 'каф РЭ-гэл' },
  { de: 'פְּלַסְטֶר', pos: 'noun', gender: 'm', plural: 'פְּלַסְטֶרִים', ru: 'пластырь', example: 'יֵשׁ לְךָ פְּלַסְטֶר?', exampleRu: 'У тебя есть пластырь?', pronRu: 'ПЛАС-тэр' },
  { de: 'בֵּית חוֹלִים', pos: 'noun', gender: 'm', plural: 'בָּתֵּי חוֹלִים', ru: 'больница', example: 'סַבָּא בְּבֵית חוֹלִים.', exampleRu: 'Дедушка в больнице.', pronRu: 'бэйт хо-ЛИМ' },
  { de: 'חַם לִי', pos: 'phrase', ru: 'мне жарко', example: 'חַם לִי, אֲנִי רוֹצֶה מַיִם.', exampleRu: 'Мне жарко, я хочу воды.', pronRu: 'хам ЛИ' },
];
