import type { IncomingMessage, ServerResponse } from 'node:http';
import { extractSessionToken, verifySessionToken } from './_auth.js';
import {
  createStarterProject,
  getUserByIdFromStore,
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
  const token = extractSessionToken(req);
  const userId = token ? verifySessionToken(token) : null;
  const user = userId ? await getUserByIdFromStore(userId) : null;

  if (req.method === 'GET') {
    const list = await listProjectsFromStore(user);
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
  if (user) {
    project.ownerId = user.id;
    project.memberIds = [user.id];
  }
  await saveProjectToStore(project);

  res.statusCode = 201;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(project));
}
