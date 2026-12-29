import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Link2, Share2 } from 'lucide-react';
import { useI18n } from '../i18n';
import { useDelayedClose } from '../hooks/useDelayedClose';

export interface ShareSelectionTarget {
  label: string;
  query: string; // e.g. "?frame=abc123" or "?group=grp-xyz"
}

interface ShareMenuProps {
  projectName?: string;
  copied?: boolean;
  selectionTarget?: ShareSelectionTarget | null;
  onCopyLink: (url?: string) => void;
  buttonClassName?: string;
  align?: 'right' | 'left';
}

/**
 * Clean floating Share popover rendered in a portal so it is never clipped
 * by parent overflow-hidden sidebars or headers.
 */
export const ShareMenu: React.FC<ShareMenuProps> = ({
  copied = false,
  selectionTarget = null,
  onCopyLink,
  buttonClassName = 'wc-btn-secondary whitespace-nowrap shrink-0',
  align = 'right',
}) => {
  const { lang, t } = useI18n();
  const es = lang !== 'en';
  const [open, setOpen] = useState(false);
  const { isClosing, triggerClose } = useDelayedClose(130);
  const [linkToSelection, setLinkToSelection] = useState(false);

  const closePopover = () => triggerClose(() => setOpen(false));
  const [localCopied, setLocalCopied] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const POPOVER_W = 288;

  const updateCoords = () => {
    const btn = triggerRef.current;
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    const rawLeft = align === 'right' ? r.right - POPOVER_W : r.left;
    const left = Math.max(8, Math.min(window.innerWidth - POPOVER_W - 8, rawLeft));
    const top = Math.min(window.innerHeight - 140, r.bottom + 8);
    setCoords({ top, left });
  };

  useEffect(() => {
    if (open) {
      updateCoords();
      setLinkToSelection(Boolean(selectionTarget));
    }
  }, [open, selectionTarget]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      closePopover();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePopover();
    };
    const onResize = () => updateCoords();
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  const baseUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : '';
  const shareUrl =
    linkToSelection && selectionTarget ? `${baseUrl}${selectionTarget.query}` : baseUrl;
  const isCopied = copied || localCopied;

  const handleCopy = () => {
    if (shareUrl && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(shareUrl).catch(() => {});
    }
    onCopyLink(shareUrl);
    setLocalCopied(true);
    window.setTimeout(() => setLocalCopied(false), 1800);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => (open ? closePopover() : setOpen(true))}
        className={buttonClassName}
      >
        {isCopied ? (
          <>
            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>{t.copied}</span>
          </>
        ) : (
          <>
            <Share2 className="w-3.5 h-3.5 shrink-0" />
            <span>{t.share}</span>
          </>
        )}
      </button>

      {open &&
        createPortal(
          <div
            ref={popoverRef}
            style={{ top: coords.top, left: coords.left, width: POPOVER_W }}
            onPointerDown={(e) => e.stopPropagation()}
            className={`${isClosing ? 'wc-popover-out' : 'wc-popover-in'} wc-floating-panel fixed p-2 z-[9990] text-xs text-zinc-200`}
          >
            <div className="px-1 pb-1.5 mb-2 text-[11px] font-semibold text-zinc-400 border-b border-white/10">
              {es ? 'Compartir enlace' : 'Share link'}
            </div>

            <div className="flex items-center gap-1.5 p-1 rounded-lg bg-black/25 border border-white/10">
              <Link2 className="w-3.5 h-3.5 text-zinc-400 shrink-0 ml-1" />
              <span className="text-[11px] font-mono text-zinc-300 truncate flex-1">
                {shareUrl}
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className={`px-2.5 py-1 rounded-[4px] text-[11px] font-semibold shrink-0 transition-colors cursor-pointer ${
                  isCopied
                    ? 'wc-copy-flash bg-emerald-600 text-white'
                    : 'bg-blue-600 hover:bg-blue-500 text-white'
                }`}
              >
                {isCopied ? (
                  <span className="inline-flex items-center gap-1">
                    <Check className="w-3 h-3" />
                    {t.copied}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <Copy className="w-3 h-3" />
                    {es ? 'Copiar' : 'Copy'}
                  </span>
                )}
              </button>
            </div>

            {selectionTarget && (
              <label className="mt-2 px-1 flex items-center gap-2 text-[11px] text-zinc-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={linkToSelection}
                  onChange={(e) => setLinkToSelection(e.target.checked)}
                  className="accent-blue-500 shrink-0"
                />
                <span className="truncate">
                  {es
                    ? `Enlazar a: ${selectionTarget.label}`
                    : `Link to: ${selectionTarget.label}`}
                </span>
              </label>
            )}
          </div>,
          document.body,
        )}
    </>
  );
};
