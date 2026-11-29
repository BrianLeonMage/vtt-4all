import type { ZodType, z } from 'zod';

/** Error con código HTTP. Lo convierte en respuesta el manejador de errores de app.ts. */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export const badRequest = (message: string, details?: unknown) => new HttpError(400, message, details);
export const unauthorized = (message = 'Inicia sesión para continuar') => new HttpError(401, message);
export const forbidden = (message = 'No tienes permiso para hacer esto') => new HttpError(403, message);
export const notFound = (message = 'No encontrado') => new HttpError(404, message);
export const conflict = (message: string) => new HttpError(409, message);
export const tooMany = (message: string) => new HttpError(429, message);

/** Valida con Zod y lanza 400 con los detalles si no pasa. */
export function parse<S extends ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success) throw badRequest('Datos no válidos', result.error.flatten());
  return result.data as z.output<S>;
}
