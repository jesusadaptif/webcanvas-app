import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Globe,
  Monitor,
  Tablet,
  Smartphone,
  RotateCw,
  Trash2,
  Shield,
  MessageSquare,
  Check,
  Send,
  X,
  CopyPlus,
} from 'lucide-react';
import {
  VIEWPORT_PRESETS,
  type CanvasTool,
  type CommentThread,
  type ViewportPreset,
  type WebFrame,
} from '../types';

interface WebFrameCardProps {
  frame: WebFrame;
  comments: CommentThread[];
  tool: CanvasTool;
  zoom: number;
  isSelected: boolean;
  activeCommentId: string | null;
  draftPin: { frameId: string; x: number; y: number } | null;
  reloadToken?: number;
  onSelectFrame: (frameId: string) => void;
  onContextMenuFrame: (e: React.MouseEvent, frameId: string) => void;
  onUpdateFrame: (frame: WebFrame) => void;
  onDuplicateFrame: (frame: WebFrame, targetPreset: Exclude<ViewportPreset, 'custom'>) => void;
  onDeleteFrame: (frameId: string) => void;
  onSelectComment: (commentId: string | null) => void;
  onCreateDraftPin: (frameId: string, x: number, y: number) => void;
  onSubmitDraftComment: (text: string) => void;
  onCancelDraft: () => void;
  onReplyComment: (commentId: string, text: string) => void;
  onToggleResolveComment: (commentId: string) => void;
}

