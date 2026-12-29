import React, { useEffect, useState } from 'react';
import { Check, MessageSquare, Send, Trash2, X } from 'lucide-react';
import {
  MentionDropdown,
  applyMentionSelection,
  getActiveMentionQuery,
  renderTextWithMentions,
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
  onSubmitDraftComment: (text: string, tag?: CommentTag) => void;
  onCancelDraft: () => void;
  onReplyComment: (commentId: string, text: string) => void;
  onToggleResolveComment: (commentId: string) => void;
  onDeleteComment?: (commentId: string) => void;
  currentUserName?: string;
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
  onCancelDraft,
  onReplyComment,
  onToggleResolveComment,
  onDeleteComment,
  currentUserName,
}) => {
  const { t } = useI18n();
  const [draftText, setDraftText, clearDraftText] = useDraftStorage(
    'webcanvas_draft_new_canvas',
  );
  const [replyText, setReplyText, clearReplyText] = useDraftStorage(
    `webcanvas_draft_reply_${activeCommentId || 'none'}`,
  );
  const [draftTag, setDraftTag] = useState<CommentTag | undefined>(undefined);
  const [hoveredCommentId, setHoveredCommentId] = useState<string | null>(null);
  const [popoverOffsets, setPopoverOffsets] = useState<Record<string, { x: number; y: number }>>({});

  useEffect(() => {
    setPopoverOffsets({});
  }, [activeCommentId]);

  const handlePopoverDragStart = (
    commentId: string,
    e: React.PointerEvent<HTMLDivElement>,
  ) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, textarea, a')) return;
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
    e: React.PointerEvent<HTMLDivElement>,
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
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => handleMovePointerDown(comment, isActive, e)}
                className={`absolute z-10 rounded-md border-2 transition-opacity ${
                  comment.resolved
                    ? 'opacity-30 border-zinc-400 bg-zinc-500/10 cursor-pointer'
                    : isActive
                      ? 'opacity-100'
                      : 'opacity-75 hover:opacity-100 cursor-pointer'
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
                      onPointerDown={(e) => handleResizePointerDown(comment, 'nw', e)}
                      className="absolute -left-1.5 -top-1.5 w-3 h-3 rounded-xs bg-white border-2 cursor-nwse-resize z-20 transition-transform duration-150 hover:scale-125 hover:shadow-[0_0_0_3px_rgba(96,165,250,0.4)]"
                      style={{ borderColor: comment.color }}
                    />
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
              className="group/pin absolute z-20"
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
                onPointerDown={(e) => handleMovePointerDown(comment, isActive, e)}
                className={`-translate-x-1/2 -translate-y-full flex items-center justify-center w-7 h-7 rounded-full rounded-bl-none shadow-lg border-2 text-xs font-bold transition-transform hover:scale-110 ${
                  comment.resolved ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'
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

              {isActive && (() => {
                const offset = popoverOffsets[comment.id] || { x: 0, y: 0 };
                return (
                <div
                  style={{
                    left: 22 + offset.x,
                    top: -28 + offset.y,
                    transform: `scale(${1 / zoom})`,
                    transformOrigin: 'left top',
                  }}
                  className="absolute w-72 bg-[#252525] border border-white/15 rounded-xl shadow-2xl p-3 text-left z-30"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div
                    onPointerDown={(e) => handlePopoverDragStart(comment.id, e)}
                    className="flex items-center justify-between mb-2 cursor-grab active:cursor-grabbing select-none"
                  >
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
                        title={comment.resolved ? t.reopenComment : t.markResolved}
                        onClick={() => onToggleResolveComment(comment.id)}
                        className={`p-1 rounded-md cursor-pointer transition-colors ${
                          comment.resolved
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'text-zinc-400 hover:bg-emerald-500/20 hover:text-emerald-300'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      {onDeleteComment && (!currentUserName || comment.author.trim().toLowerCase() === currentUserName.trim().toLowerCase()) && (
                        <button
                          type="button"
                          title={t.deleteComment}
                          onClick={() => onDeleteComment(comment.id)}
                          className="p-1 rounded-md text-zinc-400 hover:bg-red-500/20 hover:text-red-400 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        title={t.close}
                        onClick={() => onSelectComment(null)}
                        className="p-1 text-zinc-400 hover:text-white rounded-md cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-zinc-200 leading-relaxed mb-2.5">
                    {renderTextWithMentions(comment.text)}
                  </p>
                  {comment.replies.length > 0 && (
                    <div className="space-y-2 border-t border-white/10 pt-2 mb-2.5 max-h-36 overflow-y-auto">
                      {comment.replies.map((r) => (
                        <div key={r.id} className="text-xs">
                          <span className="font-semibold mr-1.5" style={{ color: r.color }}>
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
                      placeholder={t.replyPlaceholder}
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
              style={{
                left: draftPin.width ? draftPin.width + 14 : 22,
                transform: `scale(${1 / zoom})`,
                transformOrigin: 'left top',
              }}
              className="absolute -top-7 w-72 bg-[#252525] border border-blue-500/60 rounded-xl shadow-2xl p-3"
            >
              <MentionDropdown
                query={getActiveMentionQuery(draftText)}
                suggestions={mentionSuggestions}
                onSelect={(name) =>
                  setDraftText(applyMentionSelection(draftText, name))
                }
              />
              <textarea
                autoFocus
                rows={2}
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                placeholder={t.commentPlaceholder}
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
    </>
  );
});
