# Fase 3 — Aprofundamento Técnico de Monetização via REA (`docs/03-monetizacao.md`)

Data da análise: 2026-12-02 (local: `America/Sao_Paulo`)
Agente responsável: `re-monetization` (Fase 3 — Aprofundamento de Monetização)
Base de artefatos analisada: `/tmp/rea-duolingo-study/web-app/` (`15` arquivos públicos coletados passivamente na Fase 1A; SHA-256 do diretório: `edcf25dd7a7eb7733d16958ddce6ed0db3a256dff46781a42c5f62c7c01fc5fa`), evidências REA `ev_74d2c3053843a9eb6e79c699f474285068aa186c0fb33905ae935443c61b477b`, `ev_b919473edbf73cac47908f2bde8b0bf1afbccadb0d9f3f6050c91163730f27dd` e `ev_87a584e0d90fc86a88916e8ca7278ab715b5e269b4ef69629aa63ad4b8115fd4`, além de inspeção estática direta dos chunks JS descomprimidos.

> **Convenção epistêmica:** toda afirmação neste documento traz explicitamente **Fonte** (arquivo/chunk/módulo Webpack/símbolo ou evidência REA), **Confiança** (`Alto` / `Médio` / `Baixo`) e **Classificação** (`OBSERVADO` / `INFERIDO` / `DESCONHECIDO`). Nenhuma métrica comercial, custo, prazo de desenvolvimento ou dado pessoal foi coletado ou prometido (Regra 4), e nenhum mecanismo de pagamento, autenticação ou paywall foi executado ou contornado.

---

## Eixo 1 — Economia Interna (Moedas, Vidas, Loja e Consumíveis)

### 1.1 Moeda Virtual (`gems` / `XGM` e legado `lingots`)

| Aspecto | Achado técnico | Fonte | Confiança | Classificação |
|---|---|---|---|---|
| Estrutura no estado do usuário | `user.gemsConfig` inicializado com `{ gems: 0, gemsPerSkill: 0 }`; compras bem-sucedidas subtraem `t.item.purchasePrice * purchaseQuantity` via ação `PURCHASE_ITEM` (`status === "SUCCESS"`). Ações dedicadas (`UPDATE_USER_GEMS`, `CONSUME_FRIENDS_QUEST_GEMS`) atualizam o saldo localmente. | `js/app-654eb279.js` — módulo `71279` (reducers `user` e `items`) | Alto | OBSERVADO |
| Código de moeda da loja | Itens de recarga de vidas em módulo `1` declaram `currencyType: "XGM"`. O termo legado `lingots` ainda aparece em campos de pontuação de ligas (`lingots` no calculador de recompensa do ranking) e IDs de teste/telemetria (`legendary-paywall-lingots-cta`, `lingot-menu`, `lingot-stat`). | `js/app-654eb279.js` — módulos `1`, `13665` (ligas) e enum de seletores UI | Alto | OBSERVADO |
| Fontes de ganho observadas no cliente | (1) Baús da trilha (`level.type === "chest"`), (2) recompensas de Missões Diárias (`DAILY_GOAL_DOUBLE` / `CONSUME_DAILY_QUEST_REWARD`), (3) Friends Quests (`FRIENDS_QUEST_GEMS` / `CONSUME_FRIENDS_QUEST_GEMS`), (4) recompensas de encerramento de Liga (`rewards[]` -> `lingots` na função do módulo `13665`), e (5) presentes/milestones de `streak_freeze` (`RECEIVE_GIFT` com `isFree: true`). | `js/app-654eb279.js` — módulos `9249`, `71279`, `13665`; `js/path-7557091b.js` | Alto | OBSERVADO |
| Sumidouros (gastos) observados no cliente | Compra de itens na loja via `POST /2023-05-23/users/{id}/shop-items` (com `Idempotency-Key` e retry `1` vez em `5xx` salvo `no-retry`): `streak_freeze`, `health_refill` / `health_refill_reactive` / `health_refill_partial_1..4`, entrada em modo Lendário com gemas (`LEGENDARY_WITH_GEMS`), reparo de ofensiva em gemas (`streak_repair_gems`), tentativa final de nível (`final_level_attempt`) e envio de presente de boost em Friends Quest (`POST /users/{purchasingId}/gifts/{receivingId}` com `xp_boost_15_gift` = **`20` gemas**). | `js/app-654eb279.js` — módulos `1`, `9249`, `16559`, `18201`, `39837`, `51551`, `94171` | Alto | OBSERVADO |

### 1.2 Vidas / Corações (`heartsState`) e Sistema de Energia (`energy-info`)

| Aspecto | Regra / Constante observada | Fonte | Confiança | Classificação |
|---|---|---|---|---|
| Estado inicial de `heartsState` | `{ eligibleForFreeRefill: false, healthEnabled: false, hearts: 5, maxHearts: 5, nextHeartRefillTimestampMs: undefined, secondsPerHeartSegment: 18000, unlimitedHeartsAvailable: false, unlimitedHeartsShieldIsOff: false }`. | `js/app-654eb279.js` — módulo `71279` (reducer `heartsState`) | Alto | OBSERVADO |
| Hidratação via servidor | Na carga do usuário (`UPDATE_USER`), o campo `T.health` despacha `UPDATE_HEARTS_STATE`, definindo `nextHeartRefillTimestampMs = currentTimestampMs + 1000 * secondsUntilNextHeartSegment` (função `G`). | `js/app-654eb279.js` — módulos `86518` e `71279` | Alto | OBSERVADO |
| Capacidade padrão e regeneração | `maxHearts` padrão no reducer = **`5`**; `secondsPerHeartSegment` padrão = **`18000` segundos** (**`5` horas** por segmento/coração), formatado por `_u` (`1`) em horas (`25240`), minutos (`25241`) ou segundos (`25242`). Ao perder 1 coração quando `hearts === maxHearts` (`DECREMENT_ONE_HEART`), inicia o cronômetro de `secondsPerHeartSegment`. | `js/app-654eb279.js` — módulos `1` e `71279` | Alto | OBSERVADO |
| Consumo de coração em erro | O cliente envia `PUT /2023-05-23/users/{id}/remove-heart` (enfileirado em `submittableRequests` como `"remove-heart"` se estiver em Zombie Mode offline). Dentro da sessão (`20426`), diferencia `"sessionHearts"` (para `UnitTest`/`SectionTest`), `"userHearts"` (vidas globais) e `"unlimitedHearts"`. | `js/app-654eb279.js` — módulos `15879`, `16559`, `20426` | Alto | OBSERVADO |
| Recarga em gemas (`health_refill*`) | Módulo `1` define objetos fallback de loja (caso não sobrepostos pelo catálogo remoto): `health_refill` = **`350` gemas** (`e_`), `health_refill_reactive` (quando zera) = **`450` gemas** (`In`), `health_refill` gratuito = **`0` gemas** (`mE`) quando `PH(user)` é verdadeiro (`user.sessionCount < 3` ou flag `debugFreeHeartRefill`). O reducer `71279` também suporta `health_refill_discounted` (enche `maxHearts`) e `health_refill_partial_1`..`health_refill_partial_4` (recupera `1..4` corações). | `js/app-654eb279.js` — módulos `1` e `71279` | Alto | OBSERVADO |
| Prática para recuperar vidas (`earnback`) | O guarda de rota `4293` (`js/session-a04d9575.js`) verifica `m` (`74462.LG`, indicando 0 corações sob restrição de vidas) e bloqueia entrada em nós normais, **exceto** nós `b` ou quando `location.state?.session?.via === "earnback"` (sessão de prática para ganhar corações). A UI de modal `EmptyHearts` (`tl.EmptyHearts`) e a rota `/practice` suportam esse fluxo. | `js/session-a04d9575.js` — módulo `4293`; `js/path-7557091b.js`; `js/app-654eb279.js` (`35160`) | Alto | OBSERVADO |
| Endpoint de Energia (`energy-info`) | O cliente HTTP `16559` expõe `GET /2023-05-23/users/{id}/energy-info` (`pi`). Entretanto, não há reducer ou UI detalhada consumindo mecânica de "energia por exercício" nos 15 artefatos web inspecionados (provavelmente em fase de experimento/chunk sob demanda ou rollout mobile). | `js/app-654eb279.js` — módulo `16559` (`pi`) | Alto | OBSERVADO (endpoint) / DESCONHECIDO (regras completas no servidor/mobile) |

