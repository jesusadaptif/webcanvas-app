import React, { useState } from 'react';
import { Monitor, Smartphone, Tablet, X } from 'lucide-react';
import { VIEWPORT_PRESETS, type ViewportPreset } from '../types';
import { useI18n } from '../i18n';
import { useModalBehavior } from '../hooks/useModalBehavior';

interface AddFrameModalProps {
  onClose: () => void;
  onAdd: (data: {
    title: string;
    url: string;
    presets: Array<Exclude<ViewportPreset, 'custom'>>;
    useProxy: boolean;
  }) => void;
}

export const AddFrameModal: React.FC<AddFrameModalProps> = ({ onClose, onAdd }) => {
  const { t } = useI18n();
  const { isClosing, requestClose } = useModalBehavior({ onClose });
  const [url, setUrl] = useState('https://example.com');
  const [title, setTitle] = useState('');
  const [selectedPresets, setSelectedPresets] = useState<
    Record<Exclude<ViewportPreset, 'custom'>, boolean>
  >({
    desktop: true,
    tablet: false,
    mobile: false,
  });
  const [checkingProxy, setCheckingProxy] = useState(false);

  const togglePreset = (key: Exclude<ViewportPreset, 'custom'>) => {
    setSelectedPresets((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      // Prevent leaving all checkboxes unchecked
      if (!next.desktop && !next.tablet && !next.mobile) {
        return prev;
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (checkingProxy) return;
    let normalized = url.trim();
    if (!normalized) return;
    if (!/^https?:\/\//i.test(normalized)) {
      normalized = `https://${normalized}`;
    }
    let derivedTitle = title.trim();
    if (!derivedTitle) {
      try {
        derivedTitle = new URL(normalized).hostname;
      } catch {
        derivedTitle = 'Web Frame';
      }
    }

    const presets = (['desktop', 'tablet', 'mobile'] as const).filter(
      (k) => selectedPresets[k],
    );
    if (presets.length === 0) return;

    setCheckingProxy(true);
    let detectedUseProxy = true;
    try {
      const res = await fetch(
        `/api/proxy?check=1&url=${encodeURIComponent(normalized)}`,
      );
      if (res.ok) {
        const json = (await res.json()) as { needsProxy?: boolean };
        if (typeof json.needsProxy === 'boolean') {
          detectedUseProxy = json.needsProxy;
        }
      }
    } catch {
      detectedUseProxy = true;
    } finally {
      setCheckingProxy(false);
    }

    onAdd({
      title: derivedTitle,
      url: normalized,
      presets,
      useProxy: detectedUseProxy,
    });
  };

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
          <h3 className="wc-panel-title">{t.addWebTitle}</h3>
          <button
            type="button"
            onClick={requestClose}
            className="wc-btn-icon"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              {t.urlLabel}
            </label>
            <input
              type="text"
              autoFocus
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://tusitio.com"
              className="w-full bg-black/40 border border-white/15 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              {t.pageNameLabel}
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej: Home — Producción"
              className="w-full bg-black/40 border border-white/15 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              {t.viewsToCreate}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['desktop', 'tablet', 'mobile'] as const).map((key) => {
                const Icon =
                  key === 'desktop' ? Monitor : key === 'tablet' ? Tablet : Smartphone;
                const checked = selectedPresets[key];
                return (
                  <label
                    key={key}
                    className={`relative flex flex-col items-center gap-1 p-2.5 rounded-xl border text-xs transition-colors cursor-pointer select-none ${
                      checked
                        ? 'bg-blue-500/15 border-blue-500 text-blue-300'
                        : 'bg-black/25 border-white/10 text-zinc-400 hover:text-white'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePreset(key)}
                      className="absolute top-2 right-2 rounded border-white/25 bg-black/40 text-blue-500 accent-blue-500 cursor-pointer"
                    />
                    <Icon className="w-4 h-4 mt-1" />
                    <span className="capitalize font-medium">{key}</span>
                    <span className="text-[10px] opacity-75">
                      {VIEWPORT_PRESETS[key].width}×{VIEWPORT_PRESETS[key].height}
                    </span>
                  </label>
                );
              })}
            </div>
            <p className="text-[11px] text-zinc-500 mt-1.5">
              {t.viewsHelper}
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={requestClose}
              className="wc-btn-secondary"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={checkingProxy}
              className="wc-btn-primary"
            >
              {checkingProxy ? t.analyzing : t.addPageBtn}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
