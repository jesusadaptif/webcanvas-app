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
  getUserByEmailFromStore,
  getUserByIdFromStore,
  saveUserToStore,
  deleteUserFromStore,
} from '../_store.js';
import { sendRegistrationConfirmationEmail } from '../_mailer.js';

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

  if (action === 'verify' && req.method === 'GET') {
    const token = reqUrl.searchParams.get('token') || '';
    const userId = token ? verifySessionToken(token) : null;
    const user = userId ? await getUserByIdFromStore(userId) : null;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    if (!user) {
      res.statusCode = 400;
      res.end('<h2>Enlace inválido o expirado.</h2>');
      return;
    }
    user.emailVerified = true;
    await saveUserToStore(user);
    res.statusCode = 200;
    res.end(`
      <!doctype html>
      <html>
        <body style="font-family:system-ui,sans-serif;background:#18181b;color:#f4f4f5;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;text-align:center;">
          <div style="max-width:420px;padding:24px;background:#27272a;border-radius:16px;">
            <h2 style="margin:0 0 8px;">¡Correo confirmado!</h2>
            <p style="margin:0 0 18px;font-size:14px;color:#d4d4d8;">Tu cuenta (${user.email}) ha sido verificada correctamente.</p>
            <a href="/" style="display:inline-block;padding:10px 18px;background:#2563eb;color:#fff;text-decoration:none;border-radius:8px;font-weight:600;font-size:14px;">Ir a WebCanvas</a>
          </div>
        </body>
      </html>
    `);
    return;
  }

  if (action === 'me' && req.method === 'GET') {
    const token = extractSessionToken(req);
    const userId = token ? verifySessionToken(token) : null;
    const user = userId ? await getUserByIdFromStore(userId) : null;
    sendJson(res, 200, { user: user ? toPublicUser(user) : null });
    return;
  }

  if (action === 'resend-verification' && req.method === 'POST') {
    const token = extractSessionToken(req);
    const userId = token ? verifySessionToken(token) : null;
    const user = userId ? await getUserByIdFromStore(userId) : null;
    if (!user) {
      sendJson(res, 401, { error: 'No autenticado.' });
      return;
    }
    if (!process.env.RESEND_API_KEY) {
      sendJson(res, 400, {
        error:
          'El envío de correos aún no está configurado en el servidor (falta RESEND_API_KEY en Vercel).',
      });
      return;
    }
    const verifyToken = signSessionToken(user.id);
    const proto = (req.headers['x-forwarded-proto'] as string) || 'https';
    const host = req.headers.host || 'webcanvas-app.vercel.app';
    const verifyUrl = `${proto}://${host}/api/auth/verify?token=${encodeURIComponent(verifyToken)}`;
    const sent = await sendRegistrationConfirmationEmail({
      to: user.email,
      name: user.name,
      verifyUrl,
    });
    if (!sent) {
      sendJson(res, 502, {
        error: 'No se pudo enviar el correo. Verifica tu RESEND_API_KEY o dominio en Resend.',
      });
      return;
    }
    sendJson(res, 200, { ok: true, message: `Correo enviado a ${user.email}` });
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
      emailVerified: false,
      emailPrefs: { allComments: true, mentionsOnly: true },
      createdAt: new Date().toISOString(),
    };
    await saveUserToStore(user);

    const token = signSessionToken(user.id);
    const proto = (req.headers['x-forwarded-proto'] as string) || 'https';
    const host = req.headers.host || 'webcanvas-app.vercel.app';
    const verifyUrl = `${proto}://${host}/api/auth/verify?token=${encodeURIComponent(token)}`;
    await sendRegistrationConfirmationEmail({ to: user.email, name: user.name, verifyUrl });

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
    if (body.emailPrefs && typeof body.emailPrefs === 'object') {
      const prefs = body.emailPrefs as { allComments?: boolean; mentionsOnly?: boolean };
      user.emailPrefs = {
        allComments:
          typeof prefs.allComments === 'boolean'
            ? prefs.allComments
            : user.emailPrefs?.allComments ?? true,
        mentionsOnly:
          typeof prefs.mentionsOnly === 'boolean'
            ? prefs.mentionsOnly
            : user.emailPrefs?.mentionsOnly ?? true,
      };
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
