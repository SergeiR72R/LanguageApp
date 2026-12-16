import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getConjugation, getRektion, getUnit, practiceExercises } from '../content';
import { conjReviewExercise } from '../lib/conj';
import { rektionExercise } from '../lib/rektion';
import { checkAnswer, shuffle, type CheckResult } from '../lib/grading';
import type { Grade } from '../lib/srs';
import { planItemKey } from '../lib/daily';
import { today } from '../lib/date';
import { checkMistakeAnswer, contradictsCorrection, correctedSentence, fixedSentence, mistakeContext } from '../lib/mistakeContext';
import { dedupeCards } from '../lib/reviewQueue';
import { categoryLabel, dueCards, useStore, type Card as SrsCard, type Mistake } from '../lib/store';
import { findVocab, withArticle } from '../lib/vocab';
import { ExerciseView, UmlautKeys } from '../components/ExerciseView';
import { SpeakButton } from '../components/Speak';
import { WordCard } from './unit/VocabStep';
import { Card, ProgressBar } from '../components/ui';
import { sfx } from '../lib/sound';
import { isHebrew } from '../lib/lang';
import { confetti } from '../components/Celebrate';

interface QueueItem {
  card: SrsCard;
  /** second look after "again" – not graded again */
  relearn?: boolean;
}

function GradeButtons({ onGrade, suggested }: { onGrade: (g: Grade) => void; suggested?: Grade }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      const n = Number(e.key);
      if (n >= 1 && n <= 4) onGrade((n - 1) as Grade);
      if (e.key === 'Enter' && suggested !== undefined) onGrade(suggested);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onGrade, suggested]);
  const btn = (g: Grade, label: string, cls: string) => (
    <button className={`btn grade ${cls} ${suggested === g ? 'suggested' : ''}`} onClick={() => onGrade(g)}>
      <span className="opt-key">{g + 1}</span> {label}
    </button>
  );
  return (
    <div className="grade-row">
      {btn(0, 'Снова', 'g0')}
      {btn(1, 'Трудно', 'g1')}
      {btn(2, 'Хорошо', 'g2')}
      {btn(3, 'Легко', 'g3')}
    </div>
  );
}

function VocabReview({ card, onGrade }: { card: SrsCard; onGrade: (g: Grade) => void }) {
  const found = findVocab(card.unitId!, card.index!, card.bank);
  const mode = useMemo<'recognize' | 'produce' | 'listen'>(() => {
    if (card.srs.reps < 2) return 'recognize';
    return card.srs.reps % 3 === 2 ? 'listen' : 'produce';
  }, [card]);
  const [shown, setShown] = useState(false);
  const [input, setInput] = useState('');
  const [res, setRes] = useState<CheckResult | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setShown(false);
    setInput('');
    setRes(null);
    setTimeout(() => inputRef.current?.focus(), 30);
  }, [card.id]);
  if (!found) return <button onClick={() => onGrade(2)}>Пропустить</button>;
  const { v } = found;
  const target = withArticle(v);

  if (mode === 'recognize') {
    return (
      <div className="flash">
        {!shown && (
          <div className="flash-front de">
            {target} <SpeakButton text={target} />
          </div>
        )}
        {!shown ? (
          <button className="btn primary" autoFocus onClick={() => setShown(true)}>
            Показать перевод
          </button>
        ) : (
          <>
            <WordCard v={v} imgLarge />
            <GradeButtons onGrade={onGrade} suggested={2} />
          </>
        )}
      </div>
    );
  }

  const check = () => {
    // nouns must be typed with article
    setRes(checkAnswer(input, [target]));
  };

  return (
    <div className="flash">
      <div className="ex-instruction">{mode === 'listen' ? 'Прослушайте и напишите слово' : `Переведите на ${isHebrew() ? 'иврит' : 'немецкий'}`}{v.article ? ' (с артиклем)' : ''}</div>
      {mode === 'listen' ? (
        <div className="flash-front">
          <SpeakButton text={target} className="big" label="Прослушать" />
        </div>
      ) : (
        <div className="flash-front">{v.ru}</div>
      )}
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          if (!res) check();
        }}
      >
        <input
          ref={inputRef}
          className={`text-input ${res === 'correct' ? 'ok' : res === 'almost' ? 'almost' : res ? 'bad' : ''}`}
          value={input}
          disabled={!!res}
          onChange={(e) => setInput(e.target.value)}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
        />
        {!res && <button className="btn primary">Проверить</button>}
      </form>
      {res && (
        <>
          <div className={`feedback ${res === 'correct' ? 'ok' : res === 'almost' ? 'almost' : 'bad'}`}>
            {res === 'correct' ? '✅ Верно' : res === 'almost' ? '🟡 Почти — проверьте написание' : '❌ Неверно'}
          </div>
          <WordCard v={v} imgLarge />
          <GradeButtons onGrade={onGrade} suggested={res === 'correct' ? 2 : res === 'almost' ? 1 : 0} />
        </>
      )}
    </div>
  );
}

