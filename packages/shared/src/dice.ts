/**
 * Motor de dados.
 *
 * Notación soportada (sin espacios importantes, mayúsculas o minúsculas):
 *   d20            un dado de 20
 *   2d6+3          dos dados de 6 más 3
 *   1d20+5-1       varios modificadores
 *   2d20kh1        ventaja: tira 2d20 y se queda con el más alto
 *   2d20kl1        desventaja: se queda con el más bajo
 *   4d6kh3         tirar características
 *   1d8+1d6+2      varios grupos de dados
 *
 * Las tiradas de una partida se calculan en el servidor; el cliente solo
 * anima el resultado que recibe. La función de azar se puede inyectar para
 * pruebas o para usar un generador con semilla.
 */

/** Devuelve un entero uniforme entre 1 y `sides`, ambos incluidos. */
export type RandomInt = (sides: number) => number;

export interface DiceTerm {
  kind: 'dice';
  sign: 1 | -1;
  count: number;
  sides: number;
  keep?: { mode: 'highest' | 'lowest'; count: number };
}

export interface ConstantTerm {
  kind: 'constant';
  sign: 1 | -1;
  value: number;
}

export type Term = DiceTerm | ConstantTerm;

export interface DiceTermResult {
  term: DiceTerm;
  rolls: number[];
  /** Índices de `rolls` que cuentan para el total. */
  kept: number[];
  subtotal: number;
}

export interface RollResult {
  expression: string;
  total: number;
  dice: DiceTermResult[];
  modifier: number;
}

export class DiceError extends Error {
  override name = 'DiceError';
}

export const DICE_LIMITS = {
  maxDicePerTerm: 100,
  maxSides: 1000,
  maxTerms: 20,
  maxExpressionLength: 100,
} as const;

const TERM_PATTERN = /^(\d*)d(\d+)(?:(kh|kl)(\d+))?$/;

/** Convierte una expresión como "2d20kh1+5" en una lista de términos. */
export function parseDice(expression: string): Term[] {
  const clean = expression.replace(/\s+/g, '').toLowerCase();
  if (clean.length === 0) throw new DiceError('Expresión vacía');
  if (clean.length > DICE_LIMITS.maxExpressionLength) throw new DiceError('Expresión demasiado larga');

  const parts = clean.match(/[+-]?[^+-]+/g);
  if (!parts || parts.join('') !== clean) throw new DiceError(`Expresión no válida: ${expression}`);
  if (parts.length > DICE_LIMITS.maxTerms) throw new DiceError('Demasiados términos');

  return parts.map((part) => {
    const sign: 1 | -1 = part.startsWith('-') ? -1 : 1;
    const body = part.replace(/^[+-]/, '');

    if (/^\d+$/.test(body)) {
      return { kind: 'constant', sign, value: Number(body) } satisfies ConstantTerm;
    }

    const match = TERM_PATTERN.exec(body);
    if (!match) throw new DiceError(`Término no válido: ${part}`);

    const [, countRaw, sidesRaw, keepMode, keepRaw] = match;
    const count = countRaw ? Number(countRaw) : 1;
    const sides = Number(sidesRaw);

    if (count < 1 || count > DICE_LIMITS.maxDicePerTerm) throw new DiceError(`Cantidad de dados fuera de rango: ${part}`);
    if (sides < 2 || sides > DICE_LIMITS.maxSides) throw new DiceError(`Caras fuera de rango: ${part}`);

    const term: DiceTerm = { kind: 'dice', sign, count, sides };
    if (keepMode && keepRaw) {
      const keepCount = Number(keepRaw);
      if (keepCount < 1 || keepCount > count) throw new DiceError(`No puedes quedarte con ${keepCount} de ${count} dados`);
      term.keep = { mode: keepMode === 'kh' ? 'highest' : 'lowest', count: keepCount };
    }
    return term;
  });
}

/** Azar uniforme con `crypto.getRandomValues` (Node 19+ y navegadores), sin sesgo de módulo. */
export const cryptoRandomInt: RandomInt = (sides) => {
  const buffer = new Uint32Array(1);
  const limit = Math.floor(0x1_0000_0000 / sides) * sides;
  let value: number;
  do {
    globalThis.crypto.getRandomValues(buffer);
    value = buffer[0]!;
  } while (value >= limit);
  return (value % sides) + 1;
};

function keptIndices(rolls: number[], keep: DiceTerm['keep']): number[] {
  const all = rolls.map((_, index) => index);
  if (!keep) return all;
  const sorted = [...all].sort((a, b) =>
    keep.mode === 'highest' ? rolls[b]! - rolls[a]! : rolls[a]! - rolls[b]!,
  );
  return sorted.slice(0, keep.count).sort((a, b) => a - b);
}

/** Duplica la cantidad de dados de una expresión (golpe crítico): "2d6+3" → "4d6+3". */
export function doubleDice(expression: string): string {
  return parseDice(expression)
    .map((term, index) => {
      const sign = term.sign < 0 ? '-' : index === 0 ? '' : '+';
      if (term.kind === 'constant') return `${sign}${term.value}`;
      const keep = term.keep ? `${term.keep.mode === 'highest' ? 'kh' : 'kl'}${term.keep.count * 2}` : '';
      return `${sign}${term.count * 2}d${term.sides}${keep}`;
    })
    .join('');
}

/** Tira una expresión de dados. */
export function roll(expression: string, random: RandomInt = cryptoRandomInt): RollResult {
  const terms = parseDice(expression);
  const dice: DiceTermResult[] = [];
  let modifier = 0;

  for (const term of terms) {
    if (term.kind === 'constant') {
      modifier += term.sign * term.value;
      continue;
    }
    const rolls = Array.from({ length: term.count }, () => random(term.sides));
    const kept = keptIndices(rolls, term.keep);
    const subtotal = term.sign * kept.reduce((sum, index) => sum + rolls[index]!, 0);
    dice.push({ term, rolls, kept, subtotal });
  }

  const total = dice.reduce((sum, result) => sum + result.subtotal, 0) + modifier;
  return { expression: expression.replace(/\s+/g, ''), total, dice, modifier };
}
