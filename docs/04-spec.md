# Especificação do Simulacro e Arquitetura de Mímese — Plataforma **Ape-Açu** (`docs/04-spec.md`)

- **Data:** 2026-12-02 (`America/Sao_Paulo`)
- **Agente responsável:** `architect` (Fase 4 — Especificação do Simulacro e Arquitetura de Mímese)
- **Workspace:** `/media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-açu`
- **Stack definida (`LAC-004`):** Cliente `Expo (React Native + Web) + TypeScript` | Backend mock `Node.js 24 (node:sqlite / DatabaseSync + node:http) + TypeScript`
- **Bases de referência:**
  - Ambiente: [00-ambiente.md](file:///media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-açu/docs/00-ambiente.md)
  - Reconhecimento web (Fase 1A): [01-reconhecimento.md](file:///media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-açu/docs/01-reconhecimento.md)
  - Curadoria historiográfica (Fase 1B): [01b-curadoria-historia-ceara.md](file:///media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-açu/docs/01b-curadoria-historia-ceara.md) e [glossario-historia-ceara.json](file:///media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-açu/docs/glossario-historia-ceara.json)
  - Progressão (Fase 2): [02-progressao.md](file:///media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-açu/docs/02-progressao.md) e [02-parametros.csv](file:///media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-açu/docs/02-parametros.csv)
  - Monetização (Fase 3): [03-monetizacao.md](file:///media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-açu/docs/03-monetizacao.md)
  - Lacunas: [lacunas.md](file:///media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-açu/docs/lacunas.md)

> **Princípios de originalidade e integridade:** Este documento especifica um simulacro **100% original** de plataforma interativa para ensino de História, com identidade visual, marca, personagem, economia, conteúdo pedagógico e código autorais, backend **100% local/mock** em SQLite e pagamentos **100% fictícios**, sem reutilização de marca, textos protegidos, assets ou domínios externos de terceiros.

---

## 1. Identidade Original

### 1.1 Propostas de Nome e Escolha Oficial

| # | Nome Proposto | Conceito e Raiz Cultural | Escala Curricular | Decisão |
|---|---|---|---|---|
| 1 | **Ape-Açu** | Da língua tupi (*apé-açu*, "caminho grande" / "estrada larga"), remete diretamente à metáfora da trilha contínua de aprendizagem, à mobilidade indígena pré-colonial e ao nome do projeto no repositório. | Alta: funciona para o curso piloto de História do Ceará e para todos os eixos da Educação Básica (`EF II 6º–9º` e `EM 1ª–3ª`). | **ESCOLHIDO** |
| 2 | **Pajeú** | Referência ao riacho Pajeú, eixo geográfico em torno do qual se formou Fortaleza (`CL-002`, `CL-003`), simbolizando o encontro entre povos originários, disputas atlânticas e história urbana. | Média: fortemente associado à capital cearense, exigindo explicação contextual em trilhas de outros estados/períodos. | Alternativa |
| 3 | **Cariri** | Referência à região do Cariri e aos povos Kariri (`CL-001`, `CL-004`, `CL-021`..`CL-029`), associando história social, religiosidade popular, arqueologia e paleontologia (Geopark Araripe). | Média: identifica muito bem o sertão e a divulgação científica, mas pode parecer restrito a uma mesorregião. | Alternativa |

**Justificativa da escolha (`Ape-Açu`):**
1. **Aderência estrutural:** une o conceito pedagógico de trilha progressiva ("caminho grande") à valorização dos povos originários como ponto de partida da história brasileira (`CL-001`), evitando nomenclaturas eurocêntricas.
2. **Escalabilidade curricular:** o nome **Ape-Açu** acomoda sem atrito tanto a trilha piloto **História do Ceará** quanto expansões futuras de **História do Brasil**, **História Geral**, **América** e **África** para todo o Ensino Fundamental II e Ensino Médio.
3. **Originalidade absoluta:** marca, domínio conceitual (`ape-acu.local`), economia (**Sementes** `SMT`) e planos fictícios (**Ape-Açu Acervo**, **Ape-Açu Acervo Família**, **Ape-Açu Pesquisador**) são integralmente autorais.

### 1.2 Personagem-Guia Original: **Jandaia**

- **Identidade visual e cultural:** **Jandaia** é uma **jandaia-verdadeira (*Aratinga jandaya*) arquivista e divulgadora científica**, ave nativa do Nordeste brasileiro de plumagem verde, amarela e alaranjada, representada com chapéu de palha de carnaúba, bolsa de lona com caderno de campo, lupa documental e mapa do semiárido.
- **Papel pedagógico na interface:**
  - **Na trilha e abertura de lições:** contextualiza o recorte temporal (`dd/mm/aaaa`) e a habilidade da BNCC trabalhada.
  - **Na leitura de fontes primárias (`PS-01`..`PS-09`):** sinaliza autoria, suporte documental (ata, diário, jornal, relatório policial, depoimento oral) e adverte quando um documento está em modo de síntese (`ABSTRACT-ONLY`) ou possui fonte única (`SINGLE-SOURCE`).
  - **No feedback de erros e acertos:** oferece quatro estados expressivos (*curiosa*, *investigativa*, *celebrando combo*, *acolhedora no erro*), desfazendo anacronismos sem punição moral.

### 1.3 Tom de Voz (`pt-BR`)

- **Acolhedor:** trata o estudante da Educação Básica como pesquisador ativo, evitando linguagem punitiva quando há erro conceitual.
- **Rigoroso:** distingue explicitamente fato documentado, interpretação historiográfica e controvérsia em aberto; preserva datas no formato `dd/mm/aaaa` (ou `MM/AAAA` / ano quando a fonte não traz dia exato) e grafias oficiais definidas em [glossario-historia-ceara.json](file:///media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-açu/docs/glossario-historia-ceara.json).
- **Divulgação científica:** aproxima o conteúdo escolar da produção de universidades, arquivos e museus públicos cearenses (`Instituto do Ceará`, `APEC`, `Museu do Ceará`, `MIS-CE`, `CDMAC`, `IPHAN`, `Geopark Araripe / URCA`, `Museu Plácido Cidade Nuvens`).
- **Exemplos de microcopy autoral (sem cópia de terceiros):**
  - *Erro por anacronismo:* "Cuidado com o anacronismo: o termo 'Confederação dos Cariris' sugere um Estado centralizado, mas a historiografia mostra redes dinâmicas de alianças e conflitos (`CL-004`)."
  - *Acesso a fonte primária:* "Leia como historiador: antes de responder, observe quem assina o documento de `1884` e para qual público ele foi publicado."
  - *Reciclagem de erro na lição:* "Vamos retomar esta evidência por outro ângulo para consolidar o argumento."

---

## 2. PRD e Cobertura Total de Features

### 2.1 Cobertura Integral das 12 Áreas Funcionais

Todas as **12 áreas funcionais** inventariadas em [01-reconhecimento.md](file:///media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-açu/docs/01-reconhecimento.md) são cobertas no simulacro **Ape-Açu**, adaptadas para operação 100% local e para o domínio de História:

| # | Área Funcional | Implementação no Simulacro **Ape-Açu** | Escopo / Adaptação Local |
|---|---|---|---|
| 1 | **Onboarding** | Fluxo guiado em 4 etapas: (a) seleção de etapa/curso (`EF II` ou `EM — Piloto Ceará`), (b) motivo/origem de estudo, (c) escolha de meta diária (`Casual = 10 XP`, `Regular = 20 XP`, `Séria = 30 XP`, `Intensa = 50 XP`), (d) iniciar da Unidade 1 ou fazer **Teste de Nivelamento**, criando automaticamente um perfil experimental local (*trial user*) vinculável depois a login local. | Sem reCAPTCHA, sem OAuth externo (`Google`/`Apple`/`Okta`), sem redirect para loja externa. |
| 2 | **Teste de nivelamento** | Sessão `PLACEMENT` com 10 exercícios cobrindo as Unidades 1–3 do curso escolhido. Calcula a seção/unidade inicial recomendada (`1..3`) e aplica a regra determinística **Nudge de Nivelamento Adaptativo** (`EasierLessonNudge`): após `>= 5` questões respondidas com aproveitamento `<= 50%` e erro recente, oferece migrar para o início guiado. | Algoritmo transparente determinístico no backend local (`LAC-010`, `LAC-018`). |
| 3 | **Árvore / Caminho de lições** | Hierarquia completa em 6 camadas (`Curso -> Seção -> Unidade -> Nível/Nó -> Sessão -> Exercício`). Os nós exibem estados `locked`, `active`, `passed`, `legendary` e `unit_test`, suportando nós de `skill`, `primary_source_reading` (leitura de fonte), `historiography_debate` (controvérsia), `chest` (baú de Sementes), `unit_review`, `unit_test` (salto de unidade) e desafio `legendary`. | Renderização unificada React Native + Web no Expo, sem dependência de animações remotas externas. |
| 4 | **Tipos de exercício** | **8 tipos autorais de exercício de História** (detalhados na Seção 2.3), baseados integralmente em `CL-001`..`CL-030`, `PS-01`..`PS-09` e `glossario-historia-ceara.json`, todos com correção determinística local e suporte offline. | Substitui os 64+10 tipos de idiomas/xadrez/matemática por 8 formatos especializados em competências históricas. |
| 5 | **Perfil** | Tela `/profile` com avatar/insígnia configurável localmente, ofensiva atual e recorde, XP total e dos últimos 7 dias, mapa de competências **BNCC** (`EF06HI`–`EF09HI` e `EM13CHS`), lista de cursos matriculados e **13 conquistas** progressivas por tiers. | Avatares por presets SVG locais em vez de asset server remoto. |
| 6 | **Amigos / Social (com bots)** | Rede social local povoada por **bots estudantis determinísticos** (perfis fictícios de estudantes cearenses e pesquisadores): seguir/deixar de seguir, feed de marcos, envio de *kudos*/reações, *Ofensiva Compartilhada* e *Missão em Dupla* semanal onde os bots progridem de forma determinística por relógio/sessões. | Simulado 100% no SQLite local, sem exposição de dados de terceiros. |
| 7 | **Ligas (com bots)** | **10 ligas semanais** (`Sertão Bronze` .. `Luz do Saber Diamante` + Torneio Final em 3 estágios). Coorte de **30 participantes** (`1` estudante + `29` bots locais simulados com curvas de XP por tier), zonas explícitas de promoção e rebaixamento e envio de reações na tabela. | Matchmaking determinístico local (`LAC-013`, `LAC-016`). |
| 8 | **Missões (Quests)** | **3 missões diárias** (`DAILY`, `CORE`, `HARD`), **1 desafio mensal** temático (ex.: *Março da Data Magna*, *Expedição Araripe*) com emblema, e **1 missão semanal em dupla** com bot amigo (`targetWeekday` e janela configurável), entregando Sementes `SMT` e `xp_boost_15`. | Recompensas e contadores calculados no SQLite local. |
| 9 | **Loja** | Loja em moeda fictícia **Sementes (`SMT`)** com compra idempotente: `streak_freeze` (estoque máx. `2`, `200` SMT), `health_refill` (`350` SMT ou `0` SMT se `sessionCount < 3`), `health_refill_reactive` (`450` SMT), `health_refill_partial_1..4`, `xp_boost_15` (`15` min `2x`), `general_xp_boost` (`30` min `2x`), `streak_repair_gems` (`400` SMT) e presente `xp_boost_15_gift` (`20` SMT). | Pagamento exclusivamente em moeda virtual fictícia local (`LAC-012`, `LAC-019`). |
| 10 | **Assinatura fictícia** | Fluxo completo de planos simulados (**Ape-Açu Acervo**, **Ape-Açu Acervo Família**, **Ape-Açu Pesquisador**, **Trial Imersivo** e **Modo Escola** sem monetização), tela comparativa de benefícios, aplicação de cupons fictícios de teste (`CEARA2026`, `ESCOLA100`), convite familiar por token local, escudo alternável de corações ilimitados e recurso *"Por que a fonte diz isso?"* no tier Pesquisador. | **0% cobrança real**, sem Stripe, sem Google Play Billing, sem StoreKit (`LAC-020`). |
| 11 | **Notificações locais / in-app** | Central `/notifications` + banners persistentes in-app (alerta de `streak_freeze` consumido, promoção/rebaixamento na liga, convite de missão em dupla) e agendamento local de lembrete diário (`expo-notifications` no mobile / `Notification` API opcional no Web), respeitando opt-in/opt-out granular. | Sem FCM remoto nem `/gcm-service-worker.js` externo (`LAC-006`). |
| 12 | **Modo offline / fila local + Oficina de Prática** | **Modo Sertão Offline:** pré-busca de até **8 níveis à frente** em armazenamento local (Expo SQLite no mobile / IndexedDB no Web), fila persistente `submittable_requests` com `Idempotency-Key`, retry exponencial com jitter e atualização otimista da trilha para lições suportadas. **Oficina de Prática (`/practice-hub`):** desbloqueada por assinatura fictícia (`Acervo`/`Pesquisador`) ou modo `earnback`, reunindo *Revisão de Erros* (até 10 erros recentes com TTL de 28 dias), *Prática Alvo* (10 últimas skills), *Rebobinar Unidade* (3 últimas unidades), *Dossiê de Fontes* (`PS-01`..`PS-09`) e *Glossário Ativo*. | Sem download de áudios proprietários de terceiros (`LAC-008`, `LAC-017`). |

### 2.2 Arquitetura Extensível de Currículo para Toda a História da Educação Básica

Para cumprir a exigência de escalabilidade a **toda a História da Educação Básica (`EF II 6º–9º` e `EM 1ª–3ª`)**, o currículo no pacote compartilhado `@ape-acu/shared` é orientado a dados declarativos com taxonomia em **4 níveis curriculares + 3 níveis de execução**:

1. **Etapa Escolar (`stageId`):** `EF2_6`, `EF2_7`, `EF2_8`, `EF2_9`, `EM_1_3`.
2. **Eixo Temático (`axisId`):** `HISTORIA_BRASIL`, `HISTORIA_GERAL`, `HISTORIA_AMERICA_AFRICA`, `HISTORIA_REGIONAL`.
3. **Curso (`courseId`):** unidade matriculável pelo estudante (ex.: `ceara-em-piloto`, `brasil-ef2-8ano`, `geral-ef2-6ano`).
4. **Habilidades BNCC (`bnccCodes[]`):** vinculadas a cada nó e exercício (`EF06HI02`..`EF09HI36`, `EM13CHS101`..`EM13CHS606`).
5. **Execução na Trilha:** `Section` (`INTRO`, `EXPLORER`, `CONSOLIDATION`, `DAILY_REFRESH`) -> `Unit` -> `PathNode` -> `Challenge`.

**Regras de escalabilidade sem mudança de código:**
- Novos cursos são registrados apenas adicionando um manifesto JSON validado por esquema em `packages/shared/src/data/courses/<courseId>.json` e executando `scripts/seed.ts`.
- Cada exercício declara `minStage` (`EF2` ou `EM`) e `controversyDepth` (`introductory` ou `critical`), resolvendo a questão `OQ-02`: no modo `EF II`, exercícios de nível introdutório trazem glossário inline e foco nos conceitos-base; no modo `EM`, habilitam confrontos historiográficos completos (`CL-019`, `CL-022`, `CL-026`, `CL-027`).
- Fontes históricas do século XVII–XX exibem o **excerto original verificado** ao lado de um **glossário ortográfico clicável** (resolvendo `OQ-01`), e exibem selo visível de **`ABSTRACT-ONLY`** ou **`SINGLE-SOURCE`** quando aplicável (resolvendo `OQ-04`).

### 2.3 Curso Piloto Autoral: **História do Ceará** (`ceara-em-piloto`)

O curso piloto organiza-se em **3 Unidades** alinhadas integralmente a `CL-001`..`CL-030`, às `9` referências de fontes primárias (`PS-01`..`PS-09`) e aos `37` códigos BNCC catalogados em `docs/glossario-historia-ceara.json`:

| Unidade | Título e Arco Temporal | Tópicos e Nós da Trilha | Claims (`CL-*`), Fontes (`PS-*`) e Habilidades BNCC |
|---|---|---|---|
| **Unidade 1** | **Povos Indígenas, Ocupação Colonial e o "Ceará Grande"** (séc. XVI–XVIII + ponte 1863–XXI) | 1.1 Povos originários e crítica ao rótulo "Tapuia" (`skill`)<br>1.2 *Diário de Matias Beck* (20/03–03/04/1649) e Fortes (`primary_source_reading`)<br>1.3 Guerra dos Bárbaros (1650–1720) e crítica à "Confederação dos Cariris" (`historiography_debate`)<br>1.4 Charqueadas (Aracati, Sobral, Icó), secas de 1777–1778 / 1790–1793, escravidão colonial, Relatório de 1863 e etnogênese (`skill` + `chest` + `unit_review` + `unit_test`) | `CL-001`..`CL-010`<br>`PS-01`, `PS-02` (`ABSTRACT-ONLY`)<br>`EM13CHS101`, `102`, `104`, `105`, `201`, `203`, `204`, `304`, `401`, `601`; `EF06HI08`, `EF07HI09`..`13`, `EF08HI21`, `EF09HI36` |
| **Unidade 2** | **Conflitos do Século XIX, Secas e Abolição no Ceará** (1824–1884) | 2.1 Confederação do Equador (26/08/1824), Bárbara de Alencar, Tristão Gonçalves (31/10/1824) e Padre Mororó (30/04/1825) (`skill` + `primary_source_reading`)<br>2.2 Grande Seca de 1877–1879, "Dia dos Mil Mortos" (12/1878) e *História da Secca* de Rodolfo Teófilo (`primary_source_reading`)<br>2.3 Sociedade Cearense Libertadora (08/12/1880; "Sala de Aço" 30/01/1881), Dragão do Mar (30/08/1881), Acarape/Redenção (01/01/1883) e 25/03/1884 (`skill` + `primary_source_reading`)<br>2.4 Controvérsia: Mito da "ausência de escravidão" e limites da "Terra da Luz" (`historiography_debate` + `chest` + `unit_review` + `unit_test`) | `CL-011`..`CL-020`<br>`PS-03`, `PS-04`, `PS-05`, `PS-06`<br>`EM13CHS101`, `102`, `201`, `304`, `401`, `503`, `601`, `603`, `605`; `EF08HI15`, `16`, `19`, `20`, `27` |
| **Unidade 3** | **República, Movimentos Sociais, Memória e Divulgação Científica** (séc. XX–XXI) | 3.1 Pacto dos Coronéis (04/10/1911) e Sedição de Juazeiro (1913–1914) (`skill` + `historiography_debate`)<br>3.2 Campos de Concentração das Secas (1915 Alagadiço; 1932 Patu, Buriti, Cariús, Ipu, Quixeramobim, Fortaleza) (`primary_source_reading`)<br>3.3 Caldeirão de Santa Cruz do Deserto (1926–1937): Beato José Lourenço, invasão (11/09/1936), massacre aéreo (05/1937) e História Oral vs. arquivos policiais (`historiography_debate` + `primary_source_reading`)<br>3.4 Patrimônio, museus públicos, Geopark Araripe / *Ubirajara jubatus* e convivência com o semiárido (`skill` + `chest` + `unit_review` + `unit_test`) | `CL-021`..`CL-030`<br>`PS-07` (`ABSTRACT-ONLY`), `PS-08`, `PS-09` (`ABSTRACT-ONLY`)<br>`EM13CHS103`, `104`, `106`, `201`, `501`, `503`, `602`, `603`, `606`; `EF06HI02`, `EF09HI01`, `05`, `06`, `23`, `26` |

### 2.4 Os 8 Tipos Autorais de Exercício

| # | Código do Tipo (`challengeType`) | Objetivo Pedagógico Principal | Mecânica de Interação e Correção Local | Exemplo Concreto do Curso Piloto (`CL-*`) |
|---|---|---|---|---|
| 1 | `MULTIPLE_CHOICE_CONCEPT` | Domínio BNCC e síntese conceitual | Enunciado + 4 alternativas (1 correta + 3 distratores historiograficamente plausíveis); comparação exata por `optionId`. | Identificar por que a economia das charqueadas em Aracati, Sobral e Icó integrava o Ceará ao circuito atlântico e entrou em colapso após 1777–1778 e 1790–1793 (`CL-006`, `CL-007`). |
| 2 | `PRIMARY_SOURCE_ANALYSIS` | Leitura crítica de fontes primárias (`PS-01`..`PS-09`) | Exibe cartão documental (autor, data `dd/mm/aaaa`, excerto fiel ou nota `ABSTRACT-ONLY`, glossário de termos de época) + questão sobre intencionalidade, destinatário ou silêncio documental. | Analisar o trecho do *Diário de Matias Beck* (`03/04/1649`, `PS-01`) identificando a dupla missão da WIC e o papel diplomático de Francisco Cayaba e João Gonçalves (`CL-002`); ou analisar o vocabulário higienista em *O Povo* (`16/03/1932`, `PS-08`) e no Relatório da Interventoria (`CL-023`, `CL-024`). |
| 3 | `CHRONOLOGY_ORDER` | Temporalidade histórica, rupturas e permanências | Lista embaralhada de 4 a 5 marcos com datas `dd/mm/aaaa` ou períodos; estudante ordena por toque (cima/baixo/seleção sequencial); valida sequência exata de IDs. | Ordenar os marcos do abolicionismo cearense: fundação da Sociedade Cearense Libertadora (`08/12/1880`) -> "Sala de Aço" (`30/01/1881`) -> greve dos jangadeiros (`30/08/1881`) -> Acarape/Redenção (`01/01/1883`) -> abolição provincial (`25/03/1884`) (`CL-016`..`CL-018`). |
| 4 | `TERM_MATCH` | Vocabulário histórico e precisão conceitual | Grade de 4 ou 5 pares (`termo/sujeito/instituição` <-> `definição/marco`); validação par a par com destaque visual e registro de tentativas erradas. | Associar `Tapuia`, `Sesmaria`, `Etnogênese`, `Retirantes` e `Convivência com o Semiárido` às suas definições oficiais de `glossario-historia-ceara.json` (`CL-001`, `CL-004`, `CL-010`, `CL-014`, `CL-030`). |
| 5 | `CONCEPT_GAP_FILL` | Precisão terminológica e interpretação contextual | Texto analítico ou trecho documental com 1 a 3 lacunas selecionáveis por banco de fichas (ou entrada textual com normalização de acentos e tolerância tipográfica local `<= 1` edição para termos longos). | Completar a leitura da ata da "Sala de Aço" (`30/01/1881`, `PS-05`) e do ofício de Manuel Sátiro Dias (`05/1884`, `PS-06`), diferenciando ação direta abolicionista da retórica oficial de "ordem pública" (`CL-016`, `CL-018`). |
| 6 | `ANACHRONISM_DETECTOR` | Consciência histórica e combate a mitos | Apresenta uma tese distorcida ou anacrônica; estudante identifica o segmento problemático (mito/anacronismo) e escolhe a refutação historiográfica correta. | Detectar o mito de que "o Relatório Provincial de 1863 prova que não havia mais indígenas no Ceará" e selecionar a explicação sobre extinção de aldeamentos e etnogênese (`CL-009`, `CL-010`), ou refutar a tese de "ausência de escravidão no Ceará" (`CL-019`). |
| 7 | `HISTORIOGRAPHY_COMPARE` | Confronto de interpretações e multiperspectividade | Exibe duas colunas/cartões de autores ou fontes em disputa; estudante associa argumentos, fontes usadas e conceitos a cada vertente. | Confrontar **Raimundo Girão** (*Terra da Luz*) vs. **Pedro Alberto Silva** (inventários/cartórios) e **Eurípedes Funes** (História Social) sobre `CL-019`; ou comparar inquéritos policiais (`CL-026`) com **História Oral** no Caldeirão (`CL-027`); ou cronistas rabelistas vs. **Ralph Della Cava** na Sedição de Juazeiro (`CL-022`). |
| 8 | `EVIDENCE_WRITTEN_RESPONSE` | Argumentação histórica apoiada em evidências | Prompt guiado + banco de evidências citadas; estudante redige resposta curta (ou monta argumento em blocos estruturados no modo acessível). Corretor determinístico local verifica presença de eixos conceituais obrigatórios (`requiredConcepts`, normalização sem acento/caixa) e entrega comentário detalhado da **Jandaia**. | Argumentar por que os **Campos de Concentração de 1932** (`Patu`, `Buriti`, `Cariús`) não foram meros "abrigos neutros", citando o discurso higienista da Interventoria e os impactos sociais (`CL-023`, `CL-024`, `CL-028`); ou explicar a importância do **Geopark Araripe** na repatriação fóssil (`CL-029`). |

> **Diretriz para temas sensíveis (`OQ-03`):** Exercícios sobre a epidemia de varíola de 1878 (`CL-014`), campos de concentração de 1915/1932 (`CL-023`) e massacre aéreo do Caldeirão em 05/1937 (`CL-026`) usam linguagem documental sóbria, sem descrições mórbidas nem sensacionalismo, enfatizando análise de fontes, direitos humanos (`EM13CHS503`, `EF09HI26`) e preservação da memória.

---

## 3. Matriz de Mímese e Adaptação + Gaps Técnicos

### 3.1 Matriz `Manter` / `Adaptar` / `Criar`

| Aspecto / Padrão de Referência | Origem (Fases 1–3) | Decisão | Especificação no Simulacro **Ape-Açu** + Vínculo Pedagógico (`CL-*`) |
|---|---|---|---|
| **Hierarquia 6 camadas (`Curso -> Seção -> Unidade -> Nível -> Sessão -> Exercício`)** | `01` §2.2; `02` Eixo 1 (`PRM-001`..`004`) | **Manter** | Preserva o modelo estrutural determinístico de trilha e desbloqueio sequencial (`locked` -> `active` -> `passed` -> `legendary`), estendido para etapas `EF II` e `EM`. |
| **Guarda de nós bloqueados e níveis `unit_test` / `legendary` / `chest`** | `01` §3 #3; `02` Eixo 1 | **Adaptar** | Substitui nós `duo_radio` e `math_tutor` por `primary_source_reading` (`PS-01`..`PS-09`) e `historiography_debate` (`CL-004`, `CL-019`, `CL-022`, `CL-026`), mantendo baús, testes de salto e modo Lendário. |
| **64+10 tipos de exercício centrados em tradução/áudio/xadrez/matemática** | `01` §3 #4; `02` Eixo 2 (`PRM-005`..`007`) | **Criar** | Substitui inteiramente por **8 tipos de exercício de História** com correção local determinística, glossário de época (`OQ-01`) e detector de anacronismo/controvérsia (`OQ-06`). |
| **Motor de lição: `sessionHearts`, `userHearts`, reciclagem na subseção (`0.6`) e `maxInLessonStreak`** | `02` Eixo 2 (`PRM-011`..`017`) | **Adaptar** | Mantém reciclagem de erro com `indicatorType = "PAST_MISTAKE"` ao fim da subseção, `heartsLeft` (`5`/`4`/`3` em testes), `maxHearts = 5`, regen `18000s`, e substitui `TK(..., 0.6)` de tradução por simplificação de distratores/dica documental mantendo fidelidade histórica. |
| **Correção textual client-side com normalização e categorias de desvio** | `02` Eixo 2 (`PRM-020`); `LAC-011`, `LAC-014` | **Criar** | Implementa normalizador determinístico em `@ape-acu/shared` (NFD sem diacríticos, distância de Levenshtein configurável, detecção de datas `dd/mm/aaaa` e verificador de conceitos obrigatórios para `EVIDENCE_WRITTEN_RESPONSE`). |
| **Fórmulas de XP (`base + ceil(5 * maxStreak / len)` e Boost `2x`)** | `02` Eixo 3 (`PRM-021`..`031`) | **Manter** | Mantém exatamente a fórmula de bônus de combo (teto `5` XP), tabela base (`10`/`20`/`40`/`5`) e boosts de `15` min (`900000` ms) e `30` min (`1800000` ms) com multiplicador `2x`. |
| **Ofensiva (Streak) por `timezoneOffset`, janelas `86400s` e prioridade de Freezes** | `02` Eixo 3 (`PRM-032`..`037`) | **Manter** | Preserva cálculo exato no fuso do usuário, presets `10`/`20`/`30`/`50` XP e ordem de consumo `society_streak_freeze` antes de `streak_freeze` (somente comprados antes do último dia ativo). |
| **Repetição espaçada & `mistakeHistory` (TTL 28 dias)** | `02` Eixo 4 (`PRM-044`..`049`); `LAC-018` | **Adaptar + Criar** | Mantém `mistakeHistory` com TTL `28` dias (`2419200` s), `EasierLessonNudge` (`>=5` questões, `<=50%`), limite `10`/`30` na Oficina de Prática e **cria** agendador SM-2 simplificado transparente no SQLite para revisão espaçada de `CL-001`..`CL-030` (substituindo modelos ocultos server-side). |
| **Persistência offline, prefetch de `8` níveis, fila `submittableRequests` e `Idempotency-Key`** | `01` §3 #12; `02` Eixo 5 (`PRM-050`..`055`); `LAC-017` | **Adaptar** | Adota Expo SQLite (mobile) + IndexedDB (Web) com prefetch até `8` níveis à frente, fila local de mutações e `Idempotency-Key` com backoff `250 * 2**(k-1) * jitter` até `240000` ms; adiciona tabela `idempotency_records` no backend para evitar duplicação em reconexão tardia. |
| **Economia virtual, Loja, Assinaturas, Paywalls e House Ads** | `03` Eixos 1–4; `LAC-012`, `LAC-019`, `LAC-020` | **Adaptar** | Renomeia moeda para **Sementes (`SMT`)** e planos para **Acervo** / **Acervo Família** / **Pesquisador** (`100%` fictícios, zero Stripe/Play Billing); preserva preços de referência (`350`/`450`/`200`/`20`), cooldowns de house ads simulados (`48h`, `min(showCount,7)d`, `5d`, marcos `7`/`%50`), `earnback` de vidas e reparo de ofensiva (`3..6` sessões). |
| **Ligas (10 tiers), Missões (3 slots + mensal + dupla) e Social** | `01` §3 #6–#8; `02` Eixo 3 (`PRM-038`..`043`); `LAC-013`, `LAC-016` | **Adaptar** | Implementa **10 ligas** com nomes originais, coortes de `30` lugares (`1` usuário + `29` bots determinísticos), `13` conquistas com `tierCounts` definidos e amigos/missões em dupla simulados por bots locais. |
| **Experimentos (logados + SHA-256 deslogados), Feature Flags e Telemetria em lote** | `03` Eixos 5–6; `LAC-021` | **Manter** | Mantém `user.experiments` (cache `indefinitely`/`30s`/`1s`), bucketing SHA-256 para usuário anônimo, `config.featureFlags` e coletor local `POST /api/v1/telemetry/batch` com respeito a DNT e sem SDKs externos (`GTM`/`Adjust`/`FullStory` removidos). |
| **Rigor historiográfico (`ABSTRACT-ONLY`, `SINGLE-SOURCE`, BNCC, OQ-01..OQ-06)** | `01b` (tudo) e `glossario-historia-ceara.json` | **Criar** | Metadados pedagógicos nativos em cada nó/exercício (`claimIds`, `bnccCodes`, `sourceIds`, `evidenceStrength`, `abstractOnly`, `controversyNote`, `institutionCredit`) e resolução explícita de `OQ-01`..`OQ-06`. |

### 3.2 Tratamento dos Gaps Técnicos (`LAC-001`..`LAC-023` e Questões Abertas `OQ-01`..`OQ-06`)

- **`LAC-001`..`LAC-003`, `LAC-008`, `LAC-020` (APK Android e IAP nativo ausentes):** O simulacro não tenta emular recursos proprietários mobile não observados (Play Billing, FCM nativo, Voice Call); utiliza Expo Web + React Native com checkout 100% simulado e notificações locais.
- **`LAC-005`..`LAC-007`, `LAC-011`..`LAC-016`, `LAC-019`, `LAC-021`..`LAC-023` (contratos server-side, catálogo, preços, ligas, conquistas e paywalls ocultos):** Todos os payloads, preços em Sementes (`SMT`), `tierCounts` das 13 conquistas, regras de liga (`cohortSize=30`, `numPromoted`, `numDemoted`) e flags estão explicitamente definidos neste documento como **Decisões de Design** auditáveis nas Seções 5 e 7.
- **`LAC-010`, `LAC-018` (algoritmo server-side de nivelamento e repetição espaçada):** Substituídos por um motor transparente baseado em taxa de acerto por unidade (`PLACEMENT`) e revisão espaçada SM-2 simplificada + `mistakeHistory` (TTL 28 dias).
- **`LAC-024` (nova lacuna registrada em `docs/lacunas.md`):** Resolução operacional das questões `OQ-01`..`OQ-06` (exibição dupla de grafia histórica com glossário; filtro `EF II` vs. `EM`; tratamento ético não sensacionalista de eventos traumáticos; selos `ABSTRACT-ONLY`/`SINGLE-SOURCE` visíveis sem citação inventada).
- **`LAC-025` (nova lacuna registrada em `docs/lacunas.md`):** Paridade de persistência offline no cliente Expo entre plataforma nativa (`expo-sqlite`) e plataforma Web (`IndexedDB` + fallback `memoryStorage`), unificadas atrás de uma interface `LocalStorageAdapter`.

---

## 4. Blueprint Completo do Monorepo

### 4.1 Árvore de Diretórios e Propósito de Cada Arquivo

```text
ape-açu/
├── package.json                                  # Workspaces npm (packages/*, apps/*) e scripts raiz de lint, typecheck, seed e testes
├── tsconfig.base.json                            # Configuração base TypeScript estrita compartilhada entre API, cliente e shared
├── docs/                                         # Documentação das Fases 0–4 (00-ambiente, 01, 01b, 02, 03, 04-spec, glossario, lacunas)
├── scripts/
│   ├── seed.ts                                   # Popula o SQLite local com o curso piloto de História do Ceará, bots, loja e flags
│   ├── validate-curriculum.ts                    # Valida integridade referencial de CL-001..CL-030, BNCC, datas dd/mm/aaaa e PS-01..PS-09
│   └── reset-db.ts                               # Recria o banco SQLite local do zero para testes determinísticos e desenvolvimento
├── packages/
│   └── shared/
│       ├── package.json                          # Manifesto do pacote compartilhado @ape-acu/shared
│       ├── tsconfig.json                         # Config TypeScript do pacote @ape-acu/shared
│       └── src/
│           ├── index.ts                          # Reexporta tipos, fórmulas, corretor, máquina de estados e catálogo curricular
│           ├── types/
│           │   ├── curriculum.ts                 # Interfaces Stage, Axis, Course, PathSection, Unit, PathNode, ClaimRef e PrimarySourceRef
│           │   ├── lesson.ts                     # Tipos discriminados dos 8 exercícios, estados da sessão e payloads de resposta
│           │   ├── user.ts                       # Modelos User, StreakData, XpSummary, HeartsState, InventoryItem e EntitlementState
│           │   ├── social.ts                     # Modelos LeaderboardCohort, LeagueMemberBot, Quest, Achievement e SocialFeedItem
│           │   └── api.ts                        # Contratos tipados Request/Response dos 32 endpoints HTTP e fila offline sync
│           ├── formulas/
│           │   ├── xp.ts                         # Cálculo puro de baseXp, bonusXp (ceil 5*streak/len) e multiplicador 2x
│           │   ├── streak.ts                     # Cálculo de virada diária por timezoneOffset (86400s), consumo de freezes e earnback
│           │   ├── economy.ts                    # Tabela de preços SMT, regeneração 18000s, elegibilidade de anúncios simulados e planos
│           │   └── leagues.ts                    # Regras dos 10 tiers, promoção/rebaixamento, Torneio Diamante e geração determinística de bots
│           ├── engine/
│           │   ├── grading.ts                    # Corretor determinístico local dos 8 tipos de exercício e normalizador textual pt-BR
│           │   ├── lesson-state.ts               # Máquina de estados pura da lição (corações, combo, reciclagem 0.6, EasierLessonNudge)
│           │   └── spaced-repetition.ts          # Agendador SM-2 simplificado e filtro TTL 28 dias do banco de erros
│           └── data/
│               ├── courses/
│               │   └── ceara-em-piloto.json      # Curso piloto completo em 3 Unidades (CL-001..CL-030, PS-01..PS-09, 8 tipos)
│               ├── taxonomy.json                 # Árvore extensível EF II (6º–9º) e EM (1ª–3ª) com códigos BNCC oficiais
│               ├── achievements.json             # Definição das 13 conquistas autorais e respectivos tierCounts
│               ├── bots.json                     # Perfis determinísticos dos 29 bots de liga e bots amigos sociais
│               └── shop-catalog.json             # Catálogo oficial da loja em Sementes (SMT) e pacotes de assinatura fictícia
├── apps/
│   ├── api/
│   │   ├── package.json                          # Dependências e scripts da API mock Node 24
│   │   ├── tsconfig.json                         # Config TypeScript do backend mock
│   │   └── src/
│   │       ├── server.ts                         # Ponto de entrada HTTP (node:http), CORS local, tratamento de erros e graceful shutdown
│   │       ├── router.ts                         # Roteador tipado dos 32 endpoints REST + middleware de auth mock e Idempotency-Key
│   │       ├── db/
│   │       │   ├── client.ts                     # Wrapper sobre node:sqlite (DatabaseSync), PRAGMA foreign_keys e WAL
│   │       │   ├── schema.sql                    # DDL completo das 22 tabelas SQLite e índices
│   │       │   └── seed.ts                       # Serviço idempotente de carga inicial de currículo, usuário demo, bots e flags
│   │       ├── services/
│   │       │   ├── auth-service.ts               # Criação de trial user, registro/login local e emissão/validação de sessão mock
│   │       │   ├── path-service.ts               # Leitura da trilha, cálculo de desbloqueio de nós, prefetch e adaptação EF II/EM
│   │       │   ├── session-service.ts            # Criação e finalização atômica de sessões (LESSON, PLACEMENT, UNIT_TEST, PRACTICE_HUB)
│   │       │   ├── streak-xp-service.ts          # Persistência de xp_summaries, recálculo de streak, freezes e reparo de ofensiva
│   │       │   ├── economy-service.ts            # Loja SMT, corações/regeneração 18000s, presentes e checkout fictício de planos
│   │       │   ├── progression-service.ts        # Atualização transacional de 13 conquistas, missões (diária/mensal/dupla) e ligas
│   │       │   ├── social-service.ts             # Feed social, kudos, seguir bots, Friends Streak e avanço determinístico dos bots
│   │       │   ├── config-telemetry-service.ts   # Flags, experimentos (SHA-256/overrides), notificações in-app e ingestão de telemetria
│   │       │   └── sync-service.ts               # Processamento ordenado da fila offline com Idempotency-Key por operação
│   │       └── routes/
│   │           ├── auth-routes.ts                # Handlers HTTP de autenticação local (/auth/*) e perfil (/users/me*)
│   │           ├── learning-routes.ts            # Handlers de cursos, trilha, sessões, erros e glossário
│   │           ├── economy-routes.ts             # Handlers de loja, corações e assinatura fictícia
│   │           ├── engagement-routes.ts          # Handlers de missões, ligas, social e notificações
│   │           └── system-routes.ts              # Handlers de health, config, experimentos, telemetria e sync batch
│   └── mobile/
│       ├── package.json                          # Dependências Expo (React Native + Web), Expo Router e scripts
│       ├── app.json                              # Configuração Expo (nome Ape-Açu, esquema de rota e ícones locais)
│       ├── tsconfig.json                         # Config TypeScript do cliente Expo
│       ├── app/                                  # 16 telas/rotas gerenciadas pelo Expo Router
│       │   ├── _layout.tsx                       # Layout raiz com provider de estado, tema, banner offline e guarda de sessão
│       │   ├── index.tsx                         # Rota inicial: decide redirecionamento entre /onboarding e /learn
│       │   ├── onboarding.tsx                    # Fluxo de boas-vindas, seleção de etapa BNCC, meta diária e escolha de trilha
│       │   ├── auth.tsx                          # Login/cadastro local e vínculo opcional de conta experimental
│       │   ├── (tabs)/
│       │   │   ├── _layout.tsx                   # Navegação principal por abas (Trilha, Oficina, Ligas, Missões, Perfil)
│       │   │   ├── learn.tsx                     # Trilha interativa de lições com barra de status, baús e banners simulados
│       │   │   ├── practice-hub.tsx              # Oficina de Prática (Erros, Alvo, Rebobinar, Dossiê de Fontes e Glossário Ativo)
│       │   │   ├── leaderboard.tsx               # Ranking semanal da liga atual com 29 bots e reações
│       │   │   ├── quests.tsx                    # Missões diárias, mensal e semanal em dupla com bot
│       │   │   └── profile.tsx                   # Perfil do estudante, 13 conquistas, competências BNCC e resumo semanal
│       │   ├── sections.tsx                      # Mapa de seções do curso e árvore extensível EF II / EM
│       │   ├── lesson/[sessionId].tsx            # Executor da lição com os 8 tipos de exercício, corações, combo e resumo final
│       │   ├── placement.tsx                     # Teste de nivelamento com nudge adaptativo
│       │   ├── glossary.tsx                      # Dossiê interativo (CL-001..CL-030, PS-01..PS-09, datas dd/mm/aaaa e controvérsias)
│       │   ├── social.tsx                        # Amigos bots, feed de atividades, kudos e Friends Streak
│       │   ├── shop.tsx                          # Loja em Sementes (SMT), recargas de corações, freezes e boosts
│       │   ├── plans.tsx                         # Comparativo fictício de planos (Acervo, Família, Pesquisador) e checkout simulado
│       │   └── settings.tsx                      # Preferências (fuso, tema escuro, modo escola, lembretes, offline simulado, flags)
│       └── src/
│           ├── components/
│           │   ├── MascotJandaia.tsx             # Ilustração vetorial SVG da Jandaia com 4 expressões e balões de dica histórica
│           │   ├── TopStatusBar.tsx              # Barra persistente de Ofensiva, Sementes (SMT), Corações e badge de plano
│           │   ├── PathTree.tsx                  # Renderizador visual da trilha (unidades, nós, estados locked/active/passed/legendary)
│           │   ├── exercises/                    # 8 componentes especializados (um para cada ChallengeType autoral)
│           │   │   ├── MultipleChoiceView.tsx    # Renderizador de MULTIPLE_CHOICE_CONCEPT
│           │   │   ├── PrimarySourceView.tsx     # Renderizador de PRIMARY_SOURCE_ANALYSIS com selos ABSTRACT-ONLY/SINGLE-SOURCE
│           │   │   ├── ChronologyOrderView.tsx   # Renderizador de CHRONOLOGY_ORDER (datas dd/mm/aaaa)
│           │   │   ├── TermMatchView.tsx         # Renderizador de TERM_MATCH (pares termo <-> definição)
│           │   │   ├── ConceptGapFillView.tsx    # Renderizador de CONCEPT_GAP_FILL (lacunas com fichas/texto)
│           │   │   ├── AnachronismView.tsx       # Renderizador de ANACHRONISM_DETECTOR
│           │   │   ├── HistoriographyView.tsx    # Renderizador de HISTORIOGRAPHY_COMPARE (vertentes em confronto)
│           │   │   └── WrittenEvidenceView.tsx   # Renderizador de EVIDENCE_WRITTEN_RESPONSE
│           │   └── modals/
│           │       ├── EmptyHeartsModal.tsx      # Paywall/recuperação quando corações = 0 (SMT, Earnback ou Acervo)
│           │       ├── SimulatedAdBanner.tsx     # Banner e House Ads simulados com respeito a cooldowns e hasPlus
│           │       └── SourceExplainModal.tsx    # Modal "Por que a fonte diz isso?" (tier Pesquisador / explicação contextual)
│           ├── state/
│           │   └── app-store.tsx                 # Store React/Context com estado do usuário, trilha, sessão ativa e sincronização
│           ├── storage/
│           │   ├── adapter.ts                    # Interface unificada de persistência offline e fila de mutações
│           │   ├── adapter.native.ts             # Implementação offline usando expo-sqlite no Android/iOS
│           │   └── adapter.web.ts                # Implementação offline usando IndexedDB (v1) + localStorage/memoryStorage no Web
│           └── services/
│               ├── api-client.ts                 # Cliente HTTP com retry exponencial com jitter (250ms..240000ms) e Idempotency-Key
│               ├── sync-manager.ts               # Prefetch de até 8 níveis à frente e drenagem da fila offline ao reconectar
│               └── telemetry.ts                  # Buffer local de eventos com batch e respeito a DNT
└── tests/
    ├── shared/
    │   ├── formulas.test.ts                      # Testes unitários das fórmulas de XP, streak, freezes, ligas e economia
    │   ├── grading-and-state.test.ts             # Testes do corretor dos 8 exercícios e da máquina de estados da lição
    │   └── curriculum-integrity.test.ts          # Valida 100% dos CL-001..CL-030, PS-01..PS-09 e datas no curso piloto
    └── api/
        ├── contract-and-idempotency.test.ts      # Testa os 32 endpoints, Idempotency-Key e persistência SQLite
        └── offline-sync-and-bots.test.ts         # Testa fila offline, coortes de 29 bots, missões e conquistas
```

### 4.2 Contagem Explícita de Contratos Planejados

| Artefato Arquitetural | Quantidade Planejada | Referência na Especificação |
|---|---|---|
| **Tabelas SQLite (`apps/api`)** | **22 tabelas** | Seção 5.1 (`schema.sql`) |
| **Endpoints HTTP (`apps/api`)** | **32 endpoints** | Seção 5.2 (API Mock `/api/v1/*`) |
| **Telas / Rotas (`apps/mobile`)** | **16 telas/rotas** | Seção 4.1 (`apps/mobile/app/**`) |
| **Tipos de Exercício (`@ape-acu/shared`)** | **8 tipos autorais** | Seção 2.4 (`CL-001`..`CL-030`) |

---

## 5. Modelo de Dados (Schema SQLite Completo) e Contratos da API Mock

### 5.1 Schema SQLite Completo (`22` Tabelas)

Projetado para execução nativa em Node.js `v24.23.0` com `node:sqlite` (`DatabaseSync`), chaves estrangeiras habilitadas (`PRAGMA foreign_keys = ON`) e modo WAL (`PRAGMA journal_mode = WAL`).

```sql
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

-- 1. Usuários (inclui trial users e estudantes autenticados localmente)
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE,
  display_name TEXT NOT NULL,
  email TEXT UNIQUE,
  password_hash TEXT,
  is_trial_user INTEGER NOT NULL DEFAULT 1,
  stage_preference TEXT NOT NULL DEFAULT 'EM_1_3' CHECK (stage_preference IN ('EF2_6','EF2_7','EF2_8','EF2_9','EM_1_3')),
  current_course_id TEXT NOT NULL DEFAULT 'ceara-em-piloto',
  acquisition_reason TEXT,
  avatar_preset TEXT NOT NULL DEFAULT 'jandaia-carnauba',
  total_xp INTEGER NOT NULL DEFAULT 0,
  xp_goal INTEGER NOT NULL DEFAULT 20 CHECK (xp_goal IN (10,20,30,50)),
  current_streak INTEGER NOT NULL DEFAULT 0,
  longest_streak INTEGER NOT NULL DEFAULT 0,
  previous_streak INTEGER NOT NULL DEFAULT 0,
  last_valid_streak_date TEXT,
  gems_smt INTEGER NOT NULL DEFAULT 100,
  hearts INTEGER NOT NULL DEFAULT 5,
  max_hearts INTEGER NOT NULL DEFAULT 5,
  seconds_per_heart_segment INTEGER NOT NULL DEFAULT 18000,
  next_heart_refill_at TEXT,
  unlimited_hearts_shield_off INTEGER NOT NULL DEFAULT 0,
  subscription_tier TEXT NOT NULL DEFAULT 'free' CHECK (subscription_tier IN ('free','acervo','acervo_family','pesquisador','immersive_trial','schools')),
  subscription_expires_at TEXT,
  schools_mode INTEGER NOT NULL DEFAULT 0,
  age_restricted INTEGER NOT NULL DEFAULT 0,
  ads_personalized_opt_out INTEGER NOT NULL DEFAULT 0,
  timezone_offset TEXT NOT NULL DEFAULT '-300',
  session_count INTEGER NOT NULL DEFAULT 0,
  notifications_enabled INTEGER NOT NULL DEFAULT 1,
  sound_effects_enabled INTEGER NOT NULL DEFAULT 1,
  dark_mode INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

-- 2. Sessões de autenticação local
CREATE TABLE auth_sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf_token TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- 3. Catálogo extensível de cursos (EF II e EM)
CREATE TABLE curriculum_courses (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  stage_id TEXT NOT NULL,
  axis_id TEXT NOT NULL,
  is_pilot INTEGER NOT NULL DEFAULT 0,
  metadata_json TEXT NOT NULL
);

-- 4. Nós da trilha (Seção -> Unidade -> Nível/Nó)
CREATE TABLE curriculum_nodes (
  id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL REFERENCES curriculum_courses(id) ON DELETE CASCADE,
  section_code TEXT NOT NULL,
  section_order INTEGER NOT NULL,
  unit_index INTEGER NOT NULL,
  unit_title TEXT NOT NULL,
  level_index INTEGER NOT NULL,
  node_type TEXT NOT NULL CHECK (node_type IN ('skill','primary_source_reading','historiography_debate','chest','unit_review','unit_test')),
  title TEXT NOT NULL,
  total_sessions INTEGER NOT NULL DEFAULT 3,
  bncc_codes_json TEXT NOT NULL,
  claim_ids_json TEXT NOT NULL,
  source_ids_json TEXT NOT NULL,
  fixed_xp_award INTEGER,
  chest_smt_reward INTEGER DEFAULT 0
);

-- 5. Progresso do estudante por nó da trilha
CREATE TABLE user_node_progress (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  node_id TEXT NOT NULL REFERENCES curriculum_nodes(id) ON DELETE CASCADE,
  state TEXT NOT NULL CHECK (state IN ('locked','active','passed','legendary','unit_test')),
  finished_sessions INTEGER NOT NULL DEFAULT 0,
  crowns INTEGER NOT NULL DEFAULT 0,
  strength REAL NOT NULL DEFAULT 0.0,
  last_practiced_at TEXT,
  PRIMARY KEY (user_id, node_id)
);

-- 6. Banco de exercícios (8 tipos autorais vinculados a CL-xxx e BNCC)
CREATE TABLE challenges_bank (
  id TEXT PRIMARY KEY,
  node_id TEXT NOT NULL REFERENCES curriculum_nodes(id) ON DELETE CASCADE,
  challenge_type TEXT NOT NULL CHECK (challenge_type IN (
    'MULTIPLE_CHOICE_CONCEPT','PRIMARY_SOURCE_ANALYSIS','CHRONOLOGY_ORDER',
    'TERM_MATCH','CONCEPT_GAP_FILL','ANACHRONISM_DETECTOR',
    'HISTORIOGRAPHY_COMPARE','EVIDENCE_WRITTEN_RESPONSE'
  )),
  min_stage TEXT NOT NULL DEFAULT 'EF2' CHECK (min_stage IN ('EF2','EM')),
  controversy_depth TEXT NOT NULL DEFAULT 'introductory' CHECK (controversy_depth IN ('introductory','critical')),
  bncc_code TEXT NOT NULL,
  claim_id TEXT NOT NULL,
  source_id TEXT,
  abstract_only INTEGER NOT NULL DEFAULT 0,
  single_source INTEGER NOT NULL DEFAULT 0,
  prompt TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  explanation_json TEXT NOT NULL
);

-- 7. Sessões de lição / nivelamento / prática
CREATE TABLE lesson_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  course_id TEXT NOT NULL REFERENCES curriculum_courses(id) ON DELETE CASCADE,
  node_id TEXT REFERENCES curriculum_nodes(id) ON DELETE SET NULL,
  session_type TEXT NOT NULL CHECK (session_type IN (
    'LESSON','PLACEMENT','UNIT_REVIEW','UNIT_TEST','LEGENDARY',
    'MISTAKES_REVIEW','TARGET_PRACTICE','UNIT_REWIND',
    'PRIMARY_SOURCE_PRACTICE','GLOSSARY_MATCH','EARNBACK'
  )),
  hearts_type TEXT NOT NULL CHECK (hearts_type IN ('sessionHearts','userHearts','unlimitedHearts')),
  hearts_left INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'started' CHECK (status IN ('started','completed','failed','aborted')),
  xp_promised INTEGER NOT NULL DEFAULT 10,
  xp_gain INTEGER NOT NULL DEFAULT 0,
  max_in_lesson_streak INTEGER NOT NULL DEFAULT 0,
  challenges_snapshot_json TEXT NOT NULL,
  results_json TEXT,
  started_at TEXT NOT NULL,
  completed_at TEXT
);

-- 8. Banco de erros e revisão espaçada SM-2 (TTL 28 dias = 2419200s)
CREATE TABLE user_mistakes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  challenge_id TEXT NOT NULL REFERENCES challenges_bank(id) ON DELETE CASCADE,
  node_id TEXT NOT NULL REFERENCES curriculum_nodes(id) ON DELETE CASCADE,
  wrong_count INTEGER NOT NULL DEFAULT 1,
  ease_factor REAL NOT NULL DEFAULT 2.5,
  interval_days INTEGER NOT NULL DEFAULT 1,
  next_review_at TEXT NOT NULL,
  resolved INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  UNIQUE (user_id, challenge_id)
);

-- 9. Resumos diários de XP e ofensiva (chave YYYY-MM-DD no fuso do usuário)
CREATE TABLE xp_summaries (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  summary_date TEXT NOT NULL,
  daily_goal_xp INTEGER NOT NULL,
  gained_xp INTEGER NOT NULL DEFAULT 0,
  num_sessions INTEGER NOT NULL DEFAULT 0,
  frozen INTEGER NOT NULL DEFAULT 0,
  repaired INTEGER NOT NULL DEFAULT 0,
  streak_extended INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, summary_date)
);

-- 10. Inventário de consumíveis do usuário
CREATE TABLE user_inventory (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  purchased_at TEXT NOT NULL,
  expires_at TEXT,
  metadata_json TEXT
);

-- 11. Transações da loja virtual em Sementes (SMT)
CREATE TABLE shop_transactions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  total_price_smt INTEGER NOT NULL,
  recipient_bot_id TEXT,
  created_at TEXT NOT NULL
);

-- 12. Assinaturas 100% fictícias (inclui Plano Família e cupons de teste)
CREATE TABLE mock_subscriptions (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tier TEXT NOT NULL CHECK (tier IN ('acervo','acervo_family','pesquisador','immersive_trial','schools')),
  billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('monthly','annual','trial_14d','trial_3d','prepaid')),
  status TEXT NOT NULL CHECK (status IN ('active','canceled','expired')),
  family_invite_token TEXT UNIQUE,
  secondary_members_json TEXT NOT NULL DEFAULT '[]',
  coupon_code TEXT,
  started_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

-- 13. Conquistas (13 conquistas por tiers)
CREATE TABLE user_achievements (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  achievement_id TEXT NOT NULL,
  current_tier INTEGER NOT NULL DEFAULT 0,
  progress_count INTEGER NOT NULL DEFAULT 0,
  tier_counts_json TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, achievement_id)
);

-- 14. Missões (3 diárias, mensal e dupla semanal com bot)
CREATE TABLE user_quests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  quest_scope TEXT NOT NULL CHECK (quest_scope IN ('daily_slot_1','daily_slot_2','daily_slot_3','monthly','friends_weekly')),
  metric_key TEXT NOT NULL,
  target_value INTEGER NOT NULL,
  current_value INTEGER NOT NULL DEFAULT 0,
  partner_bot_id TEXT,
  partner_value INTEGER NOT NULL DEFAULT 0,
  reward_smt INTEGER NOT NULL DEFAULT 0,
  reward_item_id TEXT,
  reward_claimed INTEGER NOT NULL DEFAULT 0,
  period_key TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

-- 15. Coortes semanais das 10 ligas
CREATE TABLE league_cohorts (
  id TEXT PRIMARY KEY,
  tier_index INTEGER NOT NULL CHECK (tier_index BETWEEN 0 AND 9),
  tournament_stage INTEGER NOT NULL DEFAULT 0 CHECK (tournament_stage BETWEEN 0 AND 3),
  week_key TEXT NOT NULL,
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'active' CHECK (state IN ('active','ended'))
);

-- 16. Participantes das ligas (1 estudante + 29 bots locais)
CREATE TABLE league_memberships (
  cohort_id TEXT NOT NULL REFERENCES league_cohorts(id) ON DELETE CASCADE,
  member_id TEXT NOT NULL,
  is_bot INTEGER NOT NULL DEFAULT 0,
  display_name TEXT NOT NULL,
  avatar_preset TEXT NOT NULL,
  score_xp INTEGER NOT NULL DEFAULT 0,
  daily_target_xp INTEGER NOT NULL DEFAULT 0,
  reaction_code TEXT,
  promoted INTEGER NOT NULL DEFAULT 0,
  demoted INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (cohort_id, member_id)
);

-- 17. Conexões sociais com bots locais (amigos e ofensiva compartilhada)
CREATE TABLE social_connections (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  bot_id TEXT NOT NULL,
  bot_name TEXT NOT NULL,
  bot_avatar TEXT NOT NULL,
  is_following INTEGER NOT NULL DEFAULT 1,
  friends_streak_days INTEGER NOT NULL DEFAULT 0,
  last_nudge_at TEXT,
  PRIMARY KEY (user_id, bot_id)
);

-- 18. Feed social e kudos
CREATE TABLE social_feed_events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_id TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  event_type TEXT NOT NULL,
  summary_text TEXT NOT NULL,
  kudos_count INTEGER NOT NULL DEFAULT 0,
  user_gave_kudos INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

-- 19. Notificações in-app e alertas persistentes
CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  action_route TEXT,
  acknowledged INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

-- 20. Feature flags e experimentos (logados e deslogados)
CREATE TABLE feature_flags_and_experiments (
  key TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('feature_flag','logged_experiment','client_experiment')),
  enabled INTEGER NOT NULL DEFAULT 1,
  rollout_ratio REAL NOT NULL DEFAULT 1.0,
  conditions_json TEXT NOT NULL,
  default_condition TEXT NOT NULL,
  cache_ttl_policy TEXT NOT NULL DEFAULT 'standard' CHECK (cache_ttl_policy IN ('indefinitely','standard','minimal'))
);

-- 21. Telemetria local em lote
CREATE TABLE telemetry_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT,
  client_id TEXT NOT NULL DEFAULT 'ape-acu-client',
  event_type TEXT NOT NULL,
  attributes_json TEXT NOT NULL,
  event_timestamp TEXT NOT NULL
);

-- 22. Registro global de Idempotency-Key (reconciliação offline e anti-duplicação)
CREATE TABLE idempotency_records (
  idempotency_key TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  operation_type TEXT NOT NULL,
  status_code INTEGER NOT NULL,
  response_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX idx_nodes_course_order ON curriculum_nodes(course_id, section_order, unit_index, level_index);
CREATE INDEX idx_mistakes_user_open ON user_mistakes(user_id, resolved, expires_at);
CREATE INDEX idx_xp_user_date ON xp_summaries(user_id, summary_date);
CREATE INDEX idx_league_scores ON league_memberships(cohort_id, score_xp DESC);
```

### 5.2 Contratos da API Mock (`32` Endpoints HTTP)

Todos os endpoints respondem em `application/json; charset=utf-8` sob o prefixo `/api/v1`. Endpoints mutantes sujeitos à fila offline aceitam o cabeçalho obrigatório ou recomendado `Idempotency-Key: <uuid>`; em caso de repetição da mesma chave, retornam exatamente o `status_code` e `response_json` gravados em `idempotency_records` sem reaplicar efeitos colaterais.

| # | Método e Caminho | Auth | Request / Headers | Response Principal | Status HTTP | Offline / Idempotência |
|---|---|---|---|---|---|---|
| 1 | `GET /api/v1/health` | Pública | — | `{ ok, db: "sqlite", version, courseCount }` | `200` | — |
| 2 | `POST /api/v1/auth/trial` | Pública | `{ stagePreference, courseId, xpGoal, acquisitionReason? }` | `{ user, token, csrfToken }` | `201`, `400` | Cria `trial_user` local. |
| 3 | `POST /api/v1/auth/register` | Opcional | `{ username, displayName, email, password, trialUserId? }` | `{ user, token, csrfToken }` | `201`, `409`, `422` | Converte `trial_user` preservando progresso. |
| 4 | `POST /api/v1/auth/login` | Pública | `{ identifier, password }` | `{ user, token, csrfToken }` | `200`, `401` | Sessão local SQLite. |
| 5 | `POST /api/v1/auth/logout` | Bearer | Header `Authorization` | `{ ok: true }` | `200`, `401` | Revoga token na tabela `auth_sessions`. |
| 6 | `GET /api/v1/users/me` | Bearer | — | `{ user, heartsState, entitlements, inventory, streakData, xpSummaries7d, experiments }` | `200`, `401` | Recalcula regen de corações no momento da leitura. |
| 7 | `PATCH /api/v1/users/me` | Bearer | `{ displayName?, xpGoal?, timezoneOffset?, stagePreference?, darkMode?, schoolsMode?, unlimitedHeartsShieldOff?, adsPersonalizedOptOut?, notificationsEnabled? }` | `{ user, heartsState }` | `200`, `400`, `401` | Valida `xpGoal` em `[10,20,30,50]`. |
| 8 | `GET /api/v1/config` | Pública | — | `{ featureFlags, clientExperiments, gradingRules, serverTime }` | `200` | Cacheável no cliente (`3h` para grading config). |
| 9 | `PATCH /api/v1/experiments/:name` | Bearer | `Idempotency-Key`, `{ condition, context }` | `{ experiment, treated: true }` | `200`, `404` | Suporta fila `"experiment-treatment"`. |
| 10 | `GET /api/v1/courses` | Pública | Query `?stage=EM_1_3` | `{ courses: [...] }` | `200` | Lista cursos piloto + extensíveis. |
| 11 | `GET /api/v1/courses/:courseId/path` | Bearer | Query `?prefetchAhead=8` | `{ course, sections, nodes, prefetchedSessions[] }` | `200`, `404` | Entrega payload para cache offline de até `8` níveis à frente. |
| 12 | `POST /api/v1/sessions` | Bearer | `{ courseId, nodeId?, sessionType, stageMode? }` | `{ session: { id, sessionType, heartsType, heartsLeft, xpPromised, challenges[] } }` | `201`, `403` (`EMPTY_HEARTS`/`LOCKED`), `404` | Retorna `403` com `code: "EMPTY_HEARTS"` se Free com `hearts === 0` fora de `EARNBACK`. |
| 13 | `PUT /api/v1/sessions/:id` | Bearer | `Idempotency-Key`, `{ results[], maxInLessonStreak, endedEarly, completedAt }` | `{ session, xpGain, bonusXp, boostApplied, streakData, unlockedNodeIds[], questUpdates[], unlockedAchievements[], rewardsSmt }` | `200`, `202` (em processamento), `404`, `409` | **Idempotente** (`idempotency_records`); suporta fila `"session"`. |
| 14 | `PUT /api/v1/users/me/remove-heart` | Bearer | `Idempotency-Key`, `{ sessionId, challengeId, timestamp }` | `{ hearts, maxHearts, nextHeartRefillAt, secondsPerHeartSegment }` | `200`, `409` | **Idempotente**; suporta fila `"remove-heart"`. |
| 15 | `GET /api/v1/users/me/mistakes` | Bearer | Query `?limit=10` (`10` ou `30`) | `{ mistakes: [...], totalOpen }` | `200` | Filtra `expires_at > now` (TTL 28 dias). |
| 16 | `POST /api/v1/users/me/mistakes/resolve` | Bearer | `{ challengeIds[] }` | `{ resolvedCount, remainingCount }` | `200` | Atualiza também intervalo SM-2. |
| 17 | `GET /api/v1/shop/items` | Bearer | — | `{ currency: "SMT", items: [...], eligibility }` | `200` | Inclui `0` SMT em `health_refill` quando `sessionCount < 3`. |
| 18 | `POST /api/v1/shop/purchase` | Bearer | `Idempotency-Key`, `{ itemId, quantity, recipientBotId? }` | `{ transaction, gemsSmt, inventory, heartsState, streakData }` | `200`, `400`, `402` (`INSUFFICIENT_SMT`), `409` | **Idempotente**; suporta fila `"reward"`. |
| 19 | `POST /api/v1/subscriptions/preview` | Bearer | `{ tier, billingCycle, couponCode? }` | `{ tier, mockPriceLabel, discountLabel, benefits[], eligible }` | `200`, `400` | Valores meramente ilustrativos/fictícios. |
| 20 | `POST /api/v1/subscriptions/mock-checkout` | Bearer | `Idempotency-Key`, `{ tier, billingCycle, couponCode? }` | `{ subscription, entitlements, heartsState }` | `201`, `400` | **100% fictício**, sem gateway externo. |
| 21 | `POST /api/v1/subscriptions/family/invite` | Bearer | `{ action: "create" \| "accept", tokenOrBotId }` | `{ familyPlan, members[] }` | `200`, `404` | Vincula bots/perfis locais ao plano Família fictício. |
| 22 | `GET /api/v1/quests` | Bearer | — | `{ daily[], monthly, friendsWeekly }` | `200` | Avança progresso do bot parceiro deterministicamente. |
| 23 | `POST /api/v1/quests/progress/batch` | Bearer | `Idempotency-Key`, `{ metricUpdates[], claimQuestId? }` | `{ quests, rewardsGranted }` | `200` | **Idempotente**; suporta fila `"goals-progress"`. |
| 24 | `GET /api/v1/leaderboards/current` | Bearer | — | `{ unlocked, sessionsRemainingToUnlock, cohort, ruleset, rankings[] }` | `200` | Simula XP semanal dos `29` bots até `now`. |
| 25 | `PATCH /api/v1/leaderboards/current/reaction` | Bearer | `{ reactionCode }` | `{ ok: true, reactionCode }` | `200`, `400` | Valida enum de reações permitidas. |
| 26 | `GET /api/v1/social/feed` | Bearer | — | `{ connections[], feed[], suggestions[] }` | `200` | Lista bots amigos, *Friends Streak* e marcos. |
| 27 | `POST /api/v1/social/follow` | Bearer | `{ action: "follow" \| "unfollow" \| "kudos" \| "nudge", targetId }` | `{ ok: true, updatedItem }` | `200`, `404` | Interação instantânea com bots locais. |
| 28 | `GET /api/v1/notifications` | Bearer | — | `{ notifications[], unreadCount }` | `200` | Ordenado por `created_at DESC`. |
| 29 | `POST /api/v1/notifications/ack` | Bearer | `{ notificationIds[] }` | `{ acknowledgedCount }` | `200` | Marca alertas como lidos. |
| 30 | `POST /api/v1/telemetry/batch` | Opcional | `{ clientId, dnt, events[] }` | `{ accepted: number }` | `202` | Ignora gravação se `dnt === true`. |
| 31 | `POST /api/v1/sync/batch` | Bearer | `{ operations: [{ idempotencyKey, type, payload }] }` | `{ results: [{ idempotencyKey, status, body }], reconciledUser }` | `200`, `207` | Drena fila offline em ordem (`session`, `goals-progress`, `remove-heart`, `reward`, `experiment-treatment`). |
| 32 | `GET /api/v1/glossary` | Pública | Query `?q=...&claimId=...&unit=...` | `{ terms[], keyDates[], properNouns[], primarySources[], claims[] }` | `200` | Alimenta o Dossiê de Fontes e Glossário Ativo. |

**Política de Retry e Fila Offline no Cliente (`api-client.ts`):**
- Timeout por requisição `PUT /api/v1/sessions/:id`: `10000` ms.
- Se `HTTP 202` ou erro `5xx` (sem header `no-retry`) ou falha de rede: enfileira em `submittable_requests` e aplica backoff exponencial com jitter `250 * 2**(tentativa - 1) * (0.75 + 2 * Math.random() * 0.25)` até teto temporal de `240000` ms (`4` minutos). Erros `4xx` definitivos (exceto `409` idempotente) não entram em loop.

---

## 6. Máquina de Estados da Lição

### 6.1 Diagrama de Estados (`flowchart TD`)

```mermaid
flowchart TD
    S0["Sessao Solicitada (LESSON, PLACEMENT, UNIT_TEST, LEGENDARY, PRACTICE_HUB, EARNBACK)"] --> S1{"Elegibilidade e Coracoes?"}
    S1 -->|"Free com hearts = 0 e nao EARNBACK"| P0["Bloqueio EMPTY_HEARTS -> Modal (350/450 SMT, EARNBACK ou Acervo)"]
    S1 -->|"Elegivel"| S2["Sessao Ativa: define heartsType (sessionHearts 5/4/3, userHearts ou unlimitedHearts)"]
    S2 --> S3["Exibe Exercicio Atual (1 dos 8 tipos autorais)"]
    S3 -->|"Usuario responde"| S4["Correcao Deterministica Local (packages/shared/engine/grading.ts)"]
    S4 -->|"Acerto"| S5["currentInLessonStreak++, atualiza maxInLessonStreak e strength"]
    S5 -->|"Tipo = MISTAKES_REVIEW"| S6["Marca erro resolvido / avanca SM-2"]
    S6 --> S7{"Ha proximo exercicio?"}
    S5 -->|"Demais sessoes"| S7
    S4 -->|"Erro"| S8["Zera currentInLessonStreak; registra erro em user_mistakes (TTL 28d)"]
    S8 --> S9{"Regime de Coracoes?"}
    S9 -->|"unlimitedHearts"| S10{"Eh sessao regular (!isTest)?"}
    S9 -->|"sessionHearts"| S11["heartsLeft - 1"]
    S11 -->|"heartsLeft <= 0"| F0["Sessao Falhou (failed = true, partialXp = 0)"]
    S11 -->|"heartsLeft > 0"| S7
    S9 -->|"userHearts"| S12["Debita 1 coracao (PUT /remove-heart ou fila offline); inicia regen 18000s"]
    S12 -->|"hearts <= 0"| P1["Interrupcao EMPTY_HEARTS (Recarga 450 SMT / Sair / Acervo)"]
    S12 -->|"hearts > 0"| S10
    S10 -->|"Sim"| S13["Recicla item com PAST_MISTAKE ao fim da subsecao (limiar 0.6 em fonte/lacuna/sintese)"]
    S10 -->|"Nao (Teste)"| S7
    S13 --> S14{"PLACEMENT com >=5 resp, acc <=0.5 e erro?"}
    S14 -->|"Sim (1a vez)"| N0["Exibe EasierLessonNudge (migrar para inicio guiado ou continuar)"]
    S14 -->|"Nao"| S7
    N0 -->|"Continua"| S7
    N0 -->|"Aceita simplificar"| F1["Encerra Placement e posiciona na Unidade 1"]
    S7 -->|"Sim"| S3
    S7 -->|"Nao (Fila concluida)"| E0["END_SESSION: calcula baseXp + bonusXp + boost 2x"]
    E0 --> E1["PUT /sessions/:id com Idempotency-Key (ou fila submittable_requests se offline)"]
    E1 --> E2["Atualiza trilha (passed/legendary), streak, conquistas, missoes e liga"]
```

### 6.2 Regras Exatas de Transição por Tipo de Exercício e Reciclagem

1. **Inicialização de Corações (`CREATE_SESSION`):**
   - `UNIT_TEST`: `heartsType = "sessionHearts"`, `heartsLeft = 5`.
   - Teste inicial com `!isFinalLevel && beginner`: `heartsType = "sessionHearts"`, `heartsLeft = 4`.
   - Demais testes (`PLACEMENT` com modo desafio, `UNIT_REVIEW` avaliativo): `heartsType = "sessionHearts"`, `heartsLeft = 3`.
   - Assinantes (`acervo`, `acervo_family`, `pesquisador`, `immersive_trial`) com escudo ligado (`!unlimitedHeartsShieldOff`) ou `schools_mode = true`: `heartsType = "unlimitedHearts"`.
   - Demais usuários em `LESSON` / `LEGENDARY` / `PRACTICE_HUB` / `EARNBACK`: `heartsType = "userHearts"` (usa saldo global `user.hearts`, máximo `5`).
2. **Avaliação Determinística dos 8 Tipos (`grading.ts`):**
   - `MULTIPLE_CHOICE_CONCEPT`, `PRIMARY_SOURCE_ANALYSIS`, `ANACHRONISM_DETECTOR`: compara `selectedOptionId === correctOptionId`.
   - `CHRONOLOGY_ORDER`: compara array ordenado `submittedIds` posição a posição com `expectedOrderIds`.
   - `TERM_MATCH`: valida todos os pares `leftId -> rightId` (permite até `1` erro parcial sem falhar se corrigido no mesmo card, ou registra erro após submissão final incorreta).
   - `CONCEPT_GAP_FILL`: compara fichas selecionadas; no modo digitação, normaliza texto (`NFD`, remove diacríticos, caixa baixa, colapsa espaços) e aceita distância de Levenshtein `<= 1` para palavras com `>= 6` caracteres (exceto datas `dd/mm/aaaa` e siglas `WIC`, `BNCC`, `IPHAN`, `URCA`, que exigem exatidão).
   - `HISTORIOGRAPHY_COMPARE`: valida mapeamento completo de proposições para cada vertente/autor.
   - `EVIDENCE_WRITTEN_RESPONSE`: exige comprimento mínimo configurável e presença dos `requiredConceptGroups` (sinônimos normalizados vinculados a `CL-xxx`), retornando rubrica transparente do que faltou quando incorreto.
3. **Reciclagem de Erros e Limiar `0.6` (`PAST_MISTAKE`):**
   - Em sessões não-teste (`sessionType !== 'UNIT_TEST'` e `!== 'PLACEMENT'`), todo exercício errado que não excedeu `3` tentativas no mesmo card é clonado com `indicatorType = "PAST_MISTAKE"` e inserido ao final da subseção atual (`splice(subsectionEnd, 0, recycledChallenge)`).
   - **Aplicação do limiar `0.6` (`adaptMistakeChallenge`):** quando `challengeType` for `PRIMARY_SOURCE_ANALYSIS`, `CONCEPT_GAP_FILL` ou `EVIDENCE_WRITTEN_RESPONSE`, o motor verifica o índice de cobertura/similaridade (`score >= 0.6` = erro próximo, ex.: apenas 1 lacuna trocada ou `>= 60%` dos conceitos presentes) e gera a variante focada destacada (`highlightedExcerpt` ou banco reduzido de fichas), preservando integralmente citações e datas originais.
4. **Combo e Conclusão (`END_SESSION`):**
   - `completedWithHeartsRemaining = !endedEarly && !(heartsType === 'sessionHearts' && heartsLeft <= 0)`.
   - `failed = !completedWithHeartsRemaining`.
   - Quando `sessionType === 'EARNBACK'` e concluída com sucesso (`!failed`), restaura `+1` coração (ou até completar `maxHearts` se especificado pela campanha) mesmo que o usuário tenha começado com `0` corações.

---

## 7. Fórmulas Exatas do Simulacro

### 7.1 XP, Bônus de Combo e XP Boost

| Regra | Fórmula / Constante Exata | Origem |
|---|---|---|
| **Bônus de Combo (`bonusXp`)** | `enableBonusPoints && completedWithHeartsRemaining ? Math.ceil(5 * maxInLessonStreak / challenges.length) : 0` (teto de `5` XP) | `02` (`PRM-026`) |
| **XP Base — Lição Nova (`LESSON`)** | `10` XP | `02` (`PRM-021`) |
| **XP Base — Revisão de Unidade (`UNIT_REVIEW`)** | `20` XP | `02` (`PRM-022`) |
| **XP Base — Nó Final / Lendário (`LEGENDARY`)** | `40` XP | `02` (`PRM-025`) |
| **XP Base — Repetir Nó Concluído (`passed`/`legendary`)** | `5` XP | `02` (`PRM-024`) |
| **XP Base — Oficina de Prática (`MISTAKES_REVIEW`, `TARGET_PRACTICE`, `UNIT_REWIND`, `PRIMARY_SOURCE_PRACTICE`)** | `20` XP | `02` (`PRM-023`) |
| **XP Base — Glossário Ativo (`GLOSSARY_MATCH`)** | `10` XP na 1ª sessão do dia; `5` XP nas seguintes no mesmo dia | `02` (`PRM-027`, `PRM-028`) |
| **XP Base — `EARNBACK` / `PLACEMENT` / `UNIT_TEST`** | `10` XP (`EARNBACK`), `20` XP (`PLACEMENT` / `UNIT_TEST` aprovado) | Decisão de design |
| **Multiplicador XP Boost (`hasXpBoost`)** | `xpTotal = (baseXp + bonusXp) * 2` se `boostExpiresAt > now` (`xp_boost_15` = `900000` ms / 15 min; `general_xp_boost` = `1800000` ms / 30 min) | `02` (`PRM-029`..`031`) |

### 7.2 Ofensiva (Streak), Fuso Horário, Congelamento e Reparo

- **Conversão de Fuso Horário (`timezoneOffset`):**
  - Padrão do simulacro para Brasil/Ceará: `"-300"` (`-3.0` horas = `UTC-3`), fallback `"-500"` (`-5.0` horas).
  - Função `parseOffsetHours(offsetStr)`: converte `"-300"` em `-3` (ou `±HHMM` em horas decimais).
  - Chave de data local (`YYYY-MM-DD`): calculada a partir de `unixSeconds + offsetHours * 3600`, dividindo em janelas exatas de `86400` segundos.
- **Extensão da Ofensiva:**
  - Consolida `xp_summaries[todayKey].gainedXp += xpGain` e `numSessions += 1`.
  - Se `gainedXp >= 1` (qualquer sessão concluída estende a ofensiva diária; meta diária `10`/`20`/`30`/`50` XP premia Sementes bônus de meta diária):
    - Se `lastValidDate === null`: `currentStreak = 1`, `streakExtended = true`.
    - Se `daysDiff === 0`: mantém `currentStreak`, apenas acumula `gainedXp`.
    - Se `daysDiff === 1`: `currentStreak += 1`, `longestStreak = Math.max(longestStreak, currentStreak)`, `streakExtended = true`.
    - Se `daysDiff > 1`: verifica lacuna `gap = daysDiff - 1` dias sem atividade:
      1. Seleciona itens válidos em `user_inventory` na ordem prioritária **`society_streak_freeze` primeiro, depois `streak_freeze`**, exigindo `purchased_at <= endOfDay(lastValidDate, timezoneOffset)`.
      2. Se `availableFreezes >= gap`: consome `gap` unidades de freeze, grava `frozen = true` em `xp_summaries` para cada dia da lacuna e incrementa `currentStreak += 1` no dia atual.
      3. Se `availableFreezes < gap`: salva `previousStreak = currentStreak` (se `>= 2`), reinicia `currentStreak = 1` (a menos que acione oferta de reparo).
- **Reparo de Ofensiva (`streak_repair`):**
  - Elegível quando `previousStreak >= 3` e a perda ocorreu há `<= 48` horas.
  - Opções: (a) `streak_repair_gems` (`400` SMT), (b) `streak_repair_instant` (simulado na UI de plano/oferta), ou (c) **Earnback gratuito** concluindo `requiredSessions`:
    - `previousStreak <= 10` -> `3` sessões
    - `11..30` -> `4` sessões
    - `31..100` -> `5` sessões
    - `> 100` -> `6` sessões

### 7.3 Ligas Semanais (10 Tiers + Bots Locais)

- **10 Tiers Ordenados (`0..9`):** `0: Sertão Bronze`, `1: Litoral Prata`, `2: Cariri Ouro`, `3: Jaguaribe Safira`, `4: Ibiapaba Rubi`, `5: Araripe Esmeralda`, `6: Pajeú Ametista`, `7: Mucuripe Pérola`, `8: Maranguape Obsidiana`, `9: Luz do Saber Diamante` (+ Torneio Diamante em `3` estágios).
- **Desbloqueio:** após concluir `3` sessões totais (`numSessionsRemainingToUnlock = Math.max(0, 3 - sessionCount)`).
- **Coorte e Bots Locais:** cada semana (`week_key = YYYY-Www` com fechamento dominical às `22:00` no fuso local) instancia `1` coorte com `30` participantes (`1` usuário + `29` bots locais de `bots.json`). A pontuação de cada bot em um instante `t` entre `starts_at` e `ends_at` é determinística: `score(t) = Math.floor(bot.weeklyPotential * progressRatio(t) * tierMultiplier(tierIndex))`, evitando variação aleatória caótica entre chamadas.
- **Promoção, Rebaixamento e Prêmios (`ruleset`):**

| Tiers | `cohortSize` | Top N Promoção (`numPromoted`) | Bottom N Rebaixamento (`numDemoted`) | Prêmios Top 3 (`SMT`) |
|---|---|---|---|---|
| `0` (`Sertão Bronze`) | `30` | `10` | `0` (sem rebaixamento) | `50` / `30` / `20` |
| `1..4` (`Prata`..`Esmeralda` base) | `30` | `10` | `5` | `60` / `40` / `25` |
| `5..8` (`Esmeralda`..`Obsidiana`) | `30` | `7` | `5` | `80` / `50` / `30` |
| `9` (`Luz do Saber Diamante`) | `30` | `10` (entra no Torneio 3 estágios) | `5` | `120` / `80` / `50` |

### 7.4 Economia, Corações e Loja em Sementes (`SMT`)

- **Corações:** `maxHearts = 5`, `secondsPerHeartSegment = 18000` (`5` horas por coração). Ao perder 1 coração saindo de `hearts === 5`, define `nextHeartRefillAt = now + 18000 * 1000`. Na leitura (`GET /users/me`), calcula `recovered = Math.floor((now - (nextHeartRefillAt - 18000000)) / 18000000)`, atualiza `hearts = Math.min(5, hearts + recovered)` e ajusta o restante do cronômetro.
- **Preços Oficiais na Loja (`shop-catalog.json`):**

| Item (`itemId`) | Preço (`SMT`) | Limite / Regra Exata | Efeito |
|---|---|---|---|
| `health_refill` | `350` (`0` se `sessionCount < 3`) | Apenas quando `hearts < 5` | Restaura `hearts = 5`. |
| `health_refill_reactive` | `450` (`0` se `sessionCount < 3`) | Gatilho `hearts === 0` (`EMPTY_HEARTS`) | Restaura `hearts = 5`. |
| `health_refill_partial_1..4` | `90 * k` (`k = 1..4`) | `hearts + k <= 5` | Recupera `k` corações (decisão de design). |
| `streak_freeze` | `200` | Estoque máximo `2` unidades (`SG = 2`) | Protege 1 dia sem atividade. |
| `xp_boost_15` | `150` | Não acumulável (estende/ativa `900000` ms) | `2x` XP por 15 minutos. |
| `general_xp_boost` | `250` | Duração `1800000` ms | `2x` XP por 30 minutos. |
| `xp_boost_15_gift` | `20` | Enviável 1x por semana na Missão em Dupla | Concede boost de 15 min ao bot/parceiro e abre bônus recíproco. |
| `legendary_attempt` | `100` (`0` para assinantes) | Por tentativa de desafio Lendário | Libera acesso ao nó em modo Lendário. |
| `streak_repair_gems` | `400` | Janela `<= 48h` após perda com `previousStreak >= 3` | Restaura `currentStreak` e marca `repaired = 1`. |

- **Fontes de Ganho de Sementes (`SMT`):** conclusão de baú da trilha (`30` SMT), missão diária (`15`/`20`/`30` SMT para slots `DAILY`/`CORE`/`HARD`), meta diária atingida (`10` SMT), desafio mensal (`100` SMT), missão semanal em dupla (`100` SMT) e pódio na liga semanal (`50`..`120` SMT).

### 7.5 Paywalls, Anúncios Simulados e Feature Flags Configuráveis

1. **Anúncios Simulados (100% locais, sem rede externa):**
   - Slots disponíveis: `SESSION_END` e `TREE`.
   - Regra de bloqueio (não exibe se **qualquer** condição for verdadeira): `flag ads_sim_disable_test`, `isTrialUser === true`, `hasPlus === true` (planos `acervo`/`acervo_family`/`pesquisador`/`immersive_trial`), `schools_mode === true`, ou `age_restricted === true` sem marcação `familySafe`.
   - **House Ads internos simulados** (para contas `>= 48h` não assinantes):
     - `house_banner_acervo`: exibe no fim da lição se `showCount === 0` ou `now > lastShowTimestamp + min(showCount, 7) * 86400 * 1000`.
     - `house_practice_promo`: cooldown de `5` dias (`432000000` ms), máximo de `4` variações antes de pausar.
     - `house_immersive_trial`: dispara exatamente quando `currentStreak === 7` ou `(currentStreak > 0 && currentStreak % 50 === 0)`, oferecendo `3` dias grátis de `immersive_trial`.
2. **Feature Flags e Experimentos Configuráveis (`feature_flags_and_experiments`):**
   - `ads_sim_disable_test` (experimento logado: `control` | `disable_banners`)
   - `practice_hub_preview_enabled` (feature flag booleana: libera prévia limitada da Oficina de Prática para contas Free)
   - `ef2_controversy_filter` (feature flag booleana: ativa redução progressiva de densidade historiográfica para `EF2_6`..`EF2_9`)
   - `offline_prefetch_limit` (config numérica padrão `8`, limitando níveis pré-baixados)
   - `onboarding_skip_intro` (experimento deslogado via `SHA-256("${trialOrAnonId}-onboarding_skip_intro")`)
   - `pesquisador_ema_enabled` (feature flag booleana: controla exibição do botão *"Por que a fonte diz isso?"* após erro/acerto)

---

## 8. Matriz de Rastreabilidade e Conformidade MIT

### 8.1 Matriz de Rastreabilidade Completa

| ID Req. | Requisito do Simulacro **Ape-Açu** | Evidência Fases 1–3 (`01` / `02` / `03`) e Classificação | Claim / BNCC Fase 1B (`01b` + `glossario`) |
|---|---|---|---|
| `REQ-01` | Identidade original **Ape-Açu**, guia **Jandaia** e tom de voz `pt-BR` | `DECISÃO DE DESIGN` (garantia de originalidade sobre `01` §1.1 e `03` §4.2) | Objetivos 3 e 4 de `01b` (consciência histórica e divulgação científica) |
| `REQ-02` | Onboarding com metas (`10`/`20`/`30`/`50` XP), `trial user` e nivelamento | `OBSERVADO` em `01` §3 #1–#2 e `02` `PRM-032`..`035`, `PRM-048`..`049` (`EasierLessonNudge`) | Taxonomia `EF II` (`6º–9º`) e `EM` (`1ª–3ª`) de `01b` |
| `REQ-03` | Trilha em 6 níveis + estados (`locked`, `active`, `passed`, `legendary`) | `OBSERVADO` em `02` Eixo 1 (`PRM-001`..`003`, `23275`, `99644`) | Unidades 1, 2 e 3 (`CL-001`..`CL-030`) |
| `REQ-04` | 8 tipos de exercício com leitura de fonte, anacronismo e controvérsia | `OBSERVADO` (conceito de handlers locais em `02` Eixo 2) + `DECISÃO DE DESIGN` (8 tipos de História) | `CL-001`..`CL-030`, `PS-01`..`PS-09`, 37 códigos BNCC (`EF06HI02`..`EM13CHS606`) |
| `REQ-05` | Motor de lição com `sessionHearts` (`5`/`4`/`3`), `userHearts` (`5`), reciclagem (`0.6`) e combo | `OBSERVADO` em `02` Eixo 2 (`PRM-011`..`017`) e `03` Eixo 1.2 (`18000s`, `maxHearts=5`) | Foco formativo sem anacronismo nas 3 Unidades |
| `REQ-06` | Fórmulas exatas de XP (`base + ceil(5*maxStreak/len)`, Boost `2x` `15m`/`30m`) | `OBSERVADO` em `02` Eixo 3 (`PRM-021`..`031`) | Progressão de estudo contínuo por tópico e revisão |
| `REQ-07` | Streak com `timezoneOffset`, janelas `86400s`, consumo prioritário de freeze e reparo (`3..6`) | `OBSERVADO` em `02` Eixo 3 (`PRM-036`..`037`) e `03` Eixo 1.3 (`39837.TT`) | Hábito de estudo e revisão espaçada contínua |
| `REQ-08` | Banco de erros (TTL `28` dias), SM-2 simplificado e Oficina de Prática (`Practice Hub`) | `OBSERVADO` em `02` Eixo 4 (`PRM-008`..`010`, `PRM-044`..`045`) + `DECISÃO DE DESIGN` (`LAC-018`) | Dossiê `PS-01`..`PS-09` e `glossario-historia-ceara.json` |
| `REQ-09` | Offline ("Modo Sertão Offline"): prefetch `8` níveis, fila local, `Idempotency-Key` e backoff `250ms..240000ms` | `OBSERVADO` em `01` §3 #12 e `02` Eixo 5 (`PRM-050`..`054`) + `DECISÃO DE DESIGN` (`LAC-017`, `LAC-025`) | Acesso contínuo em escolas com conectividade limitada |
| `REQ-10` | Ligas (10 tiers, coorte 30 com 29 bots), 13 conquistas, 3 missões diárias, mensal e dupla | `OBSERVADO` em `02` Eixo 3 (`PRM-038`..`043`) + `ESTIMADO`/`DECISÃO DE DESIGN` (`PRM-056`, `PRM-058`, `LAC-013`, `LAC-015`, `LAC-016`) | Engajamento em temas regionais (`Data Magna`, `Geopark Araripe`) |
| `REQ-11` | Economia em `SMT` (`350`/`450`/`200`/`20`), planos fictícios (`Acervo`/`Pesquisador`), anúncios simulados e flags | `OBSERVADO` em `03` Eixos 1–5 + `DECISÃO DE DESIGN` (`LAC-019`..`LAC-023`) | Recurso explicativo de fontes (*"Por que a fonte diz isso?"*) ligado a `PS-01`..`PS-09` |
| `REQ-12` | Integridade historiográfica (`dd/mm/aaaa`, `ABSTRACT-ONLY`, `SINGLE-SOURCE`, ética `OQ-01`..`OQ-06`) | `DECISÃO DE DESIGN` (`LAC-024`) | `SRC-01`..`SRC-24`, `CL-001`..`CL-030`, `OQ-01`..`OQ-06` |

### 8.2 Nota de Conformidade com a Licença MIT do REA

A documentação técnica das Fases 1A, 2 e 3 ([01-reconhecimento.md](file:///media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-açu/docs/01-reconhecimento.md), [02-progressao.md](file:///media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-açu/docs/02-progressao.md) e [03-monetizacao.md](file:///media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-açu/docs/03-monetizacao.md)) utilizou a ferramenta **`rea-agents@7.0.0`** (`https://github.com/morluto/rea`), distribuída sob a **Licença MIT (`Copyright (c) 2026 morluto`)**, conforme verificado diretamente em `node_modules/rea-agents/LICENSE` (Fase 1A §5.1). O presente simulacro **Ape-Açu** não redistribui código da ferramenta nem código de terceiros analisados, mantendo a atribuição e o registro de proveniência estritamente na documentação técnica de referência do repositório.
