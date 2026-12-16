import { useEffect, useRef, useState } from 'react';
import type { Level } from '../content/types';
import { useStore } from '../lib/store';
import {
  analyseConversation,
  conversationSystemPrompt,
  conversationTurn,
  summarizeConversation,
  type ConversationSummary,
  type ConversationTurn,
} from '../lib/ai/prompts';
import { speak, stopSpeaking } from '../lib/ai/tts';
import { SpeakButton } from './Speak';
import { useSpeechInput, type SpeechResult } from './useSpeechInput';
import { assessPronunciation, isAzureConfigured, scoreClass, tipFor, toWav16k, type PronunciationResult } from '../lib/ai/pronunciation';

/** One short line about pronunciation for a spoken turn: score, up to three unclear words, one hint. */
function shortPronunciation(t: SpeechResult): Promise<ConversationTurn['pron'] | undefined> | undefined {
  const summarize = (r: PronunciationResult): ConversationTurn['pron'] => {
    const weak = r.words
      .filter((w) => w.error === 'Mispronunciation' || w.accuracy < 70)
      .sort((a, b) => a.accuracy - b.accuracy)
      .slice(0, 3)
      .map((w) => ({ word: w.word, accuracy: Math.round(w.accuracy) }));
    const worst = r.words.find((w) => w.word === weak[0]?.word);
    const syl = worst ? [...worst.syllables].sort((a, b) => a.accuracy - b.accuracy)[0]?.grapheme : undefined;
    return { score: Math.round(r.pron || r.accuracy), weak, tip: weak.length ? `«${weak[0].word}»: ${tipFor(weak[0].word, syl)}` : undefined };
  };
  if (t.pron) return Promise.resolve(summarize(t.pron));
  if (t.audio && isAzureConfigured()) return toWav16k(t.audio).then((wav) => assessPronunciation(wav, t.text)).then(summarize);
  return undefined;
}
import { ErrorList } from './WritingFeedbackView';
import { AiSpinner, ErrorBox } from './ui';

