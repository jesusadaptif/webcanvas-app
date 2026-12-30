import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Globe,
  Hand,
  Layers,
  Maximize2,
  MessageSquare,
  MousePointer,
  X,
  PanelLeftOpen,
  PanelRightOpen,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AddFrameModal } from './components/AddFrameModal';
import { CanvasCommentLayer } from './components/CanvasCommentLayer';
import { CanvasContextMenus } from './components/CanvasContextMenus';
import { CanvasMinimap } from './components/CanvasMinimap';
import { CommentSidebar, commentMentionsUser } from './components/CommentSidebar';
import { DEV_PANEL_WIDTH, DEV_TOPBAR_HEIGHT, DevModePanel } from './components/DevModePanel';
import { FrameGroupBox } from './components/FrameGroupBox';
import { FrameSidebar } from './components/FrameSidebar';
import { QuickSearchModal } from './components/QuickSearchModal';
import { ShortcutsModal } from './components/ShortcutsModal';
import { TopHeader } from './components/TopHeader';
import { WebFrameCard } from './components/WebFrameCard';
import { WelcomeIdentityModal } from './components/WelcomeIdentityModal';
import { useProjectSync } from './hooks/useProjectSync';
import { useI18n } from './i18n';
import { readBoolStorage, readJsonStorage, readStorage, writeStorage } from './utils/storage';
import {
  VIEWPORT_PRESETS,
  getAuthorInitials,
  normalizeViewportPreset,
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
const EMPTY_COMMENTS: CommentThread[] = [];

function cloneFrameWithComments(
  source: WebFrame,
  allComments: CommentThread[],
  overrides: Partial<WebFrame> = {},
): { frame: WebFrame; comments: CommentThread[] } {
  const newFrameId = `frame-${Math.random().toString(36).slice(2, 8)}`;
  const clonedFrame: WebFrame = {
    ...source,
    ...overrides,
    id: newFrameId,
  };
  const clonedComments: CommentThread[] = allComments
    .filter((c) => c.frameId === source.id)
    .map((c) => ({
      ...c,
      id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      frameId: newFrameId,
      replies: c.replies.map((r) => ({ ...r })),
    }));
  return { frame: clonedFrame, comments: clonedComments };
}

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
  const { t, lang } = useI18n();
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
  const [seenMentionIds, setSeenMentionIds] = useState<string[]>(() =>
    readJsonStorage<string[]>('webcanvas_seen_mentions', []),
  );
  const [projectsList, setProjectsList] = useState<ProjectSummary[]>([]);
  const [leftSidebarOpen, setLeftSidebarOpen] = useState(true);
  const [rightSidebarOpen, setRightSidebarOpen] = useState<boolean>(() =>
    readBoolStorage('webcanvas_right_sidebar_open', true),
  );

  useEffect(() => {
    writeStorage('webcanvas_right_sidebar_open', rightSidebarOpen ? '1' : '0');
  }, [rightSidebarOpen]);
  const [devModeOpen, setDevModeOpen] = useState(false);
  const [isDraggingImageFile, setIsDraggingImageFile] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setDevModeOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
  return () => window.removeEventListener('keydown', onKey);
  }, []);

  const [project, setProject] = useState<ProjectData | null>(null);
  const [tool, setTool] = useState<CanvasTool>('select');
  const [editingZoom, setEditingZoom] = useState(false);
  const [zoomInputValue, setZoomInputValue] = useState('100');
  const applyCustomZoom = (rawText: string) => {
    const raw = parseFloat(rawText.replace('%', '').trim());
    if (Number.isFinite(raw) && raw > 0) {
      triggerSmoothCamera();
      setZoom(Math.max(10, Math.min(500, raw)) / 100);
    }
  };
  const [showResolvedComments, setShowResolvedComments] = useState(false);
  const [detachingFrameId, setDetachingFrameId] = useState<string | null>(null);
  const [detachingGroupId, setDetachingGroupId] = useState<string | null>(null);
  const [draggingGroupId, setDraggingGroupId] = useState<string | null>(null);
  const [receivingGroupId, setReceivingGroupId] = useState<string | null>(null);
  const [exitingGroups, setExitingGroups] = useState<
    Array<{ key: string; group: WebFrameGroup; members: WebFrame[] }>
  >([]);
  const triggerGroupExit = useCallback((group: WebFrameGroup, members: WebFrame[]) => {
    if (members.length === 0) return;
    const key = `${group.id}-${Date.now()}`;
    setExitingGroups((prev) => [...prev, { key, group, members }]);
    window.setTimeout(() => {
      setExitingGroups((prev) => prev.filter((item) => item.key !== key));
    }, 300);
  }, []);
  const receivingGroupTimerRef = useRef<number | null>(null);
  const triggerGroupReceive = useCallback((groupId: string) => {
    if (receivingGroupTimerRef.current !== null) {
      window.clearTimeout(receivingGroupTimerRef.current);
    }
    setReceivingGroupId(groupId);
    receivingGroupTimerRef.current = window.setTimeout(() => {
      setReceivingGroupId((cur) => (cur === groupId ? null : cur));
      receivingGroupTimerRef.current = null;
    }, 460);
  }, []);
  const [snapPreviewBox, setSnapPreviewBox] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const [elasticGroupBox, setElasticGroupBox] = useState<{
    groupId: string;
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);
  const dragGroupOrigBoundsRef = useRef<{
    groupId: string;
    frameId: string;
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  } | null>(null);
  const [spacePressed, setSpacePressed] = useState(false);
  const [selectedFrameIds, setSelectedFrameIds] = useState<string[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [enteredGroupId, setEnteredGroupId] = useState<string | null>(null);
  const [hoveredGroupId, setHoveredGroupId] = useState<string | null>(null);
  const selectedGroupIdRef = useRef<string | null>(null);
  selectedGroupIdRef.current = selectedGroupId;
  const enteredGroupIdRef = useRef<string | null>(null);
  enteredGroupIdRef.current = enteredGroupId;
  const [preSelectedFrameIds, setPreSelectedFrameIds] = useState<Set<string>>(() => new Set());
  const [preSelectedGroupIds, setPreSelectedGroupIds] = useState<Set<string>>(() => new Set());
  const [dropTargetFrameId, setDropTargetFrameId] = useState<string | null>(null);
  const [dropTargetGroupId, setDropTargetGroupId] = useState<string | null>(null);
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
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [showQuickSearch, setShowQuickSearch] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [presenceCount, setPresenceCount] = useState(1);
  const [activePeers, setActivePeers] = useState<
    Array<{ clientId: string; name: string; color: string }>
  >([]);
  const [followingPeerId, setFollowingPeerId] = useState<string | null>(null);
  const [canvasTheme, setCanvasTheme] = useState<'dark' | 'light'>(() =>
    readStorage('webcanvas_canvas_theme') === 'light' ? 'light' : 'dark',
  );

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('theme-light', canvasTheme === 'light');
    root.classList.toggle('theme-dark', canvasTheme !== 'light');
  }, [canvasTheme]);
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
  const [actionToast, setActionToast] = useState<{
    message: string;
    kind: 'success' | 'info' | 'error';
    targetProjectId?: string;
  } | null>(null);
  const [smoothCamera, setSmoothCamera] = useState(false);
  const smoothCameraTimerRef = useRef<number | null>(null);
  const triggerSmoothCamera = useCallback(() => {
    if (smoothCameraTimerRef.current !== null) {
      window.clearTimeout(smoothCameraTimerRef.current);
    }
    setSmoothCamera(true);
    smoothCameraTimerRef.current = window.setTimeout(() => {
      setSmoothCamera(false);
      smoothCameraTimerRef.current = null;
    }, 340);
  }, []);
  const actionToastTimerRef = useRef<number | null>(null);
  const showActionToast = useCallback(
    (
      message: string,
      kind: 'success' | 'info' | 'error' = 'success',
      targetProjectId?: string,
    ) => {
      if (actionToastTimerRef.current !== null) {
        window.clearTimeout(actionToastTimerRef.current);
      }
      setActionToast({ message, kind, targetProjectId });
      actionToastTimerRef.current = window.setTimeout(() => {
        setActionToast(null);
        actionToastTimerRef.current = null;
      }, targetProjectId ? 5000 : 3200);
    },
    [],
  );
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

  // Canvas viewport state (persisted per project across reloads)
  const readSavedCamera = (pid: string): { pan: { x: number; y: number }; zoom: number } | null => {
    try {
      const raw = localStorage.getItem(`webcanvas_camera_${pid}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { pan?: { x?: number; y?: number }; zoom?: number };
      const x = parsed?.pan?.x;
      const y = parsed?.pan?.y;
      const z = parsed?.zoom;
      if (
        typeof x === 'number' &&
        Number.isFinite(x) &&
        typeof y === 'number' &&
        Number.isFinite(y) &&
        typeof z === 'number' &&
        Number.isFinite(z)
      ) {
        return { pan: { x, y }, zoom: Math.min(2.5, Math.max(0.15, z)) };
      }
    } catch {
      // ignore
    }
    return null;
  };
  const initialCam = useMemo(() => readSavedCamera(projectId), []);
  const [pan, setPan] = useState(initialCam?.pan || { x: 40, y: 40 });
  const [zoom, setZoom] = useState(initialCam?.zoom ?? 0.75);
  const cameraLoadedPidRef = useRef(projectId);

  useEffect(() => {
    if (cameraLoadedPidRef.current !== projectId) {
      cameraLoadedPidRef.current = projectId;
      const saved = readSavedCamera(projectId);
      setPan(saved?.pan || { x: 40, y: 40 });
      setZoom(saved?.zoom ?? 0.75);
      return;
    }
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(
          `webcanvas_camera_${projectId}`,
          JSON.stringify({ pan, zoom }),
        );
      } catch {
        // ignore
      }
    }, 150);
  return () => window.clearTimeout(timer);
  }, [projectId, pan, zoom]);

  const canvasRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const groupShortcutRef = useRef<{
    groupSelected: () => void;
    ungroupSelected: () => void;
  } | null>(null);
  const reorderGroupMemberRef = useRef<((dir: -1 | 1) => boolean) | null>(null);
  const latestCursorRef = useRef<{ x: number; y: number } | null>(null);
  const latestViewportRef = useRef<{ viewX: number; viewY: number; zoom: number } | null>(null);
  const peerViewportsRef = useRef<Record<string, { viewX: number; viewY: number; zoom: number }>>({});
  const followingPeerIdRef = useRef<string | null>(null);
  followingPeerIdRef.current = followingPeerId;
  const activePeersCountRef = useRef<number>(1);
  activePeersCountRef.current = presenceCount;
  const projectUpdatedAtRef = useRef<string | undefined>(undefined);
  const lastLocalMutationRef = useRef<number>(0);
  const inFlightPersistCountRef = useRef<number>(0);
  const persistQueueRef = useRef<Promise<void>>(Promise.resolve());
  const debouncedSaveTimerRef = useRef<number | null>(null);
  const knownCommentStateRef = useRef<Map<string, number>>(new Map());
  const knownCommentProjectIdRef = useRef<string | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const userNameRef = useRef(userName);
  userNameRef.current = userName;
  const userColorRef = useRef(userColor);
  userColorRef.current = userColor;
  const projectRef = useRef(project);
  projectRef.current = project;
  const projectIdRef = useRef(projectId);
  projectIdRef.current = projectId;
  const draftPinRef = useRef(draftPin);
  draftPinRef.current = draftPin;
  const [canvasViewportSize, setCanvasViewportSize] = useState({ width: 1200, height: 800 });
  const isPanningRef = useRef(false);
  const panStartRef = useRef({ x: 0, y: 0, origX: 0, origY: 0 });
  const undoStackRef = useRef<
    { frames: WebFrame[]; groups: WebFrameGroup[]; comments: CommentThread[] }[]
  >([]);
  const redoStackRef = useRef<
    { frames: WebFrame[]; groups: WebFrameGroup[]; comments: CommentThread[] }[]
  >([]);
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

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const updateSize = () => {
      setCanvasViewportSize({ width: el.clientWidth, height: el.clientHeight });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
  return () => ro.disconnect();
  }, []);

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

  const persistViaHttp = useCallback((nextProject: ProjectData) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) return;
    lastLocalMutationRef.current = Date.now();
    inFlightPersistCountRef.current += 1;
    persistQueueRef.current = persistQueueRef.current
      .then(async () => {
        const r = await fetch(`/api/projects/${encodeURIComponent(nextProject.id)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: nextProject.name,
            frames: nextProject.frames,
            groups: nextProject.groups || [],
            comments: nextProject.comments,
          }),
        });
        if (!r.ok) return;
        const updated = (await r.json()) as ProjectData;
        if (updated?.updatedAt) {
          projectUpdatedAtRef.current = updated.updatedAt;
        }
      })
      .catch(() => {})
      .finally(() => {
        inFlightPersistCountRef.current = Math.max(0, inFlightPersistCountRef.current - 1);
        lastLocalMutationRef.current = Date.now();
      });
  }, []);

  const persistAtomicOp = useCallback(
    (targetId: string, payload: Record<string, unknown>) => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) return;
      lastLocalMutationRef.current = Date.now();
      // Coalesce high-frequency frame:update calls during drag into a single trailing PUT snapshot
      if (payload.op === 'frame:update') {
        if (debouncedSaveTimerRef.current !== null) {
          window.clearTimeout(debouncedSaveTimerRef.current);
        }
        debouncedSaveTimerRef.current = window.setTimeout(() => {
          debouncedSaveTimerRef.current = null;
          const latest = projectRef.current;
          if (latest && latest.id === targetId) {
            persistViaHttp(latest);
          }
        }, 250);
        return;
      }
      // Serialize structural ops (groups, comments, add/delete) to eliminate Redis lost-update races
      if (debouncedSaveTimerRef.current !== null) {
        window.clearTimeout(debouncedSaveTimerRef.current);
        debouncedSaveTimerRef.current = null;
      }
      if (payload.op === 'group:upsert' || payload.op === 'group:delete') {
        const latest = projectRef.current;
        if (latest && latest.id === targetId) {
          persistViaHttp(latest);
          return;
        }
      }
      inFlightPersistCountRef.current += 1;
      persistQueueRef.current = persistQueueRef.current
        .then(async () => {
          const r = await fetch(`/api/projects/${encodeURIComponent(targetId)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (!r.ok) return;
          const updated = (await r.json()) as ProjectData;
          if (updated?.updatedAt) {
            projectUpdatedAtRef.current = updated.updatedAt;
          }
        })
        .catch(() => {})
        .finally(() => {
          inFlightPersistCountRef.current = Math.max(0, inFlightPersistCountRef.current - 1);
          lastLocalMutationRef.current = Date.now();
        });
    },
    [persistViaHttp],
  );

  const pushUndoSnapshot = useCallback((proj: ProjectData | null) => {
    if (!proj) return;
    redoStackRef.current = [];
    undoStackRef.current = [
      ...undoStackRef.current.slice(-29),
      {
        frames: proj.frames.map((f) => ({ ...f })),
        groups: (proj.groups || []).map((g) => ({
          ...g,
          frameIds: [...g.frameIds],
          savedPositions: g.savedPositions ? { ...g.savedPositions } : undefined,
        })),
        comments: proj.comments.map((c) => ({ ...c, replies: [...c.replies] })),
      },
    ];
  }, []);

  const applySnapshot = useCallback(
    (snapshot: {
      frames: WebFrame[];
      groups: WebFrameGroup[];
      comments: CommentThread[];
    }) => {
      if (!project) return;
      const restored: ProjectData = {
        ...project,
        frames: snapshot.frames,
        groups: snapshot.groups,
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
          groups: snapshot.groups,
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
        groups: (project.groups || []).map((g) => ({
          ...g,
          frameIds: [...g.frameIds],
          savedPositions: g.savedPositions ? { ...g.savedPositions } : undefined,
        })),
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
        groups: (project.groups || []).map((g) => ({
          ...g,
          frameIds: [...g.frameIds],
          savedPositions: g.savedPositions ? { ...g.savedPositions } : undefined,
        })),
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
    const isSameProject = knownCommentProjectIdRef.current === project.id;

    if (isSameProject) {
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
    knownCommentProjectIdRef.current = project.id;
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
    },
    [identity.clientId, applyFollowViewport],
  );

  const handleResetSelection = useCallback(() => {
    setSelectedFrameIds([]);
    setActiveCommentId(null);
    setDraftPin(null);
  }, []);

  useProjectSync({
    projectId,
    clientId: identity.clientId,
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
    onResetSelection: handleResetSelection,
  });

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
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowQuickSearch((v) => !v);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === '\\') {
        e.preventDefault();
        if (rightSidebarOpen) {
          window.dispatchEvent(new CustomEvent('wc:close-comments'));
        } else {
          setRightSidebarOpen(true);
        }
        return;
      }
      if (e.key === 'Escape') {
        setDraftPin(null);
        setActiveCommentId(null);
        setSelectedGroupId(null);
        setEnteredGroupId(null);
        setSelectedFrameIds([]);
        setContextMenu(null);
        setGroupContextMenu(null);
        setShowQuickSearch(false);
        setTool('select');
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const dir: -1 | 1 = e.key === 'ArrowLeft' ? -1 : 1;
        if (reorderGroupMemberRef.current?.(dir)) {
          e.preventDefault();
          return;
        }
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
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        const proj = projectRef.current;
        if (!proj) return;
        e.preventDefault();
        const enteredId = enteredGroupIdRef.current;
        if (enteredId) {
          const group = (proj.groups || []).find((g) => g.id === enteredId);
          if (group) {
            setSelectedFrameIds(group.frameIds.filter((id) => proj.frames.some((f) => f.id === id)));
            return;
          }
        }
        setSelectedFrameIds(proj.frames.map((f) => f.id));
        return;
      }
      if ((e.key === '[' || e.key === ']') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const pending = (projectRef.current?.comments || []).filter((c) => !c.resolved);
        if (pending.length === 0) return;
        e.preventDefault();
        const curIdx = pending.findIndex((c) => c.id === activeCommentId);
        const nextIdx =
          e.key === ']'
            ? curIdx < 0
              ? 0
              : (curIdx + 1) % pending.length
            : curIdx <= 0
              ? pending.length - 1
              : curIdx - 1;
        focusComment(pending[nextIdx]);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && !e.shiftKey) {
        const proj = projectRef.current;
        if (!proj || selectedFrameIds.length === 0) return;
        const target = proj.frames.find(
          (f) => f.id === selectedFrameIds[selectedFrameIds.length - 1],
        );
        if (!target) return;
        e.preventDefault();
        handleDuplicateFrame(target, normalizeViewportPreset(target.preset));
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
      } else if (e.shiftKey && e.code === 'Digit1') {
        e.preventDefault();
        fitToScreenRef.current?.();
      } else if (e.shiftKey && e.code === 'Digit0') {
        e.preventDefault();
        setZoom(1);
      } else if (e.key === '?') {
        e.preventDefault();
        setShowShortcutsModal((v) => !v);
      } else if (e.shiftKey && e.code === 'Digit2' && selectedFrameIds.length > 0) {
        const target = projectRef.current?.frames.find(
          (f) => f.id === selectedFrameIds[selectedFrameIds.length - 1],
        );
        if (target) {
          e.preventDefault();
          zoomToFrameRef.current?.(target);
        }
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
  }, [selectedFrameIds, activeCommentId, draftPin, tool, rightSidebarOpen, sendWs, persistAtomicOp, projectId, project, pushUndoSnapshot, handleUndo, handleRedo, selectTool]);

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
    if (effectiveTool === 'select' && e.button === 0 && !e.shiftKey) {
      setSelectedGroupId(null);
        setEnteredGroupId(null);
    }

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

      const computeHits = (box: { x: number; y: number; width: number; height: number }) => {
        const hitFrames = new Set<string>();
        const hitGroups = new Set<string>();
        if (!project || (box.width < 4 && box.height < 4)) {
          return { hitFrames, hitGroups };
        }
        const bRight = box.x + box.width;
        const bBottom = box.y + box.height;
        for (const f of project.frames) {
          const span = getFrameSpan(f);
          const interW = Math.min(bRight, f.x + span.w) - Math.max(box.x, f.x);
          const interH = Math.min(bBottom, f.y + span.h) - Math.max(box.y, f.y);
          if (interW > 0 && interH > 0) {
            hitFrames.add(f.id);
          }
        }
        for (const g of project.groups || []) {
          const members = project.frames.filter((f) => g.frameIds.includes(f.id));
          if (members.length < 2) continue;
          const gx1 = Math.min(...members.map((f) => f.x)) - 40;
          const gy1 = Math.min(...members.map((f) => f.y)) - 78;
          const gx2 = Math.max(...members.map((f) => f.x + getFrameSpan(f).w)) + 40;
          const gy2 = Math.max(...members.map((f) => f.y + getFrameSpan(f).h)) + 40;
          const interW = Math.min(bRight, gx2) - Math.max(box.x, gx1);
          const interH = Math.min(bBottom, gy2) - Math.max(box.y, gy1);
          if (interW > 0 && interH > 0) {
            hitGroups.add(g.id);
          }
        }
        return { hitFrames, hitGroups };
      };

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
        const { hitFrames, hitGroups } = computeHits(latestBox);
        setPreSelectedFrameIds(hitFrames);
        setPreSelectedGroupIds(hitGroups);
      };

      const cleanup = () => {
        targetEl.removeEventListener('pointermove', onMove);
        targetEl.removeEventListener('pointerup', cleanup);
        targetEl.removeEventListener('pointercancel', cleanup);
        if (targetEl.hasPointerCapture(e.pointerId)) {
          targetEl.releasePointerCapture(e.pointerId);
        }
        setSelectDragBox(null);
        setPreSelectedFrameIds(new Set());
        setPreSelectedGroupIds(new Set());
        if (latestBox.width >= 6 && latestBox.height >= 6 && project) {
          const { hitFrames, hitGroups } = computeHits(latestBox);
          const hitIds = Array.from(hitFrames);
          setSelectedFrameIds((prev) =>
            additive ? Array.from(new Set([...prev, ...hitIds])) : hitIds,
          );
          if (hitGroups.size === 1 && hitFrames.size === 0) {
            setSelectedGroupId(Array.from(hitGroups)[0]);
          }
        } else if (!additive) {
          setSelectedFrameIds([]);
          setSelectedGroupId(null);
        setEnteredGroupId(null);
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
    presets: Array<Exclude<ViewportPreset, 'custom'>>;
    useProxy: boolean;
  }) => {
    if (!project || data.presets.length === 0) return;
    const getFrameWidthSpan = (f: WebFrame) =>
      f.hasMobile ? f.width + (f.mobileWidth || 390) + 120 : f.width;
    const maxX = project.frames.reduce((acc, f) => Math.max(acc, f.x + getFrameWidthSpan(f)), 0);
    const gap = 80;
    let cursorX = project.frames.length === 0 ? 120 : maxX + gap;

    const newFrames: WebFrame[] = data.presets.map((preset) => {
      const dims = VIEWPORT_PRESETS[preset];
      const presetLabel = preset.charAt(0).toUpperCase() + preset.slice(1);
      const frame: WebFrame = {
        id: `frame-${Math.random().toString(36).slice(2, 8)}`,
        title: data.presets.length > 1 ? `${data.title} — ${presetLabel}` : data.title,
        url: data.url,
        x: cursorX,
        y: 120,
        width: dims.width,
        height: dims.height,
        preset,
        useProxy: data.useProxy,
        hasMobile: false,
        mobileWidth: VIEWPORT_PRESETS.mobile.width,
        mobileHeight: VIEWPORT_PRESETS.mobile.height,
      };
      cursorX += dims.width + 60;
      return frame;
    });

    pushUndoSnapshot(project);
    const nextProject = { ...project, frames: [...project.frames, ...newFrames] };
    setProject(nextProject);
    for (const f of newFrames) {
      sendWs({ type: 'frame:add', frame: f });
      persistAtomicOp(project.id, { op: 'frame:add', frame: f });
    }
    setSelectedFrameId(newFrames[0].id);
    setShowAddModal(false);
  };

  const getFrameSpan = useCallback((f: WebFrame) => ({
    w: f.width + (f.hasMobile ? (f.mobileWidth || 390) + 120 : 0),
    h:
      Math.max(f.height, f.hasMobile ? f.mobileHeight || 844 : 0) +
      (f.url === 'image://local' ? 0 : f.hasMobile ? 162 : f.width < 680 ? 79 : 45),
  }), []);

  const GROUP_PAD_X = 40;
  const GROUP_PAD_TOP = 78;
  const GROUP_PAD_BOTTOM = 40;
  const GROUP_GAP = 40;
  const DETACH_OVERFLOW_PX = 55;
  const DETACH_OUTSIDE_PCT = 0.5;
  const ELASTIC_RESISTANCE = 0.55;

  const getGroupBounds = useCallback(
    (members: WebFrame[], expand = 0) => ({
      minX: Math.min(...members.map((f) => f.x)) - GROUP_PAD_X - expand,
      minY: Math.min(...members.map((f) => f.y)) - GROUP_PAD_TOP - expand,
      maxX: Math.max(...members.map((f) => f.x + getFrameSpan(f).w)) + GROUP_PAD_X + expand,
      maxY: Math.max(...members.map((f) => f.y + getFrameSpan(f).h)) + GROUP_PAD_BOTTOM + expand,
    }),
    [getFrameSpan],
  );

  const computeHorizontalSlot = useCallback(
    (otherMembers: WebFrame[], dragged: WebFrame) => {
      const ordered = [...otherMembers, dragged].sort(
        (a, b) => a.x + getFrameSpan(a).w / 2 - (b.x + getFrameSpan(b).w / 2),
      );
      const anchorX = Math.min(...otherMembers.map((f) => f.x));
      const anchorY = Math.min(...otherMembers.map((f) => f.y));
      let cursorX = anchorX;
      const movedMap = new Map<string, WebFrame>();
      let slotBox: { x: number; y: number; width: number; height: number } | null = null;
      for (const m of ordered) {
        const ms = getFrameSpan(m);
        const rx = Math.round(cursorX);
        const ry = Math.round(anchorY);
        movedMap.set(m.id, { ...m, x: rx, y: ry });
        if (m.id === dragged.id) {
          slotBox = { x: rx, y: ry, width: ms.w, height: ms.h };
        }
        cursorX += ms.w + GROUP_GAP;
      }
      return { orderedIds: ordered.map((m) => m.id), movedMap, slotBox };
    },
    [getFrameSpan],
  );

  const findProximityTarget = useCallback(
    (proj: ProjectData, dragged: WebFrame) => {
      const existingGroups = proj.groups || [];
      const dSpan = getFrameSpan(dragged);
      const dLeft = dragged.x;
      const dTop = dragged.y;
      const dRight = dLeft + dSpan.w;
      const dBottom = dTop + dSpan.h;
      // Dynamic proximity in world coords: comfortable ~80px visual distance at any zoom (min 120px world)
      const proximity = Math.min(320, Math.max(120, Math.round(80 / Math.max(0.2, zoom))));

      const hitGroup = existingGroups.find((g) => {
        if (g.frameIds.includes(dragged.id)) return false;
        const members = proj.frames.filter((f) => g.frameIds.includes(f.id));
        if (members.length < 2) return false;
        const gb = getGroupBounds(members, proximity);
  return (
          Math.min(dRight, gb.maxX) - Math.max(dLeft, gb.minX) > 0 &&
          Math.min(dBottom, gb.maxY) - Math.max(dTop, gb.minY) > 0
        );
      });
      if (hitGroup) {
        return {
          kind: 'group' as const,
          group: hitGroup,
          members: proj.frames.filter((f) => hitGroup.frameIds.includes(f.id)),
        };
      }

      const hitFrame = proj.frames.find((other) => {
        if (other.id === dragged.id) return false;
        if (existingGroups.some((g) => g.frameIds.includes(other.id))) return false;
        const oSpan = getFrameSpan(other);
        const iw =
          Math.min(dRight, other.x + oSpan.w + proximity) -
          Math.max(dLeft, other.x - proximity);
        const ih =
          Math.min(dBottom, other.y + oSpan.h + proximity) -
          Math.max(dTop, other.y - proximity);
        return iw > 0 && ih > 0;
      });
      if (hitFrame) {
        return { kind: 'frame' as const, frame: hitFrame };
      }
      return null;
    },
    [getFrameSpan, getGroupBounds, zoom],
  );

  const clearDragGroupVisuals = useCallback(() => {
    setDropTargetFrameId(null);
    setDropTargetGroupId(null);
    setDetachingFrameId(null);
    setDetachingGroupId(null);
    setElasticGroupBox(null);
    setSnapPreviewBox(null);
    dragGroupOrigBoundsRef.current = null;
  }, []);

  const handleFrameDragMove = useCallback(
    (dragged: WebFrame | null) => {
      const proj = projectRef.current;
      if (!dragged || !proj) {
        clearDragGroupVisuals();
        return;
      }
      const existingGroups = proj.groups || [];
      const ownGroup = existingGroups.find((g) => g.frameIds.includes(dragged.id));

      if (ownGroup) {
        setDropTargetFrameId(null);
        setDropTargetGroupId(null);
        if (
          !dragGroupOrigBoundsRef.current ||
          dragGroupOrigBoundsRef.current.frameId !== dragged.id ||
          dragGroupOrigBoundsRef.current.groupId !== ownGroup.id
        ) {
          const allMembers = proj.frames.filter((f) => ownGroup.frameIds.includes(f.id));
          if (allMembers.length > 0) {
            const gb = getGroupBounds(allMembers);
            dragGroupOrigBoundsRef.current = {
              groupId: ownGroup.id,
              frameId: dragged.id,
              ...gb,
            };
          }
        }
        const orig = dragGroupOrigBoundsRef.current;
        if (!orig) return;

        const dSpan = getFrameSpan(dragged);
        const overLeft = Math.max(0, orig.minX - dragged.x);
        const overTop = Math.max(0, orig.minY - dragged.y);
        const overRight = Math.max(0, dragged.x + dSpan.w - orig.maxX);
        const overBottom = Math.max(0, dragged.y + dSpan.h - orig.maxY);
        const maxOverflow = Math.max(overLeft, overTop, overRight, overBottom);
        const interW = Math.max(
          0,
          Math.min(orig.maxX, dragged.x + dSpan.w) - Math.max(orig.minX, dragged.x),
        );
        const interH = Math.max(
          0,
          Math.min(orig.maxY, dragged.y + dSpan.h) - Math.max(orig.minY, dragged.y),
        );
        const outsidePct = 1 - (interW * interH) / Math.max(1, dSpan.w * dSpan.h);
        const otherMembers = proj.frames.filter(
          (f) => ownGroup.frameIds.includes(f.id) && f.id !== dragged.id,
        );
        const overlapsRemainingMember = otherMembers.some((other) => {
          const oSpan = getFrameSpan(other);
          const iw =
            Math.min(dragged.x + dSpan.w, other.x + oSpan.w) - Math.max(dragged.x, other.x);
          const ih =
            Math.min(dragged.y + dSpan.h, other.y + oSpan.h) - Math.max(dragged.y, other.y);
          return iw > 20 && ih > 20;
        });
        const isDetached =
          !overlapsRemainingMember &&
          (maxOverflow > DETACH_OVERFLOW_PX || outsidePct > DETACH_OUTSIDE_PCT);

        setDetachingFrameId(isDetached ? dragged.id : null);
        setDetachingGroupId(isDetached ? ownGroup.id : null);

        if (isDetached) {
          setElasticGroupBox((prev) => (prev === null ? prev : null));
          setSnapPreviewBox((prev) => (prev === null ? prev : null));
        } else {
          if (otherMembers.length > 0) {
            const nextSlot = computeHorizontalSlot(otherMembers, dragged).slotBox;
            setSnapPreviewBox((prev) =>
              prev && nextSlot &&
              prev.x === nextSlot.x &&
              prev.y === nextSlot.y &&
              prev.width === nextSlot.width &&
              prev.height === nextSlot.height
                ? prev
                : nextSlot,
            );
          }
          const left = orig.minX - overLeft * ELASTIC_RESISTANCE;
          const top = orig.minY - overTop * ELASTIC_RESISTANCE;
          const right = orig.maxX + overRight * ELASTIC_RESISTANCE;
          const bottom = orig.maxY + overBottom * ELASTIC_RESISTANCE;
          const nextElastic = {
            groupId: ownGroup.id,
            left,
            top,
            width: right - left,
            height: bottom - top,
          };
          setElasticGroupBox((prev) =>
            prev &&
            prev.groupId === nextElastic.groupId &&
            prev.left === nextElastic.left &&
            prev.top === nextElastic.top &&
            prev.width === nextElastic.width &&
            prev.height === nextElastic.height
              ? prev
              : nextElastic,
          );
        }
        return;
      }

      // Free page dragging: show Drop Target Highlight only (never mutate groups mid-drag)
      setDetachingFrameId((prev) => (prev === null ? prev : null));
      setDetachingGroupId((prev) => (prev === null ? prev : null));
      setElasticGroupBox((prev) => (prev === null ? prev : null));
      dragGroupOrigBoundsRef.current = null;

      const target = findProximityTarget(proj, dragged);
      if (!target) {
        setDropTargetFrameId((prev) => (prev === null ? prev : null));
        setDropTargetGroupId((prev) => (prev === null ? prev : null));
        setSnapPreviewBox((prev) => (prev === null ? prev : null));
        return;
      }

      if (target.kind === 'group') {
        setDropTargetGroupId((prev) => (prev === target.group.id ? prev : target.group.id));
        setDropTargetFrameId((prev) => (prev === null ? prev : null));
        const nextSlot = computeHorizontalSlot(target.members, dragged).slotBox;
        setSnapPreviewBox((prev) =>
          prev && nextSlot &&
          prev.x === nextSlot.x &&
          prev.y === nextSlot.y &&
          prev.width === nextSlot.width &&
          prev.height === nextSlot.height
            ? prev
            : nextSlot,
        );
      } else {
        setDropTargetFrameId((prev) => (prev === target.frame.id ? prev : target.frame.id));
        setDropTargetGroupId((prev) => (prev === null ? prev : null));
        const nextSlot = computeHorizontalSlot([target.frame], dragged).slotBox;
        setSnapPreviewBox((prev) =>
          prev && nextSlot &&
          prev.x === nextSlot.x &&
          prev.y === nextSlot.y &&
          prev.width === nextSlot.width &&
          prev.height === nextSlot.height
            ? prev
            : nextSlot,
        );
      }
    },
    [
      clearDragGroupVisuals,
      getGroupBounds,
      getFrameSpan,
      computeHorizontalSlot,
      findProximityTarget,
    ],
  );

  const handleFrameDragEnd = useCallback(
    (dragged: WebFrame, origPos: { x: number; y: number }) => {
      const origBounds = dragGroupOrigBoundsRef.current;
      clearDragGroupVisuals();
      const proj = projectRef.current;
      if (!proj) return;
      const existingGroups = proj.groups || [];
      const ownGroup = existingGroups.find((g) => g.frameIds.includes(dragged.id));

      if (ownGroup) {
        const otherMembers = proj.frames.filter(
          (f) => ownGroup.frameIds.includes(f.id) && f.id !== dragged.id,
        );
        if (otherMembers.length === 0) return;

        const bounds =
          origBounds ||
          getGroupBounds([...otherMembers, { ...dragged, x: origPos.x, y: origPos.y }]);
        const dSpan = getFrameSpan(dragged);
        const maxOverflow = Math.max(
          0,
          bounds.minX - dragged.x,
          bounds.minY - dragged.y,
          dragged.x + dSpan.w - bounds.maxX,
          dragged.y + dSpan.h - bounds.maxY,
        );
        const interW = Math.max(
          0,
          Math.min(bounds.maxX, dragged.x + dSpan.w) - Math.max(bounds.minX, dragged.x),
        );
        const interH = Math.max(
          0,
          Math.min(bounds.maxY, dragged.y + dSpan.h) - Math.max(bounds.minY, dragged.y),
        );
        const outsidePct = 1 - (interW * interH) / Math.max(1, dSpan.w * dSpan.h);
        const overlapsRemainingMember = otherMembers.some((other) => {
          const oSpan = getFrameSpan(other);
          const iw =
            Math.min(dragged.x + dSpan.w, other.x + oSpan.w) - Math.max(dragged.x, other.x);
          const ih =
            Math.min(dragged.y + dSpan.h, other.y + oSpan.h) - Math.max(dragged.y, other.y);
          return iw > 20 && ih > 20;
        });
        const isOutside =
          !overlapsRemainingMember &&
          (maxOverflow > DETACH_OVERFLOW_PX || outsidePct > DETACH_OUTSIDE_PCT);

        if (isOutside) {
          pushUndoSnapshot(proj);
          const remainingIds = ownGroup.frameIds.filter((id) => id !== dragged.id);
          if (remainingIds.length <= 1) {
            // Only wrap the remaining member(s) in the exit animation, excluding the dragged-out page
            triggerGroupExit(ownGroup, proj.frames.filter((f) => remainingIds.includes(f.id)));
            const nextGroups = existingGroups.filter((g) => g.id !== ownGroup.id);
            projectRef.current = { ...proj, groups: nextGroups };
            setProject((prev) =>
              prev ? { ...prev, groups: (prev.groups || []).filter((g) => g.id !== ownGroup.id) } : prev,
            );
            persistAtomicOp(proj.id, { op: 'group:delete', groupId: ownGroup.id });
            if (selectedGroupIdRef.current === ownGroup.id) setSelectedGroupId(null);
            if (enteredGroupIdRef.current === ownGroup.id) setEnteredGroupId(null);
          } else {
            const updatedGroup: WebFrameGroup = { ...ownGroup, frameIds: remainingIds };
            const nextGroups = existingGroups.map((g) =>
              g.id === updatedGroup.id ? updatedGroup : g,
            );
            projectRef.current = { ...proj, groups: nextGroups };
            setProject((prev) =>
              prev
                ? {
                    ...prev,
                    groups: (prev.groups || []).map((g) =>
                      g.id === updatedGroup.id ? updatedGroup : g,
                    ),
                  }
                : prev,
            );
            persistAtomicOp(proj.id, { op: 'group:upsert', group: updatedGroup });
          }
          return;
        }

        // Dropped inside group: align horizontally with GROUP_GAP (40px)
        const { orderedIds, movedMap } = computeHorizontalSlot(otherMembers, dragged);
        const updatedGroup: WebFrameGroup = { ...ownGroup, frameIds: orderedIds };
        const nextFrames = proj.frames.map((f) => movedMap.get(f.id) || f);
        const nextGroups = existingGroups.map((g) =>
          g.id === updatedGroup.id ? updatedGroup : g,
        );
        projectRef.current = { ...proj, frames: nextFrames, groups: nextGroups };
        setProject((prev) =>
          prev
            ? {
                ...prev,
                frames: prev.frames.map((f) => movedMap.get(f.id) || f),
                groups: (prev.groups || []).map((g) =>
                  g.id === updatedGroup.id ? updatedGroup : g,
                ),
              }
            : prev,
        );
        for (const mf of movedMap.values()) {
          sendWs({ type: 'frame:update', frame: mf });
          persistAtomicOp(proj.id, { op: 'frame:update', frame: mf });
        }
        persistAtomicOp(proj.id, { op: 'group:upsert', group: updatedGroup });
        return;
      }

      // Free page dropped near a group or another free page: commit group & align horizontally
      const target = findProximityTarget(proj, dragged);
      if (!target) return;

      pushUndoSnapshot(proj);
      if (target.kind === 'group') {
        const { orderedIds, movedMap } = computeHorizontalSlot(target.members, dragged);
        const updatedGroup: WebFrameGroup = {
          ...target.group,
          frameIds: orderedIds,
          savedPositions: {
            ...(target.group.savedPositions || {}),
            [dragged.id]: origPos,
          },
        };
        const nextFrames = proj.frames.map((f) => movedMap.get(f.id) || f);
        const nextGroups = existingGroups.map((g) =>
          g.id === updatedGroup.id ? updatedGroup : g,
        );
        projectRef.current = { ...proj, frames: nextFrames, groups: nextGroups };
        setProject((prev) =>
          prev
            ? {
                ...prev,
                frames: prev.frames.map((f) => movedMap.get(f.id) || f),
                groups: (prev.groups || []).map((g) =>
                  g.id === updatedGroup.id ? updatedGroup : g,
                ),
              }
            : prev,
        );
        for (const mf of movedMap.values()) {
          sendWs({ type: 'frame:update', frame: mf });
          persistAtomicOp(proj.id, { op: 'frame:update', frame: mf });
        }
        persistAtomicOp(proj.id, { op: 'group:upsert', group: updatedGroup });
        triggerGroupReceive(updatedGroup.id);
      } else {
        const { orderedIds, movedMap } = computeHorizontalSlot([target.frame], dragged);
        const newGroup: WebFrameGroup = {
          id: `grp-${Math.random().toString(36).slice(2, 8)}`,
          name: 'Group',
          frameIds: orderedIds,
          savedPositions: {
            [target.frame.id]: { x: target.frame.x, y: target.frame.y },
            [dragged.id]: origPos,
          },
        };
        const nextFrames = proj.frames.map((f) => movedMap.get(f.id) || f);
        const nextGroups = [...existingGroups, newGroup];
        projectRef.current = { ...proj, frames: nextFrames, groups: nextGroups };
        setProject((prev) =>
          prev
            ? {
                ...prev,
                frames: prev.frames.map((f) => movedMap.get(f.id) || f),
                groups: [...(prev.groups || []), newGroup],
              }
            : prev,
        );
        for (const mf of movedMap.values()) {
          sendWs({ type: 'frame:update', frame: mf });
          persistAtomicOp(proj.id, { op: 'frame:update', frame: mf });
        }
        persistAtomicOp(proj.id, { op: 'group:upsert', group: newGroup });
        triggerGroupReceive(newGroup.id);
      }
    },
    [
      clearDragGroupVisuals,
      getGroupBounds,
      getFrameSpan,
      computeHorizontalSlot,
      findProximityTarget,
      pushUndoSnapshot,
      sendWs,
      persistAtomicOp,
      triggerGroupReceive,
      triggerGroupExit,
    ],
  );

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
      cursorX += getFrameSpan(t).w + 40;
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
    showActionToast(`Grupo "${newGroup.name}" creado con ${targets.length} páginas`, 'info');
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

  const handleSetGroupColor = (groupId: string, color: string) => {
    if (!project) return;
    const target = (project.groups || []).find((g) => g.id === groupId);
    if (!target) return;
    const updated: WebFrameGroup = { ...target, color };
    setProject({
      ...project,
      groups: (project.groups || []).map((g) => (g.id === groupId ? updated : g)),
    });
    persistAtomicOp(project.id, { op: 'group:upsert', group: updated });
  };

  const handleMoveFrameToGroup = (frameId: string, targetGroupId: string | null) => {
    if (!project) return;
    const groups = project.groups || [];
    const sourceGroup = groups.find((g) => g.frameIds.includes(frameId));
    if ((sourceGroup?.id ?? null) === targetGroupId) return;

    pushUndoSnapshot(project);
    const ops: Array<{ op: 'group:upsert'; group: WebFrameGroup } | { op: 'group:delete'; groupId: string }> = [];
    const nextGroups: WebFrameGroup[] = [];

    for (const g of groups) {
      if (g.id === sourceGroup?.id) {
        const remaining = g.frameIds.filter((id) => id !== frameId);
        if (remaining.length <= 1) {
          ops.push({ op: 'group:delete', groupId: g.id });
          if (selectedGroupIdRef.current === g.id) setSelectedGroupId(null);
          if (enteredGroupIdRef.current === g.id) setEnteredGroupId(null);
        } else {
          const updated = { ...g, frameIds: remaining };
          nextGroups.push(updated);
          ops.push({ op: 'group:upsert', group: updated });
        }
      } else if (targetGroupId && g.id === targetGroupId) {
        const updated = { ...g, frameIds: [...g.frameIds, frameId] };
        nextGroups.push(updated);
        ops.push({ op: 'group:upsert', group: updated });
      } else {
        nextGroups.push(g);
      }
    }

    const nextProject = { ...project, groups: nextGroups };
    projectRef.current = nextProject;
    setProject(nextProject);
    for (const op of ops) {
      persistAtomicOp(project.id, op);
    }
  };

  const handleUngroup = (groupId: string) => {
    if (!project) return;
    const groups = project.groups || [];
    const target = groups.find((g) => g.id === groupId);
    if (!target) return;
    pushUndoSnapshot(project);
    triggerGroupExit(
      target,
      project.frames.filter((f) => target.frameIds.includes(f.id)),
    );

    // Keep pages right where they currently are when ungrouping
    const nextGroups = groups.filter((g) => g.id !== groupId);
    projectRef.current = { ...project, groups: nextGroups };
    setProject((prev) =>
      prev ? { ...prev, groups: (prev.groups || []).filter((g) => g.id !== groupId) } : prev,
    );
    if (selectedGroupIdRef.current === groupId) setSelectedGroupId(null);
    if (enteredGroupIdRef.current === groupId) setEnteredGroupId(null);
    persistAtomicOp(project.id, { op: 'group:delete', groupId });
  };

  reorderGroupMemberRef.current = (dir: -1 | 1): boolean => {
    const proj = projectRef.current;
    if (!proj || selectedFrameIds.length !== 1) return false;
    const frameId = selectedFrameIds[0];
    const group = (proj.groups || []).find((g) => g.frameIds.includes(frameId));
    if (!group || group.frameIds.length < 2) return false;
    const orderedFrames = group.frameIds
      .map((id) => proj.frames.find((f) => f.id === id))
      .filter((f): f is WebFrame => Boolean(f))
      .sort((a, b) => a.x - b.x);
    const curIdx = orderedFrames.findIndex((f) => f.id === frameId);
    const nextIdx = curIdx + dir;
    if (curIdx < 0 || nextIdx < 0 || nextIdx >= orderedFrames.length) return true;

    pushUndoSnapshot(proj);
    const swapped = [...orderedFrames];
    [swapped[curIdx], swapped[nextIdx]] = [swapped[nextIdx], swapped[curIdx]];

    const anchorX = Math.min(...orderedFrames.map((f) => f.x));
    const anchorY = Math.min(...orderedFrames.map((f) => f.y));
    let cursorX = anchorX;
    const movedMap = new Map<string, WebFrame>();
    for (const m of swapped) {
      movedMap.set(m.id, { ...m, x: Math.round(cursorX), y: Math.round(anchorY) });
      cursorX += getFrameSpan(m).w + GROUP_GAP;
    }

    const updatedGroup: WebFrameGroup = {
      ...group,
      frameIds: swapped.map((m) => m.id),
    };
    const nextFrames = proj.frames.map((f) => movedMap.get(f.id) || f);
    const nextGroups = (proj.groups || []).map((g) =>
      g.id === updatedGroup.id ? updatedGroup : g,
    );
    projectRef.current = { ...proj, frames: nextFrames, groups: nextGroups };
    setProject((prev) =>
      prev
        ? {
            ...prev,
            frames: prev.frames.map((f) => movedMap.get(f.id) || f),
            groups: (prev.groups || []).map((g) =>
              g.id === updatedGroup.id ? updatedGroup : g,
            ),
          }
        : prev,
    );
    for (const mf of movedMap.values()) {
      sendWs({ type: 'frame:update', frame: mf });
      persistAtomicOp(proj.id, { op: 'frame:update', frame: mf });
    }
    persistAtomicOp(proj.id, { op: 'group:upsert', group: updatedGroup });
    return true;
  };

  groupShortcutRef.current = {
    groupSelected: handleGroupSelectedFrames,
    ungroupSelected: () => {
      if (!project) return;
      const groups = project.groups || [];
      const targetGroup =
        (selectedGroupId ? groups.find((g) => g.id === selectedGroupId) : undefined) ||
        groups.find((g) => g.frameIds.some((id) => selectedFrameIds.includes(id)));
      if (targetGroup) {
        handleUngroup(targetGroup.id);
        setSelectedGroupId(null);
        setEnteredGroupId(null);
      }
    },
  };

  const handleGroupHeaderPointerDown = (
    group: WebFrameGroup,
    e: React.PointerEvent,
  ) => {
    if (effectiveTool === 'hand' || e.button !== 0) return;
    e.stopPropagation();
    // Single click selects the group (for Ctrl+Shift+G, color, rename, drag) without entering it
    setSelectedGroupId(group.id);
    if (enteredGroupIdRef.current !== group.id) {
      setEnteredGroupId(null);
      setSelectedFrameIds([]);
    }
    const startX = e.clientX;
    const startY = e.clientY;
    let prevDx = 0;
    let prevDy = 0;
    let didDrag = false;

    const onMove = (ev: PointerEvent) => {
      if (!didDrag && Math.hypot(ev.clientX - startX, ev.clientY - startY) < 4) return;
      if (!didDrag) {
        didDrag = true;
        setDraggingGroupId(group.id);
      }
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
      setDraggingGroupId(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleUpdateFrame = useCallback((updated: WebFrame) => {
    const now = Date.now();
    if (now - lastDragSnapshotRef.current > 800) {
      pushUndoSnapshot(projectRef.current);
    }
    lastDragSnapshotRef.current = now;

    const curProj = projectRef.current;
    const shiftedSiblings: WebFrame[] = [];
    const movedComments: CommentThread[] = [];
    if (curProj) {
      const oldFrame = curProj.frames.find((f) => f.id === updated.id);
      const group = (curProj.groups || []).find((g) => g.frameIds.includes(updated.id));
      const deltaSpanW = oldFrame
        ? getFrameSpan(updated).w - getFrameSpan(oldFrame).w
        : 0;

      // Reposition pinned comments proportionally when a page changes size / viewport
      let nextComments = curProj.comments;
      if (oldFrame && oldFrame.width > 0 && updated.width > 0) {
        const isImg = updated.url === 'image://local';
        const mainWidthChanged = updated.width !== oldFrame.width;
        const mainHeightChanged = isImg && oldFrame.height > 0 && updated.height !== oldFrame.height;
        const oldPad = oldFrame.hasMobile ? 40 : 0;
        const newPad = updated.hasMobile ? 40 : 0;
        const oldMobW = oldFrame.mobileWidth || 390;
        const newMobW = updated.mobileWidth || 390;
        const mobChanged =
          Boolean(updated.hasMobile) &&
          (oldFrame.width !== updated.width || oldMobW !== newMobW || oldPad !== newPad);

        if (mainWidthChanged || mainHeightChanged || mobChanged) {
          const scaleX = updated.width / oldFrame.width;
          const scaleY = isImg && oldFrame.height > 0 ? updated.height / oldFrame.height : 1;
          const oldMobOrigin = oldFrame.width + oldPad * 2;
          const newMobOrigin = updated.width + newPad * 2;
          const mobScaleX = oldMobW > 0 ? newMobW / oldMobW : 1;

          nextComments = curProj.comments.map((c) => {
            if (c.frameId !== updated.id) return c;
            const vp = c.viewport || 'main';
            if (vp === 'mobile' && mobChanged) {
              const relX = c.x - oldMobOrigin;
              const nextX = Math.round(newMobOrigin + Math.max(0, Math.min(newMobW, relX * mobScaleX)));
              const nextW = c.width ? Math.max(24, Math.round(c.width * mobScaleX)) : c.width;
              if (nextX !== c.x || nextW !== c.width) {
                const moved = { ...c, x: nextX, width: nextW };
                movedComments.push(moved);
                return moved;
              }
              return c;
            }
            if (vp === 'main' && (mainWidthChanged || mainHeightChanged)) {
              const relX = c.x - oldPad;
              const nextX = Math.round(newPad + Math.max(0, Math.min(updated.width, relX * scaleX)));
              const nextW = c.width ? Math.max(24, Math.round(c.width * scaleX)) : c.width;
              const nextY = mainHeightChanged
                ? Math.round(Math.max(0, Math.min(updated.height, c.y * scaleY)))
                : c.y;
              const nextH =
                mainHeightChanged && c.height
                  ? Math.max(24, Math.round(c.height * scaleY))
                  : c.height;
              if (
                nextX !== c.x ||
                nextY !== c.y ||
                nextW !== c.width ||
                nextH !== c.height
              ) {
                const moved = { ...c, x: nextX, y: nextY, width: nextW, height: nextH };
                movedComments.push(moved);
                return moved;
              }
            }
            return c;
          });
        }
      }

      if (oldFrame && group && deltaSpanW !== 0) {
        const shiftIds = new Set(
          curProj.frames
            .filter((f) => group.frameIds.includes(f.id) && f.id !== updated.id && f.x >= oldFrame.x)
            .map((f) => f.id),
        );
        const nextFrames = curProj.frames.map((f) => {
          if (f.id === updated.id) return updated;
          if (shiftIds.has(f.id)) {
            const shifted = { ...f, x: Math.round(f.x + deltaSpanW) };
            shiftedSiblings.push(shifted);
            return shifted;
          }
          return f;
        });
        const nextProject = { ...curProj, frames: nextFrames, comments: nextComments };
        projectRef.current = nextProject;
        setProject(nextProject);
      } else {
        const nextProject = {
          ...curProj,
          frames: curProj.frames.map((f) => (f.id === updated.id ? updated : f)),
          comments: nextComments,
        };
        projectRef.current = nextProject;
        setProject(nextProject);
      }
    } else {
      setProject((prev) =>
        prev
          ? { ...prev, frames: prev.frames.map((f) => (f.id === updated.id ? updated : f)) }
          : prev,
      );
    }
    window.queueMicrotask(() => {
      sendWs({ type: 'frame:update', frame: updated });
      persistAtomicOp(projectIdRef.current, { op: 'frame:update', frame: updated });
      for (const sibling of shiftedSiblings) {
        sendWs({ type: 'frame:update', frame: sibling });
        persistAtomicOp(projectIdRef.current, { op: 'frame:update', frame: sibling });
      }
      for (const mc of movedComments) {
        sendWs({ type: 'comment:update', comment: mc });
        persistAtomicOp(projectIdRef.current, { op: 'comment:update', comment: mc });
      }
    });
  }, [pushUndoSnapshot, sendWs, persistAtomicOp]);

  const handleDeleteFrame = useCallback((frameId: string) => {
    pushUndoSnapshot(projectRef.current);
    setProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        frames: prev.frames.filter((f) => f.id !== frameId),
        comments: prev.comments.filter((c) => c.frameId !== frameId),
      };
    });
    sendWs({ type: 'frame:delete', frameId });
    persistAtomicOp(projectIdRef.current, { op: 'frame:delete', frameId });
  }, [pushUndoSnapshot, sendWs, persistAtomicOp]);

  const handleDuplicateFrame = useCallback((
    source: WebFrame,
    targetPreset: Exclude<ViewportPreset, 'custom'>,
  ) => {
    const proj = projectRef.current;
    if (!proj) return;
    pushUndoSnapshot(proj);
    const dims = VIEWPORT_PRESETS[targetPreset];
    const baseName = source.title.replace(/\s*—\s*(Desktop|Tablet|Mobile)$/i, '');
    const presetLabel =
      targetPreset.charAt(0).toUpperCase() + targetPreset.slice(1);
    const { frame: cloned } = cloneFrameWithComments(source, EMPTY_COMMENTS, {
      title: `${baseName} — ${presetLabel}`,
      x: source.x + source.width,
      y: source.y,
      width: dims.width,
      height: dims.height,
      preset: targetPreset,
    });
    setProject({ ...proj, frames: [...proj.frames, cloned] });
    sendWs({ type: 'frame:add', frame: cloned });
    persistAtomicOp(proj.id, { op: 'frame:add', frame: cloned });
    setSelectedFrameId(cloned.id);
    showActionToast(
      lang === 'en' ? `Page duplicated: ${cloned.title}` : `Página duplicada: ${cloned.title}`,
      'success',
    );
  }, [pushUndoSnapshot, sendWs, persistAtomicOp, setSelectedFrameId, showActionToast, lang]);

  const copyClonedPayloadsToProject = useCallback(
    async (
      targetProjectId: string,
      frames: WebFrame[],
      comments: CommentThread[],
      group?: WebFrameGroup,
    ) => {
      const endpoint = `/api/projects/${encodeURIComponent(targetProjectId)}`;
      for (const frame of frames) {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ op: 'frame:add', frame }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
      }
      for (const comment of comments) {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ op: 'comment:add', comment }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
      }
      if (group) {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ op: 'group:upsert', group }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
      }
      await fetchProjects();
    },
    [fetchProjects],
  );

  const handleCopyFrameToProject = useCallback(async (
    source: WebFrame,
    targetProjectId: string,
  ) => {
    const proj = projectRef.current;
    if (!proj || !targetProjectId || targetProjectId === proj.id) return;
    const { frame: clonedFrame, comments: clonedComments } = cloneFrameWithComments(
      source,
      proj.comments,
    );
    try {
      await copyClonedPayloadsToProject(targetProjectId, [clonedFrame], clonedComments);
      const targetName =
        projectsList.find((p) => p.id === targetProjectId)?.name || targetProjectId;
      showActionToast(
        `Página "${source.title}" copiada a "${targetName}"` +
          (clonedComments.length > 0 ? ` (${clonedComments.length} comentarios)` : ''),
        'success',
        targetProjectId,
      );
    } catch (err) {
      console.error('Error copying frame to project:', err);
      showActionToast('No se pudo copiar la página al proyecto destino.', 'error');
    }
  }, [copyClonedPayloadsToProject, projectsList, showActionToast]);

  const handleCopyGroupToProject = useCallback(async (
    groupId: string,
    targetProjectId: string,
  ) => {
    const proj = projectRef.current;
    if (!proj || !targetProjectId || targetProjectId === proj.id) return;
    const group = (proj.groups || []).find((g) => g.id === groupId);
    if (!group) return;
    const groupFrames = proj.frames.filter((f) => group.frameIds.includes(f.id));
    if (groupFrames.length === 0) return;

    const idMap = new Map<string, string>();
    const clonedFrames: WebFrame[] = [];
    const clonedComments: CommentThread[] = [];
    for (const f of groupFrames) {
      const { frame: cf, comments: cc } = cloneFrameWithComments(f, proj.comments);
      idMap.set(f.id, cf.id);
      clonedFrames.push(cf);
      clonedComments.push(...cc);
    }

    const remappedSavedPositions = group.savedPositions
      ? Object.fromEntries(
          Object.entries(group.savedPositions)
            .map(([oldId, pos]) => [idMap.get(oldId), pos] as const)
            .filter((entry): entry is [string, { x: number; y: number }] => Boolean(entry[0])),
        )
      : undefined;

    const clonedGroup: WebFrameGroup = {
      id: `grp-${Math.random().toString(36).slice(2, 8)}`,
      name: group.name,
      color: group.color,
      frameIds: clonedFrames.map((f) => f.id),
      savedPositions: remappedSavedPositions,
    };

    try {
      await copyClonedPayloadsToProject(
        targetProjectId,
        clonedFrames,
        clonedComments,
        clonedGroup,
      );
      const targetName =
        projectsList.find((p) => p.id === targetProjectId)?.name || targetProjectId;
      showActionToast(
        `Grupo "${group.name}" (${clonedFrames.length} páginas` +
          (clonedComments.length > 0 ? `, ${clonedComments.length} comentarios` : '') +
          `) copiado a "${targetName}"`,
        'success',
        targetProjectId,
      );
    } catch (err) {
      console.error('Error copying group to project:', err);
      showActionToast('No se pudo copiar el grupo al proyecto destino.', 'error');
    }
  }, [copyClonedPayloadsToProject, projectsList, showActionToast]);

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
    const proj = projectRef.current;
    const parentGroup = proj?.groups?.find((g) => g.frameIds.includes(frameId));
    if (parentGroup && enteredGroupIdRef.current !== parentGroup.id) {
      // Single click on a page inside a closed group selects ONLY the group (for Ctrl+Shift+G)
      setSelectedGroupId(parentGroup.id);
      setSelectedFrameIds([]);
      return;
    }
    setSelectedGroupId(parentGroup?.id || null);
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

  const zoomToFrame = useCallback(
    (frame: WebFrame) => {
      if (!canvasRef.current) return;
      const rect = canvasRef.current.getBoundingClientRect();
      const span = getFrameSpan(frame);
      const pad = 72;
      const nextZoom = Math.min(
        2,
        Math.max(
          0.15,
          Math.min(
            (rect.width - pad * 2) / Math.max(1, span.w),
            (rect.height - pad * 2) / Math.max(1, span.h),
          ),
        ),
      );
      const centerX = frame.x + span.w / 2;
      const centerY = frame.y + span.h / 2;
      setZoom(nextZoom);
      setPan({
        x: Math.round(rect.width / 2 - centerX * nextZoom),
        y: Math.round(rect.height / 2 - centerY * nextZoom),
      });
      setSelectedFrameIds([frame.id]);
      setActiveCommentId(null);
    },
    [getFrameSpan],
  );

  const fitToScreenRef = useRef<(() => void) | null>(null);

  const zoomToFrameRef = useRef<((frame: WebFrame) => void) | null>(null);
  zoomToFrameRef.current = zoomToFrame;

  const focusFrame = (frame: WebFrame) => {
    if (!canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const centerWorldX = frame.x + frame.width / 2;
    const centerWorldY = frame.y + frame.height / 2;
    triggerSmoothCamera();
    setPan({
      x: rect.width / 2 - centerWorldX * zoom,
      y: rect.height / 2 - centerWorldY * zoom,
    });
    setSelectedFrameId(frame.id);
    setActiveCommentId(null);
  };

  const focusGroup = (group: WebFrameGroup, enter = true) => {
    if (!canvasRef.current || !project) return;
    const members = project.frames.filter((f) => group.frameIds.includes(f.id));
    if (members.length === 0) return;
    const minX = Math.min(...members.map((f) => f.x));
    const minY = Math.min(...members.map((f) => f.y));
    const maxX = Math.max(...members.map((f) => f.x + f.width));
    const maxY = Math.max(...members.map((f) => f.y + f.height));
    const rect = canvasRef.current.getBoundingClientRect();
    triggerSmoothCamera();
    setPan({
      x: rect.width / 2 - ((minX + maxX) / 2) * zoom,
      y: rect.height / 2 - ((minY + maxY) / 2) * zoom,
    });
    setSelectedGroupId(group.id);
    setEnteredGroupId(enter ? group.id : null);
    setSelectedFrameIds([]);
    setActiveCommentId(null);
  };

  const handleCreateDraftPin = useCallback((
    frameId: string,
    x: number,
    y: number,
    width?: number,
    height?: number,
    viewport?: 'main' | 'mobile',
    scrollX?: number,
    scrollY?: number,
  ) => {
    setActiveCommentId(null);
    setDraftPin({ frameId, x, y, width, height, viewport, scrollX, scrollY });
  }, []);

  const handleUpdateDraftPin = useCallback(
    (patch: { x?: number; y?: number; width?: number; height?: number }) => {
      setDraftPin((prev) => (prev ? { ...prev, ...patch } : prev));
    },
    [],
  );

  const handleSubmitDraftComment = useCallback((text: string, tag?: CommentTag, images?: string[]) => {
    const dp = draftPinRef.current;
    const proj = projectRef.current;
    if (!dp || !proj) return;
    const newComment: CommentThread = {
      id: `c-${Math.random().toString(36).slice(2, 8)}`,
      frameId: dp.frameId,
      x: dp.x,
      y: dp.y,
      width: dp.width,
      height: dp.height,
      viewport: dp.viewport,
      scrollX: dp.scrollX,
      scrollY: dp.scrollY,
      author: userNameRef.current,
      color: userColorRef.current,
      text,
      images: images && images.length > 0 ? images : undefined,
      tag,
      resolved: false,
      createdAt: new Date().toISOString(),
      replies: [],
    };
    const nextProject = { ...proj, comments: [...proj.comments, newComment] };
    setProject(nextProject);
    sendWs({ type: 'comment:add', comment: newComment });
    persistAtomicOp(proj.id, { op: 'comment:add', comment: newComment });
    setDraftPin(null);
    setActiveCommentId(newComment.id);
    setTool('select');
  }, [sendWs, persistAtomicOp]);

  const handleReplyComment = useCallback((commentId: string, text: string, images?: string[]) => {
    const proj = projectRef.current;
    if (!proj) return;
    const target = proj.comments.find((c) => c.id === commentId);
    if (!target) return;
    const newReply = {
      id: `r-${Math.random().toString(36).slice(2, 8)}`,
      author: userNameRef.current,
      color: userColorRef.current,
      text,
      images: images && images.length > 0 ? images : undefined,
      createdAt: new Date().toISOString(),
    };
    const updated: CommentThread = {
      ...target,
      replies: [...target.replies, newReply],
    };
    const nextComments = proj.comments.map((c) => (c.id === commentId ? updated : c));
    setProject({ ...proj, comments: nextComments });
    sendWs({ type: 'comment:update', comment: updated });
    persistAtomicOp(proj.id, { op: 'comment:reply', commentId, reply: newReply });
  }, [sendWs, persistAtomicOp]);

  const handleToggleResolve = useCallback((commentId: string) => {
    const proj = projectRef.current;
    if (!proj) return;
    const target = proj.comments.find((c) => c.id === commentId);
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
    persistAtomicOp(proj.id, {
      op: 'comment:resolve',
      commentId,
      resolved: updated.resolved,
    });
  }, [sendWs, persistAtomicOp]);

  const handleUpdateComment = useCallback((updated: CommentThread) => {
    setProject((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        comments: prev.comments.map((c) => (c.id === updated.id ? updated : c)),
      };
    });
    sendWs({ type: 'comment:update', comment: updated });
    persistAtomicOp(projectIdRef.current, {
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
  }, [sendWs, persistAtomicOp]);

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
    const targetZoom = Math.min(2.5, Math.max(zoom, 1.15));
    // Open comment popover has constant screen scale: w-72 (288px) -> half = 144px, height ~180px (+ replies)
    // Its anchor offset (left:22px, top:-28px) is in world space, scaled by targetZoom.
    const screenOffsetX = 22 * targetZoom + 144;
    const screenOffsetY =
      -28 * targetZoom + 90 + Math.min(comment.replies.length * 24, 96);
    triggerSmoothCamera();
    setZoom(targetZoom);
    if (comment.frameId === 'canvas') {
      setPan({
        x: rect.width / 2 - comment.x * targetZoom - screenOffsetX,
        y: rect.height / 2 - comment.y * targetZoom - screenOffsetY,
      });
      setSelectedFrameId(null);
      setActiveCommentId(comment.id);
      return;
    }
    const frame = project.frames.find((f) => f.id === comment.frameId);
    if (!frame) return;
    const headerOffsetY = frame.hasMobile ? 92 : 52;
    const pinWorldX = frame.x + comment.x;
    const pinWorldY = frame.y + headerOffsetY + comment.y;
    setPan({
      x: rect.width / 2 - pinWorldX * targetZoom - screenOffsetX,
      y: rect.height / 2 - pinWorldY * targetZoom - screenOffsetY,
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

  const handleCopyShareLink = async (customUrl?: string) => {
    try {
      await navigator.clipboard.writeText(customUrl || window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore
    }
  };

  // Figma-style deep-link target for the currently selected page or group
  const shareSelectionTarget = useMemo(() => {
    if (!project) return null;
    if (selectedFrameIds.length === 1) {
      const f = project.frames.find((item) => item.id === selectedFrameIds[0]);
      if (f) {
        return {
          label: f.title,
          query: `?frame=${encodeURIComponent(f.id)}`,
        };
      }
    }
    if (selectedGroupId) {
      const g = (project.groups || []).find((item) => item.id === selectedGroupId);
      if (g) {
        return {
          label: g.name,
          query: `?group=${encodeURIComponent(g.id)}`,
        };
      }
    }
    return null;
  }, [project, selectedFrameIds, selectedGroupId]);

  // Auto-focus camera once per project load when opening a ?frame= or ?group= deep link
  const deepLinkHandledRef = useRef<string | null>(null);
  useEffect(() => {
    if (!project || deepLinkHandledRef.current === project.id) return;
    const params = new URLSearchParams(window.location.search);
    const frameParam = params.get('frame');
    const groupParam = params.get('group');
    if (!frameParam && !groupParam) {
      deepLinkHandledRef.current = project.id;
      return;
    }
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const fitBox = (minX: number, minY: number, maxX: number, maxY: number) => {
      const bw = Math.max(100, maxX - minX);
      const bh = Math.max(100, maxY - minY);
      const pad = 120;
      const nextZoom = Math.min(
        1.25,
        Math.max(0.18, Math.min((rect.width - pad) / bw, (rect.height - pad) / bh)),
      );
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      triggerSmoothCamera();
      setZoom(nextZoom);
      setPan({
        x: Math.round(rect.width / 2 - cx * nextZoom),
        y: Math.round(rect.height / 2 - cy * nextZoom),
      });
    };

    if (frameParam) {
      const target = project.frames.find((f) => f.id === frameParam);
      if (target) {
        deepLinkHandledRef.current = project.id;
        const parentGroup = (project.groups || []).find((g) =>
          g.frameIds.includes(target.id),
        );
        if (parentGroup) {
          setSelectedGroupId(parentGroup.id);
          setEnteredGroupId(parentGroup.id);
        }
        setSelectedFrameIds([target.id]);
        const span = getFrameSpan(target);
        fitBox(target.x, target.y, target.x + span.w, target.y + span.h);
      }
      return;
    }

    if (groupParam) {
      const targetGroup = (project.groups || []).find((g) => g.id === groupParam);
      if (targetGroup) {
        deepLinkHandledRef.current = project.id;
        const members = project.frames.filter((f) =>
          targetGroup.frameIds.includes(f.id),
        );
        setSelectedGroupId(targetGroup.id);
        setEnteredGroupId(null);
        setSelectedFrameIds([]);
        if (members.length > 0) {
          const gb = getGroupBounds(members);
          fitBox(gb.minX, gb.minY, gb.maxX, gb.maxY);
        }
      }
    }
  }, [project, getFrameSpan, getGroupBounds, triggerSmoothCamera]);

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
    const minX = Math.min(...project.frames.map((f) => f.x));
    const minY = Math.min(...project.frames.map((f) => f.y - 40));
    const maxX = Math.max(...project.frames.map((f) => f.x + getFrameSpan(f).w));
    const maxY = Math.max(...project.frames.map((f) => f.y + getFrameSpan(f).h));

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
  fitToScreenRef.current = fitToScreen;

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

  const visibleCanvasComments = useMemo(() => {
    const all = project?.comments || [];
    if (showResolvedComments) return all;
    return all.filter((c) => !c.resolved);
  }, [project?.comments, showResolvedComments]);

  const commentsByFrame = useMemo(() => {
    const map: Record<string, CommentThread[]> = {};
    for (const c of visibleCanvasComments) {
      if (!map[c.frameId]) map[c.frameId] = [];
      map[c.frameId].push(c);
    }
    return map;
  }, [visibleCanvasComments]);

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

  const addImageBlobToCanvas = useCallback(
    (blob: Blob, rawTitle: string, worldX?: number, worldY?: number) => {
      const proj = projectRef.current;
      if (!proj) return;
      const reader = new FileReader();
      reader.onload = () => {
        const src = String(reader.result || '');
        if (!src) return;
        const img = new Image();
        img.onload = () => {
          const natW = Math.max(1, img.naturalWidth);
          const natH = Math.max(1, img.naturalHeight);
          // Compress/cap very large images so persistence (Redis / JSON) stays fast
          const maxDataW = 1600;
          let finalDataUrl = src;
          if (natW > maxDataW || blob.size > 900 * 1024) {
            const ratio = Math.min(1, maxDataW / natW);
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(natW * ratio);
            canvas.height = Math.round(natH * ratio);
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
              finalDataUrl = canvas.toDataURL('image/webp', 0.86);
            }
          }
          const displayScale = Math.min(1, 960 / natW);
          const frameW = Math.max(180, Math.round(natW * displayScale));
          const frameH = Math.max(120, Math.round(natH * displayScale));
          const rect = canvasRef.current?.getBoundingClientRect();
          const cx =
            typeof worldX === 'number'
              ? worldX
              : rect
                ? (rect.width / 2 - pan.x) / zoom
                : 300;
          const cy =
            typeof worldY === 'number'
              ? worldY
              : rect
                ? (rect.height / 2 - pan.y) / zoom
                : 200;
          const title = rawTitle.replace(/\.[a-z0-9]+$/i, '').trim() || (lang === 'en' ? 'Image' : 'Imagen');
          const newFrame: WebFrame = {
            id: `frame-${Math.random().toString(36).slice(2, 8)}`,
            title,
            url: 'image://local',
            screenshotUrl: finalDataUrl,
            x: Math.round(cx - frameW / 2),
            y: Math.round(cy - frameH / 2),
            width: frameW,
            height: frameH,
            preset: 'custom',
            useProxy: false,
          };
          const current = projectRef.current;
          if (!current) return;
          pushUndoSnapshot(current);
          const nextProj = { ...current, frames: [...current.frames, newFrame] };
          projectRef.current = nextProj;
          setProject(nextProj);
          sendWs({ type: 'frame:add', frame: newFrame });
          persistAtomicOp(current.id, { op: 'frame:add', frame: newFrame });
          setSelectedFrameIds([newFrame.id]);
          showActionToast(
            lang === 'en' ? `Added image "${title}"` : `Imagen "${title}" agregada`,
            'info',
          );
        };
        img.src = src;
      };
      reader.readAsDataURL(blob);
    },
    [pan.x, pan.y, zoom, lang, pushUndoSnapshot, sendWs, persistAtomicOp, showActionToast],
  );

  // Paste images directly onto the canvas with Ctrl+V / Cmd+V
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            addImageBlobToCanvas(blob, lang === 'en' ? 'Pasted image' : 'Imagen pegada');
            return;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [addImageBlobToCanvas, lang]);

  return (
    <div
      data-tool={effectiveTool}
      style={
        devModeOpen
          ? { paddingTop: DEV_TOPBAR_HEIGHT, paddingRight: DEV_PANEL_WIDTH }
          : undefined
      }
      className={`flex flex-col w-screen h-screen bg-[var(--wc-canvas-bg)] text-[var(--wc-text-primary)] overflow-hidden transition-[padding,background-color,color] duration-200 ease-out ${
        canvasTheme === 'light' ? 'theme-light' : 'theme-dark'
      }`}
    >
      <TopHeader
        projectId={projectId}
        projectName={project?.name || ''}
        joinIdInput={joinIdInput}
        userName={userName}
        userColor={userColor}
        selfClientId={identity.clientId}
        presenceCount={presenceCount}
        activePeers={activePeers}
        followingPeerId={followingPeerId}
        copiedLink={copiedLink}
        shareSelectionTarget={shareSelectionTarget}
        zoom={zoom}
        canvasTheme={canvasTheme}
        soundEnabled={soundEnabled}
        mentionNotifications={mentionNotifications}
        unreadMentionsCount={unreadMentionsCount}
        seenMentionIds={seenMentionIds}
        onChangeProjectNameLocal={(name) => {
          setProject((p) => (p ? { ...p, name } : p));
          setProjectsList((prev) =>
            prev.map((p) => (p.id === projectId ? { ...p, name } : p)),
          );
          sendWs({ type: 'project:rename', name });
        }}
        onCommitProjectName={(trimmed) => handleRenameProject(projectId, trimmed)}
        onChangeJoinId={setJoinIdInput}
        onSubmitJoinId={(id) => {
          switchProject(id);
          setJoinIdInput('');
        }}
        onCreateNewProject={handleCreateNewProject}
        onOpenAddModal={() => setShowAddModal(true)}
        onOpenIdentityModal={() => setShowIdentityModal(true)}
        onToggleSound={() => {
          const next = !soundEnabled;
          setSoundEnabled(next);
          try {
            localStorage.setItem('webcanvas_sound_enabled', next ? '1' : '0');
          } catch {
            // ignore
          }
        }}
        onMarkMentionsSeen={markMentionsAsSeen}
        onFocusMentionComment={focusComment}
        onToggleFollowPeer={toggleFollowPeer}
        onCopyShareLink={handleCopyShareLink}
        onZoomOut={() => {
          triggerSmoothCamera();
          setZoom((z) => Math.max(0.15, z - 0.1));
        }}
        onZoomIn={() => {
          triggerSmoothCamera();
          setZoom((z) => Math.min(2.5, z + 0.1));
        }}
        onFitToScreen={() => {
          triggerSmoothCamera();
          fitToScreen();
        }}
        onOpenQuickSearch={() => setShowQuickSearch(true)}
        devModeOpen={devModeOpen}
        onToggleDevMode={() => setDevModeOpen((v) => !v)}
        onOpenShortcuts={() => setShowShortcutsModal(true)}
        onToggleCanvasTheme={() => {
          const root = document.documentElement;
          root.classList.add('theme-transitioning');
          window.setTimeout(() => {
            root.classList.remove('theme-transitioning');
          }, 360);
          setCanvasTheme((prev) => {
            const next = prev === 'dark' ? 'light' : 'dark';
            try {
              localStorage.setItem('webcanvas_canvas_theme', next);
            } catch {
              // ignore
            }
            return next;
          });
        }}
      />

      {/* Main Workspace: Left Frames Sidebar + Infinite Canvas + Right Comment Sidebar */}
      <div className="flex flex-1 min-h-0 relative">
        {leftSidebarOpen && (
          <FrameSidebar
            frames={project?.frames || []}
            groups={project?.groups || []}
            comments={project?.comments || []}
            selectedFrameIds={selectedFrameIds}
            selectedGroupId={selectedGroupId}
            enteredGroupId={enteredGroupId}
            currentProjectId={projectId}
            projectsList={projectsList}
            onSelectFrame={handleSelectFrame}
            onFocusFrame={focusFrame}
            onFocusGroup={focusGroup}
            onZoomToFrame={zoomToFrame}
            onContextMenuFrame={handleOpenContextMenu}
            onDuplicateFrame={handleDuplicateFrame}
            onDeleteFrame={handleDeleteFrame}
            onReorderFrames={(fromIndex, toIndex) => {
              if (!project) return;
              pushUndoSnapshot(project);
              const nextFrames = [...project.frames];
              const [moved] = nextFrames.splice(fromIndex, 1);
              if (!moved) return;
              nextFrames.splice(toIndex, 0, moved);
              const nextProject = { ...project, frames: nextFrames };
              setProject(nextProject);
              persistViaHttp(nextProject);
            }}
            onRenameGroup={handleRenameGroup}
            onCommitRenameGroup={commitRenameGroup}
            onMoveFrameToGroup={handleMoveFrameToGroup}
            onGroupSelected={() => groupShortcutRef.current?.groupSelected()}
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
          onDragOver={(e) => {
            if (Array.from(e.dataTransfer.types).includes('Files')) {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'copy';
              if (!isDraggingImageFile) setIsDraggingImageFile(true);
            }
          }}
          onDragLeave={(e) => {
            if (e.currentTarget === e.target || !e.currentTarget.contains(e.relatedTarget as Node)) {
              setIsDraggingImageFile(false);
            }
          }}
          onDrop={(e) => {
            const files = Array.from(e.dataTransfer.files || []).filter((f) =>
              f.type.startsWith('image/'),
            );
            setIsDraggingImageFile(false);
            if (files.length === 0) return;
            e.preventDefault();
            const rect = canvasRef.current?.getBoundingClientRect();
            const baseWorldX = rect ? (e.clientX - rect.left - pan.x) / zoom : 300;
            const baseWorldY = rect ? (e.clientY - rect.top - pan.y) / zoom : 200;
            files.forEach((file, idx) => {
              addImageBlobToCanvas(file, file.name, baseWorldX + idx * 48, baseWorldY + idx * 48);
            });
          }}
          className={`flex-1 relative overflow-hidden ${
            zoom >= 1.75 ? 'canvas-pixel-grid' : ''
          } ${
            effectiveTool === 'hand'
              ? 'cursor-grab active:cursor-grabbing'
              : effectiveTool === 'comment'
                ? 'cursor-comment'
                : 'cursor-default'
          }`}
          style={{
            backgroundColor: 'var(--wc-canvas-bg)',
            backgroundPosition: `${pan.x}px ${pan.y}px`,
            backgroundSize: `${Math.max(12, 24 * zoom)}px ${Math.max(12, 24 * zoom)}px`,
          }}
        >
          {/* Transformed World Layer */}
          {isDraggingImageFile && (
            <div className="pointer-events-none absolute inset-3 z-50 rounded-2xl border-2 border-dashed border-blue-400 bg-blue-500/10 backdrop-blur-[2px] flex items-center justify-center">
              <span className="px-4 py-2 rounded-full bg-blue-600 text-white text-sm font-semibold shadow-2xl">
                {lang === 'en'
                  ? 'Drop image to add to canvas'
                  : 'Suelta la imagen para agregarla al canvas'}
              </span>
            </div>
          )}
          <div
            className={`origin-top-left absolute top-0 left-0 ${
              smoothCamera ? 'transition-transform duration-300 ease-out' : ''
            }`}
            style={{
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
            }}
          >
            {/* Frame Groups (behind frames) */}
            {(project?.groups || []).map((group) => {
              const members = (project?.frames || []).filter((f) =>
                group.frameIds.includes(f.id),
              );
              const memberComments = (project?.comments || []).filter((c) =>
                group.frameIds.includes(c.frameId),
              );
              const openCount = memberComments.filter((c) => !c.resolved).length;
              const resolvedCount = memberComments.filter((c) => c.resolved).length;
  return (
                <FrameGroupBox
                  key={group.id}
                  group={group}
                  members={members}
                  isSelected={selectedGroupId === group.id}
                  isEntered={enteredGroupId === group.id}
                  isHovered={hoveredGroupId === group.id}
                  isPreSelected={preSelectedGroupIds.has(group.id)}
                  isDropTarget={dropTargetGroupId === group.id}
                  isReceiving={receivingGroupId === group.id}
                  isDraggingGroup={draggingGroupId === group.id}
                  isDetaching={detachingGroupId === group.id}
                  detachingFrameId={detachingGroupId === group.id ? detachingFrameId : null}
                  elasticBox={elasticGroupBox?.groupId === group.id ? elasticGroupBox : null}
                  openCommentsCount={openCount}
                  resolvedCommentsCount={resolvedCount}
                  getFrameSpan={getFrameSpan}
                  onPointerDownHeader={handleGroupHeaderPointerDown}
                  onDoubleClickGroup={(groupId) => {
                    setSelectedGroupId(groupId);
                    setEnteredGroupId(groupId);
                    setSelectedFrameIds([]);
                  }}
                  onHoverGroup={(groupId) => setHoveredGroupId(groupId)}
                  onContextMenuGroup={(groupId, x, y) => {
                    setContextMenu(null);
                    setGroupContextMenu({ groupId, x, y });
                  }}
                  onRenameGroup={handleRenameGroup}
                  onCommitRenameGroup={commitRenameGroup}
                  onSetGroupColor={handleSetGroupColor}
                  onUngroup={handleUngroup}
                />
              );
            })}

            {exitingGroups.map(({ key, group, members }) => (
              <FrameGroupBox
                key={key}
                group={group}
                members={members}
                isExiting
                getFrameSpan={getFrameSpan}
                onPointerDownHeader={() => {}}
                onContextMenuGroup={() => {}}
                onRenameGroup={() => {}}
                onCommitRenameGroup={() => {}}
                onUngroup={() => {}}
              />
            ))}

            {/* Drop Target Highlight (shows exact snap slot while dragging a page into a group) */}
            {snapPreviewBox && (
              <div
                style={{
                  left: snapPreviewBox.x,
                  top: snapPreviewBox.y,
                  width: snapPreviewBox.width,
                  height: snapPreviewBox.height,
                }}
                className="absolute z-10 pointer-events-none rounded-2xl border-2 border-dashed border-blue-400 bg-blue-500/15 shadow-[0_0_0_4px_rgba(96,165,250,0.22)] transition-[left,top,width,height] duration-150 ease-out flex items-center justify-center"
              >
                <span className="px-3.5 py-1.5 rounded-full bg-blue-600 text-white text-xs font-semibold shadow-lg tracking-wide">
                  {lang === 'en' ? 'Drop to group' : 'Soltar para agrupar'}
                </span>
              </div>
            )}

            {(project?.frames || []).map((frame) => {
              const parentGroup = (project?.groups || []).find((g) =>
                g.frameIds.includes(frame.id),
              );
  return (
              <WebFrameCard
                key={frame.id}
                frame={frame}
                comments={commentsByFrame[frame.id] || EMPTY_COMMENTS}
                tool={effectiveTool}
                zoom={zoom}
                isSelected={selectedFrameIds.includes(frame.id)}
                isMultiSelected={selectedFrameIds.length > 1 && selectedFrameIds.includes(frame.id)}
                isInGroup={Boolean(parentGroup)}
                parentGroupId={parentGroup?.id}
                isParentGroupSelected={Boolean(parentGroup && enteredGroupId === parentGroup.id)}
                onEnterParentGroup={
                  parentGroup
                    ? () => {
                        setSelectedGroupId(parentGroup.id);
                        setEnteredGroupId(parentGroup.id);
                        setSelectedFrameIds([]);
                      }
                    : undefined
                }
                onDragParentGroup={
                  parentGroup
                    ? (ev) => handleGroupHeaderPointerDown(parentGroup, ev)
                    : undefined
                }
                onHoverParentGroup={
                  parentGroup
                    ? (hovered) =>
                        setHoveredGroupId((cur) =>
                          hovered ? parentGroup.id : cur === parentGroup.id ? null : cur,
                        )
                    : undefined
                }
                isPreSelected={preSelectedFrameIds.has(frame.id)}
                isDropTarget={dropTargetFrameId === frame.id}
                isDraggingGroup={Boolean(parentGroup && draggingGroupId === parentGroup.id)}
                isDetaching={detachingFrameId === frame.id}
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
                onFrameDragMove={handleFrameDragMove}
                onFrameDragEnd={handleFrameDragEnd}
                onDuplicateFrame={handleDuplicateFrame}
                onDeleteFrame={handleDeleteFrame}
                canMergeViews={canMergeFrameViews(frame)}
                onToggleSeparateViews={handleToggleFrameViews}
                onSelectComment={setActiveCommentId}
                onCreateDraftPin={handleCreateDraftPin}
                onUpdateDraftPin={handleUpdateDraftPin}
                onSubmitDraftComment={handleSubmitDraftComment}
                onCancelDraft={handleCancelDraft}
                onReplyComment={handleReplyComment}
                onToggleResolveComment={handleToggleResolve}
                onDeleteComment={handleDeleteComment}
                currentUserName={userName}
                currentUserColor={userColor}
                onUpdateComment={handleUpdateComment}
                onReassignComment={handleReassignComment}
                onUndo={handleUndo}
                onRedo={handleRedo}
              />
              );
            })}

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
              onUpdateDraftPin={handleUpdateDraftPin}
              onCancelDraft={handleCancelDraft}
              onReplyComment={handleReplyComment}
              onToggleResolveComment={handleToggleResolve}
              onDeleteComment={handleDeleteComment}
              currentUserName={userName}
              currentUserColor={userColor}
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
                <h3 className="text-sm font-semibold mb-1">{t.emptyCanvasTitle}</h3>
                <p className="text-xs text-zinc-400 mb-4">
                  {t.emptyCanvasDesc}
                </p>
                <button
                  type="button"
                  onClick={() => setShowAddModal(true)}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
                >
                  {t.emptyCanvasCta}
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
              className="wc-popover-in wc-floating-panel hidden lg:flex absolute top-3 left-3 z-30 items-center gap-1.5 px-2.5 py-1.5 text-xs text-zinc-200 hover:text-white cursor-pointer transition-colors"
            >
              <PanelLeftOpen className="w-3.5 h-3.5 text-blue-400" />
              <span>Pages</span>
            </button>
          )}
          {!rightSidebarOpen && (() => {
            const pendingCount = (project?.comments || []).filter((c) => !c.resolved).length;
            return (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => setRightSidebarOpen(true)}
                title="Expandir panel de Comentarios"
                className="wc-popover-in wc-floating-panel flex absolute top-3 right-3 z-30 items-center gap-1.5 px-2.5 py-1.5 text-xs text-zinc-200 hover:text-white cursor-pointer transition-colors"
              >
                <PanelRightOpen className="w-3.5 h-3.5 text-blue-400" />
                <span>Comentarios</span>
                {pendingCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-blue-600 text-[10px] font-semibold font-mono text-white leading-none">
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })()}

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

          {/* Interactive Canvas Minimap (bottom-left) */}
          {project && (
            <CanvasMinimap
              frames={project.frames}
              groups={project.groups}
              selectedFrameIds={selectedFrameIds}
              pan={pan}
              zoom={zoom}
              viewportSize={canvasViewportSize}
              canvasTheme={canvasTheme}
              getFrameSpan={getFrameSpan}
              onPanToWorld={(wx, wy) => {
                if (followingPeerId) setFollowingPeerId(null);
                setPan({
                  x: Math.round(canvasViewportSize.width / 2 - wx * zoom),
                  y: Math.round(canvasViewportSize.height / 2 - wy * zoom),
                });
              }}
              onFocusFrame={focusFrame}
              onFocusGroup={focusGroup}
            />
          )}

          {/* Figma-style Floating Bottom Toolbar */}
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="wc-floating-panel absolute bottom-5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 p-1.5 text-white"
          >
            <ToolButton
              active={effectiveTool === 'select'}
              onClick={() => selectTool('select')}
              label={t.toolSelect}
              icon={
                <svg
                  className="w-4 h-4"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                >
                  <path d="M4.5 3.2L19.2 11.1L12.1 12.8L9.6 19.8L4.5 3.2Z" />
                </svg>
              }
            />
            <ToolButton
              active={effectiveTool === 'hand'}
              onClick={() => selectTool('hand')}
              label={t.toolHand}
              icon={<Hand className="w-4 h-4" />}
            />
            <ToolButton
              active={effectiveTool === 'comment'}
              onClick={() => selectTool('comment')}
              label={t.toolComment}
              icon={<MessageSquare className="w-4 h-4" />}
            />
            <div className="w-px h-5 bg-white/10 mx-1" />
            <div className="flex items-center gap-0.5 text-xs">
              <button
                type="button"
                title={t.zoomOut}
                onClick={() => {
                  triggerSmoothCamera();
                  setZoom((z) => Math.max(0.15, z - 0.1));
                }}
                className="wc-btn-icon"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              {editingZoom ? (
                <input
                  type="text"
                  autoFocus
                  aria-label="Custom zoom percentage"
                  value={zoomInputValue}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => setZoomInputValue(e.target.value)}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Enter') {
                      applyCustomZoom(zoomInputValue);
                      setEditingZoom(false);
                    } else if (e.key === 'Escape') {
                      setEditingZoom(false);
                    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                      e.preventDefault();
                      const cur = parseFloat(zoomInputValue.replace('%', '').trim());
                      const base = Number.isFinite(cur) ? cur : Math.round(zoom * 100);
                      const step = e.shiftKey ? 10 : 1;
                      const next = Math.max(10, Math.min(500, base + (e.key === 'ArrowUp' ? step : -step)));
                      setZoomInputValue(String(Math.round(next)));
                      setZoom(next / 100);
                    }
                  }}
                  onBlur={() => {
                    applyCustomZoom(zoomInputValue);
                    setEditingZoom(false);
                  }}
                  className="wc-tab-in w-12 px-1 py-0.5 text-center font-mono text-[11px] rounded bg-white/10 border border-blue-500/70 text-white transition-colors duration-150 focus:outline-none focus:border-blue-400"
                />
              ) : (
                <button
                  type="button"
                  title={
                    lang === 'en'
                      ? 'Click to set custom zoom · Double-click for 100%'
                      : 'Clic para escribir zoom personalizado · Doble clic para 100%'
                  }
                  onClick={() => {
                    setZoomInputValue(String(Math.round(zoom * 100)));
                    setEditingZoom(true);
                  }}
                  onDoubleClick={() => {
                    triggerSmoothCamera();
                    setZoom(1);
                    setEditingZoom(false);
                  }}
                  className="w-12 py-0.5 rounded text-center font-mono text-[11px] hover:bg-white/10 transition-colors cursor-pointer"
                >
                  {Math.round(zoom * 100)}%
                </button>
              )}
              <button
                type="button"
                title={t.zoomIn}
                onClick={() => {
                  triggerSmoothCamera();
                  setZoom((z) => Math.min(2.5, z + 0.1));
                }}
                className="wc-btn-icon"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title={t.fitScreen}
                onClick={() => {
                  triggerSmoothCamera();
                  fitToScreen();
                }}
                className="wc-btn-icon"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
            {selectedFrameIds.filter(
              (id) => !(project?.groups || []).some((g) => g.frameIds.includes(id)),
            ).length >= 2 && (
              <>
                <div className="w-px h-5 bg-white/10 mx-1" />
                <ToolButton
                  active={false}
                  onClick={handleGroupSelectedFrames}
                  label="Agrupar páginas seleccionadas"
                  icon={<Layers className="w-4 h-4 text-blue-400" />}
                  text={`${t.groupSelected} (${selectedFrameIds.length})`}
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
              {liveToasts.length > 1 && (
                <button
                  type="button"
                  onClick={() => setLiveToasts([])}
                  className="self-end px-2 py-0.5 rounded-full bg-[#252525]/95 border border-white/15 text-[10px] text-zinc-300 hover:text-white hover:bg-[#333] shadow cursor-pointer"
                >
                  Limpiar todos ({liveToasts.length})
                </button>
              )}
              {liveToasts.map((toast) => (
                <div
                  key={toast.id}
                  className="bg-[#252525]/95 border border-white/15 rounded-xl shadow-2xl p-2.5 backdrop-blur-md flex items-start gap-2.5 text-xs transition-all duration-150"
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

        {/* Right Floating Sidebar: Comments (matching Image 2) */}
        {rightSidebarOpen && (
          <CommentSidebar
            comments={project?.comments || []}
            frames={project?.frames || []}
            activeCommentId={activeCommentId}
            selectedFrameId={selectedFrameId}
            currentUserName={userName}
            activePeers={activePeers}
            showResolved={showResolvedComments}
            onToggleShowResolved={() => setShowResolvedComments((v) => !v)}
            onShare={handleCopyShareLink}
            copiedShare={copiedLink}
            shareSelectionTarget={shareSelectionTarget}
            onSelectComment={focusComment}
            onFocusFrame={(fid) => {
              const target = project?.frames.find((f) => f.id === fid);
              if (target) focusFrame(target);
            }}
            onToggleResolve={handleToggleResolve}
            onDeleteComment={handleDeleteComment}
            onCollapse={() => setRightSidebarOpen(false)}
          />
        )}
      </div>

      {showAddModal && (
        <AddFrameModal onClose={() => setShowAddModal(false)} onAdd={handleAddFrame} />
      )}

      <CanvasContextMenus
        contextMenu={contextMenu}
        contextMenuFrame={contextMenuFrame}
        groupContextMenu={groupContextMenu}
        groups={project?.groups || []}
        selectedFrameIds={selectedFrameIds}
        onClosePageMenu={() => setContextMenu(null)}
        onCloseGroupMenu={() => setGroupContextMenu(null)}
        onCommentOnFrame={() => {
          if (!contextMenuFrame || !contextMenu) return;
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
        onReloadFrame={(fid) => {
          const targets =
            selectedFrameIds.length > 1 && selectedFrameIds.includes(fid)
              ? selectedFrameIds
              : [fid];
          setReloadTokens((prev) => {
            const next = { ...prev };
            for (const id of targets) {
              next[id] = (next[id] || 0) + 1;
            }
            return next;
          });
        }}
        onUpdateFrame={(updated) => {
          const targets =
            selectedFrameIds.length > 1 && selectedFrameIds.includes(updated.id)
              ? selectedFrameIds
              : [updated.id];
          if (targets.length === 1 || !project) {
            handleUpdateFrame(updated);
            return;
          }
          pushUndoSnapshot(project);
          const nextHasMobile = updated.hasMobile;
          const nextFrames = project.frames.map((f) =>
            targets.includes(f.id)
              ? {
                  ...f,
                  hasMobile: nextHasMobile,
                  mobileWidth: f.mobileWidth || updated.mobileWidth || 390,
                  mobileHeight: f.mobileHeight || updated.mobileHeight || 844,
                }
              : f,
          );
          setProject({ ...project, frames: nextFrames });
          for (const f of nextFrames) {
            if (targets.includes(f.id)) {
              sendWs({ type: 'frame:update', frame: f });
              persistAtomicOp(project.id, { op: 'frame:update', frame: f });
            }
          }
        }}
        onDuplicateFrame={(f) => {
          const targets =
            selectedFrameIds.length > 1 && selectedFrameIds.includes(f.id) && project
              ? project.frames.filter((item) => selectedFrameIds.includes(item.id))
              : [f];
          for (const item of targets) {
            handleDuplicateFrame(
              item,
              item.preset === 'custom' ? 'desktop' : item.preset,
            );
          }
        }}
        onDeleteFrame={(fid) => {
          const targets =
            selectedFrameIds.length > 1 && selectedFrameIds.includes(fid)
              ? selectedFrameIds
              : [fid];
          if (targets.length === 1 || !project) {
            handleDeleteFrame(fid);
            setSelectedFrameId(null);
            return;
          }
          pushUndoSnapshot(project);
          const toDelete = new Set(targets);
          setProject((prev) =>
            prev
              ? {
                  ...prev,
                  frames: prev.frames.filter((f) => !toDelete.has(f.id)),
                  comments: prev.comments.filter((c) => !toDelete.has(c.frameId)),
                  groups: (prev.groups || [])
                    .map((g) => ({ ...g, frameIds: g.frameIds.filter((id) => !toDelete.has(id)) }))
                    .filter((g) => g.frameIds.length >= 2),
                }
              : prev,
          );
          for (const id of targets) {
            sendWs({ type: 'frame:delete', frameId: id });
            persistAtomicOp(project.id, { op: 'frame:delete', frameId: id });
          }
          setSelectedFrameIds([]);
        }}
        onGroupSelected={handleGroupSelectedFrames}
        onUngroup={handleUngroup}
        otherProjects={projectsList.filter((p) => p.id !== projectId)}
        onCopyFrameToProject={async (f, targetId) => {
          const targets =
            selectedFrameIds.length > 1 && selectedFrameIds.includes(f.id) && project
              ? project.frames.filter((item) => selectedFrameIds.includes(item.id))
              : [f];
          for (const item of targets) {
            await handleCopyFrameToProject(item, targetId);
          }
        }}
        onCopyGroupToProject={handleCopyGroupToProject}
      />

      {actionToast && (
        <div
          role="status"
          className={`wc-toast-in fixed bottom-5 left-1/2 -translate-x-1/2 z-[100] flex items-center gap-2.5 px-3.5 py-2 rounded-xl border text-xs font-medium shadow-2xl backdrop-blur-md ${
            actionToast.targetProjectId ? 'pointer-events-auto' : 'pointer-events-none'
          } ${
            actionToast.kind === 'error'
              ? 'bg-red-950/90 border-red-500/35 text-red-100'
              : actionToast.kind === 'info'
                ? 'bg-[#1E2433]/95 border-blue-400/35 text-blue-50'
                : 'bg-[#1B2A24]/95 border-emerald-400/35 text-emerald-50'
          }`}
        >
          {actionToast.kind === 'error' ? (
            <AlertCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />
          ) : actionToast.kind === 'info' ? (
            <Layers className="w-3.5 h-3.5 text-blue-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          )}
          <span>{actionToast.message}</span>
          {actionToast.targetProjectId && (
            <button
              type="button"
              onClick={() => {
                const targetId = actionToast.targetProjectId;
                if (actionToastTimerRef.current !== null) {
                  window.clearTimeout(actionToastTimerRef.current);
                  actionToastTimerRef.current = null;
                }
                setActionToast(null);
                if (targetId) switchProject(targetId);
              }}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/35 text-emerald-200 hover:text-white text-[11px] font-semibold cursor-pointer transition-colors shrink-0"
            >
              <span>{t.goToProject}</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          )}
        </div>
      )}

      {showShortcutsModal && (
        <ShortcutsModal onClose={() => setShowShortcutsModal(false)} />
      )}
      {showQuickSearch && project && (
        <QuickSearchModal
          frames={project.frames}
          groups={project.groups}
          comments={project.comments}
          onSelectFrame={focusFrame}
          onSelectGroup={focusGroup}
          onSelectComment={focusComment}
          onClose={() => setShowQuickSearch(false)}
        />
      )}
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

      <DevModePanel open={devModeOpen} onClose={() => setDevModeOpen(false)} />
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

const ToolButton: React.FC<ToolButtonProps> = ({
  active,
  onClick,
  label,
  icon,
  text,
}) => (
  <button
    type="button"
    onClick={onClick}
    title={label}
    className={`flex items-center gap-1.5 px-3 py-2 rounded-[10px] text-xs font-medium transition-[background-color,color,transform] duration-150 active:scale-[0.96] cursor-pointer ${
      active
        ? 'bg-blue-600 text-white shadow'
        : 'text-zinc-300 hover:bg-white/10 hover:text-white'
    }`}
  >
    {icon}
    {text && <span>{text}</span>}
  </button>
);
