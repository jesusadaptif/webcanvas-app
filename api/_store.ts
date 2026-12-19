export interface WebFrame {
  id: string;
  title: string;
  url: string;
  x: number;
  y: number;
  width: number;
  height: number;
  preset: 'desktop' | 'tablet' | 'mobile' | 'custom';
  useProxy: boolean;
  hasMobile?: boolean;
  mobileWidth?: number;
  mobileHeight?: number;
  mobileUrl?: string;
}

export interface CommentReply {
  id: string;
  author: string;
  color: string;
  text: string;
  createdAt: string;
}

export interface CommentThread {
  id: string;
  frameId: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  viewport?: 'main' | 'mobile';
  scrollX?: number;
  scrollY?: number;
  author: string;
  color: string;
  text: string;
  tag?: 'bug' | 'design' | 'copy' | 'ready';
  resolved: boolean;
  createdAt: string;
  replies: CommentReply[];
}

export interface WebFrameGroup {
  id: string;
  name: string;
  frameIds: string[];
  savedPositions?: Record<string, { x: number; y: number }>;
}

export interface ProjectData {
  id: string;
  name: string;
  frames: WebFrame[];
  groups?: WebFrameGroup[];
  comments: CommentThread[];
  updatedAt: string;
}

const memoryStore: Record<string, ProjectData> = {};

