import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AtSign, ImagePlus, MoreHorizontal, Pencil, Search, Smile, SmilePlus, Trash2, X, ZoomIn, ZoomOut } from 'lucide-react';
import { getCachedEmojiData, loadEmojiData, type EmojiCategory, type EmojiItem } from '../data/emojis';

export function useDraftStorage(key: string): [string, (val: string) => void, () => void] {
  const [value, setValue] = React.useState<string>(() => {
    try {
      return localStorage.getItem(key) || '';
    } catch {
      return '';
    }
  });

  React.useEffect(() => {
    try {
      setValue(localStorage.getItem(key) || '');
    } catch {
      setValue('');
    }
  }, [key]);

  const setDraft = React.useCallback(
    (next: string) => {
      setValue(next);
      try {
        if (next) {
          localStorage.setItem(key, next);
        } else {
          localStorage.removeItem(key);
        }
      } catch {
        // ignore storage quota errors
      }
    },
    [key],
  );

  const clearDraft = React.useCallback(() => {
    setValue('');
    try {
      localStorage.removeItem(key);
    } catch {
      // ignore
    }
  }, [key]);

  return [value, setDraft, clearDraft];
}

export function getActiveMentionQuery(text: string): string | null {
  const match = text.match(/(?:^|\s)@([^\s@]*)$/);
  return match ? match[1] : null;
}

export function applyMentionSelection(text: string, authorName: string): string {
  return text.replace(/(^|\s)@([^\s@]*)$/, `$1@${authorName} `);
}

function flagEmojiToCode(emoji: string): string | null {
  const chars = Array.from(emoji);
  if (chars.length !== 2) return null;
  const c0 = chars[0].codePointAt(0);
  const c1 = chars[1].codePointAt(0);
  if (
    c0 === undefined ||
    c1 === undefined ||
    c0 < 0x1f1e6 ||
    c0 > 0x1f1ff ||
    c1 < 0x1f1e6 ||
    c1 > 0x1f1ff
  ) {
    return null;
  }
  return String.fromCharCode(c0 - 0x1f1e6 + 97) + String.fromCharCode(c1 - 0x1f1e6 + 97);
}

const FLAG_EMOJI_RE = /([\u{1F1E6}-\u{1F1FF}]{2})/gu;

export const EmojiGlyph: React.FC<{ char: string; className?: string }> = ({
  char,
  className = 'w-5 h-3.5',
}) => {
  const code = flagEmojiToCode(char);
  if (!code) return <>{char}</>;
  return (
    <img
      src={`https://flagcdn.com/${code}.svg`}
      alt={char}
      loading="lazy"
      draggable={false}
      className={`inline-block rounded-[2px] object-cover align-middle shrink-0 ${className}`}
    />
  );
};

function renderFlagsInText(text: string, keyPrefix: number): React.ReactNode {
  const chunks = text.split(FLAG_EMOJI_RE);
  if (chunks.length === 1) return text;
  return chunks.map((chunk, i) =>
    flagEmojiToCode(chunk) ? (
      <EmojiGlyph key={`${keyPrefix}-f-${i}`} char={chunk} className="w-4 h-3 -mt-0.5 mx-[1px]" />
    ) : (
      <React.Fragment key={`${keyPrefix}-t-${i}`}>{chunk}</React.Fragment>
    ),
  );
}

export function renderTextWithMentions(text: string): React.ReactNode {
  const parts = text.split(/(@[A-Za-zÀ-ÿ0-9_.-]+(?:\s[A-Za-zÀ-ÿ0-9_.-]+)?)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('@') && part.length > 1) {
      return (
        <span
          key={idx}
          className="inline-block px-1 py-0.2 rounded bg-blue-500/20 text-blue-300 font-medium"
        >
          {part}
        </span>
      );
    }
    return <React.Fragment key={idx}>{renderFlagsInText(part, idx)}</React.Fragment>;
  });
}

interface MentionDropdownProps {
  query: string | null;
  suggestions: string[];
  onSelect: (name: string) => void;
}

