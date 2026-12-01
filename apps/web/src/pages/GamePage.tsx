import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { TOKEN_DISPOSITIONS, type ChatMessage, type CharacterSummary, type GameDetail, type SceneDetail, type Token } from '@vtt4all/shared';
import { AttackModal } from '../components/AttackModal';
import { HpModal } from '../components/HpModal';
import { useUser } from '../auth/AuthContext';
import { ChatPanel } from '../components/ChatPanel';
import { GmPanel } from '../components/GmPanel';
import { ErrorText, Layout } from '../components/Layout';
import { SceneBoard } from '../components/SceneBoard';
import { SheetModal } from '../components/SheetModal';
import { StatblockModal } from '../components/StatblockModal';
import { TokenMenu, type MenuItem } from '../components/TokenMenu';
import { TokenPanel } from '../components/TokenPanel';
import { api, ApiError, errorMessage } from '../lib/api';
import { connectSocket, type GameSocket } from '../lib/socket';

type Tab = 'tokens' | 'chat' | 'gm';

/** Envía un evento con confirmación y lo convierte en promesa. */
function emitWithAck(send: (ack: (response: { ok: true } | { ok: false; error: string }) => void) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    send((response) => (response.ok ? resolve() : reject(new Error(response.error))));
  });
}

export function GamePage() {
  const { t } = useTranslation();
  const user = useUser();
  const navigate = useNavigate();
  const { id: gameId = '' } = useParams();

  const [game, setGame] = useState<GameDetail | null>(null);
  const [scene, setScene] = useState<SceneDetail | null>(null);
  const [viewSceneId, setViewSceneId] = useState<string | null>(null);
  /** Se incrementa para volver a pedir la escena (al entrar o reconectar). */
  const [sceneVersion, setSceneVersion] = useState(0);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [characters, setCharacters] = useState<CharacterSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('chat');
  const [connected, setConnected] = useState(false);
  const [menu, setMenu] = useState<{ tokenId: string; x: number; y: number } | null>(null);
  const [sheetCharacterId, setSheetCharacterId] = useState<string | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const closeSheet = useCallback(() => setSheetCharacterId(null), []);
  const [statblockKey, setStatblockKey] = useState<string | null>(null);
  const [attackTargetId, setAttackTargetId] = useState<string | null>(null);
  const closeAttack = useCallback(() => setAttackTargetId(null), []);
  const [hpTokenId, setHpTokenId] = useState<string | null>(null);
  const closeHp = useCallback(() => setHpTokenId(null), []);
  const closeStatblock = useCallback(() => setStatblockKey(null), []);
  const [error, setError] = useState<string | null>(null);
  const socketRef = useRef<GameSocket | null>(null);

  const isGm = game?.gmId === user.id;
  const me = game?.members.find((member) => member.userId === user.id);

  const loadGame = useCallback(async () => {
    try {
      const detail = await api<GameDetail>(`/api/games/${gameId}`);
      setGame(detail);
      // El GM sigue en la escena que miraba; los jugadores siempre ven la activa.
      setViewSceneId((current) =>
        detail.gmId === user.id && current && detail.scenes.some((s) => s.id === current) ? current : detail.activeSceneId,
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) navigate('/', { replace: true });
      else setError(errorMessage(err));
    }
  }, [gameId, navigate, user.id]);

  useEffect(() => {
    void loadGame();
    api<CharacterSummary[]>('/api/characters').then(setCharacters).catch(() => undefined);
  }, [loadGame]);

  // Carga la escena que se está viendo.
  useEffect(() => {
    if (!viewSceneId) {
      setScene(null);
      return;
    }
    api<SceneDetail>(`/api/scenes/${viewSceneId}`)
      .then(setScene)
      .catch((err: unknown) => setError(errorMessage(err)));
  }, [viewSceneId, sceneVersion]);

  // Tiempo real.
  useEffect(() => {
    const socket = connectSocket();
    socketRef.current = socket;

    const join = () =>
      socket.emit('game:join', gameId, (response) => {
        if (response.ok) {
          setMessages(response.data.messages);
          // Al entrar el servidor puede haber creado tokens; pedimos la escena actualizada.
          setSceneVersion((version) => version + 1);
        } else {
          setError(response.error);
        }
      });

    socket.on('connect', () => {
      setConnected(true);
      join();
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', () => setConnected(false));

    socket.on('chat:message', (message) => {
      if (message.gameId === gameId) setMessages((current) => [...current.slice(-199), message]);
    });
    socket.on('game:members', (members) => setGame((current) => (current ? { ...current, members } : current)));
    socket.on('game:rules', (rules) => setGame((current) => (current ? { ...current, rules } : current)));
    socket.on('scene:activated', () => void loadGame());
    socket.on('scene:updated', (updated) => {
      setGame((current) =>
        current ? { ...current, scenes: current.scenes.map((s) => (s.id === updated.id ? updated : s)) } : current,
      );
      setScene((current) => (current?.id === updated.id ? { ...current, ...updated } : current));
    });

    const updateTokens = (sceneId: string, change: (tokens: Token[]) => Token[]) =>
      setScene((current) => (current && current.id === sceneId ? { ...current, tokens: change(current.tokens) } : current));

    socket.on('token:created', (token) =>
      updateTokens(token.sceneId, (tokens) => (tokens.some((t) => t.id === token.id) ? tokens : [...tokens, token])),
    );
    socket.on('token:updated', (token) =>
      updateTokens(token.sceneId, (tokens) => tokens.map((t) => (t.id === token.id ? token : t))),
    );
    socket.on('token:deleted', ({ tokenId, sceneId }) => updateTokens(sceneId, (tokens) => tokens.filter((t) => t.id !== tokenId)));
    socket.on('token:moved', ({ tokenId, x, y }) =>
      setScene((current) =>
        current ? { ...current, tokens: current.tokens.map((t) => (t.id === tokenId ? { ...t, x, y } : t)) } : current,
      ),
    );

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [gameId, loadGame]);

  // Si al jugador lo expulsan, la partida deja de existir para él.
  useEffect(() => {
    if (game && !me) navigate('/', { replace: true });
  }, [game, me, navigate]);

  if (!game) {
    return (
      <Layout>
        <ErrorText error={error} />
        {!error && <p className="muted">{t('common.loading')}</p>}
      </Layout>
    );
  }

  const socket = socketRef.current;
  const canMove = (token: Token) => isGm || token.ownerId === user.id;
  const sceneCenter = () => ({ x: (scene?.width ?? 1600) / 2, y: (scene?.height ?? 1200) / 2 });

  const send = (body: string) => emitWithAck((ack) => socket?.emit('chat:send', { body }, ack));
  const rollDice = (expression: string, options: { label?: string; secret: boolean }) =>
    emitWithAck((ack) => socket?.emit('dice:roll', { expression, ...options }, ack));

  const moveToken = (tokenId: string, x: number, y: number) => {
    setScene((current) =>
      current ? { ...current, tokens: current.tokens.map((t) => (t.id === tokenId ? { ...t, x, y } : t)) } : current,
    );
    emitWithAck((ack) => socket?.emit('token:move', { tokenId, x, y }, ack)).catch((err: unknown) => setError(errorMessage(err)));
  };

  const myCharacterId = me?.characterId ?? null;
  const myTokenPlaced = scene?.tokens.some((token) => token.characterId === myCharacterId);
  const placeOwn =
    !isGm && scene && myCharacterId && !myTokenPlaced
      ? {
          label: t('tokens.placeMine', { name: me?.characterName ?? '' }),
          action: async () => {
            await api(`/api/scenes/${scene.id}/tokens`, {
              body: { label: me?.characterName ?? 'PJ', characterId: myCharacterId, ...sceneCenter() },
            });
          },
        }
      : null;

  const menuToken = menu ? scene?.tokens.find((token) => token.id === menu.tokenId) : undefined;
  const menuItems: MenuItem[] = [];
  if (menuToken) {
    const ownsToken = menuToken.ownerId === user.id;
    // Atacar: el GM con el token que elija; un jugador, con su personaje contra cualquier otro token.
    if (isGm || (myCharacterId && menuToken.characterId !== myCharacterId)) {
      menuItems.push({ label: t('tokens.menu.attack'), onSelect: () => setAttackTargetId(menuToken.id) });
    }
    if (isGm || (ownsToken && menuToken.characterId)) {
      menuItems.push({ label: t('tokens.menu.hp'), onSelect: () => setHpTokenId(menuToken.id) });
    }
    if (menuToken.characterId && (isGm || ownsToken)) {
      const characterId = menuToken.characterId;
      menuItems.push({ label: t('tokens.menu.sheet'), onSelect: () => setSheetCharacterId(characterId) });
    }
    if (isGm && menuToken.creatureKey) {
      const creatureKey = menuToken.creatureKey;
      menuItems.push({ label: t('tokens.menu.statblock'), onSelect: () => setStatblockKey(creatureKey) });
    }
    if (isGm) {
      for (const disposition of TOKEN_DISPOSITIONS.filter((value) => value !== menuToken.disposition)) {
        menuItems.push({
          label: t(`tokens.menu.markAs.${disposition}`),
          onSelect: () =>
            void api(`/api/tokens/${menuToken.id}`, { method: 'PATCH', body: { disposition } }).catch((err: unknown) =>
              setError(errorMessage(err)),
            ),
        });
      }
      menuItems.push({
        label: menuToken.hidden ? t('tokens.show') : t('tokens.hide'),
        onSelect: () =>
          void api(`/api/tokens/${menuToken.id}`, { method: 'PATCH', body: { hidden: !menuToken.hidden } }).catch((err: unknown) =>
            setError(errorMessage(err)),
          ),
      });
    }
    if (isGm) {
      menuItems.push({
        label: t('tokens.menu.remove'),
        danger: true,
        onSelect: () =>
          void api(`/api/tokens/${menuToken.id}`, { method: 'DELETE' }).catch((err: unknown) => setError(errorMessage(err))),
      });
    }
  }

  return (
    <Layout wide>
      <div className="game">
        <header className="game__header">
          <div>
            <Link to="/" className="muted">
              ← {t('common.back')}
            </Link>
            <h2>{game.name}</h2>
          </div>
          <div className="row">
            <span className={connected ? 'dot dot--ok' : 'dot dot--off'} title={connected ? t('game.online') : t('game.offline')} />
            {scene && <span className="muted">{scene.name}</span>}
            {myCharacterId && (
              <button type="button" className="button--small button--ghost" onClick={() => setSheetCharacterId(myCharacterId)}>
                {t('game.mySheet')}
              </button>
            )}
          </div>
        </header>
        <ErrorText error={error} />

        {!isGm && !myCharacterId && characters.length > 0 && (
          <div className="card row">
            <span>{t('game.chooseCharacter')}</span>
            <select
              defaultValue=""
              onChange={(e) =>
                void api(`/api/games/${game.id}/character`, { method: 'PUT', body: { characterId: e.target.value } }).catch(
                  (err: unknown) => setError(errorMessage(err)),
                )
              }
            >
              <option value="" disabled>
                —
              </option>
              {characters.map((character) => (
                <option key={character.id} value={character.id}>
                  {character.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="game__layout">
          <div className="game__board">
            {scene ? (
              <SceneBoard
                scene={scene}
                tokens={scene.tokens}
                selectedId={selectedId}
                canMove={canMove}
                onSelect={setSelectedId}
                onMoving={(tokenId, x, y) => socket?.emit('token:moving', { tokenId, x, y })}
                onMoved={moveToken}
                onTokenMenu={(tokenId, x, y) => setMenu({ tokenId, x, y })}
              />
            ) : (
              <div className="board board--empty">
                <p className="muted">{isGm ? t('game.noSceneGm') : t('game.noScene')}</p>
              </div>
            )}
          </div>

          <aside className="game__side">
            <div className="tabs" role="tablist">
              <button type="button" role="tab" aria-selected={tab === 'chat'} onClick={() => setTab('chat')}>
                {t('game.tabs.chat')}
              </button>
              <button type="button" role="tab" aria-selected={tab === 'tokens'} onClick={() => setTab('tokens')}>
                {t('game.tabs.tokens')}
              </button>
              {isGm && (
                <button type="button" role="tab" aria-selected={tab === 'gm'} onClick={() => setTab('gm')}>
                  {t('game.tabs.gm')}
                </button>
              )}
            </div>

            <div className="game__panel">
              {tab === 'chat' && <ChatPanel messages={messages} isGm={isGm} onSend={send} onRoll={rollDice} />}
              {tab === 'tokens' &&
                (scene ? (
                  <TokenPanel
                    gameId={game.id}
                    tokens={scene.tokens}
                    isGm={isGm}
                    userId={user.id}
                    selectedId={selectedId}
                    onSelect={setSelectedId}
                    placeOwn={placeOwn}
                    onAdd={async (token) => {
                      await api(`/api/scenes/${scene.id}/tokens`, { body: { ...token, ...sceneCenter() } });
                    }}
                    onUpdate={async (tokenId, changes) => {
                      await api(`/api/tokens/${tokenId}`, { method: 'PATCH', body: changes });
                    }}
                    onDelete={async (tokenId) => {
                      await api(`/api/tokens/${tokenId}`, { method: 'DELETE' });
                    }}
                  />
                ) : (
                  <p className="muted">{t('game.noScene')}</p>
                ))}
              {tab === 'gm' && isGm && (
                <GmPanel
                  game={game}
                  viewedScene={game.scenes.find((s) => s.id === viewSceneId) ?? null}
                  onView={setViewSceneId}
                  onGameChange={(changes) => setGame({ ...game, ...changes })}
                  onReload={loadGame}
                  characters={characters}
                  myCharacterId={myCharacterId}
                />
              )}
            </div>
          </aside>
        </div>
      </div>

      {menu && menuToken && menuItems.length > 0 && (
        <TokenMenu x={menu.x} y={menu.y} title={menuToken.label} items={menuItems} onClose={closeMenu} />
      )}
      {attackTargetId && scene?.tokens.some((token) => token.id === attackTargetId) && (
        <AttackModal
          gameId={game.id}
          target={scene.tokens.find((token) => token.id === attackTargetId)!}
          socket={socket}
          onClose={closeAttack}
          isGm={isGm}
          tokens={scene.tokens}
          userId={user.id}
        />
      )}
      {hpTokenId && scene?.tokens.some((token) => token.id === hpTokenId) && (
        <HpModal token={scene.tokens.find((token) => token.id === hpTokenId)!} isGm={isGm} onClose={closeHp} />
      )}
      {statblockKey && <StatblockModal gameId={game.id} creatureKey={statblockKey} onClose={closeStatblock} />}
      {sheetCharacterId && <SheetModal characterId={sheetCharacterId} userId={user.id} isGm={isGm} onClose={closeSheet} />}
    </Layout>
  );
}
