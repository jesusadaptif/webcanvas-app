import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FolderKanban, Globe, MessageSquare, Search, X } from 'lucide-react';
import { COMMENT_TAGS, type CommentThread, type WebFrame, type WebFrameGroup } from '../types';
import { useI18n } from '../i18n';
import { useModalBehavior } from '../hooks/useModalBehavior';

interface QuickSearchModalProps {
  frames: WebFrame[];
  groups?: WebFrameGroup[];
  comments: CommentThread[];
  onSelectFrame: (frame: WebFrame) => void;
  onSelectGroup?: (group: WebFrameGroup) => void;
  onSelectComment: (comment: CommentThread) => void;
  onClose: () => void;
}

export const QuickSearchModal: React.FC<QuickSearchModalProps> = ({
  frames,
  groups = [],
  comments,
  onSelectFrame,
  onSelectGroup,
  onSelectComment,
  onClose,
}) => {
  const { t } = useI18n();
  const { isClosing, requestClose } = useModalBehavior({ onClose });
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const activeItemRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    activeItemRef.current?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  const q = query.trim().toLowerCase();

  const matchingFrames = useMemo(
    () =>
      frames
        .filter(
          (f) =>
            !q ||
            f.title.toLowerCase().includes(q) ||
            f.url.toLowerCase().includes(q),
        )
        .slice(0, 6),
    [frames, q],
  );

  const matchingComments = useMemo(
    () =>
      comments
        .filter((c) => {
          if (!q) return true;
          const tagLabel = c.tag
            ? COMMENT_TAGS.find((t) => t.id === c.tag)?.label.toLowerCase() || ''
            : '';
          return (
            c.text.toLowerCase().includes(q) ||
            c.author.toLowerCase().includes(q) ||
            tagLabel.includes(q)
          );
        })
        .slice(0, 8),
    [comments, q],
  );

  const matchingGroups = useMemo(
    () =>
      groups
        .filter((g) => !q || g.name.toLowerCase().includes(q))
        .slice(0, 6),
    [groups, q],
  );

  const flatResults = useMemo(
    () => [
      ...matchingFrames.map((f) => ({ kind: 'frame' as const, item: f })),
      ...matchingGroups.map((g) => ({ kind: 'group' as const, item: g })),
      ...matchingComments.map((c) => ({ kind: 'comment' as const, item: c })),
    ],
    [matchingFrames, matchingGroups, matchingComments],
  );

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (flatResults.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => (i + 1) % flatResults.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => (i - 1 + flatResults.length) % flatResults.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const picked = flatResults[selectedIndex];
      if (!picked) return;
      if (picked.kind === 'frame') {
        onSelectFrame(picked.item);
      } else if (picked.kind === 'group') {
        onSelectGroup?.(picked.item);
      } else {
        onSelectComment(picked.item);
      }
      requestClose();
    }
  };

  const getFrameTitle = (frameId: string) =>
    frameId === 'canvas'
      ? t.freeCanvas
      : frames.find((f) => f.id === frameId)?.title || t.pageSingular;

  return (
    <div
      className={`wc-modal-backdrop wc-modal-backdrop--top ${isClosing ? 'wc-backdrop-out' : 'wc-backdrop-in'}`}
      onClick={requestClose}
    >
      <div
        className={`wc-modal-card max-w-lg overflow-hidden ${isClosing ? 'wc-modal-out' : 'wc-modal-in'}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-3.5 py-3 border-b border-white/10">
          <Search className="w-4 h-4 text-blue-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder={t.searchModalPlaceholder}
            className="flex-1 bg-transparent text-sm text-white placeholder:text-zinc-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={requestClose}
            className="wc-btn-icon"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="wc-scrollbar-thin max-h-96 overflow-y-auto p-2 space-y-3">
          {matchingFrames.length === 0 && matchingGroups.length === 0 && matchingComments.length === 0 ? (
            <p className="text-xs text-zinc-500 text-center py-8">
              {t.noSearchResults} "{query}".
            </p>
          ) : (
            <>
              {matchingFrames.length > 0 && (
                <div>
                  <div className="px-2 py-1 wc-section-title">
                    {t.qsPages} ({matchingFrames.length})
                  </div>
                  <div className="space-y-0.5">
                    {matchingFrames.map((f, idx) => {
                      const isActive = selectedIndex === idx;
                      return (
                      <button
                        key={f.id}
                        ref={isActive ? activeItemRef : null}
                        type="button"
                        onMouseEnter={() => setSelectedIndex(idx)}
                        onClick={() => {
                          onSelectFrame(f);
                          requestClose();
                        }}
                        style={{ animationDelay: `${Math.min(idx, 10) * 28}ms` }}
                        className={`wc-stagger-item w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left cursor-pointer border transition-colors duration-150 ${
                          isActive
                            ? 'bg-blue-600/20 border-blue-500/40'
                            : 'border-transparent hover:bg-white/10'
                        }`}
                      >
                        <Globe className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium text-white truncate">
                            {f.title}
                          </div>
                          <div className="text-[11px] text-zinc-400 truncate">
                            {f.url}
                          </div>
                        </div>
                      </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {matchingGroups.length > 0 && (
                <div>
                  <div className="px-2 py-1 wc-section-title">
                    {t.qsGroups} ({matchingGroups.length})
                  </div>
                  <div className="space-y-0.5">
                    {matchingGroups.map((g, idx) => {
                      const flatIdx = matchingFrames.length + idx;
                      const isActive = selectedIndex === flatIdx;
                      return (
                      <button
                        key={g.id}
                        ref={isActive ? activeItemRef : null}
                        type="button"
                        onMouseEnter={() => setSelectedIndex(flatIdx)}
                        onClick={() => {
                          onSelectGroup?.(g);
                          requestClose();
                        }}
                        style={{ animationDelay: `${Math.min(flatIdx, 10) * 28}ms` }}
                        className={`wc-stagger-item w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left cursor-pointer border transition-colors duration-150 ${
                          isActive
                            ? 'bg-blue-600/20 border-blue-500/40'
                            : 'border-transparent hover:bg-white/10'
                        }`}
                      >
                        <FolderKanban className="w-3.5 h-3.5 text-fuchsia-400 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium text-white truncate">
                            {g.name}
                          </div>
                          <div className="text-[11px] text-zinc-400 truncate">
                            {g.frameIds.length} {g.frameIds.length === 1 ? t.pageSingular : t.pagePlural}
                          </div>
                        </div>
                      </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {matchingComments.length > 0 && (
                <div>
                  <div className="px-2 py-1 wc-section-title">
                    {t.qsComments} ({matchingComments.length})
                  </div>
                  <div className="space-y-0.5">
                    {matchingComments.map((c, idx) => {
                      const flatIdx = matchingFrames.length + matchingGroups.length + idx;
                      const isActive = selectedIndex === flatIdx;
                      return (
                      <button
                        key={c.id}
                        ref={isActive ? activeItemRef : null}
                        type="button"
                        onMouseEnter={() => setSelectedIndex(flatIdx)}
                        onClick={() => {
                          onSelectComment(c);
                          requestClose();
                        }}
                        style={{ animationDelay: `${Math.min(flatIdx, 10) * 28}ms` }}
                        className={`wc-stagger-item w-full flex items-start gap-2.5 px-2.5 py-2 rounded-lg text-left cursor-pointer border transition-colors duration-150 ${
                          isActive
                            ? 'bg-blue-600/20 border-blue-500/40'
                            : 'border-transparent hover:bg-white/10'
                        }`}
                      >
                        <MessageSquare
                          className="w-3.5 h-3.5 shrink-0 mt-0.5"
                          style={{ color: c.color }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                            <span className="font-semibold text-white">
                              {c.author}
                            </span>
                            <span>·</span>
                            <span className="truncate">{getFrameTitle(c.frameId)}</span>
                          </div>
                          <div className="text-xs text-zinc-200 line-clamp-1">
                            {c.text}
                          </div>
                        </div>
                      </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
