import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import {
  ABILITIES,
  ABILITY_NAMES,
  BACKGROUNDS,
  CLASSES,
  SKILLS,
  SKILL_IDS,
  SPECIES,
  formatModifier,
  type CharacterDetail,
} from '@vtt4all/shared';
import { useUser } from '../auth/AuthContext';
import { ErrorText, Layout } from '../components/Layout';
import { api, errorMessage } from '../lib/api';
import { useLoc } from '../lib/loc';

export function CharacterPage() {
  const { t } = useTranslation();
  const loc = useLoc();
  const user = useUser();
  const navigate = useNavigate();
  const { id } = useParams();
  const [character, setCharacter] = useState<CharacterDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<CharacterDetail>(`/api/characters/${id}`)
      .then(setCharacter)
      .catch((err: unknown) => setError(errorMessage(err)));
  }, [id]);

  async function setHp(value: number) {
    if (!character) return;
    const currentHp = Math.max(0, Math.min(value, character.sheet.maxHp));
    setCharacter({ ...character, sheet: { ...character.sheet, currentHp } });
    try {
      setCharacter(await api<CharacterDetail>(`/api/characters/${character.id}/hp`, { method: 'PATCH', body: { currentHp } }));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function remove() {
    if (!character || !window.confirm(t('sheet.confirmDelete', { name: character.name }))) return;
    try {
      await api(`/api/characters/${character.id}`, { method: 'DELETE' });
      navigate('/');
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  if (!character) {
    return (
      <Layout>
        <ErrorText error={error} />
        {!error && <p className="muted">{t('common.loading')}</p>}
      </Layout>
    );
  }

  const { sheet, data } = character;
  const isOwner = character.ownerId === user.id;
  const background = BACKGROUNDS[data.backgroundId];

  return (
    <Layout>
      <ErrorText error={error} />
      <article className="sheet">
        <header className="sheet__header">
          <div>
            <h2>{character.name}</h2>
            <p className="muted">
              {loc(SPECIES[data.speciesId].name)} · {loc(CLASSES[data.classId].name)} {sheet.level} · {loc(background.name)}
            </p>
          </div>
          {isOwner && (
            <div className="row">
              <Link to={`/characters/${character.id}/edit`} className="button button--ghost">
                {t('common.edit')}
              </Link>
              <button type="button" className="button--danger" onClick={() => void remove()}>
                {t('common.delete')}
              </button>
            </div>
          )}
        </header>

        <div className="stat-row">
          <div className="stat stat--hp">
            <span>{t('sheet.hp')}</span>
            <div className="stepper">
              <button type="button" onClick={() => void setHp(sheet.currentHp - 1)} aria-label={t('sheet.damage')}>
                −
              </button>
              <strong>
                {sheet.currentHp}/{sheet.maxHp}
              </strong>
              <button type="button" onClick={() => void setHp(sheet.currentHp + 1)} aria-label={t('sheet.heal')}>
                +
              </button>
            </div>
          </div>
          <div className="stat">
            <span>{t('sheet.ac')}</span>
            <strong>{sheet.armorClass}</strong>
          </div>
          <div className="stat">
            <span>{t('sheet.initiative')}</span>
            <strong>{formatModifier(sheet.initiative)}</strong>
          </div>
          <div className="stat">
            <span>{t('sheet.speed')}</span>
            <strong>{sheet.speed}</strong>
          </div>
          <div className="stat">
            <span>{t('sheet.proficiency')}</span>
            <strong>{formatModifier(sheet.proficiencyBonus)}</strong>
          </div>
          <div className="stat">
            <span>{t('sheet.passivePerception')}</span>
            <strong>{sheet.passivePerception}</strong>
          </div>
        </div>

        <div className="sheet__body">
          <section>
            <h3>{t('sheet.abilities')}</h3>
            <div className="ability-grid">
              {ABILITIES.map((key) => (
                <div key={key} className="ability">
                  <span>{loc(ABILITY_NAMES[key])}</span>
                  <strong>{formatModifier(sheet.modifiers[key])}</strong>
                  <small>{sheet.scores[key]}</small>
                  <small className={sheet.saves[key].proficient ? 'proficient' : 'muted'}>
                    {t('sheet.save')} {formatModifier(sheet.saves[key].bonus)}
                  </small>
                </div>
              ))}
            </div>
          </section>

          <section>
            <h3>{t('sheet.skills')}</h3>
            <ul className="skills">
              {SKILL_IDS.map((skill) => (
                <li key={skill} className={sheet.skills[skill].proficient ? 'proficient' : undefined}>
                  <span>{sheet.skills[skill].proficient ? '●' : '○'}</span>
                  <span>{loc(SKILLS[skill].name)}</span>
                  <small className="muted">{loc(ABILITY_NAMES[SKILLS[skill].ability]).slice(0, 3)}</small>
                  <strong>{formatModifier(sheet.skills[skill].bonus)}</strong>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h3>{t('sheet.features')}</h3>
            <p>
              <strong>{t('sheet.originFeat')}:</strong> {loc(background.originFeat)}
            </p>
            <p>
              <strong>{t('sheet.hitDie')}:</strong> d{sheet.hitDie}
            </p>
            {data.notes && (
              <>
                <h3>{t('wizard.notes')}</h3>
                <p className="pre">{data.notes}</p>
              </>
            )}
          </section>
        </div>
      </article>
    </Layout>
  );
}
