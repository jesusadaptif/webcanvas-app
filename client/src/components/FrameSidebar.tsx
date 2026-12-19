import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  CopyPlus,
  FolderKanban,
  FolderPlus,
  Globe,
  Layers,
  LayoutGrid,
  Monitor,
  PanelLeftClose,
  Pencil,
  Plus,
  Search,
  Smartphone,
  Tablet,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CommentThread,
  ProjectSummary,
  ViewportPreset,
  WebFrame,
  WebFrameGroup,
} from '../types';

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

export const FrameSidebar: React.FC<FrameSidebarProps> = ({
  frames,
  groups = [],
  comments,
  selectedFrameIds,
  currentProjectId,
  projectsList,
  onSelectFrame,
  onFocusFrame,
  onZoomToFrame,
  onContextMenuFrame,
  onDuplicateFrame,
  onDeleteFrame,
  onRenameGroup,
  onCommitRenameGroup,
  onUngroup,
  onOpenAddModal,
  isGridArranged,
  onAutoArrangeGrid,
  onSwitchProject,
  onCreateNewProject,
  onRenameProject,
  onDeleteProject,
  onRefreshProjects,
  onCollapse,
}) => {
  const [activeTab, setActiveTab] = useState<'pages' | 'projects'>('pages');
  const [projectSearch, setProjectSearch] = useState('');
  const [joinIdInput, setJoinIdInput] = useState('');
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);

  const getPresetIcon = (preset: ViewportPreset) => {
    switch (preset) {
      case 'desktop':
        return <Monitor className="w-3.5 h-3.5 text-blue-400 shrink-0" />;
      case 'tablet':
        return <Tablet className="w-3.5 h-3.5 text-purple-400 shrink-0" />;
      case 'mobile':
        return <Smartphone className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
      default:
        return <Globe className="w-3.5 h-3.5 text-zinc-400 shrink-0" />;
    }
  };

  const getAlternatePreset = (preset: ViewportPreset): Exclude<ViewportPreset, 'custom'> => {
    if (preset === 'desktop') return 'mobile';
    if (preset === 'mobile') return 'desktop';
    return 'mobile';
  };

  const filteredProjects = projectsList.filter((p) => {
    const q = projectSearch.trim().toLowerCase();
    if (!q) return true;
    return p.name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q);
  });

  return (
    <aside className="w-60 bg-[#252525] border-r border-white/10 flex flex-col h-full shrink-0 z-20 hidden lg:flex">
      {/* Panel header title + collapse */}
      <div className="px-3 py-2.5 border-b border-white/10 flex items-center justify-between gap-2">
        <h2 className="wc-panel-title truncate">Páginas y Proyectos</h2>
        <button
          type="button"
          onClick={onCollapse}
          title="Contraer panel izquierdo"
          className="wc-btn-icon shrink-0"
        >
          <PanelLeftClose className="w-4 h-4" />
        </button>
      </div>

      {/* Tabs: Páginas | Proyectos */}
      <div className="p-2 border-b border-white/10 bg-[#1e1e1e]/50">
        <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-black/30 border border-white/5">
          <button
            type="button"
            onClick={() => setActiveTab('pages')}
            className={`flex items-center justify-center gap-1 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              activeTab === 'pages'
                ? 'bg-[#333] text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-blue-400 shrink-0" />
            <span>Páginas ({frames.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('projects');
              onRefreshProjects();
            }}
            className={`flex items-center justify-center gap-1 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              activeTab === 'projects'
                ? 'bg-[#333] text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <FolderKanban className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>Proyectos</span>
          </button>
        </div>
      </div>

      {activeTab === 'pages' ? (
        <>
          <div className="px-3.5 py-2 border-b border-white/5 flex items-center justify-between">
            <span className="wc-section-title">
              Páginas ({frames.length})
            </span>
            <div className="flex items-center gap-1">
              {frames.length > 1 && (
                <button
                  type="button"
                  onClick={onAutoArrangeGrid}
                  title={
                    isGridArranged
                      ? 'Restaurar posiciones anteriores'
                      : 'Auto-ordenar páginas en cuadrícula'
                  }
                  className={`p-1 rounded-md hover:bg-white/10 cursor-pointer ${
                    isGridArranged
                      ? 'text-blue-400 bg-blue-500/15'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={onOpenAddModal}
                title="Agregar nueva page web"
                className="p-1 rounded-md hover:bg-white/10 text-zinc-300 hover:text-white cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {frames.length === 0 ? (
              <p className="text-xs text-zinc-500 text-center py-8 px-3">
                No hay pages en este proyecto.
              </p>
            ) : (
              (() => {
                const groupedFrameIds = new Set<string>();
                const activeGroups = groups
                  .map((g) => {
                    const members = frames.filter((f) => g.frameIds.includes(f.id));
                    if (members.length >= 2) {
                      members.forEach((m) => groupedFrameIds.add(m.id));
                    }
                    return { group: g, members };
                  })
                  .filter((entry) => entry.members.length >= 2);

                const ungroupedFrames = frames.filter((f) => !groupedFrameIds.has(f.id));

                const renderFrameRow = (frame: WebFrame, nested = false) => {
                  const isSelected = selectedFrameIds.includes(frame.id);
                  const openCommentsCount = comments.filter(
                    (c) => c.frameId === frame.id && !c.resolved,
                  ).length;
                  const altPreset = getAlternatePreset(frame.preset);

                  return (
                    <div
                      key={frame.id}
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
                      className={`group flex items-center justify-between gap-2 ${
                        nested ? 'px-2 py-1.5' : 'px-2.5 py-2'
                      } rounded-lg cursor-pointer transition-colors border ${
                        isSelected
                          ? 'bg-blue-500/15 border-blue-500/50 text-white'
                          : 'border-transparent hover:bg-white/5 text-zinc-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {getPresetIcon(frame.preset)}
                        <div className="min-w-0">
                          <div className="text-xs font-medium truncate">{frame.title}</div>
                          <div className="text-[10px] text-zinc-500 truncate">
                            {frame.hasMobile
                              ? `${frame.width}×${frame.height} + Mobile`
                              : `${frame.width}×${frame.height}`}
                          </div>
                        </div>
                      </div>

                      <div
                        className="flex items-center gap-1 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {openCommentsCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-blue-600/30 text-blue-300 text-[10px] font-semibold">
                            {openCommentsCount}
                          </span>
                        )}
                        <button
                          type="button"
                          title={`Duplicar en formato ${altPreset}`}
                          onClick={() => onDuplicateFrame(frame, altPreset)}
                          className="p-1 rounded hover:bg-white/10 text-zinc-400 hover:text-white opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <CopyPlus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Eliminar frame"
                          onClick={() => onDeleteFrame(frame.id)}
                          className="p-1 rounded hover:bg-red-500/20 text-zinc-400 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                };

                return (
                  <>
                    {activeGroups.map(({ group, members }) => {
                      const isCollapsed = Boolean(collapsedGroups[group.id]);
                      const isEditing = editingGroupId === group.id;
                      const groupHex = group.color || '#60a5fa';
                      return (
                        <div
                          key={group.id}
                          style={{
                            borderColor: `${groupHex}55`,
                            backgroundColor: `${groupHex}0a`,
                          }}
                          className="rounded-xl border overflow-hidden mb-1.5"
                        >
                          <div
                            onClick={() =>
                              setCollapsedGroups((prev) => ({
                                ...prev,
                                [group.id]: !prev[group.id],
                              }))
                            }
                            style={{ backgroundColor: `${groupHex}1a` }}
                            className="flex items-center justify-between gap-1.5 px-2 py-1.5 hover:brightness-110 cursor-pointer transition-all"
                          >
                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                              {isCollapsed ? (
                                <ChevronRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                              )}
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: groupHex }}
                              />
                              <Layers className="w-3.5 h-3.5 shrink-0" style={{ color: groupHex }} />
                              {isEditing ? (
                                <input
                                  type="text"
                                  autoFocus
                                  value={group.name}
                                  onClick={(e) => e.stopPropagation()}
                                  onChange={(e) =>
                                    onRenameGroup?.(group.id, e.target.value)
                                  }
                                  onBlur={() => {
                                    onCommitRenameGroup?.(group.id);
                                    setEditingGroupId(null);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      onCommitRenameGroup?.(group.id);
                                      setEditingGroupId(null);
                                    }
                                  }}
                                  className="w-full bg-black/50 border border-blue-500 rounded px-1.5 py-0.5 text-xs text-white focus:outline-none"
                                />
                              ) : (
                                <span
                                  onDoubleClick={(e) => {
                                    e.stopPropagation();
                                    setEditingGroupId(group.id);
                                  }}
                                  className="text-xs font-semibold text-white truncate"
                                  title="Doble clic para renombrar grupo"
                                >
                                  {group.name}
                                </span>
                              )}
                              <span className="text-[10px] text-zinc-400 shrink-0">
                                ({members.length})
                              </span>
                            </div>
                            <div
                              className="flex items-center gap-0.5 shrink-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                title="Renombrar grupo"
                                onClick={() => setEditingGroupId(group.id)}
                                className="p-1 rounded hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                              {onUngroup && (
                                <button
                                  type="button"
                                  title="Desagrupar páginas"
                                  onClick={() => onUngroup(group.id)}
                                  className="p-1 rounded hover:bg-red-500/20 text-zinc-400 hover:text-red-300 cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                          {!isCollapsed && (
                            <div className="p-1 pl-3 space-y-0.5 border-t border-blue-500/15">
                              {members.map((m) => renderFrameRow(m, true))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {ungroupedFrames.map((f) => renderFrameRow(f, false))}
                  </>
                );
              })()
            )}
          </div>
        </>
      ) : (
        <>
          <div className="p-2.5 border-b border-white/5 space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={projectSearch}
                onChange={(e) => setProjectSearch(e.target.value)}
                placeholder="Buscar proyecto..."
                className="w-full bg-black/35 border border-white/10 rounded-md pl-7 pr-2 py-1.5 text-[11px] text-zinc-200 focus:outline-none focus:border-blue-500"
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
                placeholder="Ir a ID de proyecto..."
                className="flex-1 min-w-0 bg-black/35 border border-white/10 rounded-md px-2 py-1 text-[11px] text-zinc-200 focus:outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                className="px-2 py-1 rounded-md border border-white/10 bg-white/5 hover:bg-white/10 text-[11px] text-zinc-200 cursor-pointer shrink-0"
              >
                Ir
              </button>
            </form>
            <button
              type="button"
              onClick={onCreateNewProject}
              title="Crear nuevo proyecto"
              className="wc-btn-secondary w-full"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>Agregar Proyecto</span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {filteredProjects.length === 0 ? (
              <p className="text-xs text-zinc-500 text-center py-8 px-3">
                No se encontraron proyectos.
              </p>
            ) : (
              filteredProjects.map((proj) => {
                const isCurrent = proj.id === currentProjectId;
                const isEditing = editingProjectId === proj.id;
                const commitRename = () => {
                  const trimmed = editingName.trim();
                  if (trimmed && trimmed !== proj.name) {
                    onRenameProject(proj.id, trimmed);
                  }
                  setEditingProjectId(null);
                };
                return (
                  <div
                    key={proj.id}
                    onClick={() => {
                      if (!isEditing) onSwitchProject(proj.id);
                    }}
                    className={`group w-full text-left px-3 py-2.5 rounded-lg transition-colors border cursor-pointer ${
                      isCurrent
                        ? 'bg-blue-500/15 border-blue-500/50 text-white'
                        : 'border-transparent hover:bg-white/5 text-zinc-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      {isEditing ? (
                        <input
                          type="text"
                          autoFocus
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          onBlur={commitRename}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              commitRename();
                            } else if (e.key === 'Escape') {
                              setEditingProjectId(null);
                            }
                          }}
                          className="flex-1 min-w-0 bg-black/50 border border-blue-500 rounded px-1.5 py-0.5 text-xs text-white focus:outline-none"
                        />
                      ) : (
                        <span className="text-xs font-medium truncate">{proj.name}</span>
                      )}
                      <div className="flex items-center gap-0.5 shrink-0">
                        <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-mono text-zinc-300 mr-0.5">
                          {proj.id}
                        </span>
                        <button
                          type="button"
                          title="Renombrar proyecto"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingProjectId(proj.id);
                            setEditingName(proj.name);
                          }}
                          className="p-1 rounded hover:bg-white/10 text-zinc-500 hover:text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          title="Eliminar proyecto"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (
                              window.confirm(
                                `¿Eliminar el proyecto "${proj.name}" (${proj.id})?`,
                              )
                            ) {
                              onDeleteProject(proj.id);
                            }
                          }}
                          className="p-1 rounded hover:bg-red-500/20 text-zinc-500 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <div className="text-[10px] text-zinc-500 mt-1">
                      {proj.framesCount} {proj.framesCount === 1 ? 'página' : 'páginas'} ·{' '}
                      {proj.openCommentsCount} abiertos
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </aside>
  );
};
