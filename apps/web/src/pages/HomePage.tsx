import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { CLASSES, LIMITS, SPECIES, type CharacterSummary, type GameSummary } from '@vtt4all/shared';
import { ErrorText, Layout } from '../components/Layout';
import { api, errorMessage } from '../lib/api';
import { useLoc } from '../lib/loc';

export function HomePage() {
  const { t } = useTranslation();
  const loc = useLoc();
  const navigate = useNavigate();
  const [characters, setCharacters] = useState<CharacterSummary[] | null>(null);
  const [games, setGames] = useState<GameSummary[] | null>(null);
  const [gameName, setGameName] = useState('');
  const [code, setCode] = useState('');
  const [joinCharacter, setJoinCharacter] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api<CharacterSummary[]>('/api/characters'), api<GameSummary[]>('/api/games')])
      .then(([chars, list]) => {
        setCharacters(chars);
        setGames(list);
      })
      .catch((err: unknown) => setError(errorMessage(err)));
  }, []);

  const ownedGames = games?.filter((game) => game.role === 'gm').length ?? 0;

  async function createGame(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      const { id } = await api<{ id: string }>('/api/games', { body: { name: gameName } });
      navigate(`/games/${id}`);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function joinGame(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      const { id } = await api<{ id: string }>('/api/games/join', {
        body: { code, characterId: joinCharacter || undefined },
      });
      navigate(`/games/${id}`);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Layout>
      <ErrorText error={error} />

      <section className="section">
        <div className="section__head">
          <h2>{t('home.characters')}</h2>
          <span className="muted">
            {characters?.length ?? 0}/{LIMITS.charactersPerUser}
          </span>
        </div>
        {characters === null ? (
          <p className="muted">{t('common.loading')}</p>
        ) : (
          <ul className="list">
            {characters.map((character) => (
              <li key={character.id}>
                <Link to={`/characters/${character.id}`} className="list__item">
                  <strong>{character.name}</strong>
                  <span className="muted">
                    {loc(SPECIES[character.speciesId].name)} · {loc(CLASSES[character.classId].name)}{' '}
                    {t('sheet.levelShort', { level: character.level })}
                  </span>
                </Link>
              </li>
            ))}
            {characters.length === 0 && <li className="muted">{t('home.noCharacters')}</li>}
          </ul>
        )}
        {(characters?.length ?? 0) < LIMITS.charactersPerUser && (
          <Link to="/characters/new" className="button">
            {t('home.newCharacter')}
          </Link>
        )}
      </section>

      <section className="section">
        <div className="section__head">
          <h2>{t('home.games')}</h2>
        </div>
        {games === null ? (
          <p className="muted">{t('common.loading')}</p>
        ) : (
          <ul className="list">
            {games.map((game) => (
              <li key={game.id}>
                <Link to={`/games/${game.id}`} className="list__item">
                  <strong>{game.name}</strong>
                  <span className="muted">
                    {game.role === 'gm' ? t('game.youAreGm') : t('game.gmIs', { name: game.gmName })} ·{' '}
                    {t('game.players', { count: game.playerCount, max: LIMITS.playersPerGame })}
                  </span>
                </Link>
              </li>
            ))}
            {games.length === 0 && <li className="muted">{t('home.noGames')}</li>}
          </ul>
        )}

        <div className="grid-2">
          <form className="card stack" onSubmit={joinGame}>
            <h3>{t('home.joinGame')}</h3>
            <label className="field">
              <span>{t('home.inviteCode')}</span>
              <input
                required
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                maxLength={6}
                placeholder="ABC123"
                className="code-input"
                autoCapitalize="characters"
              />
            </label>
            <label className="field">
              <span>{t('home.joinWith')}</span>
              <select value={joinCharacter} onChange={(e) => setJoinCharacter(e.target.value)}>
                <option value="">{t('home.chooseLater')}</option>
                {characters?.map((character) => (
                  <option key={character.id} value={character.id}>
                    {character.name}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit">{t('home.join')}</button>
          </form>

          <form className="card stack" onSubmit={createGame}>
            <h3>{t('home.createGame')}</h3>
            {ownedGames >= LIMITS.gamesOwnedPerUser ? (
              <p className="muted">{t('home.gameLimit', { max: LIMITS.gamesOwnedPerUser })}</p>
            ) : (
              <>
                <label className="field">
                  <span>{t('home.gameName')}</span>
                  <input required maxLength={60} value={gameName} onChange={(e) => setGameName(e.target.value)} />
                </label>
                <button type="submit">{t('home.create')}</button>
                <small className="muted">
                  {t('home.gamesOwned', { count: ownedGames, max: LIMITS.gamesOwnedPerUser })}
                </small>
              </>
            )}
          </form>
        </div>
      </section>
    </Layout>
  );
}
