import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ABILITIES, ABILITY_NAMES, SKILLS, abilityModifier, formatModifier, type CompendiumCreature, type SkillId } from '@vtt4all/shared';
import { api, errorMessage } from '../lib/api';
import { useCompendiumLabels, useCompendiumLang } from '../lib/compendium';
import { useLoc } from '../lib/loc';
import { RichText } from './RichText';

const ACTION_GROUPS = ['ACTION', 'BONUS_ACTION', 'REACTION', 'LEGENDARY_ACTION'] as const;

/** Estadísticas de una criatura del compendio (solo para el GM). */
export function StatblockModal({ gameId, creatureKey, onClose }: { gameId: string; creatureKey: string; onClose: () => void }) {
  const { t } = useTranslation();
  const loc = useLoc();
  const [creature, setCreature] = useState<CompendiumCreature | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lang = useCompendiumLang();
  const labels = useCompendiumLabels();

  useEffect(() => {
    api<CompendiumCreature>(`/api/compendium/creatures/${encodeURIComponent(creatureKey)}?lang=${lang}&game=${gameId}`)
      .then(setCreature)
      .catch((err: unknown) => setError(errorMessage(err)));
  }, [gameId, creatureKey, lang]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const speed = creature
    ? Object.entries(creature.speed)
        .filter(([mode]) => mode !== 'hover')
        .map(([mode, feet]) => (mode === 'walk' ? `${feet} ${t('compendium.feet')}` : `${t(`compendium.speeds.${mode}`)} ${feet} ${t('compendium.feet')}`))
        .join(', ') + (creature.speed.hover ? ` (${t('compendium.hover')})` : '')
    : '';

  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={creature?.name ?? t('compendium.statblock')}>
        <header className="modal__header">
          <div>
            <h2>{creature?.name ?? '…'}</h2>
            {creature && (
              <p className="muted">
                {labels.size(creature.size)} · {creature.type}, {creature.alignment} · {t('compendium.cr')} {creature.challenge}
              </p>
            )}
          </div>
          <button type="button" className="button--ghost" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </header>
        <div className="modal__body statblock">
          {error && <p className="error">{error}</p>}
          {!creature && !error && <p className="muted">{t('common.loading')}</p>}
          {creature && (
            <>
              <div className="stat-row">
                <div className="stat">
                  <span>{t('sheet.ac')}</span>
                  <strong>{creature.armorClass}</strong>
                  {creature.armorDetail && <small className="muted">{creature.armorDetail}</small>}
                </div>
                <div className="stat">
                  <span>{t('sheet.hp')}</span>
                  <strong>{creature.hitPoints}</strong>
                  {creature.hitDice && <small className="muted">{creature.hitDice}</small>}
                </div>
                <div className="stat">
                  <span>{t('sheet.initiative')}</span>
                  <strong>{formatModifier(creature.initiative ?? abilityModifier(creature.abilities.dex))}</strong>
                </div>
                <div className="stat">
                  <span>{t('sheet.speed')}</span>
                  <strong className="stat__small">{speed}</strong>
                </div>
              </div>

              <div className="ability-grid ability-grid--six">
                {ABILITIES.map((key) => (
                  <div key={key} className="ability">
                    <span>{loc(ABILITY_NAMES[key]).slice(0, 3)}</span>
                    <strong>{creature.abilities[key]}</strong>
                    <small>
                      {formatModifier(abilityModifier(creature.abilities[key]))}
                      {creature.saves[key] !== undefined && creature.saves[key] !== abilityModifier(creature.abilities[key]) && (
                        <> · {t('sheet.save')} {formatModifier(creature.saves[key]!)}</>
                      )}
                    </small>
                  </div>
                ))}
              </div>

              <dl className="statblock__facts">
                {Object.keys(creature.skills).length > 0 && (
                  <>
                    <dt>{t('sheet.skills')}</dt>
                    <dd>
                      {Object.entries(creature.skills)
                        .map(([skill, bonus]) => `${SKILLS[skill as SkillId] ? loc(SKILLS[skill as SkillId].name) : skill} ${formatModifier(bonus)}`)
                        .join(', ')}
                    </dd>
                  </>
                )}
                {creature.vulnerabilities && (
                  <>
                    <dt>{t('compendium.vulnerabilities')}</dt>
                    <dd>{creature.vulnerabilities}</dd>
                  </>
                )}
                {creature.resistances && (
                  <>
                    <dt>{t('compendium.resistances')}</dt>
                    <dd>{creature.resistances}</dd>
                  </>
                )}
                {creature.immunities && (
                  <>
                    <dt>{t('compendium.immunities')}</dt>
                    <dd>{creature.immunities}</dd>
                  </>
                )}
                {creature.conditionImmunities && (
                  <>
                    <dt>{t('compendium.conditionImmunities')}</dt>
                    <dd>{creature.conditionImmunities}</dd>
                  </>
                )}
                <dt>{t('compendium.senses')}</dt>
                <dd>
                  {[creature.senses, creature.passivePerception !== null ? `${t('sheet.passivePerception')} ${creature.passivePerception}` : '']
                    .filter(Boolean)
                    .join(', ')}
                </dd>
                {creature.languages && (
                  <>
                    <dt>{t('compendium.languages')}</dt>
                    <dd>{creature.languages}</dd>
                  </>
                )}
              </dl>

              {creature.traits.length > 0 && (
                <section>
                  <h3>{t('compendium.traits')}</h3>
                  {creature.traits.map((trait) => (
                    <div key={trait.name} className="statblock__entry">
                      <strong>{trait.name}.</strong> <RichText text={trait.desc} />
                    </div>
                  ))}
                </section>
              )}

              {ACTION_GROUPS.map((group) => {
                const actions = creature.actions.filter((action) => action.type === group);
                if (actions.length === 0) return null;
                return (
                  <section key={group}>
                    <h3>{t(`compendium.actionTypes.${group}`)}</h3>
                    {actions.map((action) => (
                      <div key={action.name} className="statblock__entry">
                        <strong>
                          {action.name}
                          {action.legendaryCost && action.legendaryCost > 1 ? ` (${action.legendaryCost})` : ''}.
                        </strong>{' '}
                        <RichText text={action.desc} />
                      </div>
                    ))}
                  </section>
                );
              })}
              <small className="muted">{t('compendium.attribution')}</small>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
