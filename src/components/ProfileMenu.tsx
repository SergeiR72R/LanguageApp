import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { activeProfile, createProfile, listProfiles, switchProfile } from '../lib/profiles';
import { useStore } from '../lib/store';
import { isSyncEnabled } from '../lib/sync';

// "new learner" dialog: opened from several places, rendered once in App
let openDialog: (() => void) | null = null;
export function newProfilePrompt() {
  openDialog?.();
}

/** Name + language of a new learner. API keys, voices and daily settings are copied; progress starts from scratch. */
export function NewProfileDialog() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [lang, setLang] = useState<'de' | 'he'>('de');
  useEffect(() => {
    openDialog = () => {
      setName('');
      setLang('de');
      setOpen(true);
    };
    return () => {
      openDialog = null;
    };
  }, []);
  if (!open) return null;
  const create = () => createProfile(name, useStore.getState().settings, lang);
  return (
    <div className="modal-backdrop" onClick={() => setOpen(false)}>
      <form
        className="modal card"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          create();
        }}
      >
        <h2>➕ Новый ученик</h2>
        <label className="field">
          Имя
          <input className="text-input" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="например, Анна" />
        </label>
        <div className="field">Какой язык учит?</div>
        <div className="seg">
          <button type="button" className={`seg-btn ${lang === 'de' ? 'active' : ''}`} onClick={() => setLang('de')}>
            🇩🇪 Немецкий (A1–C1)
          </button>
          <button type="button" className={`seg-btn ${lang === 'he' ? 'active' : ''}`} onClick={() => setLang('he')}>
            🇮🇱 Иврит (A1–B1)
          </button>
        </div>
        <p className="tiny muted">
          У каждого ученика свой прогресс. Чтобы учить оба языка, создайте два профиля (например, «Сережа · иврит»).
        </p>
        <div className="row wrap">
          <button type="submit" className="btn primary">
            Создать
          </button>
          <button type="button" className="btn ghost" onClick={() => setOpen(false)}>
            Отмена
          </button>
        </div>
      </form>
    </div>
  );
}

/** "Who is learning?" switcher shown in the navigation and on the Today page. */
export function ProfileMenu({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const me = activeProfile();
  const all = listProfiles();

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <div className="profile-menu" ref={ref}>
      <button type="button" className={`profile-btn ${compact ? 'compact' : ''}`} onClick={() => setOpen(!open)} title="Сменить ученика">
        <span className="profile-emoji">{me.emoji}</span>
        <span className="profile-name">{me.name}</span>
        <span className="muted">▾</span>
      </button>
      {open && (
        <div className="profile-dropdown">
          <div className="tiny muted dropdown-cap">Кто занимается?</div>
          {all.map((p) => (
            <button key={p.id} type="button" className={`profile-item ${p.id === me.id ? 'active' : ''}`} onClick={() => switchProfile(p.id)}>
              <span className="profile-emoji">{p.emoji}</span> {p.name} {p.lang === 'he' && <span title="иврит">🇮🇱</span>}{' '}
              {p.id === me.id && <span className="muted">✓</span>}
            </button>
          ))}
          <button type="button" className="profile-item" onClick={newProfilePrompt}>
            ➕ Добавить ученика
          </button>
          <Link className="profile-item" to="/settings" onClick={() => setOpen(false)}>
            ⚙️ Управление профилями
          </Link>
          {!isSyncEnabled() && (
            <Link className="profile-item" to="/settings" onClick={() => setOpen(false)}>
              ☁️ Войти (синхронизация)
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
