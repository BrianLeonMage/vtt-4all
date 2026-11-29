import { randomBytes, randomInt, randomUUID } from 'node:crypto';

export const newId = (): string => randomUUID();

/** Token de sesión: 32 bytes aleatorios en base64url. */
export const newSessionToken = (): string => randomBytes(32).toString('base64url');

/** Sin 0/O ni 1/I para que el código se pueda dictar sin confusiones. */
const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function newInviteCode(length = 6): string {
  let code = '';
  for (let i = 0; i < length; i++) code += INVITE_ALPHABET[randomInt(INVITE_ALPHABET.length)];
  return code;
}