### 1.3 Demais Itens de Loja, Preços, Limites e Cooldowns Observáveis

| Item / Recurso | ID no cliente | Preço / Limite / Cooldown observado | Fonte | Confiança | Classificação |
|---|---|---|---|---|---|
| **Streak Freeze** | `streak_freeze` | Limite máximo de estoque padrão = **`2`** (`SG = 2` em `51551`); limiar mínimo de gemas usado na checagem de oferta = **`200` gemas** (`Fk = 200` em `51551` e `4060`). Pode ser concedido gratuitamente em marcos via `giftStreakFreeze` (`isFree: true`). | `js/app-654eb279.js` — módulos `4060`, `9249`, `51551` | Alto | OBSERVADO |
| **Streak Freeze da Streak Society** | `society_streak_freeze` e `society_streak_freeze_refill` | Recarrega automaticamente `society_streak_freeze` até `t.maxQuantity` e `streak_freeze` até `SG = 2` quando `REFILL_SOCIETY_STREAK_FREEZES` é despachado; consumido **antes** do `streak_freeze` comum no cálculo de streak (`93890`). | `js/app-654eb279.js` — módulos `71279` e `93890` | Alto | OBSERVADO |
| **XP Boost (15 min / 30 min)** | `xp_boost_15` e `general_xp_boost` | Multiplicador **`2x`** (`M = 2` em `97106`, `F = 2` em `94171`); duração fixa de **`900.000` ms (`15` min)** para `xp_boost_15` e **`1.800.000` ms (`30` min)** para `general_xp_boost` (`50888` + `97106`). | `js/app-654eb279.js` — módulos `50888`, `94171`, `97106` | Alto | OBSERVADO |
| **Presente de XP Boost (Friends Quest)** | `xp_boost_15_gift` | Custo fixo exibido no cliente = **`20` gemas** (`D = 20` em `94171`); enviado via `POST /users/{purchasingId}/gifts/{receivingId}`. | `js/app-654eb279.js` — módulos `94171` (`D=20`, `x`) e `16559` (`Qr`) | Alto | OBSERVADO |
| **Reparo de Ofensiva** | `streak_repair_gems` e `streak_repair_instant` | `streak_repair_instant` vem em `shop.in_app_purchase` (compra monetária); `streak_repair_gems` em gemas; alternativa gratuita via missões de *earnback* (`TT(length)`: `<=10` dias -> **`3` sessões**, `<=30` -> **`4`**, `<=100` -> **`5`**, `>100` -> **`6`** sessões). | `js/app-654eb279.js` — módulo `39837` | Alto | OBSERVADO |
| **Tentativa Final / Lendário** | `final_level_attempt` e modal `LEGENDARY_WITH_GEMS` | Referenciado em `51551.cy` (`shop.misc.final_level_attempt`) e no drawer `LEGENDARY_WITH_GEMS` (chunk sob demanda `4800`, módulo `71347`). Preço exato por nível vem do catálogo dinâmico `GET /shop-items` (`LAC-012`). | `js/app-654eb279.js` — módulos `18201`, `51551` | Alto (existência) / Baixo (preço dinâmico) | OBSERVADO (estrutura) / DESCONHECIDO (preço fixo, vem de `/shop-items`) |
| **Aposta de Ofensiva** | `wagerDay` (campo em `shopItems`) | Campo `wagerDay` solicitado em `GET /users/{id}?fields=shopItems{...,wagerDay}`. Lógica detalhada do item *Double or Nothing* não aparece nos chunks principais carregados. | `js/app-654eb279.js` — módulo `16559` (`zr`) | Médio | OBSERVADO (campo) / DESCONHECIDO (regras completas) |

**O que permanece `DESCONHECIDO` no Eixo 1:** os valores completos de preço e descontos retornados em runtime por `GET /2023-05-23/shop-items` (ex.: custo em gemas de `streak_freeze` fora do limiar `200`, custo unitário de `LEGENDARY_WITH_GEMS` e `streak_repair_gems`, e valores regionais de `streak_repair_instant` — ver `LAC-012` e `LAC-019`).

---

## Eixo 2 — Assinaturas, Tiers e Resolução de Entitlements

### 2.1 Tiers e Produtos Observados

