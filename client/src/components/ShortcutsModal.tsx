import React, { useEffect } from 'react';
import { Keyboard, X } from 'lucide-react';

interface ShortcutsModalProps {
  onClose: () => void;
}

const SHORTCUT_ITEMS: Array<{ keys: string; desc: string }> = [
  { keys: 'V', desc: 'Herramienta Mover / Seleccionar' },
  { keys: 'H / Espacio', desc: 'Mano / Mover el canvas' },
  { keys: 'C', desc: 'Herramienta Comentar' },
  { keys: 'Ctrl + Scroll', desc: 'Zoom del canvas (sin zoom del navegador)' },
  { keys: 'Shift + 1', desc: 'Ajustar todo el proyecto en pantalla' },
  { keys: 'Shift + 2', desc: 'Encuadrar la página seleccionada' },
  { keys: 'Shift + 0', desc: 'Restablecer zoom al 100%' },
  { keys: 'Shift + Clic / Arrastre', desc: 'Seleccionar varias páginas a la vez' },
  { keys: 'Ctrl + G', desc: 'Agrupar páginas seleccionadas' },
  { keys: 'Ctrl + Shift + G', desc: 'Desagrupar grupo seleccionado' },
  { keys: 'Ctrl + Z / Ctrl + Y', desc: 'Deshacer / Rehacer cambios' },
  { keys: 'Supr / Escape', desc: 'Eliminar selección o salir de comentario' },
  { keys: 'Ctrl + K', desc: 'Buscador rápido de páginas y comentarios' },
  { keys: '?', desc: 'Mostrar u ocultar esta ayuda' },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ onClose }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#252525] border border-white/15 rounded-2xl shadow-2xl p-5 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-blue-400" />
            <h3 className="text-sm font-semibold">Atajos de teclado y navegación</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5 max-h-[65vh] overflow-y-auto pr-1">
          {SHORTCUT_ITEMS.map((item) => (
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
