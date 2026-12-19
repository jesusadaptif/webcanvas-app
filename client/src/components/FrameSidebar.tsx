import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  GripVertical,
  LayoutGrid,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  CommentThread,
  ProjectSummary,
  ViewportPreset,
  WebFrame,
  WebFrameGroup,
} from '../types';
import { useI18n } from '../i18n';

interface FrameSidebarProps {
  frames: WebFrame[];
  groups?: WebFrameGroup[];
  comments: CommentThread[];
  selectedFrameIds: string[];
  currentProjectId: string;
  projectsList: ProjectSummary[];
  onSelectFrame: (frameId: string, additive?: boolean) => void;
  onFocusFrame: (frame: WebFrame) => void;
  onZoomToFrame?: (frame: WebFrame) => void;
  onContextMenuFrame: (e: React.MouseEvent, frameId: string) => void;
  onDuplicateFrame: (frame: WebFrame, targetPreset: Exclude<ViewportPreset, 'custom'>) => void;
  onDeleteFrame: (frameId: string) => void;
  onReorderFrames?: (fromIndex: number, toIndex: number) => void;
  onRenameGroup?: (groupId: string, name: string) => void;
  onCommitRenameGroup?: (groupId: string) => void;
  onUngroup?: (groupId: string) => void;
  onOpenAddModal: () => void;
  isGridArranged?: boolean;
  onAutoArrangeGrid: () => void;
  onSwitchProject: (projectId: string) => void;
  onCreateNewProject: () => void;
  onRenameProject: (projectId: string, newName: string) => void;
  onDeleteProject: (projectId: string) => void;
  onRefreshProjects: () => void;
  onCollapse: () => void;
}

/**
 * Floating top-left pages/projects switcher modeled after Image 1.
 */
