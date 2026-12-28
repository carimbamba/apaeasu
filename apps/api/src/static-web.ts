import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { resolvePublicOrigin, safeJsonLd } from './routes/seo-public-routes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

const COMPRESSIBLE_EXTS = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.txt', '.xml']);

const KNOWN_SPA_EXACT = new Set([
  '/',
  '/onboarding',
  '/auth',
  '/learn',
  '/research',
  '/practice-hub',
  '/leaderboard',
  '/quests',
  '/profile',
  '/glossary',
  '/sections',
  '/placement',
  '/plans',
  '/shop',
  '/social',
  '/settings',
  '/certificates',
  '/teams',
  '/teacher',
]);

const KNOWN_SPA_PREFIXES = ['/lesson/', '/research/'];

const NOINDEX_ROUTES = [
  '/onboarding',
  '/auth',
  '/settings',
  '/lesson/',
  '/learn',
  '/research',
  '/practice-hub',
  '/leaderboard',
  '/quests',
  '/profile',
  '/glossary',
  '/sections',
  '/placement',
  '/plans',
  '/shop',
  '/social',
  '/certificates',
  '/teams',
  '/teacher',
];

export function resolveDefaultWebDistDir(): string {
  return path.resolve(__dirname, '../../mobile/dist');
}

export function hasStaticWebBuild(staticDir: string): boolean {
  return fs.existsSync(path.join(staticDir, 'index.html'));
}

function isKnownSpaRoute(pathname: string): boolean {
  const normalized = pathname !== '/' ? pathname.replace(/\/+$/, '') : '/';
  if (KNOWN_SPA_EXACT.has(normalized)) return true;
  return KNOWN_SPA_PREFIXES.some((prefix) => pathname.startsWith(prefix) && pathname.length > prefix.length);
}

function isNoIndexRoute(pathname: string): boolean {
  return NOINDEX_ROUTES.some((prefix) => pathname === prefix || pathname.startsWith(prefix));
}

function resolveCacheControl(relPath: string, ext: string): string {
  if (ext === '.html') {
    return 'no-cache';
  }
  if (relPath.startsWith('_expo/static/') || relPath.startsWith('assets/')) {
    return 'public, max-age=31536000, immutable';
  }
  return 'public, max-age=3600';
}

const CSP_POLICY =
  "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' http: https:; object-src 'none'; frame-ancestors 'none'; base-uri 'self'";

function buildSecurityHeaders(req: IncomingMessage, isHtml: boolean): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  };
  if (isHtml) {
    headers['X-Frame-Options'] = 'DENY';
    headers['Content-Security-Policy'] = CSP_POLICY;
  }
  const proto = String(req.headers['x-forwarded-proto'] ?? '').toLowerCase();
  if (proto.includes('https') || process.env.NODE_ENV === 'production') {
    headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
  }
  return headers;
}

interface PrecompressedPayload {
  raw: Buffer;
  br: Buffer;
  gz: Buffer;
}

const MAX_HTML_CACHE_ENTRIES = 16;
const htmlCache = new Map<string, PrecompressedPayload>();

function precompressPayload(raw: Buffer): PrecompressedPayload {
  if (raw.length < 512) {
    return { raw, br: raw, gz: raw };
  }
  return {
    raw,
    br: zlib.brotliCompressSync(raw, {
      params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6 },
    }),
    gz: zlib.gzipSync(raw, { level: 9 }),
  };
}

function sendPrecompressedBuffer(
  req: IncomingMessage,
  res: ServerResponse,
  statusCode: number,
  contentType: string,
  cacheControl: string,
  entry: PrecompressedPayload,
  injectNoIndex: boolean = false,
): void {
  const isHtml = contentType.startsWith('text/html');
  const headers: Record<string, string> = {
    'Content-Type': contentType,
    'Cache-Control': cacheControl,
    ...buildSecurityHeaders(req, isHtml),
  };
  if (injectNoIndex) {
    headers['X-Robots-Tag'] = 'noindex, follow';
  }

  let payload = entry.raw;
  if (entry.raw.length >= 512) {
    headers['Vary'] = 'Accept-Encoding';
    const accept = String(req.headers['accept-encoding'] ?? '').toLowerCase();
    if (accept.includes('br')) {
      payload = entry.br;
      headers['Content-Encoding'] = 'br';
    } else if (accept.includes('gzip')) {
      payload = entry.gz;
      headers['Content-Encoding'] = 'gzip';
    }
  }

  headers['Content-Length'] = String(payload.length);
  res.writeHead(statusCode, headers);
  if ((req.method ?? 'GET').toUpperCase() === 'HEAD') {
    res.end();
    return;
  }
  res.end(payload);
}

