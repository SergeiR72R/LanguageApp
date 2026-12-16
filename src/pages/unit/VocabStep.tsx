import { useMemo, useState } from 'react';
import type { Unit, VocabItem } from '../../content/types';
import { useStore } from '../../lib/store';
import { articleChoice, genderLabel, meaningChoiceFrom, pluralForm, spellWord, vocabChoice, withArticle } from '../../lib/vocab';
import { shuffle } from '../../lib/grading';
import { isHebrew } from '../../lib/lang';
import { ExerciseSession } from '../../components/ExerciseSession';
import { SpeakButton } from '../../components/Speak';
import { Card, articleClass } from '../../components/ui';
import { wordImage } from '../../lib/images';

const POS_RU: Record<string, string> = {
  noun: 'сущ.',
  verb: 'глаг.',
  adj: 'прил.',
  adv: 'нареч.',
  phrase: 'выражение',
  prep: 'предлог',
  conj: 'союз',
  other: '',
};

export function WordCard({ v, big, imgLarge }: { v: VocabItem; big?: boolean; imgLarge?: boolean }) {
  const img = wordImage(v);
  return (
    <div className={`word-card ${big ? 'big' : ''} ${img ? 'has-img' : ''} ${imgLarge ? 'img-large' : ''}`}>
      {img && <img className="word-img" src={img} alt="" loading="lazy" />}
      <div className="word-main">
        <span className={`word-de ${articleClass(v.article ?? (v.gender === 'm' ? 'der' : v.gender === 'f' ? 'die' : undefined))}`}>
          {v.article && <span className="article">{v.article} </span>}
          {v.de}
        </span>
        <SpeakButton text={withArticle(v)} />
        <span className="pos">
          {POS_RU[v.pos]}
          {v.gender && ` ${genderLabel(v)}`}
        </span>
      </div>
      {(v.plural || v.forms || v.root) && (
        <div className="word-forms">
          {v.plural && <span>мн. ч.: {pluralForm(v)}</span>} {v.forms && <span>{v.forms}</span>}{' '}
          {v.root && <span className="root">корень: {v.root}</span>}
        </div>
      )}
      {v.pronRu && <div className="pron" title="Примерное произношение; ЗАГЛАВНЫМИ — ударный слог">[{v.pronRu}]</div>}
      <div className="word-ru">{v.ru}</div>
      <div className="word-example">
        <span className="de">{v.example}</span> <SpeakButton text={v.example} />
        <div className="muted">{v.exampleRu}</div>
      </div>
    </div>
  );
}

const CHUNK = 5;

/**
 * Learning a unit's words in small portions (5 at a time) with retrieval practice:
 *  per portion: cards → "what does it mean?" (de → ru) → "how do you say?" (ru → de);
 *  wrong answers come back in the same session until they are right;
 *  at the end all words mixed, from memory (German: typed; Hebrew: ru → he choice), then articles / gender.
 */
type Stage = 'recognize' | 'recall' | 'final';
type Phase =
  | { kind: 'learn'; chunk: number }
  | { kind: 'round'; stage: Stage; chunk: number; items: number[]; retry: number }
  | { kind: 'articles' }
  | { kind: 'done' };

const STAGE_TITLE: Record<Stage, string> = {
  recognize: 'Что значит это слово?',
  recall: 'Как это сказать?',
  final: 'Итоговая проверка: все слова вперемешку',
};

