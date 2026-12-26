import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Crosshair,
  Download,
  MousePointer2,
  Palette,
  Redo2,
  RotateCcw,
  Trash2,
  Type,
  Undo2,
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
  { label: 'Roboto', value: '"Roboto", ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif', google: 'Roboto:wght@400;500;700' },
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

function isTextElement(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName.toLowerCase();
  const textTags = new Set([
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'p', 'span', 'a', 'label', 'button',
    'strong', 'em', 'small', 'code', 'pre',
    'li', 'dt', 'dd', 'th', 'td',
    'input', 'textarea', 'select', 'option',
    'b', 'i', 'u', 's', 'mark', 'sub', 'sup',
    'blockquote', 'figcaption', 'legend', 'text', 'tspan',
  ]);
  if (textTags.has(tag)) return true;
  return Array.from(el.childNodes).some(
    (n) => n.nodeType === Node.TEXT_NODE && (n.textContent || '').trim().length > 0,
  );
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
  const tokensRef = useRef(tokens);
  tokensRef.current = tokens;
  const overridesRef = useRef(overrides);
  overridesRef.current = overrides;
  const undoStackRef = useRef<Array<{ tokens: Record<string, string>; overrides: ElementOverrides }>>([]);
  const redoStackRef = useRef<Array<{ tokens: Record<string, string>; overrides: ElementOverrides }>>([]);
  const lastUndoPushRef = useRef(0);
  const [historyTick, setHistoryTick] = useState(0);

  const cloneSnapshot = () => ({
    tokens: { ...tokensRef.current },
    overrides: JSON.parse(JSON.stringify(overridesRef.current)) as ElementOverrides,
  });

  const recordHistory = useCallback((force = false) => {
    const now = Date.now();
    if (!force && now - lastUndoPushRef.current < 450) return;
    lastUndoPushRef.current = now;
    undoStackRef.current.push(cloneSnapshot());
    if (undoStackRef.current.length > 50) undoStackRef.current.shift();
    redoStackRef.current = [];
    setHistoryTick((t) => t + 1);
  }, []);

  const handleUndo = useCallback(() => {
    const prev = undoStackRef.current.pop();
    if (!prev) return;
    redoStackRef.current.push(cloneSnapshot());
    lastUndoPushRef.current = 0;
    setTokens(prev.tokens);
    setOverrides(prev.overrides);
    setHistoryTick((t) => t + 1);
  }, []);

  const handleRedo = useCallback(() => {
    const next = redoStackRef.current.pop();
    if (!next) return;
    undoStackRef.current.push(cloneSnapshot());
    lastUndoPushRef.current = 0;
    setTokens(next.tokens);
    setOverrides(next.overrides);
    setHistoryTick((t) => t + 1);
  }, []);

  // Intercept Ctrl+Z / Ctrl+Shift+Z (and Ctrl+Y) while Dev Mode is open
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        if (undoStackRef.current.length === 0) return;
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        handleUndo();
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        if (redoStackRef.current.length === 0) return;
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, handleUndo, handleRedo]);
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

  const [syncStatus, setSyncStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const hydratedRemoteRef = useRef(false);
  const skipNextRemoteSaveRef = useRef(false);

  // Pull latest global theme from backend when Dev Mode mounts/opens
  useEffect(() => {
    let cancelled = false;
    fetch('/api/dev-theme')
      .then(async (r) => {
        if (!r.ok) return null;
        const ct = r.headers.get('content-type') || '';
        if (!ct.includes('application/json')) return null;
        return (await r.json()) as {
          tokens?: Record<string, string>;
          overrides?: ElementOverrides;
          customFonts?: CustomFontRecord[];
          updatedAt?: string;
        };
      })
      .then((remote) => {
        if (cancelled || !remote) return;
        hydratedRemoteRef.current = true;
        if (!remote.updatedAt) return;
        skipNextRemoteSaveRef.current = true;
        if (Array.isArray(remote.customFonts)) {
          setCustomFonts(remote.customFonts);
        }
        if (remote.tokens && Object.keys(remote.tokens).length > 0) {
          setTokens({ ...DEFAULT_TOKENS, ...remote.tokens });
        }
        if (remote.overrides && typeof remote.overrides === 'object') {
          setOverrides(remote.overrides);
        }
      })
      .catch(() => {
        hydratedRemoteRef.current = true;
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  // Persist changes globally to backend (debounced) so every browser & refresh keeps them
  useEffect(() => {
    if (!hydratedRemoteRef.current) return;
    if (skipNextRemoteSaveRef.current) {
      skipNextRemoteSaveRef.current = false;
      return;
    }
    setSyncStatus('saving');
    const timer = window.setTimeout(() => {
      fetch('/api/dev-theme', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tokens, overrides, customFonts }),
      })
        .then((r) => {
          setSyncStatus(r.ok ? 'saved' : 'error');
        })
        .catch(() => {
          setSyncStatus('error');
        });
    }, 500);
    return () => window.clearTimeout(timer);
  }, [tokens, overrides, customFonts]);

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
    recordHistory();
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
    recordHistory();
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

  const hasOverride = (prop: string) =>
    Boolean(selectedSelector && overrides[selectedSelector]?.[prop] !== undefined);

  const isTokenModified = (key: string) => tokens[key] !== DEFAULT_TOKENS[key];

  const removeOverrideSelector = (selector: string) => {
    recordHistory(true);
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
    recordHistory(true);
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
          {syncStatus === 'saving' && (
            <span className="text-[10px] text-amber-300 shrink-0">
              {es ? 'Guardando...' : 'Saving...'}
            </span>
          )}
          {syncStatus === 'saved' && (
            <span className="text-[10px] text-emerald-400 shrink-0">
              {es ? 'Guardado global' : 'Saved globally'}
            </span>
          )}
          {syncStatus === 'error' && (
            <span className="text-[10px] text-red-400 shrink-0">
              {es ? 'Error al guardar' : 'Save error'}
            </span>
          )}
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

        <div className="flex items-center gap-1.5 shrink-0" data-history={historyTick}>
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStackRef.current.length === 0}
            title={es ? 'Deshacer cambio (Ctrl+Z)' : 'Undo change (Ctrl+Z)'}
            className="p-1.5 rounded-md text-zinc-300 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStackRef.current.length === 0}
            title={es ? 'Rehacer cambio (Ctrl+Shift+Z)' : 'Redo change (Ctrl+Shift+Z)'}
            className="p-1.5 rounded-md text-zinc-300 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <div className="w-px h-4 bg-white/10 mx-0.5" />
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

                  {/* Typography (First in Element panel, shown only when a text element is selected) */}
                  {isTextElement(selectedEl) && (
                    <Section title={es ? 'Tipografía' : 'Typography'}>
                    <div className="space-y-2">
                      <div className="flex items-end gap-1.5">
                        <label className="block flex-1 min-w-0">
                          <FieldLabel
                            label={es ? 'Fuente' : 'Font'}
                            modified={hasOverride('font-family')}
                            onReset={() => setOverrideProp('font-family', '')}
                          />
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

                      <div className="grid grid-cols-2 gap-1.5">
                        <UnitField
                          label={es ? 'Tamaño' : 'Font size'}
                          value={getOverrideOrComputed('font-size')}
                          modified={hasOverride('font-size')}
                          onReset={() => setOverrideProp('font-size', '')}
                          onChange={(v) => setOverrideProp('font-size', v)}
                        />
                        <label className="block min-w-0">
                          <FieldLabel
                            label={es ? 'Peso' : 'Weight'}
                            modified={hasOverride('font-weight')}
                            onReset={() => setOverrideProp('font-weight', '')}
                          />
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

                      <div className="grid grid-cols-3 gap-1.5">
                        <SelectField
                          label={es ? 'Estilo' : 'Style'}
                          value={getOverrideOrComputed('font-style') || 'normal'}
                          options={['normal', 'italic']}
                          modified={hasOverride('font-style')}
                          onReset={() => setOverrideProp('font-style', '')}
                          onChange={(v) => setOverrideProp('font-style', v)}
                        />
                        <UnitField
                          label="Line height"
                          value={getOverrideOrComputed('line-height')}
                          allowUnitless
                          modified={hasOverride('line-height')}
                          onReset={() => setOverrideProp('line-height', '')}
                          onChange={(v) => setOverrideProp('line-height', v)}
                        />
                        <UnitField
                          label="Letter sp."
                          value={getOverrideOrComputed('letter-spacing')}
                          modified={hasOverride('letter-spacing')}
                          onReset={() => setOverrideProp('letter-spacing', '')}
                          onChange={(v) => setOverrideProp('letter-spacing', v)}
                        />
                      </div>
                      <ColorRow
                        label={es ? 'Color texto' : 'Text color'}
                        value={getOverrideOrComputed('color')}
                        modified={hasOverride('color')}
                        onReset={() => setOverrideProp('color', '')}
                        onChange={(v) => setOverrideProp('color', v)}
                      />
                    </div>
                    </Section>
                  )}

                  {/* Layout & Position */}
                  <Section title={es ? 'Posición y layout' : 'Layout & Position'}>
                    <div className="grid grid-cols-2 gap-1.5">
                      <SelectField label="Position" value={getOverrideOrComputed('position')} options={['static', 'relative', 'absolute', 'fixed', 'sticky']} modified={hasOverride('position')} onReset={() => setOverrideProp('position', '')} onChange={(v) => setOverrideProp('position', v)} />
                      <SelectField label="Display" value={getOverrideOrComputed('display')} options={['block', 'flex', 'inline-flex', 'grid', 'inline-block', 'none']} modified={hasOverride('display')} onReset={() => setOverrideProp('display', '')} onChange={(v) => setOverrideProp('display', v)} />
                      <UnitField label="Top" value={getOverrideOrComputed('top')} allowAuto modified={hasOverride('top')} onReset={() => setOverrideProp('top', '')} onChange={(v) => setOverrideProp('top', v)} />
                      <UnitField label="Left" value={getOverrideOrComputed('left')} allowAuto modified={hasOverride('left')} onReset={() => setOverrideProp('left', '')} onChange={(v) => setOverrideProp('left', v)} />
                      <UnitField label="Right" value={getOverrideOrComputed('right')} allowAuto modified={hasOverride('right')} onReset={() => setOverrideProp('right', '')} onChange={(v) => setOverrideProp('right', v)} />
                      <UnitField label="Bottom" value={getOverrideOrComputed('bottom')} allowAuto modified={hasOverride('bottom')} onReset={() => setOverrideProp('bottom', '')} onChange={(v) => setOverrideProp('bottom', v)} />
                      <UnitField label="Gap" value={getOverrideOrComputed('gap')} modified={hasOverride('gap')} onReset={() => setOverrideProp('gap', '')} onChange={(v) => setOverrideProp('gap', v)} />
                      <SelectField label="Align" value={getOverrideOrComputed('align-items')} options={['normal', 'stretch', 'center', 'flex-start', 'flex-end']} modified={hasOverride('align-items')} onReset={() => setOverrideProp('align-items', '')} onChange={(v) => setOverrideProp('align-items', v)} />
                    </div>
                  </Section>

                  {/* Size */}
                  <Section title={es ? 'Tamaño' : 'Size'}>
                    <div className="grid grid-cols-2 gap-1.5">
                      <UnitField label="Width" value={getOverrideOrComputed('width')} allowAuto modified={hasOverride('width')} onReset={() => setOverrideProp('width', '')} onChange={(v) => setOverrideProp('width', v)} />
                      <UnitField label="Height" value={getOverrideOrComputed('height')} allowAuto modified={hasOverride('height')} onReset={() => setOverrideProp('height', '')} onChange={(v) => setOverrideProp('height', v)} />
                    </div>
                  </Section>

                  {/* Spacing */}
                  <Section title="Padding">
                    <div className="grid grid-cols-2 gap-1.5">
                      <UnitField label="Top" value={getOverrideOrComputed('padding-top')} modified={hasOverride('padding-top')} onReset={() => setOverrideProp('padding-top', '')} onChange={(v) => setOverrideProp('padding-top', v)} />
                      <UnitField label="Right" value={getOverrideOrComputed('padding-right')} modified={hasOverride('padding-right')} onReset={() => setOverrideProp('padding-right', '')} onChange={(v) => setOverrideProp('padding-right', v)} />
                      <UnitField label="Bottom" value={getOverrideOrComputed('padding-bottom')} modified={hasOverride('padding-bottom')} onReset={() => setOverrideProp('padding-bottom', '')} onChange={(v) => setOverrideProp('padding-bottom', v)} />
                      <UnitField label="Left" value={getOverrideOrComputed('padding-left')} modified={hasOverride('padding-left')} onReset={() => setOverrideProp('padding-left', '')} onChange={(v) => setOverrideProp('padding-left', v)} />
                    </div>
                  </Section>
                  <Section title="Margin">
                    <div className="grid grid-cols-2 gap-1.5">
                      <UnitField label="Top" value={getOverrideOrComputed('margin-top')} allowAuto modified={hasOverride('margin-top')} onReset={() => setOverrideProp('margin-top', '')} onChange={(v) => setOverrideProp('margin-top', v)} />
                      <UnitField label="Right" value={getOverrideOrComputed('margin-right')} allowAuto modified={hasOverride('margin-right')} onReset={() => setOverrideProp('margin-right', '')} onChange={(v) => setOverrideProp('margin-right', v)} />
                      <UnitField label="Bottom" value={getOverrideOrComputed('margin-bottom')} allowAuto modified={hasOverride('margin-bottom')} onReset={() => setOverrideProp('margin-bottom', '')} onChange={(v) => setOverrideProp('margin-bottom', v)} />
                      <UnitField label="Left" value={getOverrideOrComputed('margin-left')} allowAuto modified={hasOverride('margin-left')} onReset={() => setOverrideProp('margin-left', '')} onChange={(v) => setOverrideProp('margin-left', v)} />
                    </div>
                  </Section>

                  {/* Background & Borders */}
                  <Section title={es ? 'Fondo y bordes' : 'Background & Borders'}>
                    <div className="space-y-1.5">
                      <ColorRow label={es ? 'Fondo' : 'Background'} value={getOverrideOrComputed('background-color')} modified={hasOverride('background-color')} onReset={() => setOverrideProp('background-color', '')} onChange={(v) => setOverrideProp('background-color', v)} />
                      <ColorRow label={es ? 'Borde' : 'Border color'} value={getOverrideOrComputed('border-color')} modified={hasOverride('border-color')} onReset={() => setOverrideProp('border-color', '')} onChange={(v) => setOverrideProp('border-color', v)} />
                      <div className="grid grid-cols-2 gap-1.5">
                        <UnitField label="Radius" value={getOverrideOrComputed('border-radius')} modified={hasOverride('border-radius')} onReset={() => setOverrideProp('border-radius', '')} onChange={(v) => setOverrideProp('border-radius', v)} />
                        <UnitField label="Border W" value={getOverrideOrComputed('border-width')} modified={hasOverride('border-width')} onReset={() => setOverrideProp('border-width', '')} onChange={(v) => setOverrideProp('border-width', v)} />
                      </div>
                      <RangeRow
                        label={es ? 'Opacidad' : 'Opacity'}
                        value={parseFloat(getOverrideOrComputed('opacity')) || 1}
                        min={0}
                        max={1}
                        step={0.05}
                        unit=""
                        modified={hasOverride('opacity')}
                        onReset={() => setOverrideProp('opacity', '')}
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
                  <ColorRow label={es ? 'Fondo canvas' : 'Canvas bg'} value={tokens['--wc-canvas-bg']} modified={isTokenModified('--wc-canvas-bg')} onReset={() => setToken('--wc-canvas-bg', DEFAULT_TOKENS['--wc-canvas-bg'])} onChange={(v) => setToken('--wc-canvas-bg', v)} />
                  <ColorRow label={es ? 'Paneles' : 'Panel surface'} value={tokens['--wc-surface-panel']} modified={isTokenModified('--wc-surface-panel')} onReset={() => setToken('--wc-surface-panel', DEFAULT_TOKENS['--wc-surface-panel'])} onChange={(v) => setToken('--wc-surface-panel', v)} />
                  <ColorRow label={es ? 'Marco base' : 'Frame surface'} value={tokens['--wc-surface-frame']} modified={isTokenModified('--wc-surface-frame')} onReset={() => setToken('--wc-surface-frame', DEFAULT_TOKENS['--wc-surface-frame'])} onChange={(v) => setToken('--wc-surface-frame', v)} />
                  <ColorRow label={es ? 'Acento' : 'Accent'} value={tokens['--wc-accent']} modified={isTokenModified('--wc-accent')} onReset={() => setToken('--wc-accent', DEFAULT_TOKENS['--wc-accent'])} onChange={(v) => setToken('--wc-accent', v)} />
                  <ColorRow label={es ? 'Acento hover' : 'Accent hover'} value={tokens['--wc-accent-hover']} modified={isTokenModified('--wc-accent-hover')} onReset={() => setToken('--wc-accent-hover', DEFAULT_TOKENS['--wc-accent-hover'])} onChange={(v) => setToken('--wc-accent-hover', v)} />
                  <ColorRow label={es ? 'Texto principal' : 'Primary text'} value={tokens['--wc-text-primary']} modified={isTokenModified('--wc-text-primary')} onReset={() => setToken('--wc-text-primary', DEFAULT_TOKENS['--wc-text-primary'])} onChange={(v) => setToken('--wc-text-primary', v)} />
                  <ColorRow label={es ? 'Texto secundario' : 'Secondary text'} value={tokens['--wc-text-secondary']} modified={isTokenModified('--wc-text-secondary')} onReset={() => setToken('--wc-text-secondary', DEFAULT_TOKENS['--wc-text-secondary'])} onChange={(v) => setToken('--wc-text-secondary', v)} />
                </div>
              </Section>

              {/* Typography & Custom Fonts */}
              <Section title={es ? 'Tipografía y fuentes' : 'Typography & Fonts'}>
                <div className="space-y-2">
                  <div>
                    <FieldLabel
                      label={es ? 'Fuente global' : 'Global font family'}
                      modified={isTokenModified('--wc-font-family')}
                      onReset={() => setToken('--wc-font-family', DEFAULT_TOKENS['--wc-font-family'])}
                    />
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

                  <div className="grid grid-cols-2 gap-1.5">
                    <UnitField label={es ? 'Título panel' : 'Title size'} value={tokens['--wc-title-size']} modified={isTokenModified('--wc-title-size')} onReset={() => setToken('--wc-title-size', DEFAULT_TOKENS['--wc-title-size'])} onChange={(v) => setToken('--wc-title-size', v)} />
                    <UnitField label={es ? 'Sección' : 'Section size'} value={tokens['--wc-section-title-size']} modified={isTokenModified('--wc-section-title-size')} onReset={() => setToken('--wc-section-title-size', DEFAULT_TOKENS['--wc-section-title-size'])} onChange={(v) => setToken('--wc-section-title-size', v)} />
                    <UnitField label={es ? 'Texto base' : 'Body size'} value={tokens['--wc-body-size']} modified={isTokenModified('--wc-body-size')} onReset={() => setToken('--wc-body-size', DEFAULT_TOKENS['--wc-body-size'])} onChange={(v) => setToken('--wc-body-size', v)} />
                    <UnitField label={es ? 'Meta / etiquetas' : 'Meta size'} value={tokens['--wc-meta-size']} modified={isTokenModified('--wc-meta-size')} onReset={() => setToken('--wc-meta-size', DEFAULT_TOKENS['--wc-meta-size'])} onChange={(v) => setToken('--wc-meta-size', v)} />
                    <UnitField label={es ? 'Interlineado' : 'Line height'} value={tokens['--wc-line-height']} allowUnitless modified={isTokenModified('--wc-line-height')} onReset={() => setToken('--wc-line-height', DEFAULT_TOKENS['--wc-line-height'])} onChange={(v) => setToken('--wc-line-height', v)} />
                    <UnitField label={es ? 'Espaciado letras' : 'Letter spacing'} value={tokens['--wc-letter-spacing']} modified={isTokenModified('--wc-letter-spacing')} onReset={() => setToken('--wc-letter-spacing', DEFAULT_TOKENS['--wc-letter-spacing'])} onChange={(v) => setToken('--wc-letter-spacing', v)} />
                  </div>
                </div>
              </Section>

              {/* Spacing & Radii */}
              <Section title={es ? 'Espacios y radios' : 'Spacing & Radii'}>
                <div className="space-y-2">
                  <div className="grid grid-cols-3 gap-1.5">
                    <UnitField label={es ? 'Pad botón X' : 'Btn pad X'} value={tokens['--wc-btn-pad-x']} modified={isTokenModified('--wc-btn-pad-x')} onReset={() => setToken('--wc-btn-pad-x', DEFAULT_TOKENS['--wc-btn-pad-x'])} onChange={(v) => setToken('--wc-btn-pad-x', v)} />
                    <UnitField label={es ? 'Pad botón Y' : 'Btn pad Y'} value={tokens['--wc-btn-pad-y']} modified={isTokenModified('--wc-btn-pad-y')} onReset={() => setToken('--wc-btn-pad-y', DEFAULT_TOKENS['--wc-btn-pad-y'])} onChange={(v) => setToken('--wc-btn-pad-y', v)} />
                    <UnitField label={es ? 'Gap UI' : 'UI gap'} value={tokens['--wc-ui-gap']} modified={isTokenModified('--wc-ui-gap')} onReset={() => setToken('--wc-ui-gap', DEFAULT_TOKENS['--wc-ui-gap'])} onChange={(v) => setToken('--wc-ui-gap', v)} />
                  </div>
                  <label className="flex items-center gap-2 text-[10px] text-zinc-400 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={syncRadii}
                      onChange={(e) => setSyncRadii(e.target.checked)}
                      className="accent-blue-500"
                    />
                    <span>{es ? 'Sincronizar radios anidados' : 'Sync nested border-radius'}</span>
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    <UnitField label={es ? 'Radio ext.' : 'Outer rad.'} value={tokens['--wc-radius-outer']} modified={isTokenModified('--wc-radius-outer')} onReset={() => setToken('--wc-radius-outer', DEFAULT_TOKENS['--wc-radius-outer'])} onChange={(v) => setToken('--wc-radius-outer', v)} />
                    <UnitField label={es ? 'Tarjetas' : 'Card rad.'} value={tokens['--wc-radius-card']} modified={isTokenModified('--wc-radius-card')} onReset={() => setToken('--wc-radius-card', DEFAULT_TOKENS['--wc-radius-card'])} onChange={(v) => setToken('--wc-radius-card', v)} />
                    <UnitField label={es ? 'Controles' : 'Control rad.'} value={tokens['--wc-radius-control']} modified={isTokenModified('--wc-radius-control')} onReset={() => setToken('--wc-radius-control', DEFAULT_TOKENS['--wc-radius-control'])} onChange={(v) => setToken('--wc-radius-control', v)} />
                  </div>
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

const Section: React.FC<{
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}> = ({ title, defaultOpen = true, children }) => {
  const [sectionOpen, setSectionOpen] = useState(defaultOpen);
  return (
    <div className="space-y-1.5">
      <button
        type="button"
        onClick={() => setSectionOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 hover:text-zinc-200 border-b border-white/[0.06] pb-1 cursor-pointer transition-colors"
      >
        <span className="flex items-center gap-1 min-w-0">
          {sectionOpen ? (
            <ChevronDown className="w-3 h-3 shrink-0 text-zinc-500" />
          ) : (
            <ChevronRight className="w-3 h-3 shrink-0 text-zinc-500" />
          )}
          <span className="truncate">{title}</span>
        </span>
      </button>
      {sectionOpen && children}
    </div>
  );
};

const ResetButton: React.FC<{
  modified?: boolean;
  onReset?: () => void;
  title?: string;
}> = ({ modified = false, onReset, title = 'Reset' }) => {
  if (!onReset) return null;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onReset();
      }}
      title={title}
      className={`p-0.5 rounded transition-colors cursor-pointer shrink-0 ${
        modified
          ? 'text-blue-400 hover:text-blue-200 hover:bg-blue-500/20'
          : 'text-zinc-600 hover:text-zinc-200 hover:bg-white/10'
      }`}
    >
      <RotateCcw className="w-2.5 h-2.5" />
    </button>
  );
};

