# Production Readiness Review (PRR) & Status Consolidado — Ape-Açu

## 1. Controle Documental

| Campo | Valor |
|---|---|
| **Documento** | `docs/07-prr-go-live.md` |
| **Repositório** | `https://github.com/carimbamba/apaeasu` (`main`) |
| **Baseline Auditada** | Commit `9685e78` (32 achados nas Etapas 1–4) |
| **Commits de Remediação** | `1199cfd` (`SEC-01..09`), `28fa8a1` (`ARC-01..07`), `489fe12` (`SEO-01..08` & `UX-01..08`) + governança CI / `/privacidade` / PRR |
| **Status Atual** | **Código pronto para *Soft Launch* controlado** · **Aguardando provisionamento de infraestrutura externa para *Public Launch*** |

---

## 2. Status Consolidado dos 32 Achados

### Etapa 1 — Segurança & Compliance LGPD/ECA (`1199cfd`)
| ID | Severidade | Status no Código | Evidência / Observação |
|---|---|---|---|
| `SEC-01` | Crítico | Remediado | `assertProductionSecurityConfig()` fail-fast para `APE_ACU_WEBHOOK_SECRET` e `APE_ACU_CERT_SECRET` (`>= 32` chars); `render.yaml` com `generateValue: true`. |
| `SEC-02` | Crítico | Remediado | Tabela 31 `teacher_invites` (hash SHA-256, expiração e uso único); bloqueio de `admin` e código de estudante para `teacher`. |
| `SEC-03` | Alto | Remediado | Limite incremental de payload (`64 KB` padrão / `256 KB` lotes e dossiês) com HTTP `413 PAYLOAD_TOO_LARGE` e timeouts HTTP contra Slowloris. |
| `SEC-04` | Alto | Remediado | Conversão de `trialUserId` exige `Authorization: Bearer` da própria sessão trial e revoga tokens anteriores após upgrade. |
| `SEC-05` | Alto | Remediado | `X-Forwarded-For` ignorado sem `TRUST_PROXY=1`; TTL sweep (`60_000ms`), `maxBuckets` (`10_000`) e limite por identificador no login. |
| `SEC-06` | Médio | Remediado | `getResearchDossier` remove gabarito/`keywords`/`modelSynthesis`; `maxInLessonStreak` recalculado no servidor; flag `STRICT_COMPETITIVE_GRADING=1` disponível para ligas. |
| `SEC-07` | Médio | Remediado | Erros `500` mascarados em `NODE_ENV=production` com `requestId`; `CSP`, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy` e `HSTS`. |
| `SEC-08` | Médio | Remediado | Exportação LGPD Art. 18 expandida (`nodeProgress`, `researchFoundations`, `researchSubmissions`, `certificates`, `schoolMemberships`, `teams`, `dailyArchiveHistory`) + `purgeExpiredSessions()` no boot e de hora em hora. |
| `SEC-09` | Baixo | Remediado | `POST /api/v1/auth/logout-all` + botão `"Sair de todos os aparelhos"` em Configurações e documentação Bearer-only vs. `csrf_token`. |

### Etapa 2 — Arquitetura, Persistência & Performance (`28fa8a1`)
| ID | Severidade | Status no Código | Evidência / Observação |
|---|---|---|---|
| `ARC-01` | Crítico | Parcial (infra pendente) | `PRAGMA journal_mode = WAL`, `synchronous = NORMAL`, `busy_timeout = 5000`, `storagePersistence` em `/api/v1/health`, `Dockerfile` em `/var/data` e `npm run db:backup` (`VACUUM INTO`). **Pendência externa:** provisionar Persistent Disk ou banco gerenciado (Postgres/Turso) fora de `/tmp`. |
| `ARC-02` | Alto | Remediado | `runInTransaction` reentrante com `SAVEPOINT`; `executeIdempotent`, `completeSession`, `resolveUserMistakes`, `processBillingWebhook`, `createOnhbTeam`, `joinOnhbTeam`, `activateSchoolMembership` e `issueCertificate` atômicos. |
| `ARC-03` | Alto | Remediado | `precompress:web` gera sidecars `.br` (quality 6) e `.gz` (level 9) no build; `static-web.ts` faz streaming direto; `seo-public-routes.ts` cacheia respostas SSR em memória. |
| `ARC-04` | Alto | Parcial (infra pendente) | O Expo Web já exporta **26 chunks por rota**; `entry-*.js` (`1,1 MB` bruto) foi pré-comprimido para `254 KB` `.br` / `291 KB` `.gz`. **Pendência externa:** eliminar *cold start* com instância *always-on* e/ou CDN para estáticos. |
| `ARC-05` | Médio | Remediado (nota técnica) | `parseOffsetHours` usa formato **`HHMM`**, então `'-300'` já representa **UTC-3 (Fortaleza/Brasília)**. Adicionados `formatTimezoneOffsetFromMinutes` e `detectLocalTimezoneOffset` em `onboarding.tsx`; corrigido fallback UTC em `learn.tsx` via `getLocalDateKey`. |
| `ARC-06` | Médio | Remediado | 5 índices compostos em `schema.sql`; `getTeacherDashboard` e `hydrateTeam` refatorados para `JOIN` (testado com `1.200` estudantes); janela de 48h em `isGlossaryRepeatToday`. |
| `ARC-07` | Baixo | Remediado | `X-Request-Id`, logs estruturados JSON sem `Authorization`/PII, `/api/v1/health` com `SELECT 1` (`503 DB_UNAVAILABLE`) e *graceful shutdown* idempotente (`SIGINT`/`SIGTERM`). |

### Etapa 3 — SEO Técnico & Aquisição Orgânica (`489fe12`)
| ID | Severidade | Status no Código | Evidência / Observação |
|---|---|---|---|
| `SEO-01` | Crítico | Parcial (infra pendente) | `resolvePublicOrigin` fixado em `PUBLIC_BASE_URL` (bloqueia *Host Header Poisoning*) e suporte a `CANONICAL_REDIRECT=1` (`301`). **Pendência externa:** registrar domínio próprio, apontar DNS e submeter no Google Search Console. |
| `SEO-02` | Alto | Remediado | `/robots.txt` mantém apenas `Disallow: /api/` (removidos `/onboarding`, `/settings`, `/lesson/`). |
| `SEO-03` | Alto | Remediado | Vitrine institucional SSR semântica na raiz `GET /` com `<link rel="canonical">`, `<h1>`, Iceberg, unidades, termos e amostra de fonte primária. |
| `SEO-04` | Alto | Remediado | Todas as 19 rotas SPA internas retornam `<meta name="robots" content="noindex, follow">`, `X-Robots-Tag: noindex, follow` e não duplicam JSON-LD `Course`. |
| `SEO-05` | Médio | Remediado | Redirect `301` `/glossario-publico` → `/glossario`; 20 páginas `/glossario/[slug]` e 9 páginas `/fontes/[slug]` com `sourceCode` ↔ `claim.sourceIds` e `<lastmod>` no `/sitemap.xml` (34 URLs com `/privacidade`). |
| `SEO-06` | Médio | Remediado | Imagem real `1200×630` PNG (`apps/api/assets/og-ape-acu.png`, `72.709` bytes) servida em `/og-ape-acu.png` com `twitter:card="summary_large_image"`. |
| `SEO-07` | Médio | Remediado | `safeJsonLd` escapa `<`, `>`, `&`, `\u2028` e `\u2029`; `LearningResource` com `educationalAlignment` (`BNCC`). |
| `SEO-08` | Baixo | Remediado | `<nav class="breadcrumb" aria-label="Breadcrumb">` e Schema.org `BreadcrumbList` nas páginas públicas internas. |

### Etapa 4 — UI/UX, Acessibilidade & Retenção (`489fe12`)
| ID | Severidade | Status no Código | Evidência / Observação |
|---|---|---|---|
| `UX-01` | Crítico | Remediado | Card compacto **Continuar →**, Arquivo do Dia colapsado em 1 linha, filtros colapsáveis, `PathTree` trazido para cima da dobra e `hideEnvPills` removendo a triplicação de *Pesquisa*. |
| `UX-02` | Crítico | Remediado | Autosave debounced (`500ms`) via `createStorageAdapter()`, selo/limpeza de rascunho, barra de 4 etapas, contador de caracteres e validação inline pré-envio em `DocumentAnalysisDesk.tsx`. |
| `UX-03` | Alto | Remediado | Coluna documental `sticky` no desktop web com rolagem independente e toggle `Comparar F1 + F2`. |
| `UX-04` | Alto | Remediado | `evaluateTextuality` (anti-*keyword stuffing*), expansão por sinônimos/radicais (`SEMANTIC_SYNONYMS`) e `missingHint` por critério não atingido. |
| `UX-05` | Alto | Remediado | Onboarding comprimido para 2 passos rápidos (meta padrão pré-selecionada) e links web na mesma aba via `window.location.assign`. |
| `UX-06` | Médio | Remediado | Contraste reforçado (`gold: #734A00`, `warning: #7A3E00`, `textMuted: #515E55`), alvos `minHeight: 38+` com `hitSlop`, `accessibilityRole="radio"` e `:focus-visible` global. |
| `UX-07` | Médio | Remediado | Widget **Missões do Dia** em destaque na Oficina e no Perfil com contagem de conclusão e recompensa pronta em 1 toque. |
| `UX-08` | Baixo | Remediado | **Revisão Rápida (~2 min · 0 corações)** no topo da Oficina e **Meu Acervo • Linha do Tempo do Ceará** no Perfil. |

