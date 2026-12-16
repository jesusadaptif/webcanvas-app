import React, { useEffect, useMemo, useState } from 'react';
import { Globe, MessageSquare, Search, X } from 'lucide-react';
import { COMMENT_TAGS, type CommentThread, type WebFrame } from '../types';

interface QuickSearchModalProps {
  frames: WebFrame[];
  comments: CommentThread[];
  onSelectFrame: (frame: WebFrame) => void;
  onSelectComment: (comment: CommentThread) => void;
  onClose: () => void;
}

export const QuickSearchModal: React.FC<QuickSearchModalProps> = ({
  frames,
  comments,
  onSelectFrame,
  onSelectComment,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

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

  const flatResults = useMemo(
    () => [
      ...matchingFrames.map((f) => ({ kind: 'frame' as const, item: f })),
      ...matchingComments.map((c) => ({ kind: 'comment' as const, item: c })),
    ],
    [matchingFrames, matchingComments],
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
      } else {
        onSelectComment(picked.item);
      }
      onClose();
    }
  };

  const getFrameTitle = (frameId: string) =>
    frameId === 'canvas'
      ? 'Canvas libre'
      : frames.find((f) => f.id === frameId)?.title || 'Page';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-start justify-center pt-20 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-[#252525] border border-white/15 rounded-2xl shadow-2xl overflow-hidden text-white"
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
            placeholder="Buscar páginas, URLs, comentarios, autores o etiquetas..."
            className="flex-1 bg-transparent text-sm text-white placeholder:text-zinc-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-2 space-y-3">
          {matchingFrames.length === 0 && matchingComments.length === 0 ? (
            <p className="text-xs text-zinc-500 text-center py-8">
              No se encontraron páginas ni comentarios con "{query}".
            </p>
          ) : (
            <>
              {matchingFrames.length > 0 && (
                <div>
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    Páginas ({matchingFrames.length})
                  </div>
                  <div className="space-y-0.5">
                    {matchingFrames.map((f, idx) => {
                      const isActive = selectedIndex === idx;
                      return (
                      <button
                        key={f.id}
                        type="button"
                        onMouseEnter={() => setSelectedIndex(idx)}
                        onClick={() => {
                          onSelectFrame(f);
                          onClose();
                        }}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left cursor-pointer border ${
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

              {matchingComments.length > 0 && (
                <div>
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    Comentarios ({matchingComments.length})
                  </div>
                  <div className="space-y-0.5">
                    {matchingComments.map((c, idx) => {
                      const flatIdx = matchingFrames.length + idx;
                      const isActive = selectedIndex === flatIdx;
                      return (
                      <button
                        key={c.id}
                        type="button"
                        onMouseEnter={() => setSelectedIndex(flatIdx)}
                        onClick={() => {
                          onSelectComment(c);
                          onClose();
                        }}
                        className={`w-full flex items-start gap-2.5 px-2.5 py-2 rounded-lg text-left cursor-pointer border ${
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
