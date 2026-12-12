import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Check,
  Copy,
  FolderPlus,
  Globe,
  Hand,
  Layers,
  MessageSquare,
  MousePointer,
  MousePointerClick,
  Plus,
  Users,
  ZoomIn,
  ZoomOut,
  Maximize2,
  UnfoldHorizontal,
  FoldHorizontal,
  PanelLeftOpen,
  PanelRightOpen,
} from 'lucide-react';
import { AddFrameModal } from './components/AddFrameModal';
import { AuthModal } from './components/AuthModal';
import { CanvasCommentLayer } from './components/CanvasCommentLayer';
import { CommentSidebar, commentMentionsUser } from './components/CommentSidebar';
import { FrameSidebar } from './components/FrameSidebar';
import { PageContextMenu } from './components/PageContextMenu';
import { ShareModal } from './components/ShareModal';
import { WebFrameCard } from './components/WebFrameCard';
import {
  VIEWPORT_PRESETS,
  type CanvasTool,
  type CommentThread,
  type CursorPresence,
  type ProjectData,
  type ProjectSummary,
  type UserProfile,
  type ViewportPreset,
  type WebFrame,
} from './types';

const COLORS = ['#3b82f6', '#ec4899', '#10b981', '#f59e0b', '#8b5cf6', '#06b6d4'];

function getProjectIdFromUrl(): string {
  const match = window.location.pathname.match(/^\/p\/([^/]+)/);
  if (match?.[1]) return decodeURIComponent(match[1]);
  return 'demo';
}

function getOrCreateIdentity(): {
  clientId: string;
  name: string;
  color: string;
  configured?: boolean;
} {
  const saved = localStorage.getItem('webcanvas_identity');
  if (saved) {
    try {
      return JSON.parse(saved);
    } catch {
      // ignore
    }
  }
  const id = `u-${Math.random().toString(36).slice(2, 8)}`;
  const color = COLORS[Math.floor(Math.random() * COLORS.length)];
  const identity = {
    clientId: id,
    name: `Invitado ${id.slice(-3).toUpperCase()}`,
    color,
    configured: false,
  };
  localStorage.setItem('webcanvas_identity', JSON.stringify(identity));
  return identity;
}

