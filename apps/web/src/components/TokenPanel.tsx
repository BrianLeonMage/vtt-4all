import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { CREATURE_TOKEN_SIZE, type CompendiumCreatureSummary, type Token } from '@vtt4all/shared';
import { CompendiumSearch } from './CompendiumSearch';
import { useCompendiumLabels } from '../lib/compendium';

export interface NewToken {
  label: string;
  creatureKey?: string;
  size?: number;
  hidden?: boolean;
}

interface Props {
  gameId: string;
  tokens: Token[];
  isGm: boolean;
  userId: string;
  selectedId: string | null;
  onSelect: (tokenId: string) => void;
  onAdd: (token: NewToken) => Promise<void>;
  onUpdate: (tokenId: string, changes: { hidden?: boolean; size?: number }) => Promise<void>;
  onDelete: (tokenId: string) => Promise<void>;
  /** Si el jugador puede colocar su personaje, el texto del botón; si no, null. */
  placeOwn: { label: string; action: () => Promise<void> } | null;
}

const SIZES = [0.5, 1, 2, 3, 4];

/** Lista de tokens activos en la escena. Diseño provisional hasta tener el definitivo. */
export function TokenPanel({ gameId, tokens, isGm, userId, selectedId, onSelect, onAdd, onUpdate, onDelete, placeOwn }: Props) {
  const { t } = useTranslation();
  const [label, setLabel] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [showBestiary, setShowBestiary] = useState(false);
  const [addHidden, setAddHidden] = useState(false);
  const labels = useCompendiumLabels();

  async function run(action: () => Promise<void>) {
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleAdd(event: FormEvent) {
    event.preventDefault();
    await run(async () => {
      await onAdd({ label, hidden: addHidden });
      setLabel('');
    });
  }

  return (
    <div className="stack">
      <ul className="token-list">
        {tokens.map((token) => {
          // Solo el GM quita tokens; el jugador ve el suyo resaltado.
          const canDelete = isGm;
          const isMine = token.ownerId === userId;
          return (
            <li key={token.id} className={token.id === selectedId ? 'token-list__item token-list__item--selected' : 'token-list__item'}>
              <button type="button" className="token-list__name" onClick={() => onSelect(token.id)}>
                <span
                  className={`token-dot token-dot--${token.disposition}${isMine ? ' token-dot--mine' : ''}`}
                  title={t(`tokens.dispositions.${token.disposition}`)}
                />
                {token.label}
                {token.hp && (
                  <small className={token.defeated ? 'error' : 'muted'}>
                    {' '}
                    {token.hp.current}/{token.hp.max}
                  </small>
                )}
                {!token.hp && token.defeated && <small className="error"> {t('tokens.defeated')}</small>}
                {!token.hp && !token.defeated && token.bloodied && <small className="muted"> {t('tokens.bloodied')}</small>}
                {token.hidden && <span className="badge">{t('tokens.hidden')}</span>}
              </button>
              <div className="row">
                {isGm && (
                  <>
                    <select
                      value={token.size}
                      onChange={(e) => void run(() => onUpdate(token.id, { size: Number(e.target.value) }))}
                      aria-label={t('tokens.size')}
                    >
                      {SIZES.map((size) => (
                        <option key={size} value={size}>
                          {size}×
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="button--small button--ghost"
                      onClick={() => void run(() => onUpdate(token.id, { hidden: !token.hidden }))}
                    >
                      {token.hidden ? t('tokens.show') : t('tokens.hide')}
                    </button>
                  </>
                )}
                {canDelete && (
                  <button
                    type="button"
                    className="button--small button--danger"
                    onClick={() => void run(() => onDelete(token.id))}
                    aria-label={t('common.delete')}
                  >
                    ✕
                  </button>
                )}
              </div>
            </li>
          );
        })}
        {tokens.length === 0 && <li className="muted">{t('tokens.empty')}</li>}
      </ul>

      {placeOwn && (
        <button type="button" onClick={() => void run(placeOwn.action)}>
          {placeOwn.label}
        </button>
      )}

      {isGm && (
        <label className="chat__secret">
          <input type="checkbox" checked={addHidden} onChange={(e) => setAddHidden(e.target.checked)} />
          {t('tokens.addHidden')}
        </label>
      )}

      {isGm && (
        <form className="row" onSubmit={handleAdd}>
          <input
            required
            maxLength={40}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder={t('tokens.newPlaceholder')}
            aria-label={t('tokens.newPlaceholder')}
          />
          <button type="submit">{t('tokens.add')}</button>
        </form>
      )}

      {isGm && (
        <button type="button" className="button--ghost" onClick={() => setShowBestiary(!showBestiary)}>
          {showBestiary ? t('compendium.hide') : t('tokens.fromBestiary')}
        </button>
      )}
      {isGm && showBestiary && (
        <CompendiumSearch<CompendiumCreatureSummary>
          kind="creatures"
          params={{ game: gameId }}
          describe={(entry) =>
            `${labels.size(entry.size)} · ${entry.type} · ${t('compendium.cr')} ${entry.challenge} · ${entry.hitPoints} ${t('sheet.hp')}`
          }
          onPick={(entry) =>
            onAdd({ label: entry.name, creatureKey: entry.key, size: CREATURE_TOKEN_SIZE[entry.size] ?? 1, hidden: addHidden })
          }
          pickLabel={t('tokens.add')}
        />
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}
