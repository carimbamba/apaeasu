import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import zlib from 'node:zlib';
import { CEARA_PILOT_COURSE } from '@ape-acu/shared';
import { openDatabase } from '../../apps/api/src/db/client.ts';
import { seedDatabase } from '../../apps/api/src/db/seed.ts';
import { safeJsonLd } from '../../apps/api/src/routes/seo-public-routes.ts';
import { createApiServer } from '../../apps/api/src/server.ts';

function httpGetRaw(
  url: string,
  headers: Record<string, string> = {},
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer }> {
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

describe('SEO Técnico, SSR Programático, Canonical, Open Graph & Compressão (SEO-01..SEO-08)', () => {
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

  it('SEO-01: locks canonical and sitemap origin to PUBLIC_BASE_URL and supports 301 canonical redirect', async () => {
    const prevBase = process.env.PUBLIC_BASE_URL;
    const prevRedir = process.env.CANONICAL_REDIRECT;
    try {
      process.env.PUBLIC_BASE_URL = 'https://apeacu.exemplo.org.br';
      process.env.CANONICAL_REDIRECT = '0';

      const sm = await httpGetRaw(`${baseUrl}/sitemap.xml`, {
        'X-Forwarded-Host': 'evil.example',
      });
      assert.equal(sm.status, 200);
      const xml = sm.body.toString('utf8');
      assert.match(xml, /https:\/\/apeacu\.exemplo\.org\.br\/historia-do-ceara/);
      assert.ok(!xml.includes('evil.example'));

      const page = await httpGetRaw(`${baseUrl}/historia-do-ceara`, {
        'X-Forwarded-Host': 'evil.example',
      });
      assert.equal(page.status, 200);
      const html = page.body.toString('utf8');
      assert.match(html, /<link rel="canonical" href="https:\/\/apeacu\.exemplo\.org\.br\/historia-do-ceara"/);
      assert.ok(!html.includes('evil.example'));

      process.env.CANONICAL_REDIRECT = '1';
      const redir = await httpGetRaw(`${baseUrl}/historia-do-ceara`, {
        Host: 'old-host.example',
      });
      assert.equal(redir.status, 301);
      assert.equal(redir.headers.location, 'https://apeacu.exemplo.org.br/historia-do-ceara');
    } finally {
      if (prevBase === undefined) delete process.env.PUBLIC_BASE_URL;
      else process.env.PUBLIC_BASE_URL = prevBase;
      if (prevRedir === undefined) delete process.env.CANONICAL_REDIRECT;
      else process.env.CANONICAL_REDIRECT = prevRedir;
    }
  });

  it('SEO-02: /robots.txt allows crawling noindex SPA routes and disallows only /api/', async () => {
    const robots = await fetch(`${baseUrl}/robots.txt`);
    assert.equal(robots.status, 200);
    assert.match(robots.headers.get('content-type') ?? '', /text\/plain/);
    const robotsTxt = await robots.text();
    assert.match(robotsTxt, /Disallow:\s*\/api\//);
    assert.ok(!robotsTxt.includes('Disallow: /onboarding'));
    assert.ok(!robotsTxt.includes('Disallow: /settings'));
    assert.ok(!robotsTxt.includes('Disallow: /lesson/'));
    assert.match(robotsTxt, /Sitemap:\s*http:\/\/127\.0\.0\.1:\d+\/sitemap\.xml/);
  });

  it('SEO-03, SEO-06, SEO-07 & SEO-08: renders SSR showcase on / and public pages with OG image, BNCC LearningResource, escaped JSON-LD and BreadcrumbList', async () => {
    const escaped = safeJsonLd({ payload: '</script><script>alert(1)</script>' });
    assert.ok(!escaped.includes('</script>'));
    assert.match(escaped, /\\u003c\/script\\u003e/);

    const og = await httpGetRaw(`${baseUrl}/og-ape-acu.png`);
    assert.equal(og.status, 200);
    assert.equal(og.headers['content-type'], 'image/png');
    assert.deepEqual(Array.from(og.body.subarray(0, 4)), [0x89, 0x50, 0x4e, 0x47]);
    assert.ok(og.body.length < 150 * 1024);

    const root = await fetch(`${baseUrl}/`);
    assert.equal(root.status, 200);
    assert.equal(root.headers.get('x-frame-options'), 'DENY');
    assert.equal(root.headers.get('x-content-type-options'), 'nosniff');
    assert.match(root.headers.get('content-security-policy') ?? '', /frame-ancestors 'none'/);
    const rootHtml = await root.text();
    assert.ok(!rootHtml.includes('noindex'));
    assert.match(rootHtml, /<h1[^>]*>História do Ceará/);
    assert.match(rootHtml, /<link rel="canonical" href="http:\/\/127\.0\.0\.1:\d+\/"/);
    assert.match(rootHtml, /property="og:image" content="[^"]+\/og-ape-acu\.png"/);
    assert.match(rootHtml, /property="og:image:width" content="1200"/);
    assert.match(rootHtml, /property="og:image:height" content="630"/);
    assert.match(rootHtml, /name="twitter:card" content="summary_large_image"/);
    assert.match(rootHtml, /"@type":"LearningResource"/);
    assert.match(rootHtml, /"educationalFramework":"BNCC"/);
    assert.match(rootHtml, /href="\/privacidade"/);

    for (const route of ['/historia-do-ceara', '/glossario', '/professores', '/privacidade']) {
      const res = await fetch(`${baseUrl}${route}`);
      assert.equal(res.status, 200, route);
      assert.equal(res.headers.get('x-frame-options'), 'DENY', route);
      assert.equal(res.headers.get('x-content-type-options'), 'nosniff', route);
      assert.match(res.headers.get('content-security-policy') ?? '', /frame-ancestors 'none'/, route);
      const html = await res.text();
      assert.match(html, /<html lang="pt-BR">/);
      assert.match(html, /<h1[^>]*>/);
      assert.match(html, /<meta name="description" content="[^"]+"/);
      assert.match(html, /<link rel="canonical" href="http/);
      assert.match(html, /<nav class="breadcrumb" aria-label="Breadcrumb">/);
      assert.match(html, /"@type":"BreadcrumbList"/);
      assert.match(html, /:focus-visible/);
    }
  });

  it('SEO-05: 301-redirects /glossario-publico to /glossario, publishes dynamic sitemap URLs with lastmod, renders term/source pages and /privacidade', async () => {
    const legacy = await httpGetRaw(`${baseUrl}/glossario-publico`);
    assert.equal(legacy.status, 301);
    assert.match(String(legacy.headers.location), /\/glossario$/);

    const expectedSitemapCount =
      5 + CEARA_PILOT_COURSE.glossaryTerms.length + CEARA_PILOT_COURSE.primarySources.length;
    const sitemap = await fetch(`${baseUrl}/sitemap.xml`);
    assert.equal(sitemap.status, 200);
    const xml = await sitemap.text();
    const locs = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g)).map((m) => m[1]!);
    const lastmods = Array.from(xml.matchAll(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/g));
    assert.equal(locs.length, expectedSitemapCount);
    assert.equal(lastmods.length, expectedSitemapCount);
    assert.ok(locs.some((u) => u.endsWith('/glossario')));
    assert.ok(locs.some((u) => u.endsWith('/privacidade')));
    assert.ok(!locs.some((u) => u.endsWith('/glossario-publico')));

    const prevDpo = process.env.PUBLIC_DPO_EMAIL;
    try {
      process.env.PUBLIC_DPO_EMAIL = 'dpo@apeacu.edu.br';
      const privRes = await fetch(`${baseUrl}/privacidade`);
      assert.equal(privRes.status, 200);
      const privHtml = await privRes.text();
      assert.match(privHtml, /LGPD/);
      assert.match(privHtml, /Art\. 14/);
      assert.match(privHtml, /Art\. 18/);
      assert.match(privHtml, /mailto:dpo@apeacu\.edu\.br/);
    } finally {
      if (prevDpo === undefined) delete process.env.PUBLIC_DPO_EMAIL;
      else process.env.PUBLIC_DPO_EMAIL = prevDpo;
    }

    const termUrl = locs.find((u) => /\/glossario\/[^/]+$/.test(u));
    const sourceUrl = locs.find((u) => /\/fontes\/[^/]+$/.test(u));
    assert.ok(termUrl && sourceUrl);

    const termRes = await fetch(termUrl);
    assert.equal(termRes.status, 200);
    const termHtml = await termRes.text();
    assert.match(termHtml, /"@type":"DefinedTerm"/);
    assert.match(termHtml, /"@type":"BreadcrumbList"/);

    const sourceRes = await fetch(sourceUrl);
    assert.equal(sourceRes.status, 200);
    const sourceHtml = await sourceRes.text();
    assert.match(sourceHtml, /"@type":"LearningResource"/);
    assert.match(sourceHtml, /"educationalFramework":"BNCC"/);
    assert.match(sourceHtml, /"@type":"BreadcrumbList"/);

    assert.equal((await fetch(`${baseUrl}/glossario/termo-que-nao-existe`)).status, 404);
    assert.equal((await fetch(`${baseUrl}/fontes/fonte-que-nao-existe`)).status, 404);
  });

  it('SEO-04: returns noindex meta, X-Robots-Tag, and omits duplicate Course JSON-LD on authenticated SPA routes', async () => {
    for (const route of ['/onboarding', '/learn', '/teacher', '/teams', '/profile', '/research']) {
      const res = await fetch(`${baseUrl}${route}`);
      assert.equal(res.status, 200, route);
      assert.equal(res.headers.get('x-robots-tag'), 'noindex, follow', route);
      const html = await res.text();
      assert.match(html, /<meta name="robots" content="noindex, follow"/, route);
      assert.ok(!html.includes('"@type":"Course"'), `${route} should not duplicate Course JSON-LD`);
    }

    const missing = await fetch(`${baseUrl}/pagina-totalmente-inexistente`);
    assert.equal(missing.status, 404);
    assert.match(await missing.text(), /404/);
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
