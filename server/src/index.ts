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
function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function pruneGroupsForDeletedFrame(project: ProjectData, frameId: string): void {
  if (!project.groups) return;
  project.groups = project.groups
    .map((g) => ({
      ...g,
      frameIds: g.frameIds.filter((id) => id !== frameId),
    }))
    .filter((g) => g.frameIds.length >= 2);
}

app.use(cors());
app.use(express.json({ limit: '15mb' }));

const DEV_THEME_FILE = path.join(DATA_DIR, 'dev-theme.json');

function loadDevTheme() {
  if (!fs.existsSync(DEV_THEME_FILE)) {
    return { tokens: {}, overrides: {}, customFonts: [], updatedAt: '' };
  }
  try {
    return JSON.parse(fs.readFileSync(DEV_THEME_FILE, 'utf-8'));
  } catch {
    return { tokens: {}, overrides: {}, customFonts: [], updatedAt: '' };
  }
}

function saveDevTheme(theme: unknown): void {
  fs.writeFileSync(DEV_THEME_FILE, JSON.stringify(theme, null, 2), 'utf-8');
}

app.get('/api/dev-theme', (_req, res) => {
  res.json(loadDevTheme());
});

const handleSaveDevTheme = (req: express.Request, res: express.Response) => {
  const body = req.body as {
    tokens?: Record<string, string>;
    overrides?: Record<string, Record<string, string>>;
    customFonts?: unknown[];
  };
  const next = {
    tokens: body?.tokens && typeof body.tokens === 'object' ? body.tokens : {},
    overrides: body?.overrides && typeof body.overrides === 'object' ? body.overrides : {},
    customFonts: Array.isArray(body?.customFonts) ? body.customFonts : [],
    updatedAt: new Date().toISOString(),
  };
  saveDevTheme(next);
  res.json(next);
};

app.put('/api/dev-theme', handleSaveDevTheme);
app.post('/api/dev-theme', handleSaveDevTheme);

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

app.post('/api/projects/:id', (req, res) => {
  const project = getOrCreateProject(req.params.id);
  const body = req.body as {
    op?: string;
    name?: string;
    frame?: ProjectData['frames'][number];
    frameId?: string;
    group?: NonNullable<ProjectData['groups']>[number];
    groupId?: string;
    comment?: ProjectData['comments'][number];
    commentId?: string;
    reply?: ProjectData['comments'][number]['replies'][number];
    resolved?: boolean;
    x?: number;
    y?: number;
    width?: number;
    height?: number;
    scrollX?: number;
    scrollY?: number;
    tag?: 'bug' | 'design' | 'copy' | 'ready' | null;
  };

  switch (body.op) {
    case 'project:rename':
      if (typeof body.name === 'string' && body.name.trim()) project.name = body.name.trim();
      break;
    case 'frame:add':
      if (body.frame && !project.frames.some((f) => f.id === body.frame!.id)) {
        project.frames.push(body.frame);
      }
      break;
    case 'frame:update':
      if (body.frame) {
        project.frames = project.frames.map((f) => (f.id === body.frame!.id ? body.frame! : f));
      }
      break;
    case 'frame:delete':
      if (body.frameId) {
        project.frames = project.frames.filter((f) => f.id !== body.frameId);
        project.comments = project.comments.filter((c) => c.frameId !== body.frameId);
        pruneGroupsForDeletedFrame(project, body.frameId);
      }
      break;
    case 'comment:add':
      if (body.comment && !project.comments.some((c) => c.id === body.comment!.id)) {
        project.comments.push(body.comment);
      }
      break;
    case 'comment:reply':
      if (body.commentId && body.reply) {
        const target = project.comments.find((c) => c.id === body.commentId);
        if (target && !target.replies.some((r) => r.id === body.reply!.id)) {
          target.replies.push(body.reply);
        }
      }
      break;
    case 'comment:resolve':
      if (body.commentId && typeof body.resolved === 'boolean') {
        const target = project.comments.find((c) => c.id === body.commentId);
        if (target) target.resolved = body.resolved;
      }
      break;
    case 'comment:update':
      if (body.commentId) {
        const target = project.comments.find((c) => c.id === body.commentId);
        if (target) {
          if (typeof body.x === 'number') target.x = body.x;
          if (typeof body.y === 'number') target.y = body.y;
          if (typeof body.width === 'number') target.width = body.width;
          if (typeof body.height === 'number') target.height = body.height;
          if (typeof body.scrollX === 'number') target.scrollX = body.scrollX;
          if (typeof body.scrollY === 'number') target.scrollY = body.scrollY;
          if ('tag' in body) target.tag = body.tag || undefined;
        }
      }
      break;
    case 'comment:delete':
      if (body.commentId) {
        project.comments = project.comments.filter((c) => c.id !== body.commentId);
      }
      break;
    case 'group:upsert':
      if (body.group) {
        const groups = project.groups || [];
        const exists = groups.some((g) => g.id === body.group!.id);
        project.groups = exists
          ? groups.map((g) => (g.id === body.group!.id ? body.group! : g))
          : [...groups, body.group];
      }
      break;
    case 'group:delete':
      if (body.groupId) {
        project.groups = (project.groups || []).filter((g) => g.id !== body.groupId);
      }
      break;
  }

  project.updatedAt = new Date().toISOString();
  saveProjects(projects);
  res.json(project);
});