const FieldLabel: React.FC<{
  label: string;
  modified?: boolean;
  onReset?: () => void;
}> = ({ label, modified, onReset }) => (
  <span className="flex items-center justify-between gap-1 text-[9px] text-zinc-500 mb-0.5 min-w-0">
    <span className={`truncate ${modified ? 'text-blue-300 font-medium' : ''}`}>{label}</span>
    <ResetButton modified={modified} onReset={onReset} title={`Reset ${label}`} />
  </span>
);

const ColorRow: React.FC<{
  label: string;
  value: string;
  modified?: boolean;
  onReset?: () => void;
  onChange: (val: string) => void;
}> = ({ label, value, modified, onReset, onChange }) => (
  <div className="flex items-center justify-between gap-2">
    <span className={`text-[10px] truncate ${modified ? 'text-blue-300 font-medium' : 'text-zinc-400'}`}>
      {label}
    </span>
    <div className="flex items-center gap-1 shrink-0">
      <ResetButton modified={modified} onReset={onReset} title={`Reset ${label}`} />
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
  modified?: boolean;
  onReset?: () => void;
  onChange: (val: number) => void;
}> = ({ label, value, min, max, step = 1, unit, modified, onReset, onChange }) => (
  <div className="flex items-center gap-1.5">
    <span className={`text-[10px] w-20 truncate shrink-0 ${modified ? 'text-blue-300 font-medium' : 'text-zinc-400'}`}>
      {label}
    </span>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={Number.isFinite(value) ? value : min}
      onChange={(e) => onChange(Number(e.target.value))}
      className="flex-1 accent-blue-500 h-1 cursor-pointer"
    />
    <span className="text-[10px] font-mono text-zinc-300 w-8 text-right shrink-0">
      {value}{unit}
    </span>
    <ResetButton modified={modified} onReset={onReset} title={`Reset ${label}`} />
  </div>
);

