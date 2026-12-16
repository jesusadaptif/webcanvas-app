import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Globe,
  Maximize2,
  Minimize2,
  Monitor,
  Tablet,
  Smartphone,
  RotateCw,
  Trash2,
  MessageSquare,
  Check,
  ChevronDown,
  Send,
  X,
  CopyPlus,
  FoldHorizontal,
  UnfoldHorizontal,
} from 'lucide-react';
import {
  MentionDropdown,
  applyMentionSelection,
  getActiveMentionQuery,
  renderTextWithMentions,
  useDraftStorage,
} from './MentionHelpers';
import {
  COMMENT_TAGS,
  VIEWPORT_PRESETS,
  getAuthorInitials,
  type CanvasTool,
  type CommentTag,
  type CommentThread,
  type ViewportPreset,
  type WebFrame,
} from '../types';
import { exportFramePng } from '../utils/exportFramePng';

interface WebFrameCardProps {
  frame: WebFrame;
  comments: CommentThread[];
  tool: CanvasTool;
  zoom: number;
  isSelected: boolean;
  isMultiSelected?: boolean;
  activeCommentId: string | null;
  mentionSuggestions?: string[];
  draftPin: { frameId: string; x: number; y: number; width?: number; height?: number } | null;
  reloadToken?: number;
  scrollRequest?: {
    frameId: string;
    viewport: 'main' | 'mobile';
    scrollX: number;
    scrollY: number;
    nonce: number;
  } | null;
  onSelectFrame: (frameId: string, additive?: boolean) => void;
  onMoveSelectedFrames?: (dx: number, dy: number) => void;
  onContextMenuFrame: (
    pos: { clientX: number; clientY: number },
    frameId: string,
    localPos?: { x: number; y: number; viewport?: 'main' | 'mobile'; scrollX?: number; scrollY?: number },
  ) => void;
  onZoomAtPoint?: (clientX: number, clientY: number, deltaY: number) => void;
  onUpdateFrame: (frame: WebFrame) => void;
  onFrameDragEnd?: (frame: WebFrame, origPos: { x: number; y: number }) => void;
  onDuplicateFrame: (frame: WebFrame, targetPreset: Exclude<ViewportPreset, 'custom'>) => void;
  onDeleteFrame: (frameId: string) => void;
  canMergeViews?: boolean;
  onToggleSeparateViews?: (frame: WebFrame) => void;
  onSelectComment: (commentId: string | null) => void;
  onCreateDraftPin: (
    frameId: string,
    x: number,
    y: number,
    width?: number,
    height?: number,
    viewport?: 'main' | 'mobile',
    scrollX?: number,
    scrollY?: number,
  ) => void;
  onSubmitDraftComment: (text: string, tag?: CommentTag) => void;
  onCancelDraft: () => void;
  onReplyComment: (commentId: string, text: string) => void;
  onToggleResolveComment: (commentId: string) => void;
  onUpdateComment: (comment: CommentThread) => void;
  onReassignComment?: (comment: CommentThread, worldX: number, worldY: number) => void;
  onUndo?: () => void;
  onRedo?: () => void;
}