const localHttpPresence: Record<
  string,
  Record<
    string,
    {
      clientId: string;
      name: string;
      color: string;
      x?: number;
      y?: number;
      viewX?: number;
      viewY?: number;
      zoom?: number;
      lastSeen: number;
    }
  >
> = {};

app.post('/api/projects/:id/sync', (req, res) => {
  const project = getOrCreateProject(req.params.id);
  const body = req.body as {
    clientId?: string;
    name?: string;
    color?: string;
    x?: number;
    y?: number;
    viewX?: number;
    viewY?: number;
    zoom?: number;
    sinceUpdatedAt?: string;
  };
  const now = Date.now();
  if (!localHttpPresence[req.params.id]) localHttpPresence[req.params.id] = {};
  const map = localHttpPresence[req.params.id];
  for (const [cid, p] of Object.entries(map)) {
    if (now - p.lastSeen > 12000) delete map[cid];
  }
  const cid = body.clientId || 'anon';
  const prev = map[cid];
  map[cid] = {
    clientId: cid,
    name: (body.name || 'Invitado').slice(0, 40),
    color: body.color || '#3b82f6',
    x: typeof body.x === 'number' ? body.x : prev?.x,
    y: typeof body.y === 'number' ? body.y : prev?.y,
    viewX: typeof body.viewX === 'number' ? body.viewX : prev?.viewX,
    viewY: typeof body.viewY === 'number' ? body.viewY : prev?.viewY,
    zoom: typeof body.zoom === 'number' ? body.zoom : prev?.zoom,
    lastSeen: now,
  };
  res.json({
    peers: Object.values(map),
    updatedAt: project.updatedAt,
    project: body.sinceUpdatedAt && body.sinceUpdatedAt === project.updatedAt ? undefined : project,
  });
});

