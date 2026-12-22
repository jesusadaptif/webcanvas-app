import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Check,
  Code2,
  Copy,
  Crosshair,
  Download,
  MousePointer2,
  Palette,
  RotateCcw,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n';

const TOKENS_STORAGE_KEY = 'webcanvas-dev-tokens-v1';
const OVERRIDES_STORAGE_KEY = 'webcanvas-dev-overrides-v1';
const CUSTOM_FONTS_STORAGE_KEY = 'webcanvas-dev-custom-fonts-v1';
const OVERRIDES_STYLE_ID = 'wc-dev-overrides-style';
const FONTS_STYLE_ID = 'wc-dev-custom-fonts-style';

export interface CustomFontRecord {
  id: string;
  name: string;
  dataUrl: string;
  format: 'woff2' | 'woff' | 'truetype' | 'opentype';
}

const FONT_OPTIONS = [
  { label: 'Inter', value: 'Inter, ui-sans-serif, system-ui, sans-serif', google: 'Inter:wght@400;500;600;700' },
  { label: 'Plus Jakarta Sans', value: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif', google: 'Plus+Jakarta+Sans:wght@400;500;600;700' },
  { label: 'DM Sans', value: '"DM Sans", ui-sans-serif, system-ui, sans-serif', google: 'DM+Sans:wght@400;500;600;700' },
  { label: 'Manrope', value: 'Manrope, ui-sans-serif, system-ui, sans-serif', google: 'Manrope:wght@400;500;600;700' },
  { label: 'Space Grotesk', value: '"Space Grotesk", ui-sans-serif, system-ui, sans-serif', google: 'Space+Grotesk:wght@400;500;600;700' },
  { label: 'JetBrains Mono', value: '"JetBrains Mono", ui-monospace, monospace', google: 'JetBrains+Mono:wght@400;500;600;700' },
  { label: 'System UI', value: 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif', google: '' },
  { label: 'Georgia (Serif)', value: 'Georgia, Cambria, "Times New Roman", serif', google: '' },
];

export const DEFAULT_TOKENS: Record<string, string> = {
  '--wc-canvas-bg': '#1e1e1e',
  '--wc-surface-panel': '#252525',
  '--wc-surface-frame': '#18181b',
  '--wc-accent': '#2563eb',
  '--wc-accent-hover': '#3b82f6',
  '--wc-text-primary': '#f4f4f5',
  '--wc-text-secondary': '#a1a1aa',
  '--wc-border-subtle': 'rgba(255, 255, 255, 0.1)',
  '--wc-grid-line': 'rgba(255, 255, 255, 0.055)',
  '--wc-font-family': FONT_OPTIONS[0].value,
  '--wc-title-size': '12px',
  '--wc-section-title-size': '11px',
  '--wc-body-size': '12px',
  '--wc-meta-size': '10px',
  '--wc-line-height': '1.4',
  '--wc-letter-spacing': '0px',
  '--wc-btn-pad-x': '12px',
  '--wc-btn-pad-y': '6px',
  '--wc-ui-gap': '8px',
  '--wc-radius-outer': '16px',
  '--wc-radius-card': '12px',
  '--wc-radius-control': '8px',
};

type ElementOverrides = Record<string, Record<string, string>>;

interface DevModePanelProps {
  open: boolean;
  onClose: () => void;
}

function loadGoogleFont(googleSpec: string) {
  if (!googleSpec) return;
  const id = `wc-gfont-${googleSpec.split(':')[0]}`;
  if (document.getElementById(id)) return;
  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${googleSpec}&display=swap`;
  document.head.appendChild(link);
}

function detectFontFormat(filename: string): CustomFontRecord['format'] {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.woff2')) return 'woff2';
  if (lower.endsWith('.woff')) return 'woff';
  if (lower.endsWith('.otf')) return 'opentype';
  return 'truetype';
}

function cleanFontName(filename: string): string {
  return filename
    .replace(/\.(woff2?|ttf|otf)$/i, '')
    .replace(/[-_]+/g, ' ')
    .trim()
    .slice(0, 48) || 'Custom Font';
}

function buildCustomFontsCss(fonts: CustomFontRecord[]): string {
  return fonts
    .map(
      (f) =>
        `@font-face {\n  font-family: "${f.name.replace(/"/g, '')}";\n  src: url("${f.dataUrl}") format("${f.format}");\n  font-display: swap;\n}`,
    )
    .join('\n\n');
}

function applyCustomFontsStyleTag(fonts: CustomFontRecord[]) {
  let tag = document.getElementById(FONTS_STYLE_ID) as HTMLStyleElement | null;
  if (!tag) {
    tag = document.createElement('style');
    tag.id = FONTS_STYLE_ID;
    document.head.appendChild(tag);
  }
  tag.textContent = buildCustomFontsCss(fonts);
}

function applyTokensToRoot(tokens: Record<string, string>) {
  const root = document.documentElement;
  for (const [k, v] of Object.entries(tokens)) {
    if (v) root.style.setProperty(k, v);
  }
  const matchedFont = FONT_OPTIONS.find((f) => f.value === tokens['--wc-font-family']);
  if (matchedFont?.google) loadGoogleFont(matchedFont.google);
}

function buildOverridesCss(overrides: ElementOverrides): string {
  const lines: string[] = [];
  for (const [selector, props] of Object.entries(overrides)) {
    const decls = Object.entries(props)
      .filter(([, val]) => val !== '' && val !== undefined)
      .map(([prop, val]) => `  ${prop}: ${val} !important;`);
    if (decls.length > 0) {
      lines.push(`${selector} {\n${decls.join('\n')}\n}`);
    }
  }
  return lines.join('\n\n');
}

