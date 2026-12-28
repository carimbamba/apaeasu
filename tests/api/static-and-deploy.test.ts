import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { openDatabase } from '../../apps/api/src/db/client.ts';
import { seedDatabase } from '../../apps/api/src/db/seed.ts';
import { createApiServer } from '../../apps/api/src/server.ts';

describe('Static Web SPA serving, traversal guard and configurable CORS', () => {
  let baseUrl = '';
  let closeServer: () => Promise<void>;
  let tmpRoot = '';
  let staticDir = '';
  let originalCorsOrigin: string | undefined;

  before(async () => {
    originalCorsOrigin = process.env.CORS_ORIGIN;
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ape-acu-static-'));
    staticDir = path.join(tmpRoot, 'dist');
    fs.mkdirSync(path.join(staticDir, '_expo', 'static'), { recursive: true });
    fs.writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html><html><body>Ape-Acu SPA</body></html>');
    fs.writeFileSync(path.join(staticDir, '_expo', 'static', 'app.js'), 'console.log("ape-acu");');
    fs.writeFileSync(path.join(tmpRoot, 'secret.txt'), 'segredo-fora-do-dist');

    const db = openDatabase(':memory:');
    seedDatabase(db);
    const { server } = createApiServer({
      db,
      autoSeed: false,
      staticDir,
    });
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
    closeServer = () =>
      new Promise((resolve) => {
        server.close(() => {
          db.close();
          resolve();
        });
      });
  });

  after(async () => {
    if (originalCorsOrigin === undefined) {
      delete process.env.CORS_ORIGIN;
    } else {
      process.env.CORS_ORIGIN = originalCorsOrigin;
    }
    await closeServer();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('serves SSR showcase on / and index.html on SPA fallback routes without extension', async () => {
    const rootRes = await fetch(`${baseUrl}/`);
    assert.equal(rootRes.status, 200);
    assert.match(rootRes.headers.get('content-type') ?? '', /text\/html/);
    const rootHtml = await rootRes.text();
    assert.match(rootHtml, /<h1[^>]*>/);
    assert.match(rootHtml, /<link rel="canonical" href="http/);

    const onboardingRes = await fetch(`${baseUrl}/onboarding`);
    assert.equal(onboardingRes.status, 200);
    assert.match(onboardingRes.headers.get('content-type') ?? '', /text\/html/);
    assert.equal(onboardingRes.headers.get('cache-control'), 'no-cache');
    assert.equal(onboardingRes.headers.get('x-robots-tag'), 'noindex, follow');
    assert.match(await onboardingRes.text(), /Ape-Acu SPA/);

    const spaRes = await fetch(`${baseUrl}/lesson/sess_123`);
    assert.equal(spaRes.status, 200);
    assert.match(spaRes.headers.get('content-type') ?? '', /text\/html/);
    assert.equal(spaRes.headers.get('x-robots-tag'), 'noindex, follow');
    assert.match(await spaRes.text(), /Ape-Acu SPA/);
  });

  it('serves static JS bundles with immutable cache and returns 404 for missing file extensions', async () => {
    const assetRes = await fetch(`${baseUrl}/_expo/static/app.js`);
    assert.equal(assetRes.status, 200);
    assert.match(assetRes.headers.get('content-type') ?? '', /application\/javascript/);
    assert.equal(assetRes.headers.get('cache-control'), 'public, max-age=31536000, immutable');
    assert.equal(await assetRes.text(), 'console.log("ape-acu");');

    const missingAssetRes = await fetch(`${baseUrl}/nao-existe.js`);
    assert.equal(missingAssetRes.status, 404);
  });

  it('blocks path traversal attempts and preserves /api 404 JSON responses', async () => {
    const traversalRes = await fetch(`${baseUrl}/%2e%2e/secret.txt`);
    assert.ok(traversalRes.status === 403 || traversalRes.status === 404);
    const traversalBody = await traversalRes.text();
    assert.ok(!traversalBody.includes('segredo-fora-do-dist'));

    const apiMissingRes = await fetch(`${baseUrl}/api/v1/rota-inexistente`);
    assert.equal(apiMissingRes.status, 404);
    const json = (await apiMissingRes.json()) as { error: string };
    assert.equal(json.error, 'ROUTE_NOT_FOUND');
  });

  it('applies configured CORS_ORIGIN on OPTIONS preflight and JSON responses', async () => {
    process.env.CORS_ORIGIN = 'https://apeacu.exemplo.edu.br,https://outro.exemplo.edu.br';

    const optRes = await fetch(`${baseUrl}/api/v1/health`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://outro.exemplo.edu.br' },
    });
    assert.equal(optRes.status, 204);
    assert.equal(optRes.headers.get('access-control-allow-origin'), 'https://outro.exemplo.edu.br');
    assert.equal(optRes.headers.get('vary'), 'Origin');

    const healthRes = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { Origin: 'https://apeacu.exemplo.edu.br' },
    });
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('access-control-allow-origin'), 'https://apeacu.exemplo.edu.br');
  });
});
