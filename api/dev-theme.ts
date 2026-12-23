import type { IncomingMessage, ServerResponse } from 'node:http';

export interface DevThemePayload {
  tokens: Record<string, string>;
  overrides: Record<string, Record<string, string>>;
  customFonts: Array<{
    id: string;
    name: string;
    dataUrl: string;
    format: 'woff2' | 'woff' | 'truetype' | 'opentype';
  }>;
  updatedAt: string;
}

const REDIS_KEY = 'webcanvas:dev-theme';
let memoryTheme: DevThemePayload | null = null;

function getRedisConfig(): { url: string; token: string } | null {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) return { url, token };
  return null;
}

function readJsonBody(req: IncomingMessage): Promise<Partial<DevThemePayload>> {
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

async function getTheme(): Promise<DevThemePayload | null> {
  const redis = getRedisConfig();
  if (redis) {
    try {
      const res = await fetch(`${redis.url}/get/${encodeURIComponent(REDIS_KEY)}`, {
        headers: { Authorization: `Bearer ${redis.token}` },
      });
      if (res.ok) {
        const json = (await res.json()) as { result?: string | null };
        if (json.result) {
          let parsed: unknown = JSON.parse(json.result);
          if (typeof parsed === 'string') parsed = JSON.parse(parsed);
          return parsed as DevThemePayload;
        }
      }
    } catch {
      // Fallback to memory
    }
  }
  return memoryTheme;
}

async function saveTheme(theme: DevThemePayload): Promise<void> {
  memoryTheme = theme;
  const redis = getRedisConfig();
  if (redis) {
    try {
      await fetch(`${redis.url}/set/${encodeURIComponent(REDIS_KEY)}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${redis.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(theme),
      });
    } catch {
      // ignore
    }
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'GET') {
    const theme = await getTheme();
    res.statusCode = 200;
    res.end(
      JSON.stringify(
        theme || { tokens: {}, overrides: {}, customFonts: [], updatedAt: '' },
      ),
    );
    return;
  }

  if (req.method === 'PUT' || req.method === 'POST') {
    const body = await readJsonBody(req);
    const next: DevThemePayload = {
      tokens: body.tokens && typeof body.tokens === 'object' ? body.tokens : {},
      overrides: body.overrides && typeof body.overrides === 'object' ? body.overrides : {},
      customFonts: Array.isArray(body.customFonts) ? body.customFonts : [],
      updatedAt: new Date().toISOString(),
    };
    await saveTheme(next);
    res.statusCode = 200;
    res.end(JSON.stringify(next));
    return;
  }

  res.statusCode = 405;
  res.end(JSON.stringify({ error: 'Method Not Allowed' }));
}