function applyOverridesStyleTag(overrides: ElementOverrides) {
  let tag = document.getElementById(OVERRIDES_STYLE_ID) as HTMLStyleElement | null;
  if (!tag) {
    tag = document.createElement('style');
    tag.id = OVERRIDES_STYLE_ID;
    document.head.appendChild(tag);
  }
  tag.textContent = buildOverridesCss(overrides);
}

function buildCssSelector(el: Element): string {
  if (el.id) return `#${CSS.escape(el.id)}`;
  const parts: string[] = [];
  let cur: Element | null = el;
  while (cur && cur.nodeType === 1 && cur.tagName.toLowerCase() !== 'html') {
    const tag = cur.tagName.toLowerCase();
    if (cur.id) {
      parts.unshift(`#${CSS.escape(cur.id)}`);
      break;
    }
    const parent: Element | null = cur.parentElement;
    if (parent) {
      const siblings = Array.from(parent.children).filter(
        (c) => c.tagName === cur!.tagName,
      );
      if (siblings.length > 1) {
        const idx = siblings.indexOf(cur) + 1;
        parts.unshift(`${tag}:nth-of-type(${idx})`);
      } else {
        parts.unshift(tag);
      }
    } else {
      parts.unshift(tag);
    }
    if (parts.length >= 6) break;
    cur = parent;
  }
  return parts.join(' > ');
}

function shortElementLabel(el: Element): string {
  const tag = el.tagName.toLowerCase();
  if (el.id) return `${tag}#${el.id}`;
  const cls = typeof (el as HTMLElement).className === 'string'
    ? (el as HTMLElement).className
        .split(/\s+/)
        .filter((c) => c && !c.startsWith('[') && !c.includes(':'))
        .slice(0, 2)
    : [];
  return cls.length > 0 ? `${tag}.${cls.join('.')}` : tag;
}

function toHexColor(color: string, fallback = '#1e1e1e'): string {
  if (!color) return fallback;
  if (/^#[0-9a-f]{6}$/i.test(color.trim())) return color.trim();
  const m = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (!m) return fallback;
  const r = Number(m[1]).toString(16).padStart(2, '0');
  const g = Number(m[2]).toString(16).padStart(2, '0');
  const b = Number(m[3]).toString(16).padStart(2, '0');
  return `#${r}${g}${b}`;
}

function parsePx(val: string, fallback = 0): number {
  const n = parseFloat(val);
  return Number.isFinite(n) ? n : fallback;
}

function readPersisted<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...(JSON.parse(raw) as T) } : fallback;
  } catch {
    return fallback;
  }
}

export const DEV_PANEL_WIDTH = 336;
export const DEV_TOPBAR_HEIGHT = 40;

