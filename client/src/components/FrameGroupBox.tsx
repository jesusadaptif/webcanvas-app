import React, { useEffect, useRef, useState } from 'react';
import { Layers } from 'lucide-react';
import { GROUP_COLORS, type WebFrame, type WebFrameGroup } from '../types';
import { useI18n } from '../i18n';

interface FrameGroupBoxProps {
  group: WebFrameGroup;
  members: WebFrame[];
  isSelected?: boolean;
  isEntered?: boolean;
  isHovered?: boolean;
  isPreSelected?: boolean;
  isDropTarget?: boolean;
  isReceiving?: boolean;
  isExiting?: boolean;
  isDraggingGroup?: boolean;
  isResizingGroup?: boolean;
  isDetaching?: boolean;
  detachingFrameId?: string | null;
  elasticBox?: { left: number; top: number; width: number; height: number } | null;
  openCommentsCount?: number;
  resolvedCommentsCount?: number;
  getFrameSpan: (f: WebFrame) => { w: number; h: number };
  onPointerDownHeader: (group: WebFrameGroup, e: React.PointerEvent) => void;
  onDoubleClickGroup?: (groupId: string) => void;
  onHoverGroup?: (groupId: string | null) => void;
  onContextMenuGroup: (groupId: string, x: number, y: number) => void;
  onRenameGroup: (groupId: string, name: string) => void;
  onCommitRenameGroup: (groupId: string) => void;
  onSetGroupColor?: (groupId: string, color: string) => void;
  onUngroup: (groupId: string) => void;
}

/**
 * Full group container UI used to group any combination of pages and viewports.
 */
