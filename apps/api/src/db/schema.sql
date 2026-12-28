PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

-- 1. Usuários (inclui trial users e estudantes autenticados localmente)
CREATE TABLE IF NOT EXISTS users (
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
  age_group TEXT NOT NULL DEFAULT 'adult_18_plus' CHECK (age_group IN ('under_12','teen_12_17','adult_18_plus')),
  jandaia_voice_mode TEXT NOT NULL DEFAULT 'escolar' CHECK (jandaia_voice_mode IN ('escolar','vestibular','historiador')),
  ads_personalized_opt_out INTEGER NOT NULL DEFAULT 0,
  timezone_offset TEXT NOT NULL DEFAULT '-300',
  session_count INTEGER NOT NULL DEFAULT 0,
  notifications_enabled INTEGER NOT NULL DEFAULT 1,
  sound_effects_enabled INTEGER NOT NULL DEFAULT 1,
  dark_mode INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

-- 2. Sessões de autenticação local
CREATE TABLE IF NOT EXISTS auth_sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf_token TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- 3. Catálogo extensível de cursos (EF II e EM)
CREATE TABLE IF NOT EXISTS curriculum_courses (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  stage_id TEXT NOT NULL,
  axis_id TEXT NOT NULL,
  is_pilot INTEGER NOT NULL DEFAULT 0,
  metadata_json TEXT NOT NULL
);

-- 4. Nós da trilha (Seção -> Unidade -> Nível/Nó)
CREATE TABLE IF NOT EXISTS curriculum_nodes (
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
CREATE TABLE IF NOT EXISTS user_node_progress (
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
CREATE TABLE IF NOT EXISTS challenges_bank (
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
CREATE TABLE IF NOT EXISTS lesson_sessions (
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
CREATE TABLE IF NOT EXISTS user_mistakes (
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
CREATE TABLE IF NOT EXISTS xp_summaries (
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
CREATE TABLE IF NOT EXISTS user_inventory (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  purchased_at TEXT NOT NULL,
  expires_at TEXT,
  metadata_json TEXT
);

-- 11. Transações da loja virtual em Sementes (SMT)
CREATE TABLE IF NOT EXISTS shop_transactions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  total_price_smt INTEGER NOT NULL,
  recipient_bot_id TEXT,
  created_at TEXT NOT NULL
);

-- 12. Assinaturas 100% fictícias (inclui Plano Família e cupons de teste)
CREATE TABLE IF NOT EXISTS mock_subscriptions (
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
CREATE TABLE IF NOT EXISTS user_achievements (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  achievement_id TEXT NOT NULL,
  current_tier INTEGER NOT NULL DEFAULT 0,
  progress_count INTEGER NOT NULL DEFAULT 0,
  tier_counts_json TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, achievement_id)
);

-- 14. Missões (3 diárias, mensal e dupla semanal com bot)
CREATE TABLE IF NOT EXISTS user_quests (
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
CREATE TABLE IF NOT EXISTS league_cohorts (
  id TEXT PRIMARY KEY,
  tier_index INTEGER NOT NULL CHECK (tier_index BETWEEN 0 AND 9),
  tournament_stage INTEGER NOT NULL DEFAULT 0 CHECK (tournament_stage BETWEEN 0 AND 3),
  week_key TEXT NOT NULL,
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'active' CHECK (state IN ('active','ended'))
);

-- 16. Participantes das ligas (1 estudante + 29 bots locais)
CREATE TABLE IF NOT EXISTS league_memberships (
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
CREATE TABLE IF NOT EXISTS social_connections (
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
CREATE TABLE IF NOT EXISTS social_feed_events (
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
CREATE TABLE IF NOT EXISTS notifications (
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
CREATE TABLE IF NOT EXISTS feature_flags_and_experiments (
  key TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('feature_flag','logged_experiment','client_experiment')),
  enabled INTEGER NOT NULL DEFAULT 1,
  rollout_ratio REAL NOT NULL DEFAULT 1.0,
  conditions_json TEXT NOT NULL,
  default_condition TEXT NOT NULL,
  cache_ttl_policy TEXT NOT NULL DEFAULT 'standard' CHECK (cache_ttl_policy IN ('indefinitely','standard','minimal'))
);

-- 21. Telemetria local em lote
CREATE TABLE IF NOT EXISTS telemetry_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT,
  client_id TEXT NOT NULL DEFAULT 'ape-acu-client',
  event_type TEXT NOT NULL,
  attributes_json TEXT NOT NULL,
  event_timestamp TEXT NOT NULL
);

-- 22. Registro global de Idempotency-Key (reconciliação offline e anti-duplicação)
CREATE TABLE IF NOT EXISTS idempotency_records (
  idempotency_key TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  operation_type TEXT NOT NULL,
  status_code INTEGER NOT NULL,
  response_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- 23. Vínculos institucionais verificados (impede autoatribuição de Modo Escola)
CREATE TABLE IF NOT EXISTS school_memberships (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  school_code TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student','teacher','admin')),
  verified INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, school_code)
);

-- 24. Progresso nos 4 módulos fundacionais do ambiente Pesquisa
CREATE TABLE IF NOT EXISTS research_foundation_progress (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  module_id TEXT NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0,
  selected_option_id TEXT,
  completed_at TEXT,
  PRIMARY KEY (user_id, module_id)
);

-- 25. Submissões e avaliações determinísticas da Mesa de Análise Documental
CREATE TABLE IF NOT EXISTS research_dossier_submissions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  dossier_id TEXT NOT NULL,
  area_id TEXT NOT NULL,
  score INTEGER NOT NULL,
  passed INTEGER NOT NULL DEFAULT 0,
  voice_mode TEXT NOT NULL DEFAULT 'escolar' CHECK (voice_mode IN ('escolar','vestibular','historiador')),
  submission_json TEXT NOT NULL,
  evaluation_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- 26. Progresso diário do Arquivo do Dia
CREATE TABLE IF NOT EXISTS daily_archive_progress (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  card_date TEXT NOT NULL,
  card_id TEXT NOT NULL,
  correct INTEGER NOT NULL DEFAULT 0,
  answered_at TEXT NOT NULL,
  PRIMARY KEY (user_id, card_date)
);

-- 27. Certificados verificáveis (HMAC-SHA256 + comprovante A4 imprimível)
CREATE TABLE IF NOT EXISTS verifiable_certificates (
  id TEXT PRIMARY KEY,
  verification_code TEXT UNIQUE NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scope TEXT NOT NULL CHECK (scope IN ('content_unit','research_foundations','research_dossier')),
  target_id TEXT NOT NULL,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  bncc_codes_json TEXT NOT NULL,
  verification_hash TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  issued_at TEXT NOT NULL,
  UNIQUE (user_id, scope, target_id)
);

-- 28. Equipes cooperativas ONHB (3 estudantes + 1 orientador)
CREATE TABLE IF NOT EXISTS onhb_teams (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  invite_code TEXT UNIQUE NOT NULL,
  school_name TEXT,
  created_by_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  collective_target INTEGER NOT NULL DEFAULT 6,
  created_at TEXT NOT NULL
);

-- 29. Membros das equipes ONHB
CREATE TABLE IF NOT EXISTS onhb_team_members (
  team_id TEXT NOT NULL REFERENCES onhb_teams(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('student','advisor')),
  joined_at TEXT NOT NULL,
  PRIMARY KEY (team_id, user_id)
);

-- 30. Ledger imutável de webhooks assinados de monetização
CREATE TABLE IF NOT EXISTS billing_webhook_ledger (
  event_id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  event_type TEXT NOT NULL,
  user_id TEXT NOT NULL,
  tier TEXT,
  payload_json TEXT NOT NULL,
  signature_verified INTEGER NOT NULL DEFAULT 1,
  processed_at TEXT NOT NULL
);

-- 31. Convites nominais e de uso único para docentes (SEC-02)
CREATE TABLE IF NOT EXISTS teacher_invites (
  token_hash TEXT PRIMARY KEY,
  school_code TEXT NOT NULL,
  email TEXT,
  created_by TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  used_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_nodes_course_order ON curriculum_nodes(course_id, section_order, unit_index, level_index);
CREATE INDEX IF NOT EXISTS idx_mistakes_user_open ON user_mistakes(user_id, resolved, expires_at);
CREATE INDEX IF NOT EXISTS idx_xp_user_date ON xp_summaries(user_id, summary_date);
CREATE INDEX IF NOT EXISTS idx_league_scores ON league_memberships(cohort_id, score_xp DESC);
CREATE INDEX IF NOT EXISTS idx_research_submissions_user ON research_dossier_submissions(user_id, dossier_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_school_memberships_lookup ON school_memberships(school_code, verified, role, user_id);
CREATE INDEX IF NOT EXISTS idx_lesson_sessions_user_type_completed ON lesson_sessions(user_id, session_type, status, completed_at);
CREATE INDEX IF NOT EXISTS idx_lesson_sessions_user_started ON lesson_sessions(user_id, started_at);
CREATE INDEX IF NOT EXISTS idx_user_node_progress_user_state ON user_node_progress(user_id, state);
CREATE INDEX IF NOT EXISTS idx_certificates_user ON verifiable_certificates(user_id);
