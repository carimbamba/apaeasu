import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import zlib from 'node:zlib';
import { openDatabase } from '../../apps/api/src/db/client.ts';
import { seedDatabase } from '../../apps/api/src/db/seed.ts';
import { createApiServer } from '../../apps/api/src/server.ts';

function httpGetRaw(url: string, headers: Record<string, string> = {}): Promise<{
  status: number;
  headers: http.IncomingHttpHeaders;
  body: Buffer;
}> {
  return new Promise((resolve, reject) => {
    const req = http.get(url, { headers }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
      res.on('end', () =>
        resolve({
          status: res.statusCode ?? 0,
          headers: res.headers,
          body: Buffer.concat(chunks),
        }),
      );
    });
    req.on('error', reject);
  });
}

describe('SEO technical routes, real 404, noindex & HTTP compression', () => {
  let baseUrl = '';
  let closeServer: () => Promise<void>;
  let tmpRoot = '';

  before(async () => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ape-acu-seo-'));
    const staticDir = path.join(tmpRoot, 'dist');
    fs.mkdirSync(path.join(staticDir, '_expo', 'static'), { recursive: true });
    fs.writeFileSync(
      path.join(staticDir, 'index.html'),
      '<!DOCTYPE html><html lang="pt-BR"><head><title>Ape-Açu</title></head><body>Ape-Acu</body></html>',
    );
    const largeBundle = `// bundle\n${'const apeAcu = "historia-do-ceara";\n'.repeat(80)}`;
    fs.writeFileSync(path.join(staticDir, '_expo', 'static', 'large.js'), largeBundle);

    const db = openDatabase(':memory:');
    seedDatabase(db);
    const { server } = createApiServer({ db, autoSeed: false, staticDir });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    closeServer = () =>
      new Promise((resolve) => {
        server.close(() => {
          db.close();
          resolve();
        });
      });
  });

  after(async () => {
    await closeServer();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('serves valid /robots.txt and /sitemap.xml', async () => {
    const robots = await fetch(`${baseUrl}/robots.txt`);
    assert.equal(robots.status, 200);
    assert.match(robots.headers.get('content-type') ?? '', /text\/plain/);
    const robotsTxt = await robots.text();
    assert.match(robotsTxt, /Disallow:\s*\/api\//);
    assert.match(robotsTxt, /Disallow:\s*\/onboarding/);
    assert.match(robotsTxt, /Sitemap:\s*http:\/\/127\.0\.0\.1:\d+\/sitemap\.xml/);

    const sitemap = await fetch(`${baseUrl}/sitemap.xml`);
    assert.equal(sitemap.status, 200);
    assert.match(sitemap.headers.get('content-type') ?? '', /application\/xml/);
    const xml = await sitemap.text();
    assert.match(xml, /\/historia-do-ceara/);
    assert.match(xml, /\/glossario-publico/);
    assert.match(xml, /\/professores/);
  });

  it('renders semantic SSR HTML public pages with pt-BR, h1, meta description, JSON-LD and security headers', async () => {
    for (const route of ['/historia-do-ceara', '/glossario-publico', '/professores']) {
      const res = await fetch(`${baseUrl}${route}`);
      assert.equal(res.status, 200, route);
      assert.match(res.headers.get('content-type') ?? '', /text\/html/);
      assert.equal(res.headers.get('x-frame-options'), 'DENY', route);
      assert.equal(res.headers.get('x-content-type-options'), 'nosniff', route);
      assert.match(res.headers.get('content-security-policy') ?? '', /frame-ancestors 'none'/, route);
      const html = await res.text();
      assert.match(html, /<html lang="pt-BR">/);
      assert.match(html, /<h1[^>]*>/);
      assert.match(html, /<meta name="description" content="[^"]+"/);
      assert.match(html, /<link rel="canonical" href="http/);
      assert.match(html, /application\/ld\+json/);
    }
  });

  it('returns real HTTP 404 for unknown routes and injects noindex on transactional routes', async () => {
    const missing = await fetch(`${baseUrl}/pagina-totalmente-inexistente`);
    assert.equal(missing.status, 404);
    assert.match(await missing.text(), /404/);

    const onboarding = await fetch(`${baseUrl}/onboarding`);
    assert.equal(onboarding.status, 200);
    assert.match(await onboarding.text(), /<meta name="robots" content="noindex, follow"/);

    const root = await fetch(`${baseUrl}/`);
    assert.equal(root.status, 200);
    assert.equal(root.headers.get('x-frame-options'), 'DENY');
    assert.equal(root.headers.get('x-content-type-options'), 'nosniff');
    assert.match(root.headers.get('content-security-policy') ?? '', /frame-ancestors 'none'/);
    assert.ok(!(await root.text()).includes('noindex'));
  });

  it('compresses large static JS bundles with gzip when Accept-Encoding: gzip is sent', async () => {
    const res = await httpGetRaw(`${baseUrl}/_expo/static/large.js`, {
      'Accept-Encoding': 'gzip',
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers['content-encoding'], 'gzip');
    assert.equal(res.headers['vary'], 'Accept-Encoding');
    const decoded = zlib.gunzipSync(res.body).toString('utf8');
    assert.match(decoded, /historia-do-ceara/);
  });
});