function MistakeReview({ m, onGrade }: { m: Mistake; onGrade: (g: Grade) => void }) {
  const writings = useStore((x) => x.writings);
  const [input, setInput] = useState('');
  const [res, setRes] = useState<CheckResult | null>(null);
  useEffect(() => {
    setInput('');
    setRes(null);
  }, [m.id]);
  const pron = m.category === 'Aussprache' || m.original === m.correction;
  if (pron)
    return (
      <div className="flash">
        <div className="ex-instruction">Произношение: прослушайте и повторите вслух</div>
        <div className="flash-front de">
          {m.correction} <SpeakButton text={m.correction} /> <SpeakButton text={m.correction} rate={0.7} label="медл." />
        </div>
        <p>{m.explanationRu}</p>
        <GradeButtons onGrade={onGrade} suggested={2} />
      </div>
    );
  const ctx = mistakeContext(m, writings);
  const fixed = fixedSentence(m, writings) ?? (ctx ? correctedSentence(ctx, m.correction) : '');
  return (
    <div className="flash">
      <div className="ex-instruction">
        {ctx ? 'Исправьте выделенное в своём предложении' : 'Исправьте свою ошибку'} · <span className="pill">{categoryLabel(m.category)}</span> · из{' '}
        {m.source === 'writing' ? 'письма' : m.source === 'speaking' ? 'разговора' : 'упражнения'}
      </div>
      {ctx ? (
        <div className="flash-front de mistake-ctx">
          {ctx.before}
          <span className="mistake-frag">{ctx.fragment}</span>
          {ctx.after}
        </div>
      ) : (
        <div className="flash-front de strike-soft">{m.original}</div>
      )}
      {m.ruleRu && !res && (
        <details className="tiny muted">
          <summary>Подсказка</summary>
          {m.ruleRu}
        </details>
      )}
      <form
        className="stack mistake-answer"
        onSubmit={(e) => {
          e.preventDefault();
          // the corrected fragment or the whole corrected sentence
          if (res) return;
          setRes(checkMistakeAnswer(input, m.correction, ctx ? correctedSentence(ctx, m.correction) : '', fixed));
        }}
      >
        <textarea
          ref={(el) => {
            // grow with the text, so long sentences stay fully visible
            if (el) {
              el.style.height = 'auto';
              el.style.height = `${el.scrollHeight + 2}px`;
            }
          }}
          className="text-input answer-area"
          rows={2}
          value={input}
          disabled={!!res}
          onChange={(e) => {
            setInput(e.target.value);
            e.target.style.height = 'auto';
            e.target.style.height = `${e.target.scrollHeight + 2}px`;
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          placeholder={ctx ? 'Как правильно выделенное (или всё предложение)' : 'Правильный вариант'}
          spellCheck={false}
        />
        {!res && <UmlautKeys onInsert={(ch) => setInput((v) => v + ch)} />}
        {!res && (
          <div className="row">
            <button className="btn primary">Проверить</button>
            <span className="tiny muted">Enter — проверить</span>
          </div>
        )}
      </form>
      {res && (
        <>
          <div className={`feedback ${res === 'correct' ? 'ok' : res === 'almost' ? 'almost' : 'bad'}`}>
            {res === 'correct' ? '✅ Верно' : 'Правильно:'} <strong className="de">{m.correction}</strong> <SpeakButton text={m.correction} />
            {fixed && (
              <div className="de small">
                Правильное предложение: {fixed} <SpeakButton text={fixed} />
              </div>
            )}
            {m.ruleRu && <div className="small"><strong>{m.ruleRu}</strong></div>}
            <div className="explain">{m.explanationRu}</div>
          </div>
          <GradeButtons onGrade={onGrade} suggested={res === 'correct' ? 2 : res === 'almost' ? 1 : 0} />
          <button
            type="button"
            className="btn ghost small"
            title="Проверка ошиблась: ваш вариант был правильным"
            onClick={() => {
              useStore.getState().deleteMistake(m.id);
              onGrade(3);
            }}
          >
            🗑 Это не ошибка — убрать карточку
          </button>
        </>
      )}
    </div>
  );
}

export function Review() {
  const s = useStore();
  const gradeCard = useStore((x) => x.gradeCard);
  const updateMistake = useStore((x) => x.updateMistake);
  const [queue, setQueue] = useState<QueueItem[] | null>(null);
  const [pos, setPos] = useState(0);
  const [stats, setStats] = useState({ done: 0, good: 0 });
  const [practice, setPractice] = useState(false);
  const due = dueCards(s);
  const finished = !!queue && pos >= queue.length && stats.done > 0;
  useEffect(() => {
    if (finished) {
      confetti(90);
      sfx.success();
      // the day's review is done (also when new cards become due later today)
      const st = useStore.getState();
      // a finished session counts; cards answered "again" are due again today but don't reopen the item
      const d = today();
      const left = dueCards(st).filter((c) => c.srs.last !== d).length;
      if (!practice && (left === 0 || queue!.length >= st.settings.reviewLimit)) st.markPlanDone([planItemKey({ kind: 'review' })]);
    }
  }, [finished]); // eslint-disable-line react-hooks/exhaustive-deps

  const [twins, setTwins] = useState<Map<string, string[]>>(new Map());
  const start = (practiceMode = false) => {
    // the same task under two ids (a word from two units, a mistake saved twice) comes once and is graded together
    // self-check of old cards: drop writing mistakes that contradict the corrected text of their writing
    const st = useStore.getState();
    const bogus = st.mistakes.filter((m) => contradictsCorrection(m, st.writings));
    bogus.forEach((m) => st.deleteMistake(m.id));
    const bogusIds = new Set(bogus.map((m) => `m:${m.id}`));
    const pool = (practiceMode ? shuffle(Object.values(s.cards)) : due).filter((c) => !bogusIds.has(c.id));
    const unique = dedupeCards(pool, s.mistakes);
    setTwins(unique.twins);
    const source = unique.cards.slice(0, practiceMode ? 25 : s.settings.reviewLimit);
    // interleave kinds so the session doesn't feel monotonous
    setQueue(shuffle(source).map((card) => ({ card })));
    setPos(0);
    setStats({ done: 0, good: 0 });
    setPractice(practiceMode);
  };

  if (!queue) {
    const byKind = (k: string) => due.filter((c) => c.kind === k).length;
    return (
      <div className="page narrow">
        <h1>🔁 Повторение</h1>
        <Card className="highlight">
          <p>
            Интервальное повторение возвращает слова, грамматические задания и ваши ошибки ровно тогда, когда вы начинаете их
            забывать. Ежедневное повторение — основа закрепления.
          </p>
          <div className="stats-grid">
            <div className="stat">
              <div className="stat-num">{byKind('vocab')}</div>
              <div className="stat-cap">слов</div>
            </div>
            <div className="stat">
              <div className="stat-num">{byKind('grammar')}</div>
              <div className="stat-cap">грамматика</div>
            </div>
            <div className="stat">
              <div className="stat-num">{byKind('rektion')}</div>
              <div className="stat-cap">глаголы с предлогами</div>
            </div>
            {isHebrew() && (
              <div className="stat">
                <div className="stat-num">{byKind('conj')}</div>
                <div className="stat-cap">формы глаголов</div>
              </div>
            )}
            <div className="stat">
              <div className="stat-num">{byKind('mistake')}</div>
              <div className="stat-cap">ваши ошибки</div>
            </div>
          </div>
          {due.length ? (
            <button className="btn primary big" onClick={() => start(false)}>
              Начать ({Math.min(due.length, s.settings.reviewLimit)})
            </button>
          ) : (
            <>
              <p className="ok-text">На сегодня всё повторено 🎉</p>
              {Object.keys(s.cards).length > 0 && (
                <button className="btn" onClick={() => start(true)}>
                  Дополнительная тренировка (не влияет на расписание)
                </button>
              )}
              {Object.keys(s.cards).length === 0 && (
                <p className="muted">
                  Карточки появятся после первых шагов юнита. <Link to="/">К плану</Link>
                </p>
              )}
            </>
          )}
        </Card>
      </div>
    );
  }

  const item = queue[pos];
  if (!item) {
    return (
      <div className="page narrow">
        <Card className="highlight">
          <h2>✅ Сессия завершена</h2>
          <p>
            Карточек: {stats.done}, вспомнили с первого раза: {stats.good}.
          </p>
          <div className="row">
            <Link className="btn primary" to="/">
              К плану на сегодня
            </Link>
            <button className="btn" onClick={() => setQueue(null)}>
              Ещё
            </button>
          </div>
        </Card>
      </div>
    );
  }

  const grade = (g: Grade) => {
    const c = item.card;
    if (g > 0) sfx.flip();
    if (!item.relearn && !practice) {
      gradeCard(c.id, g);
      for (const twin of twins.get(c.id) ?? []) gradeCard(twin, g);
      if (c.kind === 'mistake' && c.mistakeId && g >= 2 && c.srs.reps >= 2) updateMistake(c.mistakeId, { resolved: true });
    }
    if (!item.relearn) setStats((st) => ({ done: st.done + 1, good: st.good + (g > 0 ? 1 : 0) }));
    const next = [...queue];
    if (g === 0 && !item.relearn) next.splice(Math.min(next.length, pos + 4), 0, { card: c, relearn: true });
    setQueue(next);
    setPos(pos + 1);
  };

  const c = item.card;
  const unit = c.unitId ? getUnit(c.unitId) : undefined;
  const mistake = c.mistakeId ? s.mistakes.find((m) => m.id === c.mistakeId) : undefined;

  return (
    <div className="page narrow">
      <div className="session-head">
        <strong>{practice ? 'Тренировка' : 'Повторение'}</strong>
        <span className="muted">
          {pos + 1} / {queue.length} {item.relearn && '· повтор'}
        </span>
      </div>
      <ProgressBar value={pos / queue.length} />
      <Card>
        {unit && (
          <div className="tiny muted">
            {unit.level} · {unit.order}. {unit.title}
          </div>
        )}
        {c.kind === 'vocab' && <VocabReview card={c} onGrade={grade} />}
        {c.kind === 'grammar' && unit && (c.bank ? practiceExercises(unit.id) : unit.grammar.exercises)[c.index!] && (
          <ExerciseView
            key={c.id + pos}
            ex={(c.bank ? practiceExercises(unit.id) : unit.grammar.exercises)[c.index!]}
            seed={pos}
            onDone={(o) => grade(o.correct ? 2 : 0)}
          />
        )}
        {c.kind === 'grammar' && !(unit && (c.bank ? practiceExercises(unit.id) : unit.grammar.exercises)[c.index!]) && (
          <button className="btn" onClick={() => grade(3)}>
            Пропустить
          </button>
        )}
        {c.kind === 'mistake' && mistake && <MistakeReview m={mistake} onGrade={grade} />}
        {c.kind === 'rektion' && getRektion(c.rektionId ?? c.id) && (
          <>
            <div className="tiny muted">🔗 Управление глаголов</div>
            <ExerciseView
              key={c.id + pos}
              ex={rektionExercise(getRektion(c.rektionId ?? c.id)!, c.srs.reps)}
              seed={pos}
              onDone={(o) => grade(o.correct ? 2 : 0)}
            />
          </>
        )}
        {c.kind === 'conj' && getConjugation(c.conjId ?? c.id) && (
          <>
            <div className="tiny muted">🔗 Биньяны и времена</div>
            <ExerciseView
              key={c.id + pos}
              ex={conjReviewExercise(getConjugation(c.conjId ?? c.id)!, c.srs.reps, pos)}
              seed={pos}
              onDone={(o) => grade(o.correct ? 2 : 0)}
            />
          </>
        )}
        {c.kind === 'conj' && !getConjugation(c.conjId ?? c.id) && (
          <button className="btn" onClick={() => grade(3)}>
            Пропустить
          </button>
        )}
        {c.kind === 'rektion' && !getRektion(c.rektionId ?? c.id) && (
          <button className="btn" onClick={() => grade(3)}>
            Пропустить
          </button>
        )}
        {c.kind === 'mistake' && !mistake && (
          <button className="btn" onClick={() => grade(3)}>
            Пропустить
          </button>
        )}
      </Card>
    </div>
  );
}