export function ConversationPanel({
  level,
  topic,
  aiRole,
  opener,
  tasksRu,
  unitId,
  minTurns = 5,
  onFinished,
}: {
  level: Level;
  topic: string;
  aiRole: string;
  opener: string;
  tasksRu: string[];
  unitId?: string;
  minTurns?: number;
  onFinished?: (s: ConversationSummary, turns: number, history: ConversationTurn[]) => void;
}) {
  const [turns, setTurns] = useState<ConversationTurn[]>([{ role: 'ai', text: opener }]);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [err, setErr] = useState('');
  const [typed, setTyped] = useState('');
  const [summary, setSummary] = useState<ConversationSummary | null>(null);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [showText, setShowText] = useState(true);
  const mic = useSpeechInput();
  const addMistakes = useStore((s) => s.addMistakes);
  const logActivity = useStore((s) => s.logActivity);
  const addConversation = useStore((s) => s.addConversation);
  const endRef = useRef<HTMLDivElement>(null);
  /** Bumped on «Отменить»: a reply that arrives later is ignored. */
  const run = useRef(0);
  const system = conversationSystemPrompt(level, aiRole, tasksRu);
  const userTurns = turns.filter((t) => t.role === 'user').length;

  useEffect(() => {
    if (autoSpeak) speak(opener, { live: true }).catch(() => {});
    return () => stopSpeaking();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opener]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [turns.length, busy]);

  const send = async (text: string, pron?: Promise<ConversationTurn['pron'] | undefined>) => {
    if (!text.trim()) return;
    setErr('');
    const history: ConversationTurn[] = [...turns, { role: 'user', text: text.trim() }];
    const idx = history.length - 1;
    setTurns(history);
    // pronunciation feedback arrives on its own and is attached to this turn
    void pron?.then((p) => p && setTurns((prev) => prev.map((t, i) => (i === idx ? { ...t, pron: p } : t)))).catch(() => {});
    await askReply(history);
  };

  /** The partner's answer to `history` (which ends with the learner's turn). */
  const askReply = async (history: ConversationTurn[]) => {
    const id = ++run.current;
    setErr('');
    setBusy(true);
    try {
      // the learner's turns are checked together once the conversation is over (button «Завершить и проверить»)
      const r = await conversationTurn(system, history, level, false);
      if (id !== run.current) return;
      setTurns((prev) => [...prev.slice(0, history.length), { role: 'ai', text: r.reply }]);
      logActivity({ spokenTurns: 1 });
      if (autoSpeak) speak(r.reply, { live: true }).catch(() => {});
    } catch (e) {
      if (id === run.current) setErr((e as Error).message);
    } finally {
      if (id === run.current) setBusy(false);
    }
  };

  const cancelReply = () => {
    run.current++;
    setBusy(false);
    setErr('Ответ собеседника отменён.');
  };

  /** The last turn is the learner's and no answer came: ask again. */
  const awaitingReply = !busy && !summary && turns[turns.length - 1]?.role === 'user';

  const micToggle = async () => {
    if (mic.state === 'recording') {
      const t = await mic.stop(topic);
      if (t) await send(t.text, shortPronunciation(t));
    } else mic.start();
  };

  const finish = async () => {
    setBusy(true);
    setChecking(true);
    setErr('');
    stopSpeaking();
    try {
      // overall assessment and the check of every turn run side by side
      const [s, fb] = await Promise.all([
        summarizeConversation(level, topic, turns),
        analyseConversation(level, turns).catch(() => null),
      ]);
      const checked = fb ? turns.map((t, i) => (fb.has(i) ? { ...t, ...fb.get(i)! } : t)) : turns;
      setTurns(checked);
      if (fb) addMistakes([...fb.values()].flatMap((f) => f.errors.map((e) => ({ ...e, source: 'speaking' as const, unitId }))));
      else setErr('Не удалось проверить отдельные реплики — общий разбор ниже. Попробуйте позже ещё раз начать разговор.');
      setSummary(s);
      addConversation({ unitId, topic, turns: userTurns, summary: s });
      onFinished?.(s, userTurns, checked);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
      setChecking(false);
    }
  };

  return (
    <div className="conversation">
      <div className="row wrap between">
        <div className="tiny muted">
          Распознавание: {mic.engine} · реплик: {userTurns}
          {minTurns ? ` / ${minTurns}` : ''}
        </div>
        <div className="row">
          <label className="check tiny">
            <input type="checkbox" checked={autoSpeak} onChange={(e) => setAutoSpeak(e.target.checked)} /> озвучивать
          </label>
          <label className="check tiny">
            <input type="checkbox" checked={showText} onChange={(e) => setShowText(e.target.checked)} /> показывать текст ИИ
          </label>
        </div>
      </div>
      <div className="chat">
        {turns.map((t, i) => (
          <div key={i} className={`bubble ${t.role}`}>
            {t.role === 'ai' ? (
              <>
                <span className={`de ${showText ? '' : 'blurred'}`} onClick={() => setShowText(true)}>
                  {t.text}
                </span>{' '}
                <SpeakButton text={t.text} live />
              </>
            ) : (
              <>
                <div className="de">{t.text}</div>
                {t.pron && (
                  <div className="pron-short tiny">
                    🗣️ Произношение <span className={`pill ${scoreClass(t.pron.score)}`}>{t.pron.score}</span>
                    {t.pron.weak.length ? (
                      <>
                        {' '}
                        · неточно:{' '}
                        {t.pron.weak.map((w, k) => (
                          <span key={k} className="de">
                            {k > 0 && ', '}«{w.word}» <SpeakButton text={w.word} rate={0.75} />
                          </span>
                        ))}
                        {t.pron.tip && <div className="muted">{t.pron.tip}</div>}
                      </>
                    ) : (
                      ' · хорошо 👍'
                    )}
                  </div>
                )}
                {t.errors && (
                  <div className="analysis">
                    {t.errors.length ? (
                      <>
                        <div className="small">
                          <strong>⚠️ Ошибок: {t.errors.length}</strong>
                        </div>
                        <ErrorList errors={t.errors} />
                      </>
                    ) : (
                      <span className="ok-text tiny">✓ без ошибок</span>
                    )}
                    {t.betterVersion && t.betterVersion.trim() !== t.text.trim() && (
                      <details className="better">
                        <summary className="small">💡 Показать весь ответ в исправленном виде</summary>
                        <span className="de">{t.betterVersion}</span> <SpeakButton text={t.betterVersion} />
                      </details>
                    )}
                    {t.tipRu && <div className="tiny muted">{t.tipRu}</div>}
                  </div>
                )}
              </>
            )}
          </div>
        ))}
        {busy && (
          <AiSpinner
            text={checking ? 'Проверяю реплики и готовлю разбор…' : 'Собеседник думает…'}
            slowNote={checking ? undefined : 'пробую другую модель; можно отменить и повторить'}
            slowAfter={checking ? 45 : 20}
            onCancel={checking ? undefined : cancelReply}
          />
        )}
        <div ref={endRef} />
      </div>
      <ErrorBox error={mic.error || err} />
      {awaitingReply && (
        <button className="btn" onClick={() => askReply(turns)}>
          🔄 Повторить запрос ответа
        </button>
      )}
      {!summary && (
        <>
          <div className="mic-row">
            <button
              className={`btn mic big ${mic.state === 'recording' ? 'recording' : ''}`}
              disabled={busy || mic.state === 'processing'}
              onClick={micToggle}
            >
              {mic.state === 'recording' ? '⏹ Отправить' : mic.state === 'processing' ? 'Распознаю…' : '🎙️ Говорить'}
            </button>
            {mic.state === 'recording' && <span className="muted">{mic.interim || 'Говорите… нажмите ещё раз, когда закончите.'}</span>}
          </div>
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              send(typed);
              setTyped('');
            }}
          >
            <input className="text-input" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="…или напишите ответ" />
            <button className="btn" disabled={busy || !typed.trim()}>
              ➤
            </button>
          </form>
          <button className={`btn ${userTurns >= minTurns ? 'primary' : 'ghost'}`} disabled={busy || userTurns < 2} onClick={finish}>
            ✅ Завершить и проверить {userTurns < minTurns ? `(рекомендуется ≥ ${minTurns} реплик)` : ''}
          </button>
        </>
      )}
      {summary && (
        <div className="info-box summary">
          <div className="row between">
            <h3>Разбор разговора</h3>
            {summary.cefr && <span className="pill accent">≈ {summary.cefr}</span>}
          </div>
          <p>{summary.summaryRu}</p>
          <p>
            <strong>Грамматика:</strong> {summary.grammarRu}
          </p>
          <p>
            <strong>Лексика:</strong> {summary.vocabularyRu}
          </p>
          <p>
            <strong>Беглость:</strong> {summary.fluencyRu}
          </p>
          {summary.taskRu && (
            <p>
              <strong>Задача:</strong> {summary.taskRu}
            </p>
          )}
          <h4>Рекомендации</h4>
          <ul>
            {summary.recommendationsRu.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
          <h4>Полезные фразы</h4>
          <ul>
            {summary.usefulPhrases.map((r, i) => (
              <li key={i} className="de">
                {r} <SpeakButton text={r} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
