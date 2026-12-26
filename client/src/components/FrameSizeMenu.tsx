import React, { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { ViewportPreset } from '../types';
import { useI18n } from '../i18n';

export interface FrameSizeOption {
  label: string;
  preset?: Exclude<ViewportPreset, 'custom'>;
  width: number;
  height: number;
}

interface FrameSizeMenuProps {
  width: number;
  height: number;
  options: FrameSizeOption[];
  open: boolean;
  align?: 'left' | 'right';
  accent?: 'blue' | 'emerald';
  title: string;
  onToggle: () => void;
  onSelect: (option: FrameSizeOption) => void;
}

/**
 * Shared quick viewport size selector used by both Desktop and Mobile frame bars,
 * with manual W x H pixel inputs.
 */
export const FrameSizeMenu: React.FC<FrameSizeMenuProps> = ({
  width,
  height,
  options,
  open,
  align = 'right',
  accent = 'blue',
  title,
  onToggle,
  onSelect,
}) => {
  const { lang } = useI18n();
  const es = lang !== 'en';
  const [customW, setCustomW] = useState(String(width));
  const [customH, setCustomH] = useState(String(height));

  useEffect(() => {
    if (open) {
      setCustomW(String(width));
      setCustomH(String(height));
    }
  }, [open, width, height]);

  const applyCustomSize = (e?: React.FormEvent) => {
    e?.preventDefault();
    const nw = Math.max(200, Math.min(4000, Math.round(Number(customW) || width)));
    const nh = Math.max(200, Math.min(8000, Math.round(Number(customH) || height)));
    onSelect({ label: 'Custom', width: nw, height: nh });
  };

  const activeClass =
    accent === 'emerald'
      ? 'bg-emerald-600/20 text-emerald-300 font-medium'
      : 'bg-blue-600/20 text-blue-300 font-medium';

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={onToggle}
        title={title}
        className="flex items-center gap-1 px-2 py-1 rounded-md bg-black/30 hover:bg-white/10 border border-white/10 text-xs font-mono text-zinc-300 hover:text-white cursor-pointer"
      >
        <span>
          {width}×{height}
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
      </button>
      {open && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className={`wc-popover-in absolute ${
            align === 'left' ? 'left-0 w-48' : 'right-0 w-52'
          } top-7 bg-[#252525] border border-white/15 rounded-xl shadow-2xl p-1.5 z-40`}
        >
          {options.map((opt) => {
            const isCurrent = width === opt.width && height === opt.height;
            return (
              <button
                key={`${opt.label}-${opt.width}`}
                type="button"
                onClick={() => onSelect(opt)}
                className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-[11px] cursor-pointer ${
                  isCurrent
                    ? activeClass
                    : 'text-zinc-200 hover:bg-white/10'
                }`}
              >
                <span>{opt.label}</span>
                <span className="font-mono text-zinc-400">
                  {opt.width}×{opt.height}
                </span>
              </button>
            );
          })}

          <form
            onSubmit={applyCustomSize}
            className="mt-1.5 pt-1.5 border-t border-white/10 space-y-1.5 px-1"
          >
            <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              {es ? 'Tamaño manual (px)' : 'Custom size (px)'}
            </div>
            <div className="flex items-center gap-1">
              <label className="flex-1 min-w-0">
                <span className="sr-only">Width</span>
                <input
                  type="number"
                  min={200}
                  max={4000}
                  value={customW}
                  onChange={(e) => setCustomW(e.target.value)}
                  placeholder="W"
                  className="w-full bg-black/40 border border-white/10 rounded-md px-1.5 py-1 text-[11px] font-mono text-white focus:outline-none focus:border-blue-500"
                />
              </label>
              <span className="text-[10px] text-zinc-500">×</span>
              <label className="flex-1 min-w-0">
                <span className="sr-only">Height</span>
                <input
                  type="number"
                  min={200}
                  max={8000}
                  value={customH}
                  onChange={(e) => setCustomH(e.target.value)}
                  placeholder="H"
                  className="w-full bg-black/40 border border-white/10 rounded-md px-1.5 py-1 text-[11px] font-mono text-white focus:outline-none focus:border-blue-500"
                />
              </label>
            </div>
            <button
              type="submit"
              className="w-full py-1 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold cursor-pointer transition-colors"
            >
              {es ? 'Aplicar' : 'Apply'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