export const FrameGroupBox: React.FC<FrameGroupBoxProps> = React.memo(({
  group,
  members,
  isSelected = false,
  isEntered = false,
  isHovered: isHoveredProp,
  isPreSelected = false,
  isDropTarget = false,
  isReceiving = false,
  isExiting = false,
  isDraggingGroup = false,
  isResizingGroup = false,
  isDetaching = false,
  detachingFrameId = null,
  elasticBox = null,
  openCommentsCount = 0,
  resolvedCommentsCount = 0,
  getFrameSpan,
  onPointerDownHeader,
  onDoubleClickGroup,
  onHoverGroup,
  onContextMenuGroup,
  onRenameGroup,
  onCommitRenameGroup,
  onSetGroupColor,
  onUngroup,
}) => {
  const { t } = useI18n();
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [localHovered, setLocalHovered] = useState(false);
  const isHovered = isHoveredProp !== undefined ? isHoveredProp : localHovered;
  const colorPickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showColorPicker) return;
    const onPointerDown = (e: PointerEvent) => {
      if (colorPickerRef.current && !colorPickerRef.current.contains(e.target as Node)) {
        setShowColorPicker(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowColorPicker(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [showColorPicker]);
  if (!isExiting && members.length < 2) return null;
  if (members.length === 0) return null;

  const groupHex = group.color || GROUP_COLORS[0].hex;

  // Step 4 (detached): visually shrink box around remaining members while dragged page pops out
  const visibleMembers =
    isDetaching && detachingFrameId
      ? members.filter((f) => f.id !== detachingFrameId)
      : members;
  const activeMembers = visibleMembers.length > 0 ? visibleMembers : members;

  const minX = Math.min(...activeMembers.map((f) => f.x));
  const minY = Math.min(...activeMembers.map((f) => f.y));
  const maxX = Math.max(...activeMembers.map((f) => f.x + getFrameSpan(f).w));
  const maxY = Math.max(...activeMembers.map((f) => f.y + getFrameSpan(f).h));
  const padX = 40;
  const padTop = 78;
  const padBottom = 40;

  const boxLeft = elasticBox && !isDetaching ? elasticBox.left : minX - padX;
  const boxTop = elasticBox && !isDetaching ? elasticBox.top : minY - padTop;
  const boxWidth = elasticBox && !isDetaching ? elasticBox.width : maxX - minX + padX * 2;
  const boxHeight = elasticBox && !isDetaching ? elasticBox.height : maxY - minY + padTop + padBottom;

  const totalComments = openCommentsCount + resolvedCommentsCount;
  const resolvedPct =
    totalComments > 0 ? Math.round((resolvedCommentsCount / totalComments) * 100) : 0;

  return (
    <div
      data-group-box={group.id}
      onPointerDown={(e) => onPointerDownHeader(group, e)}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onDoubleClickGroup?.(group.id);
      }}
      onMouseEnter={() => {
        setLocalHovered(true);
        onHoverGroup?.(group.id);
      }}
      onMouseLeave={() => {
        setLocalHovered(false);
        onHoverGroup?.(null);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onContextMenuGroup(group.id, e.clientX, e.clientY);
      }}
      style={{
        left: boxLeft,
        top: boxTop,
        width: boxWidth,
        height: boxHeight,
        borderColor: isPreSelected || isDropTarget || isReceiving
          ? '#60a5fa'
          : isEntered || isSelected
            ? groupHex
            : isHovered
              ? groupHex
              : `${groupHex}66`,
        backgroundColor: isPreSelected || isDropTarget || isReceiving
          ? 'rgba(96, 165, 250, 0.12)'
          : isEntered
            ? `${groupHex}33`
            : isSelected
              ? `${groupHex}14`
              : isHovered
                ? `${groupHex}10`
                : `${groupHex}08`,
        boxShadow: isPreSelected || isDropTarget
          ? '0 0 0 3px rgba(96, 165, 250, 0.35)'
          : isEntered
            ? `0 0 0 3px ${groupHex}80, 0 0 30px 4px ${groupHex}59, inset 0 0 44px 8px ${groupHex}33, inset 0 0 14px 2px ${groupHex}44`
            : isSelected
              ? `0 0 0 2px ${groupHex}55, 0 18px 40px -12px rgba(0,0,0,0.45)`
              : isHovered
                ? `0 0 0 2px ${groupHex}33`
                : undefined,
      }}
      className={`absolute z-0 rounded-2xl border-2 ${
        isExiting ? 'wc-group-exit' : isReceiving ? 'wc-group-receive' : ''
      } ${
        isDraggingGroup || isResizingGroup
          ? `${isDraggingGroup ? 'opacity-70 ' : ''}transition-[border-color,background-color,box-shadow,opacity] duration-150`
          : 'transition-[border-color,background-color,box-shadow,opacity] duration-150 ease-out'
      } ${
        isDetaching
          ? 'opacity-45 border-dashed'
          : isSelected || isPreSelected || isDropTarget || isReceiving
            ? 'border-solid'
            : 'border-dashed hover:border-blue-400/80'
      }`}
    >
      <div
        style={{ borderBottomColor: `${groupHex}44` }}
        className="flex items-center justify-between gap-2 px-3 py-1.5 border-b bg-[#252525]/90 rounded-t-2xl"
      >
        <div
          className="flex items-center gap-2 min-w-0"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {onSetGroupColor ? (
            <div ref={colorPickerRef} className="relative flex items-center">
              <button
                type="button"
                onClick={() => setShowColorPicker((v) => !v)}
                title={t.changeGroupColor}
                className="flex items-center gap-1 p-1 rounded-md hover:bg-white/10 cursor-pointer"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full border border-white/30 shrink-0"
                  style={{ backgroundColor: groupHex }}
                />
                <Layers className="w-3.5 h-3.5 shrink-0" style={{ color: groupHex }} />
              </button>
              {showColorPicker && (
                <div className="wc-popover-in absolute left-0 top-full mt-1.5 z-40 flex items-center gap-1.5 px-2 py-1.5 rounded-xl bg-[#1f1f24] border border-white/15 shadow-2xl">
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
            {members.length} {t.pagesCount}
          </span>
          {totalComments > 0 && (
            <div
              className="flex items-center gap-1.5 px-1.5 py-0.5 rounded bg-black/30 border border-white/10 shrink-0"
              title={`${resolvedCommentsCount}/${totalComments}`}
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
          title={t.ungroupTooltip}
          className="px-2 py-0.5 rounded-md bg-white/10 hover:bg-red-500/20 text-zinc-200 hover:text-red-300 text-[11px] font-medium cursor-pointer shrink-0"
        >
          {t.ungroup}
        </button>
      </div>
    </div>
  );
});
