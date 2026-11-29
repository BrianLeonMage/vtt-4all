import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

function readPort(value: string | undefined): number {
  const port = Number(value ?? 3000);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error(`PORT debe ser un entero entre 1024 y 65535 (recibido: ${value})`);
  }
  return port;
}

const dataDir = resolve(process.env.DATA_DIR ?? './data');

export const config = {
  port: readPort(process.env.PORT),
  /** 0.0.0.0 para que otros dispositivos de la red puedan conectarse. */
  host: process.env.HOST ?? '0.0.0.0',
  dataDir,
  databaseFile: resolve(dataDir, 'vtt-4all.sqlite'),
  uploadsDir: resolve(dataDir, 'uploads'),
  isProduction: process.env.NODE_ENV === 'production',
  /** Activa `Secure` en la cookie de sesión. Ponlo en true cuando sirvas por HTTPS. */
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  /** Confiar en X-Forwarded-For (detrás de un túnel o proxy). */
  trustProxy: process.env.TRUST_PROXY === 'true',
} as const;

export function ensureDataDirs(): void {
  mkdirSync(config.dataDir, { recursive: true });
  mkdirSync(config.uploadsDir, { recursive: true });
}
