import React, { useState } from 'react';
import { AlertTriangle, LogIn, LogOut, Trash2, UserPlus, X } from 'lucide-react';
import type { UserProfile } from '../types';

const PROFILE_COLORS = [
  '#3b82f6',
  '#ec4899',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#06b6d4',
  '#ef4444',
];

interface AuthModalProps {
  currentUser: UserProfile | null;
  initialName: string;
  initialColor: string;
  onAuthSuccess: (user: UserProfile, token?: string) => void;
  onLogout: () => void;
  onDeleteAccount: () => Promise<void>;
  onContinueAsGuest: (name: string, color: string) => void;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  currentUser,
  initialName,
  initialColor,
  onAuthSuccess,
  onLogout,
  onDeleteAccount,
  onContinueAsGuest,
  onClose,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [email, setEmail] = useState(currentUser?.email || '');
  const [password, setPassword] = useState('');
  const [name, setName] = useState(
    currentUser?.name || (initialName.startsWith('Invitado ') ? '' : initialName),
  );
  const [color, setColor] = useState(currentUser?.color || initialColor);
  const [allCommentsEmail, setAllCommentsEmail] = useState(
    currentUser?.emailPrefs?.allComments ?? true,
  );
  const [mentionsOnlyEmail, setMentionsOnlyEmail] = useState(
    currentUser?.emailPrefs?.mentionsOnly ?? true,
  );
  const [error, setError] = useState('');
  const [verifyMsg, setVerifyMsg] = useState('');
  const [loading, setLoading] = useState(false);

