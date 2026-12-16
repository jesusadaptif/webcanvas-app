import React, { useState } from 'react';
import {
  AtSign,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Eye,
  EyeOff,
  MessageSquare,
  PanelRightClose,
  Trash2,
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
  onToggleResolve,
  onDeleteComment,
  onCollapse,
}) => {
  const [filter, setFilter] = useState<'all' | 'open' | 'resolved'>('open');
  const [tagFilter, setTagFilter] = useState<CommentTag | 'all'>('all');
  const [authorFilter, setAuthorFilter] = useState<string>('all');
  const [onlyMyMentions, setOnlyMyMentions] = useState(false);
  const [copiedReport, setCopiedReport] = useState(false);

  const authors = Array.from(new Set(comments.map((c) => c.author))).sort();
  const mentionsCount = comments.filter((c) =>
    commentMentionsUser(c, currentUserName),
  ).length;

  const filtered = comments.filter((c) => {
    const matchesStatus =
      filter === 'all' ? true : filter === 'open' ? !c.resolved : c.resolved;
    const matchesTag = tagFilter === 'all' || c.tag === tagFilter;
    const matchesAuthor = authorFilter === 'all' || c.author === authorFilter;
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

  return (
    <aside className="w-72 bg-[#252525] border-l border-white/10 flex flex-col h-full shrink-0 z-20">
      <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-blue-400" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-200">
            Comentarios
          </h2>
          <span className="text-[11px] text-zinc-400">{comments.length}</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleExportMarkdown}
            disabled={filtered.length === 0}
            title="Copiar reporte de comentarios en Markdown"
            className="flex items-center gap-1 px-1.5 py-1 rounded-md text-[11px] font-medium border bg-[#1e1e1e] border-white/10 text-zinc-300 hover:text-white disabled:opacity-40 cursor-pointer transition-colors"
          >
            {copiedReport ? (
              <Check className="w-3 h-3 text-emerald-400" />
            ) : (
              <ClipboardCopy className="w-3 h-3" />
            )}
            <span>{copiedReport ? 'Copiado' : 'MD'}</span>
          </button>
          <button
            type="button"
            onClick={onCycleCanvasCommentsMode}
            title="Visibilidad de pines en el canvas (Todos / Solo abiertos / Ocultos)"
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border cursor-pointer transition-colors ${
              canvasCommentsMode === 'all'
                ? 'bg-[#1e1e1e] border-white/10 text-zinc-300 hover:text-white'
                : canvasCommentsMode === 'open'
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                  : 'bg-zinc-700/40 border-white/15 text-zinc-400'
            }`}
          >
            {canvasCommentsMode === 'hidden' ? (
              <EyeOff className="w-3 h-3" />
            ) : (
              <Eye className="w-3 h-3" />
            )}
            <span>
              {canvasCommentsMode === 'all'
                ? 'Todos'
                : canvasCommentsMode === 'open'
                  ? 'Sin resueltos'
                  : 'Ocultos'}
            </span>
          </button>
          <button
            type="button"
            onClick={onCollapse}
            title="Contraer panel de comentarios"
            className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <PanelRightClose className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Filter tabs + Author filter */}
      <div className="p-2 border-b border-white/10 bg-[#1e1e1e]/50 space-y-2">
        <div className="grid grid-cols-3 gap-1">
          <button
            type="button"
            onClick={() => setFilter('open')}
            className={`py-1.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
              filter === 'open'
                ? 'bg-[#333] text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Abiertos ({comments.filter((c) => !c.resolved).length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('resolved')}
            className={`py-1.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
              filter === 'resolved'
                ? 'bg-[#333] text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Resueltos ({comments.filter((c) => c.resolved).length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`py-1.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
              filter === 'all'
                ? 'bg-[#333] text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Todos ({comments.length})
          </button>
        </div>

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
            <span>Para mí ({mentionsCount})</span>
          </button>

          {authors.length > 0 && (
            <select
              value={authorFilter}
              onChange={(e) => setAuthorFilter(e.target.value)}
              className="flex-1 min-w-0 bg-[#1e1e1e] border border-white/10 rounded-md px-2 py-1 text-[11px] text-zinc-200 focus:outline-none focus:border-blue-500"
            >
              <option value="all">Todas las personas ({comments.length})</option>
              {authors.map((author) => (
                <option key={author} value={author}>
                  {author} ({comments.filter((c) => c.author === author).length})
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setTagFilter('all')}
            className={`px-1.5 py-0.5 rounded border text-[10px] font-medium cursor-pointer transition-colors ${
              tagFilter === 'all'
                ? 'bg-white/15 border-white/30 text-white'
                : 'bg-[#1e1e1e] border-white/10 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Todas
          </button>
          {COMMENT_TAGS.map((t) => {
            const active = tagFilter === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTagFilter(active ? 'all' : t.id)}
                className={`px-1.5 py-0.5 rounded border text-[10px] font-medium cursor-pointer transition-colors ${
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
      </div>

      {/* Comments list */}
      <div className="flex-1 overflow-y-auto p-2 space-y-2">
        {filtered.length === 0 ? (
          <div className="text-center py-10 px-4">
            <p className="text-xs text-zinc-500">
              {filter === 'open'
                ? 'No hay comentarios abiertos. Selecciona la herramienta Comentario (C) y haz clic sobre cualquier web.'
                : 'Aún no hay comentarios resueltos.'}
            </p>
          </div>
        ) : (
          filtered.map((comment) => {
            const isActive = activeCommentId === comment.id;
            const tagMeta = comment.tag
              ? COMMENT_TAGS.find((t) => t.id === comment.tag)
              : undefined;
            return (
              <div
                key={comment.id}
                onClick={() => onSelectComment(comment)}
                className={`p-3 rounded-lg border cursor-pointer transition-colors ${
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

                <div className="text-[10px] text-blue-400/90 mb-1 truncate">
                  {getFrameTitle(comment.frameId)}
                </div>

                <p className="text-xs text-zinc-300 line-clamp-3 leading-relaxed">
                  {comment.text}
                </p>

                {comment.replies.length > 0 && (
                  <div className="mt-2 text-[11px] text-zinc-500">
                    {comment.replies.length}{' '}
                    {comment.replies.length === 1 ? 'respuesta' : 'respuestas'}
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
