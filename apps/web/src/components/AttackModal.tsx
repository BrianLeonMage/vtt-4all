import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatModifier, type AttackOption, type AttackResult, type DamageResult, type Token } from '@vtt4all/shared';
import { api, errorMessage } from '../lib/api';
import { useCompendiumLang } from '../lib/compendium';
import type { GameSocket } from '../lib/socket';

interface Props {
  gameId: string;
  target: Token;
  socket: GameSocket | null;
  onClose: () => void;
  /** Si es el GM, puede elegir con qué token ataca. */
  isGm: boolean;
  /** Tokens de la escena (para elegir atacante). */
  tokens: Token[];
  userId: string;
}

/**
 * Ventana de ataque: elegir conjuro → tirar ataque contra la CA del objetivo →
 * si impacta, tirar daño. Las tiradas las hace el servidor y salen en el chat.
 */
export function AttackModal({ gameId, target, socket, onClose, isGm, tokens, userId }: Props) {
  const { t } = useTranslation();
  const lang = useCompendiumLang();
  // El GM elige el atacante: su propio personaje si juega, o la primera criatura de otro bando.
  const attackers = isGm ? tokens.filter((token) => token.id !== target.id && !token.defeated) : [];
  const [attackerId, setAttackerId] = useState<string | null>(() => {
    if (!isGm) return null;
    const own = attackers.find((token) => token.ownerId === userId && token.characterId);
    const opposing = attackers.find((token) => token.creatureKey && token.disposition !== target.disposition);
    return (own ?? opposing ?? attackers.find((token) => token.creatureKey) ?? attackers[0])?.id ?? null;
  });
  const [options, setOptions] = useState<AttackOption[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [slotLevel, setSlotLevel] = useState<number | null>(null);
  const [attack, setAttack] = useState<AttackResult | null>(null);
  const [damage, setDamage] = useState<DamageResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isGm && !attackerId) {
      setOptions([]);
      return;
    }
    setOptions(null);
    setError(null);
    const params = new URLSearchParams({ lang });
    if (isGm && attackerId) params.set('attacker', attackerId);
    api<AttackOption[]>(`/api/games/${gameId}/attack-options?${params.toString()}`)
      .then((list) => {
        setOptions(list);
        const first = list[0];
        setSelectedId(first?.optionId ?? null);
        setSlotLevel(first?.slotLevels[0] ?? null);
      })
      .catch((err: unknown) => setError(errorMessage(err)));
  }, [gameId, isGm, attackerId, lang]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const selected = options?.find((option) => option.optionId === selectedId) ?? null;
  const damageType = (type: string | null) => (type ? t(`compendium.damageTypes.${type}`, { defaultValue: type }) : '');
  const levelName = (level: number | null) =>
    level === null ? t('attack.creatureAction') : level === 0 ? t('sheet.cantrips') : t('sheet.spellLevel', { level });

  function rollAttack() {
    if (!socket || !selected) return;
    setBusy(true);
    setError(null);
    socket.emit(
      'attack:roll',
      {
        targetTokenId: target.id,
        optionId: selected.optionId,
        ...(slotLevel ? { slotLevel } : {}),
        ...(isGm && attackerId ? { attackerTokenId: attackerId } : {}),
      },
      (response) => {
        setBusy(false);
        if (response.ok) setAttack(response.data);
        else setError(response.error);
      },
    );
  }

  function rollDamage() {
    if (!socket || !attack) return;
    setBusy(true);
    setError(null);
    socket.emit('attack:damage', { attackId: attack.attackId }, (response) => {
      setBusy(false);
      if (response.ok) setDamage(response.data);
      else setError(response.error);
    });
  }

  function reset() {
    setAttack(null);
    setDamage(null);
    setError(null);
  }

  const verdict = !attack
    ? null
    : attack.crit
      ? { text: t('attack.crit'), className: 'verdict verdict--crit' }
      : attack.hit === true
        ? { text: t('attack.hit'), className: 'verdict verdict--hit' }
        : attack.hit === false
          ? { text: attack.natural === 1 ? t('attack.fumble') : t('attack.miss'), className: 'verdict verdict--miss' }
          : { text: t('attack.unknownAc'), className: 'verdict' };

  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal modal--small" role="dialog" aria-modal="true" aria-label={t('attack.title', { target: target.label })}>
        <header className="modal__header">
          <h2>{t('attack.title', { target: target.label })}</h2>
          <button type="button" className="button--ghost" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </header>

        <div className="modal__body stack">
          {isGm && !attack && (
            <label className="field">
              <span>{t('attack.attacker')}</span>
              <select value={attackerId ?? ''} onChange={(e) => setAttackerId(e.target.value || null)}>
                {attackers.length === 0 && <option value="">—</option>}
                {attackers.map((token) => (
                  <option key={token.id} value={token.id}>
                    {token.label} · {t(`tokens.dispositions.${token.disposition}`)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {error && <p className="error">{error}</p>}
          {options === null && !error && <p className="muted">{t('common.loading')}</p>}
          {options?.length === 0 && <p className="muted">{isGm ? t('attack.noOptionsGm') : t('attack.noOptions')}</p>}

          {options && options.length > 0 && !attack && (
            <>
              <fieldset className="options options--single">
                <legend>{t('attack.chooseOption')}</legend>
                {options.map((option) => (
                  <label key={option.optionId} className="option">
                    <input
                      type="radio"
                      name="attack-option"
                      checked={option.optionId === selectedId}
                      onChange={() => {
                        setSelectedId(option.optionId);
                        setSlotLevel(option.slotLevels[0] ?? null);
                      }}
                    />
                    <strong>{option.name}</strong>
                    <small className="muted">
                      {option.kind === 'weapon' ? t('attack.weapon') : levelName(option.level)} ·{' '}
                      {t('attack.bonus', { bonus: formatModifier(option.attackBonus) })}
                      {option.damage && ` · ${option.damage} ${damageType(option.damageType)}`}
                    </small>
                  </label>
                ))}
              </fieldset>

              {selected && selected.slotLevels.length > 1 && (
                <label className="field">
                  <span>{t('attack.slot')}</span>
                  <select value={slotLevel ?? ''} onChange={(e) => setSlotLevel(Number(e.target.value))}>
                    {selected.slotLevels.map((level) => (
                      <option key={level} value={level}>
                        {t('sheet.spellLevel', { level })}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <button type="button" onClick={rollAttack} disabled={busy || !selected || !socket}>
                {t('attack.rollAttack')}
              </button>
            </>
          )}

          {attack && (
            <div className="attack-result stack">
              <div className="attack-result__roll">
                <span className="muted">{t('attack.attackRoll')}</span>
                <strong className="attack-result__total">{attack.roll.total}</strong>
                <span className="muted">
                  d20: {attack.natural} {formatModifier(attack.roll.modifier)}
                </span>
              </div>
              {verdict && <p className={verdict.className}>{verdict.text}</p>}

              {attack.hit !== false && !damage && (
                <button type="button" onClick={rollDamage} disabled={busy}>
                  {attack.crit ? t('attack.rollCritDamage') : t('attack.rollDamage')}
                </button>
              )}

              {damage && (
                <>
                  <div className="attack-result__roll">
                    <span className="muted">{t('attack.damage')}</span>
                    <strong className="attack-result__total">{damage.roll.total}</strong>
                    <span className="muted">
                      {damage.roll.expression} {damageType(selected?.damageType ?? null)}
                    </span>
                  </div>
                  {damage.applied ? (
                    <p className={damage.applied.defeated ? 'verdict verdict--crit' : 'verdict'}>
                      {damage.applied.adjustment && `${t(`attack.adjustments.${damage.applied.adjustment}`)} · `}
                      {t('attack.applied', { amount: damage.applied.amount, target: target.label })}
                      {damage.applied.defeated && ` ${t('attack.falls', { target: target.label })}`}
                    </p>
                  ) : (
                    <p className="muted">{t('attack.notApplied', { target: target.label })}</p>
                  )}
                </>
              )}

              <div className="row">
                <button type="button" className="button--ghost" onClick={reset}>
                  {t('attack.again')}
                </button>
                <button type="button" className="button--ghost" onClick={onClose}>
                  {t('common.close')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