| Tier / Plano | Item no inventário (`Ga` em `16559`) | `packageName` / `subscriberLevel` | O que desbloqueia no cliente web | Fonte | Confiança | Classificação |
|---|---|---|---|---|---|---|
| **Super Duolingo** (`OneMonth`, `TwelveMonth`) | `premium_subscription` (`Ga.SUPER`) | `"Super Duolingo Monthly Plan"`, `"Super Individual Annual Plan"` (`64220`, `65330`), `subscriberLevel: "PREMIUM"` | Sem anúncios AdSense (`k` em `51827` retorna `null` se `user.hasPlus`), corações ilimitados (`heartsGroupType = "premium"` com escudo alternável `unlimitedHeartsShieldIsOff`), acesso a `/practice-hub` e subrotas `/mistakes`, `/stories`, `/words` (guarda `50565`), e entrada gratuita em níveis Lendários (sem cobrar gemas — `INFERIDO` pelo contraste com `LEGENDARY_WITH_GEMS` e ausência de bloqueio em `hasPlus`). | `js/app-654eb279.js` (`1`, `16559`, `32499`, `51827`, `74462`), `js/session-a04d9575.js` (`50565`), `js/9819-f5176ffb.js` | Alto | OBSERVADO (flags/guards) / INFERIDO (isenção de gemas em Lendário) |
| **Super Family** (`FamilyPlan`) | `premium_subscription` com `familyPlanInfo` | `"Super Family Annual Plan"` (`65332`), `isFamilyPlan: true` | Mesmos benefícios do Super para gerente (`ownerId`) + `secondaryMembers` + convites (`inviteToken`, `pendingInvites`, link `invite.duolingo.com/family-plan/{token}` e convite direto in-app para amigos que não tenham assinatura ativa). | `js/app-654eb279.js` (`16559`, `32499`), `js/settingsPage-7a760a40.js` (`13299`, `69243`), `js/9819-f5176ffb.js` | Alto | OBSERVADO |
| **Duolingo Max / Max Family** | `gold_subscription` (`Ga.MAX`) | `"Duolingo Max"`, `"Max Individual Annual Plan"`, `"Max Family Annual Plan"` (`42060`, `65333`, `65334`), `packageName` em `["Max", "Max Family"]`, `subscriberLevel: "GOLD"` | Inclui `hasPlus` / benefícios Super (`74541.l1` retorna `alreadyHasMax`, `42659.ce` faz fallback `premium_subscription ?? gold_subscription`), além de recursos de IA como **Explain My Answer** (`ema_button_show`/`tap`/`close`/`continue` observados no curso de Math em `app-654eb279.js`) e layout dedicado `DUOLINGO_MAX_MVP` no catálogo. Recursos nativos mobile como *Video Call* / *Roleplay* não aparecem implementados nos 15 artefatos web (`LAC-008`). | `js/app-654eb279.js` (`16559`, `32499`, `42659`, `74541`, `80164`, módulo Math `ema_*`), `js/settingsPage-7a760a40.js`, `js/9819-f5176ffb.js` | Alto | OBSERVADO (web/Max MVP/EMA) / DESCONHECIDO (Video Call/Roleplay mobile) |
| **Preview / Trial Imersivo** | `immersive_subscription` (`Ga.IMMERSIVE_SUPER`) | `com.duolingo.immersive_free_trial_subscription` (`32499.tJ`) | Concedido temporariamente em marcos (`streak === 7` ou múltiplo de `50` em `51827.G`); permite usar Practice Hub (`50565`), mas mantém elegibilidade a comprar Super/Trial (`80164.gb` retorna `"eligibleFreeTrial"` ou `"eligible"` e `32499.X0` exclui apenas `schools_pro_subscription` e `immersive_subscription` de certas ofertas, não bloqueando upgrade definitivo). | `js/app-654eb279.js` (`16559`, `32499`, `42659`, `51827`, `80164`) | Alto | OBSERVADO |
| **Schools / Pré-pago / Bango / B2B** | `schools_pro_subscription`, `PREPAID`, `B2B_UNIVERSAL_CLOCK`, Bango | `renewer` em `DUOLINGO_SCHOOLS`, `PREPAID`, `IMMERSIVE_PLUS`, `APPLE`, `GOOGLE_PLAY`, `DUOLINGO` (Stripe), `NONE` | Usuários em sala de aula (`joinedClassroomIds` não vazio ou `shouldPreventMonetizationForSchoolsUser === true`) têm monetização/anúncios bloqueados (`20028.Ye` + `32499.X0` + `51827.k`) e corações ilimitados sob `heartsGroupType = "schools"`. Códigos pré-pagos (`com.duolingo.subscription.premium.prepaid`), B2B Universal Clock (`com.duolingo.subscription.premium.b2b_universal_clock`), cupons (`/plus-coupon-codes/{code}`), convites Bango (`/bango/invite/{token}`, `/activate-bango-subscription`) e `referral-passes` (`super_14d`) também ativam entitlements. | `js/app-654eb279.js` (`1`, `16559`, `20028`, `32499`, `59604`) | Alto | OBSERVADO |

### 2.2 Como o Cliente Decide o "Estado de Entitlement" (Conceitual)

No cliente web, o estado de entitlement é derivado por uma composição determinística de `user`, `items.inventory`, `items.subscriptions` e flags de debug — **sempre hidratado pelo backend** (`GET /2023-05-23/users/{id}`):

1. **Fonte primária de assinatura (`42659` + `74541`):**
   - Seletores leem `items.inventory.premium_subscription`, `items.inventory.gold_subscription` e `items.inventory.immersive_subscription`.
   - `user.hasPlus` (booleano no modelo `User`) atua como sinal rápido global para remover anúncios AdSense (`51827.k`), exibir badge Super (`4060.plusBadge`) e liberar acessos protegidos (`session-a04d9575.js` módulo `50565` libera `/practice-hub` se `user.hasPlus` for verdadeiro OU se `80164.gb` retornar `"alreadyHasSuper"` / `"alreadyHasMax"`).
2. **Máquina de estados de elegibilidade (`80164.gb` + `32499.Wt/X0`):**
   - Se usuário não está logado ou é *trial user* (`!user.username`, `20028.pN`): retorna `"eligibleFreeTrial"`.
   - Se possui `immersive_subscription`: retorna `"eligibleFreeTrial"` (se catálogo tiver trial) ou `"eligible"`.
   - Se possui `premium_subscription` ou `gold_subscription` (`74541.l1`): retorna `"alreadyHasSuper"` ou `"alreadyHasMax"`.
   - Se não possui assinatura (`32499.Wt` = `!premium && !gold && !trialUser`) e passa `32499.X0` (`!shouldPreventMonetizationForSchoolsUser && !schools_pro_subscription && !immersive_subscription && !window.duo.disableMonetization && plans.length > 0`): retorna `"eligibleFreeTrial"` ou `"eligible"`; se inelegível e possui assinatura sem `immersive` com código resgatável, `"eligibleToRedeem"`, caso contrário `"ineligible"`.
3. **Resolução do regime de vidas (`1.Ef` + `74462.su/sJ/MQ/LG`):**
   - Ordem exata de precedência em `1.Ef(user, heartsState, hasPlus, currentCourse)`:
     1. Override debug `heartsGroupType` (se válido em `["premium", "schools", "beta course", "revenue paused", "free"]`);
     2. `hasPlus === true` -> `"premium"`;
     3. `shouldPreventMonetizationForSchoolsUser === true` (`20028.Ye`) -> `"schools"`;
     4. `heartsState.unlimitedHeartsAvailable === true` -> `"revenue paused"`;
     5. Curso em beta (`67116.TS(currentCourse)`) -> `"beta course"`;
     6. Caso contrário -> `"free"`.
   - `74462.sJ` permite ao assinante alternar o escudo de corações ilimitados (`unlimitedHeartsShieldIsOff`); quando `heartsGroupType === "free"` (ou escudo desligado) e `hearts <= 0`, `74462.LG` bloqueia lições normais (`4293`).
