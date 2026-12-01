import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CharacterDetail } from '@vtt4all/shared';
import { api, errorMessage } from '../lib/api';
import { nameOf, useRules } from '../lib/rules';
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
  const [character, setCharacter] = useState<CharacterDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { rules } = useRules(character?.data.rules);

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
                {nameOf(rules?.species, character.data.speciesId)} · {nameOf(rules?.classes, character.data.classId)}{' '}
                {character.sheet.level}
                {character.data.subclassId && ` (${nameOf(rules?.subclasses, character.data.subclassId)})`}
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
