import type { IncomingMessage, ServerResponse } from 'node:http';

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export default async function handler(
  req: IncomingMessage & { query?: Record<string, string | string[]> },
  res: ServerResponse,
) {
  const reqUrl = new URL(req.url || '/', 'http://localhost');
  const rawUrl = reqUrl.searchParams.get('url');

  if (!rawUrl) {
    res.statusCode = 400;
    res.end('Missing url query parameter');
    return;
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      res.statusCode = 400;
      res.end('Only http/https URLs are supported');
      return;
    }
  } catch {
    res.statusCode = 400;
    res.end('Invalid URL');
    return;
  }

  const isCheck = reqUrl.searchParams.get('check') === '1';

  try {
    const fetchOpts: RequestInit = {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(5000),
    };

    if (isCheck) {
      let probe = await fetch(parsedUrl.toString(), { ...fetchOpts, method: 'HEAD' });
      if (probe.status === 405 || probe.status === 501) {
        probe = await fetch(parsedUrl.toString(), { ...fetchOpts, method: 'GET' });
      }
      const xfo = (probe.headers.get('x-frame-options') || '').trim();
      const csp = probe.headers.get('content-security-policy') || '';
      const faMatch = csp.match(/frame-ancestors\s+([^;]+)/i);
      const faVal = faMatch ? faMatch[1].trim() : '';
      const hasBlockingCsp =
        Boolean(faVal) && !faVal.split(/\s+/).includes('*');
      const needsProxy = Boolean(xfo) || hasBlockingCsp || !probe.ok;
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ needsProxy }));
      return;
    }

    const upstream = await fetch(parsedUrl.toString(), fetchOpts);

    const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
    res.statusCode = upstream.status;
    res.setHeader('Content-Type', contentType);

    if (contentType.includes('text/html')) {
      let html = await upstream.text();
      const baseHref = upstream.url || parsedUrl.toString();
      const baseTag = `<base href="${baseHref.replace(/"/g, '&quot;')}" target="_self">`;
      const darkScrollStyle = `<style id="wc-dark-scroll">html{color-scheme:dark;}*::-webkit-scrollbar{width:10px;height:10px;}*::-webkit-scrollbar-track{background:#18181b;}*::-webkit-scrollbar-thumb{background:rgba(255,255,255,0.26);border-radius:9999px;border:2px solid #18181b;}*::-webkit-scrollbar-thumb:hover{background:rgba(255,255,255,0.42);}*{scrollbar-color:rgba(255,255,255,0.26) #18181b;scrollbar-width:thin;}</style>`;
      const injected = `${baseTag}\n${darkScrollStyle}`;
      if (/<head[^>]*>/i.test(html)) {
        html = html.replace(/<head[^>]*>/i, (match) => `${match}\n${injected}`);
      } else {
        html = `${injected}\n${html}`;
      }
      res.end(html);
      return;
    }

    const arrayBuffer = await upstream.arrayBuffer();
    res.end(Buffer.from(arrayBuffer));
  } catch (err) {
    if (isCheck) {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ needsProxy: true }));
      return;
    }
    const message = err instanceof Error ? err.message : 'Unknown error';
    res.statusCode = 502;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(`
      <!doctype html>
      <html>
        <body style="font-family: system-ui, sans-serif; background:#18181b; color:#e4e4e7; display:flex; align-items:center; justify-content:center; height:100vh; margin:0; padding:24px; text-align:center;">
          <div style="max-width:420px;">
            <h2 style="margin:0 0 8px; font-size:18px; color:#f4f4f5;">No se pudo cargar la página vía Proxy</h2>
            <p style="margin:0 0 12px; font-size:13px; color:#a1a1aa;">${escapeHtml(message)}</p>
            <p style="margin:0; font-size:12px; color:#71717a;">Prueba cambiar el toggle <strong>Proxy / Directo</strong> en la barra del frame.</p>
          </div>
        </body>
      </html>
    `);
  }
}