export default function App() {
  const [projectId, setProjectId] = useState<string>(() => {
    const id = getProjectIdFromUrl();
    if (window.location.pathname === '/') {
      window.history.replaceState(null, '', `/p/${id}`);
    }
    return id;
  });

  const identity = useMemo(() => getOrCreateIdentity(), []);
  const [authUser, setAuthUser] = useState<UserProfile | null>(null);
  const [userName, setUserName] = useState(identity.name);
  const [userColor, setUserColor] = useState(identity.color);
  const [showIdentityModal, setShowIdentityModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [seenMentionIds, setSeenMentionIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('webcanvas_seen_mentions') || '[]');
    } catch {
      return [];
    }
  });
  const [projectsList, setProjectsList] = useState<ProjectSummary[]>([]);
  const [leftSidebarOpen, setLeftSidebarOpen] = useState(true);
  const [rightSidebarOpen, setRightSidebarOpen] = useState(true);

  const [project, setProject] = useState<ProjectData | null>(null);
  const [tool, setTool] = useState<CanvasTool>('select');
  const [spacePressed, setSpacePressed] = useState(false);
  const [selectedFrameId, setSelectedFrameId] = useState<string | null>(null);
  const [activeCommentId, setActiveCommentId] = useState<string | null>(null);
  const [draftPin, setDraftPin] = useState<{
    frameId: string;
    x: number;
    y: number;
    width?: number;
    height?: number;
    viewport?: 'main' | 'mobile';
    scrollX?: number;
    scrollY?: number;
  } | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [presenceCount, setPresenceCount] = useState(1);
  const [cursors, setCursors] = useState<Record<string, CursorPresence>>({});
  const [joinIdInput, setJoinIdInput] = useState('');
  const [viewsSeparated, setViewsSeparated] = useState(false);
  const [contextMenu, setContextMenu] = useState<{
    frameId: string;
    x: number;
    y: number;
    localPos?: {
      x: number;
      y: number;
      viewport?: 'main' | 'mobile';
      scrollX?: number;
      scrollY?: number;
    };
  } | null>(null);
  const [scrollRequest, setScrollRequest] = useState<{
    frameId: string;
    viewport: 'main' | 'mobile';
    scrollX: number;
    scrollY: number;
    nonce: number;
  } | null>(null);
  const [reloadTokens, setReloadTokens] = useState<Record<string, number>>({});
  const [canvasDragBox, setCanvasDragBox] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);

  // Canvas viewport state
  const [pan, setPan] = useState({ x: 40, y: 40 });
  const [zoom, setZoom] = useState(0.75);

  const canvasRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const isPanningRef = useRef(false);
  const panStartRef = useRef({ x: 0, y: 0, origX: 0, origY: 0 });
  const undoStackRef = useRef<{ frames: WebFrame[]; comments: CommentThread[] }[]>([]);
  const lastDragSnapshotRef = useRef<number>(0);

  const authHeaders = useCallback((): Record<string, string> => {
    const token = localStorage.getItem('webcanvas_token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, []);

  const fetchProjects = useCallback(() => {
    fetch('/api/projects', {
      headers: authHeaders(),
      credentials: 'include',
    })
      .then((r) => (r.ok ? r.json() : []))
      .then((list: ProjectSummary[]) => {
        if (Array.isArray(list)) setProjectsList(list);
      })
      .catch(() => {});
  }, [authHeaders]);

  useEffect(() => {
    fetch('/api/auth/me', {
      headers: authHeaders(),
      credentials: 'include',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { user?: UserProfile | null } | null) => {
        if (data?.user) {
          setAuthUser(data.user);
          setUserName(data.user.name);
          setUserColor(data.user.color);
          fetchProjects();
        } else if (!identity.configured) {
          setShowIdentityModal(true);
        }
      })
      .catch(() => {});
  }, [authHeaders, fetchProjects, identity.configured]);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects, projectId]);

  const sendWs = useCallback((payload: unknown) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  const handleRenameProject = useCallback(
    (targetId: string, newName: string) => {
      setProjectsList((prev) =>
        prev.map((p) => (p.id === targetId ? { ...p, name: newName } : p)),
      );
      if (targetId === projectId) {
        setProject((prev) => (prev ? { ...prev, name: newName } : prev));
        sendWs({ type: 'project:rename', name: newName });
      }
      fetch(`/api/projects/${encodeURIComponent(targetId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        credentials: 'include',
        body: JSON.stringify({ name: newName }),
      }).catch(() => {});
    },
    [projectId, sendWs],
  );

  const handleDeleteProject = async (targetId: string) => {
    try {
      await fetch(`/api/projects/${encodeURIComponent(targetId)}`, {
        method: 'DELETE',
      });
      setProjectsList((prev) => prev.filter((p) => p.id !== targetId));
      if (targetId === projectId) {
        const remaining = projectsList.filter((p) => p.id !== targetId);
        const fallbackId = remaining[0]?.id || 'demo';
        switchProject(fallbackId);
      }
    } catch {
      // ignore
    }
  };

  const persistViaHttp = useCallback((nextProject: ProjectData) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) return;
    fetch(`/api/projects/${encodeURIComponent(nextProject.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: nextProject.name,
        frames: nextProject.frames,
        comments: nextProject.comments,
      }),
    }).catch(() => {});
  }, []);

  const pushUndoSnapshot = useCallback((proj: ProjectData | null) => {
    if (!proj) return;
    undoStackRef.current = [
      ...undoStackRef.current.slice(-29),
      {
        frames: proj.frames.map((f) => ({ ...f })),
        comments: proj.comments.map((c) => ({ ...c, replies: [...c.replies] })),
      },
    ];
  }, []);

  const handleUndo = useCallback(() => {
    if (!project || undoStackRef.current.length === 0) return;
    const prevSnapshot = undoStackRef.current[undoStackRef.current.length - 1];
    undoStackRef.current = undoStackRef.current.slice(0, -1);

    const restored: ProjectData = {
      ...project,
      frames: prevSnapshot.frames,
      comments: prevSnapshot.comments,
    };
    setProject(restored);
    setSelectedFrameId(null);
    setActiveCommentId(null);

    fetch(`/api/projects/${encodeURIComponent(project.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        frames: prevSnapshot.frames,
        comments: prevSnapshot.comments,
      }),
    }).catch(() => {});

    // Sync via WebSocket
    project.frames.forEach((f) => sendWs({ type: 'frame:delete', frameId: f.id }));
    prevSnapshot.frames.forEach((f) => sendWs({ type: 'frame:add', frame: f }));
    prevSnapshot.comments.forEach((c) => sendWs({ type: 'comment:add', comment: c }));
  }, [project, sendWs]);

  const effectiveTool: CanvasTool = spacePressed ? 'hand' : tool;

  // Connect WebSocket for current projectId (with HTTP fallback for serverless Vercel)
  useEffect(() => {
    setProject(null);
    setCursors({});
    setSelectedFrameId(null);
    setActiveCommentId(null);
    setDraftPin(null);

    let cancelled = false;
    fetch(`/api/projects/${encodeURIComponent(projectId)}`, {
      headers: authHeaders(),
      credentials: 'include',
    })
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
    )}&clientId=${encodeURIComponent(identity.clientId)}`;

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    const pollTimer = window.setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) return;
      fetch(`/api/projects/${encodeURIComponent(projectId)}`, {
      headers: authHeaders(),
      credentials: 'include',
    })
        .then(async (r) => {
          if (!r.ok) return null;
          const ct = r.headers.get('content-type') || '';
          if (!ct.includes('application/json')) return null;
          return (await r.json()) as ProjectData;
        })
        .then((remote) => {
          if (!cancelled && remote) {
            setProject((prev) => {
              if (!prev) return remote;
              if (prev.updatedAt === remote.updatedAt) return prev;
              return remote;
            });
          }
        })
        .catch(() => {});
    }, 4000);

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        switch (msg.type) {
          case 'project:sync':
            setProject(msg.project);
            break;
          case 'presence:count':
            setPresenceCount(msg.count);
            break;
          case 'project:rename':
            setProject((prev) => (prev ? { ...prev, name: msg.name } : prev));
            break;
          case 'frame:add':
            setProject((prev) =>
              prev ? { ...prev, frames: [...prev.frames, msg.frame] } : prev,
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
                  }
                : prev,
            );
            break;
          case 'comment:add':
            setProject((prev) =>
              prev ? { ...prev, comments: [...prev.comments, msg.comment] } : prev,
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
      window.clearInterval(pollTimer);
      ws.close();
    };
  }, [projectId, identity.clientId]);

  // Keyboard shortcuts (V, H, C, I, Space, Delete/Backspace, Ctrl+Z)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setSpacePressed(true);
      } else if (e.key.toLowerCase() === 'v') {
        setTool('select');
      } else if (e.key.toLowerCase() === 'h') {
        setTool('hand');
      } else if (e.key.toLowerCase() === 'c') {
        setTool('comment');
      } else if (e.key.toLowerCase() === 'i') {
        setTool('interact');
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (activeCommentId) {
          e.preventDefault();
          handleDeleteComment(activeCommentId);
        } else if (selectedFrameId) {
          e.preventDefault();
          pushUndoSnapshot(project);
          setProject((prev) =>
            prev
              ? {
                  ...prev,
                  frames: prev.frames.filter((f) => f.id !== selectedFrameId),
                  comments: prev.comments.filter((c) => c.frameId !== selectedFrameId),
                }
              : prev,
          );
          sendWs({ type: 'frame:delete', frameId: selectedFrameId });
          setSelectedFrameId(null);
          setContextMenu(null);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePressed(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [selectedFrameId, activeCommentId, sendWs, project, pushUndoSnapshot, handleUndo]);

  const zoomAtPoint = useCallback(
    (clientX: number, clientY: number, deltaY: number) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      const mouseX = clientX - rect.left;
      const mouseY = clientY - rect.top;

      setZoom((prevZoom) => {
        const delta = -deltaY * 0.0015;
        const nextZoom = Math.min(2.5, Math.max(0.15, prevZoom * (1 + delta)));
        const ratio = nextZoom / prevZoom;
        setPan((prevPan) => ({
          x: mouseX - (mouseX - prevPan.x) * ratio,
          y: mouseY - (mouseY - prevPan.y) * ratio,
        }));
        return nextZoom;
      });
    },
    [],
  );

  // Wheel pan & Ctrl+wheel zoom
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      zoomAtPoint(e.clientX, e.clientY, e.deltaY);
    } else {
      setPan((p) => ({ x: p.x - e.deltaX, y: p.y - e.deltaY }));
    }
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    setActiveCommentId(null);
    setDraftPin(null);
    setContextMenu(null);

    if (effectiveTool === 'hand' || e.button === 1) {
      isPanningRef.current = true;
      panStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        origX: pan.x,
        origY: pan.y,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
    } else if (effectiveTool === 'comment' && e.button === 0 && canvasRef.current) {
      setSelectedFrameId(null);
      const rect = canvasRef.current.getBoundingClientRect();
      const startX = Math.round((e.clientX - rect.left - pan.x) / zoom);
      const startY = Math.round((e.clientY - rect.top - pan.y) / zoom);
      const targetEl = e.currentTarget;
      targetEl.setPointerCapture(e.pointerId);

      let latestBox = { x: startX, y: startY, width: 0, height: 0 };
      setCanvasDragBox(latestBox);

      const onMove = (ev: PointerEvent) => {
        const curX = Math.round((ev.clientX - rect.left - pan.x) / zoom);
        const curY = Math.round((ev.clientY - rect.top - pan.y) / zoom);
        latestBox = {
          x: Math.min(startX, curX),
          y: Math.min(startY, curY),
          width: Math.abs(curX - startX),
          height: Math.abs(curY - startY),
        };
        setCanvasDragBox(latestBox);
      };

      const cleanup = () => {
        targetEl.removeEventListener('pointermove', onMove);
        targetEl.removeEventListener('pointerup', cleanup);
        targetEl.removeEventListener('pointercancel', cleanup);
        if (targetEl.hasPointerCapture(e.pointerId)) {
          targetEl.releasePointerCapture(e.pointerId);
        }
        setCanvasDragBox(null);
        if (latestBox.width >= 8 && latestBox.height >= 8) {
          setDraftPin({
            frameId: 'canvas',
            x: latestBox.x,
            y: latestBox.y,
            width: latestBox.width,
            height: latestBox.height,
          });
        } else {
          setDraftPin({ frameId: 'canvas', x: startX, y: startY });
        }
      };

      targetEl.addEventListener('pointermove', onMove);
      targetEl.addEventListener('pointerup', cleanup);
      targetEl.addEventListener('pointercancel', cleanup);
    } else {
      setSelectedFrameId(null);
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (rect) {
      const worldX = (e.clientX - rect.left - pan.x) / zoom;
      const worldY = (e.clientY - rect.top - pan.y) / zoom;
      sendWs({
        type: 'cursor:move',
        name: userName,
        color: userColor,
        x: Math.round(worldX),
        y: Math.round(worldY),
      });
    }

    if (isPanningRef.current) {
      const dx = e.clientX - panStartRef.current.x;
      const dy = e.clientY - panStartRef.current.y;
      setPan({
        x: panStartRef.current.origX + dx,
        y: panStartRef.current.origY + dy,
      });
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isPanningRef.current) {
      isPanningRef.current = false;
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const switchProject = (newId: string) => {
    const clean = newId.trim();
    if (!clean) return;
    window.history.pushState(null, '', `/p/${encodeURIComponent(clean)}`);
    setProjectId(clean);
  };

  const handleCreateNewProject = async () => {
    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        credentials: 'include',
        body: JSON.stringify({ name: 'Nuevo Proyecto Web' }),
      });
      const created = (await res.json()) as ProjectData;
      switchProject(created.id);
      fetchProjects();
    } catch {
      // ignore
    }
  };

  const handleAddFrame = (data: {
    title: string;
    url: string;
    preset: Exclude<ViewportPreset, 'custom'>;
    useProxy: boolean;
    withMobile: boolean;
  }) => {
    if (!project) return;
    const dims = VIEWPORT_PRESETS[data.preset];
    const getFrameSpan = (f: WebFrame) =>
      f.hasMobile ? f.width + (f.mobileWidth || 390) + 24 : f.width;
    const maxX = project.frames.reduce((acc, f) => Math.max(acc, f.x + getFrameSpan(f)), 0);
    const gap = 80;
    const startX = project.frames.length === 0 ? 120 : maxX + gap;

    const frame: WebFrame = {
      id: `frame-${Math.random().toString(36).slice(2, 8)}`,
      title: data.title,
      url: data.url,
      x: startX,
      y: 120,
      width: dims.width,
      height: dims.height,
      preset: data.preset,
      useProxy: data.useProxy,
      hasMobile: data.withMobile,
      mobileWidth: VIEWPORT_PRESETS.mobile.width,
      mobileHeight: VIEWPORT_PRESETS.mobile.height,
    };

    pushUndoSnapshot(project);
    const nextProject = { ...project, frames: [...project.frames, frame] };
    setProject(nextProject);
    sendWs({ type: 'frame:add', frame });
    persistViaHttp(nextProject);
    setSelectedFrameId(frame.id);
    setShowAddModal(false);
  };

  const handleUpdateFrame = (updated: WebFrame) => {
    const now = Date.now();
    if (now - lastDragSnapshotRef.current > 800) {
      pushUndoSnapshot(project);
    }
    lastDragSnapshotRef.current = now;
    setProject((prev) => {
      if (!prev) return prev;
      const next = {
        ...prev,
        frames: prev.frames.map((f) => (f.id === updated.id ? updated : f)),
      };
      persistViaHttp(next);
      return next;
    });
    sendWs({ type: 'frame:update', frame: updated });
  };

  const handleDeleteFrame = (frameId: string) => {
    pushUndoSnapshot(project);
    setProject((prev) => {
      if (!prev) return prev;
      const next = {
        ...prev,
        frames: prev.frames.filter((f) => f.id !== frameId),
        comments: prev.comments.filter((c) => c.frameId !== frameId),
      };
      persistViaHttp(next);
      return next;
    });
    sendWs({ type: 'frame:delete', frameId });
  };

  const handleDuplicateFrame = (
    source: WebFrame,
    targetPreset: Exclude<ViewportPreset, 'custom'>,
  ) => {
    if (!project) return;
    pushUndoSnapshot(project);
    const dims = VIEWPORT_PRESETS[targetPreset];
    const baseName = source.title.replace(/\s*—\s*(Desktop|Tablet|Mobile)$/i, '');
    const presetLabel =
      targetPreset.charAt(0).toUpperCase() + targetPreset.slice(1);
    const gap = viewsSeparated ? 100 : 0;
    const cloned: WebFrame = {
      id: `frame-${Math.random().toString(36).slice(2, 8)}`,
      title: `${baseName} — ${presetLabel}`,
      url: source.url,
      x: source.x + source.width + gap,
      y: source.y,
      width: dims.width,
      height: dims.height,
      preset: targetPreset,
      useProxy: source.useProxy,
    };
    setProject({ ...project, frames: [...project.frames, cloned] });
    sendWs({ type: 'frame:add', frame: cloned });
    setSelectedFrameId(cloned.id);
  };

  const focusFrame = (frame: WebFrame) => {
    if (!canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const centerWorldX = frame.x + frame.width / 2;
    const centerWorldY = frame.y + frame.height / 2;
    setPan({
      x: rect.width / 2 - centerWorldX * zoom,
      y: rect.height / 2 - centerWorldY * zoom,
    });
    setSelectedFrameId(frame.id);
    setActiveCommentId(null);
  };

  const handleSubmitDraftComment = (text: string) => {
    if (!draftPin || !project) return;
    const newComment: CommentThread = {
      id: `c-${Math.random().toString(36).slice(2, 8)}`,
      frameId: draftPin.frameId,
      x: draftPin.x,
      y: draftPin.y,
      width: draftPin.width,
      height: draftPin.height,
      viewport: draftPin.viewport,
      scrollX: draftPin.scrollX,
      scrollY: draftPin.scrollY,
      author: userName,
      color: userColor,
      text,
      resolved: false,
      createdAt: new Date().toISOString(),
      replies: [],
    };
    const nextProject = { ...project, comments: [...project.comments, newComment] };
    setProject(nextProject);
    sendWs({ type: 'comment:add', comment: newComment });
    fetch(`/api/projects/${encodeURIComponent(project.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      credentials: 'include',
      body: JSON.stringify({
        comments: nextProject.comments,
        notifyComment: { author: userName, text },
      }),
    }).catch(() => {});
    setDraftPin(null);
    setActiveCommentId(newComment.id);
    setTool('select');
  };

  const handleReplyComment = (commentId: string, text: string) => {
    if (!project) return;
    const target = project.comments.find((c) => c.id === commentId);
    if (!target) return;
    const updated: CommentThread = {
      ...target,
      replies: [
        ...target.replies,
        {
          id: `r-${Math.random().toString(36).slice(2, 8)}`,
          author: userName,
          color: userColor,
          text,
          createdAt: new Date().toISOString(),
        },
      ],
    };
    const nextComments = project.comments.map((c) => (c.id === commentId ? updated : c));
    setProject({
      ...project,
      comments: nextComments,
    });
    sendWs({ type: 'comment:update', comment: updated });
    fetch(`/api/projects/${encodeURIComponent(project.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      credentials: 'include',
      body: JSON.stringify({
        comments: nextComments,
        notifyComment: { author: userName, text },
      }),
    }).catch(() => {});
  };

  const handleToggleResolve = (commentId: string) => {
    if (!project) return;
    const target = project.comments.find((c) => c.id === commentId);
    if (!target) return;
    const updated: CommentThread = { ...target, resolved: !target.resolved };
    setProject((prev) => {
      if (!prev) return prev;
      const next = {
        ...prev,
        comments: prev.comments.map((c) => (c.id === commentId ? updated : c)),
      };
      persistViaHttp(next);
      return next;
    });
    sendWs({ type: 'comment:update', comment: updated });
  };

  const handleUpdateComment = (updated: CommentThread) => {
    setProject((prev) => {
      if (!prev) return prev;
      const next = {
        ...prev,
        comments: prev.comments.map((c) => (c.id === updated.id ? updated : c)),
      };
      persistViaHttp(next);
      return next;
    });
    sendWs({ type: 'comment:update', comment: updated });
  };

  const handleDeleteComment = (commentId: string) => {
    if (!project) return;
    setProject({
      ...project,
      comments: project.comments.filter((c) => c.id !== commentId),
    });
    if (activeCommentId === commentId) setActiveCommentId(null);
    sendWs({ type: 'comment:delete', commentId });
  };

  const handleReassignComment = (
    comment: CommentThread,
    worldX: number,
    worldY: number,
  ) => {
    if (!project) return;
    const centerX = worldX + (comment.width || 0) / 2;
    const centerY = worldY + (comment.height || 0) / 2;

    const targetFrame = project.frames.find((f) => {
      const spanW = f.hasMobile ? f.width + (f.mobileWidth || 390) + 24 : f.width;
      const spanH = f.hasMobile ? Math.max(f.height, f.mobileHeight || 844) + 12 : f.height;
      return (
        centerX >= f.x &&
        centerX <= f.x + spanW &&
        centerY >= f.y &&
        centerY <= f.y + spanH
      );
    });

    const reassigned: CommentThread = targetFrame
      ? {
          ...comment,
          frameId: targetFrame.id,
          x: Math.round(worldX - targetFrame.x),
          y: Math.round(worldY - targetFrame.y),
        }
      : {
          ...comment,
          frameId: 'canvas',
          x: Math.round(worldX),
          y: Math.round(worldY),
        };

    handleUpdateComment(reassigned);
  };

  const focusComment = (comment: CommentThread) => {
    if (!project || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    if (comment.frameId === 'canvas') {
      setPan({
        x: rect.width / 2 - comment.x * zoom,
        y: rect.height / 2 - comment.y * zoom,
      });
      setSelectedFrameId(null);
      setActiveCommentId(comment.id);
      return;
    }
    const frame = project.frames.find((f) => f.id === comment.frameId);
    if (!frame) return;
    const targetWorldX = frame.x + comment.x;
    const targetWorldY = frame.y + comment.y;
    setPan({
      x: rect.width / 2 - targetWorldX * zoom,
      y: rect.height / 2 - targetWorldY * zoom,
    });
    setSelectedFrameId(frame.id);
    setActiveCommentId(comment.id);
    if (typeof comment.scrollY === 'number' || typeof comment.scrollX === 'number') {
      setScrollRequest({
        frameId: frame.id,
        viewport: comment.viewport || 'main',
        scrollX: comment.scrollX || 0,
        scrollY: comment.scrollY || 0,
        nonce: Date.now(),
      });
    }
  };

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore
    }
  };

  const toggleSeparateViews = () => {
    if (!project) return;
    const hasUnified = project.frames.some((f) => f.hasMobile);

    if (hasUnified || !viewsSeparated) {
      // Detach enclosed Mobile views into separate frames
      const nextFrames: WebFrame[] = [];
      for (const f of project.frames) {
        if (f.hasMobile) {
          const cleanTitle = f.title.replace(/\s*—\s*Desktop$/i, '');
          const desktopFrame: WebFrame = {
            ...f,
            title: `${cleanTitle} — Desktop`,
            hasMobile: false,
          };
          const mobileFrame: WebFrame = {
            id: `frame-${Math.random().toString(36).slice(2, 8)}`,
            title: `${cleanTitle} — Mobile`,
            url: f.url,
            x: f.x + f.width + 80,
            y: f.y,
            width: f.mobileWidth || VIEWPORT_PRESETS.mobile.width,
            height: f.mobileHeight || VIEWPORT_PRESETS.mobile.height,
            preset: 'mobile',
            useProxy: f.useProxy,
            hasMobile: false,
          };
          nextFrames.push(desktopFrame, mobileFrame);
        } else {
          nextFrames.push(f);
        }
      }
      setViewsSeparated(true);
      setProject({ ...project, frames: nextFrames });
      fetch(`/api/projects/${encodeURIComponent(project.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ frames: nextFrames }),
      }).catch(() => {});
      // Sync via WS
      project.frames.forEach((old) => sendWs({ type: 'frame:delete', frameId: old.id }));
      nextFrames.forEach((nf) => sendWs({ type: 'frame:add', frame: nf }));
    } else {
      // Merge Mobile frames back into their matching Desktop frame
      const remaining: WebFrame[] = [];
      const consumedIds = new Set<string>();
      for (let i = 0; i < project.frames.length; i++) {
        const f = project.frames[i];
        if (consumedIds.has(f.id)) continue;
        if (f.preset !== 'mobile') {
          const matchMobile = project.frames.find(
            (m) =>
              !consumedIds.has(m.id) &&
              m.id !== f.id &&
              m.preset === 'mobile' &&
              m.url === f.url,
          );
          if (matchMobile) {
            consumedIds.add(matchMobile.id);
            remaining.push({
              ...f,
              title: f.title.replace(/\s*—\s*Desktop$/i, ''),
              hasMobile: true,
              mobileWidth: matchMobile.width,
              mobileHeight: matchMobile.height,
            });
            continue;
          }
        }
        remaining.push(f);
      }
      setViewsSeparated(false);
      setProject({ ...project, frames: remaining });
      fetch(`/api/projects/${encodeURIComponent(project.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ frames: remaining }),
      }).catch(() => {});
      project.frames.forEach((old) => sendWs({ type: 'frame:delete', frameId: old.id }));
      remaining.forEach((nf) => sendWs({ type: 'frame:add', frame: nf }));
    }
  };

  const fitToScreen = () => {
    if (!project || project.frames.length === 0 || !canvasRef.current) {
      setPan({ x: 40, y: 40 });
      setZoom(0.75);
      return;
    }
    const rect = canvasRef.current.getBoundingClientRect();
    const getFrameSpan = (f: WebFrame) =>
      f.hasMobile ? f.width + (f.mobileWidth || 390) + 24 : f.width;
    const getFrameTotalH = (f: WebFrame) =>
      f.hasMobile ? Math.max(f.height, f.mobileHeight || 844) + 12 : f.height;
    const minX = Math.min(...project.frames.map((f) => f.x));
    const minY = Math.min(...project.frames.map((f) => f.y - 40));
    const maxX = Math.max(...project.frames.map((f) => f.x + getFrameSpan(f)));
    const maxY = Math.max(...project.frames.map((f) => f.y + getFrameTotalH(f)));

    const contentW = Math.max(1, maxX - minX);
    const contentH = Math.max(1, maxY - minY);
    const padding = 60;
    const nextZoom = Math.min(
      1.2,
      Math.max(
        0.15,
        Math.min(
          (rect.width - padding * 2) / contentW,
          (rect.height - padding * 2) / contentH,
        ),
      ),
    );
    setZoom(nextZoom);
    setPan({
      x: (rect.width - contentW * nextZoom) / 2 - minX * nextZoom,
      y: (rect.height - contentH * nextZoom) / 2 - minY * nextZoom,
    });
  };

  const handleOpenContextMenu = (
    pos: { clientX: number; clientY: number },
    frameId: string,
    localPos?: {
      x: number;
      y: number;
      viewport?: 'main' | 'mobile';
      scrollX?: number;
      scrollY?: number;
    },
  ) => {
    setSelectedFrameId(frameId);
    setContextMenu({ frameId, x: pos.clientX, y: pos.clientY, localPos });
  };

  const contextMenuFrame = contextMenu
    ? project?.frames.find((f) => f.id === contextMenu.frameId) || null
    : null;

  const mentionNotifications = useMemo(() => {
    if (!project) return [];
    return project.comments.filter(
      (c) => !c.resolved && commentMentionsUser(c, userName),
    );
  }, [project, userName]);

  const unreadMentionsCount = useMemo(
    () => mentionNotifications.filter((c) => !seenMentionIds.includes(c.id)).length,
    [mentionNotifications, seenMentionIds],
  );

  const markMentionsAsSeen = (ids: string[]) => {
    const merged = Array.from(new Set([...seenMentionIds, ...ids]));
    setSeenMentionIds(merged);
    try {
      localStorage.setItem('webcanvas_seen_mentions', JSON.stringify(merged));
    } catch {
      // ignore
    }
  };

  const handleToggleEmailPref = async (
    key: 'allComments' | 'mentionsOnly',
    value: boolean,
  ) => {
    if (!authUser) return;
    const nextPrefs = {
      allComments: authUser.emailPrefs?.allComments ?? true,
      mentionsOnly: authUser.emailPrefs?.mentionsOnly ?? true,
      [key]: value,
    };
    setAuthUser({ ...authUser, emailPrefs: nextPrefs });
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        credentials: 'include',
        body: JSON.stringify({ emailPrefs: nextPrefs }),
      });
      if (res.ok) {
        const data = (await res.json()) as { user?: UserProfile };
        if (data.user) setAuthUser(data.user);
      }
    } catch {
      // ignore
    }
  };

  const mentionSuggestions = useMemo(() => {
    const names = new Set<string>();
    if (userName) names.add(userName);
    Object.values(cursors).forEach((c) => {
      if (c.name) names.add(c.name);
    });
    project?.comments.forEach((c) => {
      if (c.author && c.author !== 'Sistema') names.add(c.author);
      c.replies.forEach((r) => {
        if (r.author) names.add(r.author);
      });
    });
    return Array.from(names).sort();
  }, [userName, cursors, project?.comments]);

  return (
    <div className="flex flex-col w-screen h-screen bg-[#1e1e1e] text-white overflow-hidden">
      {/* Top Figma-style Header (responsive wrap aligned left, no squishing) */}
      <header className="min-h-12 bg-[#252525] border-b border-white/10 px-3 py-1.5 flex flex-wrap items-center justify-start gap-2.5 shrink-0 z-30">
        {/* Brand */}
        <div className="flex items-center gap-2 font-semibold text-sm text-white shrink-0 whitespace-nowrap">
          <div className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4 text-white" />
          </div>
          <span className="hidden sm:inline">WebCanvas</span>
        </div>

        <div className="h-4 w-px bg-white/10 shrink-0 hidden sm:block" />

        {/* Project Name & ID (never squished) */}
        <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
          <input
            type="text"
            value={project?.name || ''}
            onChange={(e) => {
              const name = e.target.value;
              setProject((p) => (p ? { ...p, name } : p));
              setProjectsList((prev) =>
                prev.map((p) => (p.id === projectId ? { ...p, name } : p)),
              );
              sendWs({ type: 'project:rename', name });
            }}
            onBlur={(e) => {
              const trimmed = e.target.value.trim();
              if (trimmed) {
                handleRenameProject(projectId, trimmed);
              }
            }}
            className="w-28 sm:w-36 bg-transparent hover:bg-white/5 focus:bg-black/40 border border-transparent focus:border-blue-500 rounded px-2 py-1 text-xs font-medium text-white focus:outline-none shrink-0"
          />
          <span className="px-2 py-0.5 rounded bg-white/10 text-[11px] font-mono text-zinc-300 shrink-0 whitespace-nowrap">
            ID: {projectId}
          </span>
        </div>

        {/* Join / New Project */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (joinIdInput.trim()) {
              switchProject(joinIdInput);
              setJoinIdInput('');
            }
          }}
          className="flex items-center gap-1 shrink-0"
        >
          <input
            type="text"
            value={joinIdInput}
            onChange={(e) => setJoinIdInput(e.target.value)}
            placeholder="Ir a ID..."
            className="w-24 bg-black/30 border border-white/10 rounded-md px-2 py-1 text-[11px] text-zinc-200 focus:outline-none focus:border-blue-500 shrink-0"
          />
        </form>

        <button
          type="button"
          onClick={handleCreateNewProject}
          title="Crear nuevo proyecto con ID único"
          className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-200 shrink-0 whitespace-nowrap cursor-pointer"
        >
          <FolderPlus className="w-3.5 h-3.5 shrink-0" />
          <span>Nuevo</span>
        </button>

        {/* Add Web Page & Separate/Join Views */}
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white shadow-sm cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span>Agregar Web</span>
        </button>

        <button
          type="button"
          onClick={toggleSeparateViews}
          title={
            viewsSeparated
              ? 'Juntar versiones Desktop y Mobile lado a lado'
              : 'Separar versiones Desktop y Mobile en el canvas'
          }
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
            viewsSeparated
              ? 'bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/25'
              : 'bg-white/5 border-white/10 text-zinc-200 hover:bg-white/10'
          }`}
        >
          {viewsSeparated ? (
            <>
              <FoldHorizontal className="w-3.5 h-3.5 shrink-0" />
              <span>Juntar vistas</span>
            </>
          ) : (
            <>
              <UnfoldHorizontal className="w-3.5 h-3.5 shrink-0" />
              <span>Separar vistas</span>
            </>
          )}
        </button>

        {/* Collaborator profile / Login button */}
        <button
          type="button"
          onClick={() => setShowIdentityModal(true)}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-black/25 hover:bg-black/40 border border-white/10 text-xs shrink-0 whitespace-nowrap cursor-pointer"
          title={
            authUser
              ? `Conectado como ${authUser.email}`
              : 'Iniciar sesión para guardar tus proyectos en la nube'
          }
        >
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: userColor }}
          />
          <span className="text-zinc-200 max-w-[110px] truncate">
            {authUser ? userName : 'Iniciar sesión'}
          </span>
        </button>

        {/* Notifications Bell (Unread Mentions) */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setShowNotifications((v) => !v)}
            className="relative flex items-center justify-center p-1.5 rounded-md bg-black/25 hover:bg-black/40 border border-white/10 text-zinc-300 hover:text-white cursor-pointer"
            title="Notificaciones de menciones"
          >
            <Bell className="w-3.5 h-3.5" />
            {unreadMentionsCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-blue-600 text-[10px] font-bold text-white flex items-center justify-center">
                {unreadMentionsCount}
              </span>
            )}
          </button>

          {showNotifications && (
            <div className="absolute right-0 top-9 w-72 bg-[#252525] border border-white/15 rounded-xl shadow-2xl p-2 z-50">
              <div className="flex items-center justify-between px-2 py-1.5 border-b border-white/10 mb-1">
                <span className="text-xs font-semibold text-white">
                  Menciones para ti ({mentionNotifications.length})
                </span>
                {unreadMentionsCount > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      markMentionsAsSeen(mentionNotifications.map((c) => c.id))
                    }
                    className="text-[10px] text-blue-400 hover:underline cursor-pointer"
                  >
                    Marcar leídas
                  </button>
                )}
              </div>
              {mentionNotifications.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-4 px-2">
                  No tienes menciones pendientes con @{userName}.
                </p>
              ) : (
                <div className="max-h-60 overflow-y-auto space-y-1">
                  {mentionNotifications.map((c) => {
                    const isUnread = !seenMentionIds.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          markMentionsAsSeen([c.id]);
                          focusComment(c);
                          setShowNotifications(false);
                        }}
                        className={`w-full text-left p-2 rounded-lg text-xs transition-colors cursor-pointer ${
                          isUnread
                            ? 'bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/40'
                            : 'hover:bg-white/5'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <span className="font-semibold text-white truncate">
                            {c.author}
                          </span>
                          {isUnread && (
                            <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                          )}
                        </div>
                        <p className="text-zinc-300 line-clamp-2">{c.text}</p>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Quick Email Notification Toggles */}
              <div className="mt-2 pt-2 border-t border-white/10 px-1 space-y-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Correos automáticos
                </div>
                {authUser ? (
                  <>
                    <label className="flex items-center justify-between gap-2 text-[11px] text-zinc-300 cursor-pointer">
                      <span>Todos los comentarios</span>
                      <input
                        type="checkbox"
                        checked={authUser.emailPrefs?.allComments ?? true}
                        onChange={(e) =>
                          handleToggleEmailPref('allComments', e.target.checked)
                        }
                        className="rounded border-white/20 bg-black/40 text-blue-500 cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 text-[11px] text-zinc-300 cursor-pointer">
                      <span>Solo si me mencionan (@)</span>
                      <input
                        type="checkbox"
                        checked={authUser.emailPrefs?.mentionsOnly ?? true}
                        onChange={(e) =>
                          handleToggleEmailPref('mentionsOnly', e.target.checked)
                        }
                        className="rounded border-white/20 bg-black/40 text-blue-500 cursor-pointer"
                      />
                    </label>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setShowNotifications(false);
                      setShowIdentityModal(true);
                    }}
                    className="text-[11px] text-blue-400 hover:underline cursor-pointer"
                  >
                    Inicia sesión para configurar tus correos
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Presence count */}
        <div
          className="flex items-center gap-1 px-2 py-1 rounded-md bg-white/5 text-xs text-zinc-300 shrink-0 whitespace-nowrap"
          title="Personas conectadas en este proyecto"
        >
          <Users className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>{presenceCount}</span>
        </div>

        {/* Share */}
        <button
          type="button"
          onClick={() => setShowShareModal(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white cursor-pointer whitespace-nowrap shrink-0"
        >
          {copiedLink ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>¡Copiado!</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 shrink-0" />
              <span>Compartir</span>
            </>
          )}
        </button>

        {/* Zoom controls */}
        <div className="flex items-center gap-1 bg-black/30 border border-white/10 rounded-lg px-1.5 py-0.5 text-xs shrink-0 whitespace-nowrap">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.15, z - 0.1))}
            className="p-1 text-zinc-400 hover:text-white cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="w-11 text-center font-mono text-[11px]">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.5, z + 0.1))}
            className="p-1 text-zinc-400 hover:text-white cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={fitToScreen}
            title="Ajustar todo en pantalla (Fit to Screen)"
            className="p-1 text-zinc-400 hover:text-white cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Main Workspace: Left Frames Sidebar + Infinite Canvas + Right Comment Sidebar */}
      <div className="flex flex-1 min-h-0 relative">
        {leftSidebarOpen && (
          <FrameSidebar
            frames={project?.frames || []}
            comments={project?.comments || []}
            selectedFrameId={selectedFrameId}
            currentProjectId={projectId}
            projectsList={projectsList}
            onFocusFrame={focusFrame}
            onContextMenuFrame={handleOpenContextMenu}
            onDuplicateFrame={handleDuplicateFrame}
            onDeleteFrame={handleDeleteFrame}
            onOpenAddModal={() => setShowAddModal(true)}
            onSwitchProject={switchProject}
            onCreateNewProject={handleCreateNewProject}
            onRenameProject={handleRenameProject}
            onDeleteProject={handleDeleteProject}
            onRefreshProjects={fetchProjects}
            onCollapse={() => setLeftSidebarOpen(false)}
          />
        )}
        <div
          ref={canvasRef}
          onWheel={handleWheel}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          className={`flex-1 relative overflow-hidden canvas-dots ${
            effectiveTool === 'hand'
              ? 'cursor-grab active:cursor-grabbing'
              : effectiveTool === 'comment'
                ? 'cursor-crosshair'
                : 'cursor-default'
          }`}
          style={{
            backgroundPosition: `${pan.x}px ${pan.y}px`,
            backgroundSize: `${24 * zoom}px ${24 * zoom}px`,
          }}
        >
          {/* Transformed World Layer */}
          <div
            className="origin-top-left absolute top-0 left-0"
            style={{
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
            }}
          >
            {project?.frames.map((frame) => (
              <WebFrameCard
                key={frame.id}
                frame={frame}
                comments={project.comments.filter((c) => c.frameId === frame.id)}
                tool={effectiveTool}
                zoom={zoom}
                isSelected={selectedFrameId === frame.id}
                activeCommentId={activeCommentId}
                mentionSuggestions={mentionSuggestions}
                draftPin={draftPin}
                reloadToken={reloadTokens[frame.id] || 0}
                scrollRequest={scrollRequest}
                onSelectFrame={setSelectedFrameId}
                onContextMenuFrame={handleOpenContextMenu}
                onZoomAtPoint={zoomAtPoint}
                onUpdateFrame={handleUpdateFrame}
                onDuplicateFrame={handleDuplicateFrame}
                onDeleteFrame={handleDeleteFrame}
                onSelectComment={setActiveCommentId}
                onCreateDraftPin={(frameId, x, y, width, height, viewport, scrollX, scrollY) => {
                  setActiveCommentId(null);
                  setDraftPin({ frameId, x, y, width, height, viewport, scrollX, scrollY });
                }}
                onSubmitDraftComment={handleSubmitDraftComment}
                onCancelDraft={() => setDraftPin(null)}
                onReplyComment={handleReplyComment}
                onToggleResolveComment={handleToggleResolve}
                onUpdateComment={handleUpdateComment}
                onReassignComment={handleReassignComment}
              />
            ))}

            {/* Free-floating Canvas Comments */}
            <CanvasCommentLayer
              comments={(project?.comments || []).filter((c) => c.frameId === 'canvas')}
              zoom={zoom}
              activeCommentId={activeCommentId}
              mentionSuggestions={mentionSuggestions}
              draftPin={draftPin}
              canvasDragBox={canvasDragBox}
              onSelectComment={setActiveCommentId}
              onUpdateComment={handleUpdateComment}
              onReassignComment={handleReassignComment}
              onSubmitDraftComment={handleSubmitDraftComment}
              onCancelDraft={() => setDraftPin(null)}
              onReplyComment={handleReplyComment}
              onToggleResolveComment={handleToggleResolve}
            />

            {/* Collaborator Live Cursors */}
            {Object.values(cursors).map((c) => (
              <div
                key={c.clientId}
                className="pointer-events-none absolute z-50 transition-transform duration-75"
                style={{
                  left: c.x,
                  top: c.y,
                  transform: `scale(${1 / zoom})`,
                  transformOrigin: 'top left',
                }}
              >
                <MousePointer
                  className="w-4 h-4 drop-shadow"
                  style={{ color: c.color, fill: c.color }}
                />
                <span
                  className="ml-3 -mt-1 inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold text-white shadow"
                  style={{ backgroundColor: c.color }}
                >
                  {c.name}
                </span>
              </div>
            ))}
          </div>

          {/* Empty state */}
          {project && project.frames.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="bg-[#252525]/90 border border-white/10 rounded-2xl p-6 text-center max-w-sm pointer-events-auto">
                <Globe className="w-8 h-8 text-blue-400 mx-auto mb-2" />
                <h3 className="text-sm font-semibold mb-1">Canvas vacío</h3>
                <p className="text-xs text-zinc-400 mb-4">
                  Agrega una página web para empezar a navegar y dejar comentarios.
                </p>
                <button
                  type="button"
                  onClick={() => setShowAddModal(true)}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
                >
                  + Agregar primera web
                </button>
              </div>
            </div>
          )}

          {/* Floating reopen buttons when sidebars are collapsed */}
          {!leftSidebarOpen && (
            <button
              type="button"
              onClick={() => setLeftSidebarOpen(true)}
              title="Expandir panel de Pages y Proyectos"
              className="hidden lg:flex absolute top-3 left-3 z-30 items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#252525]/95 border border-white/15 text-xs text-zinc-200 hover:text-white hover:bg-[#333] shadow-lg cursor-pointer"
            >
              <PanelLeftOpen className="w-3.5 h-3.5 text-blue-400" />
              <span>Pages</span>
            </button>
          )}
          {!rightSidebarOpen && (
            <button
              type="button"
              onClick={() => setRightSidebarOpen(true)}
              title="Expandir panel de Comentarios"
              className="flex absolute top-3 right-3 z-30 items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#252525]/95 border border-white/15 text-xs text-zinc-200 hover:text-white hover:bg-[#333] shadow-lg cursor-pointer"
            >
              <PanelRightOpen className="w-3.5 h-3.5 text-blue-400" />
              <span>Comentarios ({project?.comments.length || 0})</span>
            </button>
          )}

          {/* Figma-style Floating Bottom Toolbar */}
          <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 p-1.5 rounded-2xl bg-[#252525]/95 border border-white/15 shadow-2xl backdrop-blur-md">
            <ToolButton
              active={effectiveTool === 'select'}
              onClick={() => setTool('select')}
              label="Mover / Seleccionar (V)"
              icon={<MousePointer className="w-4 h-4" />}
            />
            <ToolButton
              active={effectiveTool === 'hand'}
              onClick={() => setTool('hand')}
              label="Mano / Mover canvas (H o Espacio)"
              icon={<Hand className="w-4 h-4" />}
            />
            <ToolButton
              active={effectiveTool === 'comment'}
              onClick={() => setTool('comment')}
              label="Comentar en web (C)"
              icon={<MessageSquare className="w-4 h-4" />}
            />
            <div className="w-px h-5 bg-white/10 mx-1" />
            <ToolButton
              active={effectiveTool === 'interact'}
              onClick={() => setTool('interact')}
              label="Interactuar con la web (I)"
              icon={<MousePointerClick className="w-4 h-4" />}
              text="Interactuar"
            />
          </div>
        </div>

        {/* Right Sidebar: Comments */}
        {rightSidebarOpen && (
          <CommentSidebar
            comments={project?.comments || []}
            frames={project?.frames || []}
            activeCommentId={activeCommentId}
            currentUserName={userName}
            onSelectComment={focusComment}
            onToggleResolve={handleToggleResolve}
            onDeleteComment={handleDeleteComment}
            onCollapse={() => setRightSidebarOpen(false)}
          />
        )}
      </div>

      {showAddModal && (
        <AddFrameModal onClose={() => setShowAddModal(false)} onAdd={handleAddFrame} />
      )}

      {contextMenu && contextMenuFrame && (
        <PageContextMenu
          frame={contextMenuFrame}
          x={contextMenu.x}
          y={contextMenu.y}
          onClose={() => setContextMenu(null)}
          onInteract={() => {
            setSelectedFrameId(contextMenuFrame.id);
            setTool('interact');
          }}
          onComment={() => {
            setSelectedFrameId(contextMenuFrame.id);
            if (contextMenu.localPos) {
              setActiveCommentId(null);
              setDraftPin({
                frameId: contextMenuFrame.id,
                x: contextMenu.localPos.x,
                y: contextMenu.localPos.y,
                viewport: contextMenu.localPos.viewport,
                scrollX: contextMenu.localPos.scrollX,
                scrollY: contextMenu.localPos.scrollY,
              });
            } else {
              setTool('comment');
            }
          }}
          onReload={() =>
            setReloadTokens((prev) => ({
              ...prev,
              [contextMenuFrame.id]: (prev[contextMenuFrame.id] || 0) + 1,
            }))
          }
          onToggleMobile={() =>
            handleUpdateFrame({
              ...contextMenuFrame,
              hasMobile: !contextMenuFrame.hasMobile,
              mobileWidth: contextMenuFrame.mobileWidth || 390,
              mobileHeight: contextMenuFrame.mobileHeight || 844,
            })
          }
          onToggleProxy={() =>
            handleUpdateFrame({
              ...contextMenuFrame,
              useProxy: !contextMenuFrame.useProxy,
            })
          }
          onDuplicate={() =>
            handleDuplicateFrame(
              contextMenuFrame,
              contextMenuFrame.preset === 'custom' ? 'desktop' : contextMenuFrame.preset,
            )
          }
          onDelete={() => {
            handleDeleteFrame(contextMenuFrame.id);
            setSelectedFrameId(null);
          }}
        />
      )}
      {showShareModal && project && (
        <ShareModal
          projectId={project.id}
          projectName={project.name}
          invitedEmails={project.invitedEmails || []}
          onInviteEmail={async (email) => {
            const res = await fetch(`/api/projects/${encodeURIComponent(project.id)}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json', ...authHeaders() },
              credentials: 'include',
              body: JSON.stringify({ inviteEmail: email }),
            });
            if (res.ok) {
              const updated = (await res.json()) as ProjectData;
              setProject(updated);
            }
          }}
          onClose={() => setShowShareModal(false)}
        />
      )}

      {showIdentityModal && (
        <AuthModal
          currentUser={authUser}
          initialName={userName}
          initialColor={userColor}
          onAuthSuccess={(user, token) => {
            if (token) {
              localStorage.setItem('webcanvas_token', token);
            }
            setAuthUser(user);
            setUserName(user.name);
            setUserColor(user.color);
            identity.configured = true;
            localStorage.setItem(
              'webcanvas_identity',
              JSON.stringify({
                clientId: identity.clientId,
                name: user.name,
                color: user.color,
                configured: true,
              }),
            );
            setShowIdentityModal(false);
            // Re-fetch current project & user's projects list
            fetch(`/api/projects/${encodeURIComponent(projectId)}`, {
              headers: token ? { Authorization: `Bearer ${token}` } : authHeaders(),
              credentials: 'include',
            })
              .then((r) => (r.ok ? r.json() : null))
              .then((data: ProjectData | null) => {
                if (data) setProject(data);
              })
              .catch(() => {});
            fetchProjects();
          }}
          onLogout={async () => {
            await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(
              () => {},
            );
            localStorage.removeItem('webcanvas_token');
            setAuthUser(null);
            setShowIdentityModal(false);
            fetchProjects();
          }}
          onDeleteAccount={async () => {
            const res = await fetch('/api/auth/account', {
              method: 'DELETE',
              headers: authHeaders(),
              credentials: 'include',
            });
            if (!res.ok) throw new Error('Delete failed');
            localStorage.removeItem('webcanvas_token');
            setAuthUser(null);
            setShowIdentityModal(false);
            fetchProjects();
          }}
          onContinueAsGuest={(newName, newColor) => {
            setUserName(newName);
            setUserColor(newColor);
            identity.configured = true;
            localStorage.setItem(
              'webcanvas_identity',
              JSON.stringify({
                clientId: identity.clientId,
                name: newName,
                color: newColor,
                configured: true,
              }),
            );
            setShowIdentityModal(false);
          }}
          onClose={() => setShowIdentityModal(false)}
        />
      )}
    </div>
  );
}

interface ToolButtonProps {
  active: boolean;
  onClick: () => void;
  label: string;
  icon: React.ReactNode;
  text?: string;
}

const ToolButton: React.FC<ToolButtonProps> = ({ active, onClick, label, icon, text }) => (
  <button
    type="button"
    onClick={onClick}
    title={label}
    className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
      active
        ? 'bg-blue-600 text-white shadow'
        : 'text-zinc-300 hover:bg-white/10 hover:text-white'
    }`}
  >
    {icon}
    {text && <span>{text}</span>}
  </button>
);