---

## 3. Matriz de Rastreabilidade de Testes Automatizados (CI)

Workflow configurado em `.github/workflows/ci.yml` executando `build:shared`, `validate:curriculum`, `typecheck`, `typecheck:mobile`, `npm test` e `build:web`.

| Suite / Arquivo | Cobertura Principal |
|---|---|
| `tests/api/security-and-research.test.ts` | `SEC-01`..`SEC-09`: fail-fast de segredos, RBAC + `teacher_invites`, `413`, BOLA trial, anti-spoofing `X-Forwarded-For`, sanitização de dossiê, `500` mascarado em prod, exportação LGPD Art. 18, `purgeExpiredSessions`, `logout-all`, `429`. |
| `tests/api/architecture-and-performance.test.ts` | `ARC-01`..`ARC-07`: `busy_timeout`, `storagePersistence`, `503 DB_UNAVAILABLE`, `SAVEPOINT` + rollback via `TRIGGER` em `completeSession` e `processBillingWebhook`, streaming `.br`/`.gz` + 50 requisições concorrentes, `getTeacherDashboard` com `1.200` alunos via `JOIN`, `X-Request-Id` + log JSON sem vazar `Authorization`. |
| `tests/api/seo-and-compression.test.ts` | `SEO-01`..`SEO-08` + `/privacidade`: `PUBLIC_BASE_URL` / `301`, `/robots.txt`, vitrine SSR `/`, `noindex` + `X-Robots-Tag`, redirect `/glossario-publico` → `/glossario`, 34 URLs com `<lastmod>`, páginas de termo/fonte com BNCC, `og-ape-acu.png`, `safeJsonLd`, `BreadcrumbList`, `:focus-visible`, compressão gzip. |
| `tests/api/static-and-deploy.test.ts` | Vitrine SSR `/`, fallback SPA (`/onboarding`, `/lesson/*`) com `X-Robots-Tag`, cache immutable, bloqueio de *path traversal* e CORS. |
| `tests/shared/research-iceberg.test.ts` | `UX-04`: bloqueio de *keyword stuffing*, aprovação com sinônimos semânticos e `missingHint` em critérios não atingidos. |
| `tests/shared/formulas.test.ts` | `ARC-05`: parsing/formatação `HHMM` (`'-300'` = UTC-3) e virada de dia às 22h30 BRT. |
| `tests/api/contract-and-idempotency.test.ts` | 31 tabelas SQLite (incluindo `teacher_invites`) e idempotência HTTP. |
| `tests/api/phase-e.test.ts` | Certificados HMAC-SHA256, equipes ONHB (3+1), painel docente verificado e webhooks assinados. |
| `tests/api/offline-sync-and-bots.test.ts` | Reconciliação offline em lote, streak freeze/repair e 29 bots determinísticos. |

