import type { IncomingMessage, ServerResponse } from 'node:http';
import { syncProjectPresence } from '../../_store.js';

interface SyncBody {
  clientId?: string;
  name?: string;
  color?: string;
  x?: number;
  y?: number;
  viewX?: number;
  viewY?: number;
  zoom?: number;
  sinceUpdatedAt?: string;
}

function readJsonBody(req: IncomingMessage): Promise<SyncBody> {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      try {
        resolve(body ? (JSON.parse(body) as SyncBody) : {});
      } catch {
        resolve({});
      }
    });
  });
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.end('Method Not Allowed');
    return;
  }

  const reqUrl = new URL(req.url || '/', 'http://localhost');
  const segments = reqUrl.pathname.split('/').filter(Boolean);
  const projIdx = segments.indexOf('projects');
  const id = decodeURIComponent(
    (projIdx >= 0 && segments[projIdx + 1]) || 'demo',
  );

  const body = await readJsonBody(req);
  const clientId = body.clientId || `anon-${Math.random().toString(36).slice(2, 8)}`;
  const name = (body.name || 'Invitado').slice(0, 40);
  const color = body.color || '#3b82f6';

  const result = await syncProjectPresence(
    id,
    {
      clientId,
      name,
      color,
      x: typeof body.x === 'number' ? body.x : undefined,
      y: typeof body.y === 'number' ? body.y : undefined,
      viewX: typeof body.viewX === 'number' ? body.viewX : undefined,
      viewY: typeof body.viewY === 'number' ? body.viewY : undefined,
      zoom: typeof body.zoom === 'number' ? body.zoom : undefined,
    },
    body.sinceUpdatedAt,
  );

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(result));
}
