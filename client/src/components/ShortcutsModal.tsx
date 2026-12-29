import React from 'react';
import { Keyboard, X } from 'lucide-react';
import { useI18n } from '../i18n';
import { useModalBehavior } from '../hooks/useModalBehavior';

interface ShortcutsModalProps {
  onClose: () => void;
}

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ onClose }) => {
  const { lang, t } = useI18n();
  const { isClosing, requestClose } = useModalBehavior({ onClose });

  const items: Array<{ keys: string; desc: string }> = [
    { keys: 'V', desc: t.scSelect },
    { keys: lang === 'en' ? 'H / Space' : 'H / Espacio', desc: t.scHand },
    { keys: 'C', desc: t.scComment },
    { keys: 'Ctrl + Scroll', desc: t.scZoomWheel },
    { keys: 'Shift + 1', desc: t.scFitAll },
    { keys: 'Shift + 2', desc: t.scFitSelected },
    { keys: 'Shift + 0', desc: t.scResetZoom },
    { keys: lang === 'en' ? 'Shift + Click / Drag' : 'Shift + Clic / Arrastre', desc: t.scMultiSelect },
    { keys: 'Ctrl + G', desc: t.scGroup },
    { keys: 'Ctrl + Shift + G', desc: t.scUngroup },
    { keys: 'Ctrl + A', desc: t.scSelectAll },
    { keys: 'Ctrl + D', desc: t.scDuplicate },
    { keys: '[ / ]', desc: t.scNavComments },
    { keys: 'Ctrl + Z / Ctrl + Y', desc: t.scUndoRedo },
    { keys: lang === 'en' ? 'Del / Escape' : 'Supr / Escape', desc: t.scDeleteEsc },
    { keys: 'Ctrl + K', desc: t.scQuickSearch },
    { keys: 'Ctrl + \\', desc: t.scToggleComments },
    { keys: '?', desc: t.scHelp },
  ];

  return (
    <div
      className={`wc-modal-backdrop ${isClosing ? 'wc-backdrop-out' : 'wc-backdrop-in'}`}
      onClick={requestClose}
    >
      <div
        className={`wc-modal-card max-w-md p-5 ${isClosing ? 'wc-modal-out' : 'wc-modal-in'}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-blue-400" />
            <h3 className="wc-panel-title">{t.shortcutsTitle}</h3>
          </div>
          <button
            type="button"
            onClick={requestClose}
            className="wc-btn-icon"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="wc-scrollbar-thin space-y-1.5 max-h-[65vh] overflow-y-auto pr-1">
          {items.map((item) => (
            <div
              key={item.keys}
              className="flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-lg bg-black/25 border border-white/5 text-xs"
            >
              <span className="text-zinc-300">{item.desc}</span>
              <kbd className="px-2 py-0.5 rounded bg-white/10 border border-white/10 font-mono text-[11px] text-blue-300 shrink-0">
                {item.keys}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
