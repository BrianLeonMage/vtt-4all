import { describe, expect, it } from 'vitest';
import { readCookie } from './cookies.js';
import { readImageInfo } from './image-size.js';
import { newInviteCode } from './ids.js';
import { hashPassword, verifyPassword } from './password.js';
import { RateLimiter } from './rate-limit.js';

describe('readImageInfo', () => {
  it('lee PNG', () => {
    const png = Buffer.alloc(40);
    png.writeUInt32BE(0x89504e47, 0);
    png.write('IHDR', 12, 'ascii');
    png.writeUInt32BE(1920, 16);
    png.writeUInt32BE(1080, 20);
    expect(readImageInfo(png)).toEqual({ type: 'png', width: 1920, height: 1080 });
  });

  it('lee JPEG', () => {
    const jpeg = Buffer.from([
      0xff, 0xd8, 0xff, 0xe0, 0, 16, ...Array<number>(14).fill(0),
      0xff, 0xc0, 0, 17, 8, 0x02, 0x58, 0x03, 0x20, 3, ...Array<number>(20).fill(0),
    ]);
    expect(readImageInfo(jpeg)).toEqual({ type: 'jpeg', width: 800, height: 600 });
  });

  it('lee WebP extendido', () => {
    const webp = Buffer.alloc(40);
    webp.write('RIFF', 0, 'ascii');
    webp.write('WEBP', 8, 'ascii');
    webp.write('VP8X', 12, 'ascii');
    webp.writeUIntLE(1023, 24, 3);
    webp.writeUIntLE(767, 27, 3);
    expect(readImageInfo(webp)).toEqual({ type: 'webp', width: 1024, height: 768 });
  });

  it('rechaza lo que no es imagen', () => {
    expect(readImageInfo(Buffer.from('<svg onload="alert(1)">'.padEnd(40)))).toBeNull();
  });
});

describe('contraseñas', () => {
  it('verifica la contraseña correcta y rechaza las demás', async () => {
    const hash = await hashPassword('secreto123');
    expect(await verifyPassword('secreto123', hash)).toBe(true);
    expect(await verifyPassword('otra', hash)).toBe(false);
    expect(await verifyPassword('x', 'basura')).toBe(false);
  });
});

describe('utilidades', () => {
  it('lee cookies', () => {
    expect(readCookie('a=1; vtt4all_session=abc%3D; b=2', 'vtt4all_session')).toBe('abc=');
    expect(readCookie(undefined, 'x')).toBeUndefined();
  });

  it('genera códigos de invitación sin caracteres confusos', () => {
    for (let i = 0; i < 200; i++) expect(newInviteCode()).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
  });

  it('limita intentos por ventana de tiempo', () => {
    const limiter = new RateLimiter(2, 1000);
    expect(limiter.hit('k', 0)).toBe(true);
    expect(limiter.hit('k', 10)).toBe(true);
    expect(limiter.hit('k', 20)).toBe(false);
    expect(limiter.hit('k', 2000)).toBe(true);
  });
});