---

## 4. Checklist de *Go-Live* (PRR — Código vs. Infraestrutura Externa)

### Concluído no Repositório (`main`)
- [x] Pipeline CI criado em `.github/workflows/ci.yml`.
- [x] Fail-fast de segredos, RBAC docente com convite único, `413`, proteção BOLA e rate limit sem spoofing.
- [x] Atomicidade transacional (`SAVEPOINT`), pré-compressão `.br`/`.gz`, cache SSR, queries `JOIN` escaláveis, `SIGTERM` e logs JSON.
- [x] Vitrine SSR na raiz `/`, páginas programáticas `/glossario/[slug]` e `/fontes/[slug]`, `/og-ape-acu.png`, `safeJsonLd`, `BreadcrumbList` e `noindex` nas rotas SPA.
- [x] Primeira dobra enxuta em `learn.tsx`, autosave/validação/sticky/comparação na Mesa Documental, rubrica anti-*keyword stuffing*, onboarding em 2 passos, contraste WCAG e `:focus-visible`.
- [x] Página pública SSR de Política de Privacidade e contato do Encarregado (LGPD Art. 14/18) em `/privacidade`, linkada no rodapé SSR e no onboarding.

### Pendente Fora do Código (Infraestrutura & Operação)
- [ ] **Persistência (`ARC-01`):** provisionar Persistent Disk montado em `/var/data` (ou migrar para Postgres/Turso) e agendar backup diário + teste de restauração após redeploy.
- [ ] **Segredos (`SEC-01`):** confirmar no painel de produção `APE_ACU_WEBHOOK_SECRET`, `APE_ACU_CERT_SECRET` (`>= 32` chars), `APE_ACU_SCHOOL_CODES`, `APE_ACU_TEACHER_CODES` e `PUBLIC_DPO_EMAIL`.
- [ ] **Disponibilidade (`ARC-04`):** migrar API para instância *always-on* e/ou servir estáticos via CDN para eliminar *cold start*.
- [ ] **Domínio Próprio (`SEO-01`):** registrar domínio, apontar DNS, atualizar `PUBLIC_BASE_URL`, habilitar `CANONICAL_REDIRECT=1` e submeter `sitemap.xml` no Google Search Console.
- [ ] **Validação Externa:** configurar monitoramento de uptime em `/api/v1/health`, validar `og:image` no preview do WhatsApp/LinkedIn e rodar Lighthouse Mobile no domínio final.