const SPA_DESCRIPTION =
  'Plataforma interativa e aberta para aprender História do Ceará e da Educação Básica (BNCC) com leitura crítica de fontes primárias, glossário histórico e pesquisa orientada.';

const SPA_JSON_LD = safeJsonLd({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'EducationalOrganization',
      name: 'Ape-Açu',
      description: SPA_DESCRIPTION,
      inLanguage: 'pt-BR',
    },
    {
      '@type': 'Course',
      name: 'História do Ceará: Povos, Secas, Abolição e Memória',
      description:
        'Curso piloto alinhado a 37 habilidades da BNCC (EF II e Ensino Médio), cobrindo povos originários, Confederação do Equador, secas, abolicionismo, Caldeirão e patrimônio.',
      inLanguage: 'pt-BR',
      educationalLevel: 'Ensino Fundamental II e Ensino Médio',
      isAccessibleForFree: true,
      provider: { '@type': 'EducationalOrganization', name: 'Ape-Açu' },
    },
  ],
});

function enhanceSpaHtml(html: string, origin: string, injectNoIndex: boolean): string {
  let out = html;
  if (out.includes('<html lang="en">')) {
    out = out.replace('<html lang="en">', '<html lang="pt-BR">');
  }
  if (out.includes('<title>Ape-Açu</title>')) {
    out = out.replace(
      '<title>Ape-Açu</title>',
      '<title>Ape-Açu — História do Ceará e Educação Básica (BNCC)</title>',
    );
  }
  if (!out.includes('name="description"') && out.includes('</head>')) {
    const ogImageUrl = `${origin}/og-ape-acu.png`;
    const seoHeadLines = [
      `  <meta name="description" content="${SPA_DESCRIPTION}" />`,
      '  <meta name="theme-color" content="#167956" />',
      '  <meta property="og:title" content="Ape-Açu — História do Ceará e BNCC" />',
      `  <meta property="og:description" content="${SPA_DESCRIPTION}" />`,
      '  <meta property="og:type" content="website" />',
      '  <meta property="og:locale" content="pt_BR" />',
      `  <meta property="og:image" content="${ogImageUrl}" />`,
      '  <meta property="og:image:width" content="1200" />',
      '  <meta property="og:image:height" content="630" />',
      '  <meta property="og:image:alt" content="Ape-Açu — História do Ceará e Educação Básica (BNCC)" />',
      '  <meta name="twitter:card" content="summary_large_image" />',
      '  <meta name="twitter:title" content="Ape-Açu — História do Ceará e BNCC" />',
      `  <meta name="twitter:description" content="${SPA_DESCRIPTION}" />`,
      `  <meta name="twitter:image" content="${ogImageUrl}" />`,
      '  <style>html, body { background-color: #FAF6EE; color: #1B231E; } :focus-visible { outline: 2px solid #134B6B; outline-offset: 2px; }</style>',
    ];
    // SEO-04: Avoid duplicating canonical/Course JSON-LD on authenticated noindex SPA routes
    if (!injectNoIndex) {
      seoHeadLines.unshift(`  <link rel="canonical" href="${origin}/" />`);
      seoHeadLines.push(`  <script type="application/ld+json">${SPA_JSON_LD}</script>`);
    }
    out = out.replace('</head>', `${seoHeadLines.join('\n')}\n</head>`);
  }
  if (out.includes('You need to enable JavaScript to run this app.')) {
    out = out.replace(
      /<noscript>[^<]*You need to enable JavaScript to run this app\.[^<]*<\/noscript>/,
      `<noscript><main style="max-width:680px;margin:40px auto;padding:24px;background:#fff;border:1px solid #dfd5c0;border-radius:16px;font-family:system-ui,sans-serif;line-height:1.6"><h1 style="color:#167956;margin-top:0">Ape-Açu — História do Ceará e Educação Básica (BNCC)</h1><p>${SPA_DESCRIPTION}</p><p>Para usar a trilha interativa e a Mesa de Análise Documental, ative o JavaScript no navegador ou acesse nossas páginas públicas:</p><nav style="display:flex;flex-wrap:wrap;gap:10px;margin-top:14px"><a href="/historia-do-ceara" style="color:#134b6b;font-weight:700">Curso de História do Ceará</a> · <a href="/glossario" style="color:#134b6b;font-weight:700">Glossário e Fontes</a> · <a href="/professores" style="color:#134b6b;font-weight:700">Para Professores</a> · <a href="/onboarding" style="color:#167956;font-weight:700">Começar gratuitamente</a></nav></main></noscript>`,
    );
  }
  if (injectNoIndex && !out.includes('name="robots"')) {
    out = out.includes('</head>')
      ? out.replace('</head>', '  <meta name="robots" content="noindex, follow" />\n</head>')
      : `<meta name="robots" content="noindex, follow" />${out}`;
  }
  return out;
}

