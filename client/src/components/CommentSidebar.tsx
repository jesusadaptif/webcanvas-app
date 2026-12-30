import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ListFilter,
  MessageSquare,
  PanelRightClose,
  Search,
  Trash2,
} from 'lucide-react';
import type { CommentThread, WebFrame } from '../types';
import { useI18n } from '../i18n';
import { ShareMenu, type ShareSelectionTarget } from './ShareMenu';
import { useDelayedClose } from '../hooks/useDelayedClose';
import { CommentImageList } from './MentionHelpers';

interface CommentSidebarProps {
  comments: CommentThread[];
  frames: WebFrame[];
  activeCommentId: string | null;
  selectedFrameId?: string | null;
  currentUserName: string;
  activePeers?: Array<{ clientId: string; name: string; color: string }>;
  showResolved: boolean;
  onToggleShowResolved: () => void;
  onShare?: (url?: string) => void;
  copiedShare?: boolean;
  shareSelectionTarget?: ShareSelectionTarget | null;
  onSelectComment: (comment: CommentThread) => void;
  onFocusFrame?: (frameId: string) => void;
  onToggleResolve: (commentId: string) => void;
  onDeleteComment: (commentId: string) => void;
  onCollapse: () => void;
}

export function commentMentionsUser(comment: CommentThread, userName: string): boolean {
  const clean = userName.trim().toLowerCase();
  if (!clean) return false;
  const needle = `@${clean}`;
  if (comment.text.toLowerCase().includes(needle)) return true;
  return comment.replies.some((r) => r.text.toLowerCase().includes(needle));
}

/**
 * Floating Figma-style right comments panel: Share, Search, Filter menu, and clean comment threads.
 */
