import { useRef, useState } from 'react';
import { sentenceOf } from '../../lib/mistakeContext';
import type { Unit } from '../../content/types';
import { useStore, type WritingEntry } from '../../lib/store';
import { countWords } from '../../lib/grading';
import { isLlmConfigured } from '../../lib/ai/providers';
import { checkWriting, type WritingFeedback } from '../../lib/ai/prompts';
import { profileScopedKey } from '../../lib/profiles';
import { WritingFeedbackView } from '../../components/WritingFeedbackView';
import { HandwritingUpload } from '../../components/HandwritingUpload';
import { UmlautKeys } from '../../components/ExerciseView';
import { isHebrew } from '../../lib/lang';
import { AiRequired, AiSpinner, Card, ErrorBox } from '../../components/ui';

const draftKey = (id: string) => profileScopedKey(`draft-writing-${id}`);

export function WritingStep({ unit, onNext }: { unit: Unit; onNext: () => void }) {
  const W = unit.writing;
  const settings = useStore((s) => s.settings);
  const completeStep = useStore((s) => s.completeStep);
  const addMistakes = useStore((s) => s.addMistakes);
  const addWriting = useStore((s) => s.addWriting);
  const logActivity = useStore((s) => s.logActivity);
  const writings = useStore((s) => s.writings);
  const previous = writings.filter((w) => w.unitId === unit.id);
  const done = useStore((s) => !!s.units[unit.id]?.steps.writing?.done);
  const areaRef = useRef<HTMLTextAreaElement | null>(null);
  const [text, setText] = useState(() => {
    try {
      return localStorage.getItem(draftKey(unit.id)) ?? '';
    } catch {
      return '';
    }
  });
  const [fb, setFb] = useState<WritingFeedback | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [checks, setChecks] = useState<boolean[]>(W.points.map(() => false));
  const ai = isLlmConfigured(settings);
  const words = countWords(text);

  const save = (t: string) => {
    setText(t);
    try {
      localStorage.setItem(draftKey(unit.id), t);
    } catch {
      /* ignore */
    }
  };

  const run = useRef(0);
  const submit = async () => {
    const id = ++run.current;
    setBusy(true);
    setErr('');
    try {
      const r = await checkWriting({ level: unit.level, task: W.taskDe, points: W.points, text, grammarFocus: unit.grammar.topic });
      if (id !== run.current) return; // cancelled
      setFb(r);
      addMistakes(r.errors.map((e) => ({ ...e, source: 'writing' as const, unitId: unit.id, context: sentenceOf(text, e.original), contextFixed: sentenceOf(r.correctedText, e.correction) })));
      addWriting({ unitId: unit.id, task: W.taskDe, text, score: r.score, cefr: r.cefr, feedback: r });
      logActivity({ wordsWritten: words });
      completeStep(unit.id, 'writing', r.score / 100);
    } catch (e) {
      if (id === run.current) setErr((e as Error).message);
    } finally {
      if (id === run.current) setBusy(false);
    }
  };

  const selfDone = () => {
    addWriting({ unitId: unit.id, task: W.taskDe, text });
    logActivity({ wordsWritten: words });
    completeStep(unit.id, 'writing');
  };

  return (
    <div className="stack">
      <Card>
        <h2>✍️ Письменное задание</h2>
        <p>{W.taskRu}</p>
        <div className="task-de de">{W.taskDe}</div>
        <ul>
          {W.points.map((p, i) => (
            <li key={i} className="de">
              {p}
            </li>
          ))}
        </ul>
        <details>
          <summary>Полезные фразы</summary>
          <ul className="phrases">
            {W.usefulPhrases.map((p, i) => (
              <li key={i} className="de">
                {p}
              </li>
            ))}
          </ul>
        </details>
        {ai && <HandwritingUpload onText={(t) => save(text.trim() ? `${text.trim()}\n\n${t}` : t)} />}
        <textarea
          ref={areaRef}
          className="writing-area"
          rows={12}
          value={text}
          onChange={(e) => save(e.target.value)}
          placeholder={isHebrew() ? 'כתבו כאן… или загрузите фото текста, написанного от руки' : 'Schreiben Sie hier… или загрузите фото рукописного текста'}
          spellCheck={false}
        />
        <UmlautKeys
          onInsert={(ch) => {
            const el = areaRef.current;
            const a = el?.selectionStart ?? text.length;
            const b = el?.selectionEnd ?? text.length;
            save(text.slice(0, a) + ch + text.slice(b));
            setTimeout(() => {
              el?.focus();
              el?.setSelectionRange(a + ch.length, a + ch.length);
            }, 0);
          }}
        />
        <div className="row between wrap">
          <span className={words >= W.minWords ? 'ok-text' : 'muted'}>
            {words} / {W.minWords}+ слов
          </span>
          {ai ? (
            <button className="btn primary" disabled={busy || words < Math.min(30, W.minWords)} onClick={submit}>
              {fb ? 'Проверить снова' : 'Отправить на проверку ИИ'}
            </button>
          ) : null}
        </div>
        {busy && (
          <AiSpinner
            text="ИИ проверяет текст…"
            onCancel={() => {
              run.current++;
              setBusy(false);
            }}
          />
        )}
        <ErrorBox error={err} />
        {!ai && (
          <>
            <AiRequired what="Проверка письма" />
            <h4>Самопроверка</h4>
            {W.points.map((p, i) => (
              <label key={i} className="check">
                <input type="checkbox" checked={checks[i]} onChange={() => setChecks(checks.map((c, k) => (k === i ? !c : c)))} /> {p}
              </label>
            ))}
            <label className="check">
              <input type="checkbox" checked={checks.every(Boolean)} readOnly /> Использовал(а) грамматику юнита: {unit.grammar.topic}
            </label>
            <button className="btn primary" disabled={!checks.every(Boolean) || words < W.minWords} onClick={selfDone}>
              Засчитать задание
            </button>
          </>
        )}
      </Card>
      {fb && (
        <Card className="highlight">
          <WritingFeedbackView fb={fb} />
          <p className="tiny muted">Все ошибки сохранены в «Ошибки» и вернутся в повторении.</p>
        </Card>
      )}
      {(done || fb) && (
        <button className="btn primary" onClick={onNext}>
          Следующий шаг →
        </button>
      )}
      {previous.length > 0 && !fb && <PreviousWritings list={previous} />}
    </div>
  );
}

function PreviousWritings({ list }: { list: WritingEntry[] }) {
  return (
    <Card>
      <h3>Предыдущие попытки</h3>
      {list.map((w) => (
        <details key={w.id}>
          <summary>
            {w.date} {w.score !== undefined ? `· ${w.score}/100` : ''} {w.cefr ? `· ${w.cefr}` : ''}
          </summary>
          <div className="de prewrap">{w.text}</div>
          {!!w.feedback && <WritingFeedbackView fb={w.feedback as WritingFeedback} />}
        </details>
      ))}
    </Card>
  );
}
