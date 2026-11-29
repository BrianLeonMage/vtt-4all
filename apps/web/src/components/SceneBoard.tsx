import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useTranslation } from 'react-i18next';
import type { SceneSummary, Token } from '@vtt4all/shared';

interface Props {
  scene: SceneSummary;
  tokens: Token[];
  selectedId: string | null;
  canMove: (token: Token) => boolean;
  onSelect: (tokenId: string | null) => void;
  /** Durante el arrastre (se llama como mucho cada ~50 ms). */
  onMoving: (tokenId: string, x: number, y: number) => void;
  /** Al soltar. */
  onMoved: (tokenId: string, x: number, y: number) => void;
  /** Clic derecho, o mantener presionado en pantallas táctiles. Coordenadas de pantalla. */
  onTokenMenu: (tokenId: string, clientX: number, clientY: number) => void;
}

interface View {
  scale: number;
  x: number;
  y: number;
}

const DEFAULT_WIDTH = 1600;
const DEFAULT_HEIGHT = 1200;
const MIN_SCALE = 0.1;
const MAX_SCALE = 6;
const MOVE_THROTTLE_MS = 50;
const LONG_PRESS_MS = 550;
const LONG_PRESS_TOLERANCE_PX = 8;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * Mapa de la escena: imagen de fondo y tokens que se mueven libremente, sin cuadrícula.
 * Arrastrar el fondo mueve la vista; la rueda o el gesto de pellizco hacen zoom.
 * Funciona con ratón, lápiz y pantallas táctiles (Pointer Events).
 */
