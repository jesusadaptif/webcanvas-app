import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Check,
  Copy,
  FolderPlus,
  HelpCircle,
  Layers,
  Maximize2,
  Moon,
  Plus,
  Search,
  Sun,
  Users,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getAuthorInitials, type CommentThread } from '../types';

interface TopHeaderProps {
  projectId: string;
  projectName: string;
  joinIdInput: string;
  userName: string;
  userColor: string;
  selfClientId: string;
  presenceCount: number;
  activePeers: Array<{ clientId: string; name: string; color: string }>;
  followingPeerId: string | null;
  copiedLink: boolean;
  zoom: number;
  canvasTheme: 'dark' | 'light';
  soundEnabled: boolean;
  mentionNotifications: CommentThread[];
  unreadMentionsCount: number;
  seenMentionIds: string[];
  onChangeProjectNameLocal: (name: string) => void;
  onCommitProjectName: (name: string) => void;
  onChangeJoinId: (val: string) => void;
  onSubmitJoinId: (id: string) => void;
  onCreateNewProject: () => void;
  onOpenAddModal: () => void;
  onOpenIdentityModal: () => void;
  onToggleSound: () => void;
  onMarkMentionsSeen: (ids: string[]) => void;
  onFocusMentionComment: (comment: CommentThread) => void;
  onToggleFollowPeer: (peerId: string) => void;
  onCopyShareLink: () => void;
  onZoomOut: () => void;
  onZoomIn: () => void;
  onFitToScreen: () => void;
  onToggleCanvasTheme: () => void;
  onOpenShortcuts: () => void;
  onOpenQuickSearch: () => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  projectId,
  projectName,
  joinIdInput,
  userName,
  userColor,
  selfClientId,
  presenceCount,
  activePeers,
  followingPeerId,
  copiedLink,
  zoom,
  canvasTheme,
  soundEnabled,
  mentionNotifications,
  unreadMentionsCount,
  seenMentionIds,
  onChangeProjectNameLocal,
  onCommitProjectName,
  onChangeJoinId,
  onSubmitJoinId,
  onCreateNewProject,
  onOpenAddModal,
  onOpenIdentityModal,
  onToggleSound,
  onMarkMentionsSeen,
  onFocusMentionComment,
  onToggleFollowPeer,
  onCopyShareLink,
  onZoomOut,
  onZoomIn,
  onFitToScreen,
  onToggleCanvasTheme,
  onOpenShortcuts,
  onOpenQuickSearch,
}) => {
  const headerRef = useRef<HTMLElement>(null);
  const headerLeftRef = useRef<HTMLDivElement>(null);
  const headerRightRef = useRef<HTMLDivElement>(null);
  const [headerScale, setHeaderScale] = useState(1);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showPeersDropdown, setShowPeersDropdown] = useState(false);

  useEffect(() => {
    const updateHeaderScale = () => {
      const header = headerRef.current;
      const leftEl = headerLeftRef.current;
      const rightEl = headerRightRef.current;
      if (!header || !leftEl || !rightEl) return;
      const availW = header.clientWidth - 16;
      const naturalW = leftEl.scrollWidth + rightEl.scrollWidth + 16;
      if (availW > 0 && naturalW > availW) {
        setHeaderScale(Math.max(0.4, availW / naturalW));
      } else {
        setHeaderScale(1);
      }
    };

    updateHeaderScale();
    const ro = new ResizeObserver(updateHeaderScale);
    if (headerRef.current) ro.observe(headerRef.current);
    if (headerLeftRef.current) ro.observe(headerLeftRef.current);
    if (headerRightRef.current) ro.observe(headerRightRef.current);
    window.addEventListener('resize', updateHeaderScale);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateHeaderScale);
    };
  }, [projectName, projectId, userName, copiedLink, activePeers.length]);

  return (
    <header
      ref={headerRef}
      className="h-12 w-full bg-[#252525] border-b border-white/10 px-2 flex items-center shrink-0 z-30"
    >
      <div
        style={{
          transform: headerScale < 1 ? `scale(${headerScale})` : undefined,
          transformOrigin: 'left center',
          width: headerScale < 1 ? `${100 / headerScale}%` : '100%',
        }}
        className="flex items-center justify-between gap-3 whitespace-nowrap shrink-0"
      >
        <div ref={headerLeftRef} className="flex items-center gap-2 shrink-0">
          {/* Brand */}
          <div className="flex items-center gap-2 font-semibold text-sm text-white shrink-0 whitespace-nowrap">
            <div className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4 text-white" />
            </div>
            <span className="hidden sm:inline">WebCanvas</span>
          </div>

          <div className="h-4 w-px bg-white/10 shrink-0 hidden sm:block" />

          {/* Project Name & ID */}
          <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
            <input
              type="text"
              value={projectName}
              onChange={(e) => onChangeProjectNameLocal(e.target.value)}
              onBlur={(e) => {
                const trimmed = e.target.value.trim();
                if (trimmed) onCommitProjectName(trimmed);
              }}
              className="w-28 sm:w-36 bg-transparent hover:bg-white/5 focus:bg-black/40 border border-transparent focus:border-blue-500 rounded px-2 py-1 text-xs font-medium text-white focus:outline-none shrink-0"
            />
            <span className="px-2 py-0.5 rounded bg-white/10 text-[11px] font-mono text-zinc-300 shrink-0 whitespace-nowrap">
              ID: {projectId}
            </span>
          </div>

          {/* Join / New Project */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (joinIdInput.trim()) {
                onSubmitJoinId(joinIdInput);
              }
            }}
            className="flex items-center gap-1 shrink-0"
          >
            <input
              type="text"
              value={joinIdInput}
              onChange={(e) => onChangeJoinId(e.target.value)}
              placeholder="Ir a ID..."
              className="w-24 bg-black/30 border border-white/10 rounded-md px-2 py-1 text-[11px] text-zinc-200 focus:outline-none focus:border-blue-500 shrink-0"
            />
          </form>

          <button
            type="button"
            onClick={onCreateNewProject}
            title="Crear nuevo proyecto con ID único"
            className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-200 shrink-0 whitespace-nowrap cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5 shrink-0" />
            <span>Nuevo</span>
          </button>

          <button
            type="button"
            onClick={onOpenAddModal}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white shadow-sm cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>Agregar Web</span>
          </button>
        </div>

        <div ref={headerRightRef} className="flex items-center gap-2 shrink-0">
          {/* Collaborator profile button */}
          <button
            type="button"
            onClick={onOpenIdentityModal}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-black/25 hover:bg-black/40 border border-white/10 text-xs shrink-0 whitespace-nowrap cursor-pointer"
            title="Cambiar tu nombre y color de colaborador"
          >
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: userColor }}
            />
            <span className="text-zinc-200 max-w-[110px] truncate">{userName}</span>
          </button>

          {/* Notifications Bell */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setShowNotifications((v) => !v)}
              className="relative flex items-center justify-center p-1.5 rounded-md bg-black/25 hover:bg-black/40 border border-white/10 text-zinc-300 hover:text-white cursor-pointer"
              title="Notificaciones de menciones"
            >
              <Bell className="w-3.5 h-3.5" />
              {unreadMentionsCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-blue-600 text-[10px] font-bold text-white flex items-center justify-center">
                  {unreadMentionsCount}
                </span>
              )}
            </button>

            {showNotifications && (
              <div className="absolute right-0 top-9 w-72 bg-[#252525] border border-white/15 rounded-xl shadow-2xl p-2 z-50">
                <div className="flex items-center justify-between px-2 py-1.5 border-b border-white/10 mb-1 gap-2">
                  <span className="text-xs font-semibold text-white">
                    Menciones ({mentionNotifications.length})
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onToggleSound}
                      title={
                        soundEnabled
                          ? 'Desactivar sonido de notificaciones'
                          : 'Activar sonido de notificaciones'
                      }
                      className={`p-1 rounded hover:bg-white/10 cursor-pointer ${
                        soundEnabled ? 'text-blue-400' : 'text-zinc-500'
                      }`}
                    >
                      {soundEnabled ? (
                        <Volume2 className="w-3.5 h-3.5" />
                      ) : (
                        <VolumeX className="w-3.5 h-3.5" />
                      )}
                    </button>
                    {unreadMentionsCount > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          onMarkMentionsSeen(mentionNotifications.map((c) => c.id))
                        }
                        className="text-[10px] text-blue-400 hover:underline cursor-pointer"
                      >
                        Marcar leídas
                      </button>
                    )}
                  </div>
                </div>
                {mentionNotifications.length === 0 ? (
                  <p className="text-xs text-zinc-500 text-center py-4 px-2">
                    No tienes menciones pendientes con @{userName}.
                  </p>
                ) : (
                  <div className="max-h-60 overflow-y-auto space-y-1">
                    {mentionNotifications.map((c) => {
                      const isUnread = !seenMentionIds.includes(c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            onMarkMentionsSeen([c.id]);
                            onFocusMentionComment(c);
                            setShowNotifications(false);
                          }}
                          className={`w-full text-left p-2 rounded-lg text-xs transition-colors cursor-pointer ${
                            isUnread
                              ? 'bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/40'
                              : 'hover:bg-white/5'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-0.5">
                            <span className="font-semibold text-white truncate">
                              {c.author}
                            </span>
                            {isUnread && (
                              <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                            )}
                          </div>
                          <p className="text-zinc-300 line-clamp-2">{c.text}</p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Collaborator Avatars + Follow Mode Dropdown */}
          <div className="relative shrink-0 flex items-center gap-1">
            {activePeers.length > 0 && (
              <div className="flex items-center -space-x-1.5 mr-0.5">
                {activePeers.slice(0, 4).map((peer) => {
                  const isSelf = peer.clientId === selfClientId;
                  const isFollowing = followingPeerId === peer.clientId;
                  return (
                    <button
                      key={peer.clientId}
                      type="button"
                      onClick={() => onToggleFollowPeer(peer.clientId)}
                      style={{ backgroundColor: peer.color }}
                      className={`w-6 h-6 rounded-full border-2 text-[9px] font-bold text-white flex items-center justify-center transition-transform ${
                        isSelf
                          ? 'border-[#252525] cursor-default'
                          : isFollowing
                            ? 'border-white ring-2 ring-blue-400 scale-110 cursor-pointer'
                            : 'border-[#252525] hover:scale-110 cursor-pointer'
                      }`}
                      title={
                        isSelf
                          ? `${peer.name} (tú)`
                          : isFollowing
                            ? `Dejar de seguir a ${peer.name}`
                            : `Seguir a ${peer.name} en tiempo real`
                      }
                    >
                      {getAuthorInitials(peer.name)}
                    </button>
                  );
                })}
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowPeersDropdown((v) => !v)}
              className="flex items-center gap-1 px-2 py-1 rounded-md bg-white/5 hover:bg-white/10 text-xs text-zinc-300 shrink-0 whitespace-nowrap cursor-pointer"
              title="Personas conectadas en este proyecto"
            >
              <Users className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>{presenceCount}</span>
            </button>

            {showPeersDropdown && (
              <div className="absolute right-0 top-9 w-60 bg-[#252525] border border-white/15 rounded-xl shadow-2xl p-2 z-50">
                <div className="px-2 py-1 text-[11px] font-semibold text-zinc-400 border-b border-white/10 mb-1">
                  Conectados ahora ({presenceCount})
                </div>
                <div className="space-y-1 max-h-48 overflow-y-auto">
                  {(activePeers.length > 0
                    ? activePeers
                    : [{ clientId: selfClientId, name: userName, color: userColor }]
                  ).map((peer) => {
                    const isSelf = peer.clientId === selfClientId;
                    const isFollowing = followingPeerId === peer.clientId;
                    return (
                      <button
                        key={peer.clientId}
                        type="button"
                        disabled={isSelf}
                        onClick={() => {
                          onToggleFollowPeer(peer.clientId);
                          setShowPeersDropdown(false);
                        }}
                        className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs text-left transition-colors ${
                          isSelf
                            ? 'text-zinc-300 cursor-default'
                            : isFollowing
                              ? 'bg-blue-600/20 text-white cursor-pointer'
                              : 'text-zinc-200 hover:bg-white/10 cursor-pointer'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: peer.color }}
                        />
                        <span className="truncate flex-1">{peer.name}</span>
                        {isSelf ? (
                          <span className="text-[10px] text-zinc-500">(tú)</span>
                        ) : isFollowing ? (
                          <span className="text-[10px] text-blue-300 font-semibold">
                            Siguiendo
                          </span>
                        ) : (
                          <span className="text-[10px] text-zinc-500">Seguir</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Share */}
          <button
            type="button"
            onClick={onCopyShareLink}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            {copiedLink ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>¡Copiado!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 shrink-0" />
                <span>Compartir</span>
              </>
            )}
          </button>

          {/* Zoom controls */}
          <div className="flex items-center gap-1 bg-black/30 border border-white/10 rounded-lg px-1.5 py-0.5 text-xs shrink-0 whitespace-nowrap">
            <button
              type="button"
              onClick={onZoomOut}
              className="p-1 text-zinc-400 hover:text-white cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="w-11 text-center font-mono text-[11px]">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={onZoomIn}
              className="p-1 text-zinc-400 hover:text-white cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onFitToScreen}
              title="Ajustar todo en pantalla (Fit to Screen)"
              className="p-1 text-zinc-400 hover:text-white cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <div className="w-px h-3.5 bg-white/10 mx-0.5" />
            <button
              type="button"
              onClick={onToggleCanvasTheme}
              title={
                canvasTheme === 'dark'
                  ? 'Cambiar fondo del canvas a modo claro'
                  : 'Cambiar fondo del canvas a modo oscuro'
              }
              className="p-1 text-zinc-400 hover:text-white cursor-pointer"
            >
              {canvasTheme === 'dark' ? (
                <Sun className="w-3.5 h-3.5 text-amber-300" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-blue-300" />
              )}
            </button>
            <button
              type="button"
              onClick={onOpenQuickSearch}
              title="Buscar páginas y comentarios (Ctrl+K)"
              className="p-1 text-zinc-400 hover:text-white cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onOpenShortcuts}
              title="Atajos de teclado (?)"
              className="p-1 text-zinc-400 hover:text-white cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
