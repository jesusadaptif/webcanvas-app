import React from 'react';
import { ChevronDown } from 'lucide-react';
import type { ViewportPreset } from '../types';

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
 * Shared quick viewport size selector used by both Desktop and Mobile frame bars.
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
          className={`absolute ${
            align === 'left' ? 'left-0 w-40' : 'right-0 w-44'
          } top-7 bg-[#252525] border border-white/15 rounded-lg shadow-2xl p-1 z-40`}
        >
          {options.map((opt) => {
            const isCurrent = width === opt.width && height === opt.height;
            return (
              <button
                key={`${opt.label}-${opt.width}`}
                type="button"
                onClick={() => onSelect(opt)}
                className={`w-full flex items-center justify-between px-2 py-1.5 rounded text-[11px] cursor-pointer ${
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
        </div>
      )}
    </div>
  );
};