export function SceneBoard({ scene, tokens, selectedId, canMove, onSelect, onMoving, onMoved, onTokenMenu }: Props) {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ scale: 1, x: 0, y: 0 });
  const viewRef = useRef(view);
  viewRef.current = view;

  const [dragging, setDragging] = useState<{ id: string; x: number; y: number } | null>(null);
  const draggingRef = useRef<{ id: string; dx: number; dy: number; lastSent: number; x: number; y: number } | null>(null);
  const panRef = useRef<{ startX: number; startY: number; viewX: number; viewY: number; moved: boolean } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{ distance: number; scale: number } | null>(null);
  const longPressRef = useRef<{ timer: number; x: number; y: number } | null>(null);
  const lastPointerType = useRef<string>('mouse');

  const cancelLongPress = () => {
    if (longPressRef.current) window.clearTimeout(longPressRef.current.timer);
    longPressRef.current = null;
  };

  useEffect(() => cancelLongPress, []);

  const width = scene.width ?? DEFAULT_WIDTH;
  const height = scene.height ?? DEFAULT_HEIGHT;
  const tokenDiameter = (token: Token) => token.size * scene.pxPer5ft;

  const fit = useCallback(() => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const scale = clamp(Math.min(rect.width / width, rect.height / height) * 0.95, MIN_SCALE, MAX_SCALE);
    setView({ scale, x: (rect.width - width * scale) / 2, y: (rect.height - height * scale) / 2 });
  }, [width, height]);

  useEffect(() => {
    fit();
  }, [fit, scene.id]);

  /** Zoom manteniendo fijo el punto (cx, cy) de la pantalla, relativo al contenedor. */
  const zoomAt = useCallback((factor: number, cx: number, cy: number) => {
    setView((current) => {
      const scale = clamp(current.scale * factor, MIN_SCALE, MAX_SCALE);
      const ratio = scale / current.scale;
      return { scale, x: cx - (cx - current.x) * ratio, y: cy - (cy - current.y) * ratio };
    });
  }, []);

  // La rueda necesita un listener no pasivo para poder cancelar el scroll de la página.
  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      zoomAt(event.deltaY < 0 ? 1.1 : 1 / 1.1, event.clientX - rect.left, event.clientY - rect.top);
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  function toScene(clientX: number, clientY: number) {
    const rect = containerRef.current!.getBoundingClientRect();
    const { scale, x, y } = viewRef.current;
    return { x: (clientX - rect.left - x) / scale, y: (clientY - rect.top - y) / scale };
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    lastPointerType.current = event.pointerType;
    // Con ratón, solo el botón principal arrastra; el derecho abre el menú (onContextMenu).
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    containerRef.current?.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    // Dos dedos: pellizco para hacer zoom. Cancela cualquier arrastre.
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
      pinchRef.current = { distance: Math.hypot(a.x - b.x, a.y - b.y), scale: viewRef.current.scale };
      cancelLongPress();
      draggingRef.current = null;
      setDragging(null);
      panRef.current = null;
      return;
    }

    const tokenId = (event.target as HTMLElement).closest<HTMLElement>('[data-token-id]')?.dataset.tokenId;
    const token = tokenId ? tokens.find((candidate) => candidate.id === tokenId) : undefined;
    if (token) {
      onSelect(token.id);
      // En pantallas táctiles, mantener presionado abre el menú del token.
      if (event.pointerType !== 'mouse') {
        const { clientX, clientY } = event;
        cancelLongPress();
        longPressRef.current = {
          x: clientX,
          y: clientY,
          timer: window.setTimeout(() => {
            longPressRef.current = null;
            draggingRef.current = null;
            setDragging(null);
            pointers.current.clear();
            onTokenMenu(token.id, clientX, clientY);
          }, LONG_PRESS_MS),
        };
      }
      if (canMove(token)) {
        const point = toScene(event.clientX, event.clientY);
        draggingRef.current = { id: token.id, dx: point.x - token.x, dy: point.y - token.y, lastSent: 0, x: token.x, y: token.y };
        setDragging({ id: token.id, x: token.x, y: token.y });
      }
      return;
    }

    panRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      viewX: viewRef.current.x,
      viewY: viewRef.current.y,
      moved: false,
    };
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    const press = longPressRef.current;
    if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > LONG_PRESS_TOLERANCE_PX) cancelLongPress();

    if (pinchRef.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
      const rect = containerRef.current!.getBoundingClientRect();
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      const target = clamp(pinchRef.current.scale * (distance / pinchRef.current.distance), MIN_SCALE, MAX_SCALE);
      zoomAt(target / viewRef.current.scale, (a.x + b.x) / 2 - rect.left, (a.y + b.y) / 2 - rect.top);
      return;
    }

    const drag = draggingRef.current;
    if (drag) {
      const point = toScene(event.clientX, event.clientY);
      drag.x = clamp(point.x - drag.dx, 0, width);
      drag.y = clamp(point.y - drag.dy, 0, height);
      setDragging({ id: drag.id, x: drag.x, y: drag.y });
      const now = performance.now();
      if (now - drag.lastSent > MOVE_THROTTLE_MS) {
        drag.lastSent = now;
        onMoving(drag.id, drag.x, drag.y);
      }
      return;
    }

    const pan = panRef.current;
    if (pan) {
      const dx = event.clientX - pan.startX;
      const dy = event.clientY - pan.startY;
      if (Math.abs(dx) + Math.abs(dy) > 3) pan.moved = true;
      setView((current) => ({ ...current, x: pan.viewX + dx, y: pan.viewY + dy }));
    }
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    cancelLongPress();
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinchRef.current = null;

    const drag = draggingRef.current;
    if (drag) {
      draggingRef.current = null;
      setDragging(null);
      const token = tokens.find((candidate) => candidate.id === drag.id);
      if (token && (token.x !== drag.x || token.y !== drag.y)) onMoved(drag.id, drag.x, drag.y);
    }

    const pan = panRef.current;
    if (pan) {
      panRef.current = null;
      // Un toque en el fondo sin arrastrar quita la selección.
      if (!pan.moved) onSelect(null);
    }
  }

  function handleContextMenu(event: ReactMouseEvent<HTMLDivElement>) {
    event.preventDefault();
    // En táctil lo maneja la pulsación larga (algunos navegadores también disparan este evento).
    if (lastPointerType.current !== 'mouse') return;
    const tokenId = (event.target as HTMLElement).closest<HTMLElement>('[data-token-id]')?.dataset.tokenId;
    if (tokenId) {
      onSelect(tokenId);
      onTokenMenu(tokenId, event.clientX, event.clientY);
    }
  }

  const zoomCenter = (factor: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (rect) zoomAt(factor, rect.width / 2, rect.height / 2);
  };

  return (
    <div className="board">
      <div
        ref={containerRef}
        className="board__viewport"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onContextMenu={handleContextMenu}
      >
        <div
          className="board__layer"
          style={{ width, height, transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
        >
          {scene.background ? (
            <img src={scene.background} alt="" className="board__background" draggable={false} />
          ) : (
            <div className="board__empty">{t('scene.noBackground')}</div>
          )}

          {tokens.map((token) => {
            const position = dragging?.id === token.id ? dragging : token;
            const diameter = tokenDiameter(token);
            const classes = ['token', `token--${token.disposition}`];
            if (token.id === selectedId) classes.push('token--selected');
            if (token.hidden) classes.push('token--hidden');
            if (canMove(token)) classes.push('token--movable');
            if (token.defeated) classes.push('token--defeated');
            // Sin números a la vista: solo se marca si está malherido.
            else if (!token.hp && token.bloodied) classes.push('token--bloodied');
            const hpRatio = token.hp ? Math.max(0, Math.min(1, token.hp.current / token.hp.max)) : null;
            const hpLevel = hpRatio === null ? '' : hpRatio > 0.5 ? 'high' : hpRatio > 0.25 ? 'mid' : 'low';
            return (
              <div
                key={token.id}
                data-token-id={token.id}
                className={classes.join(' ')}
                style={{
                  width: diameter,
                  height: diameter,
                  transform: `translate(${position.x - diameter / 2}px, ${position.y - diameter / 2}px)`,
                  fontSize: Math.max(10, diameter / 3.2),
                }}
                title={token.label}
              >
                <span className="token__initials">{token.label.slice(0, 2).toUpperCase()}</span>
                {hpRatio !== null && (
                  <span
                    className="token__hp"
                    style={{ height: Math.max(4, diameter * 0.09) }}
                    role="meter"
                    aria-label={t('sheet.hp')}
                    aria-valuemin={0}
                    aria-valuemax={token.hp!.max}
                    aria-valuenow={token.hp!.current}
                  >
                    <span className={`token__hp-fill token__hp-fill--${hpLevel}`} style={{ width: `${hpRatio * 100}%` }} />
                  </span>
                )}
                <span className="token__label" style={{ fontSize: Math.max(10, 12 / view.scale) }}>
                  {token.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="board__controls">
        <button type="button" onClick={() => zoomCenter(1.25)} aria-label={t('scene.zoomIn')}>
          +
        </button>
        <button type="button" onClick={() => zoomCenter(0.8)} aria-label={t('scene.zoomOut')}>
          −
        </button>
        <button type="button" onClick={fit} aria-label={t('scene.fit')}>
          ⤢
        </button>
      </div>
    </div>
  );
}
