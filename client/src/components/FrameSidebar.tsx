import React from 'react';
import {
  CopyPlus,
  Globe,
  Layers,
  Monitor,
  Plus,
  Smartphone,
  Tablet,
  Trash2,
} from 'lucide-react';
import type { CommentThread, ViewportPreset, WebFrame } from '../types';

interface FrameSidebarProps {
  frames: WebFrame[];
  comments: CommentThread[];
  selectedFrameId: string | null;
  onFocusFrame: (frame: WebFrame) => void;
  onContextMenuFrame: (e: React.MouseEvent, frameId: string) => void;
  onDuplicateFrame: (frame: WebFrame, targetPreset: Exclude<ViewportPreset, 'custom'>) => void;
  onDeleteFrame: (frameId: string) => void;
  onOpenAddModal: () => void;
}

export const FrameSidebar: React.FC<FrameSidebarProps> = ({
  frames,
  comments,
  selectedFrameId,
  onFocusFrame,
  onContextMenuFrame,
  onDuplicateFrame,
  onDeleteFrame,
  onOpenAddModal,
}) => {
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

  return (
    <aside className="w-60 bg-[#252525] border-r border-white/10 flex flex-col h-full shrink-0 z-20 hidden lg:flex">
      <div className="px-3.5 py-3 border-b border-white/10 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-blue-400" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-200">
            Pages
          </h2>
          <span className="text-[11px] text-zinc-500">{frames.length}</span>
        </div>
        <button
          type="button"
          onClick={onOpenAddModal}
          title="Agregar nueva page web"
          className="p-1 rounded-md hover:bg-white/10 text-zinc-300 hover:text-white cursor-pointer"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {frames.length === 0 ? (
          <p className="text-xs text-zinc-500 text-center py-8 px-3">
            No hay pages en este proyecto.
          </p>
        ) : (
          frames.map((frame) => {
            const isSelected = selectedFrameId === frame.id;
            const openCommentsCount = comments.filter(
              (c) => c.frameId === frame.id && !c.resolved,
            ).length;
            const altPreset = getAlternatePreset(frame.preset);

            return (
              <div
                key={frame.id}
                onClick={() => onFocusFrame(frame)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onContextMenuFrame(e, frame.id);
                }}
                className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg cursor-pointer transition-colors border ${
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
          })
        )}
      </div>
    </aside>
  );
};
