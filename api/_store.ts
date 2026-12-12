import type { UserAccount } from './_auth.js';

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
  resolved: boolean;
  createdAt: string;
  replies: CommentReply[];
}

export interface ProjectData {
  id: string;
  name: string;
  ownerId?: string;
  memberIds?: string[];
  invitedEmails?: string[];
  frames: WebFrame[];
  comments: CommentThread[];
  updatedAt: string;
}

const memoryStore: Record<string, ProjectData> = {};
const memoryUsersByEmail: Record<string, UserAccount> = {};
const memoryUsersById: Record<string, UserAccount> = {};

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

export async function listProjectsFromStore(user?: {
  id: string;
  email: string;
} | null): Promise<
  Array<{
    id: string;
    name: string;
    framesCount: number;
    openCommentsCount: number;
    updatedAt: string;
  }>
> {
  const matchesUser = (p: ProjectData) => {
    if (!user) return p.id === 'demo' || (!p.ownerId && (!p.memberIds || p.memberIds.length === 0));
    if (p.id === 'demo') return true;
    if (p.ownerId === user.id) return true;
    if (p.memberIds?.includes(user.id)) return true;
    if (p.invitedEmails?.includes(user.email.toLowerCase())) return true;
    return false;
  };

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
            .filter(
              (p): p is ProjectData =>
                Boolean(p && p.id && Array.isArray(p.frames) && matchesUser(p)),
            )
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
    .filter(matchesUser)
    .map((p) => ({
      id: p.id,
      name: p.name,
      framesCount: p.frames.length,
      openCommentsCount: p.comments.filter((c) => !c.resolved).length,
      updatedAt: p.updatedAt,
    }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getUserByEmailFromStore(email: string): Promise<UserAccount | null> {
  const norm = email.trim().toLowerCase();
  const redis = getRedisConfig();
  if (redis) {
    try {
      const r = await fetch(`${redis.url}/get/${encodeURIComponent(`webcanvas:user:${norm}`)}`, {
        headers: { Authorization: `Bearer ${redis.token}` },
      });
      if (r.ok) {
        const j = (await r.json()) as { result?: string | null };
        if (j.result) {
          let parsed: unknown = JSON.parse(j.result);
          if (typeof parsed === 'string') parsed = JSON.parse(parsed);
          return parsed as UserAccount;
        }
      }
    } catch {
      // ignore
    }
  }
  return memoryUsersByEmail[norm] || null;
}

export async function getUserByIdFromStore(id: string): Promise<UserAccount | null> {
  const redis = getRedisConfig();
  if (redis) {
    try {
      const r = await fetch(`${redis.url}/get/${encodeURIComponent(`webcanvas:userid:${id}`)}`, {
        headers: { Authorization: `Bearer ${redis.token}` },
      });
      if (r.ok) {
        const j = (await r.json()) as { result?: string | null };
        if (j.result) {
          let parsed: unknown = JSON.parse(j.result);
          if (typeof parsed === 'string') parsed = JSON.parse(parsed);
          return parsed as UserAccount;
        }
      }
    } catch {
      // ignore
    }
  }
  return memoryUsersById[id] || null;
}

export async function saveUserToStore(user: UserAccount): Promise<void> {
  const norm = user.email.trim().toLowerCase();
  const normalizedUser = { ...user, email: norm };
  memoryUsersByEmail[norm] = normalizedUser;
  memoryUsersById[normalizedUser.id] = normalizedUser;

  const redis = getRedisConfig();
  if (redis) {
    try {
      await Promise.all([
        fetch(`${redis.url}/set/${encodeURIComponent(`webcanvas:user:${norm}`)}`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${redis.token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(normalizedUser),
        }),
        fetch(`${redis.url}/set/${encodeURIComponent(`webcanvas:userid:${normalizedUser.id}`)}`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${redis.token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(normalizedUser),
        }),
      ]);
    } catch {
      // ignore
    }
  }
}

export async function deleteUserFromStore(user: UserAccount): Promise<void> {
  const norm = user.email.trim().toLowerCase();
  delete memoryUsersByEmail[norm];
  delete memoryUsersById[user.id];

  const redis = getRedisConfig();
  if (redis) {
    try {
      await Promise.all([
        fetch(`${redis.url}/del/${encodeURIComponent(`webcanvas:user:${norm}`)}`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${redis.token}` },
        }),
        fetch(`${redis.url}/del/${encodeURIComponent(`webcanvas:userid:${user.id}`)}`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${redis.token}` },
        }),
      ]);
    } catch {
      // ignore
    }
  }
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
