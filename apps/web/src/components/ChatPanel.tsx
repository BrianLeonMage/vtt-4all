import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { ChatMessage } from '@vtt4all/shared';

interface Props {
  messages: ChatMessage[];
  isGm: boolean;
  onSend: (body: string) => Promise<void>;
  onRoll: (expression: string, options: { label?: string; secret: boolean }) => Promise<void>;
}

const QUICK_DICE = ['1d4', '1d6', '1d8', '1d10', '1d12', '1d20', '1d100'];

function MetaHeader({ message }: { message: ChatMessage }) {
  const { t } = useTranslation();
  const meta = message.meta;
  if (!meta) return null;
  if (meta.type === 'attack') {
    const verdict = meta.crit
      ? { text: t('attack.crit'), className: 'verdict verdict--crit' }
      : meta.hit === true
        ? { text: t('attack.hit'), className: 'verdict verdict--hit' }
        : meta.hit === false
          ? { text: meta.natural === 1 ? t('attack.fumble') : t('attack.miss'), className: 'verdict verdict--miss' }
          : { text: t('attack.unknownAc'), className: 'verdict' };
    return (
      <div className="roll__meta">
        <span className="roll__label">{t('attack.chatAttack', { attacker: meta.attacker, target: meta.target, spell: meta.spell })}</span>
        <span className={verdict.className}>{verdict.text}</span>
      </div>
    );
  }
  const type = meta.damageType ? t(`compendium.damageTypes.${meta.damageType}`, { defaultValue: meta.damageType }) : '';
  return (
    <div className="roll__meta">
      <span className="roll__label">
        {t('attack.chatDamage', { spell: meta.spell, target: meta.target, type })}
        {meta.crit && ` · ${t('attack.critShort')}`}
      </span>
      {meta.applied !== null && meta.applied !== undefined && (
        <span className={meta.targetDefeated ? 'verdict verdict--crit' : 'muted'}>
          {meta.adjustment && `${t(`attack.adjustments.${meta.adjustment}`)} · `}
          {t('attack.applied', { amount: meta.applied, target: meta.target })}
          {meta.targetDefeated && ` ${t('attack.falls', { target: meta.target })}`}
        </span>
      )}
    </div>
  );
}

function RollView({ message }: { message: ChatMessage }) {
  const { t } = useTranslation();
  const roll = message.roll;
  if (!roll) return null;
  return (
    <div className="roll">
      <MetaHeader message={message} />
      {message.body && <span className="roll__label">{message.body}</span>}
      <div className="roll__main">
        <strong className="roll__total">{roll.total}</strong>
        <span className="muted">{roll.expression}</span>
      </div>
      <span className="roll__dice">
        {roll.dice.map((die, i) => (
          <span key={i}>
            {die.term.sign < 0 ? '− ' : ''}[
            {die.rolls.map((value, index) => (
              <span key={index} className={die.kept.includes(index) ? undefined : 'roll__dropped'}>
                {index > 0 ? ', ' : ''}
                {value}
              </span>
            ))}
            ]{' '}
          </span>
        ))}
        {roll.modifier !== 0 && (roll.modifier > 0 ? `+ ${roll.modifier}` : `− ${Math.abs(roll.modifier)}`)}
      </span>
      {message.whisperTo && <span className="badge">{t('chat.secret')}</span>}
    </div>
  );
}

export function ChatPanel({ messages, isGm, onSend, onRoll }: Props) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [secret, setSecret] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages.length]);

  async function run(action: () => Promise<void>) {
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const value = text.trim();
    if (!value) return;
    // "/r 1d20+5 Ataque" tira dados; cualquier otra cosa es un mensaje.
    const command = /^\/(?:r|roll|t|tirar)\s+(\S+)\s*(.*)$/i.exec(value);
    await run(async () => {
      if (command) await onRoll(command[1]!, { label: command[2] || undefined, secret });
      else await onSend(value);
      setText('');
    });
  }

  return (
    <div className="chat">
      <ol className="chat__list" ref={listRef}>
        {messages.map((message) => (
          <li key={message.id} className={message.kind === 'roll' ? 'chat__item chat__item--roll' : 'chat__item'}>
            <span className="chat__author">{message.displayName}</span>
            {message.kind === 'roll' ? <RollView message={message} /> : <span className="chat__body">{message.body}</span>}
          </li>
        ))}
        {messages.length === 0 && <li className="muted">{t('chat.empty')}</li>}
      </ol>

      <div className="chat__dice">
        {QUICK_DICE.map((dice) => (
          <button key={dice} type="button" className="button--small" onClick={() => void run(() => onRoll(dice, { secret }))}>
            {dice.slice(1)}
          </button>
        ))}
        <button type="button" className="button--small" onClick={() => void run(() => onRoll('2d20kh1', { label: t('chat.advantage'), secret }))}>
          {t('chat.advShort')}
        </button>
        <button type="button" className="button--small" onClick={() => void run(() => onRoll('2d20kl1', { label: t('chat.disadvantage'), secret }))}>
          {t('chat.disShort')}
        </button>
      </div>

      <form className="chat__form" onSubmit={handleSubmit}>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t('chat.placeholder')}
          aria-label={t('chat.placeholder')}
          maxLength={500}
        />
        <button type="submit">{t('chat.send')}</button>
      </form>
      <label className="chat__secret">
        <input type="checkbox" checked={secret} onChange={(e) => setSecret(e.target.checked)} />
        {isGm ? t('chat.secretGm') : t('chat.secretPlayer')}
      </label>
      {error && <p className="error">{error}</p>}
    </div>
  );
}
