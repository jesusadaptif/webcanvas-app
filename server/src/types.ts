export type ViewportPreset = 'desktop' | 'tablet' | 'mobile' | 'custom';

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
  /** X coordinate relative to the frame's top-left corner */
  x: number;
  /** Y coordinate relative to the frame's top-left corner */
  y: number;
  /** Optional region box dimensions for Figma-style area comments */
  width?: number;
  height?: number;
  viewport?: 'main' | 'mobile';
  scrollX?: number;
  scrollY?: number;
  author: string;
  color: string;
  text: string;
  tag?: 'bug' | 'design' | 'copy' | 'ready';
  resolved: boolean;
  createdAt: string;
  replies: CommentReply[];
}

export interface EmailPrefs {
  allComments: boolean;
  mentionsOnly: boolean;
}

export interface UserAccount {
  id: string;
  email: string;
  name: string;
  color: string;
  passwordHash: string;
  emailVerified?: boolean;
  emailPrefs?: EmailPrefs;
  createdAt: string;
}

export interface WebFrameGroup {
  id: string;
  name: string;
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
