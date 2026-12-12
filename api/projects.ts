import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  createStarterProject,
  listProjectsFromStore,
  saveProjectToStore,
} from './_store.js';

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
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
  if (req.method === 'GET') {
    const list = await listProjectsFromStore();
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(list));
    return;
  }

  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.end('Method Not Allowed');
    return;
  }

  const body = await readJsonBody(req);
  const shortId = Math.random().toString(36).slice(2, 8);
  const name = typeof body?.name === 'string' ? body.name.trim() : undefined;
  const project = createStarterProject(shortId, name);
  await saveProjectToStore(project);

  res.statusCode = 201;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(project));
}
