import React, { useState } from 'react';
import { Check, Copy, Mail, UserPlus, X } from 'lucide-react';

interface ShareModalProps {
  projectId: string;
  projectName: string;
  invitedEmails: string[];
  onInviteEmail: (email: string) => Promise<void>;
  onClose: () => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  projectId,
  projectName,
  invitedEmails,
  onInviteEmail,
  onClose,
}) => {
  const [email, setEmail] = useState('');
  const [copied, setCopied] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [status, setStatus] = useState('');

  const shareUrl = window.location.href;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!clean) return;
    setInviting(true);
    setStatus('');
    try {
      await onInviteEmail(clean);
      setEmail('');
      setStatus(`Invitación agregada para ${clean}`);
    } catch {
      setStatus('No se pudo agregar la invitación.');
    } finally {
      setInviting(false);
    }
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
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-white truncate">
            Compartir “{projectName}”
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Copy link */}
        <div className="mb-4">
          <label className="block text-xs text-zinc-400 mb-1.5">
            Enlace directo del proyecto (ID: <span className="font-mono text-zinc-200">{projectId}</span>)
          </label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={shareUrl}
              className="flex-1 bg-black/40 border border-white/10 rounded-lg px-2.5 py-2 text-xs text-zinc-300 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copiado' : 'Copiar'}</span>
            </button>
          </div>
        </div>

        {/* Invite by email */}
        <form onSubmit={handleInvite} className="space-y-2 border-t border-white/10 pt-4">
          <label className="block text-xs font-medium text-zinc-300">
            Agregar colaborador por correo
          </label>
          <p className="text-[11px] text-zinc-400">
            Cuando esa persona inicie sesión con su correo, verá este proyecto automáticamente en su lista de Proyectos.
          </p>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Mail className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="colaborador@correo.com"
                className="w-full bg-black/40 border border-white/15 rounded-lg pl-8 pr-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
              />
            </div>
            <button
              type="submit"
              disabled={inviting}
              className="flex items-center gap-1 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white cursor-pointer disabled:opacity-50 shrink-0"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Invitar</span>
            </button>
          </div>
          {status && <p className="text-[11px] text-emerald-400">{status}</p>}
        </form>

        {invitedEmails.length > 0 && (
          <div className="mt-3 pt-3 border-t border-white/10">
            <div className="text-[11px] text-zinc-400 mb-1.5">Correos invitados:</div>
            <div className="flex flex-wrap gap-1.5">
              {invitedEmails.map((em) => (
                <span
                  key={em}
                  className="px-2 py-0.5 rounded-full bg-white/10 text-[11px] text-zinc-200"
                >
                  {em}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