export const CommentSidebar: React.FC<CommentSidebarProps> = ({
  comments,
  frames,
  activeCommentId,
  selectedFrameId,
  currentUserName,
  activePeers = [],
  showResolved,
  onToggleShowResolved,
  onShare,
  copiedShare = false,
  shareSelectionTarget = null,
  onSelectComment,
  onFocusFrame,
  onToggleResolve,
  onDeleteComment,
  onCollapse,
}) => {
  const { t } = useI18n();
  const [search, setSearch] = useState('');
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const { isClosing: isClosingFilter, triggerClose: triggerFilterClose } = useDelayedClose(130);
  const { isClosing: isClosingPanel, triggerClose: triggerPanelClose } = useDelayedClose(200);
  const filterWrapRef = useRef<HTMLDivElement | null>(null);
  const [sortBy, setSortBy] = useState<'date' | 'replies'>('date');

  const requestCollapse = useCallback(() => {
    triggerPanelClose(onCollapse);
  }, [triggerPanelClose, onCollapse]);

  const closeFilterMenu = useCallback(() => {
    if (!showFilterMenu) return;
    triggerFilterClose(() => setShowFilterMenu(false));
  }, [showFilterMenu, triggerFilterClose]);

  useEffect(() => {
    const onToggleClose = () => requestCollapse();
    window.addEventListener('wc:close-comments', onToggleClose);
    return () => window.removeEventListener('wc:close-comments', onToggleClose);
  }, [requestCollapse]);

  useEffect(() => {
    if (!showFilterMenu) return;
    const onPointerDown = (e: MouseEvent) => {
      if (filterWrapRef.current && !filterWrapRef.current.contains(e.target as Node)) {
        closeFilterMenu();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeFilterMenu();
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [showFilterMenu, closeFilterMenu]);
  const [onlyMyThreads, setOnlyMyThreads] = useState(false);
  const [onlyCurrentPage, setOnlyCurrentPage] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const myName = currentUserName.trim().toLowerCase();
    const list = comments.filter((c) => {
      if (!showResolved && c.resolved) return false;
      if (onlyMyThreads && c.author.trim().toLowerCase() !== myName && !commentMentionsUser(c, currentUserName)) {
        return false;
      }
      if (onlyCurrentPage && selectedFrameId && c.frameId !== selectedFrameId) {
        return false;
      }
      if (!q) return true;
      return (
        c.text.toLowerCase().includes(q) ||
        c.author.toLowerCase().includes(q) ||
        c.replies.some((r) => r.text.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'replies') {
        return b.replies.length - a.replies.length;
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [comments, search, showResolved, onlyMyThreads, onlyCurrentPage, selectedFrameId, currentUserName, sortBy]);

  const hasCustomFilter = showResolved || onlyMyThreads || onlyCurrentPage || sortBy !== 'date';
  const getFrameTitle = (frameId: string) =>
    frameId === 'canvas'
      ? t.freeCanvas
      : frames.find((f) => f.id === frameId)?.title || t.pageSingular;

  return (
    <aside
      onPointerDown={(e) => e.stopPropagation()}
      className={`${isClosingPanel ? 'wc-panel-out-right' : 'wc-panel-in-right'} wc-floating-panel absolute top-3 right-3 bottom-3 w-72 z-30 flex flex-col overflow-hidden`}
    >
      {/* Top row: Collapse + live collaborators + Share */}
      <div className="px-3 py-2.5 border-b border-white/[0.06] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={requestCollapse}
            title={t.collapseComments}
            className="wc-btn-icon shrink-0"
          >
            <PanelRightClose className="w-4 h-4" />
          </button>
          {activePeers.length > 0 && (
            <div
              title={activePeers.map((p) => p.name).join(', ')}
              className="flex items-center gap-1.5"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              <div className="flex items-center -space-x-1.5">
                {activePeers.slice(0, 4).map((peer) => (
                  <span
                    key={peer.clientId}
                    style={{ backgroundColor: peer.color }}
                    className="wc-avatar-ring w-4 h-4 rounded-full inline-flex items-center justify-center text-[8px] font-bold text-white uppercase shrink-0"
                  >
                    {peer.name.slice(0, 1)}
                  </span>
                ))}
                {activePeers.length > 4 && (
                  <span className="wc-avatar-ring w-4 h-4 rounded-full bg-zinc-700 inline-flex items-center justify-center text-[8px] font-semibold text-white shrink-0">
                    +{activePeers.length - 4}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
        {onShare && (
          <ShareMenu
            copied={copiedShare}
            selectionTarget={shareSelectionTarget}
            onCopyLink={onShare}
            buttonClassName="wc-btn-primary text-xs py-1 px-3"
            align="right"
          />
        )}
      </div>

      {/* Search bar + Figma-style Filter button (matching Image 2) */}
      <div
        ref={filterWrapRef}
        className="relative px-2.5 py-2 border-b border-white/[0.06] flex items-center gap-1.5"
      >
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.searchComments}
            className="w-full bg-white/[0.06] border border-white/10 rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500"
          />
        </div>
        <button
          type="button"
          onClick={() => (showFilterMenu ? closeFilterMenu() : setShowFilterMenu(true))}
          title={t.filterComments}
          className={`p-1.5 rounded-lg border cursor-pointer shrink-0 transition-colors ${
            showFilterMenu || hasCustomFilter
              ? 'bg-blue-600/25 border-blue-500/60 text-blue-300'
              : 'bg-white/[0.06] border-white/10 text-zinc-300 hover:text-white'
          }`}
        >
          <ListFilter className="w-4 h-4" />
        </button>

        {showFilterMenu && (
          <div className={`${isClosingFilter ? 'wc-popover-out' : 'wc-popover-in'} absolute right-2.5 top-full mt-1.5 w-60 rounded-xl bg-[#222226] border border-white/15 shadow-2xl p-1.5 z-50 text-xs`}>
            <button
              type="button"
              onClick={() => setSortBy('date')}
              className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] cursor-pointer transition-colors ${
                sortBy === 'date'
                  ? 'bg-blue-600 text-white font-medium'
                  : 'text-zinc-200 hover:bg-white/10'
              }`}
            >
              <Check className={`w-3.5 h-3.5 shrink-0 ${sortBy === 'date' ? 'opacity-100' : 'opacity-0'}`} />
              <span>{t.sortByDate}</span>
            </button>
            <button
              type="button"
              onClick={() => setSortBy('replies')}
              className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] cursor-pointer transition-colors ${
                sortBy === 'replies'
                  ? 'bg-blue-600 text-white font-medium'
                  : 'text-zinc-200 hover:bg-white/10'
              }`}
            >
              <Check className={`w-3.5 h-3.5 shrink-0 ${sortBy === 'replies' ? 'opacity-100' : 'opacity-0'}`} />
              <span>{t.sortByReplies}</span>
            </button>

            <div className="my-1.5 border-t border-white/10" />

            <button
              type="button"
              onClick={onToggleShowResolved}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] text-zinc-200 hover:bg-white/10 cursor-pointer"
            >
              <Check className={`w-3.5 h-3.5 shrink-0 text-blue-400 ${showResolved ? 'opacity-100' : 'opacity-0'}`} />
              <span>{t.showResolved}</span>
            </button>
            <button
              type="button"
              onClick={() => setOnlyMyThreads((v) => !v)}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] text-zinc-200 hover:bg-white/10 cursor-pointer"
            >
              <Check className={`w-3.5 h-3.5 shrink-0 text-blue-400 ${onlyMyThreads ? 'opacity-100' : 'opacity-0'}`} />
              <span>{t.onlyMyThreads}</span>
            </button>
            <button
              type="button"
              onClick={() => setOnlyCurrentPage((v) => !v)}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] text-zinc-200 hover:bg-white/10 cursor-pointer"
            >
              <Check className={`w-3.5 h-3.5 shrink-0 text-blue-400 ${onlyCurrentPage ? 'opacity-100' : 'opacity-0'}`} />
              <span>{t.onlyCurrentPage}</span>
            </button>
          </div>
        )}
      </div>

      {/* Comments list */}
      <div className="wc-scrollbar-thin flex-1 overflow-y-auto p-2 space-y-2">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-12 px-4 text-center">
            <div className="w-9 h-9 rounded-full bg-white/[0.06] flex items-center justify-center text-zinc-400">
              <MessageSquare className="w-4 h-4" />
            </div>
            <p className="text-xs text-zinc-500">
              {showResolved
                ? t.noCommentsResolved
                : t.noCommentsPending}
            </p>
          </div>
        ) : (
          filtered.map((comment, idx) => {
            const isActive = activeCommentId === comment.id;
            return (
              <div
                key={comment.id}
                onClick={() => onSelectComment(comment)}
                style={{ animationDelay: `${Math.min(idx, 10) * 28}ms` }}
                className={`wc-stagger-item p-2.5 rounded-lg border cursor-pointer transition-colors ${
                  isActive
                    ? 'bg-blue-500/15 border-blue-500/60'
                    : 'bg-white/[0.04] border-white/[0.06] hover:border-white/20'
                } ${comment.resolved ? 'opacity-65' : ''}`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: comment.color }}
                    />
                    <span className="text-xs font-semibold text-zinc-100 truncate">
                      {comment.author}
                    </span>
                    {comment.editedAt && (
                      <span className="text-[10px] italic text-zinc-500 shrink-0">
                        {t.editedLabel}
                      </span>
                    )}
                  </div>
                  <div
                    className="flex items-center gap-0.5 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      title={comment.resolved ? t.reopenComment : t.markResolved}
                      onClick={() => onToggleResolve(comment.id)}
                      className={`p-1 rounded-md cursor-pointer transition-colors ${
                        comment.resolved
                          ? 'text-emerald-400 bg-emerald-500/15'
                          : 'text-zinc-400 hover:bg-emerald-500/20 hover:text-emerald-300'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    {comment.author.trim().toLowerCase() ===
                      currentUserName.trim().toLowerCase() && (
                      <button
                        type="button"
                        title={t.deleteComment}
                        onClick={() => onDeleteComment(comment.id)}
                        className="p-1 rounded-md text-zinc-500 hover:bg-red-500/20 hover:text-red-400 cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (comment.frameId !== 'canvas' && onFocusFrame) {
                      onFocusFrame(comment.frameId);
                    }
                  }}
                  className="text-[10px] text-blue-400/90 hover:text-blue-300 mb-1 truncate block cursor-pointer"
                >
                  {getFrameTitle(comment.frameId)}
                </button>

                <p
                  onContextMenu={(e) => e.stopPropagation()}
                  className="select-text cursor-text text-xs text-zinc-200 line-clamp-3 leading-relaxed"
                >
                  {comment.text}
                </p>
                <CommentImageList images={comment.images} />

                {comment.replies.length > 0 && (
                  <div className="mt-1.5 text-[10px] text-zinc-500">
                    {comment.replies.length}{' '}
                    {comment.replies.length === 1 ? t.replySingular : t.replyPlural}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