4. **Checkout Web via Stripe (`25062` + `16559`):**
   - Carrega Stripe Elements (`pk_live_*` para `Duolingo` e `Duolingo Schools`, ou `pk_test_*` com `debugStripe`) com `advancedFraudSignals: false` e Apple Pay / PaymentRequest API (`25062.Rg`).
   - Fluxo de endpoints: `GET /users/{id}/subscription-catalog` (envia `billingCountryCode`, `vendor=VENDOR_STRIPE`, `supportedLayouts` em `STANDARD`, `NEW_YEARS_2027`, `DUOLINGO_MAX_MVP`, `THIRTY_DAY_WINBACK`) -> `POST /users/{id}/payment-methods` / `create-setup` / `attach-payment-method` -> `POST /users/{id}/create-order` (com `Idempotency-Key`, `couponCode`, `productId`, `stripeAccount`, `vendor: "VENDOR_STRIPE"`) -> `POST /purchase-subscription-preview` para upgrade/crossgrade (`Max`).

---

## Eixo 3 — Anúncios (Rede Externa e House Ads Internos)

### 3.1 Rede Externa: Google AdSense (`51827`)

| Dimensão | Comportamento observado | Fonte | Confiança | Classificação |
|---|---|---|---|---|
| Provedor e script | Google AdSense carregado sob demanda via `//pagead2.googlesyndication.com/pagead/js/adsbygoogle.js` (`51827.f`). | `js/app-654eb279.js` — módulo `51827` | Alto | OBSERVADO |
| Slots disponíveis (`ZD`) | Exatamente **2 slots** no enum `s`: `"SESSION_END"` (fim de lição) e `"TREE"` (trilha/home). | `js/app-654eb279.js` — módulo `51827` (`s.SessionEnd`, `s.Tree`) | Alto | OBSERVADO |
| Configuração dinâmica | `user.adsConfig.units[placement]` fornece `{ id: "<client>/<slot>", familySafe: boolean }`. | `js/app-654eb279.js` — módulo `51827` (`k`) | Alto | OBSERVADO |
| Regras estritas de elegibilidade (`51827.k`) | Retorna `null` (não exibe anúncio) se **qualquer** condição falhar: (1) flag `disableAds`, (2) URL decodificada contém `@`, (3) `isTrialUser` (`!user.username`), (4) `user.adsConfig.units` ausente ou `unit.id === ""`, (5) **`user.hasPlus === true`**, (6) usuário `AGE_RESTRICTED` ou em sala de aula (`joinedClassroomIds` não vazio) e `!unit.familySafe`, (7) experimento `"ads_web_network_ads_disable_test"` retornar `"experiment"`. | `js/app-654eb279.js` — módulo `51827` (`k`) e `20028` | Alto | OBSERVADO |
| Personalização e Privacidade (LGPD/GDPR/OneTrust) | Se logado, lê `"DISABLE_PERSONALIZED_ADS"` em `user.privacySettings`; se deslogado, lê categoria `"targeting"` do OneTrust (`74971.Xb("targeting")`). Define `window.adsbygoogle.requestNonPersonalizedAds = 1` (não personalizado) ou `0` antes do `.push({})`. | `js/app-654eb279.js` — módulo `51827` (`E`, `I`) | Alto | OBSERVADO |
| Formatos web vs. mobile | Na web pública observada, AdSense opera apenas como **banner** (`ad_type: "banner"`, `ad_network: "adsense"` em `51827.OE`). Formatos de vídeo recompensado (*rewarded video*) para ganhar gemas/corações não foram observados no bundle web (`LAC-008`). | `js/app-654eb279.js` — módulo `51827` (`T`) | Alto | OBSERVADO (banner web) / DESCONHECIDO (rewarded video no APK) |

### 3.2 House Ads Internos (Upsells de Assinatura no Fim de Lição — `51827`)

| Formato interno | Chave `localStorage` | Regra exata de elegibilidade e frequência | Fonte | Confiança | Classificação |
|---|---|---|---|---|---|
| **Base comum (`F`)** | — | Exige `(0, p.X0)(items, user)` verdadeiro, `isDesktop === true`, `!isTrialUser(user)` e conta com **mais de `48` horas** (`1000 * creationDate <= Date.now() - 172800000`). | `js/app-654eb279.js` — módulo `51827` (`F`) | Alto | OBSERVADO |
| **Super Banner Padrão (`M`)** | `duo.internalAds.sessionEnd.plus` | `F` verdadeiro; exibe se `showCount === 0` **ou** `Date.now() > lastShowTimestamp + min(showCount, 7) * 86400 * 1000` (cooldown crescente de `1` até o teto de **`7` dias**). | `js/app-654eb279.js` — módulo `51827` (`O`, `M`) | Alto | OBSERVADO |
| **Super Video Promo (`U`)** | `duo.internalAds.sessionEnd.superVideo` | `F` verdadeiro; se houver desconto New Year's ativo (`67280.Ay`), exibe imediatamente. Caso contrário, não exibe em sessões consecutivas (`lastSessionCount !== sessionCount - 1`) e dispara quando `sessionCount - standard.lastSessionCount === 2` **ou** (`diff >= 5 && Math.random() < 0.1`). | `js/app-654eb279.js` — módulo `51827` (`O`, `U`) | Alto | OBSERVADO |
| **Immersive Free Trial (`G`)** | — | Exige `X0(items, user)`, presença de `com.duolingo.immersive_free_trial_subscription` em `shop.in_app_purchase`, `isDesktop`, `!isTrialUser` e **ofensiva atual igual a `7` ou múltiplo de `50`** (`r === 7 || (r > 0 && r % 50 === 0)`). | `js/app-654eb279.js` — módulo `51827` (`G`) | Alto | OBSERVADO |
| **Practice Hub Promo (`j`)** | `duo.internalAds.sessionEnd.practiceHubPromo` | Exige `X0(items, user)`, trilha com >=1 skill (`84401.Hk`), `showCount === 0` **ou** cooldown de **`5` dias** (`(0,i.dz)({days:5})*1000`) com `subtypesShown.length < 4` (até 4 variações). | `js/app-654eb279.js` — módulo `51827` (`j`) e `84401` (`Hk`) | Alto | OBSERVADO |

---

## Eixo 4 — Paywalls, Upsells e Padrão Estrutural de CTAs

### 4.1 Momentos e Gatilhos Comportamentais Observados

1. **Esgotamento de Corações (`0` corações / `EMPTY_HEARTS`):**
   - Disparado em tentativa de iniciar sessão na trilha (`path-7557091b.js` @2480: `healthContext: "session_start"` abre `tl.EmptyHearts`) ou durante falha/erro sem vidas.
   - Oferece: (a) recarga reativa em gemas (`health_refill_reactive` = `450` gemas vs. `health_refill` = `350` ou `0` se `sessionCount < 3`), (b) prática *earnback* (`via: "earnback"` em `session-a04d9575.js`), ou (c) assinatura Super (`PremiumPurchase`).
