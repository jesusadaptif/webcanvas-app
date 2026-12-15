import { toCanvas } from 'html-to-image';
import { getAuthorInitials, type CommentThread } from '../types';

export interface ExportFramePngOptions {
  iframe: HTMLIFrameElement | null;
  width: number;
  height: number;
  vpLeft: number;
  vpTop: number;
  scroll: { x: number; y: number };
  comments: CommentThread[];
  fileName: string;
  includeComments?: boolean;
  fullPage?: boolean;
}

const TRANSPARENT_PIXEL =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/**
 * Captures the visible viewport of a same-origin (proxied) iframe and optionally
 * composites visible comment boxes & pins on top, downloading a PNG image.
 */
export async function exportFramePng({
  iframe,
  width,
  height,
  vpLeft,
  vpTop,
  scroll,
  comments,
  fileName,
  includeComments = true,
  fullPage = false,
}: ExportFramePngOptions): Promise<{ ok: boolean; reason?: string }> {
  let doc: Document | null = null;
  try {
    doc = iframe?.contentDocument || iframe?.contentWindow?.document || null;
  } catch {
    doc = null;
  }

  if (!doc || !doc.documentElement) {
    return {
      ok: false,
      reason: 'cross-origin',
    };
  }

  const captureHeight = fullPage
    ? Math.min(
        12000,
        Math.max(
          height,
          doc.documentElement.scrollHeight || 0,
          doc.body?.scrollHeight || 0,
        ),
      )
    : height;

  const pixelRatio = fullPage ? 1 : Math.min(window.devicePixelRatio || 1, 2);
  const outCanvas = document.createElement('canvas');
  outCanvas.width = Math.round(width * pixelRatio);
  outCanvas.height = Math.round(captureHeight * pixelRatio);

  const ctx = outCanvas.getContext('2d');
  if (!ctx) {
    return { ok: false, reason: 'canvas-context' };
  }

  ctx.scale(pixelRatio, pixelRatio);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, captureHeight);

  try {
    const domCanvas = await toCanvas(doc.documentElement, {
      width,
      height: captureHeight,
      pixelRatio,
      skipFonts: true,
      cacheBust: false,
      imagePlaceholder: TRANSPARENT_PIXEL,
      style: fullPage
        ? {
            transform: 'none',
            transformOrigin: 'top left',
          }
        : {
            transform: `translate(${-scroll.x}px, ${-scroll.y}px)`,
            transformOrigin: 'top left',
          },
    });
    ctx.drawImage(domCanvas, 0, 0, width, captureHeight);
  } catch {
    return { ok: false, reason: 'capture-failed' };
  }

  if (includeComments) {
    for (const comment of comments) {
      if (comment.resolved) continue;
      const relX = fullPage
        ? comment.x + (comment.scrollX ?? 0) - vpLeft
        : comment.x - (scroll.x - (comment.scrollX ?? 0)) - vpLeft;
      const relY = fullPage
        ? comment.y + (comment.scrollY ?? 0) - vpTop
        : comment.y - (scroll.y - (comment.scrollY ?? 0)) - vpTop;

      const rawW = comment.width || 0;
      const rawH = comment.height || 0;
      const hasRegion = rawW > 0 && rawH > 0;

      if (hasRegion) {
        const cLeft = Math.max(0, relX);
        const cTop = Math.max(0, relY);
        const cRight = Math.min(width, relX + rawW);
        const cBottom = Math.min(captureHeight, relY + rawH);
        const cW = cRight - cLeft;
        const cH = cBottom - cTop;
        if (cW <= 0 || cH <= 0) continue;

        ctx.save();
        ctx.fillStyle = `${comment.color}1a`;
        ctx.strokeStyle = comment.color;
        ctx.lineWidth = 2;
        ctx.fillRect(cLeft, cTop, cW, cH);
        ctx.strokeRect(cLeft, cTop, cW, cH);
        ctx.restore();
      }

      if (relX >= -12 && relX <= width + 12 && relY >= -12 && relY <= captureHeight + 12) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(relX, relY, 12, 0, Math.PI * 2);
        ctx.fillStyle = comment.color;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(getAuthorInitials(comment.author), relX, relY + 0.5);
        ctx.restore();
      }
    }
  }

  const dataUrl = outCanvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.download = fileName;
  link.href = dataUrl;
  link.click();

  return { ok: true };
}
