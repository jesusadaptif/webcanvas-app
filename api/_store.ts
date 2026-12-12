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
  frames: WebFrame[];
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
          return JSON.parse(json.result) as ProjectData;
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
        body: JSON.stringify(JSON.stringify(project)),
      });
    } catch {
      // ignore
    }
  }
}
