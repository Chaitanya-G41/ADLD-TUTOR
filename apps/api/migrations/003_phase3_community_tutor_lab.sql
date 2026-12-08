-- Phase 3: Doubt Hub, Moderation, Notifications, AI Tutor, and Pre-Lab Passports
CREATE TABLE IF NOT EXISTS threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic text NOT NULL,
  title text NOT NULL,
  what_i_tried text NOT NULL,
  where_stuck text NOT NULL,
  question_id text REFERENCES questions(id),
  wrong_attempt text,
  simulator_snapshot jsonb,
  author_id uuid NOT NULL REFERENCES users(id),
  is_anonymous boolean NOT NULL DEFAULT false,
  state text NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'answered', 'verified', 'resolved')),
  solved_post_id uuid,
  pinned_faq boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS threads_topic_state ON threads(topic, state, updated_at DESC);

CREATE TABLE IF NOT EXISTS posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id uuid NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES users(id),
  is_anonymous boolean NOT NULL DEFAULT false,
  body text NOT NULL,
  verified boolean NOT NULL DEFAULT false,
  collapsed boolean NOT NULL DEFAULT false,
  hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS reactions (
  post_id uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('helpful', 'clear', 'needs_detail', 'off_track')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id, kind)
);

CREATE TABLE IF NOT EXISTS moderation_actions (
  id bigserial PRIMARY KEY,
  post_id uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  moderator_id uuid NOT NULL REFERENCES users(id),
  action text NOT NULL CHECK (action IN ('restore', 'hide')),
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL,
  payload_json jsonb NOT NULL,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user_read ON notifications(user_id, read);

CREATE TABLE IF NOT EXISTS knowledge_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic text NOT NULL,
  source text NOT NULL,
  body text NOT NULL,
  embedding vector(384),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tutor_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic text NOT NULL,
  question_id text REFERENCES questions(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tutor_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES tutor_sessions(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('student', 'tutor')),
  body text NOT NULL,
  mode text NOT NULL DEFAULT 'llm' CHECK (mode IN ('llm', 'retrieval_only')),
  confidence real,
  sources_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  feedback text CHECK (feedback IN ('up', 'down')),
  feedback_reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS prelab_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  experiment_id smallint NOT NULL CHECK (experiment_id BETWEEN 1 AND 12),
  pin_answers_json jsonb NOT NULL,
  truth_table_json jsonb NOT NULL,
  sketch_ref text,
  ready boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, experiment_id)
);
