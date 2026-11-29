import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { Token } from '@vtt4all/shared';
import { api, errorMessage } from '../lib/api';

interface Props {
  token: Token;
  isGm: boolean;
  onClose: () => void;
}

/** Ajustar los PV de un token: daño, curación y, para el GM, PV máximos. */
export function HpModal({ token, isGm, onClose }: Props) {
  const { t } = useTranslation();
  const [amount, setAmount] = useState(1);
  const [max, setMax] = useState<number>(token.hp?.max ?? 10);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Los PV máximos de un personaje salen de su hoja; los demás los define el GM.
  const canSetMax = isGm && !token.characterId;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function send(body: { delta?: number; current?: number; max?: number }) {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/tokens/${token.id}/hp`, { method: 'PATCH', body });
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  const apply = (sign: 1 | -1) => (event?: FormEvent) => {
    event?.preventDefault();
    if (amount > 0) void send({ delta: sign * amount });
  };

  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal modal--small" role="dialog" aria-modal="true" aria-label={t('hp.title', { name: token.label })}>
        <header className="modal__header">
          <div>
            <h2>{t('hp.title', { name: token.label })}</h2>
            {token.hp && (
              <p className="muted">
                {t('sheet.hp')}: {token.hp.current}/{token.hp.max}
              </p>
            )}
          </div>
          <button type="button" className="button--ghost" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </header>
        <div className="modal__body stack">
          {token.hp ? (
            <form className="stack" onSubmit={apply(-1)}>
              <label className="field">
                <span>{t('hp.amount')}</span>
                <input
                  type="number"
                  min={1}
                  inputMode="numeric"
                  autoFocus
                  value={amount}
                  onChange={(e) => setAmount(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
                />
              </label>
              <div className="row">
                <button type="submit" className="button--danger" disabled={busy || amount <= 0}>
                  {t('hp.damage')}
                </button>
                <button type="button" disabled={busy || amount <= 0} onClick={() => apply(1)()}>
                  {t('hp.heal')}
                </button>
              </div>
            </form>
          ) : (
            <p className="muted">{t('hp.noHp')}</p>
          )}

          {canSetMax && (
            <form
              className="row"
              onSubmit={(event) => {
                event.preventDefault();
                if (max > 0) void send(token.hp ? { max } : { max, current: max });
              }}
            >
              <label className="field">
                <span>{t('hp.max')}</span>
                <input type="number" min={1} value={max} onChange={(e) => setMax(Math.max(1, Math.floor(Number(e.target.value) || 1)))} />
              </label>
              <button type="submit" className="button--ghost" disabled={busy}>
                {token.hp ? t('hp.saveMax') : t('hp.setMax')}
              </button>
            </form>
          )}
          {error && <p className="error">{error}</p>}
        </div>
      </div>
    </div>
  );
}