function getCachedEnhancedHtml(
  filePath: string,
  origin: string,
  mtimeMs: number,
  injectNoIndex: boolean,
): PrecompressedPayload {
  const cacheKey = `${filePath}:${origin}:${mtimeMs}:${injectNoIndex ? '1' : '0'}`;
  const cached = htmlCache.get(cacheKey);
  if (cached) return cached;

  const rawHtml = fs.readFileSync(filePath, 'utf8');
  const enhanced = enhanceSpaHtml(rawHtml, origin, injectNoIndex);
  const entry = precompressPayload(Buffer.from(enhanced, 'utf8'));

  if (htmlCache.size >= MAX_HTML_CACHE_ENTRIES) {
    const oldestKey = htmlCache.keys().next().value;
    if (oldestKey) htmlCache.delete(oldestKey);
  }
  htmlCache.set(cacheKey, entry);
  return entry;
}

function sendStaticFile(
  req: IncomingMessage,
  res: ServerResponse,
  filePath: string,
  relPath: string,
  stat: fs.Stats,
  injectNoIndex: boolean = false,
): void {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
  const cacheControl = resolveCacheControl(relPath, ext);
  const compressible = COMPRESSIBLE_EXTS.has(ext);
  const isHead = (req.method ?? 'GET').toUpperCase() === 'HEAD';

  if (ext === '.html') {
    const origin = resolvePublicOrigin(req);
    const entry = getCachedEnhancedHtml(filePath, origin, stat.mtimeMs, injectNoIndex);
    sendPrecompressedBuffer(req, res, 200, contentType, cacheControl, entry, injectNoIndex);
    return;
  }

  const baseHeaders: Record<string, string> = {
    'Content-Type': contentType,
    'Cache-Control': cacheControl,
    ...buildSecurityHeaders(req, false),
  };

  if (compressible && stat.size >= 512) {
    const accept = String(req.headers['accept-encoding'] ?? '').toLowerCase();
    baseHeaders['Vary'] = 'Accept-Encoding';

    // Prefer build-time precompressed sidecar files (.br / .gz) — zero Event Loop blocking
    if (accept.includes('br')) {
      const brPath = `${filePath}.br`;
      if (fs.existsSync(brPath)) {
        const brStat = fs.statSync(brPath);
        if (brStat.isFile()) {
          res.writeHead(200, {
            ...baseHeaders,
            'Content-Encoding': 'br',
            'Content-Length': String(brStat.size),
          });
          if (isHead) {
            res.end();
            return;
          }
          fs.createReadStream(brPath).pipe(res);
          return;
        }
      }
    }

    if (accept.includes('gzip')) {
      const gzPath = `${filePath}.gz`;
      if (fs.existsSync(gzPath)) {
        const gzStat = fs.statSync(gzPath);
        if (gzStat.isFile()) {
          res.writeHead(200, {
            ...baseHeaders,
            'Content-Encoding': 'gzip',
            'Content-Length': String(gzStat.size),
          });
          if (isHead) {
            res.end();
            return;
          }
          fs.createReadStream(gzPath).pipe(res);
          return;
        }
      }
    }

    // Async streaming fallback when sidecars are absent (e.g. ad-hoc test directories)
    if (accept.includes('br')) {
      res.writeHead(200, { ...baseHeaders, 'Content-Encoding': 'br' });
      if (isHead) {
        res.end();
        return;
      }
      fs.createReadStream(filePath)
        .pipe(
          zlib.createBrotliCompress({
            params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 },
          }),
        )
        .pipe(res);
      return;
    }

    if (accept.includes('gzip')) {
      res.writeHead(200, { ...baseHeaders, 'Content-Encoding': 'gzip' });
      if (isHead) {
        res.end();
        return;
      }
      fs.createReadStream(filePath).pipe(zlib.createGzip()).pipe(res);
      return;
    }
  }

  res.writeHead(200, {
    ...baseHeaders,
    'Content-Length': String(stat.size),
  });
  if (isHead) {
    res.end();
    return;
  }
  fs.createReadStream(filePath).pipe(res);
}

