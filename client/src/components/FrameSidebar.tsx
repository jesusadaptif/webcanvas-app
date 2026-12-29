import React, { useEffect, useState } from 'react';
import {
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Copy,
  FolderKanban,
  Globe,
  GripVertical,
  LayoutGrid,
  MessageSquare,
  Plus,
  Search,
  Trash2,
  Ungroup,
} from 'lucide-react';
import {
  normalizeViewportPreset,
  type CommentThread,
  type ProjectSummary,
  type ViewportPreset,
  type WebFrame,
  type WebFrameGroup,
} from '../types';
import { useI18n } from '../i18n';
import { useDelayedClose } from '../hooks/useDelayedClose';
import { readBoolStorage, readJsonStorage, readStorage, writeStorage } from '../utils/storage';

interface FrameSidebarProps {
  frames: WebFrame[];
  groups?: WebFrameGroup[];
  comments: CommentThread[];
  selectedFrameIds: string[];
  selectedGroupId?: string | null;
  enteredGroupId?: string | null;
  currentProjectId: string;
  projectsList: ProjectSummary[];
  onSelectFrame: (frameId: string, additive?: boolean) => void;
  onFocusFrame: (frame: WebFrame) => void;
  onFocusGroup?: (group: WebFrameGroup, enter?: boolean) => void;
  onZoomToFrame?: (frame: WebFrame) => void;
  onContextMenuFrame: (e: React.MouseEvent, frameId: string) => void;
  onDuplicateFrame: (frame: WebFrame, targetPreset: Exclude<ViewportPreset, 'custom'>) => void;
  onDeleteFrame: (frameId: string) => void;
  onReorderFrames?: (fromIndex: number, toIndex: number) => void;
  onRenameGroup?: (groupId: string, name: string) => void;
  onCommitRenameGroup?: (groupId: string) => void;
  onMoveFrameToGroup?: (frameId: string, targetGroupId: string | null) => void;
  onGroupSelected?: () => void;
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
  groups = [],
  comments,
  selectedFrameIds,
  selectedGroupId = null,
  enteredGroupId = null,
  currentProjectId,
  projectsList,
  onSelectFrame,
  onFocusFrame,
  onFocusGroup,
  onZoomToFrame,
  onContextMenuFrame,
  onDuplicateFrame,
  onDeleteFrame,
  onReorderFrames,
  onRenameGroup,
  onCommitRenameGroup,
  onMoveFrameToGroup,
  onGroupSelected,
  onUngroup,
  onOpenAddModal,
  isGridArranged,
  onAutoArrangeGrid,
  onSwitchProject,
  onCreateNewProject,
  onDeleteProject,
  onRefreshProjects,
}) => {
  const { t } = useI18n();
  const [open, setOpen] = useState<boolean>(() =>
    readBoolStorage('webcanvas_left_dropdown_open', true),
  );
  const { isClosing: isClosingPanel, triggerClose: triggerPanelClose } = useDelayedClose(160);
  const [tab, setTab] = useState<'pages' | 'projects'>(() =>
    readStorage('webcanvas_left_sidebar_tab') === 'projects' ? 'projects' : 'pages',
  );
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);

  useEffect(() => {
    writeStorage('webcanvas_left_dropdown_open', open ? '1' : '0');
  }, [open]);

  useEffect(() => {
    writeStorage('webcanvas_left_sidebar_tab', tab);
  }, [tab]);

  const toggleOpen = () => {
    if (open) {
      triggerPanelClose(() => setOpen(false));
    } else {
      setOpen(true);
    }
  };
  const [projectSearch, setProjectSearch] = useState('');
  const [joinIdInput, setJoinIdInput] = useState('');
  const [draggedFrameId, setDraggedFrameId] = useState<string | null>(null);
  const [dragOverFrameId, setDragOverFrameId] = useState<string | null>(null);
  const [dragOverGroupId, setDragOverGroupId] = useState<string | null>(null);
  const [dragOverUngrouped, setDragOverUngrouped] = useState(false);
  const [collapsedGroupIds, setCollapsedGroupIds] = useState<Set<string>>(
    () => new Set(readJsonStorage<string[]>('webcanvas_collapsed_groups', [])),
  );

  useEffect(() => {
    writeStorage('webcanvas_collapsed_groups', JSON.stringify(Array.from(collapsedGroupIds)));
  }, [collapsedGroupIds]);

  const toggleGroupCollapsed = (groupId: string) => {
    setCollapsedGroupIds((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const frameById = new Map(frames.map((f, i) => [f.id, { frame: f, index: i }]));
  const groupedFrameIds = new Set<string>();
  const validGroups = groups
    .map((group) => {
      const members = group.frameIds
        .map((id) => frameById.get(id))
        .filter((entry): entry is { frame: WebFrame; index: number } => Boolean(entry));
      members.forEach((m) => groupedFrameIds.add(m.frame.id));
      return { group, members };
    })
    .filter((entry) => entry.members.length > 0);
  const ungroupedEntries = frames
    .map((frame, index) => ({ frame, index }))
    .filter(({ frame }) => !groupedFrameIds.has(frame.id));

  const allGroupsCollapsed =
    validGroups.length > 0 && validGroups.every(({ group }) => collapsedGroupIds.has(group.id));

  const toggleAllGroups = () => {
    if (allGroupsCollapsed) {
      setCollapsedGroupIds(new Set());
    } else {
      setCollapsedGroupIds(new Set(validGroups.map(({ group }) => group.id)));
    }
  };

  const renderFrameRow = (frame: WebFrame, index: number, isNested = false) => {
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
          e.dataTransfer.setData('application/x-wc-frame-id', frame.id);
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
          setDragOverGroupId(null);
          setDragOverUngrouped(false);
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
        className={`group flex items-center justify-between gap-2 ${
          isNested ? 'px-2 py-1.5' : 'px-2.5 py-2'
        } rounded-lg cursor-pointer transition-all border-t-2 border-l-2 ${
          isDragOver ? 'border-t-blue-400' : 'border-t-transparent'
        } ${isDragging ? 'opacity-40' : ''} ${
          isSelected
            ? 'bg-white/10 text-white font-semibold border-l-blue-500'
            : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white border-l-transparent'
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
            title={t.duplicateAs}
            onClick={(e) => {
              e.stopPropagation();
              onDuplicateFrame(frame, normalizeViewportPreset(frame.preset));
            }}
            className="p-1 rounded hover:bg-white/10 text-zinc-500 hover:text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
          >
            <Copy className="w-3 h-3" />
          </button>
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
  };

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
        onClick={toggleOpen}
        className="pointer-events-auto w-full flex items-center justify-between gap-2 px-3.5 py-2.5 wc-floating-panel hover:bg-[#242428] text-xs font-semibold text-white cursor-pointer transition-colors shrink-0"
      >
        <span className="truncate">{activeTitle}</span>
        {open && !isClosingPanel ? (
          <ChevronUp className="w-4 h-4 text-zinc-400 shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
        )}
      </button>

      {/* Dropdown card opening below the top-left pill */}
      {open && (
        <div className={`${isClosingPanel ? 'wc-panel-out-left' : 'wc-panel-in-left'} pointer-events-auto w-full flex flex-col max-h-[calc(100vh-140px)] wc-floating-panel overflow-hidden`}>
          {/* Header: Páginas / Proyectos + "+ Nuevo" */}
          <div className="px-4 py-3 flex items-center justify-between gap-2 border-b border-white/[0.06]">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setTab('pages')}
                className={`relative pb-0.5 text-sm font-semibold cursor-pointer transition-colors ${
                  tab === 'pages' ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                {t.pages}
                <span
                  className={`absolute left-0 right-0 -bottom-[11px] h-[2px] rounded-full bg-blue-500 transition-all duration-200 ${
                    tab === 'pages' ? 'opacity-100 scale-x-100' : 'opacity-0 scale-x-50'
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('projects');
                  onRefreshProjects();
                }}
                className={`relative pb-0.5 text-sm font-semibold cursor-pointer transition-colors ${
                  tab === 'projects' ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                {t.projects}
                <span
                  className={`absolute left-0 right-0 -bottom-[11px] h-[2px] rounded-full bg-blue-500 transition-all duration-200 ${
                    tab === 'projects' ? 'opacity-100 scale-x-100' : 'opacity-0 scale-x-50'
                  }`}
                />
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
            <div key="pages" className="wc-tab-in wc-scrollbar-thin flex-1 overflow-y-auto p-2 space-y-0.5">
              {frames.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 py-8 px-3 text-center">
                  <div className="w-8 h-8 rounded-full bg-white/[0.06] flex items-center justify-center text-zinc-400">
                    <Globe className="w-4 h-4" />
                  </div>
                  <p className="text-xs text-zinc-500">{t.noPages}</p>
                  <button
                    type="button"
                    onClick={onOpenAddModal}
                    className="wc-btn-primary text-[11px] py-1 px-2.5 mt-0.5"
                  >
                    <Plus className="w-3 h-3" />
                    <span>{t.new}</span>
                  </button>
                </div>
              ) : (
                <>
                  {validGroups.length > 1 && (
                    <div className="flex items-center justify-end px-1 pb-0.5">
                      <button
                        type="button"
                        onClick={toggleAllGroups}
                        className="text-[10px] font-medium text-zinc-400 hover:text-white cursor-pointer transition-colors"
                      >
                        {allGroupsCollapsed ? 'Expandir todos' : 'Contraer todos'}
                      </button>
                    </div>
                  )}
                  {validGroups.map(({ group, members }) => {
                    const isCollapsed = collapsedGroupIds.has(group.id);
                    const isGroupActive = selectedGroupId === group.id || enteredGroupId === group.id;
                    const memberIdSet = new Set(members.map((m) => m.frame.id));
                    const groupOpenComments = comments.filter(
                      (c) => memberIdSet.has(c.frameId) && !c.resolved,
                    ).length;
                    const isEditing = editingGroupId === group.id;
                    return (
                      <div key={group.id} className="space-y-0.5">
                        <div
                          onClick={() => onFocusGroup?.(group, false)}
                          onDoubleClick={() => onFocusGroup?.(group, true)}
                          onDragOver={(e) => {
                            if (!onMoveFrameToGroup || !draggedFrameId) return;
                            if (group.frameIds.includes(draggedFrameId)) return;
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                            setDragOverGroupId(group.id);
                          }}
                          onDragLeave={() => {
                            setDragOverGroupId((cur) => (cur === group.id ? null : cur));
                          }}
                          onDrop={(e) => {
                            const fId =
                              e.dataTransfer.getData('application/x-wc-frame-id') || draggedFrameId;
                            if (onMoveFrameToGroup && fId && !group.frameIds.includes(fId)) {
                              e.preventDefault();
                              onMoveFrameToGroup(fId, group.id);
                              setCollapsedGroupIds((prev) => {
                                if (!prev.has(group.id)) return prev;
                                const next = new Set(prev);
                                next.delete(group.id);
                                return next;
                              });
                            }
                            setDragOverGroupId(null);
                            setDraggedFrameId(null);
                          }}
                          className={`group flex items-center justify-between gap-1.5 px-2 py-2 rounded-lg cursor-pointer transition-all border border-l-2 ${
                            dragOverGroupId === group.id
                              ? 'bg-blue-500/25 border-blue-400 border-l-blue-400 text-white'
                              : isGroupActive
                                ? 'bg-blue-500/15 border-transparent border-l-blue-500 text-white font-semibold'
                                : 'border-transparent border-l-transparent text-zinc-200 hover:bg-white/[0.06] hover:text-white'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleGroupCollapsed(group.id);
                              }}
                              className="p-0.5 rounded hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer shrink-0"
                            >
                              <ChevronRight
                                className={`w-3.5 h-3.5 transition-transform duration-200 ${
                                  isCollapsed ? '' : 'rotate-90'
                                }`}
                              />
                            </button>
                            <FolderKanban className="w-3.5 h-3.5 text-fuchsia-400 shrink-0" />
                            {isEditing && onRenameGroup ? (
                              <input
                                type="text"
                                autoFocus
                                value={group.name}
                                onClick={(e) => e.stopPropagation()}
                                onDoubleClick={(e) => e.stopPropagation()}
                                onChange={(e) => onRenameGroup(group.id, e.target.value)}
                                onBlur={() => {
                                  setEditingGroupId(null);
                                  onCommitRenameGroup?.(group.id);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === 'Escape') {
                                    e.stopPropagation();
                                    setEditingGroupId(null);
                                    onCommitRenameGroup?.(group.id);
                                  }
                                }}
                                className="min-w-0 flex-1 bg-black/40 border border-blue-500/70 rounded px-1.5 py-0.5 text-xs text-white focus:outline-none"
                              />
                            ) : (
                              <span
                                onDoubleClick={(e) => {
                                  if (!onRenameGroup) return;
                                  e.stopPropagation();
                                  setEditingGroupId(group.id);
                                }}
                                title={onRenameGroup ? 'Doble clic para renombrar' : group.name}
                                className="text-xs truncate"
                              >
                                {group.name}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {groupOpenComments > 0 && (
                              <span
                                title={`${groupOpenComments} ${groupOpenComments === 1 ? 'comentario pendiente' : 'comentarios pendientes'}`}
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-blue-500/20 text-[10px] font-mono text-blue-300"
                              >
                                <MessageSquare className="w-2.5 h-2.5" />
                                {groupOpenComments}
                              </span>
                            )}
                            <span className="px-1.5 py-0.5 rounded-full bg-white/10 text-[10px] font-mono text-zinc-300">
                              {members.length}
                            </span>
                            {onUngroup && (
                              <button
                                type="button"
                                title={t.ungroup ?? 'Desagrupar'}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onUngroup(group.id);
                                }}
                                className="p-1 rounded hover:bg-white/10 text-zinc-500 hover:text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                              >
                                <Ungroup className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                        <div
                          className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
                            isCollapsed ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr] opacity-100'
                          }`}
                        >
                          <div className="overflow-hidden">
                            <div className="ml-3.5 pl-1.5 pt-0.5 border-l border-white/10 space-y-0.5">
                              {members.map(({ frame, index }) => renderFrameRow(frame, index, true))}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  <div
                    onDragOver={(e) => {
                      if (!onMoveFrameToGroup || !draggedFrameId) return;
                      if (!groupedFrameIds.has(draggedFrameId)) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      setDragOverUngrouped(true);
                    }}
                    onDragLeave={() => setDragOverUngrouped(false)}
                    onDrop={(e) => {
                      const fId =
                        e.dataTransfer.getData('application/x-wc-frame-id') || draggedFrameId;
                      if (onMoveFrameToGroup && fId && groupedFrameIds.has(fId)) {
                        e.preventDefault();
                        onMoveFrameToGroup(fId, null);
                      }
                      setDragOverUngrouped(false);
                      setDraggedFrameId(null);
                    }}
                    className={`space-y-0.5 rounded-lg transition-colors ${
                      dragOverUngrouped
                        ? 'bg-blue-500/15 ring-1 ring-blue-400/60 p-1'
                        : ''
                    } ${
                      onMoveFrameToGroup && draggedFrameId && groupedFrameIds.has(draggedFrameId) && ungroupedEntries.length === 0
                        ? 'mt-1 py-2 px-2 text-center border border-dashed border-white/15 text-[11px] text-zinc-400'
                        : ''
                    }`}
                  >
                    {ungroupedEntries.map(({ frame, index }) => renderFrameRow(frame, index, false))}
                    {onMoveFrameToGroup &&
                      draggedFrameId &&
                      groupedFrameIds.has(draggedFrameId) &&
                      ungroupedEntries.length === 0 && <span>Soltar para sacar del grupo</span>}
                  </div>
                </>
              )}
              {onGroupSelected && selectedFrameIds.length >= 2 && (
                <button
                  type="button"
                  onClick={onGroupSelected}
                  className="wc-tab-in w-full mt-1.5 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-600/20 border border-blue-500/40 text-blue-300 hover:bg-blue-600/30 hover:text-white cursor-pointer transition-colors"
                >
                  <FolderKanban className="w-3.5 h-3.5 shrink-0" />
                  <span>Agrupar ({selectedFrameIds.length})</span>
                </button>
              )}
              {frames.length > 1 && (
                <button
                  type="button"
                  onClick={onAutoArrangeGrid}
                  className="w-full mt-1 flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer transition-colors"
                >
                  <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                  <span>{isGridArranged ? t.restoreOrder : t.arrangeGrid}</span>
                </button>
              )}
            </div>
          ) : (
            <div key="projects" className="wc-tab-in flex-1 flex flex-col overflow-hidden">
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
              <div className="wc-scrollbar-thin flex-1 overflow-y-auto p-2 space-y-0.5">
                {filteredProjects.map((proj) => {
                  const isCurrent = proj.id === currentProjectId;
                  return (
                    <div
                      key={proj.id}
                      onClick={() => onSwitchProject(proj.id)}
                      className={`group flex items-center justify-between gap-2 px-2.5 py-2.5 rounded-lg cursor-pointer transition-colors border-l-2 ${
                        isCurrent
                          ? 'bg-white/10 text-white font-semibold border-l-blue-500'
                          : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white border-l-transparent'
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
