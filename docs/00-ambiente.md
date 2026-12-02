# Fase 0 — Diagnóstico do Ambiente e Prontidão do REA

Data da verificação: 2026-12-02 (local: `America/Sao_Paulo`)
Workspace: `/media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-açu`

---

## 1. Status do Host e Runtime

| Item | Valor Observado | Fonte | Confiança | Classificação |
|---|---|---|---|---|
| Sistema operacional | Zorin OS 18.1 (`noble` / Ubuntu 24.04) (`zorin 18` no `rea doctor`) | `/etc/os-release` + `rea doctor --client antigravity --json` | Alto | OBSERVADO |
| Kernel / Arquitetura | `Linux 7.0.0-44-generic` `x86_64` | `uname -a` | Alto | OBSERVADO |
| Utilitário `ps` (pré-requisito Linux REA) | `ps de procps-ng 4.0.4` | `ps --version` | Alto | OBSERVADO |
| Node.js instalado (via `nvm` alias `default -> 24`) | `v24.23.0` | `node -v` | Alto | OBSERVADO |
| Pasta `bin` do Node 24 | `/home/vinicius/.nvm/versions/node/v24.23.0/bin` | `dirname "$(which node)"` | Alto | OBSERVADO |
| Executável `node` | `/home/vinicius/.nvm/versions/node/v24.23.0/bin/node` | `which node` | Alto | OBSERVADO |
| npm instalado | `11.21.3` | `npm -v` | Alto | OBSERVADO |
| Compatibilidade Node.js com REA `7.0.0` | **COMPATÍVEL** (`v24.23.0 >= 24.22.1`; `scope_checks.node.ok = true`) | `rea doctor --client antigravity --json` | Alto | OBSERVADO |
| Módulo nativo `node:sqlite` | **DISPONÍVEL** (`DatabaseSync` retornou `function`) | `node -e "import('node:sqlite').then(m => console.log(typeof m.DatabaseSync))"` | Alto | OBSERVADO |
| CLI global `rea` (`rea-agents`) | `7.0.0` em `/home/vinicius/.nvm/versions/node/v24.23.0/bin/rea` | `npm install --global rea-agents` + `rea --version` + `which rea` | Alto | OBSERVADO |

> **Nota sobre instalação do `rea-agents`:** durante `npm install --global rea-agents`, o npm emitiu aviso de script não executado para a dependência opcional `frida@17.23.2` (`allowScripts` não habilitado). Fonte: saída de `npm install --global rea-agents`. Classificação: `OBSERVADO`.

---

## 2. Registro do MCP `rea-agents` e Diagnóstico (`rea doctor --client antigravity --json`)

Comando de registro executado fora do workspace (`cd ~`):
```bash
rea setup --yes --client antigravity --json
```
Resultado observado: `"status": "ready"`, `"appliedActions": ["configured_antigravity", "installed_skill"]`.
- Arquivo atualizado: `/home/vinicius/.gemini/config/mcp_config.json` (backup em `/home/vinicius/.gemini/config/mcp_config.json.rea.backup`), registrando `mcpServers.rea` com comando `["/home/vinicius/.nvm/versions/node/v24.23.0/bin/node", "/home/vinicius/.nvm/versions/node/v24.23.0/bin/rea", "mcp"]`.
- Skill instalada: `reverse-engineer-anything` (versão `63`, `274` ferramentas MCP, estado `aligned`) em `/home/vinicius/.gemini/config/skills/reverse-engineer-anything`.
- **Uso nesta sessão:** o servidor MCP `rea` fica registrado para sessões futuras após reinício do cliente Antigravity; na sessão atual, utiliza-se diretamente o CLI `rea` (`/home/vinicius/.nvm/versions/node/v24.23.0/bin/rea`), que expõe os mesmos workflows e contratos de Evidence (`catalog`: `217` comandos CLI, `274` ferramentas MCP, `6` prompts MCP).

### Resumo de `rea doctor --client antigravity --json`

Saída global: `"healthy": true`, `"environment_healthy": false` (`scope`: `antigravity`, `availableProviders`: ausente/vazio).

