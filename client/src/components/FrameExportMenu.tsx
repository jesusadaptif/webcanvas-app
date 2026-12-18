import React from 'react';
import { Camera } from 'lucide-react';

interface FrameExportMenuProps {
  viewport: 'main' | 'mobile';
  open: boolean;
  exporting: boolean;
  disabled: boolean;
  onToggle: () => void;
  onExport: (fullPage: boolean) => void;
}

/**
 * Shared PNG export trigger and dropdown menu used by both Desktop and Mobile frame bars.
 */
export const FrameExportMenu: React.FC<FrameExportMenuProps> = ({
  viewport,
  open,
  exporting,
  disabled,
  onToggle,
  onExport,
}) => {
  const isMobile = viewport === 'mobile';
  return (
    <div
      className="relative shrink-0"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        title={
          isMobile
            ? 'Exportar vista Mobile como PNG'
            : 'Exportar vista Desktop como PNG'
        }
        disabled={disabled}
        onClick={onToggle}
        className={`wc-btn-icon ${exporting ? 'opacity-50 animate-pulse' : ''}`}
      >
        <Camera className={isMobile ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
      </button>
      {open && (
        <div className="absolute right-0 top-7 w-44 bg-[#252525] border border-white/15 rounded-lg shadow-2xl p-1 z-40">
          <button
            type="button"
            onClick={() => onExport(false)}
            className="w-full text-left px-2.5 py-1.5 rounded text-[11px] text-zinc-200 hover:bg-white/10 cursor-pointer"
          >
            Vista actual (PNG)
          </button>
          <button
            type="button"
            onClick={() => onExport(true)}
            className={`w-full text-left px-2.5 py-1.5 rounded text-[11px] cursor-pointer font-medium ${
              isMobile
                ? 'text-emerald-300 hover:bg-emerald-500/15'
                : 'text-blue-300 hover:bg-blue-500/15'
            }`}
          >
            Página completa (PNG)
          </button>
        </div>
      )}
    </div>
  );
};
