import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import type { CommentThread, ProjectData, WebFrame } from './types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../data');
const DATA_FILE = path.join(DATA_DIR, 'projects.json');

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

app.get('/api/projects', (_req, res) => {
  const list = Object.values(projects)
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
  const shortId = Math.random().toString(36).slice(2, 8);
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : undefined;
  const project = createStarterProject(shortId, name);
  projects[shortId] = project;
  saveProjects(projects);
  res.status(201).json(project);
});

app.get('/api/projects/:id', (req, res) => {
  const project = getOrCreateProject(req.params.id);
  res.json(project);
});

app.put('/api/projects/:id', (req, res) => {
  const project = getOrCreateProject(req.params.id);
  const { name, frames, comments } = req.body as Partial<ProjectData>;
  if (typeof name === 'string') project.name = name;
  if (Array.isArray(frames)) project.frames = frames;
  if (Array.isArray(comments)) project.comments = comments;
  project.updatedAt = new Date().toISOString();
  saveProjects(projects);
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