2. **Fim de Lição (momento de alta dopamina):**
   - Exibe AdSense `SESSION_END` (se elegível) **ou** House Ads internos (`standard`, `super-video`, `practice-hub-promo`, `immersive_free_trial_subscription` nos marcos de streak `7` e `% 50`).
3. **Perda de Ofensiva (`streakRepairOffer` / `/streak-revival` / `STREAK_EARNBACK`):**
   - `4060.streakRepairOffer`: ativo em cursos de idioma quando `user.streakRepairOffer` existe e ainda não foi fechado (`lastClosed`).
   - Oferece: (a) reparo instantâneo pago (`streak_repair_instant` em `in_app_purchase`), (b) reparo em gemas (`streak_repair_gems` em `39837`), ou (c) **Streak Earnback** gratuito concluindo `3..6` sessões de revisão (`39837.TT`: `<=10` dias -> `3`, `<=30` -> `4`, `<=100` -> `5`, `>100` -> `6`).
4. **Risco / Uso de Congelamento de Ofensiva (`streakFreezeRecurringOffer`, `streakFreezeUsed`):**
   - `streakFreezeRecurringOffer` (`4060`): dispara quando `streak >= 3`, `gems >= 200` (`Fk`) e o usuário não tem `streak_freeze` no inventário.
   - `streakFreezeUsed` (`4060`): dispara quando `STREAK_FREEZE_USED` está em `persistentNotifications`, `streak > 1`, `gems >= 200` e estoque `< 2` (`SG`).
5. **Nível Lendário (`LEGENDARY_SPLASH`, `LEGENDARY_PURCHASE`, `LEGENDARY_WITH_GEMS`):**
   - Clicar em nó elegível na trilha (`path-7557091b.js` @8599) abre `tl.LegendarySplash`, encaminhando não assinantes para pagamento em gemas (`LEGENDARY_WITH_GEMS` / `LegendaryPurchase`) ou upsell de Super.
6. **Practice Hub & Banco de Erros (`/practice-hub`, `/practice-hub/mistakes`, `/practice-hub/stories`, `/practice-hub/words`):**
   - Protegido pelo guarda de rota `50565` (`js/session-a04d9575.js`), que exige `user.hasPlus` ou `80164.gb` em `["alreadyHasSuper", "alreadyHasMax"]`, além do banner promocional `immersivePlusPromo` / `practice-hub-promo` e modal de `Mistakes` (`33467.K.Mistakes`) dentro do funil de compra.
7. **Explain My Answer (`ema_button_show` / `ema_button_tap`):**
   - Botão pós-resposta em exercícios (observado no curso de Math em `app-654eb279.js` @833277), associado a recursos do tier Max.
8. **Onboarding Web-to-App e Descontos Sazonais (`web_to_app_onboarding`, `NewYears2027`, `WINBACK_25`, `STUDENT_DISCOUNT_50`):**
   - `56824`: variantes `web_to_app_onboarding_softwall` e `web_to_app_onboarding_hardwall`, além de `registration-with-subscription-softwall` e `subscriptionHook` no cadastro (`CustomStartStep: FeaturesLongScroll` / `FeaturesChecklist`).
   - `9832`: campanhas com contador regressivo em tempo real (`hh:mm:ss`), ativação automática via `POST /users/{id}/plus-discounts`, destaque visual de "última chance" (`--nyp-timer-color` quando `< 48h` ou `< 1 dia` conforme `L`) e seleção de pacote `DUOLINGO_MAX_MVP` / `NEW_YEARS_2027` / `THIRTY_DAY_WINBACK`.

### 4.2 Estrutura do Funil de Paywall e Padrão Estrutural de Copy/CTA

> *Nota de conformidade:* descrição puramente estrutural baseada nos enums de fluxo (`33467.K`), chaves de layout (`32499`, `9832`) e classes de formulário (`app-654eb279.js`), sem reprodução de texto literal protegido.

- **Sequência de passos (`33467.K`):**
  1. `Loading` (`0`) -> `Login` (`1`, se anônimo/`trial user`)
  2. Contexto de valor específico ao gatilho: `Mistakes` (`2`), `FamilyPlanUpsell` (`3`), `FeaturesLongScroll` (`4`), `FeaturesChecklist` (`5`), ou `NewYearsPromoRecurringDiscount` (`6`)
  3. Reforço de retenção pré-checkout: `NotificationReminder` (`7`, aviso de fim do trial), `EmailVerifyCheck` (`8`)
  4. Seleção e pagamento: `Packages` (`9` — cards `OneMonth`, `TwelveMonth`, `FamilyPlan` com badge de economia e preço mensal equivalente formatado via `Intl.NumberFormat`), `BillingInfo` (`10` — Stripe Elements + Apple Pay/PaymentRequest + campo de cupom)
  5. Pós-compra: `Welcome` (`11`) / `WelcomeRedirectAppDownload` (`12`)
- **Anatomia padrão de cada tela de paywall/upsell:**
  - **Cabeçalho de contexto/urgência:** badge de marca/tier (`Super`, `Max`, `Family`) + temporizador regressivo (`{{string:hours}}`, `{{string:minutes}}`) ou porcentagem de desconto (`{{string:discount}}`) quando há oferta ativa (`9832`).
  - **Headline orientada à dor/objetivo do gatilho:** ex. remover interrupção (corações), revisar erros, proteger ofensiva ou compartilhar em família.
  - **Comparativo visual ou checklist de benefícios:** tabela Free vs. Pago ou cartões de feature.
  - **CTA Primário sólido:** ação de maior conversão (iniciar período grátis, testar plano anual/família, ou recarregar vidas/reparar ofensiva).
  - **CTA Secundário discreto ("No thanks" / alternativa gratuita):** fechar modal, praticar para ganhar vidas (`earnback`), ou iniciar missões de *Streak Earnback*.

---

## Eixo 5 — Experimentação (A/B Testing e Feature Flags)

### 5.1 Arquitetura Dual: Experimentos (`81149` + `99773`) vs. Feature Flags (`72150` + `59604`)

