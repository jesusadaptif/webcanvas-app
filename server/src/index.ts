import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import {
  clearSessionCookie,
  extractSessionToken,
  hashPassword,
  setSessionCookie,
  signSessionToken,
  toPublicUser,
  verifyPassword,
  verifySessionToken,
} from './auth.js';
import {
  sendCommentNotificationEmail,
  sendRegistrationConfirmationEmail,
} from './mailer.js';
import type { CommentThread, ProjectData, UserAccount, WebFrame } from './types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../data');
const DATA_FILE = path.join(DATA_DIR, 'projects.json');
const USERS_FILE = path.join(DATA_DIR, 'users.json');

fs.mkdirSync(DATA_DIR, { recursive: true });

function loadProjects(): Record<string, ProjectData> {
  if (!fs.existsSync(DATA_FILE)) {
    return {};
  }
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    return JSON.parse(raw) as Record<string, ProjectData>;
  } catch {
    return {};
  }
}

function saveProjects(projects: Record<string, ProjectData>): void {
  fs.writeFileSync(DATA_FILE, JSON.stringify(projects, null, 2), 'utf-8');
}

const projects: Record<string, ProjectData> = loadProjects();

function loadUsers(): Record<string, UserAccount> {
  if (!fs.existsSync(USERS_FILE)) return {};
  try {
    return JSON.parse(fs.readFileSync(USERS_FILE, 'utf-8')) as Record<string, UserAccount>;
  } catch {
    return {};
  }
}

function saveUsers(usersMap: Record<string, UserAccount>): void {
  fs.writeFileSync(USERS_FILE, JSON.stringify(usersMap, null, 2), 'utf-8');
}

const usersByEmail: Record<string, UserAccount> = loadUsers();

function findUserById(userId: string): UserAccount | null {
  return Object.values(usersByEmail).find((u) => u.id === userId) || null;
}

function getRequestUser(req: express.Request): UserAccount | null {
  const token = extractSessionToken(req);
  const userId = token ? verifySessionToken(token) : null;
  return userId ? findUserById(userId) : null;
}

function createStarterProject(id: string, name?: string): ProjectData {
  const now = new Date().toISOString();
  const frameDesktopId = `frame-${Math.random().toString(36).slice(2, 8)}`;

  return {
    id,
    name: name || `Proyecto ${id}`,
    updatedAt: now,
    frames: [
      {
        id: frameDesktopId,
        title: 'Landing',
        url: 'https://example.com',
        x: 120,
        y: 120,
        width: 1280,
        height: 800,
        preset: 'desktop',
        useProxy: true,
        hasMobile: true,
        mobileWidth: 390,
        mobileHeight: 844,
      },
    ],
    comments: [
      {
        id: `c-${Math.random().toString(36).slice(2, 8)}`,
        frameId: frameDesktopId,
        x: 240,
        y: 160,
        author: 'Sistema',
        color: '#3b82f6',
        text: '¡Bienvenido! Cambia a modo Comentario (C) para dejar pines sobre cualquier web, o modo Interactuar (I) para navegar dentro del sitio.',
        resolved: false,
        createdAt: now,
        replies: [],
      },
    ],
  };
}

function getOrCreateProject(id: string): ProjectData {
  if (!projects[id]) {
    projects[id] = createStarterProject(id);
    saveProjects(projects);
  }
  return projects[id];
}

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/auth/verify', (req, res) => {
  const token = typeof req.query.token === 'string' ? req.query.token : '';
  const userId = token ? verifySessionToken(token) : null;
  const user = userId ? findUserById(userId) : null;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (!user) {
    res.status(400).send('<h2>Enlace inválido o expirado.</h2>');
    return;
  }
  user.emailVerified = true;
  usersByEmail[user.email] = user;
  saveUsers(usersByEmail);
  res.send(`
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
});

app.get('/api/auth/me', (req, res) => {
  const user = getRequestUser(req);
  res.json({ user: user ? toPublicUser(user) : null });
});

app.post('/api/auth/resend-verification', async (req, res) => {
  const user = getRequestUser(req);
  if (!user) {
    res.status(401).json({ error: 'No autenticado.' });
    return;
  }
  if (!process.env.RESEND_API_KEY) {
    res.status(400).json({
      error:
        'El envío de correos aún no está configurado en el servidor (falta RESEND_API_KEY).',
    });
    return;
  }
  const token = signSessionToken(user.id);
  const host = req.headers.host || 'localhost:5173';
  const verifyUrl = `${req.protocol}://${host}/api/auth/verify?token=${encodeURIComponent(token)}`;
  const sent = await sendRegistrationConfirmationEmail({
    to: user.email,
    name: user.name,
    verifyUrl,
  });
  if (!sent) {
    res.status(502).json({ error: 'No se pudo enviar el correo.' });
    return;
  }
  res.json({ ok: true, message: `Correo enviado a ${user.email}` });
});

