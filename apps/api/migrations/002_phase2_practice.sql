-- Phase 2: Practice attempts, mastery progress, spaced repetition, and exam sessions
CREATE TABLE IF NOT EXISTS attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question_id text NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  answer_json jsonb NOT NULL,
  correct boolean NOT NULL,
  partial_credit real NOT NULL DEFAULT 0,
  first_wrong_position integer,
  error_category text,
  hints_used smallint NOT NULL DEFAULT 0,
  time_taken_seconds integer NOT NULL DEFAULT 0,
  simulator_snapshot jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS attempts_user_topic_time ON attempts(user_id, question_id, created_at DESC);

CREATE TABLE IF NOT EXISTS progress (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic text NOT NULL,
  mastery real NOT NULL DEFAULT 0 CHECK (mastery BETWEEN 0 AND 100),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, topic)
);

CREATE TABLE IF NOT EXISTS review_schedule (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic text NOT NULL,
  interval_days smallint NOT NULL CHECK (interval_days IN (2, 5, 10)),
  due_at timestamptz NOT NULL,
  PRIMARY KEY (user_id, topic)
);

CREATE TABLE IF NOT EXISTS exam_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question_ids text[] NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  submitted_at timestamptz,
  score real
);