export const DevModePanel: React.FC<DevModePanelProps> = ({ open, onClose }) => {
  const { lang } = useI18n();
  const es = lang !== 'en';

  const [tokens, setTokens] = useState<Record<string, string>>(() =>
    readPersisted(TOKENS_STORAGE_KEY, DEFAULT_TOKENS),
  );
  const [overrides, setOverrides] = useState<ElementOverrides>(() => {
    try {
      const raw = localStorage.getItem(OVERRIDES_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as ElementOverrides) : {};
    } catch {
      return {};
    }
  });
  const [customFonts, setCustomFonts] = useState<CustomFontRecord[]>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_FONTS_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as CustomFontRecord[]) : [];
    } catch {
      return [];
    }
  });
  const [fontNotice, setFontNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<'inspector' | 'tokens'>('inspector');
  // Element selection is always active when entering Dev Mode (toggleable to Interact if needed)
  const [inspectMode, setInspectMode] = useState(true);
  const [hoveredRect, setHoveredRect] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
    label: string;
  } | null>(null);
  const [selectedEl, setSelectedEl] = useState<HTMLElement | null>(null);
  const [selectedSelector, setSelectedSelector] = useState<string>('');
  const [computed, setComputed] = useState<Record<string, string>>({});
  const [copiedCss, setCopiedCss] = useState(false);
  const [syncRadii, setSyncRadii] = useState(true);

  const shellRef = useRef<HTMLDivElement>(null);
  const topbarRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const fontInputRef = useRef<HTMLInputElement>(null);

  // Re-enable element selection every time Dev Mode opens
  useEffect(() => {
    if (open) setInspectMode(true);
  }, [open]);

  // Apply & persist custom fonts
  useEffect(() => {
    applyCustomFontsStyleTag(customFonts);
    try {
      localStorage.setItem(CUSTOM_FONTS_STORAGE_KEY, JSON.stringify(customFonts));
    } catch {
      // Storage quota exceeded — font still works for current session
    }
  }, [customFonts]);

  // Apply & persist tokens
  useEffect(() => {
    applyTokensToRoot(tokens);
    try {
      localStorage.setItem(TOKENS_STORAGE_KEY, JSON.stringify(tokens));
    } catch {
      // ignore
    }
  }, [tokens]);

  // Apply & persist element overrides
  useEffect(() => {
    applyOverridesStyleTag(overrides);
    try {
      localStorage.setItem(OVERRIDES_STORAGE_KEY, JSON.stringify(overrides));
    } catch {
      // ignore
    }
  }, [overrides]);

  const allFontOptions = useMemo(() => {
    const custom = customFonts.map((f) => ({
      label: `${f.name} ★`,
      value: `"${f.name.replace(/"/g, '')}", ui-sans-serif, system-ui, sans-serif`,
      google: '',
    }));
    return [...custom, ...FONT_OPTIONS];
  }, [customFonts]);

  const refreshComputed = useCallback((el: HTMLElement | null) => {
    if (!el || !document.body.contains(el)) {
      setComputed({});
      return;
    }
    const cs = window.getComputedStyle(el);
    setComputed({
      position: cs.position,
      top: cs.top,
      left: cs.left,
      right: cs.right,
      bottom: cs.bottom,
      display: cs.display,
      'flex-direction': cs.flexDirection,
      'justify-content': cs.justifyContent,
      'align-items': cs.alignItems,
      gap: cs.gap,
      width: cs.width,
      height: cs.height,
      'padding-top': cs.paddingTop,
      'padding-right': cs.paddingRight,
      'padding-bottom': cs.paddingBottom,
      'padding-left': cs.paddingLeft,
      'margin-top': cs.marginTop,
      'margin-right': cs.marginRight,
      'margin-bottom': cs.marginBottom,
      'margin-left': cs.marginLeft,
      'font-family': cs.fontFamily,
      'font-size': cs.fontSize,
      'font-weight': cs.fontWeight,
      'font-style': cs.fontStyle,
      'line-height': cs.lineHeight,
      'letter-spacing': cs.letterSpacing,
      color: cs.color,
      'text-align': cs.textAlign,
      'background-color': cs.backgroundColor,
      'border-width': cs.borderTopWidth,
      'border-color': cs.borderTopColor,
      'border-radius': cs.borderTopLeftRadius,
      opacity: cs.opacity,
      'box-shadow': cs.boxShadow,
    });
  }, []);

  useEffect(() => {
    refreshComputed(selectedEl);
  }, [selectedEl, overrides, refreshComputed]);

  // Always-on element selection while Dev Mode is open & inspectMode is active
  useEffect(() => {
    if (!open || !inspectMode) {
      setHoveredRect(null);
      document.body.style.cursor = '';
      return;
    }

    const isInsideDevUi = (el: Element | null) =>
      Boolean(
        !el ||
          shellRef.current?.contains(el) ||
          topbarRef.current?.contains(el) ||
          (el as HTMLElement).dataset?.devOverlay === '1',
      );

    const onMove = (e: MouseEvent) => {
      if (e.altKey) {
        setHoveredRect(null);
        document.body.style.cursor = '';
        return;
      }
      document.body.style.cursor = 'crosshair';
      const target = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      if (isInsideDevUi(target)) {
        setHoveredRect(null);
        return;
      }
      const r = target!.getBoundingClientRect();
      setHoveredRect({
        left: r.left,
        top: r.top,
        width: r.width,
        height: r.height,
        label: shortElementLabel(target!),
      });
    };

    const onClick = (e: MouseEvent) => {
      if (e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (isInsideDevUi(target)) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      const sel = buildCssSelector(target!);
      setSelectedEl(target!);
      setSelectedSelector(sel);
      setTab('inspector');
    };

    window.addEventListener('mousemove', onMove, true);
    window.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('mousemove', onMove, true);
      window.removeEventListener('click', onClick, true);
      document.body.style.cursor = '';
    };
  }, [open, inspectMode]);

  const setToken = (key: string, value: string) => {
    setTokens((prev) => {
      const next = { ...prev, [key]: value };
      if (syncRadii && (key === '--wc-radius-outer' || key === '--wc-btn-pad-y')) {
        const outer = parsePx(next['--wc-radius-outer'], 16);
        const pad = Math.min(8, parsePx(next['--wc-btn-pad-y'], 6));
        next['--wc-radius-card'] = `${Math.max(0, Math.round(outer - 4))}px`;
        next['--wc-radius-control'] = `${Math.max(0, Math.round(outer - 4 - pad / 2))}px`;
      }
      return next;
    });
  };

  const setOverrideProp = (prop: string, value: string) => {
    if (!selectedSelector) return;
    setOverrides((prev) => {
      const current = { ...(prev[selectedSelector] || {}) };
      if (!value.trim()) {
        delete current[prop];
      } else {
        current[prop] = value.trim();
      }
      const next = { ...prev };
      if (Object.keys(current).length === 0) {
        delete next[selectedSelector];
      } else {
        next[selectedSelector] = current;
      }
      return next;
    });
  };

  const getOverrideOrComputed = (prop: string) =>
    (selectedSelector && overrides[selectedSelector]?.[prop]) || computed[prop] || '';

  const removeOverrideSelector = (selector: string) => {
    setOverrides((prev) => {
      const next = { ...prev };
      delete next[selector];
      return next;
    });
  };

  const handleUploadFont = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    const maxBytes = 4 * 1024 * 1024;
    if (file.size > maxBytes) {
      setFontNotice(
        es ? 'El archivo supera 4 MB. Usa formato .woff2 si es posible.' : 'File exceeds 4 MB. Prefer .woff2 format.',
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const name = cleanFontName(file.name);
      const format = detectFontFormat(file.name);
      const newFont: CustomFontRecord = {
        id: `font-${Date.now()}`,
        name,
        dataUrl,
        format,
      };
      setCustomFonts((prev) => [...prev.filter((f) => f.name !== name), newFont]);
      const cssVal = `"${name.replace(/"/g, '')}", ui-sans-serif, system-ui, sans-serif`;
      setToken('--wc-font-family', cssVal);
      if (selectedSelector) setOverrideProp('font-family', cssVal);
      setFontNotice(es ? `Fuente "${name}" cargada y aplicada.` : `Font "${name}" loaded and applied.`);
      window.setTimeout(() => setFontNotice(null), 2600);
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteFont = (id: string) => {
    setCustomFonts((prev) => prev.filter((f) => f.id !== id));
  };

  const generatedCss = useMemo(() => {
    const fontsBlock = buildCustomFontsCss(customFonts);
    const tokenLines = Object.entries(tokens)
      .filter(([k, v]) => v !== DEFAULT_TOKENS[k])
      .map(([k, v]) => `  ${k}: ${v};`);
    const rootBlock =
      tokenLines.length > 0 ? `:root {\n${tokenLines.join('\n')}\n}` : '';
    const overridesBlock = buildOverridesCss(overrides);
    return (
      [fontsBlock, rootBlock, overridesBlock].filter(Boolean).join('\n\n') ||
      '/* No custom changes yet */'
    );
  }, [customFonts, tokens, overrides]);

  const handleCopyCss = async () => {
    try {
      await navigator.clipboard.writeText(generatedCss);
      setCopiedCss(true);
      window.setTimeout(() => setCopiedCss(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleExportJson = () => {
    const payload = JSON.stringify({ tokens, overrides, customFonts }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'webcanvas-dev-theme.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as {
          tokens?: Record<string, string>;
          overrides?: ElementOverrides;
          customFonts?: CustomFontRecord[];
        };
        if (parsed.customFonts) setCustomFonts(parsed.customFonts);
        if (parsed.tokens) setTokens({ ...DEFAULT_TOKENS, ...parsed.tokens });
        if (parsed.overrides) setOverrides(parsed.overrides);
      } catch {
        // ignore malformed file
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleResetAll = () => {
    setTokens(DEFAULT_TOKENS);
    setOverrides({});
    const root = document.documentElement;
    Object.keys(DEFAULT_TOKENS).forEach((k) => root.style.removeProperty(k));
  };

  if (!open) return null;

  const selectedRect =
    selectedEl && document.body.contains(selectedEl) ? selectedEl.getBoundingClientRect() : null;
  const overrideEntries = Object.entries(overrides);

  return (
    <>
      {/* Webflow Hover Highlight Overlay */}
      {inspectMode && hoveredRect && (
        <div
          data-dev-overlay="1"
          style={{
            left: hoveredRect.left,
            top: hoveredRect.top,
            width: hoveredRect.width,
            height: hoveredRect.height,
          }}
          className="fixed z-[9995] pointer-events-none border-2 border-blue-400 bg-blue-500/12"
        >
          <span className="absolute -top-5 left-0 px-1.5 py-0.5 rounded-sm bg-blue-500 text-white text-[10px] font-mono whitespace-nowrap shadow">
            {hoveredRect.label}
          </span>
        </div>
      )}

      {/* Selected Element Highlight */}
      {selectedRect && (
        <div
          data-dev-overlay="1"
          style={{
            left: selectedRect.left,
            top: selectedRect.top,
            width: selectedRect.width,
            height: selectedRect.height,
          }}
          className="fixed z-[9994] pointer-events-none border-2 border-fuchsia-400 bg-fuchsia-500/5"
        >
          <span className="absolute -top-5 left-0 px-1.5 py-0.5 rounded-sm bg-fuchsia-600 text-white text-[10px] font-mono whitespace-nowrap shadow">
            {selectedEl ? shortElementLabel(selectedEl) : ''}
          </span>
        </div>
      )}

      {/* Full-width Webflow Top Bar */}
      <div
        ref={topbarRef}
        style={{ height: DEV_TOPBAR_HEIGHT }}
        className="fixed top-0 left-0 right-0 z-[9999] bg-[#141418] border-b border-blue-500/40 px-3 flex items-center justify-between gap-3 text-xs text-zinc-200 select-none"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-blue-600/20 border border-blue-500/40 text-blue-300 font-semibold text-[11px]">
            <Code2 className="w-3.5 h-3.5" />
            Dev Mode
          </span>
          <span className="text-[11px] text-zinc-400 truncate hidden sm:inline">
            {inspectMode
              ? es
                ? 'Selección activa — haz click en cualquier elemento (mantén Alt para interactuar)'
                : 'Selection active — click any element (hold Alt to interact)'
              : es
                ? 'Modo interacción normal'
                : 'Normal interaction mode'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setInspectMode((v) => !v)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
              inspectMode
                ? 'bg-blue-600 text-white'
                : 'bg-white/10 text-zinc-300 hover:bg-white/15'
            }`}
          >
            {inspectMode ? <Crosshair className="w-3.5 h-3.5" /> : <MousePointer2 className="w-3.5 h-3.5" />}
            <span>{inspectMode ? (es ? 'Seleccionar' : 'Select') : es ? 'Interactuar' : 'Interact'}</span>
          </button>
          <button
            type="button"
            onClick={handleCopyCss}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/15 text-[11px] text-zinc-200 cursor-pointer"
          >
            {copiedCss ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedCss ? (es ? 'Copiado' : 'Copied') : 'CSS'}</span>
          </button>
          <button
            type="button"
            onClick={handleResetAll}
            title={es ? 'Restaurar estilos por defecto' : 'Reset all styles'}
            className="p-1.5 rounded-md text-zinc-400 hover:text-red-400 hover:bg-red-500/10 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-zinc-800 hover:bg-zinc-700 border border-white/10 text-[11px] font-semibold text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>{es ? 'Salir' : 'Exit'}</span>
          </button>
        </div>
      </div>

      {/* Full-Height Docked Right Inspector Sidebar (Webflow Designer style) */}
      <aside
        ref={shellRef}
        style={{ width: DEV_PANEL_WIDTH, top: DEV_TOPBAR_HEIGHT }}
        onPointerDown={(e) => e.stopPropagation()}
        className="fixed right-0 bottom-0 z-[9998] flex flex-col bg-[#1a1a1f] border-l border-white/10 text-zinc-200 select-none overflow-hidden shadow-2xl"
      >
        {/* Tabs */}
        <div className="flex border-b border-white/10 bg-[#141418] px-2 pt-2 gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setTab('inspector')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-t-lg text-[11px] font-semibold cursor-pointer transition-colors ${
              tab === 'inspector'
                ? 'bg-[#1a1a1f] text-white border-t border-x border-white/10'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Type className="w-3.5 h-3.5" />
            <span>
              {es ? 'Elemento' : 'Element'}
              {overrideEntries.length > 0 ? ` (${overrideEntries.length})` : ''}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTab('tokens')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-t-lg text-[11px] font-semibold cursor-pointer transition-colors ${
              tab === 'tokens'
                ? 'bg-[#1a1a1f] text-white border-t border-x border-white/10'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            <span>{es ? 'Global' : 'Global'}</span>
          </button>
        </div>

        {/* Hidden font upload input */}
        <input
          ref={fontInputRef}
          type="file"
          accept=".woff2,.woff,.ttf,.otf"
          onChange={handleUploadFont}
          className="hidden"
        />

        {/* Scrollable Inspector Body */}
        <div className="flex-1 overflow-y-auto p-3 space-y-4 text-[11px]">
          {fontNotice && (
            <div className="px-2.5 py-1.5 rounded-lg bg-blue-500/15 border border-blue-500/40 text-blue-200 text-[10px]">
              {fontNotice}
            </div>
          )}

          {tab === 'inspector' ? (
            <>
              {selectedSelector ? (
                <>
                  {/* Selected element breadcrumb */}
                  <div className="px-2.5 py-2 rounded-lg bg-black/40 border border-fuchsia-500/40 flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] text-fuchsia-300 truncate">
                      {selectedEl ? shortElementLabel(selectedEl) : selectedSelector}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      {selectedEl?.parentElement && selectedEl.parentElement !== document.body && (
                        <button
                          type="button"
                          onClick={() => {
                            const parent = selectedEl.parentElement!;
                            setSelectedEl(parent);
                            setSelectedSelector(buildCssSelector(parent));
                          }}
                          title={es ? 'Subir al contenedor padre' : 'Select parent element'}
                          className="p-1 rounded hover:bg-white/10 text-zinc-300 cursor-pointer"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => removeOverrideSelector(selectedSelector)}
                        title={es ? 'Limpiar cambios de este elemento' : 'Reset this element'}
                        className="p-1 rounded hover:bg-red-500/15 text-zinc-500 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {/* Typography (First in Element panel) */}
                  <Section title={es ? 'Tipografía' : 'Typography'}>
                    <div className="space-y-2">
                      <div className="flex items-end gap-1.5">
                        <label className="block flex-1 min-w-0">
                          <span className="block text-[9px] text-zinc-500 mb-0.5">
                            {es ? 'Fuente' : 'Font'}
                          </span>
                          <select
                            value={getOverrideOrComputed('font-family')}
                            onChange={(e) => setOverrideProp('font-family', e.target.value)}
                            className="w-full bg-black/40 border border-white/10 rounded px-1.5 py-1 text-[10px] text-zinc-200 focus:outline-none focus:border-blue-500"
                          >
                            <option value={getOverrideOrComputed('font-family')} className="bg-[#1b1b1f]">
                              {es ? '(Actual)' : '(Current)'}
                            </option>
                            {allFontOptions.map((f) => (
                              <option key={f.label} value={f.value} className="bg-[#1b1b1f]">
                                {f.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <button
                          type="button"
                          onClick={() => fontInputRef.current?.click()}
                          title={es ? 'Subir fuente (.woff2, .woff, .ttf, .otf)' : 'Upload font (.woff2, .woff, .ttf, .otf)'}
                          className="p-1.5 rounded bg-white/10 hover:bg-white/20 text-zinc-200 cursor-pointer shrink-0"
                        >
                          <Upload className="w-3 h-3" />
                        </button>
                      </div>

                      <div className="space-y-1">
                        <RangeRow
                          label={es ? 'Tamaño' : 'Font size'}
                          value={parsePx(getOverrideOrComputed('font-size'), 12)}
                          min={8}
                          max={72}
                          step={1}
                          unit="px"
                          onChange={(n) => setOverrideProp('font-size', `${n}px`)}
                        />
                        <div className="grid grid-cols-2 gap-1.5">
                          <TextField
                            label={es ? 'Tamaño exacto' : 'Exact size'}
                            value={getOverrideOrComputed('font-size')}
                            onChange={(v) => setOverrideProp('font-size', v)}
                          />
                          <label className="block">
                            <span className="block text-[9px] text-zinc-500 mb-0.5">
                              {es ? 'Peso' : 'Weight'}
                            </span>
                            <select
                              value={getOverrideOrComputed('font-weight') || '400'}
                              onChange={(e) => setOverrideProp('font-weight', e.target.value)}
                              className="w-full bg-black/40 border border-white/10 rounded px-1 py-1 text-[10px] text-zinc-200 focus:outline-none focus:border-blue-500"
                            >
                              <option value="300" className="bg-[#1b1b1f]">Light (300)</option>
                              <option value="400" className="bg-[#1b1b1f]">Normal (400)</option>
                              <option value="500" className="bg-[#1b1b1f]">Medium (500)</option>
                              <option value="600" className="bg-[#1b1b1f]">SemiBold (600)</option>
                              <option value="700" className="bg-[#1b1b1f]">Bold (700)</option>
                              <option value="800" className="bg-[#1b1b1f]">ExtraBold (800)</option>
                            </select>
                          </label>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5">
                        <SelectField
                          label={es ? 'Estilo' : 'Style'}
                          value={getOverrideOrComputed('font-style') || 'normal'}
                          options={['normal', 'italic']}
                          onChange={(v) => setOverrideProp('font-style', v)}
                        />
                        <TextField label="Line height" value={getOverrideOrComputed('line-height')} onChange={(v) => setOverrideProp('line-height', v)} />
                        <TextField label="Letter sp." value={getOverrideOrComputed('letter-spacing')} onChange={(v) => setOverrideProp('letter-spacing', v)} />
                      </div>
                      <ColorRow label={es ? 'Color texto' : 'Text color'} value={getOverrideOrComputed('color')} onChange={(v) => setOverrideProp('color', v)} />
                    </div>
                  </Section>

                  {/* Layout & Position */}
                  <Section title={es ? 'Posición y layout' : 'Layout & Position'}>
                    <div className="grid grid-cols-2 gap-1.5">
                      <SelectField label="Position" value={getOverrideOrComputed('position')} options={['static', 'relative', 'absolute', 'fixed', 'sticky']} onChange={(v) => setOverrideProp('position', v)} />
                      <SelectField label="Display" value={getOverrideOrComputed('display')} options={['block', 'flex', 'inline-flex', 'grid', 'inline-block', 'none']} onChange={(v) => setOverrideProp('display', v)} />
                      <TextField label="Top" value={getOverrideOrComputed('top')} onChange={(v) => setOverrideProp('top', v)} />
                      <TextField label="Left" value={getOverrideOrComputed('left')} onChange={(v) => setOverrideProp('left', v)} />
                      <TextField label="Right" value={getOverrideOrComputed('right')} onChange={(v) => setOverrideProp('right', v)} />
                      <TextField label="Bottom" value={getOverrideOrComputed('bottom')} onChange={(v) => setOverrideProp('bottom', v)} />
                      <TextField label="Gap" value={getOverrideOrComputed('gap')} onChange={(v) => setOverrideProp('gap', v)} />
                      <SelectField label="Align" value={getOverrideOrComputed('align-items')} options={['normal', 'stretch', 'center', 'flex-start', 'flex-end']} onChange={(v) => setOverrideProp('align-items', v)} />
                    </div>
                  </Section>

                  {/* Size */}
                  <Section title={es ? 'Tamaño' : 'Size'}>
                    <div className="grid grid-cols-2 gap-1.5">
                      <TextField label="Width" value={getOverrideOrComputed('width')} onChange={(v) => setOverrideProp('width', v)} />
                      <TextField label="Height" value={getOverrideOrComputed('height')} onChange={(v) => setOverrideProp('height', v)} />
                    </div>
                  </Section>

                  {/* Spacing */}
                  <Section title="Padding">
                    <div className="grid grid-cols-4 gap-1">
                      <TextField label="T" value={getOverrideOrComputed('padding-top')} onChange={(v) => setOverrideProp('padding-top', v)} />
                      <TextField label="R" value={getOverrideOrComputed('padding-right')} onChange={(v) => setOverrideProp('padding-right', v)} />
                      <TextField label="B" value={getOverrideOrComputed('padding-bottom')} onChange={(v) => setOverrideProp('padding-bottom', v)} />
                      <TextField label="L" value={getOverrideOrComputed('padding-left')} onChange={(v) => setOverrideProp('padding-left', v)} />
                    </div>
                  </Section>
                  <Section title="Margin">
                    <div className="grid grid-cols-4 gap-1">
                      <TextField label="T" value={getOverrideOrComputed('margin-top')} onChange={(v) => setOverrideProp('margin-top', v)} />
                      <TextField label="R" value={getOverrideOrComputed('margin-right')} onChange={(v) => setOverrideProp('margin-right', v)} />
                      <TextField label="B" value={getOverrideOrComputed('margin-bottom')} onChange={(v) => setOverrideProp('margin-bottom', v)} />
                      <TextField label="L" value={getOverrideOrComputed('margin-left')} onChange={(v) => setOverrideProp('margin-left', v)} />
                    </div>
                  </Section>

                  {/* Background & Borders */}
                  <Section title={es ? 'Fondo y bordes' : 'Background & Borders'}>
                    <div className="space-y-1.5">
                      <ColorRow label={es ? 'Fondo' : 'Background'} value={getOverrideOrComputed('background-color')} onChange={(v) => setOverrideProp('background-color', v)} />
                      <ColorRow label={es ? 'Borde' : 'Border color'} value={getOverrideOrComputed('border-color')} onChange={(v) => setOverrideProp('border-color', v)} />
                      <div className="grid grid-cols-2 gap-1.5">
                        <TextField label="Radius" value={getOverrideOrComputed('border-radius')} onChange={(v) => setOverrideProp('border-radius', v)} />
                        <TextField label="Border W" value={getOverrideOrComputed('border-width')} onChange={(v) => setOverrideProp('border-width', v)} />
                      </div>
                      <RangeRow
                        label={es ? 'Opacidad' : 'Opacity'}
                        value={parseFloat(getOverrideOrComputed('opacity')) || 1}
                        min={0}
                        max={1}
                        step={0.05}
                        unit=""
                        onChange={(n) => setOverrideProp('opacity', `${n}`)}
                      />
                    </div>
                  </Section>
                </>
              ) : (
                <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.02] p-5 text-center space-y-2">
                  <Crosshair className="w-6 h-6 text-blue-400 mx-auto" />
                  <p className="text-xs font-semibold text-white">
                    {es ? 'Selección activa' : 'Selection active'}
                  </p>
                  <p className="text-[11px] text-zinc-400 leading-relaxed">
                    {es
                      ? 'Haz click en cualquier botón, panel o texto de WebCanvas para editar su estilo, fuente, tamaño, padding o posición.'
                      : 'Click any button, panel, or text in WebCanvas to edit its style, font, size, padding, or position.'}
                  </p>
                </div>
              )}

              {/* Modified elements list */}
              {overrideEntries.length > 0 && (
                <Section title={es ? 'Elementos modificados' : 'Modified elements'}>
                  <div className="space-y-1">
                    {overrideEntries.map(([sel, props]) => (
                      <div
                        key={sel}
                        className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.08]"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSelector(sel);
                            try {
                              setSelectedEl(document.querySelector(sel) as HTMLElement | null);
                            } catch {
                              setSelectedEl(null);
                            }
                          }}
                          className="text-[10px] font-mono text-zinc-300 truncate flex-1 text-left cursor-pointer"
                        >
                          {sel} ({Object.keys(props).length})
                        </button>
                        <button
                          type="button"
                          onClick={() => removeOverrideSelector(sel)}
                          className="text-zinc-500 hover:text-red-400 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </Section>
              )}
            </>
          ) : (
            <>
              {/* Colors */}
              <Section title={es ? 'Colores' : 'Colors'}>
                <div className="grid grid-cols-1 gap-1.5">
                  <ColorRow label={es ? 'Fondo canvas' : 'Canvas bg'} value={tokens['--wc-canvas-bg']} onChange={(v) => setToken('--wc-canvas-bg', v)} />
                  <ColorRow label={es ? 'Paneles' : 'Panel surface'} value={tokens['--wc-surface-panel']} onChange={(v) => setToken('--wc-surface-panel', v)} />
                  <ColorRow label={es ? 'Marco base' : 'Frame surface'} value={tokens['--wc-surface-frame']} onChange={(v) => setToken('--wc-surface-frame', v)} />
                  <ColorRow label={es ? 'Acento' : 'Accent'} value={tokens['--wc-accent']} onChange={(v) => setToken('--wc-accent', v)} />
                  <ColorRow label={es ? 'Acento hover' : 'Accent hover'} value={tokens['--wc-accent-hover']} onChange={(v) => setToken('--wc-accent-hover', v)} />
                  <ColorRow label={es ? 'Texto principal' : 'Primary text'} value={tokens['--wc-text-primary']} onChange={(v) => setToken('--wc-text-primary', v)} />
                  <ColorRow label={es ? 'Texto secundario' : 'Secondary text'} value={tokens['--wc-text-secondary']} onChange={(v) => setToken('--wc-text-secondary', v)} />
                </div>
              </Section>

              {/* Typography & Custom Fonts */}
              <Section title={es ? 'Tipografía y fuentes' : 'Typography & Fonts'}>
                <div className="space-y-2">
                  <div>
                    <label className="block text-[10px] text-zinc-400 mb-1">
                      {es ? 'Fuente global' : 'Global font family'}
                    </label>
                    <select
                      value={tokens['--wc-font-family']}
                      onChange={(e) => setToken('--wc-font-family', e.target.value)}
                      className="w-full bg-black/40 border border-white/10 rounded-lg px-2 py-1.5 text-[11px] text-white focus:outline-none focus:border-blue-500"
                    >
                      {allFontOptions.map((f) => (
                        <option key={f.label} value={f.value} className="bg-[#1b1b1f]">
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => fontInputRef.current?.click()}
                    className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg border border-dashed border-blue-500/40 bg-blue-500/10 hover:bg-blue-500/20 text-blue-200 font-medium cursor-pointer transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{es ? 'Subir fuente (.woff2, .ttf, .otf)' : 'Upload font (.woff2, .ttf, .otf)'}</span>
                  </button>

                  {customFonts.length > 0 && (
                    <div className="space-y-1">
                      {customFonts.map((f) => (
                        <div
                          key={f.id}
                          className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-white/[0.04]"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setToken(
                                '--wc-font-family',
                                `"${f.name.replace(/"/g, '')}", ui-sans-serif, system-ui, sans-serif`,
                              )
                            }
                            className="text-[10px] text-zinc-200 hover:text-white truncate flex-1 text-left cursor-pointer"
                          >
                            {f.name} <span className="text-zinc-500 uppercase">({f.format})</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteFont(f.id)}
                            title={es ? 'Eliminar fuente' : 'Delete font'}
                            className="text-zinc-500 hover:text-red-400 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <RangeRow label={es ? 'Título panel' : 'Title size'} value={parsePx(tokens['--wc-title-size'], 12)} min={10} max={22} unit="px" onChange={(n) => setToken('--wc-title-size', `${n}px`)} />
                  <RangeRow label={es ? 'Sección' : 'Section size'} value={parsePx(tokens['--wc-section-title-size'], 11)} min={9} max={18} unit="px" onChange={(n) => setToken('--wc-section-title-size', `${n}px`)} />
                  <RangeRow label={es ? 'Texto base' : 'Body size'} value={parsePx(tokens['--wc-body-size'], 12)} min={10} max={18} unit="px" onChange={(n) => setToken('--wc-body-size', `${n}px`)} />
                  <RangeRow label={es ? 'Meta / etiquetas' : 'Meta size'} value={parsePx(tokens['--wc-meta-size'], 10)} min={8} max={14} unit="px" onChange={(n) => setToken('--wc-meta-size', `${n}px`)} />
                  <RangeRow label={es ? 'Interlineado' : 'Line height'} value={parseFloat(tokens['--wc-line-height']) || 1.4} min={1} max={2} step={0.05} unit="" onChange={(n) => setToken('--wc-line-height', `${n}`)} />
                  <RangeRow label={es ? 'Espaciado letras' : 'Letter spacing'} value={parsePx(tokens['--wc-letter-spacing'], 0)} min={-1} max={3} step={0.25} unit="px" onChange={(n) => setToken('--wc-letter-spacing', `${n}px`)} />
                </div>
              </Section>

              {/* Spacing & Radii */}
              <Section title={es ? 'Espacios y radios' : 'Spacing & Radii'}>
                <div className="space-y-2">
                  <RangeRow label={es ? 'Padding botón X' : 'Button pad X'} value={parsePx(tokens['--wc-btn-pad-x'], 12)} min={4} max={28} unit="px" onChange={(n) => setToken('--wc-btn-pad-x', `${n}px`)} />
                  <RangeRow label={es ? 'Padding botón Y' : 'Button pad Y'} value={parsePx(tokens['--wc-btn-pad-y'], 6)} min={2} max={16} unit="px" onChange={(n) => setToken('--wc-btn-pad-y', `${n}px`)} />
                  <RangeRow label={es ? 'Gap UI' : 'UI gap'} value={parsePx(tokens['--wc-ui-gap'], 8)} min={2} max={24} unit="px" onChange={(n) => setToken('--wc-ui-gap', `${n}px`)} />
                  <label className="flex items-center gap-2 text-[10px] text-zinc-400 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={syncRadii}
                      onChange={(e) => setSyncRadii(e.target.checked)}
                      className="accent-blue-500"
                    />
                    <span>{es ? 'Sincronizar radios anidados' : 'Sync nested border-radius'}</span>
                  </label>
                  <RangeRow label={es ? 'Radio externo' : 'Outer radius'} value={parsePx(tokens['--wc-radius-outer'], 16)} min={0} max={32} unit="px" onChange={(n) => setToken('--wc-radius-outer', `${n}px`)} />
                  <RangeRow label={es ? 'Radio tarjetas' : 'Card radius'} value={parsePx(tokens['--wc-radius-card'], 12)} min={0} max={24} unit="px" onChange={(n) => setToken('--wc-radius-card', `${n}px`)} />
                  <RangeRow label={es ? 'Radio controles' : 'Control radius'} value={parsePx(tokens['--wc-radius-control'], 8)} min={0} max={20} unit="px" onChange={(n) => setToken('--wc-radius-control', `${n}px`)} />
                </div>
              </Section>

              {/* Preset IO */}
              <Section title={es ? 'Exportar / Importar' : 'Export / Import'}>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-zinc-200 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-zinc-200 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{es ? 'Importar' : 'Import'}</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json"
                    onChange={handleImportJson}
                    className="hidden"
                  />
                </div>
              </Section>
            </>
          )}
        </div>
      </aside>
    </>
  );
};

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="space-y-1.5">
    <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400 border-b border-white/[0.06] pb-1">
      {title}
    </div>
    {children}
  </div>
);

