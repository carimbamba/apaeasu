# Fase 2 — Aprofundamento Técnico de Progressão via REA (`docs/02-progressao.md`)

Data da análise: 2026-12-02 (local: `America/Sao_Paulo`)
Agente responsável: `re-progression` (Fase 2 — Aprofundamento de Progressão)
Base de artefatos analisada: `/tmp/rea-duolingo-study/web-app/` (`15` arquivos públicos coletados passivamente na Fase 1A; SHA-256 do diretório: `edcf25dd7a7eb7733d16958ddce6ed0db3a256dff46781a42c5f62c7c01fc5fa`) e evidências REA `ev_74d2c3053843a9eb6e79c699f474285068aa186c0fb33905ae935443c61b477b` (bundle completo) + projeções `rea inspect-analysis-view` (`ev_b919473edbf73cac47908f2bde8b0bf1afbccadb0d9f3f6050c91163730f27dd`, `ev_60dc6e35619ec5bda4f71b8c7ac1e231f08713a9063f352e73c6e51da65133b0`).

> **Convenção epistêmica:** toda afirmação registra **Fonte** (arquivo/chunk/módulo Webpack/função ou evidência REA), **Confiança** (`Alto` / `Médio` / `Baixo`) e **Classificação** (`OBSERVADO` / `INFERIDO` / `DESCONHECIDO`). Os parâmetros numéricos e regras extraídas encontram-se consolidados em [02-parametros.csv](file:///media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-açu/docs/02-parametros.csv) e as lacunas em [lacunas.md](file:///media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-açu/docs/lacunas.md).

---

## Eixo 1 — Modelo de Conteúdo e Progressão na Trilha

### (a) Como funciona

O modelo pedagógico exposto no cliente web organiza-se em uma hierarquia de **6 níveis estruturais**:

1. **Curso (`Course`):** identificado por `currentCourseId`, `fromLanguage`, `learningLanguage`, `treeId`, `crowns`, `pathSectioned` e `skills`. Suporta tanto idiomas quanto trilhas de Matemática (`math`), Música (`music`/`piano`) e Xadrez (`chess`).
2. **Seção (`PathSection` / `pathSectioned`):** agrupa unidades por estágio CEFR/progressão: `INTRO` (mapeada pela função `se` para `"A1"`), `ROOKIE`, `EXPLORER`, `TRAVELER`, `TRAILBLAZER`, `ADVENTURER`, `CHAMPION`, `DAREDEVIL`, `NAVIGATOR`, `DISCOVERER` e `DAILY_REFRESH` (além de mapeamento especial para `"personalized_practice"` -> `CHAMPION`).
3. **Unidade (`Unit`):** cada seção contém um vetor `units[]` com `unitIndex` (índice global contínuo `0..N-1`), `unitNumber` (`1..K` na seção) e `levels[]`.
4. **Nível / Nó (`PathLevel` / `PathNode`):** cada nó na trilha possui `id`, `type` (`skill`, `story`, `duo_radio`, `math_tutor`, `chest`, `unit_review`, `unit_rewind`, `unit_test`, `alphabet`, `alphabet_gate`, `practice`, variantes `chess_*` e `math_*`), `subtype` (ex.: `grammar`, `custom_intro`, `unit_practice`), `state` (`"locked"`, `"active"`, `"passed"`, `"legendary"`, `"unit_test"`), `finishedSessions`, `totalSessions`, `hasLevelReview`, `dailyRefreshInfo` e `pathLevelClientData` (`skillId`, `skillIds`, `crownLevelIndex`, `teachingObjective`, `storyId`, `duoRadioSummary`, `assignmentInfo`, `fixedXpAward`, `isPathExtension`, `starsObtained`).
5. **Lição / Sessão (`Session`):** instanciada ao iniciar um nó da trilha, um teste de salto (`UnitTest`/`SectionTest`), um nivelamento (`Placement`) ou uma atividade do Practice Hub (`ListeningPractice`, `SpeakingPractice`, `TargetPractice`, `UnitRewind`, `MistakesReview`, `SpecifiedMatchPractice`).
6. **Exercício (`Challenge`):** unidade atômica dentro de `session.challenges[]`, agrupada em subseções internas por `challengeIdSections`.

**Desbloqueio, coroas, Legendary e prática:**
- Apenas o nó com `state === "active"` (ou nós com `state === "unit_test"` para pular unidade, ou nós já concluídos `"passed"`/`"legendary"`) é navegável; nós `"locked"` são bloqueados pelo guarda de rota em `js/session-a04d9575.js` (módulo `4293`).
- Ao concluir a última lição de um nó (`finishedSessions + 1 === totalSessions`):
  - Se o tipo da sessão for `LEGENDARY`, `LEGENDARY_LEVEL` ou `LEGENDARY_LEXEME_PRACTICE`, o nó muda para `state = "legendary"`.
  - Nos demais casos, o nó muda para `state = "passed"` e o próximo nó (`levelIndex + 1` na mesma unidade ou `levels[0]` de `unitIndex + 1`) muda de `"locked"` para `"active"` (para `duo_radio`, o cliente busca o próximo índice `"locked"`).
- O conceito legado de **coroas** (`crowns`, `crownLevelIndex`, `finishedLevels` em `skills[skillId]`) ainda é mantido nos metadados do curso e atualizado localmente (`finishedLevels + 1` e `finishedLessons = 0` ao concluir o nível), mas o avanço visual e de desbloqueio é regido por `pathSectioned`/`levels[]`.
- Para **revisão e prática**, o `Practice Hub` (`/practice-hub`, restrito a `user.hasPlus` salvo flags de debug) oferece sessões geradas sobre o histórico concluído: `ListeningPractice` e `SpeakingPractice` (sorteiam dentre as `10` skills mais recentes concluídas/ativas, excluindo `"grammar"`), `TargetPractice` (mesmo critério), `UnitRewind` (sorteia 1 das últimas `3` unidades concluídas), `MistakesReview` (até `10` erros recentes de `/v2/mistakes`) e `SpecifiedMatchPractice` (Words Practice).

### (b) Onde aparece (evidência)

| Fato | Fonte (arquivo / chunk / módulo / símbolo) | Confiança | Classificação |
|---|---|---|---|
| Enum de tipos de nível/sessão (`LevelType`, 46 valores) | `js/app-654eb279.js` — módulo `94786` (`a.d(t,{Q:()=>s})`) | Alto | OBSERVADO |
| Enum `SessionType` (46 valores) e `ChallengeType` (64 valores) | `js/app-654eb279.js` — módulo `11811` (`l` e `s`) | Alto | OBSERVADO |
| Seções da trilha (`INTRO`..`DAILY_REFRESH`, `personalized_practice`) | `js/pathSections-626d935a.js` — chunk `8833` | Alto | OBSERVADO |
| Renderização de nós e tipos `story`, `duo_radio`, `math_tutor` | `js/path-7557091b.js` — chunk `7660` | Alto | OBSERVADO |
| Guarda de bloqueio de nível `"locked"` | `js/session-a04d9575.js` — chunk `7507`, módulo `4293` | Alto | OBSERVADO |
| Algoritmo de desbloqueio e avanço de `path`/`pathSectioned`/`skills` | `js/app-654eb279.js` — módulo `99644` (`yY`, `_u`, `g2`) | Alto | OBSERVADO |
| Helpers de contagem de unidades/níveis, `isLevelComplete` (`Wc`), `isFinalLevel` (`$`), `path_complete` (`xV`) | `js/app-654eb279.js` — módulo `23275` | Alto | OBSERVADO |
| Seleção de unidades/skills no Practice Hub | `js/app-654eb279.js` — módulo `84401` (`$`, `K`, `Q`, `Y`, `J`, `X`) | Alto | OBSERVADO |

### (c) Variáveis e regras exatas

- `G = e => !!e && ["legendary", "passed"].includes(e)` (módulo `23275`): define conclusão de nível.
- `j = e => e.hasLevelReview && L(e) === e.totalSessions - 1` (módulo `23275`): identifica a última lição de revisão de um nível (`isFinalLevel`).
- `x(e)` (módulo `23275`): considera `path_complete = true` quando `num_units_completed === num_units_total` (ou `>= num_units_total - 1` se existir nó com `dailyRefreshInfo`).
- `mo(path, 10, ["grammar"])` (`23275` + `84401`): seleciona aleatoriamente uma das últimas `10` skills de tipo `"skill"` (excluindo `subtype === "grammar"`).
- `X(path)` (`84401`): seleciona unidade aleatória no intervalo `[Math.max(r - 3, 0), r - 1]` onde `r` é o `unitIndex` da última unidade concluída.

### (d) O que é inferência ou desconhecido

- **DESCONHECIDO:** quantidade exata de unidades, seções e `totalSessions` por nível de cada curso real no servidor (depende de resposta autenticada de `GET /2023-05-23/users/{id}?fields=currentCourse`, `LAC-007`).
- **DESCONHECIDO:** regras server-side de criação do grafo de curso (distribuição exata de baús `chest`, histórias e nós `duo_radio` por unidade).
- **INFERIDO (Alto):** o modelo de coroas (`crowns` / `finishedLevels`) permanece por compatibilidade retroativa com árvores antigas e relatórios, enquanto o fluxo principal de progressão na UI opera sobre `pathSectioned[].units[].levels[]`.

---

## Eixo 2 — Motor de Lição

### (a) Como funciona

1. **Criação da sessão:** o módulo `65288` (`B`) monta `sessionParams` e escolhe entre:
   - Cache offline (`IndexedDB` `prefetchedSessions`), se válido;
   - `stories.duolingo.com/api2/stories/{id}` (para histórias);
   - Criação local vazia para jogos de xadrez (`ChessDailyPuzzle`, `ChessMatch`, `ChessPvpMatch`);
   - `POST /2023-05-23/sessions` enviando `challengeTypes` (concatenado com os `10` tipos `math*` do vetor `ir`) e opcionalmente sobrescrito por `DELPHI` (`nextNChallenges`).
2. **Tipos de exercício (`ChallengeType`):**
   - **64 tipos no enum `s` (módulo `11811`):** `assist`, `characterIntro`, `characterMatch`, `characterPuzzle`, `characterSelect`, `characterTrace`, `characterWrite`, `chessMatch`, `chessMiniMatch`, `chessPvpMatch`, `star`, `normal`, `fictional_board`, `completeReverseTranslation`, `definition`, `dialogue`, `extendedMatch`, `extendedListenMatch`, `form`, `freeResponse`, `gapFill`, `judge`, `listen`, `listenComplete`, `listenComprehension`, `listenIsolation`, `listenMatch`, `listenSpeak`, `listenTap`, `match`, `mathChallengeBlob`, `name`, `orderTapComplete`, `partialListen`, `partialReverseTranslate`, `patternTapComplete`, `radioBinary`, `radioImageSelect`, `radioListenMatch`, `radioListenRecognize`, `radioSelect`, `readComprehension`, `reverseAssist`, `sameDifferent`, `select`, `selectPronunciation`, `selectTranscription`, `svgPuzzle`, `syllableListenTap`, `syllableTap`, `speak`, `tapCloze`, `tapClozeTable`, `tapComplete`, `tapCompleteTable`, `tapDescribe`, `translate`, `transliterate`, `transliterationAssist`, `typeCloze`, `typeClozeTable`, `typeComplete`, `typeCompleteTable`, `writeComprehension`.
   - **+10 subtipos Math (`ir` em `app-654eb279.js`):** `mathProductSelect`, `mathMatch`, `mathMultiSelect`, `mathPatternTable`, `mathTypeFill`, `mathIntegerNumberLineFill`, `mathEstimateNumberLine`, `mathExpressionBuild`, `mathFactorTree`, `mathFractionFill`.
3. **Correção/validação no cliente vs. servidor:**
   - **Toda correção por exercício observada no fluxo web ocorre localmente no cliente** por meio de classes handler por `ChallengeType` (`grade`, `validate`, `prepareChallengeState`, `isReadyForGuessing`).
   - Desafios abertos/textuais (`Translate`, `PartialReverseTranslate`, `CompleteReverseTranslation`, `WriteComprehension`, etc.) invocam o avaliador local `(0, g.wM)` / `YK` usando `challenge.grader` (ou `smartTipsGraderV2`) em conjunto com `accentedCharacterMap` e `normalizationData` (baixados de `https://d3kwyfyztuo0xs.cloudfront.net/config/latest/0.9.6`, com cache em `localStorage` por `3` horas = `108e5` ms, e fallback embutido `o`). Classifica desvios em `83719`: `accent`, `extra_space`, `missing_space`, `missing_word`, `typo`, `wrong_word`.
   - Desafios de fala (`Speak`, `ListenSpeak`) comparam `guess.score >= challenge.threshold` com até `3` tentativas (`l.Tu = 3`).
   - Desafios de pares (`Match`) e resposta livre (`FreeResponse`) validam conclusão/não-vazio localmente.
   - O servidor recebe o payload consolidado da sessão (`PUT /2023-05-23/sessions/{id}`) ao final da lição.
4. **Tolerância a erros (Corações/Vidas) e Retentativas no lugar:**
   - `CREATE_SESSION` (módulo `20426`) define `heartsType`:
     - `"sessionHearts"` quando `T.LJ(session.type)` é verdadeiro (`SectionTest`, `ChessSectionTest`, `UnitTest`, `ChessUnitTest`), inicializando `heartsLeft` em **`5`** (`UnitTest`), **`4`** (`!isFinalLevel && session.beginner`) ou **`3`** (demais casos);
     - `"userHearts"` se o usuário possui sistema global de corações (`hasUserHearts`);
     - `"unlimitedHearts"` caso contrário (ex.: assinantes Super/Max ou ausência de restrição).
   - Em `"sessionHearts"`, erro reduz `heartsLeft` em `1` (exceto 1º erro em xadrez ou tentativas lenientes de Math).
   - Retentativas imediatas no mesmo card (sem mover ao fim da seção): `Speak`/`ListenSpeak` (`SpeakRetryBlaming`, até `3`), `CharacterWrite` (`CharacterWriteRetryBlaming`, enquanto `numStrokesLeft > 0`), `Chess` (`ChessRetryBlaming`) e `MathChallengeBlob` (`MathRetryBlaming` com `mathIsCloseAnswer` ou `numAttempts >= 2`).
5. **Repetição de questões erradas na mesma sessão:**
   - Em testes com `"sessionHearts"` (`UnitTest`/`SectionTest`), questões erradas **não** são reinseridas.
   - Em lições regulares (`!(0, T.LJ)(session.type)`), quando `!correct && !hasBrokenTts` (exceto `MathChallengeBlob` após `3` tentativas ou tipos `jU`), o reducer (módulo `20426`) clona o exercício com `indicatorType = "PAST_MISTAKE"` e **o insere ao final da subseção corrente (`challengeIdSections[p]`)** via `c.splice(r + 1, 0, l)`, registrando `recycledMistakeIndexToOriginalMistakeIndex[r + 1] = currentIndex`.
   - Para `Listen`, `PartialReverseTranslate` e `Translate`, aplica a função `TK(..., ..., 0.6)` para adaptar/simplificar o recorte focado no trecho errado.
   - Em sessões `Legendary` com `"unlimitedHearts"`, consome itens de `session.mistakesReplacementChallenges` e empurra a questão errada para o final dessa fila.
6. **Condição de término e combo:**
   - `END_SESSION` (módulo `20426`) define `completedWithHeartsRemaining = !endedEarly && !("sessionHearts" === heartsType && heartsLeft <= 0)` e `failed = matchLoss || (!partialXpGiven && sessionHeartsExhausted)`.
   - Combo interno (`currentInLessonStreak` e `maxInLessonStreak`): incrementa a cada acerto não pulado (`g && !d`) e zera no erro (`!d && !g`), alimentando também `coachDuo.currentCorrectStreak` e `coachDuo.currentIncorrectStreak`.

### (b) Onde aparece (evidência)

| Fato | Fonte | Confiança | Classificação |
|---|---|---|---|
| Reducer completo da sessão (`CREATE_SESSION`, `UPDATE_GRADED_CHALLENGE`, `END_SESSION`, reinserção `recycledMistakeIndexToOriginalMistakeIndex`) | `js/app-654eb279.js` — módulo `20426` | Alto | OBSERVADO |
| Limite de `3` tentativas de fala (`p=3`) e mapa de nomes de desafio (`95332`) | `js/app-654eb279.js` — módulo `95332` | Alto | OBSERVADO |
| Tipos de erro de correção (`accent`, `typo`, etc.) | `js/app-654eb279.js` — módulo `83719` | Alto | OBSERVADO |
| Cache e URL de `clientSideGradingConfig` (`108e5` ms) | `js/app-654eb279.js` — módulo `30839` + módulo caller de `requestGradingConfig` | Alto | OBSERVADO |
| Handlers por `ChallengeType` (`grade`, `validate`, `threshold`) | `js/app-654eb279.js` — classes `[w.Sm.*]:new class` | Alto | OBSERVADO |
| Regra `T.LJ` (sessões com `sessionHearts`) e `B` (builder de sessão) | `js/app-654eb279.js` — módulo `65288` | Alto | OBSERVADO |

### (c) Variáveis e regras exatas

- `heartsLeft` inicial (`20426`): `!isFinalLevel && session.beginner ? 4 : type === UnitTest ? 5 : 3`.
- Tentativas máximas em `Speak`/`ListenSpeak`: `l.Tu = 3` (`95332`).
- Tentativas antes de permitir skip em `MathChallengeBlob`: `>= 2` (`MathSkipBlaming`), ou até `3` antes de parar reinserção (`r + 1 >= 3` em `20426`).
- Limiar de similaridade na reciclagem de `Listen` / `Translate` / `PartialReverseTranslate`: `0.6` (`TK(..., ..., .6)` em `20426`).
- TTL do `duo.clientSideGradingConfig`: `108e5` ms (`3` horas).

### (d) O que é inferência ou desconhecido

- **DESCONHECIDO:** número exato de corações globais (`userHearts`, tradicionalmente 5 no app, mas `maxHearts` no estado inicial do player é `0` até hidratação do servidor via `user.health`, `LAC-007`) e tempo exato de recarga de coração no servidor.
- **DESCONHECIDO:** conteúdo interno da função `YK` (algoritmo exato de comparação/normalização usado dentro do módulo importado de correção) e conteúdo remoto de `https://d3kwyfyztuo0xs.cloudfront.net/config/latest/0.9.6` (`LAC-011`).
- **INFERIDO (Alto):** o servidor valida a integridade e persiste `xpGain` final ao processar `PUT /2023-05-23/sessions/{id}`, dado que `xpPromised` é enviado pelo cliente apenas como previsão/promessa e o servidor devolve a sessão gravada (`RECORDED_SESSION`).

---

## Eixo 3 — Sistema de XP, Streak, Metas, Conquistas, Missões e Ligas

### (a) Como funciona

1. **Cálculo de XP (`97106` e `84401`):**
   - **Bônus de combo (`m`):** `bonusXp = Math.ceil(5 * maxInLessonStreak / session.challenges.length)` (até **`5` XP**, concedido quando `enableBonusPoints && completedWithHeartsRemaining`).
   - **`xpPromised` (`q`/`xc` em `97106`):**
     - Nível `isFinalLevel` (ex.: Legendary / desafio final): `40` XP (`O=40`) + `bonusXp` (ou `partialXpGiven` se falhou com XP parcial).
     - Nível de revisão de unidade (`o.$(level)`): `20` XP (`E=20`) + `bonusXp`.
     - Nível já concluído (`state` em `["legendary", "passed"]`) em `Lesson`/`LexemePractice`/`SpacedRepetition`: `5` XP (`F=5`) + `bonusXp`.
     - Practice Hub (`ListeningPractice`, `SpeakingPractice`, `TargetPractice`, `UnitRewind`): `20` XP (`U=20`).
     - `SpecifiedMatchPractice` (Words Practice, `M` em `84401`): `10` XP (`ZS=10`) na primeira conclusão do dia e `5` XP (`KM=5`) nas seguintes no mesmo dia, multiplicado por **`2`** (`M=2`) quando `hasXpBoost` está ativo.
     - Constantes auxiliares observadas em `97106`: `S=10` (lição padrão `Lu=10` referenciada em `23275`), `y=5`, `pu=20`, `aS=20`.
   - **XP Boost (`97106` + `50888`):** `xp_boost_15` dura `9e5` ms (`15` min) e `general_xp_boost` dura `18e5` ms (`30` min), com multiplicador `2x` (`F=2` em `94171`, `M=2` em `97106`).
2. **Streak, Fuso Horário e Congelamento (`93890` + `17135`):**
   - Cada dia possui registro em `xpSummaries[YYYY-MM-DD]`: `{dailyGoalXp, date, frozen, gainedXp, numSessions, repaired, streakExtended, userId}`.
   - Fuso horário calculado a partir de `user.timezoneOffset` (fallback `"-500"` = `"America/New_York"`): `g(offset)` converte `"-500"` em `-5.0` horas; a virada do dia e cálculo de XP dos últimos 7 dias (`v` em `97106`) usam janelas de `86400` segundos ajustadas por `-1 * g(offset) * 3600`.
   - **Extensão (`m3` em `93890`):** mede diferença de dias `u` entre o último dia válido (`streakExtended || frozen || repaired`) e a data do evento. Se `u > 1` ou `currentStreak === null`, reinicia `length = 1`; se `u === 1`, incrementa `length + 1`; se `u === 0`, apenas soma `gainedXp`.
   - **Streak Freeze (`ul` e `KA` em `93890`):** ao detectar dias sem atividade (`o = Math.max(0, daysDiff - 1)`), consome primeiro `society_streak_freeze` e depois `streak_freeze` (válidos somente se `purchaseDate <= lastExtendedDate` no fuso do usuário), marcando os dias cobertos com `frozen: true`. Se os freezes não cobrirem o intervalo até `now` (`gap >= 1`), `currentStreak` vira `null` e é salvo em `previousStreak`.
3. **Metas diárias (`xpGoal`):**
   - Presets de onboarding em `app-654eb279.js`: `Casual = 10`, `Regular = 20`, `Serious = 30`, `Intense = 50` XP.
4. **Conquistas (`84389`):**
   - `13` conquistas cadastradas: `wildfire` (pos 0), `sage` (1), `scholar` (2), `regal` (3), `champion` (4), `sharpshooter` (5), `conqueror` (6), `winner` (7), `legendary` (8), `strategist` (9), `friendly` (10), `overtime` (11), `photogenic` (12). Cada uma possui `tier`, vetor `tierCounts[]` e `count` (completa quando `count >= tierCounts[tier]`).
5. **Missões (`33` + `94171`):**
   - **Diárias:** `3` slots (`DAILY`, `CORE`, `HARD`), geradas via elegibilidade (`Ch` e `n0` em módulo `66238`) e escaladas por `O.difficulty - 1`.
   - **Mensais:** `monthlyChallenge` + emblemas (`badges`, `earnedBadges`).
   - **Amigos (`FRIENDS_QUESTS` em `94171`):** janela semanal configurada por `targetWeekday: 0, targetHour: 17` até `targetWeekday: 2, targetHour: 17`, presente de boost `xp_boost_15_gift` por `20` gemas (`D=20`), `winStreak`, `questPoints` e nudges sociais.
6. **Ligas (`13665` + `app-654eb279.js`):**
   - `10` tiers ordenados (`C`): `bronze` (0), `silver` (1), `gold` (2), `sapphire` (3), `ruby` (4), `emerald` (5), `amethyst` (6), `pearl` (7), `obsidian` (8), `diamond` (9), além do **Torneio Diamante** (`DiamondTournament`, 3 estágios em `A`).
   - Ciclo semanal controlado pelo microserviço `duolingo-leaderboards-prod.duolingo.com`: `contestStart`/`contestEnd`, `registrationStart`/`registrationEnd`, `numSessionsRemainingToUnlock` para entrar, `ruleset` (`cohortSize`, `numPromoted`, `numDemoted`, `numWinners`, `numLosers`, `rewards[]`) e reações sociais em coorte.

### (b) Onde aparece (evidência)

| Fato | Fonte | Confiança | Classificação |
|---|---|---|---|
| Fórmulas de XP (`m`, `q`, `v`, `pe`), constantes (`9e5`, `18e5`, `10`, `20`, `40`, `5`, `2`) | `js/app-654eb279.js` — módulo `97106` e módulo `50888` | Alto | OBSERVADO |
| Cálculo de Streak, `xpSummaries` e consumo de `streak_freeze`/`society_streak_freeze` | `js/app-654eb279.js` — módulo `93890` | Alto | OBSERVADO |
| Conversão de `timezoneOffset` e janelas de `86400` s | `js/app-654eb279.js` — módulo `17135` | Alto | OBSERVADO |
| Presets de meta diária (`Casual=10`, `Regular=20`, `Serious=30`, `Intense=50`) | `js/app-654eb279.js` — enum `y` (onboarding) | Alto | OBSERVADO |
| Lista de `13` conquistas e lógica de tiers | `js/app-654eb279.js` — módulo `84389` | Alto | OBSERVADO |
| Missões diárias (`DAILY`/`CORE`/`HARD`), mensais e Friends Quest | `js/app-654eb279.js` — módulos `33` e `94171` | Alto | OBSERVADO |
| `10` ligas (`bronze`..`diamond`) e schema de coorte | `js/app-654eb279.js` — módulo `13665` e cliente `Va` | Alto | OBSERVADO |

### (c) Variáveis e regras exatas

- `bonusXp = Math.ceil(5 * maxInLessonStreak / challenges.length)` (`97106`).
- `xp_boost_15 = 900000` ms (`15 min`); `general_xp_boost = 1800000` ms (`30 min`); fator `2x`.
- `DailyGoal = { Casual: 10, Regular: 20, Serious: 30, Intense: 50 }` XP.
- `FRIENDS_QUESTS`: `xp_boost_15_gift` = `20` gemas (`D=20`); janelas em `targetHour: 17`, `targetWeekday: 0` e `2`.
- `Leagues`: `10` tiers (`0..9`), desbloqueio após `numSessionsRemainingToUnlock` chegar a `0`.

### (d) O que é inferência ou desconhecido

- **DESCONHECIDO:** valores exatos de `cohortSize` (ex.: 30), `numPromoted` e `numDemoted` por tier específico, bem como o algoritmo de matchmaking de coorte e horário exato de fechamento por região (`LAC-013`, `LAC-016`).
- **DESCONHECIDO:** regra exata de preço/elegibilidade de reparo de streak (`streak-revival`, `repaired: true`) e tabela completa de `tierCounts` das `13` conquistas (enviadas pelo servidor `duolingo-achievements-prod.duolingo.com`, `LAC-015`).
- **INFERIDO (Médio):** bônus de XP no backend para casos não calculados na prévia `q` (ex.: `HardMode`, eventos `Happy Hour`, bônus de velocidade) são somados server-side ao retornar `xpGain` em `PUT /sessions/{id}`.

---

## Eixo 4 — Repetição Espaçada e Dificuldade Adaptativa

### (a) Como funciona

A análise estática rigorosa de `js/app-654eb279.js` (1,1 MB) e dos demais 14 artefatos comprova uma **divisão clara entre mecanismos observáveis no cliente e algoritmos ocultos no servidor**:

**O que É provado no cliente web (`OBSERVADO`):**
1. **Histórico de erros com decaimento por TTL (`mistakeHistory`):** um reducer dedicado mantém um buffer de erros recentes (`challengeGeneratorIdentifier` + `levelId`) obtidos em `Lesson` e `LexemePractice` (apenas online, `!isZombieMode`). Cada item recebe `expirationTimestamp = updateTimestamp + 28 dias` (`2.419.200` s). Quando o usuário acerta esses itens em sessões de revisão (`generatorIdentifiersOfRecentMistakes`), eles são removidos do buffer; itens expirados também são podados.
2. **Inbox de Erros (`/v2/mistakes`):** o cliente consulta até `10` erros na geração de `MistakesReview` (`65288`) ou pagina `10`/`30` no Practice Hub (`84401`), usando operações `ADD`, `RESOLVE_INBOX` e `RESOLVE_LEARNING`.
3. **Sessões de revisão e reforço:** tipos explícitos `SPACED_REPETITION`, `MISTAKES_REVIEW`, `UNIT_REWIND` (sorteio entre últimas `3` unidades), `TARGET_PRACTICE` (sorteio entre últimas `10` skills), `personalized_practice` (seção da trilha mapeada para `CHAMPION`) e marcadores `ChallengeIndicator` (`WEAK_WORD`, `PAST_MISTAKE`, `REVIEW_CHALLENGE`, `REVIEW_CONCEPT`, `HARD_CHALLENGE`).
4. **Progresso adaptativo intrassessão (`strength`):** estado `strength` (`0..1`) inicia em `0` e avança em passos proporcionais a `1 / (challengeIdSections.length * section.length) / steps` ou via `MATH_TUTOR_MILESTONE_COMPLETE` (`strength + (1 - strength) / (milestonesRemaining + 1)`).
5. **Nudge adaptativo em teste de nivelamento (`EasierLessonNudge`):** regra determinística client-side no módulo `20426` (`D`) oferece versão mais fácil do teste quando o aprendiz erra na sequência após pelo menos 5 questões e taxa de acerto `<= 50%`.
6. **Geração sequencial `DELPHI` (`bq:delphi`):** para cursos elegíveis (`nl-NL` e `sv` em `_` do módulo `65288`), o cliente registra cada interação em `localStorage` (`duo.delphi.history.<userId>.<courseId>`, máximo de `400` eventos) e envia esse histórico a `/v1/next_n_challenges` (`n` entre `1` e `50`) para receber desafios adaptados dinamicamente.

**O que reside APENAS no backend (`DESCONHECIDO`):**
- Busca literal em todo o bundle (`birdbrain`, `half_life`, `hlr`) retornou **`0` ocorrências**. Nenhum modelo estatístico de meia-vida de memória (HLR), curva de esquecimento, cálculo de probabilidade de acerto (Birdbrain) ou algoritmo TRI de nivelamento existe no bundle web público.

### (b) Onde aparece (evidência)

| Fato | Fonte | Confiança | Classificação |
|---|---|---|---|
| Reducer `mistakeHistory` com `ttl = 28 dias` (`L.dz({days:28})`) | `js/app-654eb279.js` — módulo de `mistakeHistory` (`P`, `A`, `O`, `N`, `x`) | Alto | OBSERVADO |
| Regra `EasierLessonNudge` (`D`) | `js/app-654eb279.js` — módulo `20426` (`D=e=>...`) | Alto | OBSERVADO |
| Histórico DELPHI (`400` itens) e `nextNChallenges` (`1..50`) | `js/app-654eb279.js` — módulos `65288` (`_`) e `16559` (`Nt`) | Alto | OBSERVADO |
| `MistakesReview` (`countLimit: 10`, `/v2/mistakes`) e `UnitRewind`/`TargetPractice` | `js/app-654eb279.js` — módulos `65288` e `84401` | Alto | OBSERVADO |
| Ausência de `birdbrain` / `half_life` / `hlr` no bundle web | Varredura integral em `js/app-654eb279.js` (`0` ocorrências) | Alto | OBSERVADO (ausência no cliente) / DESCONHECIDO (lógica no backend) |

### (c) Variáveis e regras exatas

- `mistakeHistory` TTL: `A = (0, L.dz)({ days: 28 })` = `2.419.200` s.
- `EasierLessonNudge`: `"placement" === sessionRouteParams?.type && numChallengesAnswered >= 5 && coachDuo.currentIncorrectStreak >= 1 && (numChallengesCorrect / numChallengesAnswered) <= 0.5 && !hasShownEasierLessonNudge`.
- `DELPHI` buffer local: `a.slice(-400)` (`400` registros por `(userId, courseId)`).
- `DELPHI` tamanho de lote solicitado: `Math.min(Math.max(e.challenges.length, 1), 50)`.
- `MistakesReview` limite de busca: `countLimit: 10` (e `v=10`, `f=30` no Practice Hub).

### (d) O que é inferência ou desconhecido

- **DESCONHECIDO:** algoritmos internos do backend (ex.: HLR / Birdbrain / parâmetros de meia-vida lexical, escolha de `adaptiveChallenges` e `adaptiveInterleavedChallenges`, e critério exato de seleção de salto no `Placement` / `UnitTest`, `LAC-010`, `LAC-014`).
- **INFERIDO (Médio):** o cliente atua essencialmente como coletor de sinais (`timeTaken`, `correct`, `skipped`, `hintsShown`, `challengeAttemptCounts`, `duo.delphi.history.*`) e executor da fila enviada pelo servidor, com adaptação local restrita à reciclagem de erros na seção e ao `EasierLessonNudge`.

---

## Eixo 5 — Persistência Local e Sincronização

### (a) Como funciona

1. **IndexedDB (`duolingo`, versão `9`):**
   - **`prefetchedSessions`:** durante navegação online na trilha, o pré-buscador baixa antecipadamente até **`8` níveis à frente** (parando antes do 2º baú `"chest"` para evitar avanço além do marco). Para nós `"story"` em modo `"listen"`, grava ambas as variantes `"listen"` e `"read"`.
   - **`submittableRequests` (`autoIncrement: true`):** fila persistente de mutações pendentes criadas offline ou em falha temporária, tipadas em `6` categorias: `"experiment-treatment"`, `"goals-progress"`, `"remove-heart"`, `"reward"`, `"session"`, `"story"`.
2. **`localStorage` e `sessionStorage` (`30839`):**
   - O enum `Qt` define **26 chaves `duo.*`** (incluindo `duo.state` com compressão `CompressionStream("gzip")` + codificação textual `80231`, `duo.delphi.history.*`, `duo.clientSideGradingConfig`, `duo.dailyQuests`, `duo.disableZombieMode`, `duo.darkMode`, `duo.friendsQuestNextStart`, `duo.lastSeenMonthlyChallengeId`).
   - Quando `localStorage` falha ou está bloqueado, degrada graciosamente para um `Map` em memória (`memoryStorage`).
3. **Comportamento offline ("Zombie Mode"):**
   - Listeners globais em `window` (`"offline"` / `"online"`) despacham `GO_OFFLINE` e `COME_ONLINE` no Redux (`ui.online`).
   - Em modo offline (`isZombieMode`), o builder `65288` lê apenas de `prefetchedSessions`; se não houver sessão em cache, lança `Error("Cannot fetch a new session in Zombie mode")`.
   - Ao concluir uma lição offline, o módulo `99644` (`_u`) aplica atualização otimista local em `path` e `pathSectioned` para tipos suportados (`Lesson`, `Legendary*`, `LexemePractice`, `LevelReview`, `SpacedRepetition`, `Alphabet*`, `story`, `UnitReview`), lançando erro explícito para demais tipos (`"Offline path update not implemented for session type ..."`), e grava a conclusão em `submittableRequests`.
4. **Sincronização, Retry e Idempotência (`Or` + `SYNC_STORED_PROGRESS`):**
   - Ao voltar online (ou inicializar online), `SYNC_STORED_PROGRESS` percorre `submittableRequests` em ordem e executa cada item (ex.: `sessionSubmit`, `sendBatchUpdate`, `removeHeart`, `consumeReward`, `postStoryComplete`), apagando o registro apenas após conclusão bem-sucedida (ou cancelamento não abortado) e disparando refresh completo do estado do usuário (`eY()`).
   - `PUT /2023-05-23/sessions/{id}` (`Or`) envia o cabeçalho **`Idempotency-Key: <session.id>`**, `timeout: 10000` ms, trata `HTTP 202` como processamento pendente (`throw Error("Session has been accepted but not yet processed.")`) e aplica backoff exponencial com jitter `250 * 2**(tentativa - 1) * (0.75 + 2 * Math.random() * 0.25)` por até `240000` ms (`4` minutos), interrompendo imediatamente caso o erro HTTP não seja `5xx` ou o servidor responda com header `no-retry`.

### (b) Onde aparece (evidência)

| Fato | Fonte | Confiança | Classificação |
|---|---|---|---|
| Schema IndexedDB `"duolingo"` v9 (`prefetchedSessions`, `submittableRequests`) | `js/app-654eb279.js` — módulo do banco (`l="duolingo"`, `upgrade:g`) | Alto | OBSERVADO |
| Pré-busca de até `8` níveis (`8 === a.length`, regra de `"chest"`) | `js/app-654eb279.js` — componente de prefetch (`prefetch_sessions_end`) | Alto | OBSERVADO |
| Enum `Qt` (`26` chaves `duo.*`), compressão `gzip` e `memoryStorage` | `js/app-654eb279.js` — módulo `30839` | Alto | OBSERVADO |
| Atualização otimista offline da trilha e tipos suportados | `js/app-654eb279.js` — módulo `99644` (`_u`) | Alto | OBSERVADO |
| Fila `SYNC_STORED_PROGRESS` e handlers por `a.type` | `js/app-654eb279.js` — módulo de sincronização offline | Alto | OBSERVADO |
| `Idempotency-Key`, `timeout: 10000`, `202`, backoff exponencial até `240000` ms e `no-retry` | `js/app-654eb279.js` — função `Or` | Alto | OBSERVADO |

### (c) Variáveis e regras exatas

- IndexedDB: nome `"duolingo"`, versão `9`, stores `prefetchedSessions` e `submittableRequests` (`autoIncrement: true`).
- Limite de pré-busca: `8` níveis (ou até antes do 2º `"chest"`).
- `PUT /2023-05-23/sessions/{id}`: `timeout = 10000` ms, header `Idempotency-Key: e.id`, backoff `250 * 2**(e-1) * (.75 + 2 * Math.random() * .25)`, teto temporal `240000` ms (`24e4`).

### (d) O que é inferência ou desconhecido

- **DESCONHECIDO:** janela exata de validade (`re.stale`) usada para expirar entradas de `prefetchedSessions` (não inspecionada integralmente no módulo `w` de cache) e estratégia de resolução de conflitos no backend caso duas sessões offline antigas modifiquem o mesmo nó ou streak após mudança de dia (`LAC-017`).
- **DESCONHECIDO:** persistência offline nativa no APK Android (SQLite/Room e download completo de cursos para assinantes, `LAC-008`).
