export type ViewportPreset = 'desktop' | 'tablet' | 'mobile' | 'custom';

export function normalizeViewportPreset(
  preset: ViewportPreset,
): Exclude<ViewportPreset, 'custom'> {
  return preset === 'custom' ? 'desktop' : preset;
}

export type CanvasTool = 'select' | 'hand' | 'comment';

export interface WebFrame {
  id: string;
  title: string;
  url: string;
  x: number;
  y: number;
  width: number;
  height: number;
  preset: ViewportPreset;
  useProxy: boolean;
  hasMobile?: boolean;
  mobileWidth?: number;
  mobileHeight?: number;
  mobileUrl?: string;
  prevHeight?: number;
  prevPreset?: ViewportPreset;
  prevMobileHeight?: number;
  screenshotUrl?: string;
}

export interface CommentReply {
  id: string;
  author: string;
  color: string;
  text: string;
  images?: string[];
  createdAt: string;
  editedAt?: string;
  reactions?: Record<string, string[]>;
}

export type CommentTag = 'bug' | 'design' | 'copy' | 'ready';

export const COMMENT_TAGS: Array<{
  id: CommentTag;
  label: string;
  badgeClass: string;
  activeClass: string;
}> = [
  {
    id: 'bug',
    label: 'Error',
    badgeClass: 'bg-red-500/20 text-red-300 border-red-500/40',
    activeClass: 'bg-red-500 text-white border-red-400',
  },
  {
    id: 'design',
    label: 'Diseño',
    badgeClass: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
    activeClass: 'bg-purple-500 text-white border-purple-400',
  },
  {
    id: 'copy',
    label: 'Texto',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    activeClass: 'bg-amber-500 text-black border-amber-400',
  },
  {
    id: 'ready',
    label: 'Listo',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    activeClass: 'bg-emerald-500 text-white border-emerald-400',
  },
];

export interface CommentThread {
  id: string;
  frameId: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  viewport?: 'main' | 'mobile';
  scrollX?: number;
  scrollY?: number;
  author: string;
  color: string;
  text: string;
  images?: string[];
  tag?: CommentTag;
  resolved: boolean;
  createdAt: string;
  editedAt?: string;
  reactions?: Record<string, string[]>;
  replies: CommentReply[];
}

export interface EmailPrefs {
  allComments: boolean;
  mentionsOnly: boolean;
}

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  color: string;
  emailVerified?: boolean;
  emailPrefs?: EmailPrefs;
}

export const GROUP_COLORS: Array<{ id: string; label: string; hex: string }> = [
  { id: 'blue', label: 'Azul', hex: '#60a5fa' },
  { id: 'emerald', label: 'Esmeralda', hex: '#34d399' },
  { id: 'amber', label: 'Ámbar', hex: '#fbbf24' },
  { id: 'pink', label: 'Rosa', hex: '#f472b6' },
  { id: 'violet', label: 'Violeta', hex: '#a78bfa' },
  { id: 'cyan', label: 'Cian', hex: '#22d3ee' },
];

export interface WebFrameGroup {
  id: string;
  name: string;
  color?: string;
  frameIds: string[];
  savedPositions?: Record<string, { x: number; y: number }>;
}

export interface ProjectData {
  id: string;
  name: string;
  ownerId?: string;
  memberIds?: string[];
  invitedEmails?: string[];
  frames: WebFrame[];
  groups?: WebFrameGroup[];
  comments: CommentThread[];
  updatedAt: string;
}

export interface CursorPresence {
  clientId: string;
  name: string;
  color: string;
  x: number;
  y: number;
}

export interface ProjectSummary {
  id: string;
  name: string;
  framesCount: number;
  openCommentsCount: number;
  updatedAt: string;
}

export function getAuthorInitials(name: string): string {
  const clean = name.trim();
  if (!clean) return '?';
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export const VIEWPORT_PRESETS: Record<Exclude<ViewportPreset, 'custom'>, { width: number; height: number; label: string }> = {
  desktop: { width: 1280, height: 800, label: 'Desktop (1280×800)' },
  tablet: { width: 768, height: 1024, label: 'Tablet (768×1024)' },
  mobile: { width: 390, height: 844, label: 'Mobile (390×844)' },
};