  React.useEffect(() => {
    if (currentUser) {
      setName(currentUser.name);
      setColor(currentUser.color);
      setAllCommentsEmail(currentUser.emailPrefs?.allComments ?? true);
      setMentionsOnlyEmail(currentUser.emailPrefs?.mentionsOnly ?? true);
    }
  }, [currentUser]);

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    setLoading(true);
    setError('');
    try {
      const token = localStorage.getItem('webcanvas_token');
      const res = await fetch('/api/auth/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: 'include',
        body: JSON.stringify({
          name: name.trim() || currentUser.name,
          color,
          emailPrefs: {
            allComments: allCommentsEmail,
            mentionsOnly: mentionsOnlyEmail,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'No se pudo actualizar el perfil.');
      } else if (data.user) {
        onAuthSuccess(data.user);
      }
    } catch {
      setError('Error de conexión.');
    } finally {
      setLoading(false);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password, name, color }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Error al autenticar.');
      } else if (data.user) {
        onAuthSuccess(data.user, data.token);
      }
    } catch {
      setError('Error de conexión.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm bg-[#252525] border border-white/15 rounded-2xl shadow-2xl p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div
              className="w-7 h-7 rounded-lg flex items-center justify-center text-white"
              style={{ backgroundColor: color }}
            >
              {currentUser ? <UserPlus className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
            </div>
            <h3 className="text-sm font-semibold text-white">
              {currentUser ? 'Tu cuenta' : 'Accede a tus proyectos'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {currentUser ? (
          confirmDelete ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3 p-3 rounded-xl bg-red-500/10 border border-red-500/30">
                <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="text-xs font-semibold text-red-300">
                    ¿Eliminar tu cuenta permanentemente?
                  </h4>
                  <p className="text-[11px] text-zinc-300 leading-relaxed">
                    Esta acción no se puede deshacer. Se borrará tu cuenta (
                    <span className="font-medium text-white">{currentUser.email}</span>) y
                    perderás el acceso guardado a tus proyectos privados desde otros dispositivos.
                  </p>
                </div>
              </div>
              {error && <p className="text-xs text-red-400">{error}</p>}
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => setConfirmDelete(false)}
                  className="px-3 py-2 rounded-lg text-xs font-medium text-zinc-300 hover:bg-white/10 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={async () => {
                    setLoading(true);
                    setError('');
                    try {
                      await onDeleteAccount();
                    } catch {
                      setError('No se pudo eliminar la cuenta.');
                      setLoading(false);
                    }
                  }}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-red-600 hover:bg-red-500 text-white cursor-pointer disabled:opacity-50"
                >
                  {loading ? 'Eliminando...' : 'Sí, eliminar cuenta'}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleProfileSave} className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
                  <span className="truncate">
                    Conectado como{' '}
                    <span className="text-zinc-200 font-medium">{currentUser.email}</span>
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-medium shrink-0 ${
                      currentUser.emailVerified
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {currentUser.emailVerified ? 'Verificado' : 'Sin confirmar'}
                  </span>
                </div>
                {!currentUser.emailVerified && (
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={async () => {
                        setLoading(true);
                        setError('');
                        setVerifyMsg('');
                        try {
                          const token = localStorage.getItem('webcanvas_token');
                          const res = await fetch('/api/auth/resend-verification', {
                            method: 'POST',
                            headers: {
                              ...(token ? { Authorization: `Bearer ${token}` } : {}),
                            },
                            credentials: 'include',
                          });
                          const data = (await res.json()) as {
                            message?: string;
                            error?: string;
                          };
                          if (!res.ok) {
                            setError(data.error || 'No se pudo enviar el correo.');
                          } else {
                            setVerifyMsg(data.message || 'Correo de confirmación enviado.');
                          }
                        } catch {
                          setError('Error de conexión.');
                        } finally {
                          setLoading(false);
                        }
                      }}
                      className="text-[11px] text-blue-400 hover:underline cursor-pointer disabled:opacity-50"
                    >
                      Enviar correo de confirmación
                    </button>
                  </div>
                )}
                {verifyMsg && (
                  <p className="text-[11px] text-emerald-400">{verifyMsg}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Nombre visible
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-black/40 border border-white/15 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-2">
                  Color distintivo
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
              <div className="space-y-2 border-t border-white/10 pt-3">
                <div className="text-xs font-medium text-zinc-300">
                  Notificaciones por Email
                </div>
                <label className="flex items-start gap-2 text-[11px] text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allCommentsEmail}
                    onChange={(e) => setAllCommentsEmail(e.target.checked)}
                    className="mt-0.5 rounded border-white/20 bg-black/40 text-blue-500"
                  />
                  <span>Recibir correo ante cualquier comentario nuevo en mis proyectos</span>
                </label>
                <label className="flex items-start gap-2 text-[11px] text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={mentionsOnlyEmail}
                    onChange={(e) => setMentionsOnlyEmail(e.target.checked)}
                    className="mt-0.5 rounded border-white/20 bg-black/40 text-blue-500"
                  />
                  <span>Recibir correo cuando me mencionen directamente (@nombre)</span>
                </label>
              </div>
              {error && <p className="text-xs text-red-400">{error}</p>}
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={onLogout}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs text-zinc-300 hover:bg-white/10 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Cerrar sesión</span>
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white cursor-pointer disabled:opacity-50"
                >
                  {loading ? 'Guardando...' : 'Guardar'}
                </button>
              </div>
              <div className="pt-3 border-t border-white/10 flex justify-center">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="flex items-center gap-1.5 text-[11px] text-red-400 hover:text-red-300 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Eliminar cuenta</span>
                </button>
              </div>
            </form>
          )
        ) : (
          <>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-black/30 border border-white/10 mb-4">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                  mode === 'login' ? 'bg-[#333] text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                className={`py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                  mode === 'register' ? 'bg-[#333] text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Crear cuenta
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-3">
              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    Nombre
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ej: Jesús Pérez"
                    className="w-full bg-black/40 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Correo electrónico
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu@correo.com"
                  className="w-full bg-black/40 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Contraseña
                </label>
                <input
                  type="password"
                  required
                  minLength={4}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 4 caracteres"
                  className="w-full bg-black/40 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Color distintivo
                  </label>
                  <div className="flex items-center gap-2">
                    {PROFILE_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setColor(c)}
                        className={`w-6 h-6 rounded-full transition-transform cursor-pointer ${
                          color === c
                            ? 'scale-110 ring-2 ring-white'
                            : 'opacity-75 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
              )}

              {error && <p className="text-xs text-red-400">{error}</p>}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white cursor-pointer disabled:opacity-50"
              >
                {loading
                  ? 'Procesando...'
                  : mode === 'login'
                    ? 'Iniciar sesión'
                    : 'Crear cuenta y entrar'}
              </button>
            </form>

            <div className="mt-3 pt-3 border-t border-white/10 text-center">
              <button
                type="button"
                onClick={() =>
                  onContinueAsGuest(name.trim() || initialName, color)
                }
                className="text-[11px] text-zinc-400 hover:text-zinc-200 underline cursor-pointer"
              >
                Continuar como invitado sin guardar proyectos en la nube
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
