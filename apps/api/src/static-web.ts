import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
};

export function resolveDefaultWebDistDir(): string {
  return path.resolve(__dirname, '../../mobile/dist');
}

export function hasStaticWebBuild(staticDir: string): boolean {
  return fs.existsSync(path.join(staticDir, 'index.html'));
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

function sendStaticFile(
  req: IncomingMessage,
  res: ServerResponse,
  filePath: string,
  relPath: string,
): void {
  const ext = path.extname(filePath).toLowerCase();
  const stat = fs.statSync(filePath);
  const headers = {
    'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
    'Content-Length': String(stat.size),
    'Cache-Control': resolveCacheControl(relPath, ext),
  };

  res.writeHead(200, headers);
  if ((req.method ?? 'GET').toUpperCase() === 'HEAD') {
    res.end();
    return;
  }
  fs.createReadStream(filePath).pipe(res);
}

/**
 * Serves exported Expo Web static files and SPA fallback routes while protecting against path traversal.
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

  if (fs.existsSync(target) && fs.statSync(target).isFile()) {
    sendStaticFile(req, res, target, normalizedRel);
    return true;
  }

  if (path.extname(rel).length > 0) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return true;
  }

  const htmlFallback = `${target}.html`;
  if (
    (htmlFallback === root || htmlFallback.startsWith(root + path.sep)) &&
    fs.existsSync(htmlFallback) &&
    fs.statSync(htmlFallback).isFile()
  ) {
    sendStaticFile(req, res, htmlFallback, `${normalizedRel}.html`);
    return true;
  }

  const indexPath = path.join(root, 'index.html');
  if (!fs.existsSync(indexPath)) {
    return false;
  }
  sendStaticFile(req, res, indexPath, 'index.html');
  return true;
}
