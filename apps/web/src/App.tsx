import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { io } from 'socket.io-client';
import { LOCALES, type HealthResponse, type RollResult } from '@vtt4all/shared';

type ServerState = { kind: 'checking' } | { kind: 'online'; version: string } | { kind: 'offline' };
type RollResponse = { result: RollResult } | { error: string };

export function App() {
  const { t, i18n } = useTranslation();
  const [server, setServer] = useState<ServerState>({ kind: 'checking' });
  const [expression, setExpression] = useState('1d20');
  const [lastRoll, setLastRoll] = useState<RollResult | null>(null);
  const [rollError, setRollError] = useState<string | null>(null);

  const socket = useMemo(() => io({ autoConnect: true }), []);
  useEffect(() => () => void socket.disconnect(), [socket]);

  useEffect(() => {
    fetch('/api/health')
      .then((response) => (response.ok ? (response.json() as Promise<HealthResponse>) : Promise.reject()))
      .then((health) => setServer({ kind: 'online', version: health.version }))
      .catch(() => setServer({ kind: 'offline' }));
  }, []);

  function handleRoll(event: FormEvent) {
    event.preventDefault();
    socket.emit('dice:roll', expression, (response: RollResponse) => {
      if ('error' in response) {
        setRollError(response.error);
        setLastRoll(null);
      } else {
        setRollError(null);
        setLastRoll(response.result);
      }
    });
  }

  return (
    <main className="shell">
      <header className="header">
        <div>
          <h1>Vtt-4all</h1>
          <p className="muted">{t('app.tagline')}</p>
        </div>
        <label className="language">
          <span>{t('language')}</span>
          <select value={i18n.resolvedLanguage} onChange={(event) => void i18n.changeLanguage(event.target.value)}>
            {LOCALES.map((locale) => (
              <option key={locale} value={locale}>
                {locale.toUpperCase()}
              </option>
            ))}
          </select>
        </label>
      </header>

      <p className={`status status--${server.kind}`} role="status">
        {server.kind === 'online' ? t('server.online', { version: server.version }) : t(`server.${server.kind}`)}
      </p>

      <section className="card">
        <h2>{t('dice.title')}</h2>
        <form className="dice-form" onSubmit={handleRoll}>
          <input
            value={expression}
            onChange={(event) => setExpression(event.target.value)}
            placeholder={t('dice.placeholder')}
            aria-label={t('dice.placeholder')}
          />
          <button type="submit">{t('dice.roll')}</button>
        </form>

        {rollError && <p className="error">{t('dice.error', { message: rollError })}</p>}
        {lastRoll && (
          <div className="roll">
            <span className="roll__total">
              {t('dice.total')}: <strong>{lastRoll.total}</strong>
            </span>
            <span className="muted">
              {lastRoll.expression} →{' '}
              {lastRoll.dice
                .map((die) => `[${die.rolls.map((value, index) => (die.kept.includes(index) ? value : `~${value}~`)).join(', ')}]`)
                .join(' ')}
              {lastRoll.modifier !== 0 && ` ${lastRoll.modifier > 0 ? '+' : '−'} ${Math.abs(lastRoll.modifier)}`}
            </span>
          </div>
        )}
      </section>
    </main>
  );
}
