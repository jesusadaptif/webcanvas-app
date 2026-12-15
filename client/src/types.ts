export type ViewportPreset = 'desktop' | 'tablet' | 'mobile' | 'custom';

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
}

export interface CommentReply {
  id: string;
  author: string;
  color: string;
  text: string;
  createdAt: string;
}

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
  resolved: boolean;
  createdAt: string;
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

export interface ProjectData {
  id: string;
  name: string;
  ownerId?: string;
  memberIds?: string[];
  invitedEmails?: string[];
  frames: WebFrame[];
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