app.put('/api/projects/:id', (req, res) => {
  const project = getOrCreateProject(req.params.id);
  const { name, frames, groups, comments } = req.body as Partial<ProjectData>;
  if (typeof name === 'string') project.name = name;
  if (Array.isArray(frames)) project.frames = frames;
  if (Array.isArray(groups)) project.groups = groups;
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

  const isCheck = req.query.check === '1';

  try {
    const fetchOpts: RequestInit = {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(5000),
    };

    if (isCheck) {
      let probe = await fetch(parsedUrl.toString(), { ...fetchOpts, method: 'HEAD' });
      if (probe.status === 405 || probe.status === 501) {
        probe = await fetch(parsedUrl.toString(), { ...fetchOpts, method: 'GET' });
      }
      const xfo = (probe.headers.get('x-frame-options') || '').trim();
      const csp = probe.headers.get('content-security-policy') || '';
      const faMatch = csp.match(/frame-ancestors\s+([^;]+)/i);
      const faVal = faMatch ? faMatch[1].trim() : '';
      const hasBlockingCsp =
        Boolean(faVal) && !faVal.split(/\s+/).includes('*');
      const needsProxy = Boolean(xfo) || hasBlockingCsp || !probe.ok;
      res.json({ needsProxy });
      return;
    }

    const upstream = await fetch(parsedUrl.toString(), fetchOpts);

    const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
    res.status(upstream.status);
    res.setHeader('Content-Type', contentType);
    res.removeHeader('X-Frame-Options');
    res.removeHeader('Content-Security-Policy');

    if (contentType.includes('text/html')) {
      let html = await upstream.text();
      const baseHref = upstream.url || parsedUrl.toString();
      const baseTag = `<base href="${baseHref.replace(/"/g, '&quot;')}" target="_self">`;
      const darkScrollStyle = `<style id="wc-dark-scroll">html{color-scheme:dark;}*::-webkit-scrollbar{width:10px;height:10px;}*::-webkit-scrollbar-track{background:#18181b;}*::-webkit-scrollbar-thumb{background:rgba(255,255,255,0.26);border-radius:9999px;border:2px solid #18181b;}*::-webkit-scrollbar-thumb:hover{background:rgba(255,255,255,0.42);}*{scrollbar-color:rgba(255,255,255,0.26) #18181b;scrollbar-width:thin;}</style>`;
      const injected = `${baseTag}\n${darkScrollStyle}`;
      if (/<head[^>]*>/i.test(html)) {
        html = html.replace(/<head[^>]*>/i, (match) => `${match}\n${injected}`);
      } else {
        html = `${injected}\n${html}`;
      }
      res.send(html);
      return;
    }

    const arrayBuffer = await upstream.arrayBuffer();
    res.send(Buffer.from(arrayBuffer));
  } catch (err) {
    if (isCheck) {
      res.json({ needsProxy: true });
      return;
    }
    const message = err instanceof Error ? err.message : 'Unknown error';
    res.status(502).setHeader('Content-Type', 'text/html; charset=utf-8').send(`
      <!doctype html>
      <html>
        <body style="font-family: system-ui, sans-serif; background:#18181b; color:#e4e4e7; display:flex; align-items:center; justify-content:center; height:100vh; margin:0; padding:24px; text-align:center;">
          <div style="max-width:420px;">
            <h2 style="margin:0 0 8px; font-size:18px; color:#f4f4f5;">No se pudo cargar la página vía Proxy</h2>
            <p style="margin:0 0 12px; font-size:13px; color:#a1a1aa;">${escapeHtml(message)}</p>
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
  name: string;
  color: string;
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
  const seen = new Set<string>();
  const peers: Array<{ clientId: string; name: string; color: string }> = [];
  if (room) {
    for (const c of room) {
      if (!seen.has(c.clientId)) {
        seen.add(c.clientId);
        peers.push({ clientId: c.clientId, name: c.name, color: c.color });
      }
    }
  }
  broadcastToRoom(projectId, { type: 'presence:count', count: peers.length, peers });
}

wss.on('connection', (ws, req) => {
  const reqUrl = new URL(req.url || '/', 'http://localhost');
  const projectId = reqUrl.searchParams.get('projectId') || 'demo';
  const clientId = reqUrl.searchParams.get('clientId') || Math.random().toString(36).slice(2, 8);
  const name = reqUrl.searchParams.get('name') || 'Invitado';
  const color = reqUrl.searchParams.get('color') || '#3b82f6';

  const meta: ClientMeta = { ws, projectId, clientId, name, color };
  if (!rooms.has(projectId)) {
    rooms.set(projectId, new Set());
  }
  rooms.get(projectId)!.add(meta);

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
          if (typeof msg.name === 'string' && msg.name) meta.name = msg.name;
          if (typeof msg.color === 'string' && msg.color) meta.color = msg.color;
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
        case 'viewport:sync': {
          broadcastToRoom(
            projectId,
            {
              type: 'viewport:sync',
              clientId,
              name: msg.name,
              color: msg.color,
              viewX: msg.viewX,
              viewY: msg.viewY,
              zoom: msg.zoom,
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
          if (frame && !current.frames.some((f) => f.id === frame.id)) {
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
            pruneGroupsForDeletedFrame(current, frameId);
            current.updatedAt = new Date().toISOString();
            saveProjects(projects);
            broadcastToRoom(projectId, { type: 'frame:delete', frameId }, ws);
          }
          return;
        }
        case 'comment:add': {
          const comment = msg.comment as CommentThread | undefined;
          if (comment && !current.comments.some((c) => c.id === comment.id)) {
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