export const MentionDropdown: React.FC<MentionDropdownProps> = ({
  query,
  suggestions,
  onSelect,
}) => {
  if (query === null) return null;
  const filtered = suggestions.filter((name) =>
    name.toLowerCase().includes(query.toLowerCase()),
  );
  if (filtered.length === 0) return null;

  return (
    <div className="mb-1.5 bg-[#1e1e1e] border border-white/15 rounded-lg shadow-xl p-1 max-h-28 overflow-y-auto">
      <div className="px-2 py-0.5 text-[10px] text-zinc-500 uppercase tracking-wider">
        Mencionar
      </div>
      {filtered.map((name) => (
        <button
          key={name}
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            onSelect(name);
          }}
          className="w-full text-left px-2 py-1 rounded text-xs text-zinc-200 hover:bg-blue-600 hover:text-white cursor-pointer truncate"
        >
          @{name}
        </button>
      ))}
    </div>
  );
};

const EmojiPickerPopover: React.FC<{
  anchorRef: React.RefObject<HTMLElement | null>;
  onSelect: (emoji: string) => void;
  onClose: () => void;
  placement?: 'top' | 'bottom';
  align?: 'left' | 'right';
  quickRow?: string[];
}> = ({ anchorRef, onSelect, onClose, placement = 'bottom', align = 'left', quickRow }) => {
  const popRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [data, setData] = useState<{ categories: EmojiCategory[]; all: EmojiItem[] } | null>(() =>
    getCachedEmojiData(),
  );
  const [activeCat, setActiveCat] = useState('people');
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  useEffect(() => {
    if (data) return;
    let alive = true;
    loadEmojiData().then((loaded) => {
      if (alive) setData(loaded);
    });
    return () => {
      alive = false;
    };
  }, [data]);

  useEffect(() => {
    const updatePos = () => {
      const rect = anchorRef.current?.getBoundingClientRect();
      if (!rect) return;
      const width = 296;
      const height = 312;
      let left = align === 'right' ? rect.right - width : rect.left;
      left = Math.max(8, Math.min(window.innerWidth - width - 8, left));
      let top = placement === 'top' ? rect.top - height - 6 : rect.bottom + 6;
      if (top + height > window.innerHeight - 8) {
        top = Math.max(8, rect.top - height - 6);
      } else if (top < 8) {
        top = Math.min(window.innerHeight - height - 8, rect.bottom + 6);
      }
      setPos({ top, left });
    };
    updatePos();
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (anchorRef.current?.contains(target) || popRef.current?.contains(target)) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', updatePos, true);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', updatePos, true);
    };
  }, [anchorRef, align, placement, onClose]);

  const filtered = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    if (!q) {
      return data.categories.find((c) => c.id === activeCat)?.emojis || [];
    }
    return data.all.filter((item) => item.keywords.includes(q) || item.char === q);
  }, [data, query, activeCat]);

  return createPortal(
    <div
      ref={popRef}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      style={{ top: pos.top, left: pos.left, width: 296 }}
      className="wc-popover-in fixed z-[9999] rounded-xl bg-[#1e1e22] border border-white/15 shadow-2xl overflow-hidden text-white"
    >
      {quickRow && quickRow.length > 0 && !query.trim() && (
        <div className="flex items-center justify-between px-2 pt-2 pb-1.5 border-b border-white/[0.08]">
          {quickRow.map((em) => (
            <button
              key={`q-${em}`}
              type="button"
              onClick={() => {
                onSelect(em);
                onClose();
              }}
              className="w-7 h-7 flex items-center justify-center rounded-md text-sm hover:bg-white/10 cursor-pointer transition-transform active:scale-90"
            >
              {em}
            </button>
          ))}
        </div>
      )}

      <div className="px-2 pt-2 pb-1.5">
        <div className="flex items-center gap-1.5 bg-black/35 border border-white/10 focus-within:border-[#0d99ff] rounded-lg px-2 py-1">
          <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search emoji (flag, smile, heart...)"
            className="w-full bg-transparent text-xs text-white placeholder:text-zinc-500 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {!query.trim() && data && (
        <div className="flex items-center gap-0.5 px-1.5 pb-1.5 border-b border-white/[0.08]">
          {data.categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              title={`${cat.labelEs} / ${cat.labelEn}`}
              onClick={() => setActiveCat(cat.id)}
              className={`flex-1 h-7 flex items-center justify-center rounded-md text-sm cursor-pointer transition-colors ${
                activeCat === cat.id
                  ? 'bg-white/15 ring-1 ring-white/15'
                  : 'hover:bg-white/[0.08] opacity-75 hover:opacity-100'
              }`}
            >
              {cat.icon}
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-8 gap-0.5 p-2 h-52 overflow-y-auto overscroll-contain">
        {!data ? (
          <div className="col-span-8 flex items-center justify-center text-[11px] text-zinc-400">
            Cargando emojis...
          </div>
        ) : filtered.length === 0 ? (
          <div className="col-span-8 py-6 text-center text-[11px] text-zinc-500">
            Sin resultados / No matches
          </div>
        ) : (
          filtered.map((item) => (
            <button
              key={item.char}
              type="button"
              title={item.name}
              onClick={() => {
                onSelect(item.char);
                onClose();
              }}
              className="w-8 h-8 flex items-center justify-center rounded-md text-base hover:bg-white/12 cursor-pointer transition-transform active:scale-90"
            >
              <EmojiGlyph char={item.char} className="w-5 h-3.5" />
            </button>
          ))
        )}
      </div>
    </div>,
    document.body,
  );
};

