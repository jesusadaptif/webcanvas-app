import React, { useState } from 'react';
import {
  AtSign,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCopy,
  ChevronsDownUp,
  ChevronsUpDown,
  Eye,
  EyeOff,
  MessageSquare,
  PanelRightClose,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  COMMENT_TAGS,
  type CommentTag,
  type CommentThread,
  type WebFrame,
} from '../types';

interface CommentSidebarProps {
  comments: CommentThread[];
  frames: WebFrame[];
  activeCommentId: string | null;
  currentUserName: string;
  canvasCommentsMode: 'all' | 'open' | 'hidden';
  onCycleCanvasCommentsMode: () => void;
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

export const CommentSidebar: React.FC<CommentSidebarProps> = ({
  comments,
  frames,
  activeCommentId,
  currentUserName,
  canvasCommentsMode,
  onCycleCanvasCommentsMode,
  onSelectComment,
  onFocusFrame,
  onToggleResolve,
  onDeleteComment,
  onCollapse,
}) => {
  const [filter, setFilter] = useState<'all' | 'open' | 'resolved'>('open');
  const [tagFilters, setTagFilters] = useState<CommentTag[]>([]);
  const [selectedAuthors, setSelectedAuthors] = useState<string[]>([]);
  const [showAuthorsMenu, setShowAuthorsMenu] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [onlyMyMentions, setOnlyMyMentions] = useState(false);
  const [copiedReport, setCopiedReport] = useState(false);
  const [collapsedFrames, setCollapsedFrames] = useState<Record<string, boolean>>({});

  const authors = Array.from(new Set(comments.map((c) => c.author))).sort();
  const mentionsCount = comments.filter((c) =>
    commentMentionsUser(c, currentUserName),
  ).length;

  const toggleTagFilter = (tag: CommentTag) => {
    setTagFilters((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const toggleAuthorFilter = (author: string) => {
    setSelectedAuthors((prev) =>
      prev.includes(author) ? prev.filter((a) => a !== author) : [...prev, author],
    );
  };

  const filtered = comments.filter((c) => {
    const matchesStatus =
      filter === 'all' ? true : filter === 'open' ? !c.resolved : c.resolved;
    const matchesTag =
      tagFilters.length === 0 || (c.tag ? tagFilters.includes(c.tag) : false);
    const matchesAuthor =
      selectedAuthors.length === 0 || selectedAuthors.includes(c.author);
    const matchesMention = !onlyMyMentions || commentMentionsUser(c, currentUserName);
    return matchesStatus && matchesTag && matchesAuthor && matchesMention;
  });

  const getFrameTitle = (frameId: string) =>
    frameId === 'canvas'
      ? 'Canvas libre'
      : frames.find((f) => f.id === frameId)?.title || 'Page';

  const handleExportMarkdown = () => {
    const grouped = new Map<string, CommentThread[]>();
    for (const c of filtered) {
      const key = getFrameTitle(c.frameId);
      const list = grouped.get(key) || [];
      list.push(c);
      grouped.set(key, list);
    }

    const lines: string[] = [
      `# Reporte de Feedback (${filtered.length} comentarios)`,
      '',
    ];
    for (const [pageTitle, items] of grouped.entries()) {
      lines.push(`## ${pageTitle}`);
      for (const c of items) {
        const status = c.resolved ? '[x]' : '[ ]';
        const tagLabel = c.tag
          ? ` \`${COMMENT_TAGS.find((t) => t.id === c.tag)?.label || c.tag}\``
          : '';
        lines.push(`- ${status}${tagLabel} **${c.author}**: ${c.text}`);
        for (const r of c.replies) {
          lines.push(`  - *${r.author}*: ${r.text}`);
        }
      }
      lines.push('');
    }

    navigator.clipboard.writeText(lines.join('\n')).then(() => {
      setCopiedReport(true);
      window.setTimeout(() => setCopiedReport(false), 2000);
    });
  };

  const groupedEntries = Array.from(
    filtered.reduce((acc, c) => {
      const list = acc.get(c.frameId) || [];
      list.push(c);
      acc.set(c.frameId, list);
      return acc;
    }, new Map<string, CommentThread[]>()).entries(),
  );
  const allCollapsed =
    groupedEntries.length > 0 &&
    groupedEntries.every(([fid]) => Boolean(collapsedFrames[fid]));

  const activeFilterCount =
    (filter !== 'open' ? 1 : 0) +
    tagFilters.length +
    selectedAuthors.length +
    (onlyMyMentions ? 1 : 0);
  const hasActiveFilters = activeFilterCount > 0;

  const clearAllFilters = () => {
    setFilter('open');
    setTagFilters([]);
    setSelectedAuthors([]);
    setShowAuthorsMenu(false);
    setOnlyMyMentions(false);
  };

  const toggleAllGroups = () => {
    if (allCollapsed) {
      setCollapsedFrames({});
    } else {
      const next: Record<string, boolean> = {};
      for (const [fid] of groupedEntries) next[fid] = true;
      setCollapsedFrames(next);
    }
  };

  return (
    <aside className="w-72 bg-[#252525] border-l border-white/10 flex flex-col h-full shrink-0 z-20">
      <div className="px-3 py-2.5 border-b border-white/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onCollapse}
            title="Contraer panel de comentarios"
            className="wc-btn-icon shrink-0"
          >
            <PanelRightClose className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleExportMarkdown}
            disabled={filtered.length === 0}
            title="Copiar reporte de comentarios en Markdown"
            className="flex items-center gap-1 px-1.5 py-1 rounded-md text-[10px] font-medium border bg-[#1e1e1e] border-white/10 text-zinc-300 hover:text-white disabled:opacity-40 cursor-pointer transition-colors"
          >
            {copiedReport ? (
              <Check className="w-3 h-3 text-emerald-400" />
            ) : (
              <ClipboardCopy className="w-3 h-3" />
            )}
            <span>{copiedReport ? 'OK' : 'MD'}</span>
          </button>
          <button
            type="button"
            onClick={onCycleCanvasCommentsMode}
            title="Visibilidad de pines en el canvas (Todos / Solo abiertos / Ocultos)"
            className={`p-1 rounded-md border cursor-pointer transition-colors ${
              canvasCommentsMode === 'all'
                ? 'bg-[#1e1e1e] border-white/10 text-zinc-300 hover:text-white'
                : canvasCommentsMode === 'open'
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                  : 'bg-zinc-700/40 border-white/15 text-zinc-400'
            }`}
          >
            {canvasCommentsMode === 'hidden' ? (
              <EyeOff className="w-3.5 h-3.5" />
            ) : (
              <Eye className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        <div className="flex items-center gap-1.5 min-w-0">
          <MessageSquare className="w-4 h-4 text-blue-400 shrink-0" />
          <h2 className="wc-panel-title truncate">
            Comentarios
          </h2>
          <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-mono text-zinc-300 shrink-0">
            {comments.length}
          </span>
        </div>
      </div>

      {/* Status tabs + single collapsible Filter trigger */}
      <div className="p-2 border-b border-white/10 bg-[#1e1e1e]/50 space-y-2">
        <div className="flex items-center gap-1.5">
          <div className="grid grid-cols-3 gap-0.5 p-0.5 rounded-lg bg-black/30 border border-white/5 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setFilter('open')}
              className={`py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer truncate px-1 ${
                filter === 'open'
                  ? 'bg-[#333] text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Abiertos ({comments.filter((c) => !c.resolved).length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('resolved')}
              className={`py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer truncate px-1 ${
                filter === 'resolved'
                  ? 'bg-[#333] text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Hechos ({comments.filter((c) => c.resolved).length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer truncate px-1 ${
                filter === 'all'
                  ? 'bg-[#333] text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Todos ({comments.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            title="Mostrar u ocultar filtros avanzados"
            className={`relative flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer shrink-0 transition-colors ${
              showFilters || tagFilters.length + selectedAuthors.length + (onlyMyMentions ? 1 : 0) > 0
                ? 'bg-blue-600/20 border-blue-500/50 text-blue-300'
                : 'bg-[#1e1e1e] border-white/10 text-zinc-400 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {tagFilters.length + selectedAuthors.length + (onlyMyMentions ? 1 : 0) > 0 && (
              <span className="px-1 py-0.2 rounded-full bg-blue-500 text-white text-[9px] font-bold leading-tight">
                {tagFilters.length + selectedAuthors.length + (onlyMyMentions ? 1 : 0)}
              </span>
            )}
          </button>
        </div>

        {showFilters && (
        <div className="flex flex-col gap-1.5 pt-1 border-t border-white/5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setOnlyMyMentions((v) => !v)}
              className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border cursor-pointer shrink-0 transition-colors ${
                onlyMyMentions
                  ? 'bg-blue-600/25 border-blue-500 text-blue-300'
                  : 'bg-[#1e1e1e] border-white/10 text-zinc-400 hover:text-zinc-200'
              }`}
              title="Filtrar comentarios donde te mencionaron"
            >
              <AtSign className="w-3 h-3" />
              <span>Menciones ({mentionsCount})</span>
            </button>

            {authors.length > 0 && (
              <div className="relative flex-1 min-w-0">
                <button
                  type="button"
                  onClick={() => setShowAuthorsMenu((v) => !v)}
                  className={`w-full flex items-center justify-between gap-1 px-2 py-1 rounded-md border text-[11px] cursor-pointer transition-colors ${
                    selectedAuthors.length > 0
                      ? 'bg-blue-600/20 border-blue-500/60 text-blue-200'
                      : 'bg-[#1e1e1e] border-white/10 text-zinc-200 hover:border-white/25'
                  }`}
                >
                  <span className="truncate">
                    {selectedAuthors.length === 0
                      ? `Personas (${authors.length})`
                      : selectedAuthors.length === 1
                        ? selectedAuthors[0]
                        : `${selectedAuthors.length} personas`}
                  </span>
                  <ChevronDown className="w-3 h-3 shrink-0 text-zinc-400" />
                </button>
                {showAuthorsMenu && (
                  <div className="absolute right-0 top-full mt-1 w-48 bg-[#252525] border border-white/15 rounded-xl shadow-2xl p-1.5 z-40 space-y-0.5 max-h-48 overflow-y-auto">
                    {authors.map((author) => {
                      const checked = selectedAuthors.includes(author);
                      const count = comments.filter((c) => c.author === author).length;
                      return (
                        <label
                          key={author}
                          className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-[11px] cursor-pointer transition-colors ${
                            checked
                              ? 'bg-blue-500/15 text-blue-200'
                              : 'text-zinc-200 hover:bg-white/10'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleAuthorFilter(author)}
                              className="rounded border-white/25 bg-black/40 accent-blue-500 cursor-pointer"
                            />
                            <span className="truncate">{author}</span>
                          </span>
                          <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                            {count}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-1.5">
            <div className="flex flex-wrap items-center gap-1 min-w-0">
              <button
                type="button"
                onClick={() => setTagFilters([])}
                className={`px-2 py-0.5 rounded-md border text-[10px] font-medium cursor-pointer transition-colors ${
                  tagFilters.length === 0
                    ? 'bg-white/15 border-white/30 text-white'
                    : 'bg-[#1e1e1e] border-white/10 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Todas
              </button>
              {COMMENT_TAGS.map((t) => {
                const active = tagFilters.includes(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => toggleTagFilter(t.id)}
                    aria-pressed={active}
                    className={`px-2 py-0.5 rounded-md border text-[10px] font-medium cursor-pointer transition-colors ${
                      active
                        ? t.activeClass
                        : 'bg-[#1e1e1e] border-white/10 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
            {groupedEntries.length > 0 && (
              <button
                type="button"
                onClick={toggleAllGroups}
                title={allCollapsed ? 'Expandir todos los grupos' : 'Colapsar todos los grupos'}
                className="wc-btn-icon shrink-0"
              >
                {allCollapsed ? (
                  <ChevronsUpDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronsDownUp className="w-3.5 h-3.5" />
                )}
              </button>
            )}
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="w-full flex items-center justify-center gap-1 py-1 rounded-md border border-white/10 bg-white/[0.04] hover:bg-white/10 text-[11px] font-medium text-zinc-300 hover:text-white cursor-pointer transition-colors"
            >
              <X className="w-3 h-3" />
              <span>Limpiar filtros ({activeFilterCount})</span>
            </button>
          )}
        </div>
        )}
      </div>

      {/* Comments list grouped by page */}
      <div className="flex-1 overflow-y-auto p-2 space-y-3">
        {filtered.length === 0 ? (
          <div className="text-center py-10 px-4">
            <p className="text-xs text-zinc-500">
              {filter === 'open'
                ? 'No hay comentarios abiertos. Selecciona la herramienta Comentario (C) y haz clic sobre cualquier web.'
                : 'Aún no hay comentarios resueltos.'}
            </p>
          </div>
        ) : (
          groupedEntries.map(([frameId, items]) => {
            const isCollapsed = Boolean(collapsedFrames[frameId]);
            return (
              <div key={frameId} className="space-y-1.5">
                <div className="flex items-center justify-between gap-1 px-1.5 py-1 rounded-md bg-white/[0.04] border border-white/5">
                  <div className="flex items-center gap-1 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedFrames((prev) => ({
                          ...prev,
                          [frameId]: !prev[frameId],
                        }))
                      }
                      title={isCollapsed ? 'Expandir comentarios' : 'Colapsar comentarios'}
                      className="p-0.5 rounded text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
                    >
                      {isCollapsed ? (
                        <ChevronRight className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (frameId !== 'canvas' && onFocusFrame) {
                          onFocusFrame(frameId);
                        } else {
                          setCollapsedFrames((prev) => ({
                            ...prev,
                            [frameId]: !prev[frameId],
                          }));
                        }
                      }}
                      title={
                        frameId !== 'canvas'
                          ? 'Centrar esta página en el canvas'
                          : 'Comentarios en el canvas libre'
                      }
                      className="text-[11px] font-semibold text-blue-300 hover:text-blue-200 truncate text-left cursor-pointer"
                    >
                      {getFrameTitle(frameId)}
                    </button>
                  </div>
                  <span className="px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-300 text-[10px] font-mono shrink-0">
                    {items.length}
                  </span>
                </div>
                {!isCollapsed && items.map((comment) => {
                  const isActive = activeCommentId === comment.id;
                  const tagMeta = comment.tag
                    ? COMMENT_TAGS.find((t) => t.id === comment.tag)
                    : undefined;
                  return (
                    <div
                      key={comment.id}
                      onClick={() => onSelectComment(comment)}
                      className={`p-2.5 rounded-lg border cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-blue-500/10 border-blue-500/60'
                          : 'bg-[#1e1e1e]/70 border-white/5 hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: comment.color }}
                          />
                          <span className="text-xs font-semibold text-zinc-200 truncate">
                            {comment.author}
                          </span>
                          {tagMeta && (
                            <span
                              className={`px-1.5 py-0.2 rounded border text-[9px] font-semibold shrink-0 ${tagMeta.badgeClass}`}
                            >
                              {tagMeta.label}
                            </span>
                          )}
                        </div>
                        <div
                          className="flex items-center gap-1 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            title={comment.resolved ? 'Reabrir' : 'Resolver'}
                            onClick={() => onToggleResolve(comment.id)}
                            className={`p-1 rounded hover:bg-white/10 ${
                              comment.resolved ? 'text-emerald-400' : 'text-zinc-400'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          </button>
                          {comment.author.trim().toLowerCase() ===
                            currentUserName.trim().toLowerCase() && (
                            <button
                              type="button"
                              title="Eliminar comentario"
                              onClick={() => onDeleteComment(comment.id)}
                              className="p-1 rounded hover:bg-red-500/20 text-zinc-500 hover:text-red-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="text-xs text-zinc-300 line-clamp-3 leading-relaxed">
                        {comment.text}
                      </p>

                      {comment.replies.length > 0 && (
                        <div className="mt-1.5 text-[11px] text-zinc-500">
                          {comment.replies.length}{' '}
                          {comment.replies.length === 1 ? 'respuesta' : 'respuestas'}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
