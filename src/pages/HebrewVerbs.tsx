import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { conjugations, levels, type ConjEntry } from '../content';
import type { Binyan, Exercise, Level } from '../content/types';
import { useStore } from '../lib/store';
import { isMature } from '../lib/srs';
import { reviewOverloaded } from '../lib/daily';
import { stripNikud } from '../lib/lang';
import {
  BINYAN_HINT,
  BINYANIM,
  binyanLabel,
  conjIntroQuiz,
  conjLeftToday,
  conjPractice,
  conjQueue,
  conjUpToLevel,
  formsOf,
  PERSONS,
  TENSE_HE,
  TENSE_RU,
  TENSES,
  type PracticeMode,
  type Tense,
} from '../lib/conj';
import { ExerciseSession } from '../components/ExerciseSession';
import { SpeakButton } from '../components/Speak';
import { Card, Pill, ProgressBar } from '../components/ui';

/** Full table of one verb: present, past, future, imperative. */
export function ConjTable({ c, big }: { c: ConjEntry; big?: boolean }) {
  return (
    <div className={`conj-card ${big ? 'big' : ''}`}>
      <div className="verb-main">
        <span className="verb-de">{c.inf}</span> <SpeakButton text={c.inf} />
        <Pill tone="accent">{binyanLabel(c.binyan)}</Pill>
        {c.gizra && <Pill>{c.gizra}</Pill>}
        <span className="muted small">корень {c.root}</span>
      </div>
      <div className="verb-ru">{c.ru}</div>
      <div className="tiny muted">{BINYAN_HINT[c.binyan]}</div>
      <div className="conj-grid">
        {TENSES.filter((t) => formsOf(c, t).length).map((t) => (
          <div key={t} className="conj-block">
            <div className="conj-head">
              {TENSE_RU[t]} · <span lang="he">{TENSE_HE[t]}</span>{' '}
              <SpeakButton text={formsOf(c, t).map((f, i) => (t === 'present' ? f : `${PERSONS[t][i].he.split(' / ')[0]} ${f}`)).join(', ')} />
            </div>
            <table className="conj-table">
              <tbody>
                {formsOf(c, t).map((f, i) => (
                  <tr key={i}>
                    <td className="conj-person">{PERSONS[t][i].he}</td>
                    <td className="conj-form">{f}</td>
                    <td className="tiny muted">{PERSONS[t][i].ru}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
      {c.noteRu && <div className="verb-note">{'\u200e'}⚠️ {c.noteRu}</div>}
    </div>
  );
}

const MODES: { id: PracticeMode; label: string; hint: string }[] = [
  { id: 'mix', label: 'Смешанно', hint: 'все типы заданий' },
  { id: 'form', label: 'Поставь в форму', hint: 'выбрать нужную форму' },
  { id: 'type', label: 'Напиши форму', hint: 'по памяти, с клавиатуры' },
  { id: 'identify', label: 'Время и лицо', hint: 'узнать форму' },
  { id: 'binyan', label: 'Биньян', hint: 'определить биньян' },
];

export function HebrewVerbs({ rektion }: { rektion: React.ReactNode }) {
  const s = useStore();
  const [tab, setTab] = useState<'conj' | 'rektion'>('conj');
  const [batch, setBatch] = useState<ConjEntry[] | null>(null);
  const [phase, setPhase] = useState<'learn' | 'quiz'>('learn');
  const [i, setI] = useState(0);
  const [practice, setPractice] = useState<Exercise[] | null>(null);
  const [mode, setMode] = useState<PracticeMode>('mix');
  const [tense, setTense] = useState<Tense | 'all'>('all');
  const [binyan, setBinyan] = useState<Binyan | 'all'>('all');
  const [pool, setPool] = useState<'level' | 'learning'>('level');
  const [level, setLevel] = useState<Level | 'all'>('all');
  const [q, setQ] = useState('');
  const left = conjLeftToday(s);
  const queue = conjQueue(s, Math.max(left, 5));
  const learning = conjugations.filter((c) => s.cards[c.id]);
  const learned = learning.filter((c) => isMature(s.cards[c.id].srs));
  const quiz = useMemo(() => conjIntroQuiz(batch ?? []), [batch]);

  function practiceList(): ConjEntry[] {
    const base = pool === 'learning' && learning.length >= 4 ? learning : conjUpToLevel(s);
    const byB = binyan === 'all' ? base : base.filter((c) => c.binyan === binyan);
    return byB.length ? byB : base;
  }
  function practiceSet() {
    return conjPractice(practiceList(), mode, tense);
  }

  const start = (n: number) => {
    setBatch(conjQueue(s, n));
    setPhase('learn');
    setI(0);
  };

  if (tab === 'rektion')
    return (
      <>
        <div className="page">
          <div className="seg">
            <button className="seg-btn" onClick={() => setTab('conj')}>
              Биньяны и времена
            </button>
            <button className="seg-btn active">Глаголы с предлогами</button>
          </div>
        </div>
        {rektion}
      </>
    );

  if (batch && phase === 'learn') {
    const c = batch[i];
    return (
      <div className="page narrow">
        <Card>
          <div className="session-head">
            <strong>Новые глаголы</strong>
            <span className="muted">
              {i + 1} / {batch.length} · {c.level}
            </span>
          </div>
          <ProgressBar value={i / batch.length} />
          <ConjTable c={c} big />
          <div className="row between learn-nav">
            <button className="btn ghost" disabled={i === 0} onClick={() => setI(i - 1)}>
              ← Назад
            </button>
            {i < batch.length - 1 ? (
              <button className="btn primary" onClick={() => setI(i + 1)}>
                Дальше →
              </button>
            ) : (
              <button className="btn primary" onClick={() => setPhase('quiz')}>
                Проверить себя →
              </button>
            )}
          </div>
          <p className="tiny muted">
            Смотрите на шаблон биньяна: какие буквы добавляются к корню в каждом времени. Проговаривайте вслух с местоимением:
            «אֲנִי דִּיבַּרְתִּי, אַתָּה דִּיבַּרְתָּ…».
          </p>
        </Card>
      </div>
    );
  }

  if (batch && phase === 'quiz')
    return (
      <div className="page narrow">
        <Card>
          <ExerciseSession
            title="Проверка: биньян и формы"
            exercises={quiz}
            onFinish={(res) => {
              // three tasks per verb: a verb with any mistake comes back tomorrow, the others too but as «good»
              s.addCards(
                batch.map((c) => ({ id: c.id, kind: 'conj' as const, conjId: c.id })),
                batch.map((_, k) => (res.outcomes.slice(k * 3, k * 3 + 3).every((o) => o.correct) ? 1 : 0)),
              );
              s.logActivity({ newVerbs: batch.length });
            }}
            renderSummary={(res) => (
              <>
                <h3>Верно {Math.round(res.score * 100)}% — глаголы добавлены в повторение</h3>
                <p className="muted">
                  В «Повторении» они будут возвращаться в разных заданиях: поставить в форму, узнать время и лицо, определить
                  биньян, написать форму по памяти.
                </p>
                <div className="row">
                  <button className="btn" onClick={() => setBatch(null)}>
                    К списку
                  </button>
                  <Link className="btn primary" to="/">
                    К плану
                  </Link>
                </div>
              </>
            )}
          />
        </Card>
      </div>
    );

  if (practice)
    return (
      <div className="page narrow">
        <Card>
          <ExerciseSession
            title={`Тренировка · ${MODES.find((m) => m.id === mode)?.label}${tense !== 'all' ? ` · ${TENSE_RU[tense]}` : ''}`}
            exercises={practice}
            onFinish={() => {}}
            renderSummary={(res) => (
              <>
                <h3>Верно {Math.round(res.score * 100)}%</h3>
                <div className="row">
                  <button className="btn" onClick={() => setPractice(null)}>
                    Назад
                  </button>
                  <button className="btn primary" onClick={() => setPractice(practiceSet())}>
                    Ещё 15 заданий
                  </button>
                </div>
              </>
            )}
          />
        </Card>
      </div>
    );

  const query = stripNikud(q.trim()).toLowerCase();
  const list = conjugations.filter(
    (c) => (level === 'all' || c.level === level) && (!query || stripNikud(`${c.inf} ${c.root} ${c.ru}`).toLowerCase().includes(query)),
  );
  const count = (b: Binyan) => conjUpToLevel(s).filter((c) => c.binyan === b).length;

  return (
    <div className="page">
      <h1>🔗 Глаголы: биньяны и времена</h1>
      <div className="seg">
        <button className="seg-btn active">Биньяны и времена</button>
        <button className="seg-btn" onClick={() => setTab('rektion')}>
          Глаголы с предлогами
        </button>
      </div>
      <Card className="highlight">
        <p>
          Каждый глагол на иврите построен по одному из семи шаблонов — <strong>биньянов</strong>: корень из трёх букв (כ-ת-ב)
          вставляется в шаблон, а шаблон задаёт формы всех времён. Узнав шаблон, вы спрягаете сразу десятки глаголов. Здесь —
          полные таблицы всех глаголов курса, новые глаголы каждый день и тренировка форм.
        </p>
        <div className="stats-grid">
          <div className="stat">
            <div className="stat-num">{learning.length}</div>
            <div className="stat-cap">изучается</div>
          </div>
          <div className="stat">
            <div className="stat-num">{learned.length}</div>
            <div className="stat-cap">закреплено</div>
          </div>
          <div className="stat">
            <div className="stat-num">{conjugations.length}</div>
            <div className="stat-cap">глаголов в таблицах</div>
          </div>
        </div>
        {reviewOverloaded(s) && (
          <div className="info-box">
            В повторении сейчас больше карточек, чем ваш дневной лимит ({s.settings.reviewLimit}). Лучше сначала{' '}
            <Link to="/review">пройти повторение</Link>.
          </div>
        )}
        {queue.length === 0 ? (
          <p className="ok-text">Все глаголы вашего уровня уже в изучении 🎉</p>
        ) : left > 0 ? (
          <button className="btn primary big" onClick={() => start(left)}>
            Учить {Math.min(left, queue.length)} новых глаголов
          </button>
        ) : (
          <>
            <p className="ok-text">Норма на сегодня выполнена ✅</p>
            <button className="btn" onClick={() => start(5)}>
              Ещё 5 глаголов
            </button>
          </>
        )}
        <p className="tiny muted">
          Норма: {s.settings.newVerbsPerDay} в день (меняется в <Link to="/settings">настройках</Link>).
        </p>
      </Card>

      <Card>
        <h3>🏋️ Тренировка форм</h3>
        <div className="seg">
          {MODES.map((m) => (
            <button key={m.id} className={`seg-btn ${mode === m.id ? 'active' : ''}`} title={m.hint} onClick={() => setMode(m.id)}>
              {m.label}
            </button>
          ))}
        </div>
        {mode !== 'binyan' && mode !== 'identify' && (
          <div className="seg">
            {(['all', ...TENSES] as const).map((t) => (
              <button key={t} className={`seg-btn ${tense === t ? 'active' : ''}`} onClick={() => setTense(t)}>
                {t === 'all' ? 'Все времена' : TENSE_RU[t]}
              </button>
            ))}
          </div>
        )}
        <div className="seg">
          <button className={`seg-btn ${binyan === 'all' ? 'active' : ''}`} onClick={() => setBinyan('all')}>
            Все биньяны
          </button>
          {BINYANIM.filter((b) => count(b) > 0).map((b) => (
            <button key={b} className={`seg-btn ${binyan === b ? 'active' : ''}`} onClick={() => setBinyan(b)}>
              {binyanLabel(b)}
            </button>
          ))}
        </div>
        <div className="row wrap between">
          <label className="check small">
            <input
              type="checkbox"
              checked={pool === 'learning'}
              disabled={learning.length < 4}
              onChange={(e) => setPool(e.target.checked ? 'learning' : 'level')}
            />{' '}
            только глаголы, которые я уже учу{learning.length < 4 ? ' (пока меньше 4)' : ` (${learning.length})`}
          </label>
          <button className="btn primary" onClick={() => setPractice(practiceSet())}>
            Начать: 15 заданий
          </button>
        </div>
        {binyan !== 'all' && <p className="tiny muted">{binyanLabel(binyan)}: {BINYAN_HINT[binyan]}.</p>}
      </Card>

      <Card>
        <h3>📖 Таблицы спряжения</h3>
        <div className="row wrap between">
          <div className="seg">
            {(['all', ...levels] as const).map((l) => (
              <button key={l} className={`seg-btn ${level === l ? 'active' : ''}`} onClick={() => setLevel(l)}>
                {l === 'all' ? 'Все' : l}
              </button>
            ))}
          </div>
          <input className="text-input" style={{ maxWidth: 260 }} placeholder="Поиск: לדבר, ד-ב-ר, говорить…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="verb-table">
          {list.map((c) => {
            const card = s.cards[c.id];
            return (
              <details key={c.id} className="verb-row">
                <summary>
                  <span className="verb-label de">{c.inf}</span>
                  <span className="tiny muted">{binyanLabel(c.binyan)}</span>
                  <span className="muted small verb-row-ru">{c.ru}</span>
                  {card ? <Pill tone={isMature(card.srs) ? 'ok' : 'accent'}>{isMature(card.srs) ? 'закреплено' : 'учу'}</Pill> : <Pill>{c.level}</Pill>}
                </summary>
                <ConjTable c={c} />
              </details>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