export function compressCommentImage(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : null;
      if (!result) {
        resolve(null);
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxW = 800;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        try {
          resolve(canvas.toDataURL('image/jpeg', 0.78));
        } catch {
          resolve(result);
        }
      };
      img.onerror = () => resolve(null);
      img.src = result;
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

interface CommentRichToolbarProps {
  onInsertEmoji: (emoji: string) => void;
  onAddImage: (dataUrl: string) => void;
  onInsertMention: () => void;
}

export const CommentRichToolbar: React.FC<CommentRichToolbarProps> = ({
  onInsertEmoji,
  onAddImage,
  onInsertMention,
}) => {
  const [emojiOpen, setEmojiOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const emojiBtnRef = useRef<HTMLButtonElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const dataUrl = await compressCommentImage(file);
    if (dataUrl) onAddImage(dataUrl);
  };

  return (
    <div className="relative flex items-center gap-0.5 shrink-0">
      <button
        ref={emojiBtnRef}
        type="button"
        title="Insertar emoji"
        onClick={() => setEmojiOpen((v) => !v)}
        className="p-1.5 rounded-md text-zinc-300 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
      >
        <Smile className="w-4 h-4" />
      </button>
      <button
        type="button"
        title="Mencionar (@)"
        onClick={onInsertMention}
        className="p-1.5 rounded-md text-zinc-300 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
      >
        <AtSign className="w-4 h-4" />
      </button>
      <button
        type="button"
        title="Adjuntar imagen"
        onClick={() => fileRef.current?.click()}
        className="p-1.5 rounded-md text-zinc-300 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
      >
        <ImagePlus className="w-4 h-4" />
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      {emojiOpen && (
        <EmojiPickerPopover
          anchorRef={emojiBtnRef}
          placement="top"
          align="left"
          onSelect={(em) => onInsertEmoji(em)}
          onClose={() => setEmojiOpen(false)}
        />
      )}
    </div>
  );
};

const CommentImageLightbox: React.FC<{
  src: string;
  onClose: () => void;
}> = ({ src, onClose }) => {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  const clampScale = (v: number) => Math.min(5, Math.max(0.25, Number(v.toFixed(2))));

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      } else if (e.key === '+' || e.key === '=') {
        setScale((s) => clampScale(s * 1.2));
      } else if (e.key === '-') {
        setScale((s) => clampScale(s / 1.2));
      } else if (e.key === '0') {
        setScale(1);
        setOffset({ x: 0, y: 0 });
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    setScale((prev) => {
      const next = clampScale(prev * factor);
      if (next <= 1) setOffset({ x: 0, y: 0 });
      return next;
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLImageElement>) => {
    if (scale <= 1) return;
    e.stopPropagation();
    e.preventDefault();
    dragRef.current = { startX: e.clientX, startY: e.clientY, origX: offset.x, origY: offset.y };
    const onMove = (ev: PointerEvent) => {
      if (!dragRef.current) return;
      setOffset({
        x: dragRef.current.origX + (ev.clientX - dragRef.current.startX),
        y: dragRef.current.origY + (ev.clientY - dragRef.current.startY),
      });
    };
    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return createPortal(
    <div
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      onWheel={handleWheel}
      onContextMenu={(e) => e.stopPropagation()}
      className="fixed inset-0 z-[10000] bg-black/90 backdrop-blur-sm flex items-center justify-center overflow-hidden select-none"
    >
      <button
        type="button"
        title="Cerrar (Esc)"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer transition-colors z-10"
      >
        <X className="w-5 h-5" />
      </button>

      <img
        src={src}
        alt=""
        draggable={false}
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (scale > 1) {
            setScale(1);
            setOffset({ x: 0, y: 0 });
          } else {
            setScale(2);
          }
        }}
        onPointerDown={handlePointerDown}
        style={{
          transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
          cursor: scale > 1 ? 'grab' : 'default',
        }}
        className="max-w-[92vw] max-h-[88vh] object-contain transition-transform duration-100 ease-out"
      />

      <div
        onClick={(e) => e.stopPropagation()}
        className="absolute bottom-5 left-1/2 -translate-x-1/2 flex items-center gap-1 px-2 py-1.5 rounded-full bg-[#1e1e22]/95 border border-white/15 shadow-2xl text-white z-10"
      >
        <button
          type="button"
          title="Alejar (-)"
          onClick={() =>
            setScale((s) => {
              const next = clampScale(s / 1.2);
              if (next <= 1) setOffset({ x: 0, y: 0 });
              return next;
            })
          }
          className="p-1.5 rounded-full hover:bg-white/15 text-zinc-200 hover:text-white cursor-pointer transition-colors"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          type="button"
          title="Restablecer (0)"
          onClick={() => {
            setScale(1);
            setOffset({ x: 0, y: 0 });
          }}
          className="min-w-[48px] text-center font-mono text-xs text-zinc-200 hover:text-white px-1 py-0.5 rounded hover:bg-white/10 cursor-pointer"
        >
          {Math.round(scale * 100)}%
        </button>
        <button
          type="button"
          title="Acercar (+)"
          onClick={() => setScale((s) => clampScale(s * 1.2))}
          className="p-1.5 rounded-full hover:bg-white/15 text-zinc-200 hover:text-white cursor-pointer transition-colors"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
      </div>
    </div>,
    document.body,
  );
};

export const CommentImageDraftStrip: React.FC<{
  images: string[];
  onRemove: (idx: number) => void;
}> = ({ images, onRemove }) => {
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  if (images.length === 0) return null;
  return (
    <>
      <div className="flex flex-wrap items-end gap-1.5 mb-2">
        {images.map((src, idx) => (
          <div
            key={idx}
            className="relative group/img rounded-md overflow-hidden border border-white/15 bg-black/30"
          >
            <img
              src={src}
              alt=""
              onClick={(e) => {
                e.stopPropagation();
                setPreviewSrc(src);
              }}
              className="block max-h-14 max-w-[120px] w-auto h-auto object-contain cursor-pointer"
            />
            <button
              type="button"
              onClick={() => onRemove(idx)}
              className="absolute top-0.5 right-0.5 p-0.5 rounded-full bg-black/75 text-white hover:bg-red-600 cursor-pointer"
            >
              <X className="w-2.5 h-2.5" />
            </button>
          </div>
        ))}
      </div>
      {previewSrc && (
        <CommentImageLightbox src={previewSrc} onClose={() => setPreviewSrc(null)} />
      )}
    </>
  );
};

export const CommentImageList: React.FC<{ images?: string[] }> = ({ images }) => {
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  if (!images || images.length === 0) return null;
  return (
    <>
      <div className="flex flex-wrap items-start gap-1.5 mt-1.5 mb-2">
        {images.map((src, idx) => (
          <button
            key={idx}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setPreviewSrc(src);
            }}
            className="block rounded-md overflow-hidden border border-white/10 bg-black/30 hover:border-blue-400 transition-colors cursor-pointer"
          >
            <img
              src={src}
              alt=""
              className="block max-w-[160px] max-h-28 w-auto h-auto object-contain"
            />
          </button>
        ))}
      </div>
      {previewSrc && (
        <CommentImageLightbox src={previewSrc} onClose={() => setPreviewSrc(null)} />
      )}
    </>
  );
};

