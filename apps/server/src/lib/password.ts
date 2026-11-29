import { randomBytes, scrypt as scryptCallback, timingSafeEqual, type ScryptOptions } from 'node:crypto';

/**
 * Contraseñas con scrypt, que viene en Node: sin dependencias nativas, funciona en Termux.
 * Formato guardado: scrypt$N$r$p$salt$hash (salt y hash en base64url).
 */

const N = 2 ** 15;
const r = 8;
const p = 1;
const KEY_LENGTH = 64;
// scrypt necesita ~128·N·r bytes; damos margen.
const MAX_MEMORY = 128 * N * r * 2;

function scrypt(password: string, salt: Buffer, keylen: number, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, keylen, options, (error, key) => (error ? reject(error) : resolve(key)));
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password.normalize('NFKC'), salt, KEY_LENGTH, { N, r, p, maxmem: MAX_MEMORY });
  return ['scrypt', N, r, p, salt.toString('base64url'), key.toString('base64url')].join('$');
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, nRaw, rRaw, pRaw, saltRaw, hashRaw] = stored.split('$');
  if (scheme !== 'scrypt' || !nRaw || !rRaw || !pRaw || !saltRaw || !hashRaw) return false;
  const expected = Buffer.from(hashRaw, 'base64url');
  const options = { N: Number(nRaw), r: Number(rRaw), p: Number(pRaw) };
  const key = await scrypt(password.normalize('NFKC'), Buffer.from(saltRaw, 'base64url'), expected.length, {
    ...options,
    maxmem: 128 * options.N * options.r * 2,
  });
  return key.length === expected.length && timingSafeEqual(key, expected);
}
