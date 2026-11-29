/** Error devuelto por la API, con el mensaje del servidor. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  form?: FormData;
}

/** Llama a la API del servidor con la cookie de sesión. */
export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const hasPayload = options.body !== undefined || options.form !== undefined;
  const init: RequestInit = {
    method: options.method ?? (hasPayload ? 'POST' : 'GET'),
    credentials: 'same-origin',
  };
  if (options.form) {
    init.body = options.form;
  } else if (options.body !== undefined) {
    init.body = JSON.stringify(options.body);
    init.headers = { 'Content-Type': 'application/json' };
  }

  const response = await fetch(path, init);
  if (response.status === 204) return undefined as T;

  const data = (await response.json().catch(() => null)) as { error?: string; details?: unknown } | null;
  if (!response.ok) throw new ApiError(response.status, data?.error ?? response.statusText, data?.details);
  return data as T;
}

/** Mensaje legible de cualquier error. */
export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}
