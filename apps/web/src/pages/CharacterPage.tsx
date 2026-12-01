import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { BACKGROUNDS, CLASSES, SPECIES, SUBCLASSES, type CharacterDetail } from '@vtt4all/shared';
import { useUser } from '../auth/AuthContext';
import { CharacterSheet } from '../components/CharacterSheet';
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

  const { data, sheet } = character;
  const isOwner = character.ownerId === user.id;

  return (
    <Layout>
      <ErrorText error={error} />
      <header className="sheet__header">
        <div>
          <h2>{character.name}</h2>
          <p className="muted">
            {loc(SPECIES[data.speciesId].name)} · {loc(CLASSES[data.classId].name)} {sheet.level}
            {data.subclassId && ` (${loc(SUBCLASSES[data.subclassId].name)})`} ·{' '}
            {loc(BACKGROUNDS[data.backgroundId].name)}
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
      <CharacterSheet character={character} canEdit={isOwner} canEditHp onChange={setCharacter} />
    </Layout>
  );
}
