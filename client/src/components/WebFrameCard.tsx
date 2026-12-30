import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  ImagePlus,
  Layers,
  Maximize2,
  Minimize2,
  Monitor,
  Tablet,
  Smartphone,
  RotateCw,
  Trash2,
  MessageSquare,
  ArrowUp,
  Check,
  CheckCircle2,
  MoreHorizontal,
  Pencil,
  X,
  CopyPlus,
} from 'lucide-react';
import {
  CommentImageDraftStrip,
  CommentImageList,
  CommentReactionTrigger,
  CommentReactionsBar,
  CommentRichToolbar,
  MentionDropdown,
  applyMentionSelection,
  formatRelativeTime,
  getActiveMentionQuery,
  renderTextWithMentions,
  toggleCommentReaction,
  useDraftStorage,
} from './MentionHelpers';
import { FrameExportMenu } from './FrameExportMenu';
import { FrameSizeMenu } from './FrameSizeMenu';
import { useI18n } from '../i18n';
import {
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
  isInGroup?: boolean;
  parentGroupId?: string;
  isParentGroupSelected?: boolean;
  onEnterParentGroup?: () => void;
  onDragParentGroup?: (e: React.PointerEvent) => void;
  onHoverParentGroup?: (hovered: boolean) => void;
  isPreSelected?: boolean;
  isDropTarget?: boolean;
  isDraggingGroup?: boolean;
  isDetaching?: boolean;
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
  onFrameDragMove?: (frame: WebFrame | null) => void;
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
  onSubmitDraftComment: (text: string, tag?: CommentTag, images?: string[]) => void;
  onUpdateDraftPin?: (patch: { x?: number; y?: number; width?: number; height?: number }) => void;
  onCancelDraft: () => void;
  onReplyComment: (commentId: string, text: string, images?: string[]) => void;
  onToggleResolveComment: (commentId: string) => void;
  onDeleteComment?: (commentId: string) => void;
  currentUserName?: string;
  currentUserColor?: string;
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
  isInGroup = false,
  parentGroupId,
  isParentGroupSelected = false,
  onEnterParentGroup,
  onDragParentGroup,
  onHoverParentGroup,
  isPreSelected = false,
  isDropTarget = false,
  isDraggingGroup = false,
  isDetaching = false,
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
  onFrameDragMove,
  onFrameDragEnd,
  onDuplicateFrame,
  onDeleteFrame,
  onToggleSeparateViews,
  onSelectComment,
  onCreateDraftPin,
  onSubmitDraftComment,
  onUpdateDraftPin,
  onCancelDraft,
  onReplyComment,
  onToggleResolveComment,
  onDeleteComment,
  currentUserName,
  currentUserColor,
  onUpdateComment,
  onReassignComment,
  onUndo,
  onRedo,
}) => {
  const { lang, t } = useI18n();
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
  const [embedBlocked, setEmbedBlocked] = useState(false);
  const screenshotInputRef = React.useRef<HTMLInputElement>(null);
  const suppressNextClickRef = React.useRef(false);

  const handleScreenshotUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateFrame({ ...frame, screenshotUrl: reader.result });
        setEmbedBlocked(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [showExportMenu, setShowExportMenu] = useState<'main' | 'mobile' | null>(null);
  const [draftTag, setDraftTag] = useState<CommentTag | undefined>(undefined);
  const [draftImages, setDraftImages] = useState<string[]>([]);
  const [replyImages, setReplyImages] = useState<string[]>([]);
  const [hoveredCommentId, setHoveredCommentId] = useState<string | null>(null);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [isDraggingFrame, setIsDraggingFrame] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [popoverOffsets, setPopoverOffsets] = useState<Record<string, { x: number; y: number }>>({});
  React.useEffect(() => {
    setPopoverOffsets({});
    setReplyImages([]);
    setEditingCommentId(null);
    setEditingText('');
    setMenuOpenId(null);
  }, [activeCommentId]);
  const handlePopoverDragStart = (
    commentId: string,
    e: React.PointerEvent<HTMLDivElement>,
  ) => {
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        'button, input, textarea, a, form, [role="button"], [contenteditable="true"], .cursor-text, p, img',
      )
    ) {
      return;
    }
    e.stopPropagation();
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const orig = popoverOffsets[commentId] || { x: 0, y: 0 };
    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) / zoom;
      const dy = (ev.clientY - startY) / zoom;
      setPopoverOffsets((prev) => ({
        ...prev,
        [commentId]: { x: orig.x + dx, y: orig.y + dy },
      }));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };
  const allowIndividualHover = !isInGroup || isParentGroupSelected;
  const [isEntered, setIsEntered] = useState(false);

  React.useEffect(() => {
    if (!isSelected || !allowIndividualHover || tool !== 'select') {
      setIsEntered(false);
    }
  }, [isSelected, allowIndividualHover, tool]);

  const iframeInteractive =
    isEntered && isSelected && !isDraggingFrame && tool !== 'hand' && allowIndividualHover;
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

  const mainIframeRef = React.useRef<HTMLIFrameElement | null>(null);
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
    onUpdateFrame({ ...frame, url: normalized, useProxy: true });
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

  const effectiveUseProxy = frame.url !== 'image://local';
  const iframeSrc = effectiveUseProxy
    ? `/api/proxy?url=${encodeURIComponent(frame.url)}`
    : frame.url;
  const mobileEffectiveUrl = frame.mobileUrl || frame.url;
  const mobileIframeSrc = effectiveUseProxy
    ? `/api/proxy?url=${encodeURIComponent(mobileEffectiveUrl)}`
    : mobileEffectiveUrl;

  const mobileW = frame.mobileWidth || 390;
  const mobileH = frame.mobileHeight || 844;
  const displayWidth = frame.width;
  const displayHeight = frame.height;
  const innerWidth = frame.hasMobile ? displayWidth + mobileW + containerPad : displayWidth;
  const totalWidth = frame.hasMobile ? displayWidth + mobileW + containerPad * 3 : displayWidth;
  const mainOpenCommentsCount = comments.filter((c) => !c.resolved).length;
  const isCompactBar = frame.width < 680;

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
    if (!iframe || !effectiveUseProxy) return;
    try {
      const win = iframe.contentWindow as (Window & typeof globalThis) | null;
      const doc = iframe.contentDocument;
      if (!win || !doc) return;

      win.addEventListener('pointerdown', (ev: PointerEvent) => {
        // Ignore right-click and middle-click so multi-selection stays intact for context menus
        if (ev.button !== 0) return;
        if (ev.shiftKey) {
          onSelectFrame(frame.id, true);
          return;
        }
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

      const readDocScroll = (targetEl?: Element | null) => ({
        x: Math.round(
          Math.max(
            targetEl?.scrollLeft || 0,
            doc.scrollingElement?.scrollLeft || 0,
            doc.documentElement?.scrollLeft || 0,
            doc.body?.scrollLeft || 0,
            win.scrollX || 0,
          ),
        ),
        y: Math.round(
          Math.max(
            targetEl?.scrollTop || 0,
            doc.scrollingElement?.scrollTop || 0,
            doc.documentElement?.scrollTop || 0,
            doc.body?.scrollTop || 0,
            win.scrollY || 0,
          ),
        ),
      });

      const readScroll = (ev?: Event) => {
        let targetEl: Element | null = doc.scrollingElement || doc.documentElement || doc.body;
        if (ev?.target && ev.target !== doc && ev.target instanceof Element) {
          if (ev.target.scrollHeight > ev.target.clientHeight + 1 || ev.target.scrollWidth > ev.target.clientWidth + 1) {
            targetEl = ev.target;
          }
        }
        const pos = readDocScroll(targetEl);
        if (isMain) {
          if (targetEl) mainScrollElRef.current = targetEl;
          setMainScroll(pos);
        } else {
          if (targetEl) mobileScrollElRef.current = targetEl;
          setMobileScroll(pos);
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
          const activeScrollEl = isMain ? mainScrollElRef.current : mobileScrollElRef.current;
          const pos = readDocScroll(activeScrollEl);
          localPos = {
            x: lx,
            y: ly,
            viewport: vp,
            scrollX: pos.x,
            scrollY: pos.y,
          };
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
    e: React.PointerEvent<HTMLElement>,
  ) => {
    e.stopPropagation();
    e.preventDefault();
    const targetEl = e.currentTarget;
    targetEl.setPointerCapture(e.pointerId);
    const resizeDir = corner === 'nw' || corner === 'se' ? 'nwse' : 'nesw';
    document.documentElement.dataset.resizing = resizeDir;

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
      delete document.documentElement.dataset.resizing;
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

  const handleDraftResizePointerDown = (
    corner: 'nw' | 'ne' | 'sw' | 'se',
    e: React.PointerEvent<HTMLElement>,
  ) => {
    if (!draftPin || !draftPin.width || !draftPin.height || !onUpdateDraftPin) return;
    e.stopPropagation();
    e.preventDefault();
    const targetEl = e.currentTarget;
    targetEl.setPointerCapture(e.pointerId);
    document.documentElement.dataset.resizing =
      corner === 'nw' || corner === 'se' ? 'nwse' : 'nesw';
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = draftPin.x;
    const origY = draftPin.y;
    const origW = draftPin.width;
    const origH = draftPin.height;
    const minSize = 24;
    const onMove = (ev: PointerEvent) => {
      const dx = Math.round((ev.clientX - startX) / zoom);
      const dy = Math.round((ev.clientY - startY) / zoom);
      let nextX = origX;
      let nextY = origY;
      let nextW = origW;
      let nextH = origH;
      if (corner.includes('e')) nextW = Math.max(minSize, origW + dx);
      if (corner.includes('s')) nextH = Math.max(minSize, origH + dy);
      if (corner.includes('w')) {
        const clamped = Math.min(dx, origW - minSize);
        nextX = origX + clamped;
        nextW = origW - clamped;
      }
      if (corner.includes('n')) {
        const clamped = Math.min(dy, origH - minSize);
        nextY = origY + clamped;
        nextH = origH - clamped;
      }
      onUpdateDraftPin({ x: nextX, y: nextY, width: nextW, height: nextH });
    };
    const cleanup = () => {
      delete document.documentElement.dataset.resizing;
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
    // Inside a closed group (before double-click): cannot select or pull out individual pages.
    // Dragging anywhere on the page moves the whole group, and clicking selects the group.
    if (isInGroup && !isParentGroupSelected) {
      if (onDragParentGroup) {
        onDragParentGroup(e);
      } else {
        onSelectFrame(frame.id);
      }
      return;
    }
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
    let rafId: number | null = null;
    let draggingFlagSet = false;

    const flushMove = () => {
      rafId = null;
      if (isMultiSelected && onMoveSelectedFrames) {
        const dx = latestX - (origX + prevDx);
        const dy = latestY - (origY + prevDy);
        if (dx !== 0 || dy !== 0) {
          prevDx += dx;
          prevDy += dy;
          onMoveSelectedFrames(dx, dy);
        }
      } else {
        onUpdateFrame({
          ...frame,
          x: latestX,
          y: latestY,
        });
      }
      onFrameDragMove?.({ ...frame, x: latestX, y: latestY });
    };

    const onMove = (ev: PointerEvent) => {
      const rawDx = ev.clientX - startX;
      const rawDy = ev.clientY - startY;
      if (!didMove && Math.hypot(rawDx, rawDy) < 4) return;
      didMove = true;
      if (!draggingFlagSet) {
        draggingFlagSet = true;
        setIsDraggingFrame(true);
      }
      latestX = Math.round(origX + rawDx / zoom);
      latestY = Math.round(origY + rawDy / zoom);
      if (rafId === null) {
        rafId = window.requestAnimationFrame(flushMove);
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        flushMove();
      }
      setIsDraggingFrame(false);
      if (didMove) {
        // Prevent the browser's synthetic click after drag from selecting the page
        suppressNextClickRef.current = true;
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 0);
      }
      if (!didMove && selectOnlyOnClick && !isMultiSelected) {
        onFrameDragMove?.(null);
        onSelectFrame(frame.id);
        return;
      }
      if ((latestX !== origX || latestY !== origY) && !isMultiSelected) {
        // Call dragEnd BEFORE dragMove(null) so dragGroupOrigBoundsRef is preserved!
        onFrameDragEnd?.({ ...frame, x: latestX, y: latestY }, { x: origX, y: origY });
      }
      onFrameDragMove?.(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const isImageFrame = frame.url === 'image://local';
  const handleResizePointerDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const origW = frame.width;
    const origH = frame.height;
    const aspect = origH > 0 ? origW / origH : 1;
    let rafId: number | null = null;
    let latestW = origW;
    let latestH = origH;
    setIsResizing(true);
    document.documentElement.dataset.resizing = 'nwse';

    // Capture DOM nodes once for zero-rerender 60fps direct DOM resizing
    const rootEl = document.querySelector(`[data-frame-id="${frame.id}"]`) as HTMLElement | null;
    const barEl = document.querySelector(`[data-frame-bar="${frame.id}"]`) as HTMLElement | null;
    const ringEl = document.querySelector(`[data-frame-ring="${frame.id}"]`) as HTMLElement | null;
    const outerEl = document.querySelector(`[data-frame-outer="${frame.id}"]`) as HTMLElement | null;
    const innerEl = document.querySelector(`[data-frame-inner="${frame.id}"]`) as HTMLElement | null;
    const viewportEl = document.querySelector(`[data-frame-viewport="${frame.id}"]`) as HTMLElement | null;
    const badgeEl = document.querySelector(`[data-frame-size-badge="${frame.id}"]`) as HTMLElement | null;
    const groupBoxEl = parentGroupId
      ? (document.querySelector(`[data-group-box="${parentGroupId}"]`) as HTMLElement | null)
      : null;
    const GROUP_PAD_X = 40;
    const GROUP_PAD_TOP = 78;
    const GROUP_PAD_BOTTOM = 40;
    const origBarH = barEl ? barEl.offsetHeight : 0;
    const groupOrigLeft = frame.x;
    const allGroupMembers: Array<{
      id: string;
      el: HTMLElement;
      origLeft: number;
      origTop: number;
      origW: number;
      origH: number;
      isSelf: boolean;
      shiftRight: boolean;
    }> = parentGroupId
      ? Array.from(document.querySelectorAll(`[data-parent-group="${parentGroupId}"]`)).map(
          (node) => {
            const el = node as HTMLElement;
            const id = el.getAttribute('data-frame-id') || '';
            const origLeft = parseFloat(el.style.left) || 0;
            const origTop = parseFloat(el.style.top) || 0;
            const origMemberW = el.offsetWidth || parseFloat(el.style.width) || 0;
            const origMemberH = el.offsetHeight || 0;
            const isSelf = id === frame.id;
            return {
              id,
              el,
              origLeft,
              origTop,
              origW: origMemberW,
              origH: origMemberH,
              isSelf,
              shiftRight: !isSelf && origLeft >= groupOrigLeft,
            };
          },
        )
      : [];
    const origGroupRect = groupBoxEl
      ? {
          left: groupBoxEl.style.left,
          top: groupBoxEl.style.top,
          width: groupBoxEl.style.width,
          height: groupBoxEl.style.height,
        }
      : null;

    const iframeDoc = (() => {
      try {
        return mainIframeRef.current?.contentDocument || null;
      } catch {
        return null;
      }
    })();
    if (iframeDoc && !iframeDoc.getElementById('wc-resize-perf')) {
      const style = iframeDoc.createElement('style');
      style.id = 'wc-resize-perf';
      style.textContent =
        'html.wc-resizing *, html.wc-resizing *::before, html.wc-resizing *::after { transition: none !important; }';
      iframeDoc.head?.appendChild(style);
    }
    iframeDoc?.documentElement?.classList.add('wc-resizing');
    let lastBp = origW < 640 ? 0 : origW < 768 ? 1 : origW < 1024 ? 2 : 3;

    const flushResize = () => {
      rafId = null;
      const dw = latestW - origW;
      const newTotalW = frame.hasMobile ? latestW + mobileW + containerPad * 3 : latestW;
      const newInnerW = frame.hasMobile ? latestW + mobileW + containerPad : latestW;
      const newOuterH = frame.hasMobile ? Math.max(latestH, mobileH) + containerPad : latestH;

      if (rootEl) rootEl.style.width = `${newTotalW}px`;
      if (ringEl) ringEl.style.width = `${newTotalW}px`;
      if (barEl) barEl.style.width = `${latestW}px`;
      if (outerEl) {
        outerEl.style.width = `${newTotalW}px`;
        outerEl.style.height = `${newOuterH}px`;
      }
      if (innerEl) innerEl.style.width = `${newInnerW}px`;
      if (viewportEl) {
        viewportEl.style.width = `${latestW}px`;
        viewportEl.style.height = `${latestH}px`;
      }
      if (badgeEl) {
        badgeEl.textContent = `${latestW} × ${latestH}`;
      }
      const nextBp = latestW < 640 ? 0 : latestW < 1024 ? 1 : 3;
      if (nextBp !== lastBp) {
        lastBp = nextBp;
        try {
          mainIframeRef.current?.contentWindow?.dispatchEvent(new Event('resize'));
        } catch {
          // Cross-origin iframe
        }
      }
      // Shift right-hand siblings and compute exact group bounds from all members
      if (groupBoxEl && allGroupMembers.length > 0) {
        const curBarH = barEl ? barEl.offsetHeight : origBarH;
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const m of allGroupMembers) {
          const mx = m.shiftRight ? Math.round(m.origLeft + dw) : m.origLeft;
          const my = m.origTop;
          const mw = m.isSelf ? newTotalW : m.origW;
          const mh = m.isSelf ? newOuterH + curBarH : m.origH;
          if (m.shiftRight) m.el.style.left = `${mx}px`;
          if (mx < minX) minX = mx;
          if (my < minY) minY = my;
          if (mx + mw > maxX) maxX = mx + mw;
          if (my + mh > maxY) maxY = my + mh;
        }
        groupBoxEl.style.left = `${minX - GROUP_PAD_X}px`;
        groupBoxEl.style.top = `${minY - GROUP_PAD_TOP}px`;
        groupBoxEl.style.width = `${maxX - minX + GROUP_PAD_X * 2}px`;
        groupBoxEl.style.height = `${maxY - minY + GROUP_PAD_TOP + GROUP_PAD_BOTTOM}px`;
      }
    };

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) / zoom;
      const dy = (ev.clientY - startY) / zoom;
      if (isImageFrame && !ev.shiftKey) {
        latestW = Math.max(80, Math.round(origW + dx));
        latestH = Math.max(60, Math.round(latestW / aspect));
      } else {
        latestW = Math.max(isImageFrame ? 80 : 320, Math.round(origW + dx));
        latestH = Math.max(isImageFrame ? 60 : 240, Math.round(origH + dy));
      }
      if (rafId === null) {
        rafId = window.requestAnimationFrame(flushResize);
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      setIsResizing(false);
      iframeDoc?.documentElement?.classList.remove('wc-resizing');
      delete document.documentElement.dataset.resizing;
      if (latestW !== origW || latestH !== origH) {
        onUpdateFrame({
          ...frame,
          preset: 'custom',
          width: latestW,
          height: latestH,
        });
      } else if (groupBoxEl && origGroupRect) {
        groupBoxEl.style.left = origGroupRect.left;
        groupBoxEl.style.top = origGroupRect.top;
        groupBoxEl.style.width = origGroupRect.width;
        groupBoxEl.style.height = origGroupRect.height;
        for (const m of allGroupMembers) {
          if (m.shiftRight) m.el.style.left = `${m.origLeft}px`;
        }
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleOverlayClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    if (e.shiftKey) {
      onSelectFrame(frame.id, true);
    } else {
      onSelectFrame(frame.id);
    }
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
              const isMainTarget = targetIframe === mainIframeRef.current;
              const nextPos = { x: Math.round(el.scrollLeft), y: Math.round(el.scrollTop) };
              if (isMainTarget) {
                mainScrollElRef.current = el;
                setMainScroll(nextPos);
              } else {
                mobileScrollElRef.current = el;
                setMobileScroll(nextPos);
              }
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
            const isMainTarget = targetIframe === mainIframeRef.current;
            const nextPos = { x: Math.round(root.scrollLeft), y: Math.round(root.scrollTop) };
            if (isMainTarget) {
              mainScrollElRef.current = root;
              setMainScroll(nextPos);
            } else {
              mobileScrollElRef.current = root;
              setMobileScroll(nextPos);
            }
            return true;
          }
        }
      }
      win.scrollBy({
        left: dx,
        top: dy,
        behavior: 'instant' as ScrollBehavior,
      });
      const isMainTarget = targetIframe === mainIframeRef.current;
      const nextPos = { x: Math.round(win.scrollX), y: Math.round(win.scrollY) };
      if (isMainTarget) {
        setMainScroll(nextPos);
      } else {
        setMobileScroll(nextPos);
      }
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

    if (effectiveUseProxy && scrollIframeAtPoint(targetIframe, e)) {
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
    window.requestAnimationFrame(() => {
      try {
        mainIframeRef.current?.contentWindow?.dispatchEvent(new Event('resize'));
      } catch {
        // Cross-origin iframe
      }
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
      vpTop: 0,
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

  const hasActiveComment =
    Boolean(activeCommentId && comments.some((c) => c.id === activeCommentId)) ||
    draftPin?.frameId === frame.id;

  return (
    <div
      data-frame-id={frame.id}
      data-parent-group={parentGroupId || undefined}
      className={`absolute group ${
        hasActiveComment
          ? 'z-[55]'
          : isDraggingFrame || isDraggingGroup
            ? 'opacity-70 z-30 will-change-[left,top]'
            : 'transition-opacity duration-150'
      }`}
      style={{
        left: frame.x,
        top: frame.y,
        width: totalWidth,
      }}
      onMouseEnter={() => {
        if (isInGroup) onHoverParentGroup?.(true);
      }}
      onMouseLeave={() => {
        if (isInGroup) onHoverParentGroup?.(false);
      }}
      onDoubleClick={(e) => {
        if (isInGroup && !isParentGroupSelected) {
          e.stopPropagation();
          onEnterParentGroup?.();
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onContextMenuFrame(e, frame.id);
      }}
    >
      {exportNotice && (
        <div className="mb-1.5 px-2.5 py-1 rounded-md bg-blue-600/90 text-white text-[11px] font-medium shadow-lg w-fit">
          {exportNotice}
        </div>
      )}
      <div
        data-frame-ring={frame.id}
        className={`relative rounded-2xl ${
          isResizing ? '' : 'transition-[box-shadow,border-color] duration-150'
        } ${
          frame.hasMobile
            ? `border-2 ${
                isSelected || isResizing
                  ? 'border-solid border-blue-400 shadow-[0_0_28px_5px_rgba(59,130,246,0.52)]'
                  : allowIndividualHover
                    ? 'border-dashed border-blue-400/50 hover:border-solid hover:border-blue-400 hover:ring-2 hover:ring-blue-400/80'
                    : 'border-dashed border-blue-400/50'
              } bg-blue-500/[0.04] shadow-2xl overflow-visible`
            : 'overflow-visible shadow-2xl'
        } ${
          isDetaching
            ? 'ring-2 ring-amber-400 shadow-[0_24px_60px_rgba(0,0,0,0.65)]'
            : isPreSelected || isDropTarget
              ? 'ring-2 ring-blue-400 shadow-[0_0_0_4px_rgba(96,165,250,0.28)]'
              : (isSelected || isResizing) && !frame.hasMobile
                ? isEntered
                  ? 'ring-2 ring-blue-300 shadow-[0_0_32px_6px_rgba(59,130,246,0.68)]'
                  : 'ring-2 ring-blue-400 shadow-[0_0_28px_5px_rgba(59,130,246,0.52)]'
                : !frame.hasMobile && allowIndividualHover
                  ? 'ring-1 ring-white/15 hover:ring-4 hover:ring-blue-400/90'
                  : !frame.hasMobile
                    ? 'ring-1 ring-white/15'
                    : ''
        }`}
        style={{
          width: totalWidth,
          paddingTop: 0,
        }}
      >
      {frame.hasMobile && (() => {
        const resolvedCount = comments.filter((c) => c.resolved).length;
        const totalComments = comments.length;
        const resolvedPct = totalComments > 0 ? Math.round((resolvedCount / totalComments) * 100) : 0;
        return (
          <div
            onPointerDown={handleHeaderPointerDown}
            className="flex items-center justify-between gap-2 px-3 py-1.5 mb-[40px] border-b border-blue-400/30 bg-[#252525]/90 rounded-t-2xl"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-400 border border-white/30 shrink-0" />
              <Layers className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span className="text-xs font-semibold text-white truncate max-w-[200px]">
                {frame.title}
              </span>
              <span className="text-[11px] text-zinc-400 shrink-0">
                2 {t.viewsCount}
              </span>
              {totalComments > 0 && (
                <div className="flex items-center gap-1.5 px-1.5 py-0.5 rounded bg-black/30 border border-white/10 shrink-0">
                  <div className="w-12 h-1.5 rounded-full bg-zinc-700 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 transition-all duration-300"
                      style={{ width: `${resolvedPct}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-mono text-zinc-300">
                    {resolvedCount}/{totalComments}
                  </span>
                </div>
              )}
            </div>
            {onToggleSeparateViews && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => onToggleSeparateViews(frame)}
                className="px-2 py-0.5 rounded-md bg-white/10 hover:bg-red-500/20 text-zinc-200 hover:text-red-300 text-[11px] font-medium cursor-pointer shrink-0"
              >
                {t.separate}
              </button>
            )}
          </div>
        );
      })()}
      <div
        className="flex items-start mb-0"
        style={{
          width: totalWidth,
          paddingLeft: containerPad,
          paddingRight: containerPad,
          gap: frame.hasMobile ? containerPad : 0,
        }}
      >
        {/* Main / Desktop Top Bar (flush to viewport below; hidden for pure image frames) */}
        {!isImageFrame && (
        <div
          data-frame-bar={frame.id}
          onPointerDown={handleHeaderPointerDown}
          style={{ width: displayWidth }}
          className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b text-xs transition-[background-color,border-color] duration-150 shrink-0 ${
            frame.hasMobile
              ? 'rounded-t-xl rounded-b-none border-x border-t border-white/10'
              : 'rounded-t-2xl rounded-b-none border-white/10'
          } ${
            tool === 'hand' ? '' : ''
          } ${
            isSelected
              ? 'bg-[#2c2c2c] text-white'
              : 'bg-[#252525] text-zinc-300'
          }`}
        >
          {/* URL bar + Browser Navigation (Back, Forward, Refresh) + Viewport selector */}
          <div
            className={`flex items-center gap-1 flex-1 min-w-[210px] ${
              isCompactBar ? 'max-w-full' : 'max-w-[460px]'
            }`}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              title={t.back}
              onClick={handleGoBack}
              className={`wc-btn-icon shrink-0 transition-opacity ${
                canGoBack ? 'opacity-100' : 'opacity-40 hover:opacity-80'
              }`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title={t.forward}
              onClick={handleGoForward}
              className={`wc-btn-icon shrink-0 transition-opacity ${
                canGoForward ? 'opacity-100' : 'opacity-40 hover:opacity-80'
              }`}
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title={t.reload}
              onClick={handleRefresh}
              className="wc-btn-icon shrink-0"
            >
              <RotateCw className="w-3.5 h-3.5" />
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
            <FrameSizeMenu
              width={frame.width}
              height={frame.height}
              options={quickScreenSizes}
              open={showSizeMenu}
              align="right"
              accent="blue"
              title={t.quickSizeTitle}
              onToggle={() => setShowSizeMenu((v) => !v)}
              onSelect={(opt) => {
                onUpdateFrame({
                  ...frame,
                  preset: opt.preset ?? frame.preset,
                  width: opt.width,
                  height: opt.height,
                });
                setShowSizeMenu(false);
                window.requestAnimationFrame(() => {
                  try {
                    mainIframeRef.current?.contentWindow?.dispatchEvent(new Event('resize'));
                  } catch {
                    // Cross-origin iframe
                  }
                });
              }}
            />
          </div>

          {/* Quick actions */}
          <div
            className="flex flex-wrap items-center gap-1 shrink-0 max-w-full"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div
              title={`${mainOpenCommentsCount} comentarios abiertos (${comments.length} total)`}
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs font-mono border shrink-0 ${
                mainOpenCommentsCount > 0
                  ? 'bg-blue-500/15 border-blue-500/40 text-blue-300'
                  : 'bg-black/25 border-white/10 text-zinc-400'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0" />
              <span>{mainOpenCommentsCount}</span>
            </div>

            <div className="w-px h-4 bg-white/10 mx-0.5" />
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

            <div className="relative">
              <button
                type="button"
                title={t.duplicateFrameTitle}
                onClick={() => setShowDupMenu((v) => !v)}
                className="p-1.5 rounded-md hover:bg-white/10 text-zinc-400 hover:text-white"
              >
                <CopyPlus className="w-4 h-4" />
              </button>
              {showDupMenu && (
                <div className="absolute right-0 top-7 w-44 bg-[#252525] border border-white/15 rounded-xl shadow-2xl p-1 z-50">
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    {t.duplicateAs}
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
                  ? t.fullPageRestore
                  : t.fullPageExpand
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

            <FrameExportMenu
              viewport="main"
              open={showExportMenu === 'main'}
              exporting={exportingPng === 'main'}
              disabled={exportingPng !== null}
              onToggle={() => setShowExportMenu((v) => (v === 'main' ? null : 'main'))}
              onExport={(fullPage) => handleExportPng('main', fullPage)}
            />

            <button
              type="button"
              title={t.embedBlockedTooltip}
              onClick={() => setEmbedBlocked((v) => !v)}
              className={`wc-btn-icon ${embedBlocked || frame.screenshotUrl ? 'text-amber-300 bg-amber-500/15' : ''}`}
            >
              <ImagePlus className="w-3.5 h-3.5" />
            </button>

            <input
              ref={screenshotInputRef}
              type="file"
              accept="image/*"
              onChange={handleScreenshotUpload}
              className="hidden"
            />

            <button
              type="button"
              title={t.deleteFrame}
              onClick={() => onDeleteFrame(frame.id)}
              className="p-1.5 rounded-md hover:bg-red-500/20 text-zinc-400 hover:text-red-400"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
        )}

        {/* Independent Mobile Top Bar (same style & control order as Main bar) */}
        {frame.hasMobile && (
          <div
            onPointerDown={handleHeaderPointerDown}
            style={{ width: mobileW }}
            className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-t-xl rounded-b-none border-x border-t border-b border-white/10 text-xs transition-[background-color,border-color] duration-150 shrink-0 ${
              tool === 'hand' ? '' : ''
            } ${
              isSelected
                ? 'bg-[#2c2c2c] text-white'
                : 'bg-[#252525] text-zinc-300'
            }`}
          >
            <div
              className="flex items-center gap-1 flex-1 min-w-[210px]"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                title={t.backMobile}
                onClick={() => {
                  try {
                    mobileIframeRef.current?.contentWindow?.history.back();
                  } catch {
                    // ignore
                  }
                }}
                className="wc-btn-icon shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title={t.forwardMobile}
                onClick={() => {
                  try {
                    mobileIframeRef.current?.contentWindow?.history.forward();
                  } catch {
                    // ignore
                  }
                }}
                className="wc-btn-icon shrink-0"
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title={t.reloadMobile}
                onClick={() => setMobileReloadKey((k) => k + 1)}
                className="wc-btn-icon shrink-0"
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
                  className="w-full bg-black/35 border border-white/10 rounded-md px-2.5 py-1 text-xs text-zinc-200 focus:outline-none focus:border-blue-500"
                />
              </form>
              <FrameSizeMenu
                width={mobileW}
                height={mobileH}
                options={mobileQuickSizes}
                open={showMobileSizeMenu}
                align="right"
                accent="blue"
                title={t.quickMobileSizeTitle}
                onToggle={() => setShowMobileSizeMenu((v) => !v)}
                onSelect={(opt) => {
                  onUpdateFrame({
                    ...frame,
                    mobileWidth: opt.width,
                    mobileHeight: opt.height,
                  });
                  setShowMobileSizeMenu(false);
                }}
              />
            </div>

            <button
              type="button"
              title={
                isMobileFullPage
                  ? t.fullPageMobileRestore
                  : t.fullPageMobileExpand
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

            <FrameExportMenu
              viewport="mobile"
              open={showExportMenu === 'mobile'}
              exporting={exportingPng === 'mobile'}
              disabled={exportingPng !== null}
              onToggle={() => setShowExportMenu((v) => (v === 'mobile' ? null : 'mobile'))}
              onExport={(fullPage) => handleExportPng('mobile', fullPage)}
            />

            <button
              type="button"
              title={t.hideMobileView}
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
        data-frame-outer={frame.id}
        onPointerDown={(e) => {
          if (tool === 'hand') {
            return;
          }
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
        className={`relative overflow-visible ${
          isResizing ? 'will-change-[width,height]' : ''
        } ${
          frame.hasMobile
            ? 'bg-transparent px-[40px] pb-[40px] pt-0'
            : isImageFrame
              ? 'rounded-2xl bg-transparent'
              : 'rounded-t-none rounded-b-2xl bg-[#18181b]'
        }`}
        style={{
          width: totalWidth,
          height: frame.hasMobile ? Math.max(displayHeight, mobileH) + containerPad : displayHeight,
        }}
      >
        <div
          data-frame-inner={frame.id}
          className={`flex items-start h-full ${frame.hasMobile ? 'gap-[40px]' : 'gap-0'}`}
          style={{ width: innerWidth }}
        >
          {/* Primary Viewport (Desktop / Tablet / Mobile) */}
          <div
            data-frame-viewport={frame.id}
            className={`relative overflow-hidden shrink-0 ${
              isResizing ? 'will-change-[width,height]' : ''
            } ${
              frame.hasMobile
                ? 'rounded-t-none rounded-b-xl border-x border-b border-white/10 bg-[#18181b]'
                : isImageFrame
                  ? 'rounded-2xl bg-transparent'
                  : 'rounded-t-none rounded-b-2xl bg-[#18181b]'
            }`}
            style={{ width: displayWidth, height: displayHeight, contain: 'layout style size' }}
          >
            {frame.screenshotUrl ? (
              <img
                src={frame.screenshotUrl}
                alt={frame.title}
                className="w-full h-full object-cover object-top select-none"
                draggable={false}
              />
            ) : embedBlocked ? (
              <div className="w-full h-full flex flex-col items-center justify-center gap-3 p-6 text-center bg-[#18181b]">
                <div className="w-12 h-12 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center">
                  <ImagePlus className="w-6 h-6 text-zinc-400" />
                </div>
                <div className="space-y-1 max-w-xs">
                  <p className="text-sm font-semibold text-white">
                    {t.embedBlockedTitle}
                  </p>
                  <p className="text-xs text-zinc-400">
                    {t.embedBlockedDesc}
                  </p>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => screenshotInputRef.current?.click()}
                    className="wc-btn-primary"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>{t.uploadScreenshot}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.open(frame.url, '_blank', 'noopener,noreferrer')}
                    className="wc-btn-secondary"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{t.openWeb}</span>
                  </button>
                </div>
              </div>
            ) : (
              <iframe
                ref={mainIframeRef}
                key={`${frame.id}-main-${frame.url}-${effectiveUseProxy}-${reloadKey}-${reloadToken}`}
                src={iframeSrc}
                title={frame.title}
                onLoad={() => handleIframeLoad(mainIframeRef.current)}
                onError={() => setEmbedBlocked(true)}
                style={{
                  pointerEvents: iframeInteractive && !isResizing ? 'auto' : 'none',
                  width: '100%',
                  height: '100%',
                }}
                className="border-0 bg-[#18181b] shrink-0"
                sandbox={
                  effectiveUseProxy
                    ? 'allow-scripts allow-same-origin allow-forms allow-popups'
                    : undefined
                }
              />
            )}
            {isResizing && (
              <div
                data-frame-size-badge={frame.id}
                className="pointer-events-none absolute bottom-3 right-3 px-2 py-0.5 rounded-md bg-blue-600/90 text-white text-[11px] font-mono font-semibold shadow-lg z-30"
              >
                {displayWidth} × {displayHeight}
              </div>
            )}
            {(tool === 'comment' || !iframeInteractive) && tool !== 'hand' && !embedBlocked && (
              <div
                onClick={handleOverlayClick}
                onDoubleClick={(e) => {
                  if (allowIndividualHover && tool === 'select') {
                    e.stopPropagation();
                    if (!isSelected) onSelectFrame(frame.id, false);
                    setIsEntered(true);
                  }
                }}
                onPointerDown={handleCommentPointerDown}
                onWheel={(e) => handleOverlayWheel('main', e)}
                style={{ pointerEvents: wheelPassThrough ? 'none' : 'auto' }}
                className={`absolute inset-0 ${
                  tool === 'comment'
                    ? 'cursor-comment bg-blue-500/[0.03]'
                    : ''
                }`}
              />
            )}
          </div>

          {/* Enclosed Mobile Viewport */}
          {frame.hasMobile && (
            <div
              ref={mobileBoxRef}
              className="relative bg-[#18181b] rounded-t-none rounded-b-xl border-x border-b border-white/10 overflow-hidden shrink-0"
              style={{ width: mobileW, height: mobileH }}
            >
              <iframe
                ref={mobileIframeRef}
                key={`${frame.id}-mobile-${mobileEffectiveUrl}-${effectiveUseProxy}-${reloadKey}-${mobileReloadKey}-${reloadToken}`}
                src={mobileIframeSrc}
                title={`${frame.title} (Mobile)`}
                onLoad={() => handleIframeLoad(mobileIframeRef.current, false)}
                style={{ pointerEvents: iframeInteractive ? 'auto' : 'none' }}
                className="w-full h-full border-0 bg-[#18181b]"
                sandbox={
                  effectiveUseProxy
                    ? 'allow-scripts allow-same-origin allow-forms allow-popups'
                    : undefined
                }
              />
              {(tool === 'comment' || !iframeInteractive) && tool !== 'hand' && (
                <div
                  onClick={handleOverlayClick}
                  onDoubleClick={(e) => {
                    if (allowIndividualHover && tool === 'select') {
                      e.stopPropagation();
                      if (!isSelected) onSelectFrame(frame.id, false);
                      setIsEntered(true);
                    }
                  }}
                  onPointerDown={handleCommentPointerDown}
                  onWheel={(e) => handleOverlayWheel('mobile', e)}
                  style={{ pointerEvents: wheelPassThrough ? 'none' : 'auto' }}
                  className={`absolute inset-0 ${
                    tool === 'comment'
                      ? 'cursor-comment bg-blue-500/[0.03]'
                      : ''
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
          const vpTop = 0;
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
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!isActive) onSelectComment(comment.id);
                  }}
                  className={`absolute z-10 rounded-md border-2 transition-opacity ${
                    comment.resolved
                      ? 'opacity-30 border-zinc-400 bg-zinc-500/10 cursor-pointer'
                      : isActive
                        ? 'opacity-100 border-solid'
                        : 'opacity-85 border-dashed hover:opacity-100 cursor-pointer'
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
                          handleRegionResizePointerDown(comment, 'ne', e)
                        }
                        title="Redimensionar recuadro"
                        className="absolute -right-1.5 -top-1.5 w-3 h-3 rounded-xs bg-white border-2 cursor-nesw-resize z-20 transition-transform duration-150 hover:scale-125 hover:shadow-[0_0_0_3px_rgba(96,165,250,0.4)]"
                        style={{ borderColor: comment.color }}
                      />
                      <div
                        onPointerDown={(e) =>
                          handleRegionResizePointerDown(comment, 'sw', e)
                        }
                        title="Redimensionar recuadro"
                        className="absolute -left-1.5 -bottom-1.5 w-3 h-3 rounded-xs bg-white border-2 cursor-nesw-resize z-20 transition-transform duration-150 hover:scale-125 hover:shadow-[0_0_0_3px_rgba(96,165,250,0.4)]"
                        style={{ borderColor: comment.color }}
                      />
                      <div
                        onPointerDown={(e) =>
                          handleRegionResizePointerDown(comment, 'se', e)
                        }
                        title="Redimensionar recuadro"
                        className="absolute -right-1.5 -bottom-1.5 w-3 h-3 rounded-xs bg-white border-2 cursor-nwse-resize z-20 transition-transform duration-150 hover:scale-125 hover:shadow-[0_0_0_3px_rgba(96,165,250,0.4)]"
                        style={{ borderColor: comment.color }}
                      />
                    </>
                  )}
                </div>
              )}
              <div
                className={`group/pin absolute ${isActive ? 'z-[60]' : 'z-20'} ${pinOutOfView ? 'opacity-0 pointer-events-none' : ''}`}
                style={{ left: visualX, top: visualY }}
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
              >
              {/* Pin bubble (resizes region box from top-left when active) */}
              <button
                type="button"
                onMouseEnter={() => setHoveredCommentId(comment.id)}
                onMouseLeave={() =>
                  setHoveredCommentId((id) => (id === comment.id ? null : id))
                }
                onPointerDown={(e) => {
                  if (hasRegion && !comment.resolved) {
                    if (!isActive) onSelectComment(comment.id);
                    handleRegionResizePointerDown(comment, 'nw', e);
                  } else {
                    e.stopPropagation();
                    onSelectComment(comment.id);
                  }
                }}
                className={`-translate-x-1/2 -translate-y-full flex items-center justify-center w-7 h-7 rounded-full rounded-bl-none shadow-lg border-2 text-xs font-bold transition-transform hover:scale-110 ${
                  comment.resolved
                    ? 'cursor-pointer'
                    : hasRegion
                      ? 'cursor-nwse-resize'
                      : 'cursor-pointer'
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
                  className="hidden group-hover/pin:flex items-center gap-2.5 absolute left-[24px] -top-8 px-3 py-2 rounded-[18px] bg-[#2c2c2c] border border-white/10 shadow-[0_12px_32px_rgba(0,0,0,0.45)] text-xs pointer-events-none z-40 min-w-[180px] max-w-[280px]"
                >
                  <span
                    className="w-6 h-6 rounded-full inline-flex items-center justify-center text-[10px] font-bold text-white shrink-0"
                    style={{ backgroundColor: comment.color }}
                  >
                    {getAuthorInitials(comment.author)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 leading-tight">
                      <span className="font-semibold text-white truncate">
                        {comment.author}
                      </span>
                      <span className="text-[10px] text-zinc-400 shrink-0">
                        {formatRelativeTime(comment.createdAt, lang)}
                      </span>
                    </div>
                    <div className="text-[12px] text-zinc-200 truncate leading-snug mt-0.5">
                      {comment.text}
                    </div>
                  </div>
                </div>
              )}

              {/* Thread Popover (constant screen scale regardless of zoom) */}
              {isActive && (() => {
                const offset = popoverOffsets[comment.id] || { x: 0, y: 0 };
                const isAuthor = Boolean(
                  currentUserName &&
                    comment.author.trim().toLowerCase() ===
                      currentUserName.trim().toLowerCase(),
                );
                return (
                <div
                  style={{
                    left: 22 + offset.x,
                    top: -28 + offset.y,
                    transform: `scale(${1 / zoom})`,
                    transformOrigin: 'left top',
                  }}
                  className="select-text cursor-grab active:cursor-grabbing absolute w-[340px] bg-[#2c2c2c] border border-white/10 rounded-[14px] shadow-[0_18px_48px_rgba(0,0,0,0.55)] text-left z-30"
                  onPointerDown={(e) => handlePopoverDragStart(comment.id, e)}
                  onWheel={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (menuOpenId) setMenuOpenId(null);
                  }}
                  onContextMenu={(e) => e.stopPropagation()}
                >
                  {/* Header bar matching reference */}
                  <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-white/[0.08] select-none">
                    <span className="text-[13px] font-semibold text-white">
                      {lang === 'en' ? 'Comment' : 'Comentario'}
                    </span>
                    <div className="relative flex items-center gap-1">
                      {isAuthor && onDeleteComment && (
                        <button
                          type="button"
                          title={t.deleteComment}
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteComment(comment.id);
                          }}
                          className="p-1 rounded-md text-zinc-300 hover:bg-red-500/20 hover:text-red-400 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        title={comment.resolved ? t.reopenComment : t.markResolved}
                        onClick={() => onToggleResolveComment(comment.id)}
                        className={`p-1 rounded-md cursor-pointer transition-colors ${
                          comment.resolved
                            ? 'text-emerald-300 bg-emerald-500/15'
                            : 'text-zinc-300 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        title={t.close}
                        onClick={() => onSelectComment(null)}
                        className="p-1 text-zinc-300 hover:bg-white/10 hover:text-white rounded-md cursor-pointer transition-colors"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Unified thread messages directly on card surface */}
                  <div className="px-3.5 py-3 space-y-4 max-h-64 overflow-y-auto overscroll-contain">
                    <div className="group/msg relative flex items-start gap-2.5">
                      <span
                        className="w-6 h-6 rounded-full inline-flex items-center justify-center text-[10px] font-bold text-white shrink-0 select-none"
                        style={{ backgroundColor: comment.color }}
                      >
                        {getAuthorInitials(comment.author)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-baseline gap-1.5 flex-wrap min-w-0">
                            <span className="text-[13px] font-semibold text-white">
                              {comment.author}
                            </span>
                            <span className="text-[12px] text-zinc-400">
                              {formatRelativeTime(comment.createdAt, lang)}
                            </span>
                            {comment.editedAt && (
                              <span className="text-[11px] italic text-zinc-400">
                                {t.editedLabel}
                              </span>
                            )}
                          </div>
                          {isAuthor && (
                            <div className="relative shrink-0">
                              <button
                                type="button"
                                title={lang === 'en' ? 'Edit text' : 'Editar texto'}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setMenuOpenId((prev) =>
                                    prev === `msg-${comment.id}` ? null : `msg-${comment.id}`,
                                  );
                                }}
                                className="p-0.5 rounded text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
                              >
                                <MoreHorizontal className="w-3.5 h-3.5" />
                              </button>
                              {menuOpenId === `msg-${comment.id}` && (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className="wc-popover-in absolute right-0 top-full mt-1 w-32 bg-[#1e1e22] border border-white/15 rounded-lg shadow-2xl p-1 z-50"
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingCommentId(comment.id);
                                      setEditingText(comment.text);
                                      setMenuOpenId(null);
                                    }}
                                    className="w-full flex items-center gap-2 px-2 py-1 rounded text-xs text-zinc-200 hover:bg-white/10 cursor-pointer"
                                  >
                                    <Pencil className="w-3 h-3" />
                                    <span>{lang === 'en' ? 'Edit text' : 'Editar texto'}</span>
                                  </button>
                                  {onDeleteComment && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onDeleteComment(comment.id);
                                        setMenuOpenId(null);
                                      }}
                                      className="w-full flex items-center gap-2 px-2 py-1 rounded text-xs text-red-400 hover:bg-red-500/20 cursor-pointer"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                      <span>{t.deleteComment}</span>
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                        {editingCommentId === comment.id ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const next = editingText.trim();
                              if (!next && !(comment.images && comment.images.length > 0)) return;
                              if (next !== comment.text) {
                                onUpdateComment({
                                  ...comment,
                                  text: next,
                                  editedAt: new Date().toISOString(),
                                });
                              }
                              setEditingCommentId(null);
                            }}
                            className="mt-1.5 space-y-1.5"
                          >
                            <textarea
                              autoFocus
                              rows={2}
                              value={editingText}
                              onChange={(e) => setEditingText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  e.preventDefault();
                                  setEditingCommentId(null);
                                } else if (e.key === 'Enter' && !e.shiftKey) {
                                  e.preventDefault();
                                  const next = editingText.trim();
                                  if (next !== comment.text && (next || (comment.images && comment.images.length > 0))) {
                                    onUpdateComment({
                                      ...comment,
                                      text: next,
                                      editedAt: new Date().toISOString(),
                                    });
                                  }
                                  setEditingCommentId(null);
                                }
                              }}
                              className="w-full bg-black/40 border border-blue-500/70 rounded-lg p-2 text-xs text-white focus:outline-none resize-none"
                            />
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingCommentId(null)}
                                className="px-2 py-0.5 rounded text-[11px] text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
                              >
                                {t.cancel}
                              </button>
                              <button
                                type="submit"
                                className="px-2.5 py-0.5 rounded text-[11px] font-medium bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
                              >
                                {t.saveProfile}
                              </button>
                            </div>
                          </form>
                        ) : (
                          <div className="mt-1.5 flex items-start justify-between gap-2">
                            <p className="select-text cursor-text text-[13px] text-white/95 leading-snug break-words flex-1 min-w-0">
                              {renderTextWithMentions(comment.text)}
                            </p>
                            <CommentReactionTrigger
                              onToggleReaction={(emoji) =>
                                onUpdateComment({
                                  ...comment,
                                  reactions: toggleCommentReaction(
                                    comment.reactions,
                                    emoji,
                                    currentUserName || '',
                                  ),
                                })
                              }
                            />
                          </div>
                        )}
                        <CommentImageList images={comment.images} />
                        <CommentReactionsBar
                          reactions={comment.reactions}
                          currentUserName={currentUserName}
                          onToggleReaction={(emoji) =>
                            onUpdateComment({
                              ...comment,
                              reactions: toggleCommentReaction(comment.reactions, emoji, currentUserName || ''),
                            })
                          }
                        />
                      </div>
                    </div>

                    {comment.replies.map((r) => {
                      const isReplyAuthor = Boolean(
                        currentUserName &&
                          r.author.trim().toLowerCase() ===
                            currentUserName.trim().toLowerCase(),
                      );
                      const replyEditKey = `reply:${r.id}`;
                      const replyMenuKey = `reply-${r.id}`;
                      return (
                      <div key={r.id} className="group/msg relative flex items-start gap-2.5">
                        <span
                          className="w-6 h-6 rounded-full inline-flex items-center justify-center text-[10px] font-bold text-white shrink-0 select-none"
                          style={{ backgroundColor: r.color }}
                        >
                          {getAuthorInitials(r.author)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-baseline gap-1.5 flex-wrap min-w-0">
                              <span className="text-[13px] font-semibold text-white">
                                {r.author}
                              </span>
                              <span className="text-[12px] text-zinc-400">
                                {formatRelativeTime(r.createdAt, lang)}
                              </span>
                              {r.editedAt && (
                                <span className="text-[11px] italic text-zinc-400">
                                  {t.editedLabel}
                                </span>
                              )}
                            </div>
                            {isReplyAuthor && (
                              <div className="relative shrink-0">
                                <button
                                  type="button"
                                  title={lang === 'en' ? 'Edit text' : 'Editar texto'}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setMenuOpenId((prev) =>
                                      prev === replyMenuKey ? null : replyMenuKey,
                                    );
                                  }}
                                  className="p-0.5 rounded text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
                                >
                                  <MoreHorizontal className="w-3.5 h-3.5" />
                                </button>
                                {menuOpenId === replyMenuKey && (
                                  <div
                                    onClick={(e) => e.stopPropagation()}
                                    className="wc-popover-in absolute right-0 top-full mt-1 w-32 bg-[#1e1e22] border border-white/15 rounded-lg shadow-2xl p-1 z-50"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingCommentId(replyEditKey);
                                        setEditingText(r.text);
                                        setMenuOpenId(null);
                                      }}
                                      className="w-full flex items-center gap-2 px-2 py-1 rounded text-xs text-zinc-200 hover:bg-white/10 cursor-pointer"
                                    >
                                      <Pencil className="w-3 h-3" />
                                      <span>{lang === 'en' ? 'Edit text' : 'Editar texto'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onUpdateComment({
                                          ...comment,
                                          replies: comment.replies.filter((item) => item.id !== r.id),
                                        });
                                        setMenuOpenId(null);
                                      }}
                                      className="w-full flex items-center gap-2 px-2 py-1 rounded text-xs text-red-400 hover:bg-red-500/20 cursor-pointer"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                      <span>{lang === 'en' ? 'Delete' : 'Eliminar'}</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                          {editingCommentId === replyEditKey ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                const next = editingText.trim();
                                if (!next && !(r.images && r.images.length > 0)) return;
                                if (next !== r.text) {
                                  onUpdateComment({
                                    ...comment,
                                    replies: comment.replies.map((item) =>
                                      item.id === r.id
                                        ? { ...item, text: next, editedAt: new Date().toISOString() }
                                        : item,
                                    ),
                                  });
                                }
                                setEditingCommentId(null);
                              }}
                              className="mt-1.5 space-y-1.5"
                            >
                              <textarea
                                autoFocus
                                rows={2}
                                value={editingText}
                                onChange={(e) => setEditingText(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Escape') {
                                    e.preventDefault();
                                    setEditingCommentId(null);
                                  } else if (e.key === 'Enter' && !e.shiftKey) {
                                    e.preventDefault();
                                    const next = editingText.trim();
                                    if (next !== r.text && (next || (r.images && r.images.length > 0))) {
                                      onUpdateComment({
                                        ...comment,
                                        replies: comment.replies.map((item) =>
                                          item.id === r.id
                                            ? { ...item, text: next, editedAt: new Date().toISOString() }
                                            : item,
                                        ),
                                      });
                                    }
                                    setEditingCommentId(null);
                                  }
                                }}
                                className="w-full bg-black/40 border border-blue-500/70 rounded-lg p-2 text-xs text-white focus:outline-none resize-none"
                              />
                              <div className="flex justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setEditingCommentId(null)}
                                  className="px-2 py-0.5 rounded text-[11px] text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
                                >
                                  {t.cancel}
                                </button>
                                <button
                                  type="submit"
                                  className="px-2.5 py-0.5 rounded text-[11px] font-medium bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
                                >
                                  {t.saveProfile}
                                </button>
                              </div>
                            </form>
                          ) : (
                            <div className="mt-1.5 flex items-start justify-between gap-2">
                              <p className="select-text cursor-text text-[13px] text-white/95 leading-snug break-words flex-1 min-w-0">
                                {renderTextWithMentions(r.text)}
                              </p>
                              <CommentReactionTrigger
                                onToggleReaction={(emoji) =>
                                  onUpdateComment({
                                    ...comment,
                                    replies: comment.replies.map((item) =>
                                      item.id === r.id
                                        ? {
                                            ...item,
                                            reactions: toggleCommentReaction(
                                              item.reactions,
                                              emoji,
                                              currentUserName || '',
                                            ),
                                          }
                                        : item,
                                    ),
                                  })
                                }
                              />
                            </div>
                          )}
                          <CommentImageList images={r.images} />
                          <CommentReactionsBar
                            reactions={r.reactions}
                            currentUserName={currentUserName}
                            onToggleReaction={(emoji) =>
                              onUpdateComment({
                                ...comment,
                                replies: comment.replies.map((item) =>
                                  item.id === r.id
                                    ? {
                                        ...item,
                                        reactions: toggleCommentReaction(
                                          item.reactions,
                                          emoji,
                                          currentUserName || '',
                                        ),
                                      }
                                    : item,
                                ),
                              })
                            }
                          />
                        </div>
                      </div>
                      );
                    })}
                  </div>

                  {/* Reply composer row matching reference */}
                  <div className="px-3.5 pb-3 pt-1">
                    <MentionDropdown
                      query={getActiveMentionQuery(replyText)}
                      suggestions={mentionSuggestions}
                      onSelect={(name) =>
                        setReplyText(applyMentionSelection(replyText, name))
                      }
                    />
                    <CommentImageDraftStrip
                      images={replyImages}
                      onRemove={(idx) => setReplyImages((prev) => prev.filter((_, i) => i !== idx))}
                    />
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!replyText.trim() && replyImages.length === 0) return;
                        onReplyComment(comment.id, replyText.trim(), replyImages);
                        clearReplyText();
                        setReplyImages([]);
                      }}
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-6 h-6 rounded-full inline-flex items-center justify-center text-[10px] font-bold text-white shrink-0 select-none"
                          style={{ backgroundColor: currentUserColor || comment.color }}
                        >
                          {getAuthorInitials(currentUserName || comment.author)}
                        </span>
                        <div className="flex-1 flex items-center gap-1.5 bg-[#1f1f1f] border border-white/15 focus-within:border-[#0d99ff] rounded-full pl-3.5 pr-1 py-1">
                          <input
                            type="text"
                            value={replyText}
                            onChange={(e) => setReplyText(e.target.value)}
                            placeholder={lang === 'en' ? 'Reply' : 'Responder'}
                            className="flex-1 min-w-0 bg-transparent text-[13px] text-white placeholder:text-zinc-400 focus:outline-none"
                          />
                          <button
                            type="submit"
                            title={t.sendTooltip}
                            disabled={!replyText.trim() && replyImages.length === 0}
                            className={`w-6 h-6 rounded-full inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                              replyText.trim() || replyImages.length > 0
                                ? 'bg-[#0d99ff] hover:bg-[#0c8ce9] text-white'
                                : 'bg-white/20 text-zinc-400 cursor-not-allowed'
                            }`}
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="pl-8 pt-1.5">
                        <CommentRichToolbar
                          onInsertEmoji={(em) => setReplyText(`${replyText}${em}`)}
                          onAddImage={(url) => setReplyImages((prev) => [...prev, url])}
                          onInsertMention={() =>
                            setReplyText(replyText && !replyText.endsWith(' ') ? `${replyText} @` : `${replyText}@`)
                          }
                        />
                      </div>
                    </form>
                  </div>
                </div>
                );
              })()}
            </div>
            </React.Fragment>
          );
        })}

        {/* Draft Pin / Region Box Input */}
        {draftPin && draftPin.frameId === frame.id && (
          <>
            {draftPin.width && draftPin.height && (
              <div
                className="absolute z-20 border-2 border-blue-500 bg-blue-500/15 rounded-md pointer-events-none"
                style={{
                  left: draftPin.x,
                  top: draftPin.y,
                  width: draftPin.width,
                  height: draftPin.height,
                }}
              >
                <div
                  onPointerDown={(e) => handleDraftResizePointerDown('ne', e)}
                  title="Redimensionar recuadro"
                  className="pointer-events-auto absolute -right-1.5 -top-1.5 w-3 h-3 rounded-xs bg-white border-2 border-blue-500 cursor-nesw-resize z-20 transition-transform duration-150 hover:scale-125 hover:shadow-[0_0_0_3px_rgba(96,165,250,0.4)]"
                />
                <div
                  onPointerDown={(e) => handleDraftResizePointerDown('sw', e)}
                  title="Redimensionar recuadro"
                  className="pointer-events-auto absolute -left-1.5 -bottom-1.5 w-3 h-3 rounded-xs bg-white border-2 border-blue-500 cursor-nesw-resize z-20 transition-transform duration-150 hover:scale-125 hover:shadow-[0_0_0_3px_rgba(96,165,250,0.4)]"
                />
                <div
                  onPointerDown={(e) => handleDraftResizePointerDown('se', e)}
                  title="Redimensionar recuadro"
                  className="pointer-events-auto absolute -right-1.5 -bottom-1.5 w-3 h-3 rounded-xs bg-white border-2 border-blue-500 cursor-nwse-resize z-20 transition-transform duration-150 hover:scale-125 hover:shadow-[0_0_0_3px_rgba(96,165,250,0.4)]"
                />
              </div>
            )}
            <div
              className="absolute z-[60]"
              style={{ left: draftPin.x, top: draftPin.y }}
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
            >
            <div
              onPointerDown={(e) => {
                if (draftPin.width && draftPin.height) {
                  handleDraftResizePointerDown('nw', e);
                }
              }}
              className={`-translate-x-1/2 -translate-y-full flex items-center justify-center w-7 h-7 rounded-full rounded-bl-none bg-blue-500 border-2 border-white shadow-lg ${
                draftPin.width && draftPin.height ? 'cursor-nwse-resize' : ''
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 text-white" />
            </div>
            {(() => {
              const hasDraftContent = Boolean(draftText.trim() || draftImages.length > 0);
              return (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!hasDraftContent) return;
                    onSubmitDraftComment(draftText.trim(), draftTag, draftImages);
                    clearDraftText();
                    setDraftTag(undefined);
                    setDraftImages([]);
                  }}
                  style={{
                    left: draftPin.width ? draftPin.width + 14 : 24,
                    transform: `scale(${1 / zoom})`,
                    transformOrigin: 'left top',
                  }}
                  className="absolute -top-7 w-[296px] bg-[#2c2c2c] ring-1 ring-[#0d99ff] shadow-[0_16px_40px_rgba(0,0,0,0.5)] rounded-[14px] p-3"
                >
                  <MentionDropdown
                    query={getActiveMentionQuery(draftText)}
                    suggestions={mentionSuggestions}
                    onSelect={(name) =>
                      setDraftText(applyMentionSelection(draftText, name))
                    }
                  />
                  <div className="flex items-center gap-2">
                    <textarea
                      autoFocus
                      rows={hasDraftContent ? 2 : 1}
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                      placeholder={t.addCommentPlaceholder}
                      className="flex-1 bg-transparent text-[13px] text-white placeholder:text-zinc-400 focus:outline-none resize-none leading-snug py-1"
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.preventDefault();
                          clearDraftText();
                          setDraftTag(undefined);
                          setDraftImages([]);
                          onCancelDraft();
                        } else if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          if (hasDraftContent) {
                            onSubmitDraftComment(draftText.trim(), draftTag, draftImages);
                            clearDraftText();
                            setDraftTag(undefined);
                            setDraftImages([]);
                          }
                        }
                      }}
                    />
                  </div>
                  <CommentImageDraftStrip
                    images={draftImages}
                    onRemove={(idx) => setDraftImages((prev) => prev.filter((_, i) => i !== idx))}
                  />
                  <div className="flex items-center justify-between gap-1.5 pt-2 mt-1 border-t border-white/[0.08]">
                    <CommentRichToolbar
                      onInsertEmoji={(em) => setDraftText(`${draftText}${em}`)}
                      onAddImage={(url) => setDraftImages((prev) => [...prev, url])}
                      onInsertMention={() =>
                        setDraftText(draftText && !draftText.endsWith(' ') ? `${draftText} @` : `${draftText}@`)
                      }
                    />
                    <button
                      type="submit"
                      disabled={!hasDraftContent}
                      title={t.sendTooltip}
                      className={`w-7 h-7 rounded-full inline-flex items-center justify-center shrink-0 transition-colors ${
                        hasDraftContent
                          ? 'bg-[#0d99ff] hover:bg-[#0c8ce9] text-white cursor-pointer'
                          : 'bg-white/15 text-zinc-500 cursor-not-allowed'
                      }`}
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </form>
              );
            })()}
          </div>
          </>
        )}

        {/* Resize Handle (concentric rounded corner arc, 13px offset from rounded-2xl = 16px radius) */}
        {tool === 'select' && allowIndividualHover && (
          <div
            onPointerDown={handleResizePointerDown}
            title={t.resizeTooltip}
            className={`group/resize absolute -right-[15px] -bottom-[15px] w-[36px] h-[36px] transition-opacity duration-150 z-20 ${
              isSelected || isResizing
                ? 'opacity-100'
                : 'opacity-0 group-hover:opacity-100'
            }`}
            style={{ cursor: 'nwse-resize' }}
          >
            <svg
              viewBox="0 0 36 36"
              className="w-[36px] h-[36px] overflow-visible pointer-events-none drop-shadow-[0_1px_3px_rgba(0,0,0,0.45)]"
              fill="none"
            >
              <path
                d="M 5 34 A 29 29 0 0 0 34 5"
                stroke="#f4f4f5"
                strokeLinecap="round"
                className={`${
                  isResizing ? 'stroke-[5.5]' : 'stroke-[3.5] group-active/resize:stroke-[5.5]'
                } transition-[stroke-width] duration-100`}
              />
            </svg>
          </div>
        )}
      </div>
      </div>
    </div>
  );
});
