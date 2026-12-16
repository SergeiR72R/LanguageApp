import { useEffect, useRef, useState } from 'react';
import { prefetchSpeech, resumeSpeaking, speak, stopSpeaking } from '../lib/ai/tts';

type PlayState = 'idle' | 'preparing' | 'playing' | 'blocked';
let activeSetter: ((v: PlayState) => void) | null = null;

/** Seconds since a neural voice started generating the audio (shown instead of a silent spinner). */
export function usePrepareTimer(state: PlayState): number {
  const [sec, setSec] = useState(0);
  const t = useRef<ReturnType<typeof setInterval>>();
  useEffect(() => {
    clearInterval(t.current);
    setSec(0);
    if (state === 'preparing') t.current = setInterval(() => setSec((x) => x + 1), 1000);
    return () => clearInterval(t.current);
  }, [state]);
  return sec;
}

/** Play button for German text. Long texts with a neural voice: shows preparation time; `prefetch` prepares in advance. */
export function SpeakButton({
  text,
  dialog,
  rate,
  label,
  className = '',
  prefetch,
  live,
}: {
  text: string;
  /** a conversation reply: same voice as the automatic reading (see SpeakOptions.live) */
  live?: boolean;
  dialog?: boolean;
  rate?: number;
  label?: string;
  className?: string;
  prefetch?: boolean;
}) {
  const [state, setState] = useState<PlayState>('idle');
  const [err, setErr] = useState('');
  const sec = usePrepareTimer(state);
  useEffect(() => {
    if (prefetch) prefetchSpeech(text, { dialog });
  }, [prefetch, text, dialog]);
  useEffect(
    () => () => {
      if (activeSetter === setState) stopSpeaking();
    },
    [],
  );
  const toggle = async () => {
    if (state === 'blocked') {
      setState('playing');
      resumeSpeaking();
      return;
    }
    if (state !== 'idle') {
      stopSpeaking();
      setState('idle');
      return;
    }
    activeSetter?.('idle');
    activeSetter = setState;
    setState('playing');
    setErr('');
    try {
      await speak(text, { dialog, rate, live, onError: (e) => setErr(e.message), onStatus: (st) => activeSetter === setState && setState(st) });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      if (activeSetter === setState) setState('idle');
    }
  };
  return (
    <>
      <button
        type="button"
        className={`btn-speak ${state !== 'idle' ? 'playing' : ''} ${state === 'blocked' ? 'ready' : ''} ${className}`}
        onClick={toggle}
        title={state === 'preparing' ? 'Готовлю озвучку… нажмите, чтобы отменить' : 'Прослушать'}
      >
        {state === 'preparing' ? '⏳' : state === 'blocked' ? '▶' : state === 'playing' ? '⏹' : '🔊'}
        {state === 'preparing' ? <span> готовлю… {sec} с</span> : state === 'blocked' ? <span> Готово — слушать</span> : label && <span>{label}</span>}
      </button>
      {err && <span className="tiny warn"> {err}</span>}
    </>
  );
}