export function VocabStep({ unit, onNext }: { unit: Unit; onNext: () => void }) {
  const done = useStore((s) => !!s.units[unit.id]?.steps.vocab?.done);
  const [phase, setPhase] = useState<Phase>(done ? { kind: 'done' } : { kind: 'learn', chunk: 0 });
  const [card, setCard] = useState(0);
  const [wrong, setWrong] = useState<Set<number>>(new Set());
  const completeStep = useStore((s) => s.completeStep);
  const addCards = useStore((s) => s.addCards);
  const logActivity = useStore((s) => s.logActivity);
  const n = unit.vocab.length;
  const chunks = Math.ceil(n / CHUNK);
  const chunkItems = (c: number) => unit.vocab.slice(c * CHUNK, (c + 1) * CHUNK).map((_, k) => c * CHUNK + k);
  const nouns = unit.vocab.map((v, i) => ({ v, i })).filter((x) => x.v.article || x.v.gender);

  const roundKey = phase.kind === 'round' ? `${phase.stage}:${phase.chunk}:${phase.retry}` : '';
  const roundOrder = useMemo(
    () => (phase.kind === 'round' ? (phase.stage === 'final' || phase.retry > 0 ? shuffle(phase.items, phase.chunk * 7 + phase.retry + 3) : phase.items) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [roundKey],
  );
  const exercises = useMemo(() => {
    if (phase.kind !== 'round') return [];
    return roundOrder.map((i) =>
      phase.stage === 'recognize'
        ? meaningChoiceFrom(unit.vocab, i, i + phase.retry * 17)
        : phase.stage === 'recall' || isHebrew()
          ? vocabChoice(unit, i, i + 31 + phase.retry * 13)
          : spellWord(unit.vocab[i]),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roundOrder, unit]);
  const artQuiz = useMemo(() => nouns.map((x) => articleChoice(x.v)), [unit]); // eslint-disable-line react-hooks/exhaustive-deps

  const finish = (extraWrong: Set<number>) => {
    const allWrong = new Set([...wrong, ...extraWrong]);
    addCards(
      unit.vocab.map((_, i) => ({ id: `v:${unit.id}:${i}`, kind: 'vocab' as const, unitId: unit.id, index: i })),
      unit.vocab.map((_, i) => (allWrong.has(i) ? 0 : 1)),
    );
    logActivity({ newWords: n });
    completeStep(unit.id, 'vocab', 1 - allWrong.size / n);
    setPhase({ kind: 'done' });
  };

  const afterStage = (stage: Stage, chunk: number) => {
    if (stage === 'recognize') setPhase({ kind: 'round', stage: 'recall', chunk, items: chunkItems(chunk), retry: 0 });
    else if (stage === 'recall') {
      setCard(0);
      if (chunk + 1 < chunks) setPhase({ kind: 'learn', chunk: chunk + 1 });
      else setPhase({ kind: 'round', stage: 'final', chunk, items: unit.vocab.map((_, i) => i), retry: 0 });
    } else if (nouns.length) setPhase({ kind: 'articles' });
    else finish(new Set());
  };

  if (phase.kind === 'done') {
    return (
      <div className="stack">
        <Card className="highlight">
          <h2>✅ Слова юнита добавлены в повторение</h2>
          <p>
            Все {n} слов попали в систему интервального повторения: первое повторение — завтра, дальше они будут возвращаться в
            разделе «Повторение» всё реже по мере запоминания. Слова, в которых были ошибки, ждут вас в повторении уже сегодня.
          </p>
          <div className="row wrap">
            <button className="btn primary" onClick={onNext}>
              Следующий шаг →
            </button>
            <button
              className="btn ghost"
              onClick={() => {
                setCard(0);
                setWrong(new Set());
                setPhase({ kind: 'learn', chunk: 0 });
              }}
            >
              Пройти слова заново
            </button>
          </div>
        </Card>
        <Card>
          <h3>Словарь юнита</h3>
          <div className="word-list">
            {unit.vocab.map((v, i) => (
              <WordCard key={i} v={v} />
            ))}
          </div>
        </Card>
      </div>
    );
  }

  if (phase.kind === 'learn') {
    const list = chunkItems(phase.chunk).map((i) => unit.vocab[i]);
    const v = list[card];
    return (
      <Card>
        <div className="session-head">
          <strong>
            Новые слова · порция {phase.chunk + 1}/{chunks}
          </strong>
          <span className="muted">
            {card + 1} / {list.length}
          </span>
        </div>
        <WordCard v={v} big />
        <div className="row between learn-nav">
          <button className="btn ghost" disabled={card === 0} onClick={() => setCard(card - 1)}>
            ← Назад
          </button>
          {card < list.length - 1 ? (
            <button className="btn primary" onClick={() => setCard(card + 1)}>
              Дальше →
            </button>
          ) : (
            <button
              className="btn primary"
              onClick={() => {
                setCard(0);
                setPhase({ kind: 'round', stage: 'recognize', chunk: phase.chunk, items: chunkItems(phase.chunk), retry: 0 });
              }}
            >
              Проверить себя →
            </button>
          )}
        </div>
        <p className="tiny muted">
          {isHebrew()
            ? 'Совет: произносите каждое слово и пример вслух. Цвет слова: мужской род — синий, женский — красный.'
            : 'Совет: произносите каждое слово и пример вслух. Цвет артикля: der — синий, die — красный, das — зелёный.'}{' '}
          Слова идут порциями по {CHUNK}: так они лучше запоминаются.
        </p>
      </Card>
    );
  }

  if (phase.kind === 'round') {
    const { stage, chunk, retry } = phase;
    const head = stage === 'final' ? STAGE_TITLE.final : `${STAGE_TITLE[stage]} · порция ${chunk + 1}/${chunks}`;
    return (
      <Card>
        <ExerciseSession
          key={roundKey}
          title={retry ? `${head} · ещё раз ошибки` : head}
          exercises={exercises}
          onFinish={(r) => {
            const w = new Set(wrong);
            r.outcomes.forEach((o, k) => !o.correct && w.add(roundOrder[k]));
            setWrong(w);
          }}
          renderSummary={(r) => {
            const missed = r.outcomes.flatMap((o, k) => (o.correct ? [] : [roundOrder[k]]));
            return (
              <>
                <h3>Верно {Math.round(r.score * 100)}%</h3>
                {missed.length ? (
                  <>
                    <p className="muted">Слова с ошибками повторим сразу — до верного ответа.</p>
                    <button className="btn primary" onClick={() => setPhase({ ...phase, items: missed, retry: retry + 1 })}>
                      Повторить ошибки ({missed.length}) →
                    </button>
                  </>
                ) : (
                  <button className="btn primary" onClick={() => afterStage(stage, chunk)}>
                    {stage === 'recognize'
                      ? 'Теперь наоборот →'
                      : stage === 'recall'
                        ? chunk + 1 < chunks
                          ? `Следующие ${Math.min(CHUNK, n - (chunk + 1) * CHUNK)} слов →`
                          : 'Итоговая проверка →'
                        : nouns.length
                          ? isHebrew()
                            ? 'Тренировка рода →'
                            : 'Тренировка артиклей →'
                          : 'Завершить шаг ✓'}
                  </button>
                )}
              </>
            );
          }}
        />
      </Card>
    );
  }

  return (
    <Card>
      <ExerciseSession
        title={isHebrew() ? 'Род существительных: мужской или женский?' : 'Артикли: der, die или das?'}
        exercises={artQuiz}
        onFinish={() => {}}
        renderSummary={(r) => (
          <>
            <h3>
              {isHebrew() ? 'Род' : 'Артикли'}: {Math.round(r.score * 100)}%
            </h3>
            <button
              className="btn primary"
              onClick={() => {
                const w = new Set<number>();
                r.outcomes.forEach((o, k) => !o.correct && w.add(nouns[k].i));
                finish(w);
              }}
            >
              Завершить шаг ✓
            </button>
          </>
        )}
      />
    </Card>
  );
}