const REACTION_EMOJIS = ['👍', '❤️', '🔥', '🎉', '✅', '👀', '😂', '🚀'];

export const CommentActionMenu: React.FC<{
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  editLabel: string;
  deleteLabel: string;
  onEdit: () => void;
  onDelete?: () => void;
}> = ({ open, onToggle, onClose, editLabel, deleteLabel, onEdit, onDelete }) => {
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; right: number }>({ top: 0, right: 0 });

  useEffect(() => {
    if (!open) return;
    const updatePos = () => {
      const rect = btnRef.current?.getBoundingClientRect();
      if (!rect) return;
      setPos({ top: rect.bottom + 4, right: Math.max(8, window.innerWidth - rect.right) });
    };
    updatePos();
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        btnRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      onClose();
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', updatePos, true);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', updatePos, true);
    };
  }, [open, onClose]);

  return (
    <div className="relative shrink-0">
      <button
        ref={btnRef}
        type="button"
        title={editLabel}
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
        className="p-0.5 rounded text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
      >
        <MoreHorizontal className="w-3.5 h-3.5" />
      </button>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
            style={{ top: pos.top, right: pos.right }}
            className="wc-popover-in fixed w-32 bg-[#1e1e22] border border-white/15 rounded-lg shadow-2xl p-1 z-[9999]"
          >
            <button
              type="button"
              onClick={() => {
                onEdit();
                onClose();
              }}
              className="w-full flex items-center gap-2 px-2 py-1 rounded text-xs text-zinc-200 hover:bg-white/10 cursor-pointer"
            >
              <Pencil className="w-3 h-3" />
              <span>{editLabel}</span>
            </button>
            {onDelete && (
              <button
                type="button"
                onClick={() => {
                  onDelete();
                  onClose();
                }}
                className="w-full flex items-center gap-2 px-2 py-1 rounded text-xs text-red-400 hover:bg-red-500/20 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>{deleteLabel}</span>
              </button>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
};

export const CommentReactionTrigger: React.FC<{
  onToggleReaction: (emoji: string) => void;
}> = ({ onToggleReaction }) => {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);

  return (
    <div className="relative shrink-0">
      <button
        ref={btnRef}
        type="button"
        title="Agregar reacción"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className={`inline-flex items-center justify-center w-6 h-5 rounded-full border border-white/10 bg-white/[0.04] text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer transition-opacity duration-150 ${
          open ? 'opacity-100' : 'opacity-0 group-hover/msg:opacity-100'
        }`}
      >
        <SmilePlus className="w-3 h-3" />
      </button>
      {open && (
        <EmojiPickerPopover
          anchorRef={btnRef}
          placement="bottom"
          align="right"
          quickRow={REACTION_EMOJIS}
          onSelect={(em) => onToggleReaction(em)}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
};

export const CommentReactionsBar: React.FC<{
  reactions?: Record<string, string[]>;
  currentUserName?: string;
  onToggleReaction: (emoji: string) => void;
}> = ({ reactions = {}, currentUserName = '', onToggleReaction }) => {
  const me = currentUserName.trim().toLowerCase();
  const entries = Object.entries(reactions).filter(([, users]) => users.length > 0);
  if (entries.length === 0) return null;

  return (
    <div className="relative flex flex-wrap items-center gap-1 mt-1.5">
      {entries.map(([emoji, users]) => {
        const reacted = me ? users.some((u) => u.trim().toLowerCase() === me) : false;
        return (
          <button
            key={emoji}
            type="button"
            title={users.join(', ')}
            onClick={(e) => {
              e.stopPropagation();
              onToggleReaction(emoji);
            }}
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[11px] border cursor-pointer transition-colors ${
              reacted
                ? 'bg-blue-500/20 border-blue-500/60 text-blue-200'
                : 'bg-white/[0.06] border-white/10 text-zinc-300 hover:bg-white/10'
            }`}
          >
            <span><EmojiGlyph char={emoji} className="w-4 h-3" /></span>
            <span className="font-mono text-[10px]">{users.length}</span>
          </button>
        );
      })}
    </div>
  );
};

export function toggleCommentReaction(
  reactions: Record<string, string[]> | undefined,
  emoji: string,
  userName: string,
): Record<string, string[]> {
  const cleanUser = userName.trim() || 'Anónimo';
  const next: Record<string, string[]> = { ...(reactions || {}) };
  const list = [...(next[emoji] || [])];
  const idx = list.findIndex((u) => u.trim().toLowerCase() === cleanUser.toLowerCase());
  if (idx >= 0) {
    list.splice(idx, 1);
  } else {
    list.push(cleanUser);
  }
  return list.length === 0 ? (delete next[emoji], next) : ((next[emoji] = list), next);
}

export function formatRelativeTime(iso: string, lang: 'en' | 'es' = 'es'): string {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - then) / 1000));
  if (diffSec < 60) return lang === 'en' ? 'now' : 'ahora';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return lang === 'en' ? `${min}m ago` : `hace ${min}m`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return lang === 'en' ? `${hrs}h ago` : `hace ${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return lang === 'en' ? `${days}d ago` : `hace ${days}d`;
  const months = Math.floor(days / 30);
  if (months < 12) return lang === 'en' ? `${months} mo. ago` : `hace ${months} mes${months === 1 ? '' : 'es'}`;
  const years = Math.floor(months / 12);
  return lang === 'en' ? `${years}y ago` : `hace ${years}a`;
}
