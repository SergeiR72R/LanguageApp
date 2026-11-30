import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getTtsNotice, onTtsNotice, setTtsNotice, type TtsNotice } from '../lib/ai/tts';
import { useStore } from '../lib/store';

/** Visible warning when the neural voice failed (e.g. Gemini quota) and a fallback voice is speaking instead. */
export function TtsNoticeBanner() {
  const [n, setN] = useState<TtsNotice | null>(getTtsNotice());
  const settings = useStore((s) => s.settings);
  const update = useStore((s) => s.updateSettings);
  useEffect(() => onTtsNotice(setN), []);
  if (!n) return null;
  const name = n.engine === 'gemini' ? 'Gemini' : 'Azure';
  const instead = n.fallback === 'azure' ? 'голосами Azure' : 'стандартным голосом браузера (без интонаций)';
  const why =
    n.quota === 'day'
      ? `Дневной лимит ${name} TTS исчерпан — он обновится завтра.`
      : n.quota === 'minute'
        ? `${name} TTS: слишком много запросов за минуту — через минуту снова заработает.`
        : `${name} TTS не сработал: ${n.message}`;
  return (
    <div className="tts-notice" role="alert">
      <div>
        <strong>⚠️ {why}</strong>
        <div className="small">Сейчас текст озвучен {instead}.</div>
      </div>
      <div className="row wrap">
        {n.engine === 'gemini' &&
          (settings.keys.azure ? (
            settings.ttsProvider !== 'azure' && (
              <button
                className="btn small primary"
                onClick={() => {
                  update({ ttsProvider: 'azure' });
                  setTtsNotice(null);
                }}
              >
                Перейти на Azure
              </button>
            )
          ) : (
            <Link className="btn small" to="/settings" onClick={() => setTtsNotice(null)}>
              Подключить Azure
            </Link>
          ))}
        <button
          className="btn small"
          onClick={() => {
            update({ ttsProvider: 'browser' });
            setTtsNotice(null);
          }}
        >
          Стандартный голос
        </button>
        <button className="btn small ghost" onClick={() => setTtsNotice(null)}>
          Скрыть
        </button>
      </div>
    </div>
  );
}
