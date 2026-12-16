import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

export function ProgressBar({ value, label }: { value: number; label?: string }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div className="progress" title={label ?? `${pct}%`}>
      <div className="progress-fill" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`card ${className}`}>{children}</section>;
}

export function ErrorBox({ error }: { error?: string }) {
  if (!error) return null;
  return <div className="error-box">⚠️ {error}</div>;
}

export function AiRequired({ what }: { what: string }) {
  return (
    <div className="info-box">
      🔑 {what} работает через бесплатный ИИ-API. Добавьте ключ в <Link to="/settings">Настройках</Link> (Groq — 1 минута, без карты).
    </div>
  );
}

export function Spinner({ text }: { text?: string }) {
  return (
    <div className="spinner-row">
      <span className="spinner" /> {text ?? 'Думаю…'}
    </div>
  );
}

/** Spinner for an AI request: counts the seconds, explains a long wait and can offer «Отменить». */
export function AiSpinner({
  text,
  slowNote,
  slowAfter = 45,
  onCancel,
}: {
  text: string;
  slowNote?: string;
  /** seconds before the note is shown */
  slowAfter?: number;
  onCancel?: () => void;
}) {
  const [sec, setSec] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSec((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const note = sec >= slowAfter ? ` — ${slowNote ?? 'модель сейчас отвечает медленно; если она не ответит, приложение само попробует другую'}` : '';
  return (
    <div className="row wrap">
      <Spinner text={`${text} ${sec} с${note}`} />
      {onCancel && (
        <button className="btn small ghost" onClick={onCancel}>
          Отменить
        </button>
      )}
    </div>
  );
}

export function Pill({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'ok' | 'warn' | 'bad' | 'accent' }) {
  return <span className={`pill ${tone}`}>{children}</span>;
}

export function articleClass(a?: string) {
  return a === 'der' ? 'art-der' : a === 'die' ? 'art-die' : a === 'das' ? 'art-das' : '';
}
