import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

export interface EmailPrefs {
  allComments: boolean;
  mentionsOnly: boolean;
}

export interface UserAccount {
  id: string;
  email: string;
  name: string;
  color: string;
  passwordHash: string;
  emailVerified?: boolean;
  emailPrefs?: EmailPrefs;
  createdAt: string;
}

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  color: string;
  emailVerified?: boolean;
  emailPrefs: EmailPrefs;
}

const SESSION_SECRET =
  process.env.SESSION_SECRET ||
  process.env.KV_REST_API_TOKEN ||
  'webcanvas-dev-session-secret-change-me';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(hash, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function signSessionToken(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({ userId, exp: Date.now() + 30 * 24 * 60 * 60 * 1000 }),
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string): string | null {
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      userId?: string;
      exp?: number;
    };
    if (!data.userId || !data.exp || data.exp < Date.now()) return null;
    return data.userId;
  } catch {
    return null;
  }
}

export function extractSessionToken(req: IncomingMessage): string | null {
  const auth = req.headers.authorization;
  if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  const cookieHeader = req.headers.cookie;
  if (typeof cookieHeader === 'string') {
    for (const part of cookieHeader.split(';')) {
      const [k, ...rest] = part.trim().split('=');
      if (k === 'webcanvas_session') {
        return decodeURIComponent(rest.join('='));
      }
    }
  }
  return null;
}

export function setSessionCookie(res: ServerResponse, token: string): void {
  const isProd = Boolean(process.env.VERCEL);
  const cookie = `webcanvas_session=${encodeURIComponent(
    token,
  )}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${30 * 24 * 60 * 60}${
    isProd ? '; Secure' : ''
  }`;
  res.setHeader('Set-Cookie', cookie);
}

export function clearSessionCookie(res: ServerResponse): void {
  res.setHeader(
    'Set-Cookie',
    'webcanvas_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0',
  );
}

export function toPublicUser(user: UserAccount): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    color: user.color,
    emailVerified: Boolean(user.emailVerified),
    emailPrefs: user.emailPrefs || { allComments: true, mentionsOnly: true },
  };
}
