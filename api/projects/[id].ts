import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  applyAtomicProjectOp,
  deleteProjectFromStore,
  getProjectFromStore,
  saveProjectToStore,
  type AtomicProjectOp,
  type ProjectData,
} from '../_store.js';

function readJsonBody(req: IncomingMessage): Promise<Partial<ProjectData>> {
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

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const reqUrl = new URL(req.url || '/', 'http://localhost');
  const id = decodeURIComponent(reqUrl.pathname.split('/').pop() || 'demo');

  if (req.method === 'GET') {
    const project = await getProjectFromStore(id);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(project));
    return;
  }

  if (req.method === 'POST') {
    const body = (await readJsonBody(req)) as unknown as AtomicProjectOp;
    const updated = await applyAtomicProjectOp(id, body);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(updated));
    return;
  }

  if (req.method === 'PUT') {
    const existing = await getProjectFromStore(id);
    const body = await readJsonBody(req);
    if (typeof body.name === 'string') existing.name = body.name;
    if (Array.isArray(body.frames)) existing.frames = body.frames;
    if (Array.isArray(body.groups)) existing.groups = body.groups;
    if (Array.isArray(body.comments)) existing.comments = body.comments;
    existing.updatedAt = new Date().toISOString();
    await saveProjectToStore(existing);

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(existing));
    return;
  }

  if (req.method === 'DELETE') {
    await deleteProjectFromStore(id);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: true, id }));
    return;
  }

  res.statusCode = 405;
  res.end('Method Not Allowed');
}