| Mecanismo | Fonte dos dados | Como o cliente avalia e registra exposição | Fonte | Confiança | Classificação |
|---|---|---|---|---|---|
| **Experimentos Logados (`81149.j6`)** | `user.experiments` (hidratado em `GET /users/{id}?fields=experiments{...}` usando lista `99773.rn`) | 1. Checa overrides de debug (query string ou `localStorage["duo.experimentOverrides"]`).<br>2. Checa cache em memória `y["<exp> <ctx>"]` com TTL por experimento (`99773.IQ`: `"indefinitely"` = `Infinity`, `"standard"` = **`30` s**, `"minimal"` = **`1` s**; cache não-infinito é limpo em `LK()` ao atualizar usuário).<br>3. Se `!record.eligible`, retorna `record.condition` sem tratar.<br>4. Se `!record.treated` ou `context` inédito, dispara `PATCH /users/{id}/experiments/{name}` (ou enfileira `"experiment-treatment"` em `IndexedDB.submittableRequests` se em Zombie Mode offline), atualiza Redux (`UPDATE_EXPERIMENT_RECORD`) e emite evento `treatment_record_updated` no Excess. | `js/app-654eb279.js` — módulos `81149`, `99773`, `15879`, `16559` | Alto | OBSERVADO |
| **Experimentos Deslogados (`81149.cu`)** | `config.clientExperiments` (via `GET /config?fields=clientExperiments{...}`) + `localStorage["duo.loggedOutExperiments"]` | Bucketing determinístico no cliente: calcula `SHA-256("${logged_out_uuid}-${exp}")` (últimos 8 hex / `2^32`) comparado a `rollout`; se elegível, escolhe condição via `SHA-256("${logged_out_uuid}-${exp}-condition") % conditions.length`, persiste em `duo.loggedOutExperiments` e envia evento Excess `counterfactuals_client_treat`. | `js/app-654eb279.js` — módulos `81149` e `99773` | Alto | OBSERVADO |
| **Feature Flags (`59604` + `72150`)** | `config.featureFlags` (via `GET /config`) combinados com átomo Jotai `featureFlagOverrides` | Leitura síncrona via `59604.O(flag, default, config)` ou `59604.Z(flag, default)`. Suporta também amostragem probabilística local via átomo Jotai (ex.: `72150.tD` para `web_fetch_leaderboard_streak`, comparando `Math.random() < flagValue`). | `js/app-654eb279.js` — módulos `59604` e `72150` | Alto | OBSERVADO |

### 5.2 Inventário de Experimentos e Feature Flags Observados (`99773` e `59604`)

| Identificador | Tipo | Área governada (Progressão / Monetização / Infra) | Fonte | Confiança | Classificação |
|---|---|---|---|---|---|
| `ads_web_network_ads_disable_test` | Experimento logado (`control`/`experiment`) | **Monetização (Anúncios):** desativa completamente banners AdSense na web quando `"experiment"` (`51827.k`). | `99773`, `51827` | Alto | OBSERVADO |
| `spack_web2app_skip_landing_page` | Experimento deslogado (`control`, `skip_landing`, `skip_landing_and_intro`) | **Funil/Monetização:** pula landing page / introdução em fluxos *web-to-app* (onboarding e paywall). | `99773` (`l`), `app-654eb279.js` @97567 | Alto | OBSERVADO |
| `spack_web2app_one_tap_over_email` | Experimento logado | **Funil/Cadastro:** prioriza *One Tap* sobre e-mail em fluxo *web-to-app*. | `99773` (`r`) | Alto | OBSERVADO |
| `delphi_session_generation_web_nl_nl`, `delphi_session_generation_web_v3` | Experimentos logados | **Progressão/Adaptativo:** ativa geração sequencial adaptativa `DELPHI` (`/v1/next_n_challenges`) para `nl-NL` e `sv`. | `99773`, `65288` | Alto | OBSERVADO |
| `path_web_sections_overview`, `path_web_course_complete_slides`, `path_web_duo_radio_secondary_cta_fix`, `duoradio_fix_web_animations` | Experimentos logados | **Progressão (Trilha):** visão de seções, slides de conclusão de curso e ajustes em `duo_radio`. | `99773`, `path-7557091b.js`, `pathSections-626d935a.js` | Alto | OBSERVADO |
| `momentum_web_align_pb_initial_value`, `momentum_web_progress_curve_iteration` | Experimentos logados | **Progressão (Motor de Lição):** barra de progresso e curva de avanço intrassessão. | `99773` (`r`) | Alto | OBSERVADO |
| `quests_web_hide_month_badge` | Experimento logado | **Retenção/Missões:** oculta emblema mensal na UI de Quests. | `99773` (`r`) | Alto | OBSERVADO |
| `math_progress_classroom_units_web` | Experimento logado (`context: "client"`) | **Progressão/Escolas:** progresso de unidades em salas de aula no curso de Math. | `99773`, `path-7557091b.js`, `pathSections-626d935a.js` | Alto | OBSERVADO |
| `chess_web_*` (8 experimentos logados + 2 deslogados) | Experimentos | **Progressão (Xadrez):** puzzle diário, exibição de Elo, pareamento PvP e animações Rive no fim de sessão. | `99773`, `app-654eb279.js` @136335 | Alto | OBSERVADO |
| `notif_fix_web_course_redirect_v2` | Experimento logado | **Retenção (Notificações):** redirecionamento ao abrir notificação com troca de curso. | `99773` (`r`) | Alto | OBSERVADO |
| `web_hide_path_rewards`, `web_hide_alphabet_gates`, `web_enable_b2b_page`, `web_prepaid_code_redemption_phone_signinup_cn_enabled` | Feature Flags (`59604`) | **Monetização / Progressão:** ocultação de recompensas na trilha, gates de alfabeto, exibição de página B2B e resgate pré-pago por telefone na China. | `59604` callers em `app-654eb279.js` | Alto | OBSERVADO |
| `is_fullstory_recording_enabled`, `web_leaderboard_stats_sampling_rate`, `web_api_*_sampling_rate`, `web_frame_metrics_*`, `web_timer_tracker_sampling_rate` | Feature Flags (`59604`) | **Telemetria/Observabilidade:** amostragem de gravação FullStory, estatísticas de ligas e métricas de performance. | `59604` callers + `79465` | Alto | OBSERVADO |

*Nota:* Experimentos estritamente server-side (que alteram preços, parâmetros de catálogo, disponibilidade de planos Max/Super ou regras de geração sem consultar `81149.j6` no JS) não aparecem no registro `99773` (`LAC-021`).

---

## Eixo 6 — Telemetria e Analytics do Funil

### 6.1 Pipeline de Coleta (`web-excess`, GTM, Adjust e FullStory)

