import { useEffect, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { CursorPresence, ProjectData } from '../types';

interface PeerViewport {
  viewX: number;
  viewY: number;
  zoom: number;
}

interface UseProjectSyncOptions {
  projectId: string;
  clientId: string;
  userNameRef: MutableRefObject<string>;
  userColor: string;
  pan: { x: number; y: number };
  zoom: number;
  followingPeerId: string | null;
  followingPeerIdRef: MutableRefObject<string | null>;
  activePeersCountRef: MutableRefObject<number>;
  wsRef: MutableRefObject<WebSocket | null>;
  canvasRef: MutableRefObject<HTMLDivElement | null>;
  latestCursorRef: MutableRefObject<{ x: number; y: number } | null>;
  latestViewportRef: MutableRefObject<PeerViewport | null>;
  peerViewportsRef: MutableRefObject<Record<string, PeerViewport>>;
  projectUpdatedAtRef: MutableRefObject<string | undefined>;
  lastLocalMutationRef?: MutableRefObject<number>;
  inFlightPersistCountRef?: MutableRefObject<number>;
  knownCommentStateRef: MutableRefObject<Map<string, number>>;
  sendWs: (payload: unknown) => void;
  applyFollowViewport: (peerId: string, vp: PeerViewport) => void;
  setProject: Dispatch<SetStateAction<ProjectData | null>>;
  setCursors: Dispatch<SetStateAction<Record<string, CursorPresence>>>;
  setActivePeers: Dispatch<
    SetStateAction<Array<{ clientId: string; name: string; color: string }>>
  >;
  setPresenceCount: Dispatch<SetStateAction<number>>;
  setFollowingPeerId: Dispatch<SetStateAction<string | null>>;
  onResetSelection: () => void;
}

function dedupePeers<T extends { clientId: string }>(peers: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const p of peers) {
    if (!seen.has(p.clientId)) {
      seen.add(p.clientId);
      out.push(p);
    }
  }
  return out;
}