const CSS_UNITS = ['px', '%', 'em', 'rem', 'vw', 'vh', 'ch', 'vmin', 'vmax'] as const;

function splitCssUnit(raw: string, allowUnitless = false): { num: string; unit: string } {
  const trimmed = (raw || '').trim();
  if (!trimmed) return { num: '', unit: allowUnitless ? '' : 'px' };
  if (trimmed === 'auto' || trimmed === 'normal' || trimmed === 'none') {
    return { num: '', unit: 'auto' };
  }
  const m = trimmed.match(/^(-?\d*\.?\d+)\s*([a-z%]*)$/i);
  if (m) {
    const unit = m[2].toLowerCase();
    return {
      num: m[1],
      unit: unit || (allowUnitless ? '' : 'px'),
    };
  }
  return { num: trimmed, unit: allowUnitless ? '' : 'px' };
}

const UnitField: React.FC<{
  label: string;
  value: string;
  allowAuto?: boolean;
  allowUnitless?: boolean;
  modified?: boolean;
  onReset?: () => void;
  onChange: (val: string) => void;
}> = ({ label, value, allowAuto = false, allowUnitless = false, modified, onReset, onChange }) => {
  const parsed = splitCssUnit(value, allowUnitless);
  const [draftNum, setDraftNum] = useState(parsed.num);
  const [unit, setUnit] = useState(parsed.unit);
  const isFocusedRef = useRef(false);

  useEffect(() => {
    if (isFocusedRef.current) return;
    const p = splitCssUnit(value, allowUnitless);
    setDraftNum(p.num);
    setUnit(p.unit);
  }, [value, allowUnitless]);

  const applyLive = (nextNum: string, nextUnit: string, normalizeDraft = false) => {
    const trimmed = nextNum.trim();
    if (nextUnit === 'auto') {
      onChange('auto');
      return;
    }
    if (!trimmed) {
      if (normalizeDraft) onChange('');
      return;
    }
    // If user typed a value with an inline unit (e.g. "1.5rem" or "50%"), respect it directly
    const inlineMatch = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*(px|%|em|rem|vw|vh|ch|vmin|vmax)$/i);
    if (inlineMatch) {
      const inlineUnit = inlineMatch[2].toLowerCase();
      if (normalizeDraft) setDraftNum(inlineMatch[1]);
      setUnit(inlineUnit);
      onChange(`${inlineMatch[1]}${inlineUnit}`);
      return;
    }
    // Bare complete number -> apply immediately in real time (auto-px unless unitless allowed)
    if (/^-?\d+(?:\.\d+)?$/.test(trimmed)) {
      const finalUnit = nextUnit || (allowUnitless ? '' : 'px');
      onChange(`${trimmed}${finalUnit}`);
      return;
    }
    if (normalizeDraft) {
      onChange(trimmed);
    }
  };

  const unitOptions = [
    ...(allowUnitless ? [{ value: '', label: '—' }] : []),
    ...CSS_UNITS.map((u) => ({ value: u, label: u })),
    ...(allowAuto ? [{ value: 'auto', label: 'auto' }] : []),
  ];

  return (
    <label className="block min-w-0">
      <FieldLabel label={label} modified={modified} onReset={onReset} />
      <div className="flex items-stretch bg-black/40 border border-white/10 focus-within:border-blue-500 rounded overflow-hidden">
        <input
          type="text"
          value={unit === 'auto' ? 'auto' : draftNum}
          disabled={unit === 'auto'}
          placeholder={allowUnitless ? '1.4' : '0'}
          onFocus={() => {
            isFocusedRef.current = true;
          }}
          onChange={(e) => {
            const v = e.target.value;
            setDraftNum(v);
            applyLive(v, unit, false);
          }}
          onBlur={() => {
            isFocusedRef.current = false;
            applyLive(draftNum, unit, true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              isFocusedRef.current = false;
              applyLive(draftNum, unit, true);
              (e.target as HTMLInputElement).blur();
            } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              const cur = parseFloat(draftNum);
              if (Number.isFinite(cur) && unit !== 'auto') {
                e.preventDefault();
                const delta = (e.shiftKey ? 10 : 1) * (e.key === 'ArrowUp' ? 1 : -1);
                const next = String(Math.round((cur + delta) * 100) / 100);
                setDraftNum(next);
                applyLive(next, unit, false);
              }
            }
          }}
          className="flex-1 min-w-0 w-full bg-transparent px-1.5 py-1 text-[10px] font-mono text-zinc-200 focus:outline-none disabled:text-zinc-500"
        />
        <select
          value={unitOptions.some((o) => o.value === unit) ? unit : allowUnitless ? '' : 'px'}
          onChange={(e) => {
            const nextUnit = e.target.value;
            setUnit(nextUnit);
            applyLive(draftNum, nextUnit, true);
          }}
          className="bg-white/[0.06] hover:bg-white/10 border-l border-white/10 px-1 py-0.5 text-[9px] font-mono text-zinc-300 focus:outline-none cursor-pointer shrink-0"
        >
          {unitOptions.map((opt) => (
            <option key={opt.label} value={opt.value} className="bg-[#1b1b1f]">
              {opt.label}
            </option>
          ))}
        </select>
      </div>
    </label>
  );
};

