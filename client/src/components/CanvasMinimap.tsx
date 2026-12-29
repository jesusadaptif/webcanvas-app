import React, { useEffect, useState } from 'react';
import { Map as MapIcon, Minus } from 'lucide-react';
import type { WebFrame, WebFrameGroup } from '../types';
import { useI18n } from '../i18n';
import { readStorage, writeStorage } from '../utils/storage';

interface CanvasMinimapProps {
  frames: WebFrame[];
  groups?: WebFrameGroup[];
  selectedFrameIds: string[];
  pan: { x: number; y: number };
  zoom: number;
  viewportSize: { width: number; height: number };
  canvasTheme?: 'dark' | 'light';
  getFrameSpan: (f: WebFrame) => { w: number; h: number };
  onPanToWorld: (worldX: number, worldY: number) => void;
  onFocusFrame?: (frame: WebFrame) => void;
  onFocusGroup?: (group: WebFrameGroup, enter?: boolean) => void;
}

export const CanvasMinimap: React.FC<CanvasMinimapProps> = ({
  frames,
  groups = [],
  selectedFrameIds,
  pan,
  zoom,
  viewportSize,
  canvasTheme = 'dark',
  getFrameSpan,
  onPanToWorld,
  onFocusFrame,
  onFocusGroup,
}) => {
  const { t } = useI18n();
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    const saved = readStorage('webcanvas_minimap_collapsed');
    return saved === null ? true : saved === 'true';
  });

  const setMinimapCollapsed = (next: boolean) => {
    setCollapsed(next);
    writeStorage('webcanvas_minimap_collapsed', String(next));
  };

  useEffect(() => {
    if (collapsed) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMinimapCollapsed(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [collapsed]);

  if (frames.length === 0) return null;

  const isLight = canvasTheme === 'light';

  const mapW = 168;
  const mapH = 112;
  const pad = 160;
  const GROUP_PAD_X = 24;
  const GROUP_PAD_TOP = 60;
  const GROUP_PAD_BOTTOM = 24;
  const zoomPct = Math.round(zoom * 100);

  const viewWorldX = -pan.x / zoom;
  const viewWorldY = -pan.y / zoom;
  const viewWorldW = viewportSize.width / zoom;
  const viewWorldH = viewportSize.height / zoom;

  const minX = Math.min(...frames.map((f) => f.x), viewWorldX) - pad;
  const minY = Math.min(...frames.map((f) => f.y), viewWorldY) - pad;
  const maxX =
    Math.max(
      ...frames.map((f) => f.x + getFrameSpan(f).w),
      viewWorldX + viewWorldW,
    ) + pad;
  const maxY =
    Math.max(
      ...frames.map((f) => f.y + getFrameSpan(f).h),
      viewWorldY + viewWorldH,
    ) + pad;

  const worldW = Math.max(1, maxX - minX);
  const worldH = Math.max(1, maxY - minY);
  const scale = Math.min((mapW - 12) / worldW, (mapH - 12) / worldH);
  const offsetX = (mapW - worldW * scale) / 2;
  const offsetY = (mapH - worldH * scale) / 2;

  const toMapX = (wx: number) => offsetX + (wx - minX) * scale;
  const toMapY = (wy: number) => offsetY + (wy - minY) * scale;

  const handlePointer = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const el = e.currentTarget;
    const moveToClient = (clientX: number, clientY: number) => {
      const rect = el.getBoundingClientRect();
      const mx = clientX - rect.left;
      const my = clientY - rect.top;
      const wx = minX + (mx - offsetX) / scale;
      const wy = minY + (my - offsetY) / scale;
      onPanToWorld(wx, wy);
    };

    moveToClient(e.clientX, e.clientY);

    const onMove = (ev: PointerEvent) => moveToClient(ev.clientX, ev.clientY);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div className="hidden sm:block absolute bottom-5 left-5 z-30">
      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => setMinimapCollapsed(false)}
        title={t.showMap}
        aria-hidden={!collapsed}
        tabIndex={collapsed ? 0 : -1}
        className={`wc-floating-panel flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-all duration-200 ease-out origin-bottom-left ${
          collapsed
            ? 'opacity-100 scale-100 pointer-events-auto'
            : 'opacity-0 scale-90 pointer-events-none'
        } ${isLight ? 'text-slate-700 hover:bg-slate-50' : 'text-zinc-200 hover:bg-[#333]'}`}
      >
        <MapIcon className="w-3.5 h-3.5 text-blue-400" />
        <span>{t.map}</span>
      </button>

      <div
        aria-hidden={collapsed}
        style={{ width: mapW, height: mapH + 28 }}
        className={`wc-floating-panel absolute bottom-0 left-0 flex flex-col overflow-hidden select-none transition-all duration-200 ease-out origin-bottom-left ${
          collapsed
            ? 'opacity-0 scale-90 pointer-events-none'
            : 'opacity-100 scale-100 pointer-events-auto'
        }`}
      >
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setMinimapCollapsed(true)}
          title={`${t.hideMap} · ${zoomPct}%`}
          className={`h-7 px-2.5 flex items-center justify-between border-b shrink-0 cursor-pointer transition-colors ${
            isLight
              ? 'border-slate-200 bg-slate-100/80 hover:bg-slate-200/70 text-slate-600'
              : 'border-white/10 bg-black/25 hover:bg-white/[0.06] text-zinc-400'
          }`}
        >
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-medium ${
              isLight ? 'text-slate-700' : 'text-zinc-200'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5 text-blue-400" />
            <span>{t.map}</span>
          </span>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              setMinimapCollapsed(true);
            }}
            title={t.hideMap}
            className={`p-0.5 rounded cursor-pointer ${
              isLight
                ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/80'
                : 'text-zinc-400 hover:text-white hover:bg-white/10'
            }`}
          >
            <Minus className="w-3 h-3" />
          </button>
        </div>
        <div
          onPointerDown={handlePointer}
          title={t.mapDragHint}
          style={{ width: mapW, height: mapH }}
          className="group/map relative flex-1 cursor-crosshair overflow-hidden"
        >
      {/* Group boxes */}
      {groups.map((g) => {
        const members = frames.filter((f) => g.frameIds.includes(f.id));
        if (members.length < 2) return null;
        const gx1 = Math.min(...members.map((f) => f.x)) - GROUP_PAD_X;
        const gy1 = Math.min(...members.map((f) => f.y)) - GROUP_PAD_TOP;
        const gx2 = Math.max(...members.map((f) => f.x + getFrameSpan(f).w)) + GROUP_PAD_X;
        const gy2 = Math.max(...members.map((f) => f.y + getFrameSpan(f).h)) + GROUP_PAD_BOTTOM;
        const groupHex = g.color || '#60a5fa';
        return (
          <div
            key={g.id}
            title={g.name}
            onPointerDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => {
              e.stopPropagation();
              onFocusGroup?.(g, false);
            }}
            style={{
              left: toMapX(gx1),
              top: toMapY(gy1),
              width: Math.max(4, (gx2 - gx1) * scale),
              height: Math.max(4, (gy2 - gy1) * scale),
              borderColor: `${groupHex}88`,
              backgroundColor: `${groupHex}1a`,
            }}
            className="absolute rounded-sm border border-dashed pointer-events-auto cursor-pointer transition-opacity hover:opacity-100 opacity-90"
          />
        );
      })}

      {/* Frame boxes */}
      {frames.map((f) => {
        const span = getFrameSpan(f);
        const isSel = selectedFrameIds.includes(f.id);
        return (
          <div
            key={f.id}
            title={f.title}
            onPointerDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => {
              e.stopPropagation();
              onFocusFrame?.(f);
            }}
            style={{
              left: toMapX(f.x),
              top: toMapY(f.y),
              width: Math.max(4, span.w * scale),
              height: Math.max(3, span.h * scale),
            }}
            className={`absolute rounded-[2px] pointer-events-auto cursor-pointer transition-[transform,background-color,border-color] duration-150 hover:scale-[1.08] ${
              isSel
                ? 'bg-blue-500/80 border border-blue-200'
                : isLight
                  ? 'bg-slate-400/60 border border-slate-500/40 hover:bg-blue-400/60'
                  : 'bg-zinc-400/50 border border-white/20 hover:bg-blue-400/60'
            }`}
          />
        );
      })}

      {/* Current viewport rectangle */}
      <div
        style={{
          left: toMapX(viewWorldX),
          top: toMapY(viewWorldY),
          width: Math.max(8, viewWorldW * scale),
          height: Math.max(6, viewWorldH * scale),
        }}
        className="absolute rounded-[2px] border border-blue-400 bg-blue-500/15 transition-[border-color,background-color,box-shadow] duration-150 group-hover/map:border-blue-300 group-hover/map:bg-blue-500/25 group-hover/map:shadow-[0_0_8px_rgba(96,165,250,0.45)] pointer-events-none"
      />
        </div>
      </div>
    </div>
  );
};
