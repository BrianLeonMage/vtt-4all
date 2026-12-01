import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CLASSES, SPECIES, SUBCLASSES, type CharacterDetail } from '@vtt4all/shared';
import { api, errorMessage } from '../lib/api';
import { useLoc } from '../lib/loc';
import { CharacterSheet } from './CharacterSheet';

interface Props {
  characterId: string;
  userId: string;
  isGm: boolean;
  onClose: () => void;
}

/** Hoja de personaje en una ventana encima del mapa, dentro de la partida. */
export function SheetModal({ characterId, userId, isGm, onClose }: Props) {
  const { t } = useTranslation();
  const loc = useLoc();
  const [character, setCharacter] = useState<CharacterDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<CharacterDetail>(`/api/characters/${characterId}`)
      .then(setCharacter)
      .catch((err: unknown) => setError(errorMessage(err)));
  }, [characterId]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const isOwner = character?.ownerId === userId;

  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={character?.name ?? t('sheet.tabs.sheet')}>
        <header className="modal__header">
          <div>
            <h2>{character?.name ?? '…'}</h2>
            {character && (
              <p className="muted">
                {loc(SPECIES[character.data.speciesId].name)} · {loc(CLASSES[character.data.classId].name)} {character.sheet.level}
                {character.data.subclassId && ` (${loc(SUBCLASSES[character.data.subclassId].name)})`}
              </p>
            )}
          </div>
          <button type="button" className="button--ghost" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </header>
        <div className="modal__body">
          {error && <p className="error">{error}</p>}
          {!character && !error && <p className="muted">{t('common.loading')}</p>}
          {character && <CharacterSheet
              character={character}
              canEdit={isOwner}
              canEditHp={isOwner || isGm}
              showAllSpells={isGm}
              onChange={setCharacter}
            />}
        </div>
      </div>
    </div>
  );
}