const SelectField: React.FC<{
  label: string;
  value: string;
  options: string[];
  modified?: boolean;
  onReset?: () => void;
  onChange: (val: string) => void;
}> = ({ label, value, options, modified, onReset, onChange }) => (
  <label className="block min-w-0">
    <FieldLabel label={label} modified={modified} onReset={onReset} />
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
  // 1. Instant local cache paint (zero flash)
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

  // 2. Sync authoritative global Dev Mode theme from server (works across any browser/incognito)
  fetch('/api/dev-theme')
    .then(async (r) => {
      if (!r.ok) return null;
      const ct = r.headers.get('content-type') || '';
      if (!ct.includes('application/json')) return null;
      return (await r.json()) as {
        tokens?: Record<string, string>;
        overrides?: ElementOverrides;
        customFonts?: CustomFontRecord[];
        updatedAt?: string;
      };
    })
    .then((remote) => {
      if (!remote || !remote.updatedAt) return;
      if (Array.isArray(remote.customFonts)) {
        applyCustomFontsStyleTag(remote.customFonts);
        try {
          localStorage.setItem(CUSTOM_FONTS_STORAGE_KEY, JSON.stringify(remote.customFonts));
        } catch {
          // ignore
        }
      }
      if (remote.tokens && Object.keys(remote.tokens).length > 0) {
        const merged = { ...DEFAULT_TOKENS, ...remote.tokens };
        applyTokensToRoot(merged);
        try {
          localStorage.setItem(TOKENS_STORAGE_KEY, JSON.stringify(merged));
        } catch {
          // ignore
        }
      }
      if (remote.overrides && typeof remote.overrides === 'object') {
        applyOverridesStyleTag(remote.overrides);
        try {
          localStorage.setItem(OVERRIDES_STORAGE_KEY, JSON.stringify(remote.overrides));
        } catch {
          // ignore
        }
      }
    })
    .catch(() => {
      // Offline/local fallback keeps cached localStorage theme
    });
}