| Provedor / Componente | Status no Host / `rea doctor` | Detalhe Observado | Classificação |
|---|---|---|---|
| `node` | **DISPONÍVEL** (`ok: true`) | `24.23.0` (`healthy`) | OBSERVADO |
| `antigravity` (`registration:antigravity`) | **DISPONÍVEL / ALINHADO** (`ok: true`) | Registrado em `/home/vinicius/.gemini/config/mcp_config.json` (`command_identity: "owned"`, `state: "aligned"`) | OBSERVADO |
| `ps` (`procps-ng`) | **DISPONÍVEL** | `ps de procps-ng 4.0.4` (pré-requisito Linux verificado via `ps --version`; `host: zorin 18` `ok: true` no `rea doctor`) | OBSERVADO |
| `Hopper` | **AUSENTE** (`ok: false`) | `missing_analysis_engine` (`HOPPER_LAUNCHER_PATH` não configurado) | OBSERVADO |
| `Ghidra` | **AUSENTE** (`ok: false`) | `missing_analysis_engine` (`GHIDRA_INSTALL_DIR is not set`) | OBSERVADO |
| `IDA` | **AUSENTE** (`ok: false`) | `missing_analysis_engine` (`IDA MCP registration is not configured`) | OBSERVADO |
| `Kuna` | **AUSENTE** (`ok: false`) | `missing_analysis_engine` (`REA_KUNA_COMMAND is not set`) | OBSERVADO |
| `JADX` | **AUSENTE** (`ok: false`) | `missing_analysis_engine` (`REA_JADX_MCP_JAR is not set`; `which java` ausente) | OBSERVADO |
| `Apktool` | **AUSENTE** | `which apktool` não encontrado no `PATH` (não é um `--provider` listado em `rea doctor --provider`, verificado diretamente no shell) | OBSERVADO |

*Nota informativa do `rea doctor`:* outros clientes não utilizados nesta sessão (`claude_code`, `copilot_cli`, `qwen_code`) aparecem com `classification: "config_drift"` (`state: "missing"`). A saúde do escopo explicitado (`antigravity` + `node`) é `healthy: true`.

---

## 3. Alvos e Registro Formal de Bloqueio (Limites 1 e 7)

| Alvo | Status | Evidência / Justificativa | Classificação |
|---|---|---|---|
| (a) APK Android do Duolingo (obtido legalmente pelo usuário) | **BLOQUEADO FORMALMENTE** | Nenhum arquivo `.apk` localizado em `~` (profundidade 2) nem no workspace (`/media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-açu`). Sob os **Limites 1 e 7**, é estritamente proibido baixar APKs de fontes não oficiais ou de terceiros. Sem APK legal e sem `JADX`/`Apktool`/`JDK` no host, a análise de APK permanece bloqueada (`LAC-002`, `LAC-003`). | OBSERVADO |
| (b) Site público (`duolingo.com`) | **DISPONÍVEL PARA FASE 1A** | Seguir via CLI `rea` e inspeção pública autorizada dentro dos Limites 1–3 (sem scraping em massa, sem acesso a contas de terceiros e sem contorno de controles). | OBSERVADO |
| Captura `.har` opcional (conta de teste própria) | **FALTANTE / OPCIONAL** | Nenhuma captura `.har` presente no workspace (`LAC-005`). | OBSERVADO |

---

## 4. Decisão Autônoma de Stack Técnica

Para execução autônoma das fases seguintes sem dependência de confirmação interativa (`LAC-004` encerrado como `DECISÃO DE DESIGN`):
- **Cliente:** `Expo (React Native + Web) + TypeScript`
- **Backend mock:** `Node.js 24 / TypeScript + SQLite` (com suporte nativo observado em `node:sqlite` / `DatabaseSync` no Node `v24.23.0`)
- **Controle de versão:** repositório Git inicializado em `/media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-açu` na branch `main`, com `.gitignore` cobrindo `node_modules/`, `dist/`, `.expo/`, `*.sqlite`, `*.sqlite-wal`, `*.sqlite-shm`, `.env`.
