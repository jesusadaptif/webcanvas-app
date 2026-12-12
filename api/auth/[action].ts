import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  clearSessionCookie,
  extractSessionToken,
  hashPassword,
  setSessionCookie,
  signSessionToken,
  toPublicUser,
  verifyPassword,
  verifySessionToken,
  type UserAccount,
} from '../_auth.js';
import {
  deleteUserFromStore,
  getUserByEmailFromStore,
  getUserByIdFromStore,
  saveUserToStore,
} from '../_store.js';

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        resolve({});
      }
    });
  });
}

function sendJson(res: ServerResponse, status: number, data: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const reqUrl = new URL(req.url || '/', 'http://localhost');
  const action = reqUrl.pathname.split('/').pop();

  if (action === 'me' && req.method === 'GET') {
    const token = extractSessionToken(req);
    const userId = token ? verifySessionToken(token) : null;
    const user = userId ? await getUserByIdFromStore(userId) : null;
    sendJson(res, 200, { user: user ? toPublicUser(user) : null });
    return;
  }

  if (action === 'logout' && req.method === 'POST') {
    clearSessionCookie(res);
    sendJson(res, 200, { ok: true });
    return;
  }

  if (action === 'register' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const color = typeof body.color === 'string' ? body.color : '#3b82f6';

    if (!email || !password || password.length < 4 || !name) {
      sendJson(res, 400, {
        error: 'Completa nombre, correo y contraseña (mínimo 4 caracteres).',
      });
      return;
    }

    const existing = await getUserByEmailFromStore(email);
    if (existing) {
      sendJson(res, 409, { error: 'Ya existe una cuenta con ese correo.' });
      return;
    }

    const user: UserAccount = {
      id: `usr-${Math.random().toString(36).slice(2, 10)}`,
      email,
      name,
      color,
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
    };
    await saveUserToStore(user);

    const token = signSessionToken(user.id);
    setSessionCookie(res, token);
    sendJson(res, 201, { user: toPublicUser(user), token });
    return;
  }

  if (action === 'login' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    const user = email ? await getUserByEmailFromStore(email) : null;
    if (!user || !verifyPassword(password, user.passwordHash)) {
      sendJson(res, 401, { error: 'Correo o contraseña incorrectos.' });
      return;
    }

    const token = signSessionToken(user.id);
    setSessionCookie(res, token);
    sendJson(res, 200, { user: toPublicUser(user), token });
    return;
  }

  if (action === 'profile' && req.method === 'PUT') {
    const token = extractSessionToken(req);
    const userId = token ? verifySessionToken(token) : null;
    const user = userId ? await getUserByIdFromStore(userId) : null;
    if (!user) {
      sendJson(res, 401, { error: 'No autenticado.' });
      return;
    }

    const body = await readJsonBody(req);
    if (typeof body.name === 'string' && body.name.trim()) {
      user.name = body.name.trim();
    }
    if (typeof body.color === 'string' && body.color) {
      user.color = body.color;
    }
    await saveUserToStore(user);
    sendJson(res, 200, { user: toPublicUser(user) });
    return;
  }

  if (action === 'account' && req.method === 'DELETE') {
    const token = extractSessionToken(req);
    const userId = token ? verifySessionToken(token) : null;
    const user = userId ? await getUserByIdFromStore(userId) : null;
    if (!user) {
      sendJson(res, 401, { error: 'No autenticado.' });
      return;
    }

    await deleteUserFromStore(user);
    clearSessionCookie(res);
    sendJson(res, 200, { ok: true });
    return;
  }

  sendJson(res, 404, { error: 'Not Found' });
}
