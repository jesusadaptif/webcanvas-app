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
  author: string;
  color: string;
  text: string;
  resolved: boolean;
  createdAt: string;
  replies: CommentReply[];
}

export interface ProjectData {
  id: string;
  name: string;
  frames: WebFrame[];
  comments: CommentThread[];
  updatedAt: string;
}