| Canal | Endpoint / SDK | Mecanismo e Filtro de Privacidade | Fonte | Confiança | Classificação |
|---|---|---|---|---|---|
| **Excess (1st-party)** | `https://www.duolingo.com/api/1/sync/batch` (ou `.duolingo.cn/api/1/sync/batch` / `excess-dev.duolingo.com/batch`) | Cliente `web-excess` (`4779-0fb1dea3.js`) empacota eventos em `{ event_type, event_timestamp, attributes, client: { client_id: "web-excess" } }`. Ignora bots conhecidos (`googlebot`, `bingbot`, etc.) e respeita `?dnt=1` (`79465.B`). | `js/4779-0fb1dea3.js` @673410; `js/app-654eb279.js` (`79465`) | Alto | OBSERVADO |
| **Enriquecimento global (`79465.X`)** | Injetado em todo `track()` | Anexa automaticamente: `current_hearts_segments`, `plus_discount_type`, `streak_extended`, `is_zombie_mode`, `creation_age`, `billing_country_code` (`config.ipCountry`), `email_opt_out`, `logged_in`, `is_pwa`, `notifications_enabled`, `network_downlink`/`network_quality`, `acquisition_*` (UTMs + cookies Mixpanel `mp_*`), `traffic_origin`, métricas `friend_streak_*`, além de `user.trackingProperties` e `currentCourse.trackingProperties` vindos do backend. | `js/app-654eb279.js` — módulo `79465` (`X`, `ee`) | Alto | OBSERVADO |
| **Google Tag Manager (`GTM-TX6Z97C`)** | `window.dataLayer.push(...)` (`67899`) | Encaminha apenas uma allowlist de **`22` eventos de aquisição e assinatura** (`card_entry_accept`, `card_entry_reject`, `plus_landing_page_load`, `premium_ad_click/dismiss/show`, `premium_purchase_cancel/failure/page_dismiss/page_show/start/success`, `premium_trial_offer_click/dismiss/show`, `premium_purchase_flow_step_show/click`, `registration_load`, `sign_in_load`, `web_to_app_store_tap`, `register`, `click`), filtrando campos permitidos (`free_trial_period`, `iap_context`, `subscription_tier`, `subscription_type`, `is_family_plan`, `product_id`, `premium_purchase_flow_step_name`, `premium_purchase_flow_cta`). | `js/app-654eb279.js` — módulo `67899` | Alto | OBSERVADO |
| **Adjust SDK `3.6.0` & FullStory** | Adjust web SDK + FullStory (`fs-exclude` / `fs-unmask`) | Adjust é bloqueado se `DISABLE_PERSONALIZED_ADS` ou `DISABLE_THIRD_PARTY_TRACKING` estiver ativo (`79465.H`). FullStory exige usuário não `AGE_RESTRICTED` e flag `is_fullstory_recording_enabled` (ou beta/contractor). | `js/4779-0fb1dea3.js`; `js/app-654eb279.js` (`79465.H`); `index.html` | Alto | OBSERVADO |

### 6.2 Eventos Chave do Funil Observados no Bundle

- **Aquisição & Cadastro:** `landing_page_load`, `screen_load`, `course_picker_load`, `course_picker_tap`, `welcome_signup_tap`, `registration_load`, `register` (`{ successful, through, via }`), `sign_in_load`, `web_to_app_store_load` / `web_to_app_store_tap`.
- **Engajamento & Sessão:** `show home` (`streak_icon`, `is_dark_mode`), `user_active_2022` (`activity_trigger`, `activity_screen`), `delphi_session_started` / `delphi_session_ended`, `session_end` (`{ ...trackingProperties, upload_timestamp }`), `session_end_attempt`, `session_end_fail`, `session_quit`, `daily_quest_reward_claim`, `ema_button_show/tap/close/continue`, `prefetch_sessions_end`, `zombie_mode_activated`.
- **Anúncios:** `session_end_ad`, `session_end_ad_showing`, `session_end_ad_blocked`, `tree_ad`, `tree_ad_showing`, `tree_ad_blocked`, `ads_privacy_setting_changed`.
- **Paywall, Loja & Assinatura:** `premium_ad_show/click/dismiss`, `premium_trial_offer_show/click/dismiss`, `premium_purchase_page_show/dismiss`, `premium_purchase_flow_step_show/click`, `premium_purchase_start/success/cancel/failure`, `card_entry_accept/reject`, `supported_web_payment_options`, `purchase_item` (`{ currency_type, item_name, num_purchased, purchased_via, is_free }`), `family_edit_member_show/dismiss`, `family_remove_member_confirm`, `family_invite_member_show/dismiss`, `family_in_app_invite_member_confirm/failed`, `family_plan_invalid_invite_show`.
- **Experimentação:** `treatment_record_updated` (`{ experiment_name }`), `counterfactuals_client_treat` (`{ experiment_name, condition, context }`).

---

## Diagrama do Funil Completo de Retenção e Monetização

```mermaid
flowchart TD
    A["Entrada Web (Landing / Onboarding / Trial User)"] -->|"Atribuição UTM + logged_out_uuid + experimentos deslogados"| B["Primeiras Lições (sessionCount < 3)"]
    B -->|"Recarga grátis de corações (PH)"| C["Sessão Ativa (heartsState / sessionHearts)"]
    C -->|"Erro em exercício"| D{"Tipo de Sessão?"}
    D -->|"Teste (UnitTest / SectionTest)"| E["Consome sessionHearts (3 a 5)"]
    D -->|"Lição Regular + Free"| F["PUT /remove-heart (maxHearts=5, regen=5h/coração)"]
    D -->|"Assinante / Schools / Beta"| G["Corações Ilimitados (escudo opcional)"]
    F -->|"hearts == 0"| H["Paywall EMPTY_HEARTS"]
    H -->|"350/450 gemas"| I["Compra health_refill / reactive"]
    H -->|"Prática gratuita"| J["Sessão earnback (/practice)"]
    H -->|"Assinar"| K["Funil PremiumPurchase (33467.K)"]
    C -->|"Conclusão de lição"| L["Fim de Sessão (PUT /sessions/id + XP/Streak)"]
    L -->|"User Free elegível (51827)"| M["Slot SESSION_END: AdSense Banner ou House Ad"]
    L -->|"Marcos / Gatilhos"| N{"Gatilho Comportamental"}
    N -->|"Perda de streak"| O["streakRepairOffer (Instant / Gemas / Earnback 3-6 sessões)"]
    N -->|"Streak >= 3 e >= 200 gemas"| P["Oferta streak_freeze (máx 2)"]
    N -->|"Streak 7 ou múltiplo de 50"| Q["Convite immersive_free_trial_subscription"]
    N -->|"Nó Lendário / Practice Hub / EMA"| R["Paywall Contextual (Gemas ou Super / Max)"]
    M -->|"Clique em oferta"| K
    Q -->|"Aceite de trial"| K
    R -->|"Clique em upgrade"| K
    K -->|"Packages -> BillingInfo (Stripe / Apple Pay)"| S["POST /create-order -> Entitlement (Super / Max / Family)"]
    S -->|"Telemetria Excess + GTM"| T["/api/1/sync/batch + dataLayer (premium_purchase_success)"]
```

*Fonte do diagrama:* composição direta dos módulos `1`, `4060`, `16559`, `20426`, `25062`, `32499`, `33467`, `39837`, `51551`, `51827`, `67899`, `71279`, `74462`, `79465`, `80164` e `81149` em `js/app-654eb279.js` e `4293`/`50565` em `js/session-a04d9575.js`. Classificação: `OBSERVADO`.

---

## Matriz `gatilho → oferta → resultado`