const ColorRow: React.FC<{
  label: string;
  value: string;
  onChange: (val: string) => void;
}> = ({ label, value, onChange }) => (
  <div className="flex items-center justify-between gap-2">
    <span className="text-[10px] text-zinc-400 truncate">{label}</span>
    <div className="flex items-center gap-1.5 shrink-0">
      <input
        type="color"
        value={toHexColor(value)}
        onChange={(e) => onChange(e.target.value)}
        className="w-6 h-5 rounded border border-white/15 bg-transparent cursor-pointer p-0"
      />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-24 bg-black/40 border border-white/10 rounded px-1.5 py-0.5 text-[10px] font-mono text-zinc-200 focus:outline-none focus:border-blue-500"
      />
    </div>
  </div>
);

const RangeRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  onChange: (val: number) => void;
}> = ({ label, value, min, max, step = 1, unit, onChange }) => (
  <div className="flex items-center gap-2">
    <span className="text-[10px] text-zinc-400 w-24 truncate shrink-0">{label}</span>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={Number.isFinite(value) ? value : min}
      onChange={(e) => onChange(Number(e.target.value))}
      className="flex-1 accent-blue-500 h-1 cursor-pointer"
    />
    <span className="text-[10px] font-mono text-zinc-300 w-10 text-right shrink-0">
      {value}{unit}
    </span>
  </div>
);