export function createStarterProject(id: string, name?: string): ProjectData {
  const now = new Date().toISOString();
  const frameId = `frame-${Math.random().toString(36).slice(2, 8)}`;
  return {
    id,
    name: name || `Proyecto ${id}`,
    updatedAt: now,
    frames: [
      {
        id: frameId,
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
        frameId,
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

function getRedisConfig(): { url: string; token: string } | null {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) return { url, token };
  return null;
}

function parseStoredProject(raw: string): ProjectData {
  let parsed: unknown = JSON.parse(raw);
  if (typeof parsed === 'string') {
    parsed = JSON.parse(parsed);
  }
  return parsed as ProjectData;
}

export async function getProjectFromStore(id: string): Promise<ProjectData> {
  const redis = getRedisConfig();
  if (redis) {
    try {
      const res = await fetch(`${redis.url}/get/${encodeURIComponent(`webcanvas:${id}`)}`, {
        headers: { Authorization: `Bearer ${redis.token}` },
      });
      if (res.ok) {
        const json = (await res.json()) as { result?: string | null };
        if (json.result) {
          return parseStoredProject(json.result);
        }
      }
    } catch {
      // Fallback to memory
    }
  }

  if (!memoryStore[id]) {
    memoryStore[id] = createStarterProject(id);
    await saveProjectToStore(memoryStore[id]);
  }
  return memoryStore[id];
}

export async function saveProjectToStore(project: ProjectData): Promise<void> {
  memoryStore[project.id] = project;
  const redis = getRedisConfig();
  if (redis) {
    try {
      await fetch(`${redis.url}/set/${encodeURIComponent(`webcanvas:${project.id}`)}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${redis.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(project),
      });
    } catch {
      // ignore
    }
  }
}

export async function deleteProjectFromStore(id: string): Promise<void> {
  delete memoryStore[id];
  const redis = getRedisConfig();
  if (redis) {
    try {
      await fetch(`${redis.url}/del/${encodeURIComponent(`webcanvas:${id}`)}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${redis.token}` },
      });
    } catch {
      // ignore
    }
  }
}

export async function listProjectsFromStore(): Promise<
  Array<{
    id: string;
    name: string;
    framesCount: number;
    openCommentsCount: number;
    updatedAt: string;
  }>
> {
  const redis = getRedisConfig();
  if (redis) {
    try {
      const keysRes = await fetch(
        `${redis.url}/keys/${encodeURIComponent('webcanvas:*')}`,
        {
          headers: { Authorization: `Bearer ${redis.token}` },
        },
      );
      if (keysRes.ok) {
        const keysJson = (await keysRes.json()) as { result?: string[] };
        const keys = (keysJson.result || []).filter(
          (k) => !k.startsWith('webcanvas:user:') && !k.startsWith('webcanvas:userid:'),
        );
        if (keys.length > 0) {
          const items = await Promise.all(
            keys.map(async (key) => {
              const r = await fetch(`${redis.url}/get/${encodeURIComponent(key)}`, {
                headers: { Authorization: `Bearer ${redis.token}` },
              });
              if (!r.ok) return null;
              const j = (await r.json()) as { result?: string | null };
              if (!j.result) return null;
              return parseStoredProject(j.result);
            }),
          );
          return items
            .filter((p): p is ProjectData => Boolean(p && p.id && Array.isArray(p.frames)))
            .map((p) => ({
              id: p.id,
              name: p.name,
              framesCount: p.frames.length,
              openCommentsCount: (p.comments || []).filter((c) => !c.resolved).length,
              updatedAt: p.updatedAt,
            }))
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        }
      }
    } catch {
      // Fallback to memoryStore
    }
  }

  return Object.values(memoryStore)
    .map((p) => ({
      id: p.id,
      name: p.name,
      framesCount: p.frames.length,
      openCommentsCount: p.comments.filter((c) => !c.resolved).length,
      updatedAt: p.updatedAt,
    }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export interface PeerPresence {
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

const memoryPresence: Record<string, Record<string, PeerPresence>> = {};
const PRESENCE_TTL_MS = 12000;

export interface AtomicProjectOp {
  op:
    | 'project:rename'
    | 'frame:add'
    | 'frame:update'
    | 'frame:delete'
    | 'comment:add'
    | 'comment:reply'
    | 'comment:resolve'
    | 'comment:update'
    | 'comment:delete'
    | 'group:upsert'
    | 'group:delete';
  name?: string;
  frame?: WebFrame;
  frameId?: string;
  group?: WebFrameGroup;
  groupId?: string;
  comment?: CommentThread;
  commentId?: string;
  reply?: CommentReply;
  resolved?: boolean;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  scrollX?: number;
  scrollY?: number;
  tag?: 'bug' | 'design' | 'copy' | 'ready' | null;
}

export async function applyAtomicProjectOp(
  id: string,
  payload: AtomicProjectOp,
): Promise<ProjectData> {
  const current = await getProjectFromStore(id);

  switch (payload.op) {
    case 'project:rename': {
      if (typeof payload.name === 'string' && payload.name.trim()) {
        current.name = payload.name.trim();
      }
      break;
    }
    case 'frame:add': {
      if (payload.frame && !current.frames.some((f) => f.id === payload.frame!.id)) {
        current.frames.push(payload.frame);
      }
      break;
    }
    case 'frame:update': {
      if (payload.frame) {
        current.frames = current.frames.map((f) =>
          f.id === payload.frame!.id ? payload.frame! : f,
        );
      }
      break;
    }
    case 'frame:delete': {
      if (payload.frameId) {
        current.frames = current.frames.filter((f) => f.id !== payload.frameId);
        current.comments = current.comments.filter((c) => c.frameId !== payload.frameId);
        if (current.groups) {
          current.groups = current.groups
            .map((g) => ({
              ...g,
              frameIds: g.frameIds.filter((id) => id !== payload.frameId),
            }))
            .filter((g) => g.frameIds.length >= 2);
        }
      }
      break;
    }
    case 'comment:add': {
      if (payload.comment && !current.comments.some((c) => c.id === payload.comment!.id)) {
        current.comments.push(payload.comment);
      }
      break;
    }
    case 'comment:reply': {
      if (payload.commentId && payload.reply) {
        const target = current.comments.find((c) => c.id === payload.commentId);
        if (target && !target.replies.some((r) => r.id === payload.reply!.id)) {
          target.replies.push(payload.reply);
        }
      }
      break;
    }
    case 'comment:resolve': {
      if (payload.commentId && typeof payload.resolved === 'boolean') {
        const target = current.comments.find((c) => c.id === payload.commentId);
        if (target) target.resolved = payload.resolved;
      }
      break;
    }
    case 'comment:update': {
      if (payload.commentId) {
        const target = current.comments.find((c) => c.id === payload.commentId);
        if (target) {
          if (typeof payload.x === 'number') target.x = payload.x;
          if (typeof payload.y === 'number') target.y = payload.y;
          if (typeof payload.width === 'number') target.width = payload.width;
          if (typeof payload.height === 'number') target.height = payload.height;
          if (typeof payload.scrollX === 'number') target.scrollX = payload.scrollX;
          if (typeof payload.scrollY === 'number') target.scrollY = payload.scrollY;
          if ('tag' in payload) target.tag = payload.tag || undefined;
        }
      }
      break;
    }
    case 'comment:delete': {
      if (payload.commentId) {
        current.comments = current.comments.filter((c) => c.id !== payload.commentId);
      }
      break;
    }
    case 'group:upsert': {
      if (payload.group) {
        const groups = current.groups || [];
        const exists = groups.some((g) => g.id === payload.group!.id);
        current.groups = exists
          ? groups.map((g) => (g.id === payload.group!.id ? payload.group! : g))
          : [...groups, payload.group];
      }
      break;
    }
    case 'group:delete': {
      if (payload.groupId) {
        current.groups = (current.groups || []).filter((g) => g.id !== payload.groupId);
      }
      break;
    }
  }

  current.updatedAt = new Date().toISOString();
  await saveProjectToStore(current);
  return current;
}

export async function syncProjectPresence(
  projectId: string,
  peer: {
    clientId: string;
    name: string;
    color: string;
    x?: number;
    y?: number;
    viewX?: number;
    viewY?: number;
    zoom?: number;
  },
  sinceUpdatedAt?: string,
): Promise<{
  peers: PeerPresence[];
  updatedAt: string;
  project?: ProjectData;
}> {
  const now = Date.now();
  const redis = getRedisConfig();
  let peersMap: Record<string, PeerPresence> = {};

  if (redis) {
    const key = `wc_presence:${projectId}`;
    try {
      const getRes = await fetch(`${redis.url}/get/${encodeURIComponent(key)}`, {
        headers: { Authorization: `Bearer ${redis.token}` },
      });
      if (getRes.ok) {
        const json = (await getRes.json()) as { result?: string | null };
        if (json.result) {
          let parsed: unknown = JSON.parse(json.result);
          if (typeof parsed === 'string') parsed = JSON.parse(parsed);
          if (parsed && typeof parsed === 'object') {
            peersMap = parsed as Record<string, PeerPresence>;
          }
        }
      }
    } catch {
      peersMap = memoryPresence[projectId] || {};
    }

    for (const [cid, p] of Object.entries(peersMap)) {
      if (now - p.lastSeen > PRESENCE_TTL_MS) {
        delete peersMap[cid];
      }
    }
    const prev = peersMap[peer.clientId];
    peersMap[peer.clientId] = {
      clientId: peer.clientId,
      name: peer.name,
      color: peer.color,
      x: typeof peer.x === 'number' ? peer.x : prev?.x,
      y: typeof peer.y === 'number' ? peer.y : prev?.y,
      viewX: typeof peer.viewX === 'number' ? peer.viewX : prev?.viewX,
      viewY: typeof peer.viewY === 'number' ? peer.viewY : prev?.viewY,
      zoom: typeof peer.zoom === 'number' ? peer.zoom : prev?.zoom,
      lastSeen: now,
    };

    try {
      await fetch(`${redis.url}/set/${encodeURIComponent(key)}?EX=30`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${redis.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(peersMap),
      });
    } catch {
      // ignore
    }
  } else {
    if (!memoryPresence[projectId]) memoryPresence[projectId] = {};
    peersMap = memoryPresence[projectId];
    for (const [cid, p] of Object.entries(peersMap)) {
      if (now - p.lastSeen > PRESENCE_TTL_MS) {
        delete peersMap[cid];
      }
    }
    const prev = peersMap[peer.clientId];
    peersMap[peer.clientId] = {
      clientId: peer.clientId,
      name: peer.name,
      color: peer.color,
      x: typeof peer.x === 'number' ? peer.x : prev?.x,
      y: typeof peer.y === 'number' ? peer.y : prev?.y,
      viewX: typeof peer.viewX === 'number' ? peer.viewX : prev?.viewX,
      viewY: typeof peer.viewY === 'number' ? peer.viewY : prev?.viewY,
      zoom: typeof peer.zoom === 'number' ? peer.zoom : prev?.zoom,
      lastSeen: now,
    };
  }

  const project = await getProjectFromStore(projectId);
  const peers = Object.values(peersMap);
  return {
    peers,
    updatedAt: project.updatedAt,
    project: sinceUpdatedAt && sinceUpdatedAt === project.updatedAt ? undefined : project,
  };
}
