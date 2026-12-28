import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import {
  CEARA_PILOT_COURSE,
  RESEARCH_BUNDLE,
  type ClaimRef,
  type GlossaryTermRef,
  type PrimarySourceRef,
} from '@ape-acu/shared';
import type { RouteContext } from './route-utils.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const OG_IMAGE_PATH = path.resolve(__dirname, '../../assets/og-ape-acu.png');
const OG_IMAGE_BUFFER = fs.existsSync(OG_IMAGE_PATH) ? fs.readFileSync(OG_IMAGE_PATH) : null;
const HOST_PATTERN = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/;
const PUBLIC_LASTMOD = process.env.PUBLIC_BUILD_DATE?.trim() || new Date().toISOString().slice(0, 10);

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Serializes JSON-LD safely for embedding inside <script type="application/ld+json">,
 * preventing breakout via </script> or line separators (SEO-07).
 */
export function safeJsonLd(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function slugifyPtBr(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

interface IndexedTerm {
  slug: string;
  term: GlossaryTermRef;
}

interface IndexedSource {
  slug: string;
  source: PrimarySourceRef;
}

function buildUniqueSlug<T>(items: T[], labelOf: (item: T) => string, fallbackPrefix: string): Map<string, T> {
  const map = new Map<string, T>();
  for (let i = 0; i < items.length; i++) {
    const item = items[i]!;
    const base = slugifyPtBr(labelOf(item)) || `${fallbackPrefix}-${i + 1}`;
    let candidate = base;
    let n = 2;
    while (map.has(candidate)) {
      candidate = `${base}-${n++}`;
    }
    map.set(candidate, item);
  }
  return map;
}

const TERM_BY_SLUG = buildUniqueSlug(
  CEARA_PILOT_COURSE.glossaryTerms,
  (t) => t.grafia_oficial,
  'termo',
);
const INDEXED_TERMS: IndexedTerm[] = Array.from(TERM_BY_SLUG.entries()).map(([slug, term]) => ({
  slug,
  term,
}));
const SLUG_BY_TERM_KEY = new Map(INDEXED_TERMS.map((x) => [x.term.grafia_oficial, x.slug]));

const SOURCE_BY_SLUG = buildUniqueSlug(
  CEARA_PILOT_COURSE.primarySources,
  (s) => s.title,
  'fonte',
);
const INDEXED_SOURCES: IndexedSource[] = Array.from(SOURCE_BY_SLUG.entries()).map(
  ([slug, source]) => ({ slug, source }),
);
const SLUG_BY_SOURCE_ID = new Map<string, string>();
for (const entry of INDEXED_SOURCES) {
  SLUG_BY_SOURCE_ID.set(entry.source.id, entry.slug);
  if (entry.source.sourceCode) {
    SLUG_BY_SOURCE_ID.set(entry.source.sourceCode, entry.slug);
  }
}

const CLAIM_BY_ID = new Map<string, ClaimRef>(CEARA_PILOT_COURSE.claims.map((c) => [c.id, c]));

const ALL_COURSE_BNCC_CODES = Array.from(
  new Set(CEARA_PILOT_COURSE.nodes.flatMap((n) => n.bnccCodes)),
).sort();

function buildBnccAlignment(codes: string[]) {
  return codes.map((code) => ({
    '@type': 'AlignmentObject',
    alignmentType: 'teaches',
    educationalFramework: 'BNCC',
    targetName: code,
  }));
}

/**
 * Resolves the canonical public origin safely, preventing Host Header Poisoning (SEO-01).
 * Always prefers PUBLIC_BASE_URL; in production never trusts arbitrary X-Forwarded-Host headers.
 */
export function resolvePublicOrigin(req: IncomingMessage): string {
  const configured = process.env.PUBLIC_BASE_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  if (process.env.NODE_ENV === 'production') {
    const renderUrl = process.env.RENDER_EXTERNAL_URL?.trim();
    return renderUrl ? renderUrl.replace(/\/+$/, '') : 'https://ape-acu.onrender.com';
  }
  const trustProxy = process.env.TRUST_PROXY === '1';
  const protoRaw = trustProxy ? req.headers['x-forwarded-proto'] : undefined;
  const protoCandidate =
    typeof protoRaw === 'string' && protoRaw.trim()
      ? protoRaw.split(',')[0]!.trim().toLowerCase()
      : 'http';
  const proto = protoCandidate === 'https' ? 'https' : 'http';

  const hostRaw = trustProxy
    ? (req.headers['x-forwarded-host'] ?? req.headers.host)
    : req.headers.host;
  const hostCandidate =
    typeof hostRaw === 'string' && hostRaw.trim() ? hostRaw.split(',')[0]!.trim() : '';
  const host = HOST_PATTERN.test(hostCandidate) ? hostCandidate : '127.0.0.1:3001';
  return `${proto}://${host}`;
}

function maybeRedirectCanonicalHost(
  req: IncomingMessage,
  res: ServerResponse,
  pathname: string,
): boolean {
  if (process.env.CANONICAL_REDIRECT !== '1') return false;
  const configured = process.env.PUBLIC_BASE_URL?.trim();
  if (!configured) return false;
  if (pathname === '/api' || pathname.startsWith('/api/')) return false;

  let canonicalUrl: URL;
  try {
    canonicalUrl = new URL(configured);
  } catch {
    return false;
  }

  const trustProxy = process.env.TRUST_PROXY === '1';
  const hostRaw = trustProxy
    ? (req.headers['x-forwarded-host'] ?? req.headers.host)
    : req.headers.host;
  const incomingHost =
    typeof hostRaw === 'string' && hostRaw.trim()
      ? hostRaw.split(',')[0]!.trim().toLowerCase()
      : '';

  if (!incomingHost || incomingHost === canonicalUrl.host.toLowerCase()) {
    return false;
  }

  const target = `${canonicalUrl.origin}${req.url ?? '/'}`;
  res.writeHead(301, {
    Location: target,
    'Cache-Control': 'public, max-age=3600',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end();
  return true;
}

interface CachedSeoEntry {
  raw: Buffer;
  br: Buffer;
  gz: Buffer;
  contentType: string;
  cacheControl: string;
}

const MAX_SEO_CACHE_ENTRIES = 128;
const seoResponseCache = new Map<string, CachedSeoEntry>();

function buildCachedSeoEntry(
  contentType: string,
  body: string,
  cacheControl: string,
): CachedSeoEntry {
  const raw = Buffer.from(body, 'utf8');
  if (raw.length < 512) {
    return { raw, br: raw, gz: raw, contentType, cacheControl };
  }
  return {
    raw,
    br: zlib.brotliCompressSync(raw, {
      params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6 },
    }),
    gz: zlib.gzipSync(raw, { level: 9 }),
    contentType,
    cacheControl,
  };
}

function sendCachedSeo(
  req: IncomingMessage,
  res: ServerResponse,
  cacheKey: string,
  contentType: string,
  buildBody: () => string,
  cacheControl: string = 'public, max-age=3600',
): void {
  let entry = seoResponseCache.get(cacheKey);
  if (!entry) {
    entry = buildCachedSeoEntry(contentType, buildBody(), cacheControl);
    if (seoResponseCache.size >= MAX_SEO_CACHE_ENTRIES) {
      const oldestKey = seoResponseCache.keys().next().value;
      if (oldestKey) seoResponseCache.delete(oldestKey);
    }
    seoResponseCache.set(cacheKey, entry);
  }

  const accept = String(req.headers['accept-encoding'] ?? '').toLowerCase();
  const proto = String(req.headers['x-forwarded-proto'] ?? '').toLowerCase();
  const headers: Record<string, string> = {
    'Content-Type': entry.contentType,
    'Cache-Control': entry.cacheControl,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Content-Security-Policy':
      "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' http: https:; object-src 'none'; frame-ancestors 'none'; base-uri 'self'",
    Vary: 'Accept-Encoding',
  };
  if (proto.includes('https') || process.env.NODE_ENV === 'production') {
    headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
  }

  let payload: Buffer = entry.raw;
  if (entry.raw.length >= 512) {
    if (accept.includes('br')) {
      payload = entry.br;
      headers['Content-Encoding'] = 'br';
    } else if (accept.includes('gzip')) {
      payload = entry.gz;
      headers['Content-Encoding'] = 'gzip';
    }
  }
  headers['Content-Length'] = String(payload.length);

  res.writeHead(200, headers);
  if ((req.method ?? 'GET').toUpperCase() === 'HEAD') {
    res.end();
    return;
  }
  res.end(payload);
}

interface BreadcrumbItem {
  name: string;
  path: string;
}

function renderPublicLayout(params: {
  origin: string;
  canonicalPath: string;
  title: string;
  description: string;
  jsonLdNodes: Array<Record<string, unknown>>;
  breadcrumbs?: BreadcrumbItem[];
  bodyHtml: string;
}): string {
  const canonical = `${params.origin}${params.canonicalPath}`;
  const ogImageUrl = `${params.origin}/og-ape-acu.png`;
  const graph: Array<Record<string, unknown>> = [...params.jsonLdNodes];

  let breadcrumbHtml = '';
  if (params.breadcrumbs && params.breadcrumbs.length > 0) {
    graph.push({
      '@type': 'BreadcrumbList',
      itemListElement: params.breadcrumbs.map((b, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: b.name,
        item: `${params.origin}${b.path}`,
      })),
    });

    breadcrumbHtml = `<nav class="breadcrumb" aria-label="Breadcrumb"><ol>${params.breadcrumbs
      .map((b, idx) => {
        const isLast = idx === params.breadcrumbs!.length - 1;
        return isLast
          ? `<li aria-current="page">${escapeHtml(b.name)}</li>`
          : `<li><a href="${escapeHtml(b.path)}">${escapeHtml(b.name)}</a></li>`;
      })
      .join('')}</ol></nav>`;
  }

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': graph,
  };

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(params.title)}</title>
  <meta name="description" content="${escapeHtml(params.description)}" />
  <link rel="canonical" href="${escapeHtml(canonical)}" />
  <meta name="theme-color" content="#167956" />
  <meta property="og:title" content="${escapeHtml(params.title)}" />
  <meta property="og:description" content="${escapeHtml(params.description)}" />
  <meta property="og:type" content="website" />
  <meta property="og:url" content="${escapeHtml(canonical)}" />
  <meta property="og:locale" content="pt_BR" />
  <meta property="og:image" content="${escapeHtml(ogImageUrl)}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="Ape-Açu — Plataforma de História do Ceará e Educação Básica (BNCC)" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(params.title)}" />
  <meta name="twitter:description" content="${escapeHtml(params.description)}" />
  <meta name="twitter:image" content="${escapeHtml(ogImageUrl)}" />
  <script type="application/ld+json">${safeJsonLd(jsonLd)}</script>
  <style>
    :root { --bg:#FAF6EE; --surface:#FFFFFF; --border:#DFD5C0; --text:#1B231E; --muted:#3E4C43; --primary:#167956; --research:#134B6B; --soft:#E2F4EC; }
    * { box-sizing: border-box; }
    :focus-visible { outline: 2px solid #134B6B; outline-offset: 2px; }
    body { margin: 0; font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: var(--bg); color: var(--text); line-height: 1.6; }
    .wrap { max-width: 960px; margin: 0 auto; padding: 24px 20px 56px; }
    header.site-header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; padding-bottom: 18px; border-bottom: 1px solid var(--border); margin-bottom: 20px; }
    .brand { font-size: 20px; font-weight: 900; letter-spacing: 0.08em; color: var(--primary); text-decoration: none; }
    nav.top-nav { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
    nav.top-nav a { color: var(--muted); text-decoration: none; font-size: 14px; font-weight: 700; padding: 6px 10px; border-radius: 8px; }
    nav.top-nav a:hover, nav.top-nav a[aria-current="page"] { background: var(--soft); color: var(--primary); }
    nav.top-nav a.cta { background: var(--primary); color: #FFFFFF; }
    nav.breadcrumb { margin-bottom: 16px; font-size: 13px; color: var(--muted); }
    nav.breadcrumb ol { list-style: none; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
    nav.breadcrumb li + li::before { content: "/"; margin-right: 6px; opacity: 0.6; }
    nav.breadcrumb a { color: var(--research); text-decoration: none; font-weight: 700; }
    h1 { font-size: clamp(28px, 4vw, 40px); line-height: 1.15; margin: 0 0 12px; color: var(--text); }
    h2 { font-size: 22px; margin: 28px 0 10px; color: var(--research); }
    h3 { font-size: 17px; margin: 0 0 6px; color: var(--text); }
    h3 a { color: var(--research); text-decoration: none; }
    h3 a:hover { text-decoration: underline; }
    .lead { font-size: 17px; color: var(--muted); margin: 0 0 20px; max-width: 72ch; }
    .card { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 18px; margin-bottom: 14px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 14px; }
    .badge { display: inline-block; font-size: 11px; font-weight: 800; padding: 3px 8px; border-radius: 999px; background: var(--soft); color: var(--primary); margin: 0 6px 6px 0; }
    .badge-blue { background: #E6F0F6; color: var(--research); }
    .quote { border-left: 4px solid var(--research); padding: 10px 14px; background: #EEF3F7; border-radius: 0 10px 10px 0; margin: 12px 0; }
    .cta-row { display: flex; flex-wrap: wrap; gap: 12px; margin: 20px 0; }
    .btn { display: inline-block; padding: 12px 20px; border-radius: 12px; text-decoration: none; font-weight: 800; font-size: 15px; }
    .btn-primary { background: var(--primary); color: #FFFFFF; }
    .btn-secondary { background: var(--surface); color: var(--research); border: 1.5px solid var(--research); }
    .card-link { display: inline-block; margin-top: 8px; color: var(--primary); font-weight: 800; font-size: 13px; text-decoration: none; }
    .card-link:hover { text-decoration: underline; }
    dl dt { font-weight: 800; color: var(--primary); margin-top: 12px; }
    dl dd { margin: 4px 0 0 0; color: var(--muted); }
    table { width: 100%; border-collapse: collapse; background: var(--surface); border-radius: 12px; overflow: hidden; border: 1px solid var(--border); }
    th, td { text-align: left; padding: 10px 12px; border-bottom: 1px solid var(--border); font-size: 14px; }
    th { background: #F5EFE2; color: var(--text); }
    footer { margin-top: 40px; padding-top: 18px; border-top: 1px solid var(--border); font-size: 13px; color: var(--muted); }
    footer a { color: var(--research); font-weight: 700; }
  </style>
</head>
<body>
  <div class="wrap">
    <header class="site-header">
      <a class="brand" href="/">APE-AÇU</a>
      <nav class="top-nav" aria-label="Navegação principal">
        <a href="/historia-do-ceara"${params.canonicalPath === '/historia-do-ceara' ? ' aria-current="page"' : ''}>História do Ceará</a>
        <a href="/glossario"${params.canonicalPath.startsWith('/glossario') || params.canonicalPath.startsWith('/fontes') ? ' aria-current="page"' : ''}>Glossário e Fontes</a>
        <a href="/professores"${params.canonicalPath === '/professores' ? ' aria-current="page"' : ''}>Professores</a>
        <a class="cta" href="/onboarding">Começar gratuitamente</a>
      </nav>
    </header>
    <main>
      ${breadcrumbHtml}
      ${params.bodyHtml}
    </main>
    <footer>
      <p><strong>Ape-Açu</strong> — Plataforma educacional aberta de História do Ceará e da Educação Básica (BNCC). Sem rastreadores comerciais e sem cobrança real nesta edição piloto.</p>
      <p>
        <a href="/">Início</a> ·
        <a href="/historia-do-ceara">Curso de História do Ceará</a> ·
        <a href="/glossario">Glossário e Fontes</a> ·
        <a href="/professores">Para Professores</a> ·
        <a href="/privacidade">Privacidade (LGPD)</a> ·
        <a href="/onboarding">Iniciar trilha interativa</a>
      </p>
    </footer>
  </div>
</body>
</html>`;
}

function buildHomeHtml(origin: string): string {
  const sampleSource = CEARA_PILOT_COURSE.primarySources[0]!;
  const sampleSourceSlug = SLUG_BY_SOURCE_ID.get(sampleSource.id);
  const unitMap = new Map<number, { title: string; count: number }>();
  for (const n of CEARA_PILOT_COURSE.nodes) {
    if (n.nodeType === 'chest') continue;
    const cur = unitMap.get(n.unitIndex) ?? { title: n.unitTitle, count: 0 };
    cur.count += 1;
    unitMap.set(n.unitIndex, cur);
  }
  const unitsSummaryHtml = Array.from(unitMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(
      ([idx, u]) => `<article class="card">
        <span class="badge">Unidade ${idx}</span>
        <h3>${escapeHtml(u.title)}</h3>
        <p>${u.count} níveis interativos com revisão espaçada e leitura de fontes primárias.</p>
        <a class="card-link" href="/historia-do-ceara">Ver estrutura completa →</a>
      </article>`,
    )
    .join('\n');

  const featuredTerms = INDEXED_TERMS.slice(0, 6)
    .map(
      ({ slug, term }) =>
        `<article class="card">
          <span class="badge">${escapeHtml(term.periodo)}</span>
          <h3><a href="/glossario/${escapeHtml(slug)}">${escapeHtml(term.grafia_oficial)}</a></h3>
          <p>${escapeHtml(term.definicao_concisa)}</p>
        </article>`,
    )
    .join('\n');

  const title = 'Ape-Açu — História do Ceará e Educação Básica (BNCC)';
  const description =
    'Plataforma interativa e aberta para estudar História do Ceará com trilha gamificada, leitura crítica de fontes primárias, glossário histórico e pesquisa orientada à BNCC, ENEM, UECE e ONHB.';

  return renderPublicLayout({
    origin,
    canonicalPath: '/',
    title,
    description,
    jsonLdNodes: [
      {
        '@type': 'EducationalOrganization',
        name: 'Ape-Açu',
        url: origin,
        description,
        inLanguage: 'pt-BR',
      },
      {
        '@type': 'WebSite',
        name: 'Ape-Açu',
        url: origin,
        inLanguage: 'pt-BR',
      },
      {
        '@type': 'Course',
        name: CEARA_PILOT_COURSE.course.title,
        description: CEARA_PILOT_COURSE.course.subtitle,
        inLanguage: 'pt-BR',
        isAccessibleForFree: true,
        provider: { '@type': 'EducationalOrganization', name: 'Ape-Açu' },
      },
      {
        '@type': 'LearningResource',
        name: CEARA_PILOT_COURSE.course.title,
        description,
        inLanguage: 'pt-BR',
        isAccessibleForFree: true,
        educationalLevel: 'Ensino Fundamental II e Ensino Médio',
        educationalAlignment: buildBnccAlignment(ALL_COURSE_BNCC_CODES),
      },
    ],
    bodyHtml: `
      <h1>História do Ceará e Educação Básica com fontes primárias</h1>
      <p class="lead">
        O <strong>Ape-Açu</strong> reúne uma trilha objetiva para provas (<strong>BNCC, ENEM, UECE e IFCE</strong>)
        e um laboratório de <strong>Pesquisa Historiográfica</strong> inspirado no ofício do historiador —
        sem rastreadores comerciais e pronto para estudantes e escolas.
      </p>
      <div class="cta-row">
        <a class="btn btn-primary" href="/onboarding">Começar gratuitamente</a>
        <a class="btn btn-secondary" href="/learn">Continuar na trilha</a>
        <a class="btn btn-secondary" href="/historia-do-ceara">Conhecer o curso</a>
      </div>

      <h2>Arquitetura Iceberg: Conteúdo e Pesquisa</h2>
      <div class="grid">
        <article class="card">
          <span class="badge">Superfície</span>
          <h3>Conteúdo (Provas e BNCC)</h3>
          <p>Lições curtas com 8 formatos de exercício, Arquivo do Dia, revisão espaçada gratuita (sem perder corações) e ${ALL_COURSE_BNCC_CODES.length} habilidades da BNCC.</p>
        </article>
        <article class="card">
          <span class="badge badge-blue">Submerso</span>
          <h3>Pesquisa (ONHB e Pensamento Histórico)</h3>
          <p>${RESEARCH_BUNDLE.foundationModules.length} módulos fundacionais (Bloch, Le Goff, Koselleck, Ginzburg e Farge), ${RESEARCH_BUNDLE.supportProtocols.length} protocolos por suporte e ${RESEARCH_BUNDLE.dossiers.length} dossiês documentais.</p>
        </article>
      </div>

      <h2>Unidades do curso piloto</h2>
      <div class="grid">
        ${unitsSummaryHtml}
      </div>

      <h2>Conceitos em destaque no glossário</h2>
      <div class="grid">
        ${featuredTerms}
      </div>
      <p><a class="card-link" href="/glossario">Explorar todos os ${INDEXED_TERMS.length} conceitos e ${INDEXED_SOURCES.length} fontes primárias →</a></p>

      <h2>Amostra de fonte primária</h2>
      <article class="card">
        <span class="badge badge-blue">${escapeHtml(sampleSource.id)}</span>
        <span class="badge">${escapeHtml(sampleSource.dateRangeBr)}</span>
        <h3>${sampleSourceSlug ? `<a href="/fontes/${escapeHtml(sampleSourceSlug)}">${escapeHtml(sampleSource.title)}</a>` : escapeHtml(sampleSource.title)}</h3>
        <blockquote class="quote">${escapeHtml(sampleSource.excerpt)}</blockquote>
        <p><em>Foco de leitura:</em> ${escapeHtml(sampleSource.readingFocus)}</p>
      </article>
    `,
  });
}

function buildHistoriaDoCearaHtml(origin: string): string {
  const unitMap = new Map<number, { title: string; nodes: string[] }>();
  for (const n of CEARA_PILOT_COURSE.nodes) {
    const existing = unitMap.get(n.unitIndex) ?? { title: n.unitTitle, nodes: [] };
    if (n.nodeType !== 'chest') {
      existing.nodes.push(n.title);
    }
    unitMap.set(n.unitIndex, existing);
  }
  const unitsHtml = Array.from(unitMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(
      ([idx, u]) => `<article class="card">
        <span class="badge">Unidade ${idx}</span>
        <h3>${escapeHtml(u.title)}</h3>
        <ul>${u.nodes.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>
      </article>`,
    )
    .join('\n');

  const sampleSource = CEARA_PILOT_COURSE.primarySources[0]!;
  const sampleSourceSlug = SLUG_BY_SOURCE_ID.get(sampleSource.id);
  const faq = [
    {
      q: 'O ambiente Conteúdo é suficiente para estudar para ENEM, UECE e IFCE?',
      a: 'Sim. A superfície (Conteúdo) reúne as 4 unidades alinhadas à divisão historiográfica de História do Ceará (Pré-história ao séc. XXI) e às 37 habilidades da BNCC, com filtros de foco de prova (BNCC, ENEM, UECE e IFCE), revisão espaçada sem perda de corações e leitura dirigida de fontes.',
    },
    {
      q: 'Qual é a diferença entre os ambientes Conteúdo e Pesquisa?',
      a: 'Conteúdo prepara para provas com leitura convergente e prática guiada. Pesquisa aprofunda o ofício do historiador (Marc Bloch, Jacques Le Goff, Reinhart Koselleck, Carlo Ginzburg e Arlette Farge), ideal para olimpíadas como a ONHB.',
    },
    {
      q: 'Preciso criar conta ou informar e-mail para experimentar?',
      a: 'Não. Você pode escolher sua etapa escolar e abrir a primeira lição diretamente, criando uma conta apenas quando quiser preservar seu progresso entre sessões.',
    },
  ];

  return renderPublicLayout({
    origin,
    canonicalPath: '/historia-do-ceara',
    title: 'História do Ceará Interativa (BNCC, ENEM e UECE) — Ape-Açu',
    description:
      'Estude História do Ceará com trilha gamificada, fontes primárias comentadas, glossário histórico e laboratório de pesquisa voltado à BNCC, ENEM, UECE e ONHB.',
    breadcrumbs: [
      { name: 'Início', path: '/' },
      { name: 'História do Ceará', path: '/historia-do-ceara' },
    ],
    jsonLdNodes: [
      {
        '@type': 'Course',
        name: CEARA_PILOT_COURSE.course.title,
        description: CEARA_PILOT_COURSE.course.subtitle,
        inLanguage: 'pt-BR',
        isAccessibleForFree: true,
        provider: { '@type': 'EducationalOrganization', name: 'Ape-Açu' },
      },
      {
        '@type': 'LearningResource',
        name: CEARA_PILOT_COURSE.course.title,
        description: CEARA_PILOT_COURSE.course.subtitle,
        inLanguage: 'pt-BR',
        isAccessibleForFree: true,
        educationalLevel: 'Ensino Fundamental II e Ensino Médio',
        educationalAlignment: buildBnccAlignment(ALL_COURSE_BNCC_CODES),
      },
      {
        '@type': 'FAQPage',
        mainEntity: faq.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: { '@type': 'Answer', text: item.a },
        })),
      },
    ],
    bodyHtml: `
      <h1>Aprenda História do Ceará com fontes primárias e trilha interativa</h1>
      <p class="lead">
        O Ape-Açu combina um percurso objetivo para provas (<strong>BNCC, ENEM, UECE e IFCE</strong>) com um
        ambiente de <strong>Pesquisa Historiográfica</strong> voltado ao pensamento crítico e a olimpíadas como a ONHB.
      </p>
      <div class="cta-row">
        <a class="btn btn-primary" href="/onboarding">Começar gratuitamente</a>
        <a class="btn btn-secondary" href="/glossario">Explorar glossário e fontes</a>
      </div>

      <h2>Dois ambientes em formato Iceberg</h2>
      <div class="grid">
        <article class="card">
          <span class="badge">Superfície</span>
          <h3>Conteúdo (Provas e BNCC)</h3>
          <p>Lições curtas com 8 tipos de exercício, Arquivo do Dia, revisão espaçada gratuita (sem perder corações) e filtros por prova.</p>
        </article>
        <article class="card">
          <span class="badge badge-blue">Submerso</span>
          <h3>Pesquisa (Ofício do Historiador)</h3>
          <p>${RESEARCH_BUNDLE.foundationModules.length} módulos fundacionais, ${RESEARCH_BUNDLE.supportProtocols.length} protocolos por suporte e ${RESEARCH_BUNDLE.dossiers.length} dossiês documentais analisados na Mesa de Análise Documental.</p>
        </article>
      </div>

      <h2>Estrutura do curso piloto</h2>
      ${unitsHtml}

      <h2>Amostra de fonte primária</h2>
      <article class="card">
        <span class="badge badge-blue">${escapeHtml(sampleSource.id)}</span>
        <span class="badge">${escapeHtml(sampleSource.dateRangeBr)}</span>
        <h3>${sampleSourceSlug ? `<a href="/fontes/${escapeHtml(sampleSourceSlug)}">${escapeHtml(sampleSource.title)}</a>` : escapeHtml(sampleSource.title)}</h3>
        <blockquote class="quote">${escapeHtml(sampleSource.excerpt)}</blockquote>
        <p><em>Foco de leitura:</em> ${escapeHtml(sampleSource.readingFocus)}</p>
        ${sampleSource.abstractOnly ? '<p><small>Nota editorial: síntese didática catalogada como abstractOnly (não constitui transcrição literal integral).</small></p>' : ''}
        ${sampleSourceSlug ? `<a class="card-link" href="/fontes/${escapeHtml(sampleSourceSlug)}">Abrir ficha completa da fonte →</a>` : ''}
      </article>

      <h2>Perguntas frequentes</h2>
      <dl>
        ${faq.map((item) => `<dt>${escapeHtml(item.q)}</dt><dd>${escapeHtml(item.a)}</dd>`).join('\n')}
      </dl>
    `,
  });
}

function buildGlossarioIndexHtml(origin: string): string {
  const termsHtml = INDEXED_TERMS.map(
    ({ slug, term }) => `<article class="card">
      <span class="badge">${escapeHtml(term.periodo)}</span>
      <h3><a href="/glossario/${escapeHtml(slug)}">${escapeHtml(term.grafia_oficial)}</a></h3>
      <p>${escapeHtml(term.definicao_concisa)}</p>
      <a class="card-link" href="/glossario/${escapeHtml(slug)}">Ver verbete completo →</a>
    </article>`,
  ).join('\n');

  const datesHtml = CEARA_PILOT_COURSE.keyDates
    .slice(0, 18)
    .map((d) => `<tr><td><strong>${escapeHtml(d.data_br)}</strong></td><td>${escapeHtml(d.evento)}</td></tr>`)
    .join('\n');

  const sourcesHtml = INDEXED_SOURCES.map(
    ({ slug, source }) => `<article class="card">
      <span class="badge badge-blue">${escapeHtml(source.id)}</span>
      <span class="badge">${escapeHtml(source.dateRangeBr)}</span>
      <h3><a href="/fontes/${escapeHtml(slug)}">${escapeHtml(source.title)}</a></h3>
      <p>${escapeHtml(source.excerpt)}</p>
      <p><small>Suporte: ${escapeHtml(source.supportType)}${source.abstractOnly ? ' · Síntese editorial (abstractOnly)' : ''}</small></p>
      <a class="card-link" href="/fontes/${escapeHtml(slug)}">Abrir ficha da fonte primária →</a>
    </article>`,
  ).join('\n');

  return renderPublicLayout({
    origin,
    canonicalPath: '/glossario',
    title: 'Glossário e Fontes Primárias de História do Ceará — Ape-Açu',
    description:
      `Consulte ${INDEXED_TERMS.length} conceitos históricos com páginas individuais, marcos cronológicos e ${INDEXED_SOURCES.length} fontes primárias catalogadas para História do Ceará (BNCC, ENEM e UECE).`,
    breadcrumbs: [
      { name: 'Início', path: '/' },
      { name: 'Glossário e Fontes', path: '/glossario' },
    ],
    jsonLdNodes: [
      {
        '@type': 'DefinedTermSet',
        name: 'Glossário de História do Ceará — Ape-Açu',
        inLanguage: 'pt-BR',
        hasDefinedTerm: INDEXED_TERMS.map(({ slug, term }) => ({
          '@type': 'DefinedTerm',
          name: term.grafia_oficial,
          description: term.definicao_concisa,
          url: `${origin}/glossario/${slug}`,
        })),
      },
    ],
    bodyHtml: `
      <h1>Glossário e Fontes Primárias de História do Ceará</h1>
      <p class="lead">
        Referência rápida de <strong>${INDEXED_TERMS.length} conceitos históricos</strong>, marcos cronológicos e
        <strong>${INDEXED_SOURCES.length} fontes primárias</strong> com fichas individuais para revisão de provas e pesquisa.
      </p>
      <div class="cta-row">
        <a class="btn btn-primary" href="/onboarding">Praticar na trilha interativa</a>
        <a class="btn btn-secondary" href="/historia-do-ceara">Ver o curso completo</a>
      </div>

      <h2>Conceitos essenciais</h2>
      <div class="grid">
        ${termsHtml}
      </div>

      <h2>Marcos cronológicos selecionados</h2>
      <table>
        <thead><tr><th>Data / Período</th><th>Acontecimento histórico</th></tr></thead>
        <tbody>${datesHtml}</tbody>
      </table>

      <h2>Fontes primárias catalogadas</h2>
      ${sourcesHtml}
    `,
  });
}

function buildGlossaryTermHtml(origin: string, slug: string, term: GlossaryTermRef): string {
  const claims = term.claim_ids
    .map((id) => CLAIM_BY_ID.get(id))
    .filter((c): c is ClaimRef => Boolean(c));
  const bnccCodes = Array.from(new Set(claims.flatMap((c) => c.bnccCodes)));
  const relatedSourceIds = Array.from(new Set(claims.flatMap((c) => c.sourceIds)));
  const relatedSources = relatedSourceIds
    .map((id) => {
      const sSlug = SLUG_BY_SOURCE_ID.get(id);
      const src = sSlug ? SOURCE_BY_SLUG.get(sSlug) : undefined;
      return sSlug && src ? { slug: sSlug, source: src } : null;
    })
    .filter((x): x is IndexedSource => Boolean(x));

  const relatedTerms = INDEXED_TERMS.filter(
    (t) =>
      t.slug !== slug &&
      (t.term.periodo === term.periodo ||
        t.term.claim_ids.some((cid) => term.claim_ids.includes(cid))),
  ).slice(0, 4);

  const canonicalPath = `/glossario/${slug}`;
  return renderPublicLayout({
    origin,
    canonicalPath,
    title: `${term.grafia_oficial} — Glossário de História do Ceará | Ape-Açu`,
    description: `${term.grafia_oficial} (${term.periodo}): ${term.definicao_concisa}`,
    breadcrumbs: [
      { name: 'Início', path: '/' },
      { name: 'Glossário', path: '/glossario' },
      { name: term.grafia_oficial, path: canonicalPath },
    ],
    jsonLdNodes: [
      {
        '@type': 'DefinedTerm',
        name: term.grafia_oficial,
        description: term.definicao_concisa,
        url: `${origin}${canonicalPath}`,
        inDefinedTermSet: `${origin}/glossario`,
      },
      ...(bnccCodes.length > 0
        ? [
            {
              '@type': 'LearningResource',
              name: term.grafia_oficial,
              description: term.definicao_concisa,
              inLanguage: 'pt-BR',
              isAccessibleForFree: true,
              educationalAlignment: buildBnccAlignment(bnccCodes),
            },
          ]
        : []),
    ],
    bodyHtml: `
      <span class="badge">${escapeHtml(term.periodo)}</span>
      ${bnccCodes.map((c) => `<span class="badge badge-blue">${escapeHtml(c)}</span>`).join('')}
      <h1>${escapeHtml(term.grafia_oficial)}</h1>
      <p class="lead">${escapeHtml(term.definicao_concisa)}</p>
      <div class="cta-row">
        <a class="btn btn-primary" href="/onboarding">Praticar este tema na trilha</a>
        <a class="btn btn-secondary" href="/glossario">Voltar ao glossário</a>
      </div>

      ${
        claims.length > 0
          ? `<h2>Relações historiográficas e currículo</h2>
             ${claims
               .map(
                 (c) => `<article class="card">
                   <p><strong>${escapeHtml(c.statement)}</strong></p>
                   ${c.controversySummary ? `<p><small><em>Debate / nota crítica:</em> ${escapeHtml(c.controversySummary)}</small></p>` : ''}
                 </article>`,
               )
               .join('\n')}`
          : ''
      }

      ${
        relatedSources.length > 0
          ? `<h2>Fontes primárias relacionadas</h2>
             <div class="grid">
               ${relatedSources
                 .map(
                   (rs) => `<article class="card">
                     <span class="badge badge-blue">${escapeHtml(rs.source.id)}</span>
                     <h3><a href="/fontes/${escapeHtml(rs.slug)}">${escapeHtml(rs.source.title)}</a></h3>
                     <p>${escapeHtml(rs.source.dateRangeBr)} · ${escapeHtml(rs.source.supportType)}</p>
                   </article>`,
                 )
                 .join('\n')}
             </div>`
          : ''
      }

      ${
        relatedTerms.length > 0
          ? `<h2>Conceitos relacionados</h2>
             <div class="grid">
               ${relatedTerms
                 .map(
                   (rt) => `<article class="card">
                     <h3><a href="/glossario/${escapeHtml(rt.slug)}">${escapeHtml(rt.term.grafia_oficial)}</a></h3>
                     <p>${escapeHtml(rt.term.periodo)}</p>
                   </article>`,
                 )
                 .join('\n')}
             </div>`
          : ''
      }
    `,
  });
}

function buildSourcePageHtml(origin: string, slug: string, source: PrimarySourceRef): string {
  const relatedClaims = CEARA_PILOT_COURSE.claims.filter(
    (c) => c.sourceIds.includes(source.id) || c.sourceIds.includes(source.sourceCode),
  );
  const bnccCodes = Array.from(new Set(relatedClaims.flatMap((c) => c.bnccCodes)));
  const relatedTerms = INDEXED_TERMS.filter((t) =>
    t.term.claim_ids.some((cid) => relatedClaims.some((c) => c.id === cid)),
  ).slice(0, 6);

  const canonicalPath = `/fontes/${slug}`;
  return renderPublicLayout({
    origin,
    canonicalPath,
    title: `${source.title} — Fonte Primária | Ape-Açu`,
    description: `Análise orientada de ${source.title} (${source.dateRangeBr}, ${source.supportType}): contexto, foco de leitura e habilidades BNCC.`,
    breadcrumbs: [
      { name: 'Início', path: '/' },
      { name: 'Glossário e Fontes', path: '/glossario' },
      { name: source.title, path: canonicalPath },
    ],
    jsonLdNodes: [
      {
        '@type': 'LearningResource',
        name: source.title,
        description: source.readingFocus,
        inLanguage: 'pt-BR',
        isAccessibleForFree: true,
        learningResourceType: 'Primary Source Analysis',
        educationalLevel: 'Ensino Fundamental II e Ensino Médio',
        ...(bnccCodes.length > 0 ? { educationalAlignment: buildBnccAlignment(bnccCodes) } : {}),
      },
    ],
    bodyHtml: `
      <span class="badge badge-blue">${escapeHtml(source.id)}</span>
      <span class="badge">${escapeHtml(source.dateRangeBr)}</span>
      <span class="badge">${escapeHtml(source.supportType)}</span>
      ${bnccCodes.map((c) => `<span class="badge badge-blue">${escapeHtml(c)}</span>`).join('')}
      <h1>${escapeHtml(source.title)}</h1>
      <p class="lead">${escapeHtml(source.citation)}</p>

      <article class="card">
        <h2>Trecho / síntese da fonte</h2>
        <blockquote class="quote">${escapeHtml(source.excerpt)}</blockquote>
        <p><strong>Foco de leitura crítica:</strong> ${escapeHtml(source.readingFocus)}</p>
        ${source.abstractOnly ? '<p><small><em>Nota editorial:</em> registro catalogado como <code>abstractOnly</code> (síntese didática, não transcrição literal integral).</small></p>' : ''}
        ${source.singleSource ? '<p><small><em>Nota historiográfica:</em> item baseado em fonte única no catálogo piloto (<code>singleSource</code>).</small></p>' : ''}
      </article>

      ${
        source.historicalGlossary.length > 0
          ? `<h2>Vocabulário de época</h2>
             <table>
               <thead><tr><th>Termo histórico</th><th>Sentido contextual</th></tr></thead>
               <tbody>${source.historicalGlossary
                 .map((g) => `<tr><td><strong>${escapeHtml(g.term)}</strong></td><td>${escapeHtml(g.modernMeaning)}</td></tr>`)
                 .join('\n')}</tbody>
             </table>`
          : ''
      }

      ${
        relatedTerms.length > 0
          ? `<h2>Conceitos do glossário relacionados</h2>
             <div class="grid">
               ${relatedTerms
                 .map(
                   (rt) => `<article class="card">
                     <h3><a href="/glossario/${escapeHtml(rt.slug)}">${escapeHtml(rt.term.grafia_oficial)}</a></h3>
                     <p>${escapeHtml(rt.term.periodo)}</p>
                   </article>`,
                 )
                 .join('\n')}
             </div>`
          : ''
      }

      <div class="cta-row">
        <a class="btn btn-primary" href="/onboarding">Praticar leitura de fontes</a>
        <a class="btn btn-secondary" href="/research">Abrir ambiente Pesquisa</a>
      </div>
    `,
  });
}

function buildProfessoresHtml(origin: string): string {
  return renderPublicLayout({
    origin,
    canonicalPath: '/professores',
    title: 'Ape-Açu para Professores, Escolas e Equipes ONHB — BNCC',
    description:
      'Conheça o Painel Docente BNCC, as Equipes Cooperativas ONHB (3 estudantes + 1 orientador), certificados verificáveis e controles de privacidade LGPD/ECA do Ape-Açu.',
    breadcrumbs: [
      { name: 'Início', path: '/' },
      { name: 'Professores', path: '/professores' },
    ],
    jsonLdNodes: [
      {
        '@type': 'WebPage',
        name: 'Ape-Açu para Professores e Escolas',
        inLanguage: 'pt-BR',
        description: 'Ferramentas docentes alinhadas à BNCC para ensino de História do Ceará.',
      },
      {
        '@type': 'LearningResource',
        name: 'Ferramentas Docentes Ape-Açu (BNCC)',
        inLanguage: 'pt-BR',
        isAccessibleForFree: true,
        educationalAlignment: buildBnccAlignment(ALL_COURSE_BNCC_CODES),
      },
    ],
    bodyHtml: `
      <h1>Ape-Açu para Professores e Escolas</h1>
      <p class="lead">
        Planeje aulas, acompanhe lacunas de aprendizagem por código da BNCC e oriente equipes de pesquisa histórica
        em um ambiente sem rastreadores comerciais e preparado para proteção de menores (LGPD Art. 14 / ECA).
      </p>
      <div class="cta-row">
        <a class="btn btn-primary" href="/teacher">Acessar Painel Docente</a>
        <a class="btn btn-secondary" href="/teams">Equipes ONHB (3+1)</a>
        <a class="btn btn-secondary" href="/glossario">Glossário e Fontes</a>
      </div>

      <div class="grid">
        <article class="card">
          <h3>Painel Docente BNCC</h3>
          <p>Cobertura percentual por habilidade da BNCC entre estudantes vinculados, estatísticas de Pesquisa e acompanhamento de dossiês.</p>
        </article>
        <article class="card">
          <h3>Equipes Cooperativas ONHB</h3>
          <p>Organize turmas no formato olímpico: até 3 estudantes e 1 professor orientador colaborando na análise de fontes primárias.</p>
        </article>
        <article class="card">
          <h3>Certificados Verificáveis</h3>
          <p>Comprovantes emitidos no servidor com código público <code>APE-YYYY-...</code>, assinatura HMAC-SHA256 e versão A4 imprimível em PDF.</p>
        </article>
        <article class="card">
          <h3>Privacidade por padrão</h3>
          <p>Zero Meta Pixel ou anúncios comportamentais. Proteção automática para faixas etárias menores de 18 anos e exportação/exclusão de conta (LGPD).</p>
        </article>
      </div>
    `,
  });
}

function buildPrivacidadeHtml(origin: string): string {
  const dpoEmail = process.env.PUBLIC_DPO_EMAIL?.trim() || '';
  const contactBlock = dpoEmail
    ? `<p><strong>Canal oficial do Encarregado (DPO):</strong> <a href="mailto:${escapeHtml(dpoEmail)}">${escapeHtml(dpoEmail)}</a></p>`
    : `<p><strong>Canal do Encarregado (DPO):</strong> configure a variável <code>PUBLIC_DPO_EMAIL</code> neste ambiente antes de iniciar pilotos escolares externos. Os direitos de exportação e exclusão já funcionam diretamente na área <em>Configurações</em>.</p>`;

  return renderPublicLayout({
    origin,
    canonicalPath: '/privacidade',
    title: 'Política de Privacidade, LGPD e Proteção de Menores — Ape-Açu',
    description:
      'Saiba como o Ape-Açu trata dados pessoais em conformidade com a LGPD (Art. 14 e Art. 18), sem rastreadores comerciais e com controles de exportação e exclusão.',
    breadcrumbs: [
      { name: 'Início', path: '/' },
      { name: 'Privacidade (LGPD)', path: '/privacidade' },
    ],
    jsonLdNodes: [
      {
        '@type': 'WebPage',
        name: 'Política de Privacidade e LGPD — Ape-Açu',
        inLanguage: 'pt-BR',
        description:
          'Informações de privacidade, proteção de crianças e adolescentes (LGPD Art. 14) e direitos do titular (Art. 18).',
      },
    ],
    bodyHtml: `
      <h1>Política de Privacidade e Proteção de Dados (LGPD)</h1>
      <p class="lead">
        O Ape-Açu foi projetado para o ensino de História sem rastreadores publicitários (sem Meta Pixel ou anúncios
        comportamentais) e com controles técnicos alinhados à <strong>LGPD (Lei nº 13.709/2018)</strong> e ao <strong>ECA</strong>.
      </p>

      <article class="card">
        <h2>1. Finalidade e minimização de dados</h2>
        <p>Você pode iniciar a trilha experimental sem informar nome completo ou e-mail. Ao criar conta definitiva, coletamos apenas identificador de acesso, nome de exibição, e-mail, faixa etária e registros pedagógicos de progresso.</p>
      </article>

      <article class="card">
        <h2>2. Proteção de crianças e adolescentes (LGPD Art. 14)</h2>
        <p>Contas declaradas nas faixas <strong>menor de 12 anos</strong> ou <strong>12 a 17 anos</strong> recebem automaticamente sinalização restritiva (<code>ageRestricted: true</code>) e bloqueio de personalização publicitária (<code>adsPersonalizedOptOut: true</code>).</p>
      </article>

      <article class="card">
        <h2>3. Direitos do titular (LGPD Art. 18)</h2>
        <p>Na tela <strong>Configurações</strong> do aplicativo, o titular pode:</p>
        <ul>
          <li><strong>Exportar seus dados em JSON</strong> (perfil, progresso na trilha, fundações, pareceres de dossiês, certificados, vínculos escolares, equipes ONHB e histórico do Arquivo do Dia).</li>
          <li><strong>Encerrar todas as sessões ativas</strong> em dispositivos compartilhados (<code>POST /api/v1/auth/logout-all</code>).</li>
          <li><strong>Excluir permanentemente a conta</strong> e os registros associados.</li>
        </ul>
      </article>

      <article class="card">
        <h2>4. Segurança da informação</h2>
        <p>Senhas são armazenadas com <code>scrypt</code> e sal único por usuário; tokens de sessão são salvos apenas como hash SHA-256; certificados verificáveis e webhooks são assinados com HMAC-SHA256; respostas públicas aplicam <code>CSP</code>, <code>X-Frame-Options: DENY</code> e <code>nosniff</code>.</p>
      </article>

      <article class="card">
        <h2>5. Contato do Encarregado pelo Tratamento de Dados</h2>
        ${contactBlock}
      </article>
    `,
  });
}

export function handleSeoPublicRoutes(ctx: RouteContext): boolean {
  const { req, res, method, path: pathname } = ctx;
  if (method !== 'GET' && method !== 'HEAD') {
    return false;
  }

  // SEO-01: optional canonical host redirect (301) when CANONICAL_REDIRECT=1
  if (maybeRedirectCanonicalHost(req, res, pathname)) {
    return true;
  }

  // SEO-06: Serve real 1200x630 Open Graph PNG image
  if (pathname === '/og-ape-acu.png' && OG_IMAGE_BUFFER) {
    res.writeHead(200, {
      'Content-Type': 'image/png',
      'Content-Length': String(OG_IMAGE_BUFFER.length),
      'Cache-Control': 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
    });
    if (method === 'HEAD') {
      res.end();
      return true;
    }
    res.end(OG_IMAGE_BUFFER);
    return true;
  }

  const origin = resolvePublicOrigin(req);

  // SEO-02: Never contradict meta noindex via robots.txt Disallow
  if (pathname === '/robots.txt') {
    sendCachedSeo(req, res, `${origin}|/robots.txt`, 'text/plain; charset=utf-8', () =>
      ['User-agent: *', 'Allow: /', 'Disallow: /api/', `Sitemap: ${origin}/sitemap.xml`, ''].join(
        '\n',
      ),
    );
    return true;
  }

  // SEO-05: Programmatic sitemap with <lastmod> covering all public SSR URLs
  if (pathname === '/sitemap.xml') {
    sendCachedSeo(req, res, `${origin}|/sitemap.xml`, 'application/xml; charset=utf-8', () => {
      const urls = [
        '/',
        '/historia-do-ceara',
        '/glossario',
        '/professores',
        '/privacidade',
        ...INDEXED_TERMS.map((t) => `/glossario/${t.slug}`),
        ...INDEXED_SOURCES.map((s) => `/fontes/${s.slug}`),
      ];
      const entries = urls
        .map(
          (u) => `  <url><loc>${escapeHtml(origin + u)}</loc><lastmod>${PUBLIC_LASTMOD}</lastmod></url>`,
        )
        .join('\n');
      return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
    });
    return true;
  }

  // SEO-03: Semantic SSR landing page at root /
  if (pathname === '/') {
    sendCachedSeo(req, res, `${origin}|/`, 'text/html; charset=utf-8', () => buildHomeHtml(origin));
    return true;
  }

  if (pathname === '/historia-do-ceara') {
    sendCachedSeo(req, res, `${origin}|/historia-do-ceara`, 'text/html; charset=utf-8', () =>
      buildHistoriaDoCearaHtml(origin),
    );
    return true;
  }

  // SEO-05: Permanent 301 redirect from legacy slug /glossario-publico -> /glossario
  if (pathname === '/glossario-publico') {
    res.writeHead(301, {
      Location: `${origin}/glossario`,
      'Cache-Control': 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end();
    return true;
  }

  if (pathname === '/glossario') {
    sendCachedSeo(req, res, `${origin}|/glossario`, 'text/html; charset=utf-8', () =>
      buildGlossarioIndexHtml(origin),
    );
    return true;
  }

  const termMatch = /^\/glossario\/([^/]+)$/.exec(pathname);
  if (termMatch) {
    const slug = decodeURIComponent(termMatch[1]!);
    const term = TERM_BY_SLUG.get(slug);
    if (!term) return false;
    sendCachedSeo(req, res, `${origin}|/glossario/${slug}`, 'text/html; charset=utf-8', () =>
      buildGlossaryTermHtml(origin, slug, term),
    );
    return true;
  }

  const sourceMatch = /^\/fontes\/([^/]+)$/.exec(pathname);
  if (sourceMatch) {
    const slug = decodeURIComponent(sourceMatch[1]!);
    const source = SOURCE_BY_SLUG.get(slug);
    if (!source) return false;
    sendCachedSeo(req, res, `${origin}|/fontes/${slug}`, 'text/html; charset=utf-8', () =>
      buildSourcePageHtml(origin, slug, source),
    );
    return true;
  }

  if (pathname === '/professores') {
    sendCachedSeo(req, res, `${origin}|/professores`, 'text/html; charset=utf-8', () =>
      buildProfessoresHtml(origin),
    );
    return true;
  }

  if (pathname === '/privacidade') {
    const dpoKey = process.env.PUBLIC_DPO_EMAIL?.trim() || 'none';
    sendCachedSeo(req, res, `${origin}|/privacidade|${dpoKey}`, 'text/html; charset=utf-8', () =>
      buildPrivacidadeHtml(origin),
    );
    return true;
  }

  return false;
}