const TextField: React.FC<{
  label: string;
  value: string;
  onChange: (val: string) => void;
}> = ({ label, value, onChange }) => (
  <label className="block">
    <span className="block text-[9px] text-zinc-500 mb-0.5">{label}</span>
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full bg-black/40 border border-white/10 rounded px-1.5 py-1 text-[10px] font-mono text-zinc-200 focus:outline-none focus:border-blue-500"
    />
  </label>
);

const SelectField: React.FC<{
  label: string;
  value: string;
  options: string[];
  onChange: (val: string) => void;
}> = ({ label, value, options, onChange }) => (
  <label className="block">
    <span className="block text-[9px] text-zinc-500 mb-0.5">{label}</span>
    <select
      value={options.includes(value) ? value : options[0]}
      onChange={(e) => onChange(e.target.value)}
      className="w-full bg-black/40 border border-white/10 rounded px-1 py-1 text-[10px] font-mono text-zinc-200 focus:outline-none focus:border-blue-500"
    >
      {options.map((opt) => (
        <option key={opt} value={opt} className="bg-[#1b1b1f]">
          {opt}
        </option>
      ))}
    </select>
  </label>
);

/**
 * Call once on app startup so persisted Dev Mode fonts, theme & overrides apply immediately.
 */
export function hydrateDevModeStyles() {
  try {
    const rawFonts = localStorage.getItem(CUSTOM_FONTS_STORAGE_KEY);
    if (rawFonts) applyCustomFontsStyleTag(JSON.parse(rawFonts) as CustomFontRecord[]);
  } catch {
    // ignore
  }
  applyTokensToRoot(readPersisted(TOKENS_STORAGE_KEY, DEFAULT_TOKENS));
  try {
    const raw = localStorage.getItem(OVERRIDES_STORAGE_KEY);
    if (raw) applyOverridesStyleTag(JSON.parse(raw) as ElementOverrides);
  } catch {
    // ignore
  }
}
