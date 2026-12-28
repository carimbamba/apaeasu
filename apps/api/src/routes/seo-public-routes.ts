import type { IncomingMessage, ServerResponse } from 'node:http';
import zlib from 'node:zlib';
import { CEARA_PILOT_COURSE, RESEARCH_BUNDLE } from '@ape-acu/shared';
import type { RouteContext } from './route-utils.ts';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function resolvePublicOrigin(req: IncomingMessage): string {
  const configured = process.env.PUBLIC_BASE_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  const protoRaw = req.headers['x-forwarded-proto'];
  const proto =
    typeof protoRaw === 'string' && protoRaw.trim()
      ? protoRaw.split(',')[0]!.trim()
      : 'http';
  const hostRaw = req.headers['x-forwarded-host'] ?? req.headers.host;
  const host =
    typeof hostRaw === 'string' && hostRaw.trim()
      ? hostRaw.split(',')[0]!.trim()
      : '127.0.0.1:3001';
  return `${proto}://${host}`;
}

interface CachedSeoEntry {
  raw: Buffer;
  br: Buffer;
  gz: Buffer;
  contentType: string;
  cacheControl: string;
}

const MAX_SEO_CACHE_ENTRIES = 32;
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

function renderPublicLayout(params: {
  origin: string;
  canonicalPath: string;
  title: string;
  description: string;
  jsonLd: Record<string, unknown>;
  bodyHtml: string;
}): string {
  const canonical = `${params.origin}${params.canonicalPath}`;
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
  <meta name="twitter:card" content="summary" />
  <meta name="twitter:title" content="${escapeHtml(params.title)}" />
  <meta name="twitter:description" content="${escapeHtml(params.description)}" />
  <script type="application/ld+json">${JSON.stringify(params.jsonLd)}</script>
  <style>
    :root { --bg:#FAF6EE; --surface:#FFFFFF; --border:#DFD5C0; --text:#1B231E; --muted:#3E4C43; --primary:#167956; --research:#134B6B; --soft:#E2F4EC; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: var(--bg); color: var(--text); line-height: 1.6; }
    .wrap { max-width: 920px; margin: 0 auto; padding: 24px 20px 56px; }
    header.site-header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; padding-bottom: 18px; border-bottom: 1px solid var(--border); margin-bottom: 24px; }
    .brand { font-size: 20px; font-weight: 900; letter-spacing: 0.08em; color: var(--primary); text-decoration: none; }
    nav.top-nav { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
    nav.top-nav a { color: var(--muted); text-decoration: none; font-size: 14px; font-weight: 700; padding: 6px 10px; border-radius: 8px; }
    nav.top-nav a:hover, nav.top-nav a[aria-current="page"] { background: var(--soft); color: var(--primary); }
    nav.top-nav a.cta { background: var(--primary); color: #FFFFFF; }
    h1 { font-size: clamp(28px, 4vw, 38px); line-height: 1.15; margin: 0 0 12px; color: var(--text); }
    h2 { font-size: 22px; margin: 28px 0 10px; color: var(--research); }
    h3 { font-size: 17px; margin: 0 0 6px; color: var(--text); }
    .lead { font-size: 17px; color: var(--muted); margin: 0 0 20px; max-width: 72ch; }
    .card { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 18px; margin-bottom: 14px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 14px; }
    .badge { display: inline-block; font-size: 11px; font-weight: 800; padding: 3px 8px; border-radius: 999px; background: var(--soft); color: var(--primary); margin-right: 6px; }
    .quote { border-left: 4px solid var(--research); padding: 10px 14px; background: #EEF3F7; border-radius: 0 10px 10px 0; margin: 12px 0; }
    .cta-row { display: flex; flex-wrap: wrap; gap: 12px; margin: 20px 0; }
    .btn { display: inline-block; padding: 12px 20px; border-radius: 12px; text-decoration: none; font-weight: 800; font-size: 15px; }
    .btn-primary { background: var(--primary); color: #FFFFFF; }
    .btn-secondary { background: var(--surface); color: var(--research); border: 1.5px solid var(--research); }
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
      <a class="brand" href="/historia-do-ceara">APE-AÇU</a>
      <nav class="top-nav" aria-label="Navegação principal">
        <a href="/historia-do-ceara"${params.canonicalPath === '/historia-do-ceara' ? ' aria-current="page"' : ''}>História do Ceará</a>
        <a href="/glossario-publico"${params.canonicalPath === '/glossario-publico' ? ' aria-current="page"' : ''}>Glossário e Fontes</a>
        <a href="/professores"${params.canonicalPath === '/professores' ? ' aria-current="page"' : ''}>Professores</a>
        <a class="cta" href="/onboarding">Começar gratuitamente</a>
      </nav>
    </header>
    <main>
      ${params.bodyHtml}
    </main>
    <footer>
      <p><strong>Ape-Açu</strong> — Plataforma educacional aberta de História do Ceará e da Educação Básica (BNCC). Sem rastreadores comerciais e sem cobrança real nesta edição piloto.</p>
      <p>
        <a href="/historia-do-ceara">Curso de História do Ceará</a> ·
        <a href="/glossario-publico">Glossário e Fontes</a> ·
        <a href="/professores">Para Professores</a> ·
        <a href="/onboarding">Iniciar trilha interativa</a>
      </p>
    </footer>
  </div>
</body>
</html>`;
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
  const faq = [
    {
      q: 'O ambiente Conteúdo é suficiente para estudar para ENEM, UECE e IFCE?',
      a: 'Sim. A superfície (Conteúdo) reúne as 3 unidades piloto alinhadas às habilidades da BNCC, com filtros de foco de prova (BNCC, ENEM, UECE e IFCE), revisão espaçada sem perda de corações e leitura dirigida de fontes.',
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

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Course',
        name: CEARA_PILOT_COURSE.course.title,
        description: CEARA_PILOT_COURSE.course.subtitle,
        inLanguage: 'pt-BR',
        isAccessibleForFree: true,
        provider: { '@type': 'EducationalOrganization', name: 'Ape-Açu' },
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
  };

  return renderPublicLayout({
    origin,
    canonicalPath: '/historia-do-ceara',
    title: 'História do Ceará Interativa (BNCC, ENEM e UECE) — Ape-Açu',
    description:
      'Estude História do Ceará com trilha gamificada, fontes primárias comentadas, glossário histórico e laboratório de pesquisa voltado à BNCC, ENEM, UECE e ONHB.',
    jsonLd,
    bodyHtml: `
      <h1>Aprenda História do Ceará com fontes primárias e trilha interativa</h1>
      <p class="lead">
        O Ape-Açu combina um percurso objetivo para provas (<strong>BNCC, ENEM, UECE e IFCE</strong>) com um
        ambiente de <strong>Pesquisa Historiográfica</strong> voltado ao pensamento crítico e a olimpíadas como a ONHB.
      </p>
      <div class="cta-row">
        <a class="btn btn-primary" href="/onboarding">Começar gratuitamente</a>
        <a class="btn btn-secondary" href="/glossario-publico">Explorar glossário e fontes</a>
      </div>

      <h2>Dois ambientes em formato Iceberg</h2>
      <div class="grid">
        <article class="card">
          <span class="badge">Superfície</span>
          <h3>Conteúdo (Provas e BNCC)</h3>
          <p>Lições curtas com 8 tipos de exercício, Arquivo do Dia, revisão espaçada gratuita (sem perder corações) e filtros por prova.</p>
        </article>
        <article class="card">
          <span class="badge">Submerso</span>
          <h3>Pesquisa (Ofício do Historiador)</h3>
          <p>${RESEARCH_BUNDLE.foundationModules.length} módulos fundacionais, ${RESEARCH_BUNDLE.supportProtocols.length} protocolos por suporte e ${RESEARCH_BUNDLE.dossiers.length} dossiês documentais analisados na Mesa de Análise Documental.</p>
        </article>
      </div>

      <h2>Estrutura do curso piloto</h2>
      ${unitsHtml}

      <h2>Amostra de fonte primária</h2>
      <article class="card">
        <span class="badge">${escapeHtml(sampleSource.id)}</span>
        <span class="badge">${escapeHtml(sampleSource.dateRangeBr)}</span>
        <h3>${escapeHtml(sampleSource.title)}</h3>
        <blockquote class="quote">${escapeHtml(sampleSource.excerpt)}</blockquote>
        <p><em>Foco de leitura:</em> ${escapeHtml(sampleSource.readingFocus)}</p>
        ${sampleSource.abstractOnly ? '<p><small>Nota editorial: síntese didática catalogada como abstractOnly (não constitui transcrição literal integral).</small></p>' : ''}
      </article>

      <h2>Perguntas frequentes</h2>
      <dl>
        ${faq.map((item) => `<dt>${escapeHtml(item.q)}</dt><dd>${escapeHtml(item.a)}</dd>`).join('\n')}
      </dl>
    `,
  });
}

function buildGlossarioPublicoHtml(origin: string): string {
  const termsHtml = CEARA_PILOT_COURSE.glossaryTerms
    .map(
      (t) => `<article class="card">
        <span class="badge">${escapeHtml(t.periodo)}</span>
        <h3>${escapeHtml(t.grafia_oficial)}</h3>
        <p>${escapeHtml(t.definicao_concisa)}</p>
      </article>`,
    )
    .join('\n');

  const datesHtml = CEARA_PILOT_COURSE.keyDates
    .slice(0, 18)
    .map((d) => `<tr><td><strong>${escapeHtml(d.data_br)}</strong></td><td>${escapeHtml(d.evento)}</td></tr>`)
    .join('\n');

  const sourcesHtml = CEARA_PILOT_COURSE.primarySources
    .map(
      (s) => `<article class="card">
        <span class="badge">${escapeHtml(s.id)}</span>
        <span class="badge">${escapeHtml(s.dateRangeBr)}</span>
        <h3>${escapeHtml(s.title)}</h3>
        <p>${escapeHtml(s.excerpt)}</p>
        <p><small>Suporte: ${escapeHtml(s.supportType)}${s.abstractOnly ? ' · Síntese editorial (abstractOnly)' : ''}</small></p>
      </article>`,
    )
    .join('\n');

  return renderPublicLayout({
    origin,
    canonicalPath: '/glossario-publico',
    title: 'Glossário e Fontes Primárias de História do Ceará — Ape-Açu',
    description:
      'Consulte 20 conceitos históricos, marcos cronológicos e 9 fontes primárias catalogadas para estudo de História do Ceará (EF II, Ensino Médio, ENEM e UECE).',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'DefinedTermSet',
      name: 'Glossário de História do Ceará — Ape-Açu',
      inLanguage: 'pt-BR',
      hasDefinedTerm: CEARA_PILOT_COURSE.glossaryTerms.map((t) => ({
        '@type': 'DefinedTerm',
        name: t.grafia_oficial,
        description: t.definicao_concisa,
      })),
    },
    bodyHtml: `
      <h1>Glossário e Fontes Primárias de História do Ceará</h1>
      <p class="lead">
        Material de consulta aberta reunindo ${CEARA_PILOT_COURSE.glossaryTerms.length} conceitos,
        ${CEARA_PILOT_COURSE.keyDates.length} marcos cronológicos e ${CEARA_PILOT_COURSE.primarySources.length} fontes primárias catalogadas com transparência editorial.
      </p>
      <div class="cta-row">
        <a class="btn btn-primary" href="/onboarding">Praticar na trilha interativa</a>
        <a class="btn btn-secondary" href="/historia-do-ceara">Voltar à visão do curso</a>
      </div>

      <h2>Conceitos históricos (${CEARA_PILOT_COURSE.glossaryTerms.length})</h2>
      <div class="grid">${termsHtml}</div>

      <h2>Fontes primárias catalogadas (${CEARA_PILOT_COURSE.primarySources.length})</h2>
      ${sourcesHtml}

      <h2>Linha do tempo (seleção de marcos)</h2>
      <table>
        <thead><tr><th>Data</th><th>Marco histórico</th></tr></thead>
        <tbody>${datesHtml}</tbody>
      </table>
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
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: 'Ape-Açu para Professores e Escolas',
      inLanguage: 'pt-BR',
      description: 'Ferramentas docentes alinhadas à BNCC para ensino de História do Ceará.',
    },
    bodyHtml: `
      <h1>Ape-Açu para Professores e Escolas</h1>
      <p class="lead">
        Planeje aulas, acompanhe lacunas de aprendizagem por código da BNCC e oriente equipes de pesquisa histórica
        em um ambiente sem rastreadores comerciais e preparado para proteção de menores (LGPD Art. 14 / ECA).
      </p>
      <div class="cta-row">
        <a class="btn btn-primary" href="/teacher">Acessar Painel Docente</a>
        <a class="btn btn-secondary" href="/teams">Equipes ONHB (3+1)</a>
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

export function handleSeoPublicRoutes(ctx: RouteContext): boolean {
  const { req, res, method, path } = ctx;
  if (method !== 'GET' && method !== 'HEAD') {
    return false;
  }
  const origin = resolvePublicOrigin(req);

  if (path === '/robots.txt') {
    sendCachedSeo(req, res, `${origin}|/robots.txt`, 'text/plain; charset=utf-8', () =>
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /api/',
        'Disallow: /lesson/',
        'Disallow: /settings',
        'Disallow: /onboarding',
        `Sitemap: ${origin}/sitemap.xml`,
        '',
      ].join('\n'),
    );
    return true;
  }

  if (path === '/sitemap.xml') {
    sendCachedSeo(req, res, `${origin}|/sitemap.xml`, 'application/xml; charset=utf-8', () => {
      const urls = ['/', '/historia-do-ceara', '/glossario-publico', '/professores'];
      const entries = urls.map((u) => `  <url><loc>${escapeHtml(origin + u)}</loc></url>`).join('\n');
      return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
    });
    return true;
  }

  if (path === '/historia-do-ceara') {
    sendCachedSeo(req, res, `${origin}|/historia-do-ceara`, 'text/html; charset=utf-8', () =>
      buildHistoriaDoCearaHtml(origin),
    );
    return true;
  }

  if (path === '/glossario-publico') {
    sendCachedSeo(req, res, `${origin}|/glossario-publico`, 'text/html; charset=utf-8', () =>
      buildGlossarioPublicoHtml(origin),
    );
    return true;
  }

  if (path === '/professores') {
    sendCachedSeo(req, res, `${origin}|/professores`, 'text/html; charset=utf-8', () =>
      buildProfessoresHtml(origin),
    );
    return true;
  }

  return false;
}
