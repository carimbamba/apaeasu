# Lições de Design — Mecanismos de Retenção e Monetização Observados (`docs/06-licoes-de-design.md`)

- **Data:** 2026-12-02 (`America/Sao_Paulo`)
- **Agente responsável:** `auditor` (Fase 6A)
- **Escopo e regra epistêmica:** Síntese estritamente fundamentada nos artefatos web públicos analisados via `rea` nas Fases 1–3 ([01-reconhecimento.md](file:///media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-a%C3%A7u/docs/01-reconhecimento.md), [02-progressao.md](file:///media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-a%C3%A7u/docs/02-progressao.md), [02-parametros.csv](file:///media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-a%C3%A7u/docs/02-parametros.csv), [03-monetizacao.md](file:///media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-a%C3%A7u/docs/03-monetizacao.md) e [lacunas.md](file:///media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-a%C3%A7u/docs/lacunas.md)). Sem métricas comerciais, projeções ou promessas (Regra 4), separando explicitamente **`OBSERVADO`** vs. **`INFERIDO`**.

---

## 1. Arquitetura de Retenção Diária e Progressão

1. **Trilha Linear Guiada com Micro-recompensas e Visibilidade Controlada (`OBSERVADO`):**
   - **Evidência:** `js/pathSections-626d935a.js` (chunk `8833`: `11` seções de `INTRO` a `DAILY_REFRESH`), `js/path-7557091b.js` (chunk `7660`), `js/session-a04d9575.js` (módulo `4293`) e `js/app-654eb279.js` (módulos `99644`, `23275`).
   - **Mecanismo:** A progressão é regida por uma máquina sequencial (`locked` -> `active` -> `passed` / `legendary`), na qual apenas o nó ativo, nós passados e testes de salto (`unit_test`) são acessíveis (`4293`). Baús (`chest`) intercalados na trilha limitam até mesmo o pré-carregamento offline (`prefetch` de até `8` níveis, parando antes do 2º baú em `app-654eb279.js`), reforçando marcos curtos de recompensa.
2. **Motor de Lição com Baixa Fricção Inicial e Reciclagem Imediata de Erros (`OBSERVADO`):**
   - **Evidência:** `js/app-654eb279.js` (módulos `20426`, `83719`, `95332`, `1` / `PH`).
   - **Mecanismo:** Toda correção por exercício observada no cliente web ocorre localmente, classificando desvios em `6` categorias (`accent`, `extra_space`, `missing_space`, `missing_word`, `typo`, `wrong_word`). Em lições regulares, o erro não encerra a sessão imediatamente como em testes (`sessionHearts` `5`/`4`/`3`), mas recicla o item errado com `indicatorType = "PAST_MISTAKE"` para o final da subseção corrente (com adaptação pelo limiar `0.6` via `TK`), evitando abandono por frustração enquanto preserva o senso de domínio ao final da lição. Além disso, usuários iniciantes (`sessionCount < 3`) têm recarga de vidas gratuita (`0` gemas em `1.mE`).
   - **Adaptação em Nivelamento (`OBSERVADO`):** No `PLACEMENT`, a regra determinística `EasierLessonNudge` (`20426.D`) monitora `>= 5` respostas com aproveitamento `<= 50%` e erro recente para oferecer redução de dificuldade em tempo real.
3. **Economia de XP, Combo e Hábito via Ofensiva (`OBSERVADO`):**
   - **Evidência:** `js/app-654eb279.js` (módulos `97106`, `50888`, `93890`, `17135`, `39837`).
   - **Mecanismo:** O XP combina valor fixo por modalidade (`10` lição nova, `20` revisão/Practice Hub, `40` nível final/Lendário, `5` repetição) com bônus de precisão em sequência (`Math.ceil(5 * maxInLessonStreak / challenges.length)`, teto `5` XP) e multiplicador temporal `2x` (`xp_boost_15` de `15` min / `general_xp_boost` de `30` min). A ofensiva diária calcula viradas em janelas de `86400s` ajustadas ao `timezoneOffset` do usuário (`17135`), protegida por `society_streak_freeze` (prioritário) e `streak_freeze` (estoque `SG = 2`), e recuperável pós-perda via *earnback* escalonado (`3` a `6` sessões em `39837.TT`) ou gasto em gemas/compra.
4. **Loop Social, Competitivo e de Metas Multi-Horizonte (`OBSERVADO` / `INFERIDO`):**
   - **Evidência:** `js/app-654eb279.js` (módulos `33`, `94171`, `13665`, `84389` e microserviços `goals-api`, `leaderboards`, `friends`, `achievements`).
   - **Mecanismo (`OBSERVADO`):** Combina metas de curto prazo (`3` missões diárias `DAILY`/`CORE`/`HARD`), médio prazo (`1` semana em Ligas de `10` tiers + Torneio Diamante em `3` estágios + `FRIENDS_QUESTS` com janela semanal) e longo prazo (desafio mensal com emblemas e `13` conquistas por tiers).
   - **Inferência (`INFERIDO`, confiança Alta):** O acoplamento entre *Friends Quests* e o presente de `xp_boost_15_gift` (`20` gemas) transforma a retenção individual em compromisso social recíproco, enquanto a separação entre metas diárias (`10`/`20`/`30`/`50` XP) e ligas semanais cria múltiplos motivos independentes para retorno diário.

---

## 2. Arquitetura de Monetização e Conversão por Fricção

1. **Fricção Progressiva por Vidas e Escassez Calculada (`OBSERVADO`):**
   - **Evidência:** `js/app-654eb279.js` (`1`, `71279`, `74462`), `js/session-a04d9575.js` (`4293`).
   - **Mecanismo:** Usuários gratuitos operam com `maxHearts = 5` e regeneração lenta (`18000s` = `5` horas por coração). Nas 3 primeiras sessões (`sessionCount < 3`), a recarga é gratuita (`0` gemas), evitando choque antes da formação do hábito. Após essa janela inicial, zerar os corações dispara `EMPTY_HEARTS` com três saídas assimétricas: custo reativo elevado (`450` gemas vs. `350` proativo), prática gratuita de recuperação (`via: "earnback"`) ou assinatura (`PremiumPurchase` com escudo de corações ilimitados `heartsGroupType = "premium"`).
2. **Gating de Recursos de Aprofundamento e Status (`OBSERVADO` / `INFERIDO`):**
   - **Evidência:** `js/session-a04d9575.js` (`50565`), `js/path-7557091b.js`, `js/app-654eb279.js` (`16559`, `32499`, `74541`, `80164`, `ema_*`).
   - **Mecanismo (`OBSERVADO`):** A oficina de revisão (`/practice-hub`: erros dos últimos `28` dias de `mistakeHistory`, `TargetPractice`, `UnitRewind`) exige `user.hasPlus` (`50565`), enquanto nós Lendários cobram gemas de não assinantes (`LEGENDARY_WITH_GEMS`). Acima do tier `premium_subscription` (Super/Family), o tier `gold_subscription` (Max/Max Family) associa recursos explicativos (`ema_button_*` / `DUOLINGO_MAX_MVP`).
   - **Inferência (`INFERIDO`, confiança Média):** A segmentação em dois degraus pagos (`Super` para remover fricções/anúncios e liberar prática; `Max` para explicações detalhadas pós-resposta) e o plano `Family` (`familyPlanInfo`) buscam capturar tanto a disposição por conforto operacional quanto o interesse por tutoria explicativa e retenção em grupo.
3. **Cadência Controlada de Anúncios Externos e House Ads Internos (`OBSERVADO`):**
   - **Evidência:** `js/app-654eb279.js` (`51827`, `4060`, `9832`, `33467.K`, `67899`, `79465`).
   - **Mecanismo:** Anúncios AdSense (`SESSION_END` e `TREE`) são estritamente suprimidos para `hasPlus`, *trial users*, contas `AGE_RESTRICTED` sem `familySafe` e usuários de salas escolares (`schools_pro_subscription` / `shouldPreventMonetizationForSchoolsUser`), respeitando também `DISABLE_PERSONALIZED_ADS` e OneTrust. Para contas com mais de `48h`, *House Ads* de fim de lição aplicam cooldowns explícitos (`min(showCount, 7)` dias no banner padrão; `5` dias e `< 4` variações no `practice-hub-promo`) e sincronizam ofertas de *trial* imersivo exatamente com momentos de alta satisfação emocional (**marco de ofensiva de `7` dias ou múltiplos de `50`** em `51827.G`).
4. **Experimentação Contínua e Instrumentação de Funil (`OBSERVADO`):**
   - **Evidência:** `js/app-654eb279.js` (`81149`, `99773`, `59604`, `72150`, `79465`, `67899`) e `js/4779-0fb1dea3.js` (`web-excess`).
   - **Mecanismo:** Experimentos são avaliados tanto após login (`user.experiments` + `PATCH /experiments/{name}` enfileirável offline) quanto antes do cadastro via bucketing determinístico local (`SHA-256` sobre `logged_out_uuid`), alimentando um funil de até `13` etapas (`33467.K`) monitorado por telemetria própria em lote (`/api/1/sync/batch`, respeitando `dnt=1`) e allowlist de `22` eventos no GTM.

---

## 3. O Que Foi Preservado vs. Transformado no Simulacro **Ape-Açu**

- **Preservado (Mímese Estrutural):** Hierarquia em 6 níveis, máquina de estados da lição (reciclagem `0.6`, `EasierLessonNudge`, `sessionHearts` `5`/`4`/`3`), fórmulas exatas de XP/Boost `2x`, cálculo de ofensiva por `timezoneOffset` com `86400s` e prioridade de freezes, `mistakeHistory` com TTL `28` dias, persistência offline com prefetch de `8` níveis e fila idempotente (`Idempotency-Key`, backoff `250..240000ms`), ligas de `10` tiers com coorte de `30` e regras de bloqueio/cooldown de banners simulados.
- **Transformado / Substituído (Autonomia Pedagógica e Ética):** Substituição integral de marcas, moedas, ativos e domínios externos pela identidade **Ape-Açu**, guia **Jandaia**, moeda fictícia **Sementes (`SMT`)**, planos fictícios sem cobrança (`Acervo`, `Pesquisador`, `Modo Escola`), **8 tipos autorais de exercício de História** ancorados na BNCC (`CL-001`..`CL-030`, `PS-01`..`PS-09`), bots locais determinísticos no lugar de terceiros e algoritmos transparentes (SM-2 simplificado e nivelamento por acurácia) em substituição aos modelos server-side fechados registrados em `docs/lacunas.md`.