export const FrameSidebar: React.FC<FrameSidebarProps> = ({
  frames,
  comments,
  selectedFrameIds,
  currentProjectId,
  projectsList,
  onSelectFrame,
  onFocusFrame,
  onZoomToFrame,
  onContextMenuFrame,
  onDeleteFrame,
  onReorderFrames,
  onOpenAddModal,
  isGridArranged,
  onAutoArrangeGrid,
  onSwitchProject,
  onCreateNewProject,
  onDeleteProject,
  onRefreshProjects,
}) => {
  const { t } = useI18n();
  const [open, setOpen] = useState(true);
  const [tab, setTab] = useState<'pages' | 'projects'>('pages');
  const [projectSearch, setProjectSearch] = useState('');
  const [joinIdInput, setJoinIdInput] = useState('');
  const [draggedFrameId, setDraggedFrameId] = useState<string | null>(null);
  const [dragOverFrameId, setDragOverFrameId] = useState<string | null>(null);

  const currentProject = projectsList.find((p) => p.id === currentProjectId);
  const activeTitle =
    frames.find((f) => selectedFrameIds.includes(f.id))?.title ||
    currentProject?.name ||
    t.currentProject;

  const filteredProjects = projectsList.filter((p) => {
    const q = projectSearch.trim().toLowerCase();
    if (!q) return true;
    return p.name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q);
  });

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="hidden lg:flex flex-col items-start gap-2 absolute top-3 left-3 w-64 max-h-[calc(100%-24px)] z-30 pointer-events-none"
    >
      {/* Top trigger pill (matching Image 1, anchored top-left) */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="pointer-events-auto w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-[#1c1c1f]/95 hover:bg-[#242428] border border-white/10 shadow-2xl backdrop-blur-md text-xs font-semibold text-white cursor-pointer transition-colors shrink-0"
      >
        <span className="truncate">{activeTitle}</span>
        {open ? (
          <ChevronUp className="w-4 h-4 text-zinc-400 shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
        )}
      </button>

      {/* Dropdown card opening below the top-left pill */}
      {open && (
        <div className="pointer-events-auto w-full flex flex-col max-h-[calc(100vh-140px)] rounded-2xl bg-[#1c1c1f]/95 border border-white/10 shadow-2xl backdrop-blur-md overflow-hidden">
          {/* Header: Páginas / Proyectos + "+ Nuevo" */}
          <div className="px-4 py-3 flex items-center justify-between gap-2 border-b border-white/[0.06]">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setTab('pages')}
                className={`text-sm font-semibold cursor-pointer transition-colors ${
                  tab === 'pages' ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                {t.pages}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('projects');
                  onRefreshProjects();
                }}
                className={`text-sm font-semibold cursor-pointer transition-colors ${
                  tab === 'projects' ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                {t.projects}
              </button>
            </div>
            <button
              type="button"
              onClick={tab === 'pages' ? onOpenAddModal : onCreateNewProject}
              className="flex items-center gap-1 text-xs font-medium text-zinc-300 hover:text-white cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.new}</span>
            </button>
          </div>

          {tab === 'pages' ? (
            <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
              {frames.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-6 px-3">
                  {t.noPages}
                </p>
              ) : (
                frames.map((frame, index) => {
                  const isSelected = selectedFrameIds.includes(frame.id);
                  const isDragging = draggedFrameId === frame.id;
                  const isDragOver = dragOverFrameId === frame.id && draggedFrameId !== frame.id;
                  const openCommentsCount = comments.filter(
                    (c) => c.frameId === frame.id && !c.resolved,
                  ).length;
                  return (
                    <div
                      key={frame.id}
                      draggable={Boolean(onReorderFrames)}
                      onDragStart={(e) => {
                        setDraggedFrameId(frame.id);
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', String(index));
                      }}
                      onDragOver={(e) => {
                        if (!draggedFrameId || draggedFrameId === frame.id) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        setDragOverFrameId(frame.id);
                      }}
                      onDragLeave={() => {
                        setDragOverFrameId((cur) => (cur === frame.id ? null : cur));
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const fromIndex = Number(e.dataTransfer.getData('text/plain'));
                        if (
                          onReorderFrames &&
                          Number.isInteger(fromIndex) &&
                          fromIndex >= 0 &&
                          fromIndex !== index
                        ) {
                          onReorderFrames(fromIndex, index);
                        }
                        setDraggedFrameId(null);
                        setDragOverFrameId(null);
                      }}
                      onDragEnd={() => {
                        setDraggedFrameId(null);
                        setDragOverFrameId(null);
                      }}
                      onClick={(e) => {
                        if (e.shiftKey) {
                          onSelectFrame(frame.id, true);
                        } else {
                          onFocusFrame(frame);
                        }
                      }}
                      onDoubleClick={() => onZoomToFrame?.(frame)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onContextMenuFrame(e, frame.id);
                      }}
                      className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl cursor-pointer transition-all border-t-2 ${
                        isDragOver ? 'border-t-blue-400' : 'border-t-transparent'
                      } ${
                        isDragging ? 'opacity-40' : ''
                      } ${
                        isSelected
                          ? 'bg-white/10 text-white font-semibold'
                          : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <GripVertical className="w-3.5 h-3.5 text-zinc-500 group-hover:text-zinc-300 cursor-grab active:cursor-grabbing shrink-0" />
                        <span className="text-xs truncate">{frame.title}</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {openCommentsCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-white/10 text-[10px] font-mono text-zinc-300">
                            {openCommentsCount}
                          </span>
                        )}
                        <button
                          type="button"
                          title={t.deletePage}
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteFrame(frame.id);
                          }}
                          className="p-1 rounded hover:bg-red-500/20 text-zinc-500 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
              {frames.length > 1 && (
                <button
                  type="button"
                  onClick={onAutoArrangeGrid}
                  className="w-full mt-1 flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer transition-colors"
                >
                  <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                  <span>{isGridArranged ? t.restoreOrder : t.arrangeGrid}</span>
                </button>
              )}
            </div>
          ) : (
            <div className="flex-1 flex flex-col overflow-hidden">
              <div className="p-2 border-b border-white/[0.06] space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={projectSearch}
                    onChange={(e) => setProjectSearch(e.target.value)}
                    placeholder={t.searchProject}
                    className="w-full bg-white/[0.05] border border-white/10 rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (joinIdInput.trim()) {
                      onSwitchProject(joinIdInput.trim());
                      setJoinIdInput('');
                    }
                  }}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    value={joinIdInput}
                    onChange={(e) => setJoinIdInput(e.target.value)}
                    placeholder={t.goToId}
                    className="flex-1 min-w-0 bg-white/[0.05] border border-white/10 rounded-lg px-2.5 py-1 text-[11px] text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-blue-500"
                  />
                  <button
                    type="submit"
                    className="px-2 py-1 rounded-lg border border-white/10 bg-white/[0.06] hover:bg-white/10 text-[11px] text-zinc-200 cursor-pointer shrink-0"
                  >
                    {t.go}
                  </button>
                </form>
              </div>
              <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
                {filteredProjects.map((proj) => {
                  const isCurrent = proj.id === currentProjectId;
                  return (
                    <div
                      key={proj.id}
                      onClick={() => onSwitchProject(proj.id)}
                      className={`group flex items-center justify-between gap-2 px-2.5 py-2.5 rounded-xl cursor-pointer transition-colors ${
                        isCurrent
                          ? 'bg-white/10 text-white font-semibold'
                          : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs truncate">{proj.name}</div>
                        <div className="text-[10px] text-zinc-500 font-normal mt-0.5">
                          {proj.framesCount} {proj.framesCount === 1 ? t.pageSingular : t.pagePlural} · {proj.openCommentsCount} {t.openCount}
                        </div>
                      </div>
                      <button
                        type="button"
                        title="Eliminar proyecto"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (window.confirm(`¿Eliminar el proyecto "${proj.name}"?`)) {
                            onDeleteProject(proj.id);
                          }
                        }}
                        className="p-1 rounded hover:bg-red-500/20 text-zinc-500 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
