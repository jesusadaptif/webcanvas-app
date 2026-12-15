import React, { useState } from 'react';
import { Monitor, Smartphone, Tablet, X } from 'lucide-react';
import { VIEWPORT_PRESETS, type ViewportPreset } from '../types';

const CREATE_WITH_MOBILE_KEY = 'webcanvas_create_with_mobile';

interface AddFrameModalProps {
  onClose: () => void;
  onAdd: (data: {
    title: string;
    url: string;
    preset: Exclude<ViewportPreset, 'custom'>;
    useProxy: boolean;
    withMobile: boolean;
  }) => void;
}

export const AddFrameModal: React.FC<AddFrameModalProps> = ({ onClose, onAdd }) => {
  const [url, setUrl] = useState('https://example.com');
  const [title, setTitle] = useState('');
  const [preset, setPreset] = useState<Exclude<ViewportPreset, 'custom'> >('desktop');
  const [checkingProxy, setCheckingProxy] = useState(false);
  const [withMobile, setWithMobile] = useState<boolean>(() => {
    const saved = localStorage.getItem(CREATE_WITH_MOBILE_KEY);
    return saved === null ? true : saved === 'true';
  });

  const handleToggleWithMobile = (checked: boolean) => {
    setWithMobile(checked);
    localStorage.setItem(CREATE_WITH_MOBILE_KEY, String(checked));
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
      preset,
      useProxy: detectedUseProxy,
      withMobile: preset !== 'mobile' && withMobile,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#252525] border border-white/15 rounded-2xl shadow-2xl p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-white">Agregar Page Web</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              URL de la página web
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
              Nombre de la page (opcional)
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
              Tamaño de pantalla
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['desktop', 'tablet', 'mobile'] as const).map((key) => {
                const Icon =
                  key === 'desktop' ? Monitor : key === 'tablet' ? Tablet : Smartphone;
                const active = preset === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPreset(key)}
                    className={`flex flex-col items-center gap-1 p-2.5 rounded-xl border text-xs transition-colors ${
                      active
                        ? 'bg-blue-500/15 border-blue-500 text-blue-300'
                        : 'bg-black/25 border-white/10 text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span className="capitalize font-medium">{key}</span>
                    <span className="text-[10px] opacity-75">
                      {VIEWPORT_PRESETS[key].width}×{VIEWPORT_PRESETS[key].height}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {preset !== 'mobile' && (
            <label className="flex items-center gap-2.5 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={withMobile}
                onChange={(e) => handleToggleWithMobile(e.target.checked)}
                className="rounded border-white/20 bg-black/40 text-blue-500"
              />
              <span>Crear también con versión Mobile al lado</span>
            </label>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg text-xs font-medium text-zinc-300 hover:bg-white/10"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={checkingProxy}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white"
            >
              {checkingProxy ? 'Analizando web...' : 'Crear Page'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
