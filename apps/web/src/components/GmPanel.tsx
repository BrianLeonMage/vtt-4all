import { useState, type ChangeEvent, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { LIMITS, type CharacterSummary, type GameDetail, type RulesSelection, type SceneSummary } from '@vtt4all/shared';
import { api } from '../lib/api';
import { useBooks } from '../lib/rules';

interface Props {
  game: GameDetail;
  viewedScene: SceneSummary | null;
  onView: (sceneId: string) => void;
  onGameChange: (changes: Partial<GameDetail>) => void;
  onReload: () => Promise<void>;
  /** Personajes del GM, por si también quiere jugar. */
  characters: CharacterSummary[];
  myCharacterId: string | null;
}

/** Herramientas del GM: escenas, fondo, escala, invitación y jugadores. */
export function GmPanel({ game, viewedScene, onView, onGameChange, onReload, characters, myCharacterId }: Props) {
  const { t } = useTranslation();
  const [sceneName, setSceneName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { books } = useBooks();
  const [addBook, setAddBook] = useState('');
  const bookName = (id: string) => books?.find((book) => book.id === id)?.name ?? id;
  // Suplementos del mismo sistema que se pueden sumar: no están y sus dependencias sí.
  const addable =
    books?.filter(
      (book) =>
        book.system === game.rules.system &&
        book.kind === 'supplement' &&
        !game.rules.books.includes(book.id) &&
        book.requires.every((dep) => game.rules.books.includes(dep)),
    ) ?? [];

  const addRules = (event: FormEvent) => {
    event.preventDefault();
    if (!addBook) return;
    void run(async () => {
      const { rules } = await api<{ rules: RulesSelection }>(`/api/games/${game.id}/rules`, {
        method: 'PUT',
        body: { books: [...game.rules.books, addBook] },
      });
      onGameChange({ rules });
      setAddBook('');
    });
  };

  async function run(action: () => Promise<void>) {
    setError(null);
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  const createScene = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const scene = await api<SceneSummary>(`/api/games/${game.id}/scenes`, { body: { name: sceneName } });
      setSceneName('');
      await onReload();
      onView(scene.id);
    });
  };

  const uploadBackground = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !viewedScene) return;
    const form = new FormData();
    form.append('file', file);
    void run(async () => {
      await api(`/api/scenes/${viewedScene.id}/background`, { form });
    });
  };

  const players = game.members.filter((member) => member.role === 'player');

  return (
    <div className="stack">
      <section className="stack">
        <h4>{t('gm.invite')}</h4>
        <div className="row">
          <code className="invite-code">{game.inviteCode}</code>
          <button
            type="button"
            className="button--small button--ghost"
            onClick={() => void navigator.clipboard?.writeText(game.inviteCode ?? '')}
          >
            {t('gm.copy')}
          </button>
          <button
            type="button"
            className="button--small button--ghost"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const { inviteCode } = await api<{ inviteCode: string }>(`/api/games/${game.id}/invite-code`, { method: 'POST' });
                onGameChange({ inviteCode });
              })
            }
          >
            {t('gm.newCode')}
          </button>
        </div>
      </section>

      <section className="stack">
        <h4>{t('gm.alsoPlay')}</h4>
        <select
          value={myCharacterId ?? ''}
          disabled={busy}
          onChange={(e) =>
            void run(() =>
              api(`/api/games/${game.id}/character`, { method: 'PUT', body: { characterId: e.target.value || null } }),
            )
          }
          aria-label={t('gm.alsoPlay')}
        >
          <option value="">{t('gm.onlyGm')}</option>
          {characters.map((character) => (
            <option key={character.id} value={character.id}>
              {character.name}
            </option>
          ))}
        </select>
        <small className="muted">{t('gm.alsoPlayHint')}</small>
      </section>

      <section className="stack">
        <h4>{t('gm.rules')}</h4>
        <p>{game.rules.books.map(bookName).join(', ')}</p>
        {addable.length > 0 && (
          <form className="row" onSubmit={addRules}>
            <select value={addBook} onChange={(e) => setAddBook(e.target.value)} aria-label={t('gm.addBook')}>
              <option value="">{t('gm.addBook')}</option>
              {addable.map((book) => (
                <option key={book.id} value={book.id}>
                  {book.name}
                </option>
              ))}
            </select>
            <button type="submit" disabled={busy || !addBook}>
              {t('sheet.add')}
            </button>
          </form>
        )}
        <small className="muted">{t('gm.rulesHint')}</small>
      </section>

      <section className="stack">
        <h4>
          {t('gm.scenes')} <span className="muted">{game.scenes.length}/{LIMITS.scenesPerGame}</span>
        </h4>
        <ul className="token-list">
          {game.scenes.map((scene) => (
            <li key={scene.id} className={scene.id === viewedScene?.id ? 'token-list__item token-list__item--selected' : 'token-list__item'}>
              <button type="button" className="token-list__name" onClick={() => onView(scene.id)}>
                {scene.name}
                {scene.id === game.activeSceneId && <span className="badge">{t('gm.active')}</span>}
              </button>
              <div className="row">
                {scene.id !== game.activeSceneId && (
                  <button
                    type="button"
                    className="button--small"
                    disabled={busy}
                    onClick={() => void run(() => api(`/api/scenes/${scene.id}/activate`, { method: 'POST' }))}
                  >
                    {t('gm.activate')}
                  </button>
                )}
                <button
                  type="button"
                  className="button--small button--danger"
                  disabled={busy}
                  onClick={() => {
                    if (!window.confirm(t('gm.confirmDeleteScene', { name: scene.name }))) return;
                    void run(async () => {
                      await api(`/api/scenes/${scene.id}`, { method: 'DELETE' });
                      await onReload();
                    });
                  }}
                  aria-label={t('common.delete')}
                >
                  ✕
                </button>
              </div>
            </li>
          ))}
        </ul>
        {game.scenes.length < LIMITS.scenesPerGame && (
          <form className="row" onSubmit={createScene}>
            <input
              required
              maxLength={60}
              value={sceneName}
              onChange={(e) => setSceneName(e.target.value)}
              placeholder={t('gm.sceneName')}
              aria-label={t('gm.sceneName')}
            />
            <button type="submit" disabled={busy}>
              {t('gm.createScene')}
            </button>
          </form>
        )}
      </section>

      {viewedScene && (
        <section className="stack">
          <h4>{viewedScene.name}</h4>
          <label className="button button--ghost file-button">
            {viewedScene.background ? t('gm.changeBackground') : t('gm.uploadBackground')}
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={uploadBackground} disabled={busy} />
          </label>
          <label className="field">
            <span>{t('gm.scale')}</span>
            <input
              type="number"
              min={5}
              max={1000}
              defaultValue={viewedScene.pxPer5ft}
              key={viewedScene.id}
              onBlur={(e) => {
                const pxPer5ft = Number(e.target.value);
                if (pxPer5ft > 0 && pxPer5ft !== viewedScene.pxPer5ft) {
                  void run(() => api(`/api/scenes/${viewedScene.id}`, { method: 'PATCH', body: { pxPer5ft } }));
                }
              }}
            />
            <small className="muted">{t('gm.scaleHint')}</small>
          </label>
        </section>
      )}

      <section className="stack">
        <h4>
          {t('gm.players')} <span className="muted">{players.length}/{LIMITS.playersPerGame}</span>
        </h4>
        <ul className="token-list">
          {players.map((member) => (
            <li key={member.userId} className="token-list__item">
              <span>
                {member.displayName}
                {member.characterName && <span className="muted"> · {member.characterName}</span>}
              </span>
              <button
                type="button"
                className="button--small button--danger"
                onClick={() => {
                  if (!window.confirm(t('gm.confirmKick', { name: member.displayName }))) return;
                  void run(() => api(`/api/games/${game.id}/members/${member.userId}`, { method: 'DELETE' }));
                }}
              >
                {t('gm.kick')}
              </button>
            </li>
          ))}
          {players.length === 0 && <li className="muted">{t('gm.noPlayers')}</li>}
        </ul>
      </section>

      {error && <p className="error">{error}</p>}
    </div>
  );
}
