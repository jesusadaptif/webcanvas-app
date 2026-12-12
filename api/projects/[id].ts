import type { IncomingMessage, ServerResponse } from 'node:http';
import { extractSessionToken, verifySessionToken } from '../_auth.js';
import { sendCommentNotificationEmail } from '../_mailer.js';
import {
  deleteProjectFromStore,
  getProjectFromStore,
  getUserByEmailFromStore,
  getUserByIdFromStore,
  saveProjectToStore,
  type ProjectData,
} from '../_store.js';

function readJsonBody(
  req: IncomingMessage,
): Promise<
  Partial<ProjectData> & {
    inviteEmail?: string;
    notifyComment?: { author: string; text: string };
  }
> {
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

  const token = extractSessionToken(req);
  const userId = token ? verifySessionToken(token) : null;
  const user = userId ? await getUserByIdFromStore(userId) : null;

  if (req.method === 'GET') {
    const project = await getProjectFromStore(id);
    if (user) {
      const members = new Set(project.memberIds || []);
      if (!members.has(user.id)) {
        members.add(user.id);
        project.memberIds = Array.from(members);
        if (!project.ownerId && project.id !== 'demo') {
          project.ownerId = user.id;
        }
        await saveProjectToStore(project);
      }
    }
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(project));
    return;
  }

  if (req.method === 'PUT') {
    const existing = await getProjectFromStore(id);
    const body = await readJsonBody(req);
    if (typeof body.name === 'string') existing.name = body.name;
    if (Array.isArray(body.frames)) existing.frames = body.frames;
    if (Array.isArray(body.comments)) existing.comments = body.comments;

    if (typeof body.inviteEmail === 'string' && body.inviteEmail.trim()) {
      const email = body.inviteEmail.trim().toLowerCase();
      const invited = new Set(existing.invitedEmails || []);
      invited.add(email);
      existing.invitedEmails = Array.from(invited);
      const invitedUser = await getUserByEmailFromStore(email);
      if (invitedUser) {
        const members = new Set(existing.memberIds || []);
        members.add(invitedUser.id);
        existing.memberIds = Array.from(members);
      }
    }

    existing.updatedAt = new Date().toISOString();
    await saveProjectToStore(existing);

    if (body.notifyComment && body.notifyComment.text) {
      const { author, text } = body.notifyComment;
      const memberIds = new Set(existing.memberIds || []);
      if (existing.ownerId) memberIds.add(existing.ownerId);
      const proto = (req.headers['x-forwarded-proto'] as string) || 'https';
      const host = req.headers.host || 'webcanvas-app.vercel.app';
      const projectUrl = `${proto}://${host}/p/${encodeURIComponent(existing.id)}`;

      await Promise.all(
        Array.from(memberIds).map(async (mId) => {
          const member = await getUserByIdFromStore(mId);
          if (!member) return;
          const prefs = member.emailPrefs || { allComments: true, mentionsOnly: true };
          const isMention = text.toLowerCase().includes(`@${member.name.toLowerCase()}`);
          const isSelf = member.name.toLowerCase() === author.toLowerCase();
          // Always send if explicitly @mentioned; for general comments skip self when other members exist
          if (isSelf && !isMention && memberIds.size > 1) return;
          if (prefs.allComments || (prefs.mentionsOnly && isMention)) {
            await sendCommentNotificationEmail({
              to: member.email,
              recipientName: member.name,
              authorName: author,
              projectName: existing.name,
              projectUrl,
              commentText: text,
              isMention,
            });
          }
        }),
      );
    }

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
