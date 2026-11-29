import type { ReactNode } from 'react';

/**
 * Muestra el texto del SRD con su formato básico: párrafos, listas con "* ",
 * **negritas** e _itálicas_. No usa innerHTML: todo se construye como elementos.
 */
function inline(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const pattern = /\*\*([^*]+)\*\*|_([^_]+)_/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    if (match[1] !== undefined) parts.push(<strong key={match.index}>{match[1]}</strong>);
    else parts.push(<em key={match.index}>{match[2]}</em>);
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

export function RichText({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length === 0) return;
    blocks.push(
      <ul key={`list-${blocks.length}`}>
        {list.map((item, index) => (
          <li key={index}>{inline(item)}</li>
        ))}
      </ul>,
    );
    list = [];
  };

  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    const bullet = /^[*-]\s+(.*)$/.exec(trimmed);
    if (bullet) {
      list.push(bullet[1]!);
      continue;
    }
    flush();
    if (trimmed) blocks.push(<p key={`p-${blocks.length}`}>{inline(trimmed)}</p>);
  }
  flush();
  return <div className="rich-text">{blocks}</div>;
}