export const WebFrameCard: React.FC<WebFrameCardProps> = ({
  frame,
  comments,
  tool,
  zoom,
  isSelected,
  activeCommentId,
  draftPin,
  reloadToken = 0,
  onSelectFrame,
  onContextMenuFrame,
  onUpdateFrame,
  onDuplicateFrame,
  onDeleteFrame,
  onSelectComment,
  onCreateDraftPin,
  onSubmitDraftComment,
  onCancelDraft,
  onReplyComment,
  onToggleResolveComment,
}) => {
  const [urlInput, setUrlInput] = useState(frame.url);
  const [reloadKey, setReloadKey] = useState(0);
  const [draftText, setDraftText] = useState('');
  const [replyText, setReplyText] = useState('');
  const [showDupMenu, setShowDupMenu] = useState(false);
  const [history, setHistory] = useState<string[]>([frame.url]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const [wheelPassThrough, setWheelPassThrough] = useState(false);

  const mainIframeRef = React.useRef<HTMLIFrameElement>(null);
  const mobileIframeRef = React.useRef<HTMLIFrameElement>(null);
  const mobileBoxRef = React.useRef<HTMLDivElement>(null);
  const wheelTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    setUrlInput(frame.url);
    setHistory((prev) => {
      if (prev[historyIndex] === frame.url) return prev;
      const next = prev.slice(0, historyIndex + 1);
      next.push(frame.url);
      setHistoryIndex(next.length - 1);
      return next;
    });
  }, [frame.url]);

  const canGoBack = historyIndex > 0;
  const canGoForward = historyIndex < history.length - 1;

  const handleGoBack = () => {
    if (!canGoBack) return;
    const nextIndex = historyIndex - 1;
    const targetUrl = history[nextIndex];
    setHistoryIndex(nextIndex);
    setUrlInput(targetUrl);
    onUpdateFrame({ ...frame, url: targetUrl });
    setReloadKey((k) => k + 1);
  };

  const handleGoForward = () => {
    if (!canGoForward) return;
    const nextIndex = historyIndex + 1;
    const targetUrl = history[nextIndex];
    setHistoryIndex(nextIndex);
    setUrlInput(targetUrl);
    onUpdateFrame({ ...frame, url: targetUrl });
    setReloadKey((k) => k + 1);
  };

  const iframeSrc = frame.useProxy
    ? `/api/proxy?url=${encodeURIComponent(frame.url)}`
    : frame.url;

  const mobileW = frame.mobileWidth || 390;
  const mobileH = frame.mobileHeight || 844;
  const totalWidth = frame.hasMobile ? frame.width + mobileW + 24 : frame.width;
  const totalHeight = frame.hasMobile ? Math.max(frame.height, mobileH) + 12 : frame.height;

  const handleHeaderPointerDown = (e: React.PointerEvent) => {
    if (tool === 'hand') return;
    e.stopPropagation();
    onSelectFrame(frame.id);

    const startX = e.clientX;
    const startY = e.clientY;
    const origX = frame.x;
    const origY = frame.y;

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) / zoom;
      const dy = (ev.clientY - startY) / zoom;
      onUpdateFrame({
        ...frame,
        x: Math.round(origX + dx),
        y: Math.round(origY + dy),
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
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

    if (tool === 'comment') {
      const rect = e.currentTarget.getBoundingClientRect();
      const localX = Math.round((e.clientX - rect.left) / zoom);
      const localY = Math.round((e.clientY - rect.top) / zoom);
      onCreateDraftPin(frame.id, localX, localY);
    } else {
      onSelectComment(null);
    }
  };

  const handleOverlayWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    // Allow canvas zoom (Ctrl/Cmd + wheel) and Hand pan
    if (e.ctrlKey || e.metaKey || tool === 'hand') {
      return;
    }

    e.stopPropagation();

    let targetIframe = mainIframeRef.current;
    if (frame.hasMobile && mobileBoxRef.current) {
      const mobileRect = mobileBoxRef.current.getBoundingClientRect();
      if (
        e.clientX >= mobileRect.left &&
        e.clientX <= mobileRect.right &&
        e.clientY >= mobileRect.top &&
        e.clientY <= mobileRect.bottom
      ) {
        targetIframe = mobileIframeRef.current;
      }
    }

    if (frame.useProxy && targetIframe?.contentWindow) {
      try {
        targetIframe.contentWindow.scrollBy({
          left: e.deltaX,
          top: e.deltaY,
          behavior: 'auto',
        });
        return;
      } catch {
        // Fallback below if cross-origin
      }
    }

    // Fallback for Direct (cross-origin) mode: briefly let wheel events reach the iframe
    setWheelPassThrough(true);
    if (wheelTimerRef.current) {
      window.clearTimeout(wheelTimerRef.current);
    }
    wheelTimerRef.current = window.setTimeout(() => {
      setWheelPassThrough(false);
    }, 300);
  };

  const handleUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    let normalized = urlInput.trim();
    if (!normalized) return;
    if (!/^https?:\/\//i.test(normalized)) {
      normalized = `https://${normalized}`;
    }
    setUrlInput(normalized);
    onUpdateFrame({ ...frame, url: normalized });
    setReloadKey((k) => k + 1);
  };

  const applyPreset = (preset: Exclude<ViewportPreset, 'custom'>) => {
    const dims = VIEWPORT_PRESETS[preset];
    onUpdateFrame({
      ...frame,
      preset,
      width: dims.width,
      height: dims.height,
    });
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
        onSelectFrame(frame.id);
        onContextMenuFrame(e, frame.id);
      }}
    >
      {/* Frame Top Bar (Figma-like label & quick controls) */}
      <div
        onPointerDown={handleHeaderPointerDown}
        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 mb-1.5 rounded-lg border text-xs transition-colors ${
          tool === 'hand' ? 'cursor-grab' : 'cursor-move'
        } ${
          isSelected
            ? 'bg-[#2c2c2c] border-blue-500/80 text-white shadow-lg'
            : 'bg-[#252525]/95 border-white/10 text-zinc-300 hover:border-white/25'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Globe className="w-3.5 h-3.5 text-blue-400 shrink-0" />
          <span className="font-medium truncate max-w-[140px]">{frame.title}</span>
          <span className="text-[11px] text-zinc-500 shrink-0">
            {frame.hasMobile
              ? `${frame.width}×${frame.height} + ${mobileW}×${mobileH}`
              : `${frame.width}×${frame.height}`}
          </span>
        </div>

        {/* URL bar + Navigation arrows */}
        <div
          className="flex items-center gap-1 flex-1 max-w-[320px]"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            title="Atrás"
            disabled={!canGoBack}
            onClick={handleGoBack}
            className="p-1 rounded hover:bg-white/10 text-zinc-300 disabled:opacity-30 disabled:pointer-events-none"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Adelante"
            disabled={!canGoForward}
            onClick={handleGoForward}
            className="p-1 rounded hover:bg-white/10 text-zinc-300 disabled:opacity-30 disabled:pointer-events-none"
          >
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <form onSubmit={handleUrlSubmit} className="flex-1 min-w-0">
            <input
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://..."
              className="w-full bg-black/35 border border-white/10 rounded px-2 py-0.5 text-[11px] text-zinc-200 focus:outline-none focus:border-blue-500"
            />
          </form>
        </div>

        {/* Quick actions */}
        <div
          className="flex items-center gap-1 shrink-0"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            title="Desktop (1280×800)"
            onClick={() => applyPreset('desktop')}
            className={`p-1 rounded hover:bg-white/10 ${
              frame.preset === 'desktop' ? 'text-blue-400 bg-white/10' : 'text-zinc-400'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Tablet (768×1024)"
            onClick={() => applyPreset('tablet')}
            className={`p-1 rounded hover:bg-white/10 ${
              frame.preset === 'tablet' ? 'text-blue-400 bg-white/10' : 'text-zinc-400'
            }`}
          >
            <Tablet className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Mobile (390×844)"
            onClick={() => applyPreset('mobile')}
            className={`p-1 rounded hover:bg-white/10 ${
              frame.preset === 'mobile' ? 'text-blue-400 bg-white/10' : 'text-zinc-400'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
          </button>

          <div className="w-px h-3.5 bg-white/10 mx-0.5" />

          <button
            type="button"
            title={
              frame.hasMobile
                ? 'Ocultar vista Mobile dentro del frame'
                : 'Incluir vista Mobile dentro del frame'
            }
            onClick={() =>
              onUpdateFrame({
                ...frame,
                hasMobile: !frame.hasMobile,
                mobileWidth: frame.mobileWidth || 390,
                mobileHeight: frame.mobileHeight || 844,
              })
            }
            className={`px-1.5 py-0.5 rounded text-[10px] font-medium flex items-center gap-1 border ${
              frame.hasMobile
                ? 'border-blue-500/40 bg-blue-500/15 text-blue-300'
                : 'border-zinc-600 bg-zinc-800 text-zinc-400'
            }`}
          >
            <Smartphone className="w-3 h-3" />
            +Mobile
          </button>

          <button
            type="button"
            title={
              frame.useProxy
                ? 'Modo Proxy activo (evita bloqueos X-Frame-Options). Clic para Directo.'
                : 'Modo Directo activo. Clic para usar Proxy.'
            }
            onClick={() => onUpdateFrame({ ...frame, useProxy: !frame.useProxy })}
            className={`px-1.5 py-0.5 rounded text-[10px] font-medium flex items-center gap-1 border ${
              frame.useProxy
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : 'border-zinc-600 bg-zinc-800 text-zinc-400'
            }`}
          >
            <Shield className="w-3 h-3" />
            {frame.useProxy ? 'Proxy' : 'Directo'}
          </button>

          <button
            type="button"
            title="Recargar frame"
            onClick={() => setReloadKey((k) => k + 1)}
            className="p-1 rounded hover:bg-white/10 text-zinc-400 hover:text-white"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>

          <div className="relative">
            <button
              type="button"
              title="Duplicar frame en otra resolución"
              onClick={() => setShowDupMenu((v) => !v)}
              className="p-1 rounded hover:bg-white/10 text-zinc-400 hover:text-white"
            >
              <CopyPlus className="w-3.5 h-3.5" />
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
            title="Eliminar frame"
            onClick={() => onDeleteFrame(frame.id)}
            className="p-1 rounded hover:bg-red-500/20 text-zinc-400 hover:text-red-400"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Unified Frame Viewport Container (encloses Desktop + optional Mobile) */}
      <div
        className={`relative rounded-xl overflow-visible shadow-2xl transition-shadow ${
          frame.hasMobile ? 'bg-[#18181b] p-1.5' : 'bg-white'
        } ${
          isSelected ? 'ring-2 ring-blue-500' : 'ring-1 ring-white/20'
        }`}
        style={{
          width: totalWidth,
          height: totalHeight,
        }}
      >
        <div className="flex items-start gap-3 w-full h-full">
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
              className="w-full h-full border-0 bg-white"
              sandbox={
                frame.useProxy
                  ? 'allow-scripts allow-same-origin allow-forms allow-popups'
                  : undefined
              }
            />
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
                key={`${frame.id}-mobile-${frame.url}-${frame.useProxy}-${reloadKey}-${reloadToken}`}
                src={iframeSrc}
                title={`${frame.title} (Mobile)`}
                className="w-full h-full border-0 bg-white"
                sandbox={
                  frame.useProxy
                    ? 'allow-scripts allow-same-origin allow-forms allow-popups'
                    : undefined
                }
              />
            </div>
          )}
        </div>

        {/* Transparent Interaction/Comment Overlay */}
        {tool !== 'interact' && (
          <div
            onClick={handleOverlayClick}
            onWheel={handleOverlayWheel}
            onPointerDown={(e) => {
              if (tool === 'select') {
                handleHeaderPointerDown(e);
              }
            }}
            style={{ pointerEvents: wheelPassThrough ? 'none' : 'auto' }}
            className={`absolute inset-0 rounded-md ${
              tool === 'comment'
                ? 'cursor-crosshair bg-blue-500/[0.03]'
                : tool === 'hand'
                  ? 'cursor-grab'
                  : 'cursor-default'
            }`}
          />
        )}

        {/* Comment Pins */}
        {comments.map((comment, idx) => {
          const isActive = activeCommentId === comment.id;
          return (
            <div
              key={comment.id}
              className="absolute z-20"
              style={{ left: comment.x, top: comment.y }}
              onClick={(e) => {
                e.stopPropagation();
                onSelectComment(isActive ? null : comment.id);
              }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              {/* Pin bubble */}
              <button
                type="button"
                className={`-translate-x-1/2 -translate-y-full flex items-center justify-center w-7 h-7 rounded-full rounded-bl-none shadow-lg border-2 text-xs font-bold transition-transform hover:scale-110 ${
                  comment.resolved
                    ? 'bg-zinc-700 border-zinc-400 text-zinc-300 opacity-70'
                    : isActive
                      ? 'scale-110 border-white text-white'
                      : 'border-white text-white'
                }`}
                style={{
                  backgroundColor: comment.resolved ? undefined : comment.color,
                }}
                title={`${comment.author}: ${comment.text}`}
              >
                {comment.resolved ? <Check className="w-3.5 h-3.5" /> : idx + 1}
              </button>

              {/* Thread Popover */}
              {isActive && (
                <div
                  className="absolute left-5 top-0 w-72 bg-[#252525] border border-white/15 rounded-xl shadow-2xl p-3 text-left z-30"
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

                  <p className="text-xs text-zinc-200 leading-relaxed mb-2.5">
                    {comment.text}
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
                          <span className="text-zinc-300">{r.text}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!replyText.trim()) return;
                      onReplyComment(comment.id, replyText.trim());
                      setReplyText('');
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Responder..."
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
          );
        })}

        {/* Draft Pin Input */}
        {draftPin && draftPin.frameId === frame.id && (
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
                onSubmitDraftComment(draftText.trim());
                setDraftText('');
              }}
              className="absolute left-5 top-0 w-72 bg-[#252525] border border-blue-500/60 rounded-xl shadow-2xl p-3"
            >
              <textarea
                autoFocus
                rows={2}
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                placeholder="Escribe tu comentario sobre esta vista..."
                className="w-full bg-black/40 border border-white/10 rounded-lg p-2 text-xs text-white focus:outline-none focus:border-blue-500 resize-none mb-2"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    if (draftText.trim()) {
                      onSubmitDraftComment(draftText.trim());
                      setDraftText('');
                    }
                  }
                }}
              />
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setDraftText('');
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
};
