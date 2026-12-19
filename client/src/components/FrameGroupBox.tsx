import React, { useState } from 'react';
import { Layers } from 'lucide-react';
import { GROUP_COLORS, type WebFrame, type WebFrameGroup } from '../types';

interface FrameGroupBoxProps {
  group: WebFrameGroup;
  members: WebFrame[];
  isSelected?: boolean;
  isPreSelected?: boolean;
  isDropTarget?: boolean;
  openCommentsCount?: number;
  resolvedCommentsCount?: number;
  getFrameSpan: (f: WebFrame) => { w: number; h: number };
  onPointerDownHeader: (group: WebFrameGroup, e: React.PointerEvent) => void;
  onContextMenuGroup: (groupId: string, x: number, y: number) => void;
  onRenameGroup: (groupId: string, name: string) => void;
  onCommitRenameGroup: (groupId: string) => void;
  onSetGroupColor?: (groupId: string, color: string) => void;
  onUngroup: (groupId: string) => void;
}

export const FrameGroupBox: React.FC<FrameGroupBoxProps> = React.memo(({
  group,
  members,
  isSelected = false,
  isPreSelected = false,
  isDropTarget = false,
  openCommentsCount = 0,
  resolvedCommentsCount = 0,
  getFrameSpan,
  onPointerDownHeader,
  onContextMenuGroup,
  onRenameGroup,
  onCommitRenameGroup,
  onSetGroupColor,
  onUngroup,
}) => {
  const [showColorPicker, setShowColorPicker] = useState(false);
  if (members.length < 2) return null;

  const groupHex = group.color || GROUP_COLORS[0].hex;

  const minX = Math.min(...members.map((f) => f.x));
  const minY = Math.min(...members.map((f) => f.y));
  const maxX = Math.max(...members.map((f) => f.x + getFrameSpan(f).w));
  const maxY = Math.max(...members.map((f) => f.y + getFrameSpan(f).h));
  const padX = 40;
  const padTop = 78;
  const padBottom = 40;

  const totalComments = openCommentsCount + resolvedCommentsCount;
  const resolvedPct =
    totalComments > 0 ? Math.round((resolvedCommentsCount / totalComments) * 100) : 0;

  return (
    <div
      onPointerDown={(e) => onPointerDownHeader(group, e)}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onContextMenuGroup(group.id, e.clientX, e.clientY);
      }}
      style={{
        left: minX - padX,
        top: minY - padTop,
        width: maxX - minX + padX * 2,
        height: maxY - minY + padTop + padBottom,
        borderColor: isPreSelected || isDropTarget
          ? '#60a5fa'
          : isSelected
            ? groupHex
            : `${groupHex}66`,
        backgroundColor: isPreSelected || isDropTarget
          ? 'rgba(96, 165, 250, 0.08)'
          : isSelected
            ? `${groupHex}12`
            : `${groupHex}08`,
        boxShadow: isPreSelected || isDropTarget
          ? '0 0 0 3px rgba(96, 165, 250, 0.35)'
          : isSelected
            ? `0 0 0 2px ${groupHex}55, 0 18px 40px -12px rgba(0,0,0,0.45)`
            : undefined,
      }}
      className={`absolute z-0 rounded-2xl border-2 cursor-move transition-[border-color,background-color,box-shadow] duration-150 ${
        isSelected || isPreSelected || isDropTarget
          ? 'border-solid'
          : 'border-dashed hover:border-blue-400/80'
      }`}
    >
      <div
        style={{ borderBottomColor: `${groupHex}44` }}
        className="flex items-center justify-between gap-2 px-3 py-1.5 border-b bg-[#252525]/90 rounded-t-2xl cursor-move"
      >
        <div
          className="flex items-center gap-2 min-w-0"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {onSetGroupColor ? (
            <div className="relative flex items-center">
              <button
                type="button"
                onClick={() => setShowColorPicker((v) => !v)}
                title="Cambiar color del grupo"
                className="flex items-center gap-1 p-1 rounded-md hover:bg-white/10 cursor-pointer"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full border border-white/30 shrink-0"
                  style={{ backgroundColor: groupHex }}
                />
                <Layers className="w-3.5 h-3.5 shrink-0" style={{ color: groupHex }} />
              </button>
              {showColorPicker && (
                <div className="absolute left-0 top-full mt-1.5 z-40 flex items-center gap-1.5 px-2 py-1.5 rounded-xl bg-[#1f1f24] border border-white/15 shadow-2xl">
                  {GROUP_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      title={c.label}
                      onClick={() => {
                        onSetGroupColor(group.id, c.hex);
                        setShowColorPicker(false);
                      }}
                      className={`w-4 h-4 rounded-full border transition-transform hover:scale-110 cursor-pointer ${
                        groupHex === c.hex ? 'border-white scale-110 ring-1 ring-white/50' : 'border-white/25'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                </div>
              )}
            </div>
          ) : (
            <Layers className="w-3.5 h-3.5 shrink-0" style={{ color: groupHex }} />
          )}
          <input
            type="text"
            value={group.name}
            onChange={(e) => onRenameGroup(group.id, e.target.value)}
            onBlur={() => onCommitRenameGroup(group.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                (e.target as HTMLInputElement).blur();
              }
            }}
            className="bg-transparent hover:bg-white/5 focus:bg-black/40 border border-transparent focus:border-blue-500 rounded px-1.5 py-0.5 text-xs font-semibold text-white focus:outline-none w-36"
          />
          <span className="text-[11px] text-zinc-400 shrink-0">
            {members.length} páginas
          </span>
          {totalComments > 0 && (
            <div
              className="flex items-center gap-1.5 px-1.5 py-0.5 rounded bg-black/30 border border-white/10 shrink-0"
              title={`${resolvedCommentsCount} resueltos de ${totalComments} comentarios`}
            >
              <div className="w-12 h-1.5 rounded-full bg-zinc-700 overflow-hidden">
                <div
                  className="h-full bg-emerald-400 transition-all duration-300"
                  style={{ width: `${resolvedPct}%` }}
                />
              </div>
              <span className="text-[10px] font-mono text-zinc-300">
                {resolvedCommentsCount}/{totalComments}
              </span>
            </div>
          )}
        </div>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => onUngroup(group.id)}
          title="Desagrupar y devolver páginas a su estado original"
          className="px-2 py-0.5 rounded-md bg-white/10 hover:bg-red-500/20 text-zinc-200 hover:text-red-300 text-[11px] font-medium cursor-pointer shrink-0"
        >
          Desagrupar
        </button>
      </div>
    </div>
  );
});