export function useProjectSync({
  projectId,
  clientId,
  userNameRef,
  userColor,
  pan,
  zoom,
  followingPeerId,
  followingPeerIdRef,
  activePeersCountRef,
  wsRef,
  canvasRef,
  latestCursorRef,
  latestViewportRef,
  peerViewportsRef,
  projectUpdatedAtRef,
  lastLocalMutationRef,
  inFlightPersistCountRef,
  knownCommentStateRef,
  sendWs,
  applyFollowViewport,
  setProject,
  setCursors,
  setActivePeers,
  setPresenceCount,
  setFollowingPeerId,
  onResetSelection,
}: UseProjectSyncOptions) {
  // Broadcast own viewport center + zoom (16ms over WS, fast push over HTTP when peers are online)
  useEffect(() => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || followingPeerId) return;
    const viewX = Math.round((rect.width / 2 - pan.x) / zoom);
    const viewY = Math.round((rect.height / 2 - pan.y) / zoom);
    latestViewportRef.current = { viewX, viewY, zoom };
    const ws = wsRef.current;
    const isWsOpen = Boolean(ws && ws.readyState === WebSocket.OPEN);
    const delay = isWsOpen ? 16 : 90;
    const timer = window.setTimeout(() => {
      const liveWs = wsRef.current;
      if (liveWs && liveWs.readyState === WebSocket.OPEN) {
        sendWs({
          type: 'viewport:sync',
          name: userNameRef.current,
          color: userColor,
          viewX,
          viewY,
          zoom,
        });
      } else if (activePeersCountRef.current > 1) {
        fetch(`/api/projects/${encodeURIComponent(projectId)}/sync`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            clientId,
            name: userNameRef.current,
            color: userColor,
            x: latestCursorRef.current?.x,
            y: latestCursorRef.current?.y,
            viewX,
            viewY,
            zoom,
            sinceUpdatedAt: projectUpdatedAtRef.current,
          }),
        }).catch(() => {});
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [
    pan,
    zoom,
    userColor,
    followingPeerId,
    sendWs,
    projectId,
    clientId,
    canvasRef,
    wsRef,
    latestViewportRef,
    userNameRef,
    activePeersCountRef,
    latestCursorRef,
    projectUpdatedAtRef,
  ]);

  // Connect WebSocket for current projectId (with adaptive Redis/HTTP sync fallback for serverless Vercel)
  useEffect(() => {
    setProject(null);
    setCursors({});
    setActivePeers([]);
    knownCommentStateRef.current = new Map();
    onResetSelection();

    let cancelled = false;
    fetch(`/api/projects/${encodeURIComponent(projectId)}`)
      .then(async (r) => {
        if (!r.ok) return null;
        const ct = r.headers.get('content-type') || '';
        if (!ct.includes('application/json')) return null;
        return (await r.json()) as ProjectData;
      })
      .then((data) => {
        if (!cancelled) {
          setProject((prev) =>
            prev ||
            data || {
              id: projectId,
              name: `Proyecto ${projectId}`,
              frames: [],
              comments: [],
              updatedAt: new Date().toISOString(),
            },
          );
        }
      })
      .catch(() => {
        if (!cancelled) {
          setProject((prev) =>
            prev || {
              id: projectId,
              name: `Proyecto ${projectId}`,
              frames: [],
              comments: [],
              updatedAt: new Date().toISOString(),
            },
          );
        }
      });

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws?projectId=${encodeURIComponent(
      projectId,
    )}&clientId=${encodeURIComponent(clientId)}&name=${encodeURIComponent(
      userNameRef.current,
    )}&color=${encodeURIComponent(userColor)}`;

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    let pollTimer: number | null = null;
    const scheduleNextSync = () => {
      if (cancelled) return;
      const delay = followingPeerIdRef.current
        ? 220
        : activePeersCountRef.current > 1
          ? 350
          : 1500;
      pollTimer = window.setTimeout(runSync, delay);
    };

    const runSync = () => {
      if (cancelled) return;
      if (ws.readyState === WebSocket.OPEN || document.visibilityState === 'hidden') {
        scheduleNextSync();
        return;
      }
      fetch(`/api/projects/${encodeURIComponent(projectId)}/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId,
          name: userNameRef.current,
          color: userColor,
          x: latestCursorRef.current?.x,
          y: latestCursorRef.current?.y,
          viewX: latestViewportRef.current?.viewX,
          viewY: latestViewportRef.current?.viewY,
          zoom: latestViewportRef.current?.zoom,
          sinceUpdatedAt: projectUpdatedAtRef.current,
        }),
      })
        .then(async (r) => {
          if (!r.ok) return null;
          const ct = r.headers.get('content-type') || '';
          if (!ct.includes('application/json')) return null;
          return (await r.json()) as {
            peers?: Array<{
              clientId: string;
              name: string;
              color: string;
              x?: number;
              y?: number;
              viewX?: number;
              viewY?: number;
              zoom?: number;
            }>;
            updatedAt?: string;
            project?: ProjectData;
          };
        })
        .then((sync) => {
          if (cancelled || !sync) return;
          if (Array.isArray(sync.peers)) {
            const uniquePeers = dedupePeers(sync.peers);
            setPresenceCount(uniquePeers.length || 1);
            setActivePeers(
              uniquePeers.map((p) => ({
                clientId: p.clientId,
                name: p.name,
                color: p.color,
              })),
            );
            const nextCursors: Record<string, CursorPresence> = {};
            for (const p of uniquePeers) {
              if (p.clientId !== clientId) {
                if (typeof p.x === 'number' && typeof p.y === 'number') {
                  nextCursors[p.clientId] = {
                    clientId: p.clientId,
                    name: p.name,
                    color: p.color,
                    x: p.x,
                    y: p.y,
                  };
                }
                if (
                  typeof p.viewX === 'number' &&
                  typeof p.viewY === 'number' &&
                  typeof p.zoom === 'number'
                ) {
                  const vp = { viewX: p.viewX, viewY: p.viewY, zoom: p.zoom };
                  peerViewportsRef.current[p.clientId] = vp;
                  if (followingPeerIdRef.current === p.clientId) {
                    applyFollowViewport(p.clientId, vp);
                  }
                }
              }
            }
            if (
              followingPeerIdRef.current &&
              !sync.peers.some((p) => p.clientId === followingPeerIdRef.current)
            ) {
              setFollowingPeerId(null);
            }
            setCursors(nextCursors);
          }
          if (sync.project) {
            const recentlyMutated =
              Boolean(lastLocalMutationRef && Date.now() - lastLocalMutationRef.current < 2500);
            const persistInFlight =
              Boolean(inFlightPersistCountRef && inFlightPersistCountRef.current > 0);
            if (!recentlyMutated && !persistInFlight) {
              setProject((prev) => {
                if (!prev) return sync.project!;
                if (prev.updatedAt === sync.project!.updatedAt) return prev;
                return sync.project!;
              });
            }
          }
        })
        .catch(() => {})
        .finally(() => {
          scheduleNextSync();
        });
    };

    scheduleNextSync();

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        switch (msg.type) {
          case 'project:sync':
            setProject(msg.project);
            break;
          case 'presence:count':
            if (Array.isArray(msg.peers)) {
              const uniquePeers = dedupePeers<{ clientId: string; name: string; color: string }>(
                msg.peers,
              );
              setActivePeers(uniquePeers);
              setPresenceCount(uniquePeers.length || msg.count || 1);
            } else {
              setPresenceCount(msg.count);
            }
            break;
          case 'project:rename':
            setProject((prev) => (prev ? { ...prev, name: msg.name } : prev));
            break;
          case 'frame:add':
            setProject((prev) =>
              prev && !prev.frames.some((f) => f.id === msg.frame.id)
                ? { ...prev, frames: [...prev.frames, msg.frame] }
                : prev,
            );
            break;
          case 'frame:update':
            setProject((prev) =>
              prev
                ? {
                    ...prev,
                    frames: prev.frames.map((f) => (f.id === msg.frame.id ? msg.frame : f)),
                  }
                : prev,
            );
            break;
          case 'frame:delete':
            setProject((prev) =>
              prev
                ? {
                    ...prev,
                    frames: prev.frames.filter((f) => f.id !== msg.frameId),
                    comments: prev.comments.filter((c) => c.frameId !== msg.frameId),
                    groups: (prev.groups || [])
                      .map((g) => ({
                        ...g,
                        frameIds: g.frameIds.filter((id) => id !== msg.frameId),
                      }))
                      .filter((g) => g.frameIds.length >= 2),
                  }
                : prev,
            );
            break;
          case 'comment:add':
            setProject((prev) =>
              prev && !prev.comments.some((c) => c.id === msg.comment.id)
                ? { ...prev, comments: [...prev.comments, msg.comment] }
                : prev,
            );
            break;
          case 'comment:update':
            setProject((prev) =>
              prev
                ? {
                    ...prev,
                    comments: prev.comments.map((c) =>
                      c.id === msg.comment.id ? msg.comment : c,
                    ),
                  }
                : prev,
            );
            break;
          case 'comment:delete':
            setProject((prev) =>
              prev
                ? {
                    ...prev,
                    comments: prev.comments.filter((c) => c.id !== msg.commentId),
                  }
                : prev,
            );
            break;
          case 'cursor:move':
            setCursors((prev) => ({
              ...prev,
              [msg.clientId]: {
                clientId: msg.clientId,
                name: msg.name,
                color: msg.color,
                x: msg.x,
                y: msg.y,
              },
            }));
            break;
          case 'viewport:sync':
            if (
              typeof msg.viewX === 'number' &&
              typeof msg.viewY === 'number' &&
              typeof msg.zoom === 'number'
            ) {
              const vp = { viewX: msg.viewX, viewY: msg.viewY, zoom: msg.zoom };
              peerViewportsRef.current[msg.clientId] = vp;
              if (followingPeerIdRef.current === msg.clientId) {
                applyFollowViewport(msg.clientId, vp);
              }
            }
            break;
          case 'cursor:leave':
            setCursors((prev) => {
              const next = { ...prev };
              delete next[msg.clientId];
              return next;
            });
            break;
        }
      } catch {
        // ignore
      }
    };

    return () => {
      cancelled = true;
      if (pollTimer !== null) window.clearTimeout(pollTimer);
      ws.close();
    };
  }, [projectId, clientId]);
}
