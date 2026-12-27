import React from 'react';
import { Layers, Link2 } from 'lucide-react';
import { PageContextMenu } from './PageContextMenu';
import { ProjectPickerSubmenu } from './ProjectPickerSubmenu';
import type { ProjectSummary, WebFrame, WebFrameGroup } from '../types';
import { useI18n } from '../i18n';

interface CanvasContextMenusProps {
  contextMenu: {
    frameId: string;
    x: number;
    y: number;
    localPos?: {
      x: number;
      y: number;
      viewport?: 'main' | 'mobile';
      scrollX?: number;
      scrollY?: number;
    };
  } | null;
  contextMenuFrame: WebFrame | null;
  groupContextMenu: { groupId: string; x: number; y: number } | null;
  groups: WebFrameGroup[];
  selectedFrameIds: string[];
  onClosePageMenu: () => void;
  onCloseGroupMenu: () => void;
  onCommentOnFrame: () => void;
  onReloadFrame: (frameId: string) => void;
  onUpdateFrame: (frame: WebFrame) => void;
  onDuplicateFrame: (frame: WebFrame) => void;
  onDeleteFrame: (frameId: string) => void;
  onGroupSelected: () => void;
  onUngroup: (groupId: string) => void;
  otherProjects?: ProjectSummary[];
  onCopyFrameToProject?: (frame: WebFrame, targetProjectId: string) => void;
  onCopyGroupToProject?: (groupId: string, targetProjectId: string) => void;
}

export const CanvasContextMenus: React.FC<CanvasContextMenusProps> = ({
  contextMenu,
  contextMenuFrame,
  groupContextMenu,
  groups,
  selectedFrameIds,
  onClosePageMenu,
  onCloseGroupMenu,
  onCommentOnFrame,
  onReloadFrame,
  onUpdateFrame,
  onDuplicateFrame,
  onDeleteFrame,
  onGroupSelected,
  onUngroup,
  otherProjects,
  onCopyFrameToProject,
  onCopyGroupToProject,
}) => {
  const { t, lang } = useI18n();
  const es = lang !== 'en';
  const frameGroup = contextMenuFrame
    ? groups.find((g) => g.frameIds.includes(contextMenuFrame.id))
    : undefined;

  const freeSelectedCount = selectedFrameIds.filter(
    (id) => !groups.some((g) => g.frameIds.includes(id)),
  ).length;

  const targetGroup = groupContextMenu
    ? groups.find((g) => g.id === groupContextMenu.groupId)
    : undefined;

  return (
    <>
      {contextMenu && contextMenuFrame && (
        <PageContextMenu
          frame={contextMenuFrame}
          selectedCount={
            selectedFrameIds.length > 1 && selectedFrameIds.includes(contextMenuFrame.id)
              ? selectedFrameIds.length
              : 1
          }
          x={contextMenu.x}
          y={contextMenu.y}
          onClose={onClosePageMenu}
          groupName={frameGroup?.name}
          onUngroup={frameGroup ? () => onUngroup(frameGroup.id) : undefined}
          canGroupCount={freeSelectedCount >= 2 ? freeSelectedCount : undefined}
          onGroupSelected={freeSelectedCount >= 2 ? onGroupSelected : undefined}
          onComment={onCommentOnFrame}
          otherProjects={otherProjects}
          onCopyToProject={onCopyFrameToProject ? (targetId) => onCopyFrameToProject(contextMenuFrame, targetId) : undefined}
          onReload={() => onReloadFrame(contextMenuFrame.id)}
          onToggleMobile={() =>
            onUpdateFrame({
              ...contextMenuFrame,
              hasMobile: !contextMenuFrame.hasMobile,
              mobileWidth: contextMenuFrame.mobileWidth || 390,
              mobileHeight: contextMenuFrame.mobileHeight || 844,
            })
          }
          onDuplicate={() => onDuplicateFrame(contextMenuFrame)}
          onDelete={() => onDeleteFrame(contextMenuFrame.id)}
        />
      )}

      {groupContextMenu && targetGroup && (() => {
        const left =
          groupContextMenu.x + 210 <= window.innerWidth
            ? groupContextMenu.x + 2
            : Math.max(6, groupContextMenu.x - 212);
        const top =
          groupContextMenu.y + 84 <= window.innerHeight
            ? groupContextMenu.y + 2
            : Math.max(6, groupContextMenu.y - 86);
        return (
          <div
            style={{ left, top }}
            onClick={(e) => e.stopPropagation()}
            onContextMenu={(e) => e.preventDefault()}
            className="wc-popover-in fixed z-50 w-[210px] bg-[#252525] border border-white/15 rounded-xl shadow-2xl p-1.5 text-xs text-zinc-200 select-none transition-opacity duration-150"
          >
            <div className="px-2.5 py-1 text-[11px] font-semibold text-zinc-400 truncate border-b border-white/10 mb-1">
              {targetGroup.name}
            </div>
            <button
              type="button"
              onClick={() => {
                const url = `${window.location.origin}${window.location.pathname}?group=${encodeURIComponent(targetGroup.id)}`;
                navigator.clipboard?.writeText(url).catch(() => {});
                onCloseGroupMenu();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-white/10 text-left cursor-pointer text-zinc-200"
            >
              <Link2 className="w-3.5 h-3.5 shrink-0 text-blue-400" />
              <span>{es ? 'Copiar enlace del grupo' : 'Copy group link'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onUngroup(targetGroup.id);
                onCloseGroupMenu();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-white/10 text-left cursor-pointer text-amber-300"
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>{t.ungroup}</span>
            </button>
            {otherProjects && otherProjects.length > 0 && onCopyGroupToProject && (
              <ProjectPickerSubmenu
                className="mt-0.5"
                label={t.copyGroup}
                projects={otherProjects}
                onSelect={(targetId) => {
                  onCopyGroupToProject(targetGroup.id, targetId);
                  onCloseGroupMenu();
                }}
              />
            )}
          </div>
        );
      })()}
    </>
  );
};
