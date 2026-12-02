# Ape-Açu — Plataforma Interativa de História (Educação Básica)

> **Ape-Açu** (*apé-açu*, "caminho grande" em língua tupi) é uma plataforma educacional 100% autoral para o ensino de História alinhado à **BNCC**, guiada pela personagem **Jandaia** (uma jandaia-verdadeira arquivista e divulgadora científica), com moeda virtual fictícia **Sementes (`SMT`)** e backend local em **SQLite**.

## Estrutura do Monorepo

- [`packages/shared`](file:///media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-açu/packages/shared) (`@ape-acu/shared`): tipos compartilhados, taxonomia curricular extensível (`EF II 6º–9º` e `EM 1ª–3ª`), curso piloto **História do Ceará** (`CL-001`..`CL-030`, `PS-01`..`PS-09`, `37` códigos BNCC), fórmulas puras (XP, ofensiva, economia/corações, ligas) e motor determinístico local dos 8 tipos de exercício.
- [`apps/api`](file:///media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-açu/apps/api): API mock local em Node.js 24 (`node:http` + `node:sqlite` / `DatabaseSync`), com **22 tabelas SQLite** e **32 endpoints HTTP** (`/api/v1/*`), fila offline idempotente (`Idempotency-Key`), 29 bots de liga, amigos bots, planos fictícios (`Acervo`, `Acervo Família`, `Pesquisador`) e flags configuráveis.
- [`apps/mobile`](file:///media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-açu/apps/mobile) (`@ape-acu/mobile`): cliente **Expo (React Native + Web + TypeScript)** com Expo Router (`16` telas/rotas), ilustração SVG autoral da **Jandaia**, trilha em zigue-zague, **8 views de exercício**, **3 modais/banners** e **Modo Sertão Offline** (IndexedDB `ape_acu_offline` no Web e `expo-sqlite` no nativo, com fila de sincronização idempotente).
- [`scripts`](file:///media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-açu/scripts): carga idempotente (`seed.ts`), reinicialização (`reset-db.ts`) e validação curricular (`validate-curriculum.ts`).
- [`tests`](file:///media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-açu/tests): suíte automatizada (`node --test`) cobrindo fórmulas, corretor dos 8 tipos de exercício, máquina de estados, integridade contra `docs/glossario-historia-ceara.json`, 32 endpoints e sincronização offline.

## Pré-requisitos e Execução Completa

Requer **Node.js `>= 24.0.0`** (testado com `v24.23.0` e módulo nativo `node:sqlite`).

### 1. Instalação, carga inicial e verificações

```bash
npm install
npm run validate:curriculum
npm run seed
npm run typecheck
npm run typecheck:mobile
npm test
```

### 2. Execução local (API + Cliente Web)

Em um terminal, inicie a API local em `http://127.0.0.1:3001`:

```bash
npm run dev:api
```

Em outro terminal, inicie o cliente Expo Web (lê `EXPO_PUBLIC_API_URL`, padrão `http://127.0.0.1:3001`):

```bash
npm run dev:web
```

Para gerar o bundle estático Web em `apps/mobile/dist`:

```bash
npm run build:web
```

### 3. Execução Unificada e Deploy Gratuito (Caminho A — Serviço Único Docker)

O servidor `apps/api` serve automaticamente a interface Web exportada (`apps/mobile/dist`) na mesma origem das rotas `/api/v1/*`, com fallback SPA para as rotas do Expo Router e detecção automática de `window.location.origin` no navegador:

```bash
# Gerar @ape-acu/shared + exportação Web + subir API e UI juntas em http://127.0.0.1:3001
npm run build
npm start
```

Para publicar gratuitamente na nuvem em um único contêiner Node 24 (`Dockerfile` + `render.yaml` na raiz):

- **Render (Free — Blueprint):**
  1. Acesse o painel do Render → **New** → **Blueprint** e conecte o repositório `https://github.com/carimbamba/apaeasu`.
  2. O Render detectará automaticamente [`render.yaml`](./render.yaml) e [`Dockerfile`](./Dockerfile) (`plan: free`, health check `/api/v1/health`).
- **Koyeb (Free — Dockerfile):**
  1. Crie um novo Web Service conectado ao mesmo repositório no GitHub.
  2. Selecione **Dockerfile** como builder, porta `3001` e `APE_ACU_DB_PATH=/tmp/ape-acu.sqlite`.

> **Variáveis opcionais:** `HOST` (padrão `0.0.0.0`), `PORT` (padrão `3001`), `CORS_ORIGIN` (padrão `*`; aceita lista separada por vírgulas), `WEB_DIST_DIR` (caminho customizado do build Web) e `APE_ACU_DB_PATH` (caminho do arquivo SQLite). Em planos gratuitos com disco efêmero, o banco SQLite volta ao estado inicial do `seed` automático quando a instância reinicia/hiberna.

> **Conta demonstrativa local:** é possível iniciar um perfil experimental direto no onboarding ou entrar na rota `/auth` com o usuário local `estudante_ceara` (senha `ceara2026`). Para reiniciar o banco SQLite local do zero, execute `npm run reset-db`.

## Referências Curriculares e Documentação

- [Especificação e Blueprint (`docs/04-spec.md`)](file:///media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-açu/docs/04-spec.md)
- [Curadoria Historiográfica (`docs/01b-curadoria-historia-ceara.md`)](file:///media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-açu/docs/01b-curadoria-historia-ceara.md)
- [Glossário Oficial (`docs/glossario-historia-ceara.json`)](file:///media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-açu/docs/glossario-historia-ceara.json)
