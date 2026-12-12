import React, { useEffect } from 'react';
import {
  CopyPlus,
  ExternalLink,
  MessageSquare,
  MousePointerClick,
  RotateCw,
  Shield,
  Smartphone,
  Trash2,
} from 'lucide-react';
import type { WebFrame } from '../types';

interface PageContextMenuProps {
  frame: WebFrame;
  x: number;
  y: number;
  onClose: () => void;
  onInteract: () => void;
  onComment: () => void;
  onReload: () => void;
  onToggleMobile: () => void;
  onToggleProxy: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

export const PageContextMenu: React.FC<PageContextMenuProps> = ({
  frame,
  x,
  y,
  onClose,
  onInteract,
  onComment,
  onReload,
  onToggleMobile,
  onToggleProxy,
  onDuplicate,
  onDelete,
}) => {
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
  const menuHeight = 310;
  const left = Math.min(x, window.innerWidth - menuWidth - 12);
  const top = Math.min(y, window.innerHeight - menuHeight - 12);

  return (
    <div
      style={{ left, top }}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed z-50 w-[230px] bg-[#252525] border border-white/15 rounded-xl shadow-2xl p-1.5 text-xs text-zinc-200 select-none"
    >
      <div className="px-2.5 py-1.5 text-[11px] font-semibold text-zinc-400 truncate border-b border-white/10 mb-1">
        {frame.title}
      </div>

      <MenuItem
        icon={<MousePointerClick className="w-3.5 h-3.5 text-blue-400" />}
        label="Interactuar con la web"
        shortcut="I"
        onClick={() => {
          onInteract();
          onClose();
        }}
      />
      <MenuItem
        icon={<MessageSquare className="w-3.5 h-3.5 text-blue-400" />}
        label="Agregar comentario aquí"
        shortcut="C"
        onClick={() => {
          onComment();
          onClose();
        }}
      />

      <div className="my-1 border-t border-white/10" />

      <MenuItem
        icon={<RotateCw className="w-3.5 h-3.5 text-zinc-400" />}
        label="Recargar página"
        onClick={() => {
          onReload();
          onClose();
        }}
      />
      <MenuItem
        icon={<Smartphone className="w-3.5 h-3.5 text-zinc-400" />}
        label={frame.hasMobile ? 'Ocultar vista Mobile' : 'Incluir vista Mobile'}
        onClick={() => {
          onToggleMobile();
          onClose();
        }}
      />
      <MenuItem
        icon={<Shield className="w-3.5 h-3.5 text-zinc-400" />}
        label={frame.useProxy ? 'Cambiar a modo Directo' : 'Cambiar a modo Proxy'}
        onClick={() => {
          onToggleProxy();
          onClose();
        }}
      />
      <MenuItem
        icon={<CopyPlus className="w-3.5 h-3.5 text-zinc-400" />}
        label="Duplicar página"
        onClick={() => {
          onDuplicate();
          onClose();
        }}
      />
      <MenuItem
        icon={<ExternalLink className="w-3.5 h-3.5 text-zinc-400" />}
        label="Abrir en nueva pestaña"
        onClick={() => {
          window.open(frame.url, '_blank', 'noopener,noreferrer');
          onClose();
        }}
      />

      <div className="my-1 border-t border-white/10" />

      <MenuItem
        icon={<Trash2 className="w-3.5 h-3.5 text-red-400" />}
        label="Borrar página"
        shortcut="Supr"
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
  onClick: () => void;
}

const MenuItem: React.FC<MenuItemProps> = ({
  icon,
  label,
  shortcut,
  danger,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
      danger
        ? 'text-red-400 hover:bg-red-500/15'
        : 'text-zinc-200 hover:bg-white/10'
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
