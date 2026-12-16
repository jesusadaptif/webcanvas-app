import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Check,
  Copy,
  Eye,
  EyeOff,
  FolderPlus,
  Globe,
  Hand,
  Layers,
  MessageSquare,
  MousePointer,
  Plus,
  Users,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
  Maximize2,
  PanelLeftOpen,
  PanelRightOpen,
} from 'lucide-react';
import { AddFrameModal } from './components/AddFrameModal';
import { CanvasCommentLayer } from './components/CanvasCommentLayer';
import { CommentSidebar, commentMentionsUser } from './components/CommentSidebar';
import { FrameSidebar } from './components/FrameSidebar';
import { PageContextMenu } from './components/PageContextMenu';
import { WebFrameCard } from './components/WebFrameCard';
import { WelcomeIdentityModal } from './components/WelcomeIdentityModal';
import {
  VIEWPORT_PRESETS,
  getAuthorInitials,
  type CanvasTool,
  type CommentTag,
  type CommentThread,
  type CursorPresence,
  type ProjectData,
  type ProjectSummary,
  type ViewportPreset,
  type WebFrame,
  type WebFrameGroup,
} from './types';

const COLORS = ['#3b82f6', '#ec4899', '#10b981', '#f59e0b', '#8b5cf6', '#06b6d4'];

function playNotificationChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.23);
  } catch {
    // ignore audio restrictions
  }
}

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
  const [userName, setUserName] = useState(identity.name);
  const [userColor, setUserColor] = useState(identity.color);
  const [showIdentityModal, setShowIdentityModal] = useState(!identity.configured);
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
  const [canvasCommentsMode, setCanvasCommentsMode] = useState<'all' | 'open' | 'hidden'>('all');
  const [spacePressed, setSpacePressed] = useState(false);
  const [selectedFrameIds, setSelectedFrameIds] = useState<string[]>([]);
  const [groupContextMenu, setGroupContextMenu] = useState<{
    groupId: string;
    x: number;
    y: number;
  } | null>(null);
  const [isGridArranged, setIsGridArranged] = useState(false);
  const prevGridLayoutRef = useRef<Record<string, { x: number; y: number }> | null>(null);
  const selectedFrameId = selectedFrameIds[selectedFrameIds.length - 1] || null;
  const setSelectedFrameId = useCallback(
    (id: string | null) => setSelectedFrameIds(id ? [id] : []),
    [],
  );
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
  const [activePeers, setActivePeers] = useState<
    Array<{ clientId: string; name: string; color: string }>
  >([]);
  const [followingPeerId, setFollowingPeerId] = useState<string | null>(null);
  const [showPeersDropdown, setShowPeersDropdown] = useState(false);
  const [cursors, setCursors] = useState<Record<string, CursorPresence>>({});
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('webcanvas_sound_enabled') === '1';
    } catch {
      return false;
    }
  });
  const [liveToasts, setLiveToasts] = useState<
    Array<{
      id: string;
      author: string;
      color: string;
      text: string;
      isMention: boolean;
      comment: CommentThread;
    }>
  >([]);
  const [joinIdInput, setJoinIdInput] = useState('');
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
  const [selectDragBox, setSelectDragBox] = useState<{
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
  const groupShortcutRef = useRef<{
    groupSelected: () => void;
    ungroupSelected: () => void;
  } | null>(null);
  const latestCursorRef = useRef<{ x: number; y: number } | null>(null);
  const latestViewportRef = useRef<{ viewX: number; viewY: number; zoom: number } | null>(null);
  const peerViewportsRef = useRef<Record<string, { viewX: number; viewY: number; zoom: number }>>({});
  const followingPeerIdRef = useRef<string | null>(null);
  followingPeerIdRef.current = followingPeerId;
  const activePeersCountRef = useRef<number>(1);
  activePeersCountRef.current = presenceCount;
  const projectUpdatedAtRef = useRef<string | undefined>(undefined);
  const knownCommentStateRef = useRef<Map<string, number>>(new Map());
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const userNameRef = useRef(userName);
  userNameRef.current = userName;
  const headerRef = useRef<HTMLElement>(null);
  const headerLeftRef = useRef<HTMLDivElement>(null);
  const headerRightRef = useRef<HTMLDivElement>(null);
  const [headerScale, setHeaderScale] = useState(1);
  const isPanningRef = useRef(false);
  const panStartRef = useRef({ x: 0, y: 0, origX: 0, origY: 0 });
  const undoStackRef = useRef<{ frames: WebFrame[]; comments: CommentThread[] }[]>([]);
  const redoStackRef = useRef<{ frames: WebFrame[]; comments: CommentThread[] }[]>([]);
  const lastDragSnapshotRef = useRef<number>(0);

  const fetchProjects = useCallback(() => {
    fetch('/api/projects')
      .then((r) => (r.ok ? r.json() : []))
      .then((list: ProjectSummary[]) => {
        if (Array.isArray(list)) setProjectsList(list);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects, projectId]);

  // Proportionally scale the top bar when viewport width is smaller than its natural width
  useEffect(() => {
    const updateHeaderScale = () => {
      const header = headerRef.current;
      const leftEl = headerLeftRef.current;
      const rightEl = headerRightRef.current;
      if (!header || !leftEl || !rightEl) return;
      const availW = header.clientWidth - 16; // px-2 = 8px each side
      const naturalW = leftEl.scrollWidth + rightEl.scrollWidth + 16;
      if (availW > 0 && naturalW > availW) {
        setHeaderScale(Math.max(0.4, availW / naturalW));
      } else {
        setHeaderScale(1);
      }
    };

    updateHeaderScale();
    const ro = new ResizeObserver(updateHeaderScale);
    if (headerRef.current) ro.observe(headerRef.current);
    if (headerLeftRef.current) ro.observe(headerLeftRef.current);
    if (headerRightRef.current) ro.observe(headerRightRef.current);
    window.addEventListener('resize', updateHeaderScale);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateHeaderScale);
    };
  }, [project?.name, projectId, userName, copiedLink]);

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
        headers: { 'Content-Type': 'application/json' },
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

  const persistAtomicOp = useCallback(
    (targetId: string, payload: Record<string, unknown>) => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) return;
      fetch(`/api/projects/${encodeURIComponent(targetId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
        .then(async (r) => {
          if (!r.ok) return;
          const updated = (await r.json()) as ProjectData;
          if (updated?.updatedAt) {
            projectUpdatedAtRef.current = updated.updatedAt;
          }
        })
        .catch(() => {});
    },
    [],
  );

  const persistViaHttp = useCallback((nextProject: ProjectData) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) return;
    fetch(`/api/projects/${encodeURIComponent(nextProject.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: nextProject.name,
        frames: nextProject.frames,
        groups: nextProject.groups || [],
        comments: nextProject.comments,
      }),
    }).catch(() => {});
  }, []);

  const pushUndoSnapshot = useCallback((proj: ProjectData | null) => {
    if (!proj) return;
    redoStackRef.current = [];
    undoStackRef.current = [
      ...undoStackRef.current.slice(-29),
      {
        frames: proj.frames.map((f) => ({ ...f })),
        comments: proj.comments.map((c) => ({ ...c, replies: [...c.replies] })),
      },
    ];
  }, []);

  const applySnapshot = useCallback(
    (snapshot: { frames: WebFrame[]; comments: CommentThread[] }) => {
      if (!project) return;
      const restored: ProjectData = {
        ...project,
        frames: snapshot.frames,
        comments: snapshot.comments,
      };
      setProject(restored);
      setSelectedFrameId(null);
      setActiveCommentId(null);

      fetch(`/api/projects/${encodeURIComponent(project.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          frames: snapshot.frames,
          comments: snapshot.comments,
        }),
      }).catch(() => {});

      project.frames.forEach((f) => sendWs({ type: 'frame:delete', frameId: f.id }));
      snapshot.frames.forEach((f) => sendWs({ type: 'frame:add', frame: f }));
      snapshot.comments.forEach((c) => sendWs({ type: 'comment:add', comment: c }));
    },
    [project, sendWs],
  );

  const handleUndo = useCallback(() => {
    if (!project || undoStackRef.current.length === 0) return;
    const prevSnapshot = undoStackRef.current[undoStackRef.current.length - 1];
    undoStackRef.current = undoStackRef.current.slice(0, -1);
    redoStackRef.current = [
      ...redoStackRef.current.slice(-29),
      {
        frames: project.frames.map((f) => ({ ...f })),
        comments: project.comments.map((c) => ({ ...c, replies: [...c.replies] })),
      },
    ];
    applySnapshot(prevSnapshot);
  }, [project, applySnapshot]);

  const handleRedo = useCallback(() => {
    if (!project || redoStackRef.current.length === 0) return;
    const nextSnapshot = redoStackRef.current[redoStackRef.current.length - 1];
    redoStackRef.current = redoStackRef.current.slice(0, -1);
    undoStackRef.current = [
      ...undoStackRef.current.slice(-29),
      {
        frames: project.frames.map((f) => ({ ...f })),
        comments: project.comments.map((c) => ({ ...c, replies: [...c.replies] })),
      },
    ];
    applySnapshot(nextSnapshot);
  }, [project, applySnapshot]);

  const effectiveTool: CanvasTool = spacePressed ? 'hand' : tool;

  useEffect(() => {
    projectUpdatedAtRef.current = project?.updatedAt;
    if (!project) return;
    const prevMap = knownCommentStateRef.current;
    const nextMap = new Map<string, number>();

    if (prevMap.size > 0) {
      const newAlerts: Array<{
        id: string;
        author: string;
        color: string;
        text: string;
        isMention: boolean;
        comment: CommentThread;
      }> = [];

      for (const c of project.comments) {
        nextMap.set(c.id, c.replies.length);
        const prevReplies = prevMap.get(c.id);
        if (prevReplies === undefined) {
          if (c.author !== userNameRef.current && c.author !== 'Sistema') {
            newAlerts.push({
              id: `${c.id}-${Date.now()}`,
              author: c.author,
              color: c.color,
              text: c.text,
              isMention: commentMentionsUser(c, userNameRef.current),
              comment: c,
            });
          }
        } else if (c.replies.length > prevReplies) {
          const latestReply = c.replies[c.replies.length - 1];
          if (latestReply && latestReply.author !== userNameRef.current) {
            newAlerts.push({
              id: `${latestReply.id}-${Date.now()}`,
              author: latestReply.author,
              color: latestReply.color,
              text: latestReply.text,
              isMention: commentMentionsUser(c, userNameRef.current),
              comment: c,
            });
          }
        }
      }

      if (newAlerts.length > 0) {
        setLiveToasts((prev) => [...prev.slice(-2), ...newAlerts.slice(0, 2)]);
        if (soundEnabledRef.current) {
          playNotificationChime();
        }
        for (const alert of newAlerts.slice(0, 2)) {
          window.setTimeout(() => {
            setLiveToasts((prev) => prev.filter((t) => t.id !== alert.id));
          }, 6000);
        }
      }
    } else {
      for (const c of project.comments) {
        nextMap.set(c.id, c.replies.length);
      }
    }

    knownCommentStateRef.current = nextMap;
  }, [project]);

  const applyFollowViewport = useCallback(
    (peerId: string, vp: { viewX: number; viewY: number; zoom: number }) => {
      if (followingPeerIdRef.current !== peerId) return;
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      setZoom(vp.zoom);
      setPan({
        x: Math.round(rect.width / 2 - vp.viewX * vp.zoom),
        y: Math.round(rect.height / 2 - vp.viewY * vp.zoom),
      });
    },
    [],
  );

  const toggleFollowPeer = useCallback(
    (peerId: string) => {
      if (peerId === identity.clientId) return;
      setFollowingPeerId((prev) => {
        if (prev === peerId) return null;
        const known = peerViewportsRef.current[peerId];
        if (known) {
          followingPeerIdRef.current = peerId;
          applyFollowViewport(peerId, known);
        }
        return peerId;
      });
      setShowPeersDropdown(false);
    },
    [identity.clientId, applyFollowViewport],
  );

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
      if (isWsOpen) {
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
            clientId: identity.clientId,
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
  }, [pan, zoom, userColor, followingPeerId, sendWs, projectId, identity.clientId]);

  // Connect WebSocket for current projectId (with fast Redis/HTTP sync fallback for serverless Vercel)
  useEffect(() => {
    setProject(null);
    setCursors({});
    setActivePeers([]);
    knownCommentStateRef.current = new Map();
    setSelectedFrameId(null);
    setActiveCommentId(null);
    setDraftPin(null);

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
    )}&clientId=${encodeURIComponent(identity.clientId)}&name=${encodeURIComponent(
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
          clientId: identity.clientId,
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
            setPresenceCount(sync.peers.length || 1);
            setActivePeers(
              sync.peers.map((p) => ({
                clientId: p.clientId,
                name: p.name,
                color: p.color,
              })),
            );
            const nextCursors: Record<string, CursorPresence> = {};
            for (const p of sync.peers) {
              if (p.clientId !== identity.clientId) {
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
            setProject((prev) => {
              if (!prev) return sync.project!;
              if (prev.updatedAt === sync.project!.updatedAt) return prev;
              return sync.project!;
            });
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
            setPresenceCount(msg.count);
            if (Array.isArray(msg.peers)) {
              setActivePeers(msg.peers);
            }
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
  }, [projectId, identity.clientId]);

  const handleCancelDraft = useCallback(() => {
    setDraftPin(null);
    setTool('select');
  }, []);

  const selectTool = useCallback((nextTool: CanvasTool) => {
    setTool(nextTool);
    if (nextTool !== 'comment') {
      setDraftPin(null);
      setActiveCommentId(null);
    }
  }, []);

  // Keyboard shortcuts (V, H, C, I, Space, Delete/Backspace, Ctrl+Z)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDraftPin(null);
        setActiveCommentId(null);
        setContextMenu(null);
        setGroupContextMenu(null);
        setTool('select');
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        if (e.shiftKey) {
          groupShortcutRef.current?.ungroupSelected();
        } else {
          groupShortcutRef.current?.groupSelected();
        }
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setSpacePressed(true);
      } else if (e.key.toLowerCase() === 'v') {
        selectTool('select');
      } else if (e.key.toLowerCase() === 'h') {
        selectTool('hand');
      } else if (e.key.toLowerCase() === 'c') {
        selectTool('comment');
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (draftPin || tool === 'comment') {
          e.preventDefault();
          setDraftPin(null);
          setTool('select');
          return;
        }
        if (activeCommentId) {
          e.preventDefault();
          handleDeleteComment(activeCommentId);
        } else if (selectedFrameIds.length > 0) {
          e.preventDefault();
          pushUndoSnapshot(project);
          const toDelete = new Set(selectedFrameIds);
          setProject((prev) =>
            prev
              ? {
                  ...prev,
                  frames: prev.frames.filter((f) => !toDelete.has(f.id)),
                  comments: prev.comments.filter((c) => !toDelete.has(c.frameId)),
                }
              : prev,
          );
          for (const fid of selectedFrameIds) {
            sendWs({ type: 'frame:delete', frameId: fid });
            persistAtomicOp(projectId, { op: 'frame:delete', frameId: fid });
          }
          setSelectedFrameIds([]);
    setIsGridArranged(false);
    prevGridLayoutRef.current = null;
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
  }, [selectedFrameIds, activeCommentId, draftPin, tool, sendWs, persistAtomicOp, projectId, project, pushUndoSnapshot, handleUndo, handleRedo, selectTool]);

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

  // Prevent browser native zoom on Ctrl/Cmd + wheel globally and route to canvas zoom
  useEffect(() => {
    const onGlobalWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        setFollowingPeerId(null);
        zoomAtPoint(e.clientX, e.clientY, e.deltaY);
      }
    };
    window.addEventListener('wheel', onGlobalWheel, { passive: false });
    return () => window.removeEventListener('wheel', onGlobalWheel);
  }, [zoomAtPoint]);

  // Wheel pan (Ctrl+wheel zoom is handled by the non-passive global listener above)
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (followingPeerId) setFollowingPeerId(null);
    if (e.ctrlKey || e.metaKey) {
      return;
    }
    setPan((p) => ({ x: p.x - e.deltaX, y: p.y - e.deltaY }));
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    setActiveCommentId(null);
    setDraftPin(null);
    setContextMenu(null);
    setGroupContextMenu(null);

    if (effectiveTool === 'hand' || e.button === 1) {
      if (followingPeerId) setFollowingPeerId(null);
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
    } else if (effectiveTool === 'select' && e.button === 0 && canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      const startX = Math.round((e.clientX - rect.left - pan.x) / zoom);
      const startY = Math.round((e.clientY - rect.top - pan.y) / zoom);
      const targetEl = e.currentTarget;
      const additive = e.shiftKey;
      targetEl.setPointerCapture(e.pointerId);

      let latestBox = { x: startX, y: startY, width: 0, height: 0 };
      setSelectDragBox(latestBox);

      const onMove = (ev: PointerEvent) => {
        const curX = Math.round((ev.clientX - rect.left - pan.x) / zoom);
        const curY = Math.round((ev.clientY - rect.top - pan.y) / zoom);
        latestBox = {
          x: Math.min(startX, curX),
          y: Math.min(startY, curY),
          width: Math.abs(curX - startX),
          height: Math.abs(curY - startY),
        };
        setSelectDragBox(latestBox);
      };

      const cleanup = () => {
        targetEl.removeEventListener('pointermove', onMove);
        targetEl.removeEventListener('pointerup', cleanup);
        targetEl.removeEventListener('pointercancel', cleanup);
        if (targetEl.hasPointerCapture(e.pointerId)) {
          targetEl.releasePointerCapture(e.pointerId);
        }
        setSelectDragBox(null);
        if (latestBox.width >= 6 && latestBox.height >= 6 && project) {
          const bRight = latestBox.x + latestBox.width;
          const bBottom = latestBox.y + latestBox.height;
          const hitIds = project.frames
            .filter((f) => {
              const spanW =
                f.width + (f.hasMobile ? (f.mobileWidth || 390) + 12 : 0);
              const spanH = Math.max(
                f.height,
                f.hasMobile ? f.mobileHeight || 844 : 0,
              );
              const interW =
                Math.min(bRight, f.x + spanW) - Math.max(latestBox.x, f.x);
              const interH =
                Math.min(bBottom, f.y + spanH) - Math.max(latestBox.y, f.y);
              return interW > 0 && interH > 0;
            })
            .map((f) => f.id);
          setSelectedFrameIds((prev) =>
            additive ? Array.from(new Set([...prev, ...hitIds])) : hitIds,
          );
        } else if (!additive) {
          setSelectedFrameIds([]);
        }
      };

      targetEl.addEventListener('pointermove', onMove);
      targetEl.addEventListener('pointerup', cleanup);
      targetEl.addEventListener('pointercancel', cleanup);
    } else if (e.button === 0 && !e.shiftKey) {
      setSelectedFrameId(null);
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (rect) {
      const worldX = (e.clientX - rect.left - pan.x) / zoom;
      const worldY = (e.clientY - rect.top - pan.y) / zoom;
      const rounded = { x: Math.round(worldX), y: Math.round(worldY) };
      latestCursorRef.current = rounded;
      sendWs({
        type: 'cursor:move',
        name: userName,
        color: userColor,
        x: rounded.x,
        y: rounded.y,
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
        headers: { 'Content-Type': 'application/json' },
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
      f.hasMobile ? f.width + (f.mobileWidth || 390) + 12 : f.width;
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
    persistAtomicOp(project.id, { op: 'frame:add', frame });
    setSelectedFrameId(frame.id);
    setShowAddModal(false);
  };

  const getFrameSpan = (f: WebFrame) => ({
    w: f.width + (f.hasMobile ? (f.mobileWidth || 390) + 12 : 0),
    h: Math.max(f.height, f.hasMobile ? f.mobileHeight || 844 : 0),
  });

  const handleFrameDragEnd = (
    dragged: WebFrame,
    origPos: { x: number; y: number },
  ) => {
    if (!project) return;
    const existingGroups = project.groups || [];
    if (existingGroups.some((g) => g.frameIds.includes(dragged.id))) {
      return;
    }

    const dragSpan = getFrameSpan(dragged);
    const dLeft = dragged.x;
    const dTop = dragged.y;
    const dRight = dLeft + dragSpan.w;
    const dBottom = dTop + dragSpan.h;

    const target = project.frames.find((other) => {
      if (other.id === dragged.id) return false;
      const oSpan = getFrameSpan(other);
      const oLeft = other.x;
      const oTop = other.y;
      const oRight = oLeft + oSpan.w;
      const oBottom = oTop + oSpan.h;
      const interW = Math.min(dRight, oRight) - Math.max(dLeft, oLeft);
      const interH = Math.min(dBottom, oBottom) - Math.max(dTop, oTop);
      return interW > 60 && interH > 60;
    });

    if (!target) return;

    pushUndoSnapshot(project);
    const targetGroup = existingGroups.find((g) => g.frameIds.includes(target.id));

    if (targetGroup) {
      const groupFrames = project.frames.filter((f) =>
        targetGroup.frameIds.includes(f.id),
      );
      const maxRight = Math.max(
        ...groupFrames.map((f) => f.x + getFrameSpan(f).w),
      );
      const minY = Math.min(...groupFrames.map((f) => f.y));
      const snapped: WebFrame = {
        ...dragged,
        x: Math.round(maxRight + 28),
        y: Math.round(minY),
      };
      const updatedGroup: WebFrameGroup = {
        ...targetGroup,
        frameIds: [...targetGroup.frameIds, dragged.id],
        savedPositions: {
          ...(targetGroup.savedPositions || {}),
          [dragged.id]: origPos,
        },
      };
      const nextFrames = project.frames.map((f) =>
        f.id === snapped.id ? snapped : f,
      );
      const nextGroups = existingGroups.map((g) =>
        g.id === updatedGroup.id ? updatedGroup : g,
      );
      setProject({ ...project, frames: nextFrames, groups: nextGroups });
      sendWs({ type: 'frame:update', frame: snapped });
      persistAtomicOp(project.id, { op: 'frame:update', frame: snapped });
      persistAtomicOp(project.id, { op: 'group:upsert', group: updatedGroup });
    } else {
      const tSpan = getFrameSpan(target);
      const snapped: WebFrame = {
        ...dragged,
        x: Math.round(target.x + tSpan.w + 28),
        y: Math.round(target.y),
      };
      const newGroup: WebFrameGroup = {
        id: `grp-${Math.random().toString(36).slice(2, 8)}`,
        name: 'Group',
        frameIds: [target.id, dragged.id],
        savedPositions: {
          [target.id]: { x: target.x, y: target.y },
          [dragged.id]: origPos,
        },
      };
      const nextFrames = project.frames.map((f) =>
        f.id === snapped.id ? snapped : f,
      );
      const nextGroups = [...existingGroups, newGroup];
      setProject({ ...project, frames: nextFrames, groups: nextGroups });
      sendWs({ type: 'frame:update', frame: snapped });
      persistAtomicOp(project.id, { op: 'frame:update', frame: snapped });
      persistAtomicOp(project.id, { op: 'group:upsert', group: newGroup });
    }
  };

  const handleGroupSelectedFrames = () => {
    if (!project || selectedFrameIds.length < 2) return;
    const existingGroups = project.groups || [];
    const freeIds = selectedFrameIds.filter(
      (id) => !existingGroups.some((g) => g.frameIds.includes(id)),
    );
    if (freeIds.length < 2) return;
    pushUndoSnapshot(project);

    const targets = project.frames.filter((f) => freeIds.includes(f.id));
    const savedPositions: Record<string, { x: number; y: number }> = {};
    for (const t of targets) {
      savedPositions[t.id] = { x: t.x, y: t.y };
    }
    const anchor = targets[0];
    let cursorX = anchor.x;
    const updatedMap = new Map<string, WebFrame>();
    for (const t of targets) {
      const moved = { ...t, x: Math.round(cursorX), y: Math.round(anchor.y) };
      updatedMap.set(t.id, moved);
      cursorX += getFrameSpan(t).w + 28;
    }

    const newGroup: WebFrameGroup = {
      id: `grp-${Math.random().toString(36).slice(2, 8)}`,
      name: 'Group',
      frameIds: targets.map((t) => t.id),
      savedPositions,
    };

    const nextFrames = project.frames.map((f) => updatedMap.get(f.id) || f);
    const nextGroups = [...existingGroups, newGroup];
    setProject({ ...project, frames: nextFrames, groups: nextGroups });
    for (const moved of updatedMap.values()) {
      sendWs({ type: 'frame:update', frame: moved });
      persistAtomicOp(project.id, { op: 'frame:update', frame: moved });
    }
    persistAtomicOp(project.id, { op: 'group:upsert', group: newGroup });
  };

  const handleRenameGroup = (groupId: string, name: string) => {
    if (!project) return;
    const groups = project.groups || [];
    const target = groups.find((g) => g.id === groupId);
    if (!target) return;
    const updated: WebFrameGroup = { ...target, name };
    setProject({
      ...project,
      groups: groups.map((g) => (g.id === groupId ? updated : g)),
    });
  };

  const commitRenameGroup = (groupId: string) => {
    if (!project) return;
    const target = (project.groups || []).find((g) => g.id === groupId);
    if (!target) return;
    const trimmed = target.name.trim() || 'Group';
    const updated: WebFrameGroup = { ...target, name: trimmed };
    setProject({
      ...project,
      groups: (project.groups || []).map((g) => (g.id === groupId ? updated : g)),
    });
    persistAtomicOp(project.id, { op: 'group:upsert', group: updated });
  };

  const handleUngroup = (groupId: string) => {
    if (!project) return;
    const groups = project.groups || [];
    const target = groups.find((g) => g.id === groupId);
    if (!target) return;
    pushUndoSnapshot(project);

    const restoredMap = new Map<string, WebFrame>();
    const nextFrames = project.frames.map((f) => {
      if (!target.frameIds.includes(f.id)) return f;
      const saved = target.savedPositions?.[f.id];
      if (!saved) return f;
      const restored = { ...f, x: saved.x, y: saved.y };
      restoredMap.set(f.id, restored);
      return restored;
    });

    const nextGroups = groups.filter((g) => g.id !== groupId);
    setProject({ ...project, frames: nextFrames, groups: nextGroups });
    for (const rf of restoredMap.values()) {
      sendWs({ type: 'frame:update', frame: rf });
      persistAtomicOp(project.id, { op: 'frame:update', frame: rf });
    }
    persistAtomicOp(project.id, { op: 'group:delete', groupId });
  };

  groupShortcutRef.current = {
    groupSelected: handleGroupSelectedFrames,
    ungroupSelected: () => {
      if (!project) return;
      const targetGroup = (project.groups || []).find((g) =>
        g.frameIds.some((id) => selectedFrameIds.includes(id)),
      );
      if (targetGroup) {
        handleUngroup(targetGroup.id);
      }
    },
  };

  const handleGroupHeaderPointerDown = (
    group: WebFrameGroup,
    e: React.PointerEvent,
  ) => {
    if (effectiveTool === 'hand' || e.button !== 0) return;
    e.stopPropagation();
    setSelectedFrameIds(group.frameIds);
    const startX = e.clientX;
    const startY = e.clientY;
    let prevDx = 0;
    let prevDy = 0;

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) / zoom;
      const dy = (ev.clientY - startY) / zoom;
      const stepDx = Math.round(dx - prevDx);
      const stepDy = Math.round(dy - prevDy);
      if (stepDx === 0 && stepDy === 0) return;
      prevDx += stepDx;
      prevDy += stepDy;

      setProject((prev) => {
        if (!prev) return prev;
        const memberSet = new Set(group.frameIds);
        const movedFrames: WebFrame[] = [];
        const nextFrames = prev.frames.map((f) => {
          if (!memberSet.has(f.id)) return f;
          const moved = { ...f, x: f.x + stepDx, y: f.y + stepDy };
          movedFrames.push(moved);
          return moved;
        });
        for (const mf of movedFrames) {
          sendWs({ type: 'frame:update', frame: mf });
          persistAtomicOp(prev.id, { op: 'frame:update', frame: mf });
        }
        return { ...prev, frames: nextFrames };
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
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
      return next;
    });
    sendWs({ type: 'frame:update', frame: updated });
    persistAtomicOp(projectId, { op: 'frame:update', frame: updated });
  };

  const handleDeleteFrame = (frameId: string) => {
    pushUndoSnapshot(project);
    setProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        frames: prev.frames.filter((f) => f.id !== frameId),
        comments: prev.comments.filter((c) => c.frameId !== frameId),
      };
    });
    sendWs({ type: 'frame:delete', frameId });
    persistAtomicOp(projectId, { op: 'frame:delete', frameId });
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
    const gap = 0;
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
    persistAtomicOp(project.id, { op: 'frame:add', frame: cloned });
    setSelectedFrameId(cloned.id);
  };

  const handleAutoArrangeGrid = () => {
    if (!project || project.frames.length === 0) return;
    pushUndoSnapshot(project);

    if (isGridArranged && prevGridLayoutRef.current) {
      const saved = prevGridLayoutRef.current;
      const restored = project.frames.map((frame) => {
        const pos = saved[frame.id];
        return pos ? { ...frame, x: pos.x, y: pos.y } : frame;
      });
      const nextProject = { ...project, frames: restored };
      setProject(nextProject);
      for (const f of restored) {
        sendWs({ type: 'frame:update', frame: f });
      }
      persistViaHttp(nextProject);
      prevGridLayoutRef.current = null;
      setIsGridArranged(false);
      return;
    }

    const snapshot: Record<string, { x: number; y: number }> = {};
    for (const f of project.frames) {
      snapshot[f.id] = { x: f.x, y: f.y };
    }
    prevGridLayoutRef.current = snapshot;

    const startX = 120;
    const gapX = 120;
    const gapY = 140;
    const maxRowWidth = 3400;

    let cursorX = startX;
    let cursorY = 120;
    let rowMaxH = 0;

    const arranged = project.frames.map((frame, index) => {
      const totalW =
        frame.width + (frame.hasMobile ? (frame.mobileWidth || 390) + 12 : 0);
      const totalH = Math.max(
        frame.height,
        frame.hasMobile ? frame.mobileHeight || 844 : 0,
      );

      if (index > 0 && cursorX + totalW > maxRowWidth) {
        cursorX = startX;
        cursorY += rowMaxH + gapY;
        rowMaxH = 0;
      }

      const updated: WebFrame = {
        ...frame,
        x: Math.round(cursorX),
        y: Math.round(cursorY),
      };

      cursorX += totalW + gapX;
      rowMaxH = Math.max(rowMaxH, totalH);
      return updated;
    });

    const nextProject = { ...project, frames: arranged };
    setProject(nextProject);
    for (const f of arranged) {
      sendWs({ type: 'frame:update', frame: f });
    }
    persistViaHttp(nextProject);
    setIsGridArranged(true);
  };

  const handleSelectFrame = useCallback((frameId: string, additive = false) => {
    setSelectedFrameIds((prev) => {
      if (additive) {
        return prev.includes(frameId)
          ? prev.filter((id) => id !== frameId)
          : [...prev, frameId];
      }
      return [frameId];
    });
  }, []);

  const handleMoveSelectedFrames = useCallback(
    (dx: number, dy: number) => {
      const now = Date.now();
      if (now - lastDragSnapshotRef.current > 800) {
        pushUndoSnapshot(project);
      }
      lastDragSnapshotRef.current = now;
      setProject((prev) => {
        if (!prev) return prev;
        const selectedSet = new Set(selectedFrameIds);
        const updatedFrames: WebFrame[] = [];
        const nextFrames = prev.frames.map((f) => {
          if (!selectedSet.has(f.id)) return f;
          const moved = { ...f, x: f.x + dx, y: f.y + dy };
          updatedFrames.push(moved);
          return moved;
        });
        for (const moved of updatedFrames) {
          sendWs({ type: 'frame:update', frame: moved });
          persistAtomicOp(prev.id, { op: 'frame:update', frame: moved });
        }
        return { ...prev, frames: nextFrames };
      });
    },
    [selectedFrameIds, project, pushUndoSnapshot, sendWs, persistAtomicOp],
  );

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

  const handleSubmitDraftComment = (text: string, tag?: CommentTag) => {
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
      tag,
      resolved: false,
      createdAt: new Date().toISOString(),
      replies: [],
    };
    const nextProject = { ...project, comments: [...project.comments, newComment] };
    setProject(nextProject);
    sendWs({ type: 'comment:add', comment: newComment });
    persistAtomicOp(project.id, { op: 'comment:add', comment: newComment });
    setDraftPin(null);
    setActiveCommentId(newComment.id);
    setTool('select');
  };

  const handleReplyComment = (commentId: string, text: string) => {
    if (!project) return;
    const target = project.comments.find((c) => c.id === commentId);
    if (!target) return;
    const newReply = {
      id: `r-${Math.random().toString(36).slice(2, 8)}`,
      author: userName,
      color: userColor,
      text,
      createdAt: new Date().toISOString(),
    };
    const updated: CommentThread = {
      ...target,
      replies: [...target.replies, newReply],
    };
    const nextComments = project.comments.map((c) => (c.id === commentId ? updated : c));
    setProject({
      ...project,
      comments: nextComments,
    });
    sendWs({ type: 'comment:update', comment: updated });
    persistAtomicOp(project.id, { op: 'comment:reply', commentId, reply: newReply });
  };

  const handleToggleResolve = (commentId: string) => {
    if (!project) return;
    const target = project.comments.find((c) => c.id === commentId);
    if (!target) return;
    const updated: CommentThread = { ...target, resolved: !target.resolved };
    setProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        comments: prev.comments.map((c) => (c.id === commentId ? updated : c)),
      };
    });
    sendWs({ type: 'comment:update', comment: updated });
    persistAtomicOp(project.id, {
      op: 'comment:resolve',
      commentId,
      resolved: updated.resolved,
    });
  };

  const handleUpdateComment = (updated: CommentThread) => {
    setProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        comments: prev.comments.map((c) => (c.id === updated.id ? updated : c)),
      };
    });
    sendWs({ type: 'comment:update', comment: updated });
    persistAtomicOp(projectId, {
      op: 'comment:update',
      commentId: updated.id,
      x: updated.x,
      y: updated.y,
      width: updated.width,
      height: updated.height,
      scrollX: updated.scrollX,
      scrollY: updated.scrollY,
      tag: updated.tag ?? null,
    });
  };

  const handleDeleteComment = (commentId: string) => {
    if (!project) return;
    const target = project.comments.find((c) => c.id === commentId);
    if (
      !target ||
      target.author.trim().toLowerCase() !== userName.trim().toLowerCase()
    ) {
      return;
    }
    setProject({
      ...project,
      comments: project.comments.filter((c) => c.id !== commentId),
    });
    if (activeCommentId === commentId) setActiveCommentId(null);
    sendWs({ type: 'comment:delete', commentId });
    persistAtomicOp(project.id, { op: 'comment:delete', commentId });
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

  const canMergeFrameViews = useCallback(
    (target: WebFrame): boolean => {
      if (!project || target.hasMobile) return false;
      if (target.preset !== 'mobile') {
        return project.frames.some(
          (m) => m.id !== target.id && m.preset === 'mobile' && m.url === target.url,
        );
      }
      return project.frames.some(
        (d) =>
          d.id !== target.id &&
          d.preset !== 'mobile' &&
          !d.hasMobile &&
          d.url === target.url,
      );
    },
    [project],
  );

  const handleToggleFrameViews = (target: WebFrame) => {
    if (!project) return;
    pushUndoSnapshot(project);

    if (target.hasMobile) {
      const cleanTitle = target.title.replace(/\s*—\s*Desktop$/i, '');
      const desktopFrame: WebFrame = {
        ...target,
        title: `${cleanTitle} — Desktop`,
        hasMobile: false,
      };
      const mobileFrame: WebFrame = {
        id: `frame-${Math.random().toString(36).slice(2, 8)}`,
        title: `${cleanTitle} — Mobile`,
        url: target.mobileUrl || target.url,
        x: target.x + target.width + 80,
        y: target.y,
        width: target.mobileWidth || VIEWPORT_PRESETS.mobile.width,
        height: target.mobileHeight || VIEWPORT_PRESETS.mobile.height,
        preset: 'mobile',
        useProxy: target.useProxy,
        hasMobile: false,
      };
      const nextFrames = project.frames.flatMap((f) =>
        f.id === target.id ? [desktopFrame, mobileFrame] : [f],
      );
      setProject({ ...project, frames: nextFrames });
      sendWs({ type: 'frame:update', frame: desktopFrame });
      sendWs({ type: 'frame:add', frame: mobileFrame });
      persistAtomicOp(project.id, { op: 'frame:update', frame: desktopFrame });
      persistAtomicOp(project.id, { op: 'frame:add', frame: mobileFrame });
      return;
    }

    // Merge detached Desktop + Mobile pair back into one frame
    const desktopCandidate =
      target.preset !== 'mobile'
        ? target
        : project.frames.find(
            (d) =>
              d.id !== target.id &&
              d.preset !== 'mobile' &&
              !d.hasMobile &&
              d.url === target.url,
          );
    const mobileCandidate =
      target.preset === 'mobile'
        ? target
        : project.frames.find(
            (m) => m.id !== target.id && m.preset === 'mobile' && m.url === target.url,
          );

    if (!desktopCandidate || !mobileCandidate) return;

    const mergedDesktop: WebFrame = {
      ...desktopCandidate,
      title: desktopCandidate.title.replace(/\s*—\s*Desktop$/i, ''),
      hasMobile: true,
      mobileWidth: mobileCandidate.width,
      mobileHeight: mobileCandidate.height,
      mobileUrl:
        mobileCandidate.url !== desktopCandidate.url
          ? mobileCandidate.url
          : desktopCandidate.mobileUrl,
    };

    const nextFrames = project.frames
      .filter((f) => f.id !== mobileCandidate.id)
      .map((f) => (f.id === desktopCandidate.id ? mergedDesktop : f));

    setProject({ ...project, frames: nextFrames });
    setSelectedFrameIds((prev) => prev.filter((id) => id !== mobileCandidate.id));
    sendWs({ type: 'frame:update', frame: mergedDesktop });
    sendWs({ type: 'frame:delete', frameId: mobileCandidate.id });
    persistAtomicOp(project.id, { op: 'frame:update', frame: mergedDesktop });
    persistAtomicOp(project.id, { op: 'frame:delete', frameId: mobileCandidate.id });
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
    setSelectedFrameIds((prev) =>
      prev.includes(frameId) && prev.length > 1 ? prev : [frameId],
    );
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

  const cycleCanvasCommentsMode = useCallback(() => {
    setCanvasCommentsMode((prev) =>
      prev === 'all' ? 'open' : prev === 'open' ? 'hidden' : 'all',
    );
  }, []);

  const visibleCanvasComments = useMemo(() => {
    const all = project?.comments || [];
    if (canvasCommentsMode === 'hidden') return [];
    if (canvasCommentsMode === 'open') return all.filter((c) => !c.resolved);
    return all;
  }, [project?.comments, canvasCommentsMode]);

  const markMentionsAsSeen = (ids: string[]) => {
    const merged = Array.from(new Set([...seenMentionIds, ...ids]));
    setSeenMentionIds(merged);
    try {
      localStorage.setItem('webcanvas_seen_mentions', JSON.stringify(merged));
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
      {/* Top Figma-style Header (single horizontal row, edge-to-edge, proportional auto-scale) */}
      <header
        ref={headerRef}
        className="h-12 w-full bg-[#252525] border-b border-white/10 px-2 flex items-center shrink-0 z-30"
      >
        <div
          style={{
            transform: headerScale < 1 ? `scale(${headerScale})` : undefined,
            transformOrigin: 'left center',
            width: headerScale < 1 ? `${100 / headerScale}%` : '100%',
          }}
          className="flex items-center justify-between gap-3 whitespace-nowrap shrink-0"
        >
        <div ref={headerLeftRef} className="flex items-center gap-2 shrink-0">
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

        </div>

        <div ref={headerRightRef} className="flex items-center gap-2 shrink-0">
        {/* Collaborator profile button */}
        <button
          type="button"
          onClick={() => setShowIdentityModal(true)}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-black/25 hover:bg-black/40 border border-white/10 text-xs shrink-0 whitespace-nowrap cursor-pointer"
          title="Cambiar tu nombre y color de colaborador"
        >
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: userColor }}
          />
          <span className="text-zinc-200 max-w-[110px] truncate">{userName}</span>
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
              <div className="flex items-center justify-between px-2 py-1.5 border-b border-white/10 mb-1 gap-2">
                <span className="text-xs font-semibold text-white">
                  Menciones ({mentionNotifications.length})
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !soundEnabled;
                      setSoundEnabled(next);
                      try {
                        localStorage.setItem('webcanvas_sound_enabled', next ? '1' : '0');
                      } catch {
                        // ignore
                      }
                    }}
                    title={
                      soundEnabled
                        ? 'Desactivar sonido de notificaciones'
                        : 'Activar sonido de notificaciones'
                    }
                    className={`p-1 rounded hover:bg-white/10 cursor-pointer ${
                      soundEnabled ? 'text-blue-400' : 'text-zinc-500'
                    }`}
                  >
                    {soundEnabled ? (
                      <Volume2 className="w-3.5 h-3.5" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5" />
                    )}
                  </button>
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
            </div>
          )}
        </div>

        {/* Collaborator Avatars + Presence Count */}
        <div className="relative shrink-0 flex items-center gap-1">
          {activePeers.length > 0 && (
            <div className="flex items-center -space-x-1.5 mr-0.5">
              {activePeers.slice(0, 4).map((peer) => {
                const isSelf = peer.clientId === identity.clientId;
                const isFollowing = followingPeerId === peer.clientId;
                return (
                  <button
                    key={peer.clientId}
                    type="button"
                    onClick={() => toggleFollowPeer(peer.clientId)}
                    style={{ backgroundColor: peer.color }}
                    className={`w-6 h-6 rounded-full border-2 text-[9px] font-bold text-white flex items-center justify-center transition-transform ${
                      isSelf
                        ? 'border-[#252525] cursor-default'
                        : isFollowing
                          ? 'border-white ring-2 ring-blue-400 scale-110 cursor-pointer'
                          : 'border-[#252525] hover:scale-110 cursor-pointer'
                    }`}
                    title={
                      isSelf
                        ? `${peer.name} (tú)`
                        : isFollowing
                          ? `Dejar de seguir a ${peer.name}`
                          : `Seguir a ${peer.name} en tiempo real`
                    }
                  >
                    {getAuthorInitials(peer.name)}
                  </button>
                );
              })}
            </div>
          )}
          <button
            type="button"
            onClick={() => setShowPeersDropdown((v) => !v)}
            className="flex items-center gap-1 px-2 py-1 rounded-md bg-white/5 hover:bg-white/10 text-xs text-zinc-300 shrink-0 whitespace-nowrap cursor-pointer"
            title="Personas conectadas en este proyecto"
          >
            <Users className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>{presenceCount}</span>
          </button>

          {showPeersDropdown && (
            <div className="absolute right-0 top-9 w-60 bg-[#252525] border border-white/15 rounded-xl shadow-2xl p-2 z-50">
              <div className="px-2 py-1 text-[11px] font-semibold text-zinc-400 border-b border-white/10 mb-1">
                Conectados ahora ({presenceCount})
              </div>
              <div className="space-y-1 max-h-48 overflow-y-auto">
                {(activePeers.length > 0
                  ? activePeers
                  : [{ clientId: identity.clientId, name: userName, color: userColor }]
                ).map((peer) => {
                  const isSelf = peer.clientId === identity.clientId;
                  const isFollowing = followingPeerId === peer.clientId;
                  return (
                    <button
                      key={peer.clientId}
                      type="button"
                      disabled={isSelf}
                      onClick={() => toggleFollowPeer(peer.clientId)}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs text-left transition-colors ${
                        isSelf
                          ? 'text-zinc-300 cursor-default'
                          : isFollowing
                            ? 'bg-blue-600/20 text-white cursor-pointer'
                            : 'text-zinc-200 hover:bg-white/10 cursor-pointer'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: peer.color }}
                      />
                      <span className="truncate flex-1">{peer.name}</span>
                      {isSelf ? (
                        <span className="text-[10px] text-zinc-500">(tú)</span>
                      ) : isFollowing ? (
                        <span className="text-[10px] text-blue-300 font-semibold">
                          Siguiendo
                        </span>
                      ) : (
                        <span className="text-[10px] text-zinc-500">Seguir</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Share */}
        <button
          type="button"
          onClick={handleCopyShareLink}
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
        </div>
        </div>
      </header>

      {/* Main Workspace: Left Frames Sidebar + Infinite Canvas + Right Comment Sidebar */}
      <div className="flex flex-1 min-h-0 relative">
        {leftSidebarOpen && (
          <FrameSidebar
            frames={project?.frames || []}
            groups={project?.groups || []}
            comments={project?.comments || []}
            selectedFrameIds={selectedFrameIds}
            currentProjectId={projectId}
            projectsList={projectsList}
            onSelectFrame={handleSelectFrame}
            onFocusFrame={focusFrame}
            onContextMenuFrame={handleOpenContextMenu}
            onDuplicateFrame={handleDuplicateFrame}
            onDeleteFrame={handleDeleteFrame}
            onRenameGroup={handleRenameGroup}
            onCommitRenameGroup={commitRenameGroup}
            onUngroup={handleUngroup}
            onOpenAddModal={() => setShowAddModal(true)}
            isGridArranged={isGridArranged}
            onAutoArrangeGrid={handleAutoArrangeGrid}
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
            {/* Frame Groups (behind frames) */}
            {(project?.groups || []).map((group) => {
              const members = (project?.frames || []).filter((f) =>
                group.frameIds.includes(f.id),
              );
              if (members.length < 2) return null;
              const minX = Math.min(...members.map((f) => f.x));
              const minY = Math.min(...members.map((f) => f.y));
              const maxX = Math.max(
                ...members.map((f) => f.x + getFrameSpan(f).w),
              );
              const maxY = Math.max(
                ...members.map((f) => f.y + getFrameSpan(f).h),
              );
              const padX = 24;
              const padTop = 60;
              const padBottom = 24;

              return (
                <div
                  key={group.id}
                  onPointerDown={(e) => handleGroupHeaderPointerDown(group, e)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setContextMenu(null);
                    setGroupContextMenu({
                      groupId: group.id,
                      x: e.clientX,
                      y: e.clientY,
                    });
                  }}
                  style={{
                    left: minX - padX,
                    top: minY - padTop,
                    width: maxX - minX + padX * 2,
                    height: maxY - minY + padTop + padBottom,
                  }}
                  className="absolute z-0 rounded-2xl border-2 border-dashed border-blue-400/50 bg-blue-500/[0.04] cursor-move"
                >
                  <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-blue-400/25 bg-[#252525]/90 rounded-t-2xl cursor-move">
                    <div
                      className="flex items-center gap-2 min-w-0"
                      onPointerDown={(e) => e.stopPropagation()}
                    >
                      <Layers className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                      <input
                        type="text"
                        value={group.name}
                        onChange={(e) => handleRenameGroup(group.id, e.target.value)}
                        onBlur={() => commitRenameGroup(group.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            (e.target as HTMLInputElement).blur();
                          }
                        }}
                        className="bg-transparent hover:bg-white/5 focus:bg-black/40 border border-transparent focus:border-blue-500 rounded px-1.5 py-0.5 text-xs font-semibold text-white focus:outline-none w-36"
                      />
                      <span className="text-[11px] text-zinc-400 shrink-0">
                        {members.length} páginas
                      </span>
                    </div>
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => handleUngroup(group.id)}
                      title="Desagrupar y devolver páginas a su estado original"
                      className="px-2 py-0.5 rounded-md bg-white/10 hover:bg-red-500/20 text-zinc-200 hover:text-red-300 text-[11px] font-medium cursor-pointer shrink-0"
                    >
                      Desagrupar
                    </button>
                  </div>
                </div>
              );
            })}

            {project?.frames.map((frame) => (
              <WebFrameCard
                key={frame.id}
                frame={frame}
                comments={visibleCanvasComments.filter((c) => c.frameId === frame.id)}
                tool={effectiveTool}
                zoom={zoom}
                isSelected={selectedFrameIds.includes(frame.id)}
                isMultiSelected={selectedFrameIds.length > 1 && selectedFrameIds.includes(frame.id)}
                activeCommentId={activeCommentId}
                mentionSuggestions={mentionSuggestions}
                draftPin={draftPin}
                reloadToken={reloadTokens[frame.id] || 0}
                scrollRequest={scrollRequest}
                onSelectFrame={handleSelectFrame}
                onMoveSelectedFrames={handleMoveSelectedFrames}
                onContextMenuFrame={handleOpenContextMenu}
                onZoomAtPoint={zoomAtPoint}
                onUpdateFrame={handleUpdateFrame}
                onFrameDragEnd={handleFrameDragEnd}
                onDuplicateFrame={handleDuplicateFrame}
                onDeleteFrame={handleDeleteFrame}
                canMergeViews={canMergeFrameViews(frame)}
                onToggleSeparateViews={handleToggleFrameViews}
                onSelectComment={setActiveCommentId}
                onCreateDraftPin={(frameId, x, y, width, height, viewport, scrollX, scrollY) => {
                  setActiveCommentId(null);
                  setDraftPin({ frameId, x, y, width, height, viewport, scrollX, scrollY });
                }}
                onSubmitDraftComment={handleSubmitDraftComment}
                onCancelDraft={handleCancelDraft}
                onReplyComment={handleReplyComment}
                onToggleResolveComment={handleToggleResolve}
                onUpdateComment={handleUpdateComment}
                onReassignComment={handleReassignComment}
                onUndo={handleUndo}
                onRedo={handleRedo}
              />
            ))}

            {/* Marquee Selection Box (Select tool) */}
            {selectDragBox && selectDragBox.width > 0 && selectDragBox.height > 0 && (
              <div
                className="absolute z-50 pointer-events-none border border-blue-500 bg-blue-500/15 rounded-sm"
                style={{
                  left: selectDragBox.x,
                  top: selectDragBox.y,
                  width: selectDragBox.width,
                  height: selectDragBox.height,
                }}
              />
            )}

            {/* Free-floating Canvas Comments */}
            <CanvasCommentLayer
              comments={visibleCanvasComments.filter((c) => c.frameId === 'canvas')}
              zoom={zoom}
              activeCommentId={activeCommentId}
              mentionSuggestions={mentionSuggestions}
              draftPin={draftPin}
              canvasDragBox={canvasDragBox}
              onSelectComment={setActiveCommentId}
              onUpdateComment={handleUpdateComment}
              onReassignComment={handleReassignComment}
              onSubmitDraftComment={handleSubmitDraftComment}
              onCancelDraft={handleCancelDraft}
              onReplyComment={handleReplyComment}
              onToggleResolveComment={handleToggleResolve}
            />

            {/* Collaborator Live Cursors */}
            {Object.values(cursors).map((c) => (
              <div
                key={c.clientId}
                className="pointer-events-none absolute z-50 transition-all duration-150 ease-out"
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
              onPointerDown={(e) => e.stopPropagation()}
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
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => setRightSidebarOpen(true)}
              title="Expandir panel de Comentarios"
              className="flex absolute top-3 right-3 z-30 items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#252525]/95 border border-white/15 text-xs text-zinc-200 hover:text-white hover:bg-[#333] shadow-lg cursor-pointer"
            >
              <PanelRightOpen className="w-3.5 h-3.5 text-blue-400" />
              <span>Comentarios ({project?.comments.length || 0})</span>
            </button>
          )}

          {/* Figma-style Follow Mode Banner */}
          {followingPeerId && (() => {
            const followed = activePeers.find((p) => p.clientId === followingPeerId);
            if (!followed) return null;
            return (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                style={{ borderColor: followed.color }}
                className="absolute top-3 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-[#252525]/95 border-2 shadow-2xl text-xs text-white backdrop-blur-md"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full animate-pulse shrink-0"
                  style={{ backgroundColor: followed.color }}
                />
                <span>
                  Siguiendo a <strong>{followed.name}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setFollowingPeerId(null)}
                  className="px-2 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-medium cursor-pointer"
                >
                  Dejar de seguir
                </button>
              </div>
            );
          })()}

          {/* Figma-style Floating Bottom Toolbar */}
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute bottom-5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 p-1.5 rounded-2xl bg-[#252525]/95 border border-white/15 shadow-2xl backdrop-blur-md"
          >
            <ToolButton
              active={effectiveTool === 'select'}
              onClick={() => selectTool('select')}
              label="Mover / Seleccionar (V)"
              icon={<MousePointer className="w-4 h-4" />}
            />
            <ToolButton
              active={effectiveTool === 'hand'}
              onClick={() => selectTool('hand')}
              label="Mano / Mover canvas (H o Espacio)"
              icon={<Hand className="w-4 h-4" />}
            />
            <ToolButton
              active={effectiveTool === 'comment'}
              onClick={() => selectTool('comment')}
              label="Comentar en web (C)"
              icon={<MessageSquare className="w-4 h-4" />}
            />
            <div className="w-px h-5 bg-white/10 mx-1" />
            <ToolButton
              active={canvasCommentsMode !== 'all'}
              onClick={cycleCanvasCommentsMode}
              label="Visibilidad de pines en canvas (Todos / Sin resueltos / Ocultos)"
              icon={
                canvasCommentsMode === 'hidden' ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )
              }
                text={
                canvasCommentsMode === 'all'
                  ? 'Pines: Todos'
                  : canvasCommentsMode === 'open'
                    ? 'Sin resueltos'
                    : 'Pines ocultos'
              }
            />
            {selectedFrameIds.length >= 2 && (
              <>
                <div className="w-px h-5 bg-white/10 mx-1" />
                <ToolButton
                  active={false}
                  onClick={handleGroupSelectedFrames}
                  label="Agrupar páginas seleccionadas"
                  icon={<Layers className="w-4 h-4 text-blue-400" />}
                  text={`Agrupar (${selectedFrameIds.length})`}
                />
              </>
            )}
          </div>

          {/* Live Collaboration Toasts */}
          {liveToasts.length > 0 && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute bottom-5 right-5 z-40 flex flex-col gap-2 w-72 pointer-events-auto"
            >
              {liveToasts.map((toast) => (
                <div
                  key={toast.id}
                  className="bg-[#252525]/95 border border-white/15 rounded-xl shadow-2xl p-2.5 backdrop-blur-md flex items-start gap-2.5 text-xs"
                >
                  <span
                    className="w-6 h-6 rounded-full text-[10px] font-bold text-white flex items-center justify-center shrink-0 mt-0.5"
                    style={{ backgroundColor: toast.color }}
                  >
                    {getAuthorInitials(toast.author)}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <span className="font-semibold text-white truncate">
                        {toast.author}
                      </span>
                      {toast.isMention && (
                        <span className="px-1.5 py-0.5 rounded bg-blue-600/25 text-blue-300 text-[10px] font-medium">
                          @mención
                        </span>
                      )}
                    </div>
                    <p className="text-zinc-300 line-clamp-2 text-[11px]">{toast.text}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setLiveToasts((prev) => prev.filter((t) => t.id !== toast.id))
                      }
                      className="text-zinc-500 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        focusComment(toast.comment);
                        setLiveToasts((prev) => prev.filter((t) => t.id !== toast.id));
                      }}
                      className="px-2 py-0.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-semibold cursor-pointer"
                    >
                      Ver
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Sidebar: Comments */}
        {rightSidebarOpen && (
          <CommentSidebar
            comments={project?.comments || []}
            frames={project?.frames || []}
            activeCommentId={activeCommentId}
            currentUserName={userName}
            canvasCommentsMode={canvasCommentsMode}
            onCycleCanvasCommentsMode={cycleCanvasCommentsMode}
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

      {contextMenu && contextMenuFrame && (() => {
        const frameGroup = (project?.groups || []).find((g) =>
          g.frameIds.includes(contextMenuFrame.id),
        );
        const existingGroups = project?.groups || [];
        const freeSelectedCount = selectedFrameIds.filter(
          (id) => !existingGroups.some((g) => g.frameIds.includes(id)),
        ).length;
        return (
          <PageContextMenu
            frame={contextMenuFrame}
            x={contextMenu.x}
            y={contextMenu.y}
            onClose={() => setContextMenu(null)}
            groupName={frameGroup?.name}
            onUngroup={
              frameGroup ? () => handleUngroup(frameGroup.id) : undefined
            }
            canGroupCount={freeSelectedCount >= 2 ? freeSelectedCount : undefined}
            onGroupSelected={
              freeSelectedCount >= 2 ? handleGroupSelectedFrames : undefined
            }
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
        );
      })()}

      {groupContextMenu && (() => {
        const targetGroup = (project?.groups || []).find(
          (g) => g.id === groupContextMenu.groupId,
        );
        if (!targetGroup) return null;
        const left =
          groupContextMenu.x + 210 <= window.innerWidth
            ? groupContextMenu.x + 2
            : Math.max(6, groupContextMenu.x - 212);
        const top =
          groupContextMenu.y + 84 <= window.innerHeight
            ? groupContextMenu.y + 2
            : Math.max(6, groupContextMenu.y - 86);
        return (
          <div
            style={{ left, top }}
            onClick={(e) => e.stopPropagation()}
            onContextMenu={(e) => e.preventDefault()}
            className="fixed z-50 w-[210px] bg-[#252525] border border-white/15 rounded-xl shadow-2xl p-1.5 text-xs text-zinc-200 select-none"
          >
            <div className="px-2.5 py-1 text-[11px] font-semibold text-zinc-400 truncate border-b border-white/10 mb-1">
              {targetGroup.name}
            </div>
            <button
              type="button"
              onClick={() => {
                handleUngroup(targetGroup.id);
                setGroupContextMenu(null);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-white/10 text-left cursor-pointer text-amber-300"
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>Desagrupar</span>
            </button>
          </div>
        );
      })()}
      {showIdentityModal && (
        <WelcomeIdentityModal
          initialName={userName}
          initialColor={userColor}
          isFirstTime={!identity.configured}
          onSave={(newName, newColor) => {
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
