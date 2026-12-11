import type { IncomingMessage, ServerResponse } from 'node:http';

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

  try {
    const upstream = await fetch(parsedUrl.toString(), {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      redirect: 'follow',
    });

    const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
    res.statusCode = upstream.status;
    res.setHeader('Content-Type', contentType);

    if (contentType.includes('text/html')) {
      let html = await upstream.text();
      const baseHref = upstream.url || parsedUrl.toString();
      const baseTag = `<base href="${baseHref.replace(/"/g, '&quot;')}" target="_self">`;
      if (/<head[^>]*>/i.test(html)) {
        html = html.replace(/<head[^>]*>/i, (match) => `${match}\n${baseTag}`);
      } else {
        html = `${baseTag}\n${html}`;
      }
      res.end(html);
      return;
    }

    const arrayBuffer = await upstream.arrayBuffer();
    res.end(Buffer.from(arrayBuffer));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    res.statusCode = 502;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(`
      <!doctype html>
      <html>
        <body style="font-family: system-ui, sans-serif; background:#18181b; color:#e4e4e7; display:flex; align-items:center; justify-content:center; height:100vh; margin:0; padding:24px; text-align:center;">
          <div style="max-width:420px;">
            <h2 style="margin:0 0 8px; font-size:18px; color:#f4f4f5;">No se pudo cargar la página vía Proxy</h2>
            <p style="margin:0 0 12px; font-size:13px; color:#a1a1aa;">${message}</p>
            <p style="margin:0; font-size:12px; color:#71717a;">Prueba cambiar el toggle <strong>Proxy / Directo</strong> en la barra del frame.</p>
          </div>
        </body>
      </html>
    `);
  }
}
