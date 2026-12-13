import { Link, useNavigate } from 'react-router-dom';
import { allUnits, firstUnitOfLevel } from '../content';
import { useStore } from '../lib/store';
import type { Level } from '../content/types';
import { Card } from '../components/ui';
import { isSyncEnabled } from '../lib/sync';
import { ProfileMenu } from '../components/ProfileMenu';
import { activeProfile, listProfiles } from '../lib/profiles';
import { isHebrew, lang } from '../lib/lang';

export function Welcome() {
  const setStartUnit = useStore((s) => s.setStartUnit);
  const startUnitId = useStore((s) => s.startUnitId);
  const nav = useNavigate();
  const startAt = (level: Level) => {
    const first = firstUnitOfLevel(level);
    if (!first) return;
    if (level === 'A1') {
      // beginners: a slower voice and fewer new words per day
      const st = useStore.getState();
      st.updateSettings({ speechRate: Math.min(st.settings.speechRate, 0.85), newWordsPerDay: Math.min(st.settings.newWordsPerDay, 10) });
    }
    setStartUnit(first.id);
    nav('/');
  };
  return (
    <div className="page narrow">
      <div className="row between wrap">
        <h1>
          {isHebrew() ? 'Добро пожаловать' : 'Willkommen'}
          {listProfiles().length > 1 ? `, ${activeProfile().name}` : ''}! 👋
        </h1>
        <ProfileMenu compact />
      </div>
      <p className="lead">
        Персональный тренажёр {lang().nameRuGen} от A1 (с нуля) до {lang().levels[lang().levels.length - 1]}: слова, грамматика, аудирование, письмо и разговор с ИИ. Курс идёт
        последовательно — {allUnits.length} юнитов, каждый из 7 шагов, а интервальные повторения закрепляют пройденное.
      </p>

      {!isSyncEnabled() && (
        <p className="small">
          ☁️ Уже занимаетесь на другом устройстве? <Link to="/login">Войти по паролю синхронизации</Link>
        </p>
      )}

      <Card className="highlight">
        <h2>🌱 Совсем не знаете {lang().nameRu}?</h2>
        {isHebrew() ? (
          <p>
            Курс начнётся с алфавита: печатные буквы для чтения и прописные для письма от руки, огласовки (никуд) и правила
            чтения справа налево — всё с озвучкой. Затем первые слова и фразы. Всё объясняется по-русски, у каждого слова есть
            транскрипция русскими буквами. На уровнях A1–A2 тексты с огласовками, к B1 — уже без них, как в жизни.
          </p>
        ) : (
          <p>
            Курс начнётся с алфавита: буквы, звуки и правила чтения с озвучкой, затем первые слова и фразы. Всё объясняется
            по-русски, у новых слов есть подсказка произношения русскими буквами.
          </p>
        )}
        <button className="btn primary big" onClick={() => startAt('A1')}>
          Начать с нуля (A1) →
        </button>
      </Card>

      <Card className="highlight">
        <h2>1. Определим ваш уровень</h2>
        <p>
          Тест (грамматика, лексика, чтение, аудирование) займёт 10–25 минут. По результату курс начнётся с
          подходящего юнита, а более простые юниты останутся доступными для повторения.
        </p>
        <Link to="/placement" className="btn primary big">
          Пройти тест уровня →
        </Link>
      </Card>

      <Card>
        <h2>2. Подключите бесплатный ИИ (рекомендуется)</h2>
        <p>
          Проверка письма, диалог-тренажёр, распознавание и анализ вашей речи работают через бесплатные API. Достаточно
          одного бесплатного ключа <strong>Groq</strong> (языковая модель + Whisper). Озвучка работает сразу — голосами
          браузера; опционально — нейроголоса Gemini.
        </p>
        <Link to="/settings" className="btn">
          Открыть настройки
        </Link>
      </Card>

      <Card>
        <h3>Или начать без теста</h3>
        <div className="row wrap">
          {lang()
            .levels.filter((l) => l !== 'A1')
            .map((l) => (
              <button key={l} className="btn" onClick={() => startAt(l)}>
                Начать с {l}
              </button>
            ))}
          {isHebrew() && (
            <button className="btn" onClick={() => startAt('A1')}>
              Начать с A1 (алфавит)
            </button>
          )}
          {startUnitId && (
            <Link className="btn ghost" to="/">
              Вернуться к курсу
            </Link>
          )}
        </div>
      </Card>
    </div>
  );
}