const NOT_FOUND_HTML_ENTRY = precompressPayload(
  Buffer.from(
    `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, follow" />
  <title>Página não encontrada — Ape-Açu</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #FAF6EE; color: #1B231E; margin: 0; padding: 48px 20px; text-align: center; }
    .card { max-width: 520px; margin: 0 auto; background: #FFFFFF; border: 1px solid #DFD5C0; border-radius: 16px; padding: 28px; }
    a { display: inline-block; margin: 8px 6px 0; padding: 10px 16px; border-radius: 10px; text-decoration: none; font-weight: 700; }
    .p { background: #167956; color: #FFFFFF; }
    .s { border: 1.5px solid #134B6B; color: #134B6B; }
  </style>
</head>
<body>
  <main class="card">
    <h1>Página não encontrada (404)</h1>
    <p>O endereço que você acessou não existe no Ape-Açu.</p>
    <a class="p" href="/">Voltar ao início</a>
    <a class="s" href="/historia-do-ceara">Curso de História do Ceará</a>
  </main>
</body>
</html>`,
    'utf8',
  ),
);

function sendNotFoundHtml(req: IncomingMessage, res: ServerResponse): void {
  sendPrecompressedBuffer(req, res, 404, 'text/html; charset=utf-8', 'no-cache', NOT_FOUND_HTML_ENTRY);
}

/**
 * Serves exported Expo Web static files, applies HTTP compression, injects noindex on transactional routes,
 * serves known SPA fallback routes, and returns real HTTP 404 for unknown paths.
 */
export function tryServeStaticWeb(
  req: IncomingMessage,
  res: ServerResponse,
  pathname: string,
  staticDir: string,
): boolean {
  const method = (req.method ?? 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    return false;
  }
  if (pathname === '/api' || pathname.startsWith('/api/')) {
    return false;
  }

  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return true;
  }

  if (decoded.includes('\0')) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return true;
  }

  const root = path.resolve(staticDir);
  const rel = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  const target = path.resolve(root, rel);

  if (target !== root && !target.startsWith(root + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return true;
  }

  const normalizedRel = path.relative(root, target).replace(/\\/g, '/');

  if (fs.existsSync(target)) {
    const targetStat = fs.statSync(target);
    if (targetStat.isFile()) {
      sendStaticFile(req, res, target, normalizedRel, targetStat, isNoIndexRoute(decoded));
      return true;
    }
  }

  if (path.extname(rel).length > 0) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return true;
  }

  const htmlFallback = `${target}.html`;
  if (
    (htmlFallback === root || htmlFallback.startsWith(root + path.sep)) &&
    fs.existsSync(htmlFallback)
  ) {
    const fallbackStat = fs.statSync(htmlFallback);
    if (fallbackStat.isFile()) {
      sendStaticFile(req, res, htmlFallback, `${normalizedRel}.html`, fallbackStat, isNoIndexRoute(decoded));
      return true;
    }
  }

  if (!isKnownSpaRoute(decoded)) {
    sendNotFoundHtml(req, res);
    return true;
  }

  const indexPath = path.join(root, 'index.html');
  if (!fs.existsSync(indexPath)) {
    return false;
  }
  const indexStat = fs.statSync(indexPath);
  sendStaticFile(req, res, indexPath, 'index.html', indexStat, isNoIndexRoute(decoded));
  return true;
}