app.post('/api/auth/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.post('/api/auth/register', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const color = typeof req.body?.color === 'string' ? req.body.color : '#3b82f6';

  if (!email || !password || password.length < 4 || !name) {
    res.status(400).json({ error: 'Completa nombre, correo y contraseña (mínimo 4 caracteres).' });
    return;
  }
  if (usersByEmail[email]) {
    res.status(409).json({ error: 'Ya existe una cuenta con ese correo.' });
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
  usersByEmail[email] = user;
  saveUsers(usersByEmail);

  const token = signSessionToken(user.id);
  const host = req.headers.host || 'localhost:5173';
  const verifyUrl = `${req.protocol}://${host}/api/auth/verify?token=${encodeURIComponent(token)}`;
  void sendRegistrationConfirmationEmail({ to: user.email, name: user.name, verifyUrl });

  setSessionCookie(res, token);
  res.status(201).json({ user: toPublicUser(user), token });
});

app.post('/api/auth/login', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const user = email ? usersByEmail[email] : undefined;
  if (!user || !verifyPassword(password, user.passwordHash)) {
    res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
    return;
  }

  const token = signSessionToken(user.id);
  setSessionCookie(res, token);
  res.json({ user: toPublicUser(user), token });
});

app.put('/api/auth/profile', (req, res) => {
  const user = getRequestUser(req);
  if (!user) {
    res.status(401).json({ error: 'No autenticado.' });
    return;
  }
  if (typeof req.body?.name === 'string' && req.body.name.trim()) {
    user.name = req.body.name.trim();
  }
  if (typeof req.body?.color === 'string' && req.body.color) {
    user.color = req.body.color;
  }
  if (req.body?.emailPrefs && typeof req.body.emailPrefs === 'object') {
    const prefs = req.body.emailPrefs as { allComments?: boolean; mentionsOnly?: boolean };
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
  usersByEmail[user.email] = user;
  saveUsers(usersByEmail);
  res.json({ user: toPublicUser(user) });
});

app.delete('/api/auth/account', (req, res) => {
  const user = getRequestUser(req);
  if (!user) {
    res.status(401).json({ error: 'No autenticado.' });
    return;
  }
  delete usersByEmail[user.email];
  saveUsers(usersByEmail);
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.get('/api/projects', (req, res) => {
  const user = getRequestUser(req);
  const list = Object.values(projects)
    .filter((p) => {
      if (!user) return p.id === 'demo' || (!p.ownerId && (!p.memberIds || p.memberIds.length === 0));
      if (p.id === 'demo') return true;
      if (p.ownerId === user.id) return true;
      if (p.memberIds?.includes(user.id)) return true;
      if (p.invitedEmails?.includes(user.email)) return true;
      return false;
    })
    .map((p) => ({
      id: p.id,
      name: p.name,
      framesCount: p.frames.length,
      openCommentsCount: p.comments.filter((c) => !c.resolved).length,
      updatedAt: p.updatedAt,
    }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  res.json(list);
});

app.post('/api/projects', (req, res) => {
  const user = getRequestUser(req);
  const shortId = Math.random().toString(36).slice(2, 8);
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : undefined;
  const project = createStarterProject(shortId, name);
  if (user) {
    project.ownerId = user.id;
    project.memberIds = [user.id];
  }
  projects[shortId] = project;
  saveProjects(projects);
  res.status(201).json(project);
});

app.get('/api/projects/:id', (req, res) => {
  const user = getRequestUser(req);
  const project = getOrCreateProject(req.params.id);
  if (user) {
    const members = new Set(project.memberIds || []);
    if (!members.has(user.id)) {
      members.add(user.id);
      project.memberIds = Array.from(members);
      if (!project.ownerId && project.id !== 'demo') {
        project.ownerId = user.id;
      }
      saveProjects(projects);
    }
  }
  res.json(project);
});

app.put('/api/projects/:id', (req, res) => {
  const project = getOrCreateProject(req.params.id);
  const { name, frames, comments, inviteEmail, notifyComment } = req.body as Partial<ProjectData> & {
    inviteEmail?: string;
    notifyComment?: { author: string; text: string };
  };
  if (typeof name === 'string') project.name = name;
  if (Array.isArray(frames)) project.frames = frames;
  if (Array.isArray(comments)) project.comments = comments;
  if (typeof inviteEmail === 'string' && inviteEmail.trim()) {
    const norm = inviteEmail.trim().toLowerCase();
    const invited = new Set(project.invitedEmails || []);
    invited.add(norm);
    project.invitedEmails = Array.from(invited);
    const invitedUser = usersByEmail[norm];
    if (invitedUser) {
      const members = new Set(project.memberIds || []);
      members.add(invitedUser.id);
      project.memberIds = Array.from(members);
    }
  }
  project.updatedAt = new Date().toISOString();
  saveProjects(projects);

  if (notifyComment?.text) {
    const { author, text } = notifyComment;
    const memberIds = new Set(project.memberIds || []);
    if (project.ownerId) memberIds.add(project.ownerId);
    const host = req.headers.host || 'localhost:5173';
    const projectUrl = `${req.protocol}://${host}/p/${encodeURIComponent(project.id)}`;

    for (const mId of memberIds) {
      const member = findUserById(mId);
      if (!member) continue;
      const prefs = member.emailPrefs || { allComments: true, mentionsOnly: true };
      const isMention = text.toLowerCase().includes(`@${member.name.toLowerCase()}`);
      const isSelf = member.name.toLowerCase() === author.toLowerCase();
      if (isSelf && !isMention && memberIds.size > 1) continue;
      if (prefs.allComments || (prefs.mentionsOnly && isMention)) {
        void sendCommentNotificationEmail({
          to: member.email,
          recipientName: member.name,
          authorName: author,
          projectName: project.name,
          projectUrl,
          commentText: text,
          isMention,
        });
      }
    }
  }

  res.json(project);
});

app.delete('/api/projects/:id', (req, res) => {
  const id = req.params.id;
  if (projects[id]) {
    delete projects[id];
    saveProjects(projects);
  }
  res.json({ ok: true, id });
});

/**
 * Reverse proxy to allow embedding external sites inside iframes
 * by stripping X-Frame-Options / CSP frame-ancestors and injecting <base>.
 */
app.get('/api/proxy', async (req, res) => {
  const rawUrl = req.query.url;
  if (typeof rawUrl !== 'string' || !rawUrl) {
    res.status(400).send('Missing url query parameter');
    return;
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      res.status(400).send('Only http/https URLs are supported');
      return;
    }
  } catch {
    res.status(400).send('Invalid URL');
    return;
  }

  try {
    const upstream = await fetch(parsedUrl.toString(), {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      redirect: 'follow',
    });

    const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
    res.status(upstream.status);
    res.setHeader('Content-Type', contentType);
    // Explicitly omit X-Frame-Options and frame-ancestors CSP
    res.removeHeader('X-Frame-Options');
    res.removeHeader('Content-Security-Policy');

    if (contentType.includes('text/html')) {
      let html = await upstream.text();
      const baseHref = upstream.url || parsedUrl.toString();
      const baseTag = `<base href="${baseHref.replace(/"/g, '&quot;')}" target="_self">`;
      if (/<head[^>]*>/i.test(html)) {
        html = html.replace(/<head[^>]*>/i, (match) => `${match}\n${baseTag}`);
      } else {
        html = `${baseTag}\n${html}`;
      }
      res.send(html);
      return;
    }

    const arrayBuffer = await upstream.arrayBuffer();
    res.send(Buffer.from(arrayBuffer));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    res.status(502).setHeader('Content-Type', 'text/html; charset=utf-8').send(`
      <!doctype html>
      <html>
        <body style="font-family: system-ui, sans-serif; background:#18181b; color:#e4e4e7; display:flex; align-items:center; justify-content:center; height:100vh; margin:0; padding:24px; text-align:center;">
          <div style="max-width:420px;">
            <h2 style="margin:0 0 8px; font-size:18px; color:#f4f4f5;">No se pudo cargar la página vía Proxy</h2>
            <p style="margin:0 0 12px; font-size:13px; color:#a1a1aa;">${message}</p>
            <p style="margin:0; font-size:12px; color:#71717a;">Prueba cambiar el toggle <strong>Proxy / Directo</strong> en la barra del frame.</p>
          </div>
        </body>
      </html>
    `);
  }
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

interface ClientMeta {
  ws: WebSocket;
  projectId: string;
  clientId: string;
}

const rooms = new Map<string, Set<ClientMeta>>();

function broadcastToRoom(projectId: string, payload: unknown, exceptWs?: WebSocket): void {
  const room = rooms.get(projectId);
  if (!room) return;
  const serialized = JSON.stringify(payload);
  for (const client of room) {
    if (client.ws !== exceptWs && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(serialized);
    }
  }
}

function broadcastPresence(projectId: string): void {
  const room = rooms.get(projectId);
  const count = room ? room.size : 0;
  broadcastToRoom(projectId, { type: 'presence:count', count });
}

wss.on('connection', (ws, req) => {
  const reqUrl = new URL(req.url || '/', 'http://localhost');
  const projectId = reqUrl.searchParams.get('projectId') || 'demo';
  const clientId = reqUrl.searchParams.get('clientId') || Math.random().toString(36).slice(2, 8);

  const meta: ClientMeta = { ws, projectId, clientId };
  if (!rooms.has(projectId)) {
    rooms.set(projectId, new Set());
  }
  rooms.get(projectId)!.add(meta);

  // Ensure project exists and send initial snapshot
  const project = getOrCreateProject(projectId);
  ws.send(JSON.stringify({ type: 'project:sync', project }));
  broadcastPresence(projectId);

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString()) as {
        type: string;
        [key: string]: unknown;
      };
      const current = getOrCreateProject(projectId);

      switch (msg.type) {
        case 'cursor:move': {
          broadcastToRoom(
            projectId,
            {
              type: 'cursor:move',
              clientId,
              name: msg.name,
              color: msg.color,
              x: msg.x,
              y: msg.y,
            },
            ws,
          );
          return;
        }
        case 'project:rename': {
          if (typeof msg.name === 'string') {
            current.name = msg.name;
            current.updatedAt = new Date().toISOString();
            saveProjects(projects);
            broadcastToRoom(projectId, { type: 'project:rename', name: current.name }, ws);
          }
          return;
        }
        case 'frame:add': {
          const frame = msg.frame as WebFrame | undefined;
          if (frame) {
            current.frames.push(frame);
            current.updatedAt = new Date().toISOString();
            saveProjects(projects);
            broadcastToRoom(projectId, { type: 'frame:add', frame }, ws);
          }
          return;
        }
        case 'frame:update': {
          const frame = msg.frame as WebFrame | undefined;
          if (frame) {
            current.frames = current.frames.map((f) => (f.id === frame.id ? frame : f));
            current.updatedAt = new Date().toISOString();
            saveProjects(projects);
            broadcastToRoom(projectId, { type: 'frame:update', frame }, ws);
          }
          return;
        }
        case 'frame:delete': {
          const frameId = msg.frameId as string | undefined;
          if (frameId) {
            current.frames = current.frames.filter((f) => f.id !== frameId);
            current.comments = current.comments.filter((c) => c.frameId !== frameId);
            current.updatedAt = new Date().toISOString();
            saveProjects(projects);
            broadcastToRoom(projectId, { type: 'frame:delete', frameId }, ws);
          }
          return;
        }
        case 'comment:add': {
          const comment = msg.comment as CommentThread | undefined;
          if (comment) {
            current.comments.push(comment);
            current.updatedAt = new Date().toISOString();
            saveProjects(projects);
            broadcastToRoom(projectId, { type: 'comment:add', comment }, ws);
          }
          return;
        }
        case 'comment:update': {
          const comment = msg.comment as CommentThread | undefined;
          if (comment) {
            current.comments = current.comments.map((c) => (c.id === comment.id ? comment : c));
            current.updatedAt = new Date().toISOString();
            saveProjects(projects);
            broadcastToRoom(projectId, { type: 'comment:update', comment }, ws);
          }
          return;
        }
        case 'comment:delete': {
          const commentId = msg.commentId as string | undefined;
          if (commentId) {
            current.comments = current.comments.filter((c) => c.id !== commentId);
            current.updatedAt = new Date().toISOString();
            saveProjects(projects);
            broadcastToRoom(projectId, { type: 'comment:delete', commentId }, ws);
          }
          return;
        }
      }
    } catch {
      // Ignore malformed messages
    }
  });

  ws.on('close', () => {
    const room = rooms.get(projectId);
    if (room) {
      room.delete(meta);
      if (room.size === 0) {
        rooms.delete(projectId);
      } else {
        broadcastToRoom(projectId, { type: 'cursor:leave', clientId });
        broadcastPresence(projectId);
      }
    }
  });
});

const PORT = Number(process.env.PORT) || 3001;
server.listen(PORT, () => {
  console.log(`WebCanvas server running at http://localhost:${PORT}`);
});
