<div align="center">

<img src="./docs/media/jandaia-emblem.svg" alt="Mascote Jandaia — Ape-Açu" width="116" />

# Appe-Açu

**Plataforma interativa open-source para o ensino de História da Educação Básica alinhada à BNCC, com curso piloto autoral em História do Ceará.**

[![Node.js 24+](https://img.shields.io/badge/Node.js-24%2B-167956?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-1C5D99?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Expo React Native + Web](https://img.shields.io/badge/Expo-SDK%2058%20%28Mobile%20%2B%20Web%29-0F5A3F?style=flat-square&logo=expo&logoColor=white)](https://expo.dev/)
[![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite-D96B1B?style=flat-square&logo=sqlite&logoColor=white)](https://nodejs.org/api/sqlite.html)
[![BNCC](https://img.shields.io/badge/BNCC-37%20habilidades-7B4FA3?style=flat-square)](#proposta-pedagógica-e-mecânicas)
[![Testes](https://img.shields.io/badge/Testes-36%2F36%20passando-167956?style=flat-square)](#execução-local)
[![Licença MIT](https://img.shields.io/badge/Licen%C3%A7a-MIT-F7B731?style=flat-square)](./LICENSE)

[Em Ação](#-em-ação) · [Galeria de Telas](#-galeria-de-telas) · [Modelo Iceberg](#-arquitetura-iceberg-conteúdo-vs-pesquisa) · [Proposta Pedagógica](#-proposta-pedagógica-e-mecânicas) · [Segurança e Fase E](#-ecossistema-institucional-certificação-e-segurança-fases-b--e) · [Arquitetura](#-arquitetura-e-monorepo) · [Execução Local](#-execução-local) · [Deploy Gratuito](#-deploy-gratuito-serviço-único-docker) · [Documentação](#-documentação-e-rigor-técnico)

<br />

<img src="./docs/media/01-trilha.png" alt="Trilha interativa do Ape-Açu com a guia Jandaia e progresso na Unidade 1" width="900" />

</div>

---

> **Ape-Açu** (*apé-açu*, *"caminho grande"* em língua tupi) une **leitura crítica de fontes primárias**, **consciência histórica**, **divulgação científica** e mecânicas completas de gamificação educacional — guiadas pela personagem autoral **Jandaia** (uma jandaia-verdadeira arquivista com chapéu de palha de carnaúba), moeda virtual fictícia **Sementes (`SMT`)** e persistência local em **SQLite**.

---

## 🎬 Em Ação

### Fluxo de Lição e Leitura Crítica de Fontes Primárias

Do *onboarding* em 4 etapas à trilha da Unidade 1, passando por múltipla escolha conceitual (`CL-001`), associação de termos históricos, análise crítica do **Diário de Matias Beck** (`PS-01`), ordenação cronológica e tela de recompensa com XP, combo e ofensiva:

<div align="center">
  <img src="./docs/media/demo-licao.gif" alt="Demonstração do fluxo completo de onboarding, lição com fontes primárias e recompensa no Ape-Açu" width="900" />
</div>

### Tour pelo Ecossistema Completo

Navegação pela árvore curricular extensível (`EF II` e `EM`), Dossiê & Glossário (`CL-001`..`CL-030` e `PS-01`..`PS-09`), Oficina de Prática (`SM-2`), Ligas Semanais com `29` bots locais, Missões, Loja em `SMT`, Planos Fictícios, Perfil (`13` conquistas), **Tema Escuro** e **Modo Sertão Offline**:

<div align="center">
  <img src="./docs/media/demo-ecossistema.gif" alt="Tour pelas telas do ecossistema Ape-Açu incluindo Tema Escuro e Modo Sertão Offline" width="900" />
</div>

---

## 📸 Galeria de Telas

<table>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/media/01-trilha.png" alt="Trilha principal com Jandaia e Unidade 1" /><br />
      <strong>Trilha de Aprendizagem</strong><br />
      <sub>Guia Jandaia, barra de ofensiva, Sementes (<code>SMT</code>), corações e progresso por nó.</sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/media/02-fonte-primaria.png" alt="Exercício de Leitura Crítica de Fonte Primária PS-01" /><br />
      <strong>Leitura de Fonte Primária (<code>PS-01</code>)</strong><br />
      <sub>Excerto histórico com selos editoriais (<code>ABSTRACT-ONLY</code> / <code>SINGLE-SOURCE</code>) e glossário interativo.</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/media/03-licao-concluida.png" alt="Tela de Lição Concluída com XP, Combo e Sementes" /><br />
      <strong>Conclusão e Recompensa</strong><br />
      <sub>XP base, bônus de combo (<code>ceil(5 * maxStreak / len)</code>), Sementes e desbloqueio de conquistas.</sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/media/04-dossie-glossario.png" alt="Dossiê de Fontes e Glossário Historiográfico" /><br />
      <strong>Dossiê &amp; Glossário</strong><br />
      <sub><code>9</code> fontes primárias, <code>30</code> afirmações, <code>20</code> conceitos, <code>27</code> datas <code>dd/mm/aaaa</code> e <code>53</code> nomes próprios.</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/media/05-oficina-pratica.png" alt="Oficina de Prática com repetição espaçada SM-2" /><br />
      <strong>Oficina de Prática (<code>SM-2</code>)</strong><br />
      <sub>Revisão de erros (TTL 28 dias), Prática Alvo BNCC, Rebobinar Unidade e Recuperação de Corações.</sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/media/06-modo-escuro-offline.png" alt="Configurações com Tema Escuro e Modo Sertão Offline" /><br />
      <strong>Tema Escuro &amp; Modo Sertão Offline</strong><br />
      <sub>Preferências locais, fila de sincronização idempotente e controle de <em>feature flags</em>/experimentos.</sub>
    </td>
  </tr>
</table>

---

## 🧊 Arquitetura Iceberg: `Conteúdo` vs. `Pesquisa`

A plataforma organiza o estudo de História em **dois ambientes complementares** com alternância rápida no topo (`Superfície: Conteúdo` / `Submerso: Pesquisa`):

| Camada | Ambiente | Propósito | Principais Recursos |
|---|---|---|---|
| **Superfície** | **`Conteúdo`** | Autossuficiente para provas escolares, **BNCC**, **ENEM**, **UECE** e **IFCE**. | Filtro de foco de prova (`Todos/BNCC/ENEM/UECE/IFCE`), **Arquivo do Dia**, **Caderno de Consulta Rápida (`Ctrl+K`)**, **Salto Voluntário** entre unidades, **Capítulos-Dossiê**, nós laterais pontilhados (**Portais do Iceberg**) e revisões (`MISTAKES_REVIEW`, `UNIT_REVIEW`, `UNIT_REWIND`, `EARNBACK`) sempre com `unlimitedHearts`. |
| **Submerso** | **`Pesquisa`** | Aprofundamento historiográfico, olimpíadas (**ONHB**) e ofício de historiador. | **Camada 1 — Caixa de Ferramentas:** 4 módulos aplicados (*Marc Bloch*, *Jacques Le Goff / Reinhart Koselleck / Carlo Ginzburg*, *Historiografia Brasileira e Cearense*, *Arlette Farge*) + guia interativo de **6 protocolos por suporte documental**. **Camada 2 — Mapa Constelar:** 6 áreas historiográficas e **7 dossiês** (`6` piloto gratuitos + `1` estendido ONHB sobre o *Caldeirão de Santa Cruz do Deserto*), todos honestamente marcados com `abstractOnly: true` quando sínteses editoriais. |

### Mesa de Análise Documental (`/research/[dossierId]`)
- **Layout adaptativo:** *split-screen* em 2 colunas no desktop/tablet e abas ágeis (`Fonte 1`, `Fonte 2`, `Caderno`) no celular.
- **Painel de Documentos:** ficha arquivística, glossário de época ao toque e **grifo de evidências (`highlight-to-claim`)**.
- **Caderno do Historiador (4 etapas):** crítica externa, coleta de evidências, confronto documental e parecer final avaliado por **rubrica determinística** (0–100 pts, *offline-ready*) com **pergunta socrática da Jandaia** em 3 registros gratuitos (`Escolar`, `Vestibular`, `Historiador`).

---

## 🏛️ Ecossistema Institucional, Certificação e Segurança (Fases B & E)

- **Certificados Verificáveis (`/certificates`):** emissão validada no servidor (`content_unit`, `research_foundations`, `research_dossier`) com código público `APE-YYYY-...`, assinatura **HMAC-SHA256**, consulta pública JSON (`GET /api/v1/certificates/verify/:code`) e comprovante **A4 imprimível/PDF** (`/html`) escapado contra XSS.
- **Equipes Cooperativas ONHB (`/teams`):** limite estrito de **3 estudantes + 1 professor orientador** por equipe, código de convite `ONHB-...` e acompanhamento coletivo de dossiês aprovados.
- **Painel Docente BNCC (`/teacher`):** exige vínculo institucional verificado (`school_memberships`, código local de demonstração `CEARA-ESCOLA-2026`), exibindo cobertura percentual por habilidade BNCC, estatísticas de Pesquisa, equipes ONHB e certificados emitidos.
- **Segurança, LGPD e Webhooks Assinados:** senhas com `scrypt` + salt aleatório por usuário (`timingSafeEqual`), tokens de sessão salvos como hash `SHA-256`, bloqueio de autoatribuição de `schoolsMode` via `PATCH /users/me`, proteção automática para menores (`under_12` / `teen_12_17`), endpoints LGPD (`GET /api/v1/users/me/export` e `DELETE /api/v1/users/me`), grading autoritativo server-side (`blindMode` + `POST /api/v1/sessions/:id/grade-item`), *rate limiting* deslizante (`HTTP 429`), headers de segurança HTTP e **webhooks de cobrança assinados (`X-ApeAcu-Signature` HMAC-SHA256)** com ledger idempotente e guarda `APE_ACU_ALLOW_MOCK_BILLING=false`.

---

## 📚 Proposta Pedagógica e Mecânicas

### Curso Piloto Autoral — História do Ceará (Extensível à Educação Básica)
A taxonomia em [`packages/shared/src/data/taxonomy.json`](./packages/shared/src/data/taxonomy.json) estrutura toda a progressão escolar do **Ensino Fundamental II (`6º` ao `9º` ano)** ao **Ensino Médio (`1ª` à `3ª` série)**, trazendo o curso piloto completo **História do Ceará** em **3 Unidades**, **22 nós** e **48 desafios**:

| Unidade | Recorte Histórico | Eixos e Controvérsias Trabalhadas |
|---|---|---|
| **Unidade 1** | **Séculos XVI–XVIII** | Povos originários (*Tremembé, Potiguara, Tabajara, Kariri*), crítica ao rótulo *Tapuia*, Diário de Matias Beck (`1649`), Forte Schoonenborch / Fortaleza (`1726`), Guerra dos Bárbaros, charqueadas e etnogênese (`1863`–atualidade). |
| **Unidade 2** | **1824 – 1884** | Confederação do Equador no Ceará (*Bárbara de Alencar, Tristão Gonçalves, Padre Mororó*), Grande Seca (`1877–1879`, Rodolfo Teófilo), abolicionismo (*Sala de Aço, Dragão do Mar, Acarape 01/01/1883, 25/03/1884*) e desconstrução do mito da *"Terra da Luz"*. |
| **Unidade 3** | **Séculos XX–XXI** | Pacto dos Coronéis (`04/10/1911`), Sedição de Juazeiro (`1914`), Campos de Concentração das Secas (`1915` e `1932`), Caldeirão de Santa Cruz do Deserto (`1926–1937`), História Oral, patrimônio e divulgação científica (Geopark Araripe). |

### Os 8 Tipos Autorais de Exercício
- `MULTIPLE_CHOICE_CONCEPT` — Interpretação conceitual com distratores historiográficos fundamentados.
- `PRIMARY_SOURCE_ANALYSIS` — Leitura guiada de documentos de época com vocabulário histórico interativo.
- `CHRONOLOGY_ORDER` — Ordenação temporal de marcos históricos no padrão `dd/mm/aaaa`.
- `TERM_MATCH` — Associação direta entre categorias históricas e definições do glossário oficial.
- `CONCEPT_GAP_FILL` — Preenchimento de lacunas com normalização `pt-BR`, tolerância controlada e proteção exata de datas/siglas.
- `ANACHRONISM_DETECTOR` — Identificação de trechos anacrônicos ou míticos seguida de refutação historiográfica.
- `HISTORIOGRAPHY_COMPARE` — Confronto explícito entre interpretações acadêmicas divergentes (sem fabricar consenso).
- `EVIDENCE_WRITTEN_RESPONSE` — Resposta argumentativa apoiada em evidências documentais e palavras-chave críticas.

### Motor de Retenção, Economia Fictícia e Sync Offline
- **Progressão e Ligas:** XP por modalidade (`10`/`20`/`40`/`5`) + bônus de combo (`ceil(5 * maxStreak / len)`) + impulso `2x`, ofensiva com virada diária em janelas de `86400s` por `timezoneOffset`, consumo prioritário de congelamentos (*society* → padrão) e `10` ligas semanais com `29` bots determinísticos locais.
- **Economia Fictícia (`SMT`) e Vidas:** até `5` corações com regeneração a cada `18000s` (`5h`), recuperação gratuita por prática (*earnback*), Loja em Sementes (`SMT`) e planos fictícios (`Acervo`, `Acervo Família`, `Pesquisador` e `Modo Escola`) sem cobrança real.
- **Offline-First & Experimentação:** *prefetch* de até `8` níveis, armazenamento local (`IndexedDB` no Web / `expo-sqlite` no nativo), drenagem em lote via `POST /api/v1/sync/batch` com `Idempotency-Key` e *backoff* exponencial com *jitter*, além de *feature flags* e telemetria 100% local.

---

## 🏗️ Arquitetura e Monorepo

```mermaid
flowchart LR
  UI["Expo Client (React Native + Web)<br/>Iceberg: Conteúdo + Pesquisa + Mesa Documental<br/>Certificados + Equipes ONHB + Painel Docente"] -->|"Same-origin HTTP / JSON + Idempotency-Key"| API["Node.js 24 HTTP Server<br/>API /api/v1/* + Rate Limit + HMAC Webhooks + SPA"]
  API -->|"Compartilha tipos, fórmulas, rubrica e corretor"| SHARED["@ape-acu/shared<br/>BNCC + Curso Piloto + Dossiês Pesquisa + SM-2"]
  UI -->|"Import direto TS"| SHARED
  API -->|"node:sqlite (WAL + FK)"| DB["SQLite Local<br/>30 tabelas + migrações idempotentes"]
```

| Pacote / Diretório | Responsabilidade | Link |
|---|---|---|
| **Shared (`@ape-acu/shared`)** | Tipos, catálogo curricular (`30` claims, `9` fontes, `37` BNCC), bundle de Pesquisa (`4` módulos, `6` suportes, `6` áreas, `7` dossiês, `7` cards do Arquivo do Dia), fórmulas puras e corretores determinísticos | [`./packages/shared`](./packages/shared) |
| **API (`@ape-acu/api`)** | Servidor HTTP nativo Node 24 (`30` tabelas SQLite via `node:sqlite`), auth `scrypt`/SHA-256, LGPD, rate limiting, grading autoritativo, certificados HMAC, equipes ONHB, painel docente, webhooks assinados e servidor estático Web SPA | [`./apps/api`](./apps/api) |
| **Mobile & Web (`@ape-acu/mobile`)** | Cliente Expo SDK 58 (React Native + Web + TypeScript) com `Conteúdo`, `Pesquisa`, `Mesa de Análise Documental` (`/research/[dossierId]`), `Consulta Rápida (Ctrl+K)`, `/certificates`, `/teams`, `/teacher`, SVG da Jandaia e adaptadores offline | [`./apps/mobile`](./apps/mobile) |
| **Scripts** | Carga idempotente (`seed.ts`), reinicialização (`reset-db.ts`) e auditoria automática de integridade curricular (`validate-curriculum.ts`) | [`./scripts`](./scripts) |
| **Testes** | `36` testes automatizados em `13` suítes (`node --test`) cobrindo fórmulas, corretor, Pesquisa/Iceberg, segurança/LGPD, certificados, equipes ONHB, painel docente, webhooks HMAC, bots, SPA e CORS | [`./tests`](./tests) |

---

## 💻 Execução Local

**Pré-requisito:** **Node.js `>= 24.0.0`** (utilizado e validado em `v24.23.0` com módulo nativo `node:sqlite`).

### 1. Instalação, validação curricular e testes

```bash
npm install
npm run validate:curriculum
npm run seed
npm run typecheck
npm run typecheck:mobile
npm test
```

### 2. Modo unificado (API + Interface Web na mesma origem)

```bash
npm run build
npm start
# Acesse http://127.0.0.1:3001
```

### 3. Modo desenvolvimento separado (API + Expo Dev Server)

```bash
# Terminal 1 — API local na porta 3001
npm run dev:api

# Terminal 2 — Cliente Expo Web (detecta API local automaticamente)
npm run dev:web
```

> **Conta demonstrativa local:** conclua o *onboarding* inicial em poucos cliques ou acesse `/auth` com `estudante_ceara` / senha `ceara2026`. Para recriar o banco SQLite do zero, execute `npm run reset-db`.

---

## ☁️ Deploy Gratuito (Serviço Único Docker)

O servidor em [`apps/api/src/server.ts`](./apps/api/src/server.ts) serve automaticamente o build Web exportado (`apps/mobile/dist`) na mesma origem das rotas `/api/v1/*`, com fallback SPA para as rotas do Expo Router e detecção automática de `window.location.origin` no cliente.

- **Render (Free — Blueprint):**
  1. No painel do Render, selecione **New → Blueprint** e conecte este repositório (`main`).
  2. O Render detectará [`render.yaml`](./render.yaml) e [`Dockerfile`](./Dockerfile) (`node:24-slim`, `plan: free`, *health check* em `/api/v1/health`).
- **Koyeb (Free — Dockerfile):**
  1. Crie um **Web Service** conectado ao repositório no GitHub.
  2. Selecione builder **Dockerfile**, porta `3001` e defina `APE_ACU_DB_PATH=/tmp/ape-acu.sqlite`.

| Variável de Ambiente | Padrão | Finalidade |
|---|---|---|
| `HOST` | `0.0.0.0` | Interface de escuta do servidor HTTP |
| `PORT` | `3001` | Porta HTTP (sobreposta automaticamente pelo PaaS) |
| `APE_ACU_DB_PATH` | `apps/api/ape-acu.sqlite` (`Dockerfile`: `/tmp/ape-acu.sqlite`) | Caminho do arquivo SQLite local |
| `TURSO_DATABASE_URL` / `APE_ACU_DB_URL` | *(opcional)* | Sinaliza prontidão de backend remoto (`storageReadyFor`) em `/api/v1/health` |
| `APE_ACU_CERT_SECRET` | `ape-acu-local-cert-secret` | Segredo HMAC-SHA256 dos certificados verificáveis |
| `APE_ACU_WEBHOOK_SECRET` | `ape-acu-dev-webhook-secret` | Segredo HMAC-SHA256 para validar `X-ApeAcu-Signature` nos webhooks de cobrança |
| `APE_ACU_ALLOW_MOCK_BILLING` | *(ativo por padrão)* | Defina `false` em produção para bloquear `/api/v1/subscriptions/mock-checkout` |
| `APE_ACU_SCHOOL_CODES` | `CEARA-ESCOLA-2026,ONHB-CE-2026` | Lista separada por vírgulas de códigos institucionais aceitos |
| `APE_ACU_DISABLE_RATE_LIMIT` | *(ativo por padrão)* | Defina `1` apenas em cenários isolados de teste se precisar desativar rate limit |
| `CORS_ORIGIN` | `*` | Origem permitida ou lista separada por vírgulas |
| `WEB_DIST_DIR` | `apps/mobile/dist` | Diretório do build Web estático servido pela API |

> **Nota sobre camadas gratuitas:** em provedores com disco efêmero, o arquivo SQLite reinicia com o *seed* automático sempre que o contêiner hiberna ou é reiniciado.

---

## 📖 Documentação e Rigor Técnico

| Documento | Conteúdo | Link |
|---|---|---|
| Ambiente & Ferramentas | Diagnóstico do host Node 24, `node:sqlite` e prontidão REA | [`docs/00-ambiente.md`](./docs/00-ambiente.md) |
| Reconhecimento | Mapeamento estático de arquitetura, armazenamento e inventário de 12 áreas | [`docs/01-reconhecimento.md`](./docs/01-reconhecimento.md) |
| Curadoria Historiográfica | Fontes primárias, controvérsias, `CLAIM LEDGER` (`CL-001`..`CL-030`) e `37` habilidades BNCC | [`docs/01b-curadoria-historia-ceara.md`](./docs/01b-curadoria-historia-ceara.md) |
| Glossário Estruturado | Base JSON (`pt-BR`) de termos, datas `dd/mm/aaaa`, nomes próprios e códigos BNCC | [`docs/glossario-historia-ceara.json`](./docs/glossario-historia-ceara.json) |
| Progressão & Parâmetros | Regras de XP, ofensiva, ligas, SM-2 e tabela CSV de `58` parâmetros classificados | [`docs/02-progressao.md`](./docs/02-progressao.md) · [`CSV`](./docs/02-parametros.csv) |
| Monetização Conceitual | Economia fictícia, gatilhos, experimentos e funil de retenção/conversão | [`docs/03-monetizacao.md`](./docs/03-monetizacao.md) |
| Especificação & Blueprint | Identidade original, DDL SQLite (`22` tabelas), `32` contratos HTTP e máquina de estados | [`docs/04-spec.md`](./docs/04-spec.md) |
| Paridade & Auditoria E2E | Veredito final `APROVADO`, auditoria de originalidade, WCAG, segurança e E2E no navegador | [`docs/05-paridade.md`](./docs/05-paridade.md) |
| Lições de Design | Síntese baseada estritamente nas evidências observadas sobre retenção e monetização | [`docs/06-licoes-de-design.md`](./docs/06-licoes-de-design.md) |
| Registro de Lacunas | Itens bloqueados/não observáveis e decisões de design explícitas (`LAC-001`..`LAC-025`) | [`docs/lacunas.md`](./docs/lacunas.md) |

---

## 📄 Licença e Avisos

- Este repositório está licenciado sob os termos de [`LICENSE`](./LICENSE).
- Os estudos estruturais iniciais utilizaram o projeto open-source [REA (`morluto/rea`)](https://github.com/morluto/rea) sob licença MIT (`Copyright (c) 2026 morluto`).
- **Ape-Açu** é um projeto educacional autoral e independente; todas as moedas (`SMT`), assinaturas (`Acervo`, `Acervo Família`, `Pesquisador`), anúncios e perfis sociais de liga/amigos são **100% simulados localmente**, sem cobrança real nem comunicação com serviços de terceiros.
