import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Link2,
  Mail,
  MessageCircle,
  QrCode,
  Send,
  Share2,
} from 'lucide-react';
import { useI18n } from '../i18n';

interface ShareMenuProps {
  projectName?: string;
  copied?: boolean;
  onCopyLink: () => void;
  buttonClassName?: string;
  align?: 'right' | 'left';
}

/**
 * Reusable Share popover with Copy Link, WhatsApp, Facebook, X, LinkedIn, Telegram, Email,
 * and native Web Share API when supported.
 */
export const ShareMenu: React.FC<ShareMenuProps> = ({
  projectName = 'WebCanvas',
  copied = false,
  onCopyLink,
  buttonClassName = 'wc-btn-secondary whitespace-nowrap shrink-0',
  align = 'right',
}) => {
  const { lang, t } = useI18n();
  const es = lang !== 'en';
  const [open, setOpen] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [localCopied, setLocalCopied] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const shareUrl = typeof window !== 'undefined' ? window.location.href : '';
  const shareText = es
    ? `Revisa "${projectName}" en WebCanvas:`
    : `Check out "${projectName}" on WebCanvas:`;

  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedText = encodeURIComponent(shareText);
  const encodedFull = encodeURIComponent(`${shareText} ${shareUrl}`);

  const handleCopy = () => {
    onCopyLink();
    setLocalCopied(true);
    window.setTimeout(() => setLocalCopied(false), 1800);
  };

  const openExternal = (url: string) => {
    window.open(url, '_blank', 'noopener,noreferrer,width=640,height=560');
    setOpen(false);
  };

  const isCopied = copied || localCopied;
  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const channels = [
    {
      id: 'whatsapp',
      label: 'WhatsApp',
      accent: 'text-emerald-400',
      icon: <MessageCircle className="w-4 h-4 shrink-0" />,
      url: `https://wa.me/?text=${encodedFull}`,
    },
    {
      id: 'facebook',
      label: 'Facebook',
      accent: 'text-blue-400',
      icon: (
        <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor">
          <path d="M13.5 22v-8.2h2.8l.4-3.2h-3.2V8.6c0-.9.3-1.6 1.6-1.6h1.7V4.1c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.3H7.3v3.2h2.8V22h3.4z" />
        </svg>
      ),
      url: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
    },
    {
      id: 'x',
      label: 'X / Twitter',
      accent: 'text-zinc-200',
      icon: (
        <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="currentColor">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      ),
      url: `https://twitter.com/intent/tweet?url=${encodedUrl}&text=${encodedText}`,
    },
    {
      id: 'linkedin',
      label: 'LinkedIn',
      accent: 'text-sky-400',
      icon: (
        <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor">
          <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
        </svg>
      ),
      url: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
    },
    {
      id: 'telegram',
      label: 'Telegram',
      accent: 'text-cyan-400',
      icon: <Send className="w-3.5 h-3.5 shrink-0" />,
      url: `https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`,
    },
    {
      id: 'email',
      label: es ? 'Correo electrónico' : 'Email',
      accent: 'text-amber-400',
      icon: <Mail className="w-4 h-4 shrink-0" />,
      url: `mailto:?subject=${encodeURIComponent(projectName)}&body=${encodedFull}`,
    },
  ];

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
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

      {open && (
        <div
          className={`wc-popover-in absolute ${
            align === 'right' ? 'right-0' : 'left-0'
          } top-full mt-2 w-64 rounded-2xl bg-[#252525] border border-white/15 shadow-2xl p-2 z-50 text-xs`}
        >
          <div className="px-2 py-1.5 flex items-center justify-between text-[11px] font-semibold text-zinc-400 border-b border-white/10 mb-1.5">
            <span>{es ? 'Compartir proyecto' : 'Share project'}</span>
            <button
              type="button"
              onClick={() => setShowQr((v) => !v)}
              title={es ? 'Mostrar código QR' : 'Show QR code'}
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium cursor-pointer transition-colors ${
                showQr
                  ? 'bg-blue-600 text-white'
                  : 'bg-white/5 hover:bg-white/10 text-zinc-300'
              }`}
            >
              <QrCode className="w-3 h-3" />
              <span>QR</span>
            </button>
          </div>

          {showQr && (
            <div className="wc-popover-in mb-2 p-2.5 rounded-xl bg-white flex flex-col items-center gap-1.5 border border-black/10">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=148x148&data=${encodedUrl}`}
                alt="QR"
                className="w-36 h-36 rounded-md"
              />
              <span className="text-[10px] text-slate-600 font-medium">
                {es ? 'Escanea para abrir en tu móvil' : 'Scan to open on mobile'}
              </span>
            </div>
          )}

          {/* Copy link row */}
          <div className="flex items-center gap-1.5 p-1.5 mb-1.5 rounded-xl bg-black/25 border border-white/10">
            <Link2 className="w-3.5 h-3.5 text-zinc-400 shrink-0 ml-1" />
            <span className="text-[10px] font-mono text-zinc-300 truncate flex-1">
              {shareUrl}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className={`px-2 py-1 rounded-lg text-[10px] font-semibold shrink-0 transition-colors cursor-pointer ${
                isCopied
                  ? 'bg-emerald-600 text-white'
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

          {/* Social / Share channels */}
          <div className="grid grid-cols-2 gap-1">
            {channels.map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => openExternal(ch.url)}
                className="flex items-center gap-2 px-2.5 py-2 rounded-xl text-left text-zinc-200 hover:bg-white/10 transition-colors cursor-pointer"
              >
                <span className={ch.accent}>{ch.icon}</span>
                <span className="truncate text-[11px] font-medium">{ch.label}</span>
              </button>
            ))}
          </div>

          {canNativeShare && (
            <button
              type="button"
              onClick={() => {
                navigator.share({ title: projectName, text: shareText, url: shareUrl }).catch(() => {});
                setOpen(false);
              }}
              className="w-full mt-1.5 flex items-center justify-center gap-1.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-medium text-zinc-200 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>{es ? 'Más opciones...' : 'More options...'}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