export const WebFrameCard: React.FC<WebFrameCardProps> = React.memo(({
  frame,
  comments,
  tool,
  zoom,
  isSelected,
  isMultiSelected,
  activeCommentId,
  mentionSuggestions = [],
  draftPin,
  reloadToken = 0,
  scrollRequest,
  onSelectFrame,
  onMoveSelectedFrames,
  onContextMenuFrame,
  onZoomAtPoint,
  onUpdateFrame,
  onFrameDragEnd,
  onDuplicateFrame,
  onDeleteFrame,
  canMergeViews = false,
  onToggleSeparateViews,
  onSelectComment,
  onCreateDraftPin,
  onSubmitDraftComment,
  onCancelDraft,
  onReplyComment,
  onToggleResolveComment,
  onUpdateComment,
  onReassignComment,
  onUndo,
  onRedo,
}) => {
  const [urlInput, setUrlInput] = useState(frame.url);
  const [mobileUrlInput, setMobileUrlInput] = useState(frame.mobileUrl || frame.url);
  const [reloadKey, setReloadKey] = useState(0);
  const [mobileReloadKey, setMobileReloadKey] = useState(0);
  const [draftText, setDraftText, clearDraftText] = useDraftStorage(
    `webcanvas_draft_new_${frame.id}`,
  );
  const [replyText, setReplyText, clearReplyText] = useDraftStorage(
    `webcanvas_draft_reply_${activeCommentId || 'none'}`,
  );
  const [showDupMenu, setShowDupMenu] = useState(false);
  const [showSizeMenu, setShowSizeMenu] = useState(false);
  const [showMobileSizeMenu, setShowMobileSizeMenu] = useState(false);
  const [exportingPng, setExportingPng] = useState<'main' | 'mobile' | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [showExportMenu, setShowExportMenu] = useState<'main' | 'mobile' | null>(null);
  const [draftTag, setDraftTag] = useState<CommentTag | undefined>(undefined);
  const [hoveredCommentId, setHoveredCommentId] = useState<string | null>(null);
  const [isDraggingFrame, setIsDraggingFrame] = useState(false);
  const [history, setHistory] = useState<string[]>([frame.url]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const [iframeNavCount, setIframeNavCount] = useState(0);
  const [wheelPassThrough, setWheelPassThrough] = useState(false);
  const [dragBox, setDragBox] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const [mainScroll, setMainScroll] = useState({ x: 0, y: 0 });
  const [mobileScroll, setMobileScroll] = useState({ x: 0, y: 0 });

  const mainIframeRef = React.useRef<HTMLIFrameElement>(null);
  const mobileIframeRef = React.useRef<HTMLIFrameElement>(null);
  const frameContainerRef = React.useRef<HTMLDivElement>(null);
  const mobileBoxRef = React.useRef<HTMLDivElement>(null);
  const wheelTimerRef = React.useRef<number | null>(null);
  const zoomRef = React.useRef(zoom);
  zoomRef.current = zoom;
  const initialLoadDoneRef = React.useRef(false);
  const mainScrollElRef = React.useRef<Element | null>(null);
  const mobileScrollElRef = React.useRef<Element | null>(null);

  const historyIndexRef = React.useRef(0);
  historyIndexRef.current = historyIndex;

  React.useEffect(() => {
    setUrlInput(frame.url);
    initialLoadDoneRef.current = false;
    setIframeNavCount(0);
    setHistory((prev) => {
      if (prev[historyIndexRef.current] === frame.url) return prev;
      const next = prev.slice(0, historyIndexRef.current + 1);
      next.push(frame.url);
      setHistoryIndex(next.length - 1);
      return next;
    });
  }, [frame.url]);

  const canGoBack = historyIndex > 0 || iframeNavCount > 0;
  const canGoForward = historyIndex < history.length - 1;

  const navigateToUrl = async (targetUrl: string) => {
    let normalized = targetUrl.trim();
    if (!normalized) return;
    if (!/^https?:\/\//i.test(normalized)) {
      normalized = `https://${normalized}`;
    }
    setUrlInput(normalized);
    setHistory((prev) => {
      if (prev[historyIndexRef.current] === normalized) return prev;
      const next = prev.slice(0, historyIndexRef.current + 1);
      next.push(normalized);
      setHistoryIndex(next.length - 1);
      return next;
    });
    let detectedUseProxy = frame.useProxy;
    try {
      const res = await fetch(
        `/api/proxy?check=1&url=${encodeURIComponent(normalized)}`,
      );
      if (res.ok) {
        const json = (await res.json()) as { needsProxy?: boolean };
        if (typeof json.needsProxy === 'boolean') {
          detectedUseProxy = json.needsProxy;
        }
      }
    } catch {
      // keep existing
    }
    onUpdateFrame({ ...frame, url: normalized, useProxy: detectedUseProxy });
    setReloadKey((k) => k + 1);
  };

  const handleGoBack = () => {
    if (historyIndex > 0) {
      const nextIndex = historyIndex - 1;
      const targetUrl = history[nextIndex];
      setHistoryIndex(nextIndex);
      setUrlInput(targetUrl);
      onUpdateFrame({ ...frame, url: targetUrl });
      setReloadKey((k) => k + 1);
      return;
    }
    try {
      mainIframeRef.current?.contentWindow?.history.back();
      mobileIframeRef.current?.contentWindow?.history.back();
      setIframeNavCount((c) => Math.max(0, c - 1));
    } catch {
      window.history.back();
    }
  };

  const handleGoForward = () => {
    if (historyIndex < history.length - 1) {
      const nextIndex = historyIndex + 1;
      const targetUrl = history[nextIndex];
      setHistoryIndex(nextIndex);
      setUrlInput(targetUrl);
      onUpdateFrame({ ...frame, url: targetUrl });
      setReloadKey((k) => k + 1);
      return;
    }
    try {
      mainIframeRef.current?.contentWindow?.history.forward();
      mobileIframeRef.current?.contentWindow?.history.forward();
    } catch {
      window.history.forward();
    }
  };

  const handleRefresh = () => {
    setReloadKey((k) => k + 1);
  };

  React.useEffect(() => {
    if (!scrollRequest || scrollRequest.frameId !== frame.id) return;
    const targetIframe =
      scrollRequest.viewport === 'mobile' ? mobileIframeRef.current : mainIframeRef.current;
    const scrollEl =
      scrollRequest.viewport === 'mobile'
        ? mobileScrollElRef.current
        : mainScrollElRef.current;
    try {
      if (scrollEl && scrollEl.scrollHeight > scrollEl.clientHeight) {
        scrollEl.scrollTo({
          left: scrollRequest.scrollX,
          top: scrollRequest.scrollY,
          behavior: 'smooth',
        });
      }
      targetIframe?.contentWindow?.scrollTo({
        left: scrollRequest.scrollX,
        top: scrollRequest.scrollY,
        behavior: 'smooth',
      });
    } catch {
      // ignore cross-origin
    }
  }, [scrollRequest, frame.id]);

  const containerPad = frame.hasMobile ? 40 : 0;

  const detectViewport = (localX: number): 'main' | 'mobile' => {
    if (frame.hasMobile && localX >= frame.width + containerPad * 2) return 'mobile';
    return 'main';
  };

  const getScrollForViewport = (vp: 'main' | 'mobile') =>
    vp === 'mobile' ? mobileScroll : mainScroll;

  React.useEffect(() => {
    setMobileUrlInput(frame.mobileUrl || frame.url);
  }, [frame.mobileUrl, frame.url]);

  const iframeSrc = frame.useProxy
    ? `/api/proxy?url=${encodeURIComponent(frame.url)}`
    : frame.url;
  const mobileEffectiveUrl = frame.mobileUrl || frame.url;
  const mobileIframeSrc = frame.useProxy
    ? `/api/proxy?url=${encodeURIComponent(mobileEffectiveUrl)}`
    : mobileEffectiveUrl;

  const mobileW = frame.mobileWidth || 390;
  const mobileH = frame.mobileHeight || 844;
  const totalWidth = frame.hasMobile ? frame.width + mobileW + containerPad * 3 : frame.width;
  const totalHeight = frame.hasMobile ? Math.max(frame.height, mobileH) + containerPad * 2 : frame.height;

  const syncInternalUrl = (newUrl: string) => {
    if (!newUrl || newUrl.includes('/api/proxy')) return;
    setUrlInput(newUrl);
    setHistory((prev) => {
      if (prev[historyIndexRef.current] === newUrl) return prev;
      const next = prev.slice(0, historyIndexRef.current + 1);
      next.push(newUrl);
      setHistoryIndex(next.length - 1);
      return next;
    });
  };

  const handleIframeLoad = (iframe: HTMLIFrameElement | null, isMain = true) => {
    if (isMain) {
      if (!initialLoadDoneRef.current) {
        initialLoadDoneRef.current = true;
      } else {
        setIframeNavCount((c) => c + 1);
      }
    }
    if (!iframe || !frame.useProxy) return;
    try {
      const win = iframe.contentWindow as (Window & typeof globalThis) | null;
      const doc = iframe.contentDocument;
      if (!win || !doc) return;

      win.addEventListener('pointerdown', () => {
        onSelectFrame(frame.id);
      });

      win.addEventListener('keydown', (ev: KeyboardEvent) => {
        const el = ev.target as HTMLElement | null;
        const isTyping =
          el &&
          (el.tagName === 'INPUT' ||
            el.tagName === 'TEXTAREA' ||
            el.isContentEditable);
        if (isTyping) return;

        if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {
          ev.preventDefault();
          if (ev.shiftKey) {
            onRedo?.();
          } else {
            onUndo?.();
          }
        } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'y') {
          ev.preventDefault();
          onRedo?.();
        } else if (ev.key === 'Delete' || ev.key === 'Backspace') {
          ev.preventDefault();
          onDeleteFrame(frame.id);
        }
      });

      const readScroll = (ev?: Event) => {
        const defaultRoot = doc.scrollingElement || doc.documentElement || doc.body;
        let targetEl: Element | null = defaultRoot;
        if (ev?.target && ev.target !== doc && ev.target instanceof Element) {
          if (ev.target.scrollHeight > ev.target.clientHeight + 1 || ev.target.scrollWidth > ev.target.clientWidth + 1) {
            targetEl = ev.target;
          }
        }
        const sx = Math.round(targetEl?.scrollLeft ?? win.scrollX ?? 0);
        const sy = Math.round(targetEl?.scrollTop ?? win.scrollY ?? 0);
        if (isMain) {
          if (targetEl) mainScrollElRef.current = targetEl;
          setMainScroll({ x: sx, y: sy });
        } else {
          if (targetEl) mobileScrollElRef.current = targetEl;
          setMobileScroll({ x: sx, y: sy });
        }
      };
      readScroll();
      win.addEventListener('scroll', readScroll, { passive: true });
      doc.addEventListener('scroll', readScroll, { capture: true, passive: true });

      doc.addEventListener('contextmenu', (ev: MouseEvent) => {
        ev.preventDefault();
        const rect = iframe.getBoundingClientRect();
        const curZoom = zoomRef.current || 1;
        const absX = rect.left + ev.clientX * curZoom;
        const absY = rect.top + ev.clientY * curZoom;
        let localPos:
          | {
              x: number;
              y: number;
              viewport?: 'main' | 'mobile';
              scrollX?: number;
              scrollY?: number;
            }
          | undefined;
        if (frameContainerRef.current) {
          const cRect = frameContainerRef.current.getBoundingClientRect();
          const lx = Math.round((absX - cRect.left) / curZoom);
          const ly = Math.round((absY - cRect.top) / curZoom);
          const vp = isMain ? 'main' : 'mobile';
          const root = doc.scrollingElement || doc.documentElement || doc.body;
          localPos = {
            x: lx,
            y: ly,
            viewport: vp,
            scrollX: Math.round(root?.scrollLeft ?? win.scrollX ?? 0),
            scrollY: Math.round(root?.scrollTop ?? win.scrollY ?? 0),
          };
        }
        if (ev.shiftKey) {
          onSelectFrame(frame.id, true);
          return;
        }
        onContextMenuFrame({ clientX: absX, clientY: absY }, frame.id, localPos);
      });

      // Hook SPA pushState so client-side routes (Next.js/React) enable Back/Forward
      const origPushState = win.history.pushState.bind(win.history);
      win.history.pushState = (...args: Parameters<History['pushState']>) => {
        origPushState(...args);
        const target = args[2];
        if (typeof target === 'string') {
          try {
            const base = new URL(frame.url);
            const resolved = new URL(target, base).toString();
            syncInternalUrl(resolved);
          } catch {
            // ignore
          }
        }
      };

      win.addEventListener('popstate', () => {
        try {
          const href = win.location.href;
          if (href.includes('/api/proxy')) {
            const u = new URL(href).searchParams.get('url');
            if (u) syncInternalUrl(u);
          } else {
            syncInternalUrl(href);
          }
        } catch {
          // ignore
        }
      });

      // Intercept link clicks inside proxied pages so Back/Forward history tracks navigation
      doc.addEventListener('click', (ev: MouseEvent) => {
        if (ev.defaultPrevented) return;
        const target = ev.target as Element | null;
        const anchor = target?.closest('a') as HTMLAnchorElement | null;
        if (!anchor || !anchor.href) return;
        if (anchor.target === '_blank' || anchor.hasAttribute('download')) return;
        const hrefAttr = anchor.getAttribute('href') || '';
        if (hrefAttr.startsWith('#') || hrefAttr.startsWith('javascript:')) return;
        if (anchor.href.startsWith('http://') || anchor.href.startsWith('https://')) {
          ev.preventDefault();
          navigateToUrl(anchor.href);
        }
      });

      win.addEventListener(
        'wheel',
        (ev: WheelEvent) => {
          if (ev.ctrlKey || ev.metaKey) {
            ev.preventDefault();
            const rect = iframe.getBoundingClientRect();
            const absX = rect.left + ev.clientX * zoom;
            const absY = rect.top + ev.clientY * zoom;
            onZoomAtPoint?.(absX, absY, ev.deltaY);
          }
        },
        { passive: false },
      );
    } catch {
      // Ignore cross-origin iframes
    }
  };

  const handleRegionResizePointerDown = (
    comment: CommentThread,
    corner: 'nw' | 'ne' | 'sw' | 'se',
    e: React.PointerEvent<HTMLDivElement>,
  ) => {
    e.stopPropagation();
    e.preventDefault();
    const targetEl = e.currentTarget;
    targetEl.setPointerCapture(e.pointerId);

    const startX = e.clientX;
    const startY = e.clientY;
    const origX = comment.x;
    const origY = comment.y;
    const origW = comment.width || 40;
    const origH = comment.height || 40;
    const minSize = 24;

    const onMove = (ev: PointerEvent) => {
      const dx = Math.round((ev.clientX - startX) / zoom);
      const dy = Math.round((ev.clientY - startY) / zoom);

      let nextX = origX;
      let nextY = origY;
      let nextW = origW;
      let nextH = origH;

      if (corner.includes('e')) {
        nextW = Math.max(minSize, origW + dx);
      }
      if (corner.includes('s')) {
        nextH = Math.max(minSize, origH + dy);
      }
      if (corner.includes('w')) {
        const clampedDx = Math.min(dx, origW - minSize);
        nextX = origX + clampedDx;
        nextW = origW - clampedDx;
      }
      if (corner.includes('n')) {
        const clampedDy = Math.min(dy, origH - minSize);
        nextY = origY + clampedDy;
        nextH = origH - clampedDy;
      }

      onUpdateComment({
        ...comment,
        x: nextX,
        y: nextY,
        width: nextW,
        height: nextH,
      });
    };

    const cleanup = () => {
      targetEl.removeEventListener('pointermove', onMove);
      targetEl.removeEventListener('pointerup', cleanup);
      targetEl.removeEventListener('pointercancel', cleanup);
      if (targetEl.hasPointerCapture(e.pointerId)) {
        targetEl.releasePointerCapture(e.pointerId);
      }
    };

    targetEl.addEventListener('pointermove', onMove);
    targetEl.addEventListener('pointerup', cleanup);
    targetEl.addEventListener('pointercancel', cleanup);
  };

  const handleRegionMovePointerDown = (
    comment: CommentThread,
    isActive: boolean,
    e: React.PointerEvent<HTMLElement>,
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const targetEl = e.currentTarget;
    targetEl.setPointerCapture(e.pointerId);

    const startX = e.clientX;
    const startY = e.clientY;
    const vp = comment.viewport || detectViewport(comment.x);
    const curSc = getScrollForViewport(vp);
    const origX = comment.x - (curSc.x - (comment.scrollX || 0));
    const origY = comment.y - (curSc.y - (comment.scrollY || 0));
    let moved = false;
    let latestX = origX;
    let latestY = origY;

    const onMove = (ev: PointerEvent) => {
      const dx = Math.round((ev.clientX - startX) / zoom);
      const dy = Math.round((ev.clientY - startY) / zoom);
      if (Math.abs(ev.clientX - startX) >= 4 || Math.abs(ev.clientY - startY) >= 4) {
        moved = true;
      }
      if (moved && !comment.resolved) {
        latestX = origX + dx;
        latestY = origY + dy;
        const nextVp = detectViewport(latestX);
        const nextSc = getScrollForViewport(nextVp);
        onUpdateComment({
          ...comment,
          x: latestX,
          y: latestY,
          viewport: nextVp,
          scrollX: nextSc.x,
          scrollY: nextSc.y,
        });
      }
    };

    const cleanup = () => {
      targetEl.removeEventListener('pointermove', onMove);
      targetEl.removeEventListener('pointerup', cleanup);
      targetEl.removeEventListener('pointercancel', cleanup);
      if (targetEl.hasPointerCapture(e.pointerId)) {
        targetEl.releasePointerCapture(e.pointerId);
      }
      if (!moved) {
        onSelectComment(isActive ? null : comment.id);
      } else if (onReassignComment && !comment.resolved) {
        const nextVp = detectViewport(latestX);
        const nextSc = getScrollForViewport(nextVp);
        onReassignComment(
          {
            ...comment,
            x: latestX,
            y: latestY,
            viewport: nextVp,
            scrollX: nextSc.x,
            scrollY: nextSc.y,
          },
          frame.x + latestX,
          frame.y + latestY,
        );
      }
    };

    targetEl.addEventListener('pointermove', onMove);
    targetEl.addEventListener('pointerup', cleanup);
    targetEl.addEventListener('pointercancel', cleanup);
  };

  const handleHeaderPointerDown = (
    e: React.PointerEvent,
    selectOnlyOnClick = false,
  ) => {
    if (tool === 'hand') return;
    e.stopPropagation();
    if (e.button !== 0) return;
    if (e.shiftKey) {
      onSelectFrame(frame.id, true);
      return;
    }
    if (!selectOnlyOnClick && !isMultiSelected) {
      onSelectFrame(frame.id);
    }

    const startX = e.clientX;
    const startY = e.clientY;
    const origX = frame.x;
    const origY = frame.y;
    let prevDx = 0;
    let prevDy = 0;
    let latestX = origX;
    let latestY = origY;
    let didMove = false;
    setIsDraggingFrame(true);

    const onMove = (ev: PointerEvent) => {
      const rawDx = ev.clientX - startX;
      const rawDy = ev.clientY - startY;
      if (!didMove && Math.hypot(rawDx, rawDy) < 4) return;
      didMove = true;
      const dx = rawDx / zoom;
      const dy = rawDy / zoom;
      if (isMultiSelected && onMoveSelectedFrames) {
        const stepDx = Math.round(dx - prevDx);
        const stepDy = Math.round(dy - prevDy);
        if (stepDx !== 0 || stepDy !== 0) {
          prevDx += stepDx;
          prevDy += stepDy;
          latestX = Math.round(origX + prevDx);
          latestY = Math.round(origY + prevDy);
          onMoveSelectedFrames(stepDx, stepDy);
        }
      } else {
        latestX = Math.round(origX + dx);
        latestY = Math.round(origY + dy);
        onUpdateFrame({
          ...frame,
          x: latestX,
          y: latestY,
        });
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setIsDraggingFrame(false);
      if (!didMove && selectOnlyOnClick && !isMultiSelected) {
        onSelectFrame(frame.id);
        return;
      }
      if ((latestX !== origX || latestY !== origY) && !isMultiSelected) {
        onFrameDragEnd?.({ ...frame, x: latestX, y: latestY }, { x: origX, y: origY });
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleResizePointerDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const origW = frame.width;
    const origH = frame.height;

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) / zoom;
      const dy = (ev.clientY - startY) / zoom;
      onUpdateFrame({
        ...frame,
        preset: 'custom',
        width: Math.max(320, Math.round(origW + dx)),
        height: Math.max(240, Math.round(origH + dy)),
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleOverlayClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    onSelectFrame(frame.id);
    if (tool !== 'comment') {
      onSelectComment(null);
    }
  };

  const handleCommentPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (tool !== 'comment' || e.button !== 0 || !frameContainerRef.current) return;
    e.stopPropagation();
    onSelectFrame(frame.id);

    const containerRect = frameContainerRef.current.getBoundingClientRect();
    const startX = Math.round((e.clientX - containerRect.left) / zoom);
    const startY = Math.round((e.clientY - containerRect.top) / zoom);

    let latestBox = { x: startX, y: startY, width: 0, height: 0 };
    setDragBox(latestBox);

    const onMove = (ev: PointerEvent) => {
      const curX = Math.round((ev.clientX - containerRect.left) / zoom);
      const curY = Math.round((ev.clientY - containerRect.top) / zoom);
      latestBox = {
        x: Math.min(startX, curX),
        y: Math.min(startY, curY),
        width: Math.abs(curX - startX),
        height: Math.abs(curY - startY),
      };
      setDragBox(latestBox);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setDragBox(null);
      const vp = detectViewport(startX);
      const sc = getScrollForViewport(vp);
      if (latestBox.width >= 8 && latestBox.height >= 8) {
        onCreateDraftPin(
          frame.id,
          latestBox.x,
          latestBox.y,
          latestBox.width,
          latestBox.height,
          vp,
          sc.x,
          sc.y,
        );
      } else {
        onCreateDraftPin(frame.id, startX, startY, undefined, undefined, vp, sc.x, sc.y);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const scrollIframeAtPoint = (
    targetIframe: HTMLIFrameElement | null,
    e: React.WheelEvent<HTMLDivElement>,
  ) => {
    if (!targetIframe?.contentWindow) return false;
    const dx = e.shiftKey && e.deltaX === 0 ? e.deltaY : e.deltaX;
    const dy = e.shiftKey && e.deltaX === 0 ? 0 : e.deltaY;
    try {
      const win = targetIframe.contentWindow;
      const doc = targetIframe.contentDocument;
      if (doc) {
        const rect = targetIframe.getBoundingClientRect();
        const localX = (e.clientX - rect.left) / zoom;
        const localY = (e.clientY - rect.top) / zoom;
        let el: Element | null = doc.elementFromPoint(localX, localY);

        while (el && el !== doc.documentElement && el !== doc.body) {
          const style = win.getComputedStyle(el);
          const canScrollY =
            (style.overflowY === 'auto' ||
              style.overflowY === 'scroll' ||
              style.overflowY === 'overlay') &&
            el.scrollHeight > el.clientHeight + 1;
          const canScrollX =
            (style.overflowX === 'auto' ||
              style.overflowX === 'scroll' ||
              style.overflowX === 'overlay') &&
            el.scrollWidth > el.clientWidth + 1;

          if ((canScrollY && dy !== 0) || (canScrollX && dx !== 0)) {
            const prevTop = el.scrollTop;
            const prevLeft = el.scrollLeft;
            el.scrollTo({
              top: canScrollY ? prevTop + dy : prevTop,
              left: canScrollX ? prevLeft + dx : prevLeft,
              behavior: 'instant' as ScrollBehavior,
            });
            if (el.scrollTop !== prevTop || el.scrollLeft !== prevLeft) {
              return true;
            }
          }
          el = el.parentElement;
        }

        const root = doc.scrollingElement || doc.documentElement || doc.body;
        if (root) {
          const prevTop = root.scrollTop;
          const prevLeft = root.scrollLeft;
          root.scrollTo({
            top: prevTop + dy,
            left: prevLeft + dx,
            behavior: 'instant' as ScrollBehavior,
          });
          if (root.scrollTop !== prevTop || root.scrollLeft !== prevLeft) {
            return true;
          }
        }
      }
      win.scrollBy({
        left: dx,
        top: dy,
        behavior: 'instant' as ScrollBehavior,
      });
      return true;
    } catch {
      return false;
    }
  };

  const handleOverlayWheel = (
    target: 'main' | 'mobile',
    e: React.WheelEvent<HTMLDivElement>,
  ) => {
    // Allow canvas pan/zoom when frame is not selected or in Hand/Zoom mode
    if (!isSelected || e.ctrlKey || e.metaKey || tool === 'hand') {
      return;
    }

    e.stopPropagation();

    const targetIframe =
      target === 'mobile' ? mobileIframeRef.current : mainIframeRef.current;

    if (frame.useProxy && scrollIframeAtPoint(targetIframe, e)) {
      return;
    }

    // Fallback for Direct (cross-origin) mode: let wheel events reach the iframe immediately
    setWheelPassThrough(true);
    if (wheelTimerRef.current) {
      window.clearTimeout(wheelTimerRef.current);
    }
    wheelTimerRef.current = window.setTimeout(() => {
      setWheelPassThrough(false);
    }, 1200);
  };

  const handleUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigateToUrl(urlInput);
  };

  const quickScreenSizes: Array<{
    label: string;
    width: number;
    height: number;
    preset: Exclude<ViewportPreset, 'custom'>;
  }> = [
    { label: 'Desktop', width: 1440, height: 900, preset: 'desktop' },
    { label: 'Laptop', width: 1280, height: 800, preset: 'desktop' },
    { label: 'Tablet', width: 768, height: 1024, preset: 'tablet' },
    { label: 'Mobile', width: 375, height: 812, preset: 'mobile' },
    { label: 'Mobile L', width: 390, height: 844, preset: 'mobile' },
  ];

  const mobileQuickSizes = [
    { label: 'Mobile S', width: 375, height: 812 },
    { label: 'Mobile', width: 390, height: 844 },
    { label: 'Mobile L', width: 430, height: 932 },
  ];

  const applyPreset = (preset: Exclude<ViewportPreset, 'custom'>) => {
    const dims = VIEWPORT_PRESETS[preset];
    onUpdateFrame({
      ...frame,
      preset,
      width: dims.width,
      height: dims.height,
    });
  };

  const handleExportPng = async (viewport: 'main' | 'mobile', fullPage = false) => {
    if (exportingPng) return;
    setShowExportMenu(null);
    setExportingPng(viewport);
    const isMobileVp = viewport === 'mobile';
    const targetIframe = isMobileVp ? mobileIframeRef.current : mainIframeRef.current;
    const w = isMobileVp ? mobileW : frame.width;
    const h = isMobileVp ? mobileH : frame.height;
    const vpLeft = isMobileVp ? containerPad * 2 + frame.width : containerPad;
    const scroll = isMobileVp ? mobileScroll : mainScroll;
    const vpComments = comments.filter((c) => (c.viewport || 'main') === viewport);
    const safeTitle = (frame.title || 'webcanvas')
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/gi, '-')
      .replace(/^-|-$/g, '');

    const result = await exportFramePng({
      iframe: targetIframe,
      width: w,
      height: h,
      vpLeft,
      vpTop: containerPad,
      scroll,
      comments: vpComments,
      fileName: `${safeTitle || 'pagina'}-${isMobileVp ? 'mobile' : 'desktop'}${fullPage ? '-completa' : ''}.png`,
      includeComments: true,
      fullPage,
    });

    setExportingPng(null);
    if (!result.ok) {
      setExportNotice(
        result.reason === 'cross-origin'
          ? 'Activa el modo Proxy en esta vista para exportar PNG'
          : 'No se pudo generar el PNG de esta vista',
      );
    } else {
      setExportNotice(fullPage ? 'PNG de página completa descargado' : 'PNG descargado');
    }
    window.setTimeout(() => setExportNotice(null), 3500);
  };

  const isMainFullPage = frame.prevHeight != null;
  const isMobileFullPage = frame.prevMobileHeight != null;

  const handleToggleFullPage = (viewport: 'main' | 'mobile') => {
    const isMobileVp = viewport === 'mobile';

    if (isMobileVp && frame.prevMobileHeight != null) {
      onUpdateFrame({
        ...frame,
        mobileHeight: frame.prevMobileHeight,
        prevMobileHeight: undefined,
      });
      return;
    }

    if (!isMobileVp && frame.prevHeight != null) {
      onUpdateFrame({
        ...frame,
        height: frame.prevHeight,
        preset: frame.prevPreset || frame.preset,
        prevHeight: undefined,
        prevPreset: undefined,
      });
      return;
    }

    const targetIframe = isMobileVp ? mobileIframeRef.current : mainIframeRef.current;
    let doc: Document | null = null;
    try {
      doc = targetIframe?.contentDocument || targetIframe?.contentWindow?.document || null;
    } catch {
      doc = null;
    }

    if (!doc || !doc.documentElement) {
      setExportNotice('Activa el modo Proxy en esta vista para expandir la página completa');
      window.setTimeout(() => setExportNotice(null), 3500);
      return;
    }

    const currentH = isMobileVp ? mobileH : frame.height;
    const docScrollH = Math.max(
      doc.documentElement.scrollHeight || 0,
      doc.body?.scrollHeight || 0,
    );
    const fullH = Math.min(12000, Math.max(400, docScrollH, currentH));

    // If frame was already left expanded without prevHeight metadata, restore default height
    if (currentH > 1200 && fullH <= currentH + 20) {
      if (isMobileVp) {
        onUpdateFrame({ ...frame, mobileHeight: 844, prevMobileHeight: undefined });
      } else {
        onUpdateFrame({ ...frame, height: 800, preset: 'desktop', prevHeight: undefined, prevPreset: undefined });
      }
      return;
    }

    if (isMobileVp) {
      onUpdateFrame({
        ...frame,
        prevMobileHeight: mobileH,
        mobileHeight: fullH,
      });
    } else {
      onUpdateFrame({
        ...frame,
        prevHeight: frame.height,
        prevPreset: frame.preset,
        preset: 'custom',
        height: fullH,
      });
    }
  };

  return (
    <div
      className="absolute group"
      style={{
        left: frame.x,
        top: frame.y,
        width: totalWidth,
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.shiftKey) {
          onSelectFrame(frame.id, true);
          return;
        }
        onContextMenuFrame(e, frame.id);
      }}
    >
      {/* Separate Top Option Bars for Desktop and Mobile (even when connected) */}
      {exportNotice && (
        <div className="mb-1.5 px-2.5 py-1 rounded-md bg-blue-600/90 text-white text-[11px] font-medium shadow-lg w-fit">
          {exportNotice}
        </div>
      )}
      <div
        className="flex items-start mb-2"
        style={{
          width: totalWidth,
          paddingLeft: containerPad,
          paddingRight: containerPad,
          gap: frame.hasMobile ? containerPad : 0,
        }}
      >
        {/* Main / Desktop Top Bar */}
        <div
          onPointerDown={handleHeaderPointerDown}
          style={{ width: frame.width }}
          className={`flex items-center justify-between gap-2.5 px-3.5 py-2 rounded-xl border text-sm transition-all duration-150 shrink-0 ${
            tool === 'hand' ? 'cursor-grab' : 'cursor-move'
          } ${
            isSelected
              ? 'bg-[#2c2c2c] border-blue-500/80 text-white shadow-lg'
              : 'bg-[#252525]/95 border-white/10 text-zinc-300 hover:border-white/25'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Globe className="w-4 h-4 text-blue-400 shrink-0" />
            <span className="font-medium truncate max-w-[160px] text-sm">{frame.title}</span>
            <div
              className="relative shrink-0"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setShowSizeMenu((v) => !v)}
                title="Cambiar tamaño de pantalla rápido"
                className="flex items-center gap-1 px-2 py-1 rounded-md bg-black/30 hover:bg-white/10 border border-white/10 text-xs font-mono text-zinc-300 hover:text-white cursor-pointer"
              >
                <span>
                  {frame.width}×{frame.height}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
              </button>
              {showSizeMenu && (
                <div className="absolute left-0 top-7 w-44 bg-[#252525] border border-white/15 rounded-lg shadow-2xl p-1 z-40">
                  {quickScreenSizes.map((opt) => {
                    const isCurrent =
                      frame.width === opt.width && frame.height === opt.height;
                    return (
                      <button
                        key={`${opt.label}-${opt.width}`}
                        type="button"
                        onClick={() => {
                          onUpdateFrame({
                            ...frame,
                            preset: opt.preset,
                            width: opt.width,
                            height: opt.height,
                          });
                          setShowSizeMenu(false);
                        }}
                        className={`w-full flex items-center justify-between px-2 py-1.5 rounded text-[11px] cursor-pointer ${
                          isCurrent
                            ? 'bg-blue-600/20 text-blue-300 font-medium'
                            : 'text-zinc-200 hover:bg-white/10'
                        }`}
                      >
                        <span>{opt.label}</span>
                        <span className="font-mono text-zinc-400">
                          {opt.width}×{opt.height}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* URL bar + Browser Navigation (Back, Forward, Refresh) */}
          <div
            className="flex items-center gap-1.5 flex-1 max-w-[360px]"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              title="Atrás"
              onClick={handleGoBack}
              className={`p-1.5 rounded-md hover:bg-white/10 text-zinc-300 cursor-pointer shrink-0 transition-opacity ${
                canGoBack ? 'opacity-100 hover:text-white' : 'opacity-40 hover:opacity-80'
              }`}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              title="Adelante"
              onClick={handleGoForward}
              className={`p-1.5 rounded-md hover:bg-white/10 text-zinc-300 cursor-pointer shrink-0 transition-opacity ${
                canGoForward ? 'opacity-100 hover:text-white' : 'opacity-40 hover:opacity-80'
              }`}
            >
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              title="Recargar página (Refresh)"
              onClick={handleRefresh}
              className="p-1.5 rounded-md hover:bg-white/10 text-zinc-300 hover:text-white cursor-pointer shrink-0"
            >
              <RotateCw className="w-4 h-4" />
            </button>
            <form onSubmit={handleUrlSubmit} className="flex-1 min-w-0">
              <input
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://..."
                className="w-full bg-black/35 border border-white/10 rounded-md px-2.5 py-1 text-xs text-zinc-200 focus:outline-none focus:border-blue-500"
              />
            </form>
          </div>

          {/* Quick actions */}
          <div
            className="flex items-center gap-1.5 shrink-0"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              title="Desktop (1280×800)"
              onClick={() => applyPreset('desktop')}
              className={`p-1.5 rounded-md hover:bg-white/10 ${
                frame.preset === 'desktop' ? 'text-blue-400 bg-white/10' : 'text-zinc-400'
              }`}
            >
              <Monitor className="w-4 h-4" />
            </button>
            <button
              type="button"
              title="Tablet (768×1024)"
              onClick={() => applyPreset('tablet')}
              className={`p-1.5 rounded-md hover:bg-white/10 ${
                frame.preset === 'tablet' ? 'text-blue-400 bg-white/10' : 'text-zinc-400'
              }`}
            >
              <Tablet className="w-4 h-4" />
            </button>
            <button
              type="button"
              title="Mobile (390×844)"
              onClick={() => applyPreset('mobile')}
              className={`p-1.5 rounded-md hover:bg-white/10 ${
                frame.preset === 'mobile' ? 'text-blue-400 bg-white/10' : 'text-zinc-400'
              }`}
            >
              <Smartphone className="w-4 h-4" />
            </button>

            <div className="w-px h-4 bg-white/10 mx-0.5" />

            <button
              type="button"
              title={
                frame.hasMobile
                  ? 'Ocultar vista Mobile'
                  : 'Incluir vista Mobile'
              }
              onClick={() =>
                onUpdateFrame({
                  ...frame,
                  hasMobile: !frame.hasMobile,
                  mobileWidth: frame.mobileWidth || 390,
                  mobileHeight: frame.mobileHeight || 844,
                })
              }
              className={`px-2 py-1 rounded-md text-xs font-medium flex items-center gap-1.5 border ${
                frame.hasMobile
                  ? 'border-blue-500/40 bg-blue-500/15 text-blue-300'
                  : 'border-zinc-600 bg-zinc-800 text-zinc-400'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              +Mobile
            </button>

            {(frame.hasMobile || canMergeViews) && onToggleSeparateViews && (
              <button
                type="button"
                title={
                  frame.hasMobile
                    ? 'Separar vistas Desktop y Mobile de esta página'
                    : 'Juntar vistas Desktop y Mobile de esta página'
                }
                onClick={() => onToggleSeparateViews(frame)}
                className={`px-2 py-1 rounded-md text-xs font-medium flex items-center gap-1 border cursor-pointer ${
                  !frame.hasMobile
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                    : 'border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10'
                }`}
              >
                {frame.hasMobile ? (
                  <>
                    <UnfoldHorizontal className="w-3.5 h-3.5" />
                    <span>Separar</span>
                  </>
                ) : (
                  <>
                    <FoldHorizontal className="w-3.5 h-3.5" />
                    <span>Juntar</span>
                  </>
                )}
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                title="Duplicar frame en otra resolución"
                onClick={() => setShowDupMenu((v) => !v)}
                className="p-1.5 rounded-md hover:bg-white/10 text-zinc-400 hover:text-white"
              >
                <CopyPlus className="w-4 h-4" />
              </button>
              {showDupMenu && (
                <div className="absolute right-0 top-7 w-44 bg-[#252525] border border-white/15 rounded-xl shadow-2xl p-1 z-50">
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    Duplicar como
                  </div>
                  {(['desktop', 'tablet', 'mobile'] as const).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        onDuplicateFrame(frame, preset);
                        setShowDupMenu(false);
                      }}
                      className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-xs text-zinc-200 hover:bg-blue-600 hover:text-white"
                    >
                      <span className="capitalize">{preset}</span>
                      <span className="text-[10px] opacity-75">
                        {VIEWPORT_PRESETS[preset].width}×{VIEWPORT_PRESETS[preset].height}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              title={
                isMainFullPage
                  ? 'Restaurar altura anterior'
                  : 'Ver página cargada completa (expandir altura)'
              }
              onClick={() => handleToggleFullPage('main')}
              className={`p-1.5 rounded-md hover:bg-white/10 cursor-pointer ${
                isMainFullPage
                  ? 'text-blue-400 bg-blue-500/15'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {isMainFullPage ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>

            <div className="relative">
              <button
                type="button"
                title="Exportar vista Desktop como PNG"
                disabled={exportingPng !== null}
                onClick={() => setShowExportMenu((v) => (v === 'main' ? null : 'main'))}
                className={`p-1.5 rounded-md hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer ${
                  exportingPng === 'main' ? 'opacity-50 animate-pulse' : ''
                }`}
              >
                <Camera className="w-4 h-4" />
              </button>
              {showExportMenu === 'main' && (
                <div className="absolute right-0 top-7 w-44 bg-[#252525] border border-white/15 rounded-lg shadow-2xl p-1 z-40">
                  <button
                    type="button"
                    onClick={() => handleExportPng('main', false)}
                    className="w-full text-left px-2.5 py-1.5 rounded text-[11px] text-zinc-200 hover:bg-white/10 cursor-pointer"
                  >
                    Vista actual (PNG)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportPng('main', true)}
                    className="w-full text-left px-2.5 py-1.5 rounded text-[11px] text-blue-300 hover:bg-blue-500/15 cursor-pointer font-medium"
                  >
                    Página completa (PNG)
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              title="Eliminar frame"
              onClick={() => onDeleteFrame(frame.id)}
              className="p-1.5 rounded-md hover:bg-red-500/20 text-zinc-400 hover:text-red-400"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Independent Mobile Top Bar (when connected) */}
        {frame.hasMobile && (
          <div
            onPointerDown={handleHeaderPointerDown}
            style={{ width: mobileW }}
            className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border text-xs transition-colors shrink-0 ${
              tool === 'hand' ? 'cursor-grab' : 'cursor-move'
            } ${
              isSelected
                ? 'bg-[#2c2c2c] border-blue-500/80 text-white shadow-lg'
                : 'bg-[#252525]/95 border-white/10 text-zinc-300 hover:border-white/25'
            }`}
          >
            <div
              className="relative flex items-center gap-1.5 shrink-0"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <Smartphone className="w-4 h-4 text-emerald-400" />
              <button
                type="button"
                onClick={() => setShowMobileSizeMenu((v) => !v)}
                title="Cambiar tamaño de vista Mobile"
                className="flex items-center gap-1 px-2 py-1 rounded-md bg-black/30 hover:bg-white/10 border border-white/10 text-xs font-mono text-zinc-300 hover:text-white cursor-pointer"
              >
                <span>
                  {mobileW}×{mobileH}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
              </button>
              {showMobileSizeMenu && (
                <div className="absolute left-0 top-7 w-40 bg-[#252525] border border-white/15 rounded-lg shadow-2xl p-1 z-40">
                  {mobileQuickSizes.map((opt) => {
                    const isCurrent =
                      mobileW === opt.width && mobileH === opt.height;
                    return (
                      <button
                        key={`${opt.label}-${opt.width}`}
                        type="button"
                        onClick={() => {
                          onUpdateFrame({
                            ...frame,
                            mobileWidth: opt.width,
                            mobileHeight: opt.height,
                          });
                          setShowMobileSizeMenu(false);
                        }}
                        className={`w-full flex items-center justify-between px-2 py-1.5 rounded text-[11px] cursor-pointer ${
                          isCurrent
                            ? 'bg-emerald-600/20 text-emerald-300 font-medium'
                            : 'text-zinc-200 hover:bg-white/10'
                        }`}
                      >
                        <span>{opt.label}</span>
                        <span className="font-mono text-zinc-400">
                          {opt.width}×{opt.height}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div
              className="flex items-center gap-1 flex-1 min-w-0"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                title="Atrás (Mobile)"
                onClick={() => {
                  try {
                    mobileIframeRef.current?.contentWindow?.history.back();
                  } catch {
                    // ignore
                  }
                }}
                className="p-1.5 rounded-md hover:bg-white/10 text-zinc-300 hover:text-white cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title="Adelante (Mobile)"
                onClick={() => {
                  try {
                    mobileIframeRef.current?.contentWindow?.history.forward();
                  } catch {
                    // ignore
                  }
                }}
                className="p-1.5 rounded-md hover:bg-white/10 text-zinc-300 hover:text-white cursor-pointer shrink-0"
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title="Recargar Mobile"
                onClick={() => setMobileReloadKey((k) => k + 1)}
                className="p-1.5 rounded-md hover:bg-white/10 text-zinc-300 hover:text-white cursor-pointer shrink-0"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  let norm = mobileUrlInput.trim();
                  if (!norm) return;
                  if (!/^https?:\/\//i.test(norm)) norm = `https://${norm}`;
                  setMobileUrlInput(norm);
                  onUpdateFrame({ ...frame, mobileUrl: norm });
                  setMobileReloadKey((k) => k + 1);
                }}
                className="flex-1 min-w-0"
              >
                <input
                  type="text"
                  value={mobileUrlInput}
                  onChange={(e) => setMobileUrlInput(e.target.value)}
                  placeholder="https://..."
                  className="w-full bg-black/35 border border-white/10 rounded-md px-2 py-1 text-xs text-zinc-200 focus:outline-none focus:border-blue-500"
                />
              </form>
            </div>

            <button
              type="button"
              title={
                isMobileFullPage
                  ? 'Restaurar altura Mobile anterior'
                  : 'Ver página Mobile completa (expandir altura)'
              }
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => handleToggleFullPage('mobile')}
              className={`p-1.5 rounded-md hover:bg-white/10 cursor-pointer shrink-0 ${
                isMobileFullPage
                  ? 'text-emerald-400 bg-emerald-500/15'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {isMobileFullPage ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>

            <div
              className="relative shrink-0"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                title="Exportar vista Mobile como PNG"
                disabled={exportingPng !== null}
                onClick={() => setShowExportMenu((v) => (v === 'mobile' ? null : 'mobile'))}
                className={`p-1.5 rounded-md hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer ${
                  exportingPng === 'mobile' ? 'opacity-50 animate-pulse' : ''
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
              {showExportMenu === 'mobile' && (
                <div className="absolute right-0 top-7 w-44 bg-[#252525] border border-white/15 rounded-lg shadow-2xl p-1 z-40">
                  <button
                    type="button"
                    onClick={() => handleExportPng('mobile', false)}
                    className="w-full text-left px-2.5 py-1.5 rounded text-[11px] text-zinc-200 hover:bg-white/10 cursor-pointer"
                  >
                    Vista actual (PNG)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportPng('mobile', true)}
                    className="w-full text-left px-2.5 py-1.5 rounded text-[11px] text-emerald-300 hover:bg-emerald-500/15 cursor-pointer font-medium"
                  >
                    Página completa (PNG)
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              title="Ocultar vista Mobile"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => onUpdateFrame({ ...frame, hasMobile: false })}
              className="p-1.5 rounded-md hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Unified Frame Viewport Container (encloses Desktop + optional Mobile) */}
      <div
        ref={frameContainerRef}
        onPointerDown={(e) => {
          if (tool === 'select') {
            handleHeaderPointerDown(e, !isSelected);
          } else {
            e.stopPropagation();
          }
        }}
        onWheel={(e) => {
          if (isSelected && !e.ctrlKey && !e.metaKey && tool !== 'hand') {
            e.stopPropagation();
          }
        }}
        onPointerLeave={() => {
          if (wheelPassThrough) setWheelPassThrough(false);
        }}
        className={`relative rounded-xl overflow-visible shadow-2xl transition-all duration-150 ${
          frame.hasMobile ? 'bg-[#18181b] p-[40px]' : 'bg-white'
        } ${
          isSelected ? 'ring-2 ring-blue-500' : 'ring-1 ring-white/20'
        }`}
        style={{
          width: totalWidth,
          height: totalHeight,
        }}
      >
        <div className={`flex items-start w-full h-full ${frame.hasMobile ? 'gap-[40px]' : 'gap-0'}`}>
          {/* Primary Viewport (Desktop / Tablet / Mobile) */}
          <div
            className="relative bg-white rounded-lg overflow-hidden shrink-0"
            style={{ width: frame.width, height: frame.height }}
          >
            <iframe
              ref={mainIframeRef}
              key={`${frame.id}-main-${frame.url}-${frame.useProxy}-${reloadKey}-${reloadToken}`}
              src={iframeSrc}
              title={frame.title}
              onLoad={() => handleIframeLoad(mainIframeRef.current)}
              style={{ pointerEvents: isDraggingFrame ? 'none' : 'auto' }}
              className="w-full h-full border-0 bg-white"
              sandbox={
                frame.useProxy
                  ? 'allow-scripts allow-same-origin allow-forms allow-popups'
                  : undefined
              }
            />
            {(tool === 'comment' || tool === 'hand' || !isSelected) && (
              <div
                onClick={handleOverlayClick}
                onPointerDown={handleCommentPointerDown}
                onWheel={(e) => handleOverlayWheel('main', e)}
                style={{ pointerEvents: wheelPassThrough ? 'none' : 'auto' }}
                className={`absolute inset-0 ${
                  tool === 'comment'
                    ? 'cursor-crosshair bg-blue-500/[0.03]'
                    : tool === 'hand'
                      ? 'cursor-grab'
                      : 'cursor-grab active:cursor-grabbing'
                }`}
              />
            )}
          </div>

          {/* Enclosed Mobile Viewport */}
          {frame.hasMobile && (
            <div
              ref={mobileBoxRef}
              className="relative bg-white rounded-lg overflow-hidden shrink-0 ring-1 ring-white/10"
              style={{ width: mobileW, height: mobileH }}
            >
              <iframe
                ref={mobileIframeRef}
                key={`${frame.id}-mobile-${mobileEffectiveUrl}-${frame.useProxy}-${reloadKey}-${mobileReloadKey}-${reloadToken}`}
                src={mobileIframeSrc}
                title={`${frame.title} (Mobile)`}
                onLoad={() => handleIframeLoad(mobileIframeRef.current, false)}
                style={{ pointerEvents: isDraggingFrame ? 'none' : 'auto' }}
                className="w-full h-full border-0 bg-white"
                sandbox={
                  frame.useProxy
                    ? 'allow-scripts allow-same-origin allow-forms allow-popups'
                    : undefined
                }
              />
              {(tool === 'comment' || tool === 'hand' || !isSelected) && (
                <div
                  onClick={handleOverlayClick}
                  onPointerDown={handleCommentPointerDown}
                  onWheel={(e) => handleOverlayWheel('mobile', e)}
                  style={{ pointerEvents: wheelPassThrough ? 'none' : 'auto' }}
                  className={`absolute inset-0 ${
                    tool === 'comment'
                      ? 'cursor-crosshair bg-blue-500/[0.03]'
                      : tool === 'hand'
                        ? 'cursor-grab'
                        : 'cursor-grab active:cursor-grabbing'
                  }`}
                />
              )}
            </div>
          )}
        </div>

        {/* Live Drag Selection Box for Comment Region */}
        {dragBox && dragBox.width > 0 && dragBox.height > 0 && (
          <div
            className="absolute z-20 pointer-events-none border-2 border-blue-500 bg-blue-500/15 rounded-md"
            style={{
              left: dragBox.x,
              top: dragBox.y,
              width: dragBox.width,
              height: dragBox.height,
            }}
          />
        )}

        {/* Comment Pins & Region Boxes (anchored to page scroll & clipped to viewport) */}
        {comments.map((comment) => {
          const isActive = activeCommentId === comment.id;
          const vp = comment.viewport || detectViewport(comment.x);
          const curSc = getScrollForViewport(vp);
          const visualX = comment.x - (curSc.x - (comment.scrollX || 0));
          const visualY = comment.y - (curSc.y - (comment.scrollY || 0));

          const pad = containerPad;
          const vpLeft = vp === 'mobile' ? pad * 2 + frame.width : pad;
          const vpTop = pad;
          const vpW = vp === 'mobile' ? mobileW : frame.width;
          const vpH = vp === 'mobile' ? mobileH : frame.height;
          const vpRight = vpLeft + vpW;
          const vpBottom = vpTop + vpH;

          const hasRegion =
            typeof comment.width === 'number' &&
            typeof comment.height === 'number' &&
            comment.width > 0 &&
            comment.height > 0;

          const rawW = comment.width || 0;
          const rawH = comment.height || 0;
          const clampedLeft = Math.max(vpLeft, visualX);
          const clampedTop = Math.max(vpTop, visualY);
          const clampedRight = Math.min(vpRight, visualX + rawW);
          const clampedBottom = Math.min(vpBottom, visualY + rawH);
          const clippedW = Math.max(0, clampedRight - clampedLeft);
          const clippedH = Math.max(0, clampedBottom - clampedTop);

          const regionOutOfView = hasRegion && (clippedW <= 0 || clippedH <= 0);
          const pinOutOfView =
            visualY < vpTop + 4 ||
            visualY > vpBottom ||
            visualX < vpLeft ||
            visualX > vpRight ||
            regionOutOfView;

          return (
            <React.Fragment key={comment.id}>
              {hasRegion && !regionOutOfView && (isActive || hoveredCommentId === comment.id) && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  onPointerDown={(e) => handleRegionMovePointerDown(comment, isActive, e)}
                  className={`absolute z-10 rounded-md border-2 transition-opacity ${
                    comment.resolved
                      ? 'opacity-30 border-zinc-400 bg-zinc-500/10 cursor-pointer'
                      : isActive
                        ? 'opacity-100 cursor-move'
                        : 'opacity-75 hover:opacity-100 cursor-pointer'
                  }`}
                  style={{
                    left: clampedLeft,
                    top: clampedTop,
                    width: clippedW,
                    height: clippedH,
                    borderColor: comment.resolved ? undefined : comment.color,
                    backgroundColor: comment.resolved ? undefined : `${comment.color}1a`,
                  }}
                >
                  {isActive && !comment.resolved && (
                    <>
                      <div
                        onPointerDown={(e) =>
                          handleRegionResizePointerDown(comment, 'nw', e)
                        }
                        title="Redimensionar recuadro"
                        className="absolute -left-1.5 -top-1.5 w-3 h-3 rounded-xs bg-white border-2 cursor-nwse-resize z-20"
                        style={{ borderColor: comment.color }}
                      />
                      <div
                        onPointerDown={(e) =>
                          handleRegionResizePointerDown(comment, 'ne', e)
                        }
                        title="Redimensionar recuadro"
                        className="absolute -right-1.5 -top-1.5 w-3 h-3 rounded-xs bg-white border-2 cursor-nesw-resize z-20"
                        style={{ borderColor: comment.color }}
                      />
                      <div
                        onPointerDown={(e) =>
                          handleRegionResizePointerDown(comment, 'sw', e)
                        }
                        title="Redimensionar recuadro"
                        className="absolute -left-1.5 -bottom-1.5 w-3 h-3 rounded-xs bg-white border-2 cursor-nesw-resize z-20"
                        style={{ borderColor: comment.color }}
                      />
                      <div
                        onPointerDown={(e) =>
                          handleRegionResizePointerDown(comment, 'se', e)
                        }
                        title="Redimensionar recuadro"
                        className="absolute -right-1.5 -bottom-1.5 w-3 h-3 rounded-xs bg-white border-2 cursor-nwse-resize z-20"
                        style={{ borderColor: comment.color }}
                      />
                    </>
                  )}
                </div>
              )}
              <div
                className={`group/pin absolute z-20 ${pinOutOfView ? 'opacity-0 pointer-events-none' : ''}`}
                style={{ left: visualX, top: visualY }}
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
              >
              {/* Pin bubble (draggable to move pin + region box) */}
              <button
                type="button"
                onMouseEnter={() => setHoveredCommentId(comment.id)}
                onMouseLeave={() =>
                  setHoveredCommentId((id) => (id === comment.id ? null : id))
                }
                onPointerDown={(e) => handleRegionMovePointerDown(comment, isActive, e)}
                className={`-translate-x-1/2 -translate-y-full flex items-center justify-center w-7 h-7 rounded-full rounded-bl-none shadow-lg border-2 text-xs font-bold transition-transform hover:scale-110 ${
                  comment.resolved ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'
                } ${
                  comment.resolved
                    ? 'bg-zinc-700 border-zinc-400 text-zinc-300 opacity-70'
                    : isActive
                      ? 'scale-110 border-white text-white'
                      : 'border-white text-white'
                }`}
                style={{
                  backgroundColor: comment.resolved ? undefined : comment.color,
                }}
              >
                {comment.resolved ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <span className="text-[10px] leading-none tracking-tight">
                    {getAuthorInitials(comment.author)}
                  </span>
                )}
              </button>

              {!isActive && (
                <div
                  style={{
                    transform: `scale(${1 / zoom})`,
                    transformOrigin: 'left center',
                  }}
                  className="hidden group-hover/pin:flex items-center gap-1.5 absolute left-[22px] -top-7 px-2.5 py-1.5 rounded-xl bg-[#252525]/95 border border-white/15 shadow-2xl text-xs whitespace-nowrap pointer-events-none z-40"
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: comment.color }}
                  />
                  <span className="font-semibold text-white shrink-0">
                    {comment.author}:
                  </span>
                  <span className="text-zinc-200 truncate max-w-[220px]">
                    {comment.text}
                  </span>
                  {comment.replies.length > 0 && (
                    <span className="text-[10px] text-zinc-400 shrink-0">
                      (+{comment.replies.length})
                    </span>
                  )}
                </div>
              )}

              {/* Thread Popover (same position as hover preview: right next to the user's bubble) */}
              {isActive && (
                <div
                  className="absolute left-[22px] -top-7 w-72 bg-[#252525] border border-white/15 rounded-xl shadow-2xl p-3 text-left z-30"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: comment.color }}
                      />
                      <span className="text-xs font-semibold text-white">
                        {comment.author}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onToggleResolveComment(comment.id)}
                        className={`px-2 py-0.5 rounded text-[11px] font-medium flex items-center gap-1 ${
                          comment.resolved
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-white/10 text-zinc-200 hover:bg-emerald-500/20 hover:text-emerald-300'
                        }`}
                      >
                        <Check className="w-3 h-3" />
                        {comment.resolved ? 'Resuelto' : 'Resolver'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectComment(null)}
                        className="p-1 text-zinc-400 hover:text-white rounded"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1 mb-2">
                    {COMMENT_TAGS.map((t) => {
                      const active = comment.tag === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() =>
                            onUpdateComment({
                              ...comment,
                              tag: active ? undefined : t.id,
                            })
                          }
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-medium cursor-pointer transition-colors ${
                            active
                              ? t.activeClass
                              : 'bg-black/25 border-white/10 text-zinc-400 hover:text-white'
                          }`}
                        >
                          {t.label}
                        </button>
                      );
                    })}
                  </div>

                  <p className="text-xs text-zinc-200 leading-relaxed mb-2.5">
                    {renderTextWithMentions(comment.text)}
                  </p>

                  {comment.replies.length > 0 && (
                    <div className="space-y-2 border-t border-white/10 pt-2 mb-2.5 max-h-36 overflow-y-auto">
                      {comment.replies.map((r) => (
                        <div key={r.id} className="text-xs">
                          <span
                            className="font-semibold mr-1.5"
                            style={{ color: r.color }}
                          >
                            {r.author}
                          </span>
                          <span className="text-zinc-300">
                            {renderTextWithMentions(r.text)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <MentionDropdown
                    query={getActiveMentionQuery(replyText)}
                    suggestions={mentionSuggestions}
                    onSelect={(name) =>
                      setReplyText(applyMentionSelection(replyText, name))
                    }
                  />

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!replyText.trim()) return;
                      onReplyComment(comment.id, replyText.trim());
                      clearReplyText();
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Responder... (usa @ para mencionar)"
                      className="flex-1 bg-black/40 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500"
                    />
                    <button
                      type="submit"
                      className="p-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </div>
              )}
            </div>
            </React.Fragment>
          );
        })}

        {/* Draft Pin / Region Box Input */}
        {draftPin && draftPin.frameId === frame.id && (
          <>
            {draftPin.width && draftPin.height && (
              <div
                className="absolute z-20 pointer-events-none border-2 border-blue-500 bg-blue-500/15 rounded-md"
                style={{
                  left: draftPin.x,
                  top: draftPin.y,
                  width: draftPin.width,
                  height: draftPin.height,
                }}
              />
            )}
            <div
              className="absolute z-30"
              style={{ left: draftPin.x, top: draftPin.y }}
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
            >
            <div className="-translate-x-1/2 -translate-y-full flex items-center justify-center w-7 h-7 rounded-full rounded-bl-none bg-blue-500 border-2 border-white shadow-lg">
              <MessageSquare className="w-3.5 h-3.5 text-white" />
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!draftText.trim()) return;
                onSubmitDraftComment(draftText.trim(), draftTag);
                clearDraftText();
                setDraftTag(undefined);
              }}
              style={{ left: draftPin.width ? draftPin.width + 14 : 22 }}
              className="absolute -top-7 w-72 bg-[#252525] border border-blue-500/60 rounded-xl shadow-2xl p-3"
            >
              <MentionDropdown
                query={getActiveMentionQuery(draftText)}
                suggestions={mentionSuggestions}
                onSelect={(name) =>
                  setDraftText(applyMentionSelection(draftText, name))
                }
              />
              <div className="flex flex-wrap items-center gap-1 mb-2">
                {COMMENT_TAGS.map((t) => {
                  const active = draftTag === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setDraftTag(active ? undefined : t.id)}
                      className={`px-1.5 py-0.5 rounded border text-[10px] font-medium cursor-pointer transition-colors ${
                        active
                          ? t.activeClass
                          : 'bg-black/25 border-white/10 text-zinc-400 hover:text-white'
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>
              <textarea
                autoFocus
                rows={2}
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                placeholder="Escribe tu comentario... (usa @ para mencionar)"
                className="w-full bg-black/40 border border-white/10 rounded-lg p-2 text-xs text-white focus:outline-none focus:border-blue-500 resize-none mb-2"
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    clearDraftText();
                    setDraftTag(undefined);
                    onCancelDraft();
                  } else if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    if (draftText.trim()) {
                      onSubmitDraftComment(draftText.trim(), draftTag);
                      clearDraftText();
                      setDraftTag(undefined);
                    }
                  }
                }}
              />
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    clearDraftText();
                    setDraftTag(undefined);
                    onCancelDraft();
                  }}
                  className="px-2.5 py-1 rounded-lg text-xs text-zinc-400 hover:text-white hover:bg-white/10"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-3 py-1 rounded-lg text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white"
                >
                  Publicar
                </button>
              </div>
            </form>
          </div>
          </>
        )}

        {/* Resize Handle (bottom-right) */}
        {tool === 'select' && (
          <div
            onPointerDown={handleResizePointerDown}
            title="Arrastrar para redimensionar"
            className="absolute -right-1.5 -bottom-1.5 w-3.5 h-3.5 rounded-sm bg-white border-2 border-blue-500 cursor-nwse-resize opacity-0 group-hover:opacity-100 transition-opacity z-20"
          />
        )}
      </div>
    </div>
  );
});