| # | Gatilho comportamental / técnico | Condição no cliente | Oferta exibida / Ação | Resultado / Transição de estado | Fonte | Confiança | Classificação |
|---|---|---|---|---|---|---|---|
| 1 | **Vidas zeradas (`hearts <= 0`)** | `74462.LG === true` ao abrir lição ou após erro fatal | Modal `EmptyHearts` (`healthContext: "session_start"`): recarga em gemas (`health_refill` `350` ou `reactive` `450`, `0` se `sessionCount < 3`), prática *earnback* ou upgrade Super | Incrementa `hearts` até `maxHearts`, inicia sessão `via: "earnback"` ou abre `PremiumPurchase`; emite `purchase_item` / `premium_ad_click` | `app-654eb279.js` (`1`, `35160`, `71279`, `74462`), `path-7557091b.js`, `session-a04d9575.js` (`4293`) | Alto | OBSERVADO |
| 2 | **Fim de lição (usuário Free em Desktop, conta >48h)** | `51827.F === true` + cooldown `min(showCount, 7)` dias vencido | House ad `standard` (`duo.internalAds.sessionEnd.plus`) ou banner AdSense `SESSION_END` (`51827.k`) | Grava `lastShowTimestamp` e `showCount` no `localStorage`; clique abre `PremiumPurchase` (`iap_context`) e envia `session_end_ad_*` / `premium_ad_click` | `app-654eb279.js` (`51827`, `79465`) | Alto | OBSERVADO |
| 3 | **Fim de lição com cadência alternada ou desconto NYP** | `51827.U`: desconto NYP ativo ou `sessionCount - standard.lastSessionCount === 2` (ou `>=5` com `p=0.1`) | House ad `super-video` (`duo.internalAds.sessionEnd.superVideo`) | Atualiza `superVideo` no `localStorage`; clique redireciona para `PremiumPurchase` com contexto de vídeo/desconto | `app-654eb279.js` (`51827`, `9832`) | Alto | OBSERVADO |
| 4 | **Marco de ofensiva (`7` dias ou múltiplo de `50`)** | `51827.G`: `X0` true + `immersive_free_trial_subscription` disponível no catálogo IAP | Oferta de teste imersivo gratuito (`immersive_subscription`) | Concede período temporário de benefícios Super (`immersive_subscription`), mantendo elegibilidade futura a planos pagos (`80164.gb`) | `app-654eb279.js` (`32499`, `51827`, `80164`) | Alto | OBSERVADO |
| 5 | **Perda de ofensiva elegível a reparo** | `4060.streakRepairOffer`: curso de idioma, `user.streakRepairOffer` presente e não dispensado | Modal/fluxo `/streak-revival` / `STREAK_EARNBACK`: `streak_repair_instant` (IAP), `streak_repair_gems` ou `3..6` sessões de earnback (`39837.TT`) | Restaura ofensiva (`repaired: true` em `xpSummaries`) se pago ou após `sessionsCompleted >= totalSessions` | `app-654eb279.js` (`4060`, `18201`, `39837`, `71279`) | Alto | OBSERVADO |
| 6 | **Ofensiva `>= 3` dias sem Freeze (ou Freeze recém-consumido)** | `4060.streakFreezeRecurringOffer` / `streakFreezeUsed` + `gems >= 200` (`Fk`) + estoque `< 2` (`SG`) | Drawer/oferta de `streak_freeze` | `POST /users/{id}/shop-items` debita gemas e incrementa `inventory.streak_freeze.quantity` (máx. `2`) | `app-654eb279.js` (`4060`, `51551`, `71279`) | Alto | OBSERVADO |
| 7 | **Acesso a Practice Hub (`/practice-hub`, `/mistakes`)** | Guarda `50565` (`session-a04d9575.js`) ou promo pós-lição `51827.j` (cooldown `5` dias, `<4` subtipos) | Redireciona à Home se inelegível; exibe promo `practice-hub-promo` / `immersivePlusPromo` ou passo `Mistakes` (`33467.K`) | Converte interesse em revisão de erros/fala/escuta para trial ou assinatura Super/Max | `session-a04d9575.js` (`50565`), `app-654eb279.js` (`33467`, `51827`, `84401`) | Alto | OBSERVADO |
| 8 | **Clique em nó Lendário na trilha** | Usuário não-assinante seleciona nível elegível a Lendário | Modal `LegendarySplash` -> `LegendaryPurchase` / drawer `LEGENDARY_WITH_GEMS` (chunk `4800`) | Debita gemas por tentativa ou converte para assinatura Super; conclusão marca `level.state = "legendary"` | `path-7557091b.js`, `app-654eb279.js` (`18201`, `35160`) | Alto | OBSERVADO |
| 9 | **Solicitação de explicação detalhada em exercício (`EMA`)** | Erro/consulta em exercício elegível (ex.: Math) | Botão `ema_button_show` / `ema_button_tap` (recurso associado ao tier Max) | Abre explicação contextual ou funil de upgrade `DUOLINGO_MAX_MVP`; registra `ema_*` no Excess | `app-654eb279.js` (`16559`, @833277) | Médio | OBSERVADO (eventos/layout) / INFERIDO (gating completo Max) |
| 10 | **Campanha sazonal / Winback / Estudante / Convite** | `user.plusDiscounts` (`NEW_YEARS_2027`, `WINBACK_25`, `STUDENT_DISCOUNT_50`), `/redeem`, `/bango/*` ou `superFamilyPlanInvite` | Banner/modal com contador (`9832`), layout `NEW_YEARS_2027` / `THIRTY_DAY_WINBACK`, aceitação de convite Family Plan | Ativa desconto via `POST /users/{id}/plus-discounts` ou vincula conta a plano existente/Bango/prepaid | `app-654eb279.js` (`11811`, `16559`, `56824`, `9832`), `settingsPage-7a760a40.js` | Alto | OBSERVADO |
| 11 | **Onboarding *Web-to-App* ou Trial User** | Query `?sign-up` / fluxo `web_to_app_onboarding_softwall` / `hardwall` / `subscriptionHook` | Modal `SignInUp` / `FeaturesLongScroll` / `FeaturesChecklist` (`33467.K`) | Cria conta vinculada + captura método de pagamento Stripe (`create-order`), emitindo `register` e `premium_purchase_success` no GTM/Excess | `app-654eb279.js` (`33467`, `34261`, `56824`, `67899`), `homePage-4be75ad9.js` | Alto | OBSERVADO |

---

## Lacunas Específicas de Monetização

Todas as limitações decorrentes da análise estática exclusivamente sobre os artefatos web públicos (sem APK Android e sem sessão autenticada de compra) estão formalmente registradas em [lacunas.md](file:///media/vinicius/bb063824-7e88-42b0-bc82-243733efd434/ape-açu/docs/lacunas.md) sob os identificadores **`LAC-019`** a **`LAC-023`** (complementando `LAC-005`, `LAC-006`, `LAC-008` e `LAC-012`), cobrindo preços regionais dinâmicos, IAP mobile (Google Play / App Store), regras server-side de elegibilidade/descontos, mecânica de `energy-info` / `wagerDay` e conteúdo dos chunks sob demanda dos modais de paywall.
