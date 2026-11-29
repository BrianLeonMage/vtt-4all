import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import { loginSchema, registerSchema } from '@vtt4all/shared';
import { requireUser, type AppContext } from '../context.js';
import { conflict, parse, tooMany, unauthorized } from '../lib/errors.js';
import { hashPassword, verifyPassword } from '../lib/password.js';
import { RateLimiter } from '../lib/rate-limit.js';
import { toPublicUser } from '../store.js';

export const SESSION_COOKIE = 'vtt4all_session';

const loginLimiter = new RateLimiter(10, 15 * 60 * 1000);

export function registerAuthRoutes(app: FastifyInstance, { store, config }: AppContext): void {
  // Identifica al usuario en cada petición a partir de la cookie de sesión.
  app.decorateRequest('user', null);
  app.addHook('onRequest', async (request) => {
    const token = request.cookies[SESSION_COOKIE];
    const user = token ? store.findUserBySession(token) : undefined;
    request.user = user ? toPublicUser(user) : null;
  });

  function startSession(reply: FastifyReply, userId: string): void {
    const { token, expiresAt } = store.createSession(userId);
    reply.setCookie(SESSION_COOKIE, token, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: config.cookieSecure,
      expires: expiresAt,
    });
  }

  app.post('/api/auth/register', async (request, reply) => {
    const input = parse(registerSchema, request.body);
    if (store.findUserByEmail(input.email)) throw conflict('Ya existe una cuenta con ese correo');

    const passwordHash = await hashPassword(input.password);
    // El primer usuario del servidor es el administrador.
    const user = store.transaction(() =>
      store.createUser({
        email: input.email,
        displayName: input.displayName,
        passwordHash,
        locale: input.locale,
        role: store.countUsers() === 0 ? 'admin' : 'user',
      }),
    );

    startSession(reply, user.id);
    return reply.code(201).send(toPublicUser(user));
  });

  app.post('/api/auth/login', async (request, reply) => {
    const input = parse(loginSchema, request.body);
    const key = `${request.ip}:${input.email}`;
    if (!loginLimiter.hit(key)) throw tooMany('Demasiados intentos. Espera unos minutos.');

    const user = store.findUserByEmail(input.email);
    // Verificamos aunque no exista el usuario, para que la respuesta tarde lo mismo.
    const valid = await verifyPassword(input.password, user?.passwordHash ?? 'scrypt$32768$8$1$AAAA$AAAA');
    if (!user || !valid) throw unauthorized('Correo o contraseña incorrectos');

    loginLimiter.reset(key);
    startSession(reply, user.id);
    return toPublicUser(user);
  });

  app.post('/api/auth/logout', async (request, reply) => {
    const token = request.cookies[SESSION_COOKIE];
    if (token) store.deleteSession(token);
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return reply.code(204).send();
  });

  app.get('/api/auth/me', async (request) => requireUser(request));

  app.patch('/api/auth/me', async (request) => {
    const user = requireUser(request);
    const { locale } = parse(z.object({ locale: z.enum(['es', 'en']) }), request.body);
    store.updateUserLocale(user.id, locale);
    return { ...user, locale };
  });
}
