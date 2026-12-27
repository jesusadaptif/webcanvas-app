import React, { useEffect } from 'react';
import {
  CopyPlus,
  ExternalLink,
  Layers,
  Link2,
  MessageSquare,
  RotateCw,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { ProjectPickerSubmenu } from './ProjectPickerSubmenu';
import type { ProjectSummary, WebFrame } from '../types';
import { useI18n } from '../i18n';

interface PageContextMenuProps {
  frame: WebFrame;
  selectedCount?: number;
  x: number;
  y: number;
  onClose: () => void;
  onComment: () => void;
  onReload: () => void;
  onToggleMobile: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  groupName?: string;
  onUngroup?: () => void;
  canGroupCount?: number;
  onGroupSelected?: () => void;
  otherProjects?: ProjectSummary[];
  onCopyToProject?: (targetProjectId: string) => void;
}

export const PageContextMenu: React.FC<PageContextMenuProps> = ({
  frame,
  selectedCount = 1,
  x,
  y,
  onClose,
  onComment,
  onReload,
  onToggleMobile,
  onDuplicate,
  onDelete,
  groupName,
  onUngroup,
  canGroupCount,
  onGroupSelected,
  otherProjects = [],
  onCopyToProject,
}) => {
  const { t, lang } = useI18n();
  const es = lang !== 'en';
  useEffect(() => {
    const close = () => onClose();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const menuWidth = 230;
  const menuHeight = 330;
  const left =
    x + menuWidth + 4 <= window.innerWidth
      ? x + 2
      : Math.max(6, x - menuWidth - 2);
  const top =
    y + menuHeight + 4 <= window.innerHeight
      ? y + 2
      : Math.max(6, y - menuHeight - 2);

  return (
    <div
      style={{ left, top }}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
      className="wc-popover-in fixed z-50 w-[230px] bg-[#252525] border border-white/15 rounded-xl shadow-2xl p-1.5 text-xs text-zinc-200 select-none"
    >
      <div className="px-2.5 py-1.5 text-[11px] font-semibold text-zinc-400 truncate border-b border-white/10 mb-1 flex items-center justify-between gap-2">
        <span className="truncate">
          {selectedCount > 1 ? `${selectedCount} ${t.selectedPages}` : frame.title}
        </span>
      </div>

      <MenuItem
        icon={<MessageSquare className="w-3.5 h-3.5 text-blue-400" />}
        label={t.addCommentHere}
        shortcut="C"
        onClick={() => {
          onComment();
          onClose();
        }}
      />
      <MenuItem
        icon={<Link2 className="w-3.5 h-3.5 text-zinc-400" />}
        label={es ? 'Copiar enlace' : 'Copy link'}
        onClick={() => {
          const url = `${window.location.origin}${window.location.pathname}?frame=${encodeURIComponent(frame.id)}`;
          navigator.clipboard?.writeText(url).catch(() => {});
          onClose();
        }}
      />

      <div className="my-1 border-t border-white/10" />

      <MenuItem
        icon={<RotateCw className="w-3.5 h-3.5 text-zinc-400" />}
        label={selectedCount > 1 ? `${t.reloadPages} (${selectedCount})` : t.reload}
        onClick={() => {
          onReload();
          onClose();
        }}
      />
      <MenuItem
        icon={<Smartphone className="w-3.5 h-3.5 text-zinc-400" />}
        label={
          selectedCount > 1
            ? frame.hasMobile
              ? `${t.hideMobileView} (${selectedCount})`
              : `${t.includeMobileView} (${selectedCount})`
            : frame.hasMobile
              ? t.hideMobileView
              : t.includeMobileView
        }
        onClick={() => {
          onToggleMobile();
          onClose();
        }}
      />
      <MenuItem
        icon={<CopyPlus className="w-3.5 h-3.5 text-zinc-400" />}
        label={selectedCount > 1 ? `${t.duplicatePages} (${selectedCount})` : t.duplicatePage}
        onClick={() => {
          onDuplicate();
          onClose();
        }}
      />
      <MenuItem
        icon={
          <Layers
            className={`w-3.5 h-3.5 ${
              onGroupSelected && canGroupCount && canGroupCount >= 2
                ? 'text-blue-400'
                : 'text-zinc-600'
            }`}
          />
        }
        label={
          canGroupCount && canGroupCount >= 2
            ? `${t.groupSelected} (${canGroupCount} ${t.pagesCount})`
            : t.groupSelected
        }
        shortcut="Ctrl+G"
        disabled={!onGroupSelected || !canGroupCount || canGroupCount < 2}
        onClick={() => {
          if (onGroupSelected && canGroupCount && canGroupCount >= 2) {
            onGroupSelected();
            onClose();
          }
        }}
      />
      <MenuItem
        icon={
          <Layers
            className={`w-3.5 h-3.5 ${
              onUngroup ? 'text-amber-400' : 'text-zinc-600'
            }`}
          />
        }
        label={groupName ? `${t.ungroup} "${groupName}"` : t.ungroup}
        shortcut="Ctrl+⇧+G"
        disabled={!onUngroup}
        onClick={() => {
          if (onUngroup) {
            onUngroup();
            onClose();
          }
        }}
      />
      {otherProjects.length > 0 && onCopyToProject && (
        <ProjectPickerSubmenu
          label={t.copyToProject}
          projects={otherProjects}
          onSelect={(targetId) => {
            onCopyToProject(targetId);
            onClose();
          }}
        />
      )}
      <MenuItem
        icon={<ExternalLink className="w-3.5 h-3.5 text-zinc-400" />}
        label={t.openNewTab}
        onClick={() => {
          window.open(frame.url, '_blank', 'noopener,noreferrer');
          onClose();
        }}
      />

      <div className="my-1 border-t border-white/10" />

      <MenuItem
        icon={<Trash2 className="w-3.5 h-3.5 text-red-400" />}
        label={selectedCount > 1 ? `${t.deletePages} (${selectedCount})` : t.deletePage}
        shortcut="Del"
        danger
        onClick={() => {
          onDelete();
          onClose();
        }}
      />
    </div>
  );
};

interface MenuItemProps {
  icon: React.ReactNode;
  label: string;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

const MenuItem: React.FC<MenuItemProps> = ({
  icon,
  label,
  shortcut,
  danger,
  disabled,
  onClick,
}) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left transition-colors ${
      disabled
        ? 'opacity-40 cursor-not-allowed text-zinc-500'
        : danger
          ? 'hover:bg-red-500/15 text-red-400 cursor-pointer'
          : 'hover:bg-white/10 text-zinc-200 cursor-pointer'
    }`}
  >
    <span className="flex items-center gap-2 min-w-0">
      {icon}
      <span className="truncate">{label}</span>
    </span>
    {shortcut && (
      <span className="text-[10px] text-zinc-500 font-mono shrink-0">{shortcut}</span>
    )}
  </button>
);
