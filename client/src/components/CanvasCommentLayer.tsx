import React, { useEffect, useState } from 'react';
import { ArrowUp, Check, CheckCircle2, MessageSquare, MoreHorizontal, Pencil, Trash2, X } from 'lucide-react';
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
import {
  getAuthorInitials,
  type CommentTag,
  type CommentThread,
} from '../types';
import { useI18n } from '../i18n';

interface CanvasCommentLayerProps {
  comments: CommentThread[];
  zoom: number;
  activeCommentId: string | null;
  mentionSuggestions?: string[];
  draftPin: {
    frameId: string;
    x: number;
    y: number;
    width?: number;
    height?: number;
  } | null;
  canvasDragBox: { x: number; y: number; width: number; height: number } | null;
  onSelectComment: (commentId: string | null) => void;
  onUpdateComment: (comment: CommentThread) => void;
  onReassignComment: (comment: CommentThread, worldX: number, worldY: number) => void;
  onSubmitDraftComment: (text: string, tag?: CommentTag, images?: string[]) => void;
  onUpdateDraftPin?: (patch: { x?: number; y?: number; width?: number; height?: number }) => void;
  onCancelDraft: () => void;
  onReplyComment: (commentId: string, text: string, images?: string[]) => void;
  onToggleResolveComment: (commentId: string) => void;
  onDeleteComment?: (commentId: string) => void;
  currentUserName?: string;
  currentUserColor?: string;
}

export const CanvasCommentLayer: React.FC<CanvasCommentLayerProps> = React.memo(({
  comments,
  zoom,
  activeCommentId,
  mentionSuggestions = [],
  draftPin,
  canvasDragBox,
  onSelectComment,
  onUpdateComment,
  onReassignComment,
  onSubmitDraftComment,
  onUpdateDraftPin,
  onCancelDraft,
  onReplyComment,
  onToggleResolveComment,
  onDeleteComment,
  currentUserName,
  currentUserColor,
}) => {
  const { lang, t } = useI18n();
  const [draftText, setDraftText, clearDraftText] = useDraftStorage(
    'webcanvas_draft_new_canvas',
  );
  const [replyText, setReplyText, clearReplyText] = useDraftStorage(
    `webcanvas_draft_reply_${activeCommentId || 'none'}`,
  );
  const [draftTag, setDraftTag] = useState<CommentTag | undefined>(undefined);
  const [draftImages, setDraftImages] = useState<string[]>([]);
  const [replyImages, setReplyImages] = useState<string[]>([]);
  const [hoveredCommentId, setHoveredCommentId] = useState<string | null>(null);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [popoverOffsets, setPopoverOffsets] = useState<Record<string, { x: number; y: number }>>({});

  useEffect(() => {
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

  const handleResizePointerDown = (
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

      onUpdateComment({ ...comment, x: nextX, y: nextY, width: nextW, height: nextH });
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

  const handleMovePointerDown = (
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
    const origX = comment.x;
    const origY = comment.y;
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
        onUpdateComment({ ...comment, x: latestX, y: latestY });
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
      } else if (!comment.resolved) {
        onReassignComment({ ...comment, x: latestX, y: latestY }, latestX, latestY);
      }
    };

    targetEl.addEventListener('pointermove', onMove);
    targetEl.addEventListener('pointerup', cleanup);
    targetEl.addEventListener('pointercancel', cleanup);
  };

  return (
    <>
      {canvasDragBox && canvasDragBox.width > 0 && canvasDragBox.height > 0 && (
        <div
          className="absolute z-20 pointer-events-none border-2 border-blue-500 bg-blue-500/15 rounded-md"
          style={{
            left: canvasDragBox.x,
            top: canvasDragBox.y,
            width: canvasDragBox.width,
            height: canvasDragBox.height,
          }}
        />
      )}

      {comments.map((comment) => {
        const isActive = activeCommentId === comment.id;
        const hasRegion =
          typeof comment.width === 'number' &&
          typeof comment.height === 'number' &&
          comment.width > 0 &&
          comment.height > 0;

        return (
          <React.Fragment key={comment.id}>
            {hasRegion && (isActive || hoveredCommentId === comment.id) && (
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
                  left: comment.x,
                  top: comment.y,
                  width: comment.width,
                  height: comment.height,
                  borderColor: comment.resolved ? undefined : comment.color,
                  backgroundColor: comment.resolved ? undefined : `${comment.color}1a`,
                }}
              >
                {isActive && !comment.resolved && (
                  <>
                    <div
                      onPointerDown={(e) => handleResizePointerDown(comment, 'ne', e)}
                      className="absolute -right-1.5 -top-1.5 w-3 h-3 rounded-xs bg-white border-2 cursor-nesw-resize z-20 transition-transform duration-150 hover:scale-125 hover:shadow-[0_0_0_3px_rgba(96,165,250,0.4)]"
                      style={{ borderColor: comment.color }}
                    />
                    <div
                      onPointerDown={(e) => handleResizePointerDown(comment, 'sw', e)}
                      className="absolute -left-1.5 -bottom-1.5 w-3 h-3 rounded-xs bg-white border-2 cursor-nesw-resize z-20 transition-transform duration-150 hover:scale-125 hover:shadow-[0_0_0_3px_rgba(96,165,250,0.4)]"
                      style={{ borderColor: comment.color }}
                    />
                    <div
                      onPointerDown={(e) => handleResizePointerDown(comment, 'se', e)}
                      className="absolute -right-1.5 -bottom-1.5 w-3 h-3 rounded-xs bg-white border-2 cursor-nwse-resize z-20 transition-transform duration-150 hover:scale-125 hover:shadow-[0_0_0_3px_rgba(96,165,250,0.4)]"
                      style={{ borderColor: comment.color }}
                    />
                  </>
                )}
              </div>
            )}

            <div
              className={`group/pin absolute ${isActive ? 'z-[60]' : 'z-20'}`}
              style={{ left: comment.x, top: comment.y }}
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onMouseEnter={() => setHoveredCommentId(comment.id)}
                onMouseLeave={() =>
                  setHoveredCommentId((id) => (id === comment.id ? null : id))
                }
                onPointerDown={(e) => {
                  if (hasRegion && !comment.resolved) {
                    if (!isActive) onSelectComment(comment.id);
                    handleResizePointerDown(comment, 'nw', e);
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
                    : 'border-white text-white'
                }`}
                style={{ backgroundColor: comment.resolved ? undefined : comment.color }}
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

      {draftPin && draftPin.frameId === 'canvas' && (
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
                className="pointer-events-auto absolute -right-1.5 -top-1.5 w-3 h-3 rounded-xs bg-white border-2 border-blue-500 cursor-nesw-resize z-20 transition-transform duration-150 hover:scale-125 hover:shadow-[0_0_0_3px_rgba(96,165,250,0.4)]"
              />
              <div
                onPointerDown={(e) => handleDraftResizePointerDown('sw', e)}
                className="pointer-events-auto absolute -left-1.5 -bottom-1.5 w-3 h-3 rounded-xs bg-white border-2 border-blue-500 cursor-nesw-resize z-20 transition-transform duration-150 hover:scale-125 hover:shadow-[0_0_0_3px_rgba(96,165,250,0.4)]"
              />
              <div
                onPointerDown={(e) => handleDraftResizePointerDown('se', e)}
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
    </>
  );
});
