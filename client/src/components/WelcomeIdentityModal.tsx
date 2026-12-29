import React, { useState } from 'react';
import { UserCheck, X } from 'lucide-react';
import { useModalBehavior } from '../hooks/useModalBehavior';
import { useI18n } from '../i18n';

const PROFILE_COLORS = [
  '#3b82f6',
  '#ec4899',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#06b6d4',
  '#ef4444',
];

interface WelcomeIdentityModalProps {
  initialName: string;
  initialColor: string;
  isFirstTime?: boolean;
  onSave: (name: string, color: string) => void;
  onClose?: () => void;
}

export const WelcomeIdentityModal: React.FC<WelcomeIdentityModalProps> = ({
  initialName,
  initialColor,
  isFirstTime = false,
  onSave,
  onClose,
}) => {
  const { t } = useI18n();
  const { isClosing, requestClose } = useModalBehavior({
    onClose: isFirstTime ? undefined : onClose,
    closeOnEscape: !isFirstTime,
  });
  const [name, setName] = useState(
    isFirstTime && initialName.startsWith('Invitado ') ? '' : initialName,
  );
  const [color, setColor] = useState(initialColor);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalName = name.trim() || initialName;
    onSave(finalName, color);
  };

  return (
    <div
      className={`wc-modal-backdrop ${isClosing ? 'wc-backdrop-out' : 'wc-backdrop-in'}`}
      onClick={() => !isFirstTime && requestClose()}
    >
      <div
        className={`wc-modal-card max-w-sm p-5 ${isClosing ? 'wc-modal-out' : 'wc-modal-in'}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div
              className="w-7 h-7 rounded-lg flex items-center justify-center text-white"
              style={{ backgroundColor: color }}
            >
              <UserCheck className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-semibold text-white">
              {isFirstTime ? t.wiFirstTitle : t.wiEditTitle}
            </h3>
          </div>
          {!isFirstTime && onClose && (
            <button
              type="button"
              onClick={requestClose}
              className="wc-btn-icon"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <p className="text-xs text-zinc-400 mb-4">
          {t.wiDesc}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              {t.wiNameLabel}
            </label>
            <input
              type="text"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.wiNamePlaceholder}
              className="w-full bg-black/40 border border-white/15 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-2">
              {t.wiColorLabel}
            </label>
            <div className="flex items-center gap-2">
              {PROFILE_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`w-7 h-7 rounded-full transition-transform cursor-pointer ${
                    color === c ? 'scale-110 ring-2 ring-white' : 'opacity-75 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            {!isFirstTime && onClose && (
              <button
                type="button"
                onClick={requestClose}
                className="wc-btn-secondary"
              >
                {t.cancel}
              </button>
            )}
            <button
              type="submit"
              className="wc-btn-primary"
            >
              {isFirstTime ? t.wiEnterBtn : t.wiSaveBtn}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
