CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text UNIQUE NOT NULL,
  name text NOT NULL, role text NOT NULL DEFAULT 'student' CHECK (role IN ('student','ta','faculty','admin')),
  section text, status text NOT NULL DEFAULT 'active', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS audit_log (
  id bigserial PRIMARY KEY, actor_id uuid REFERENCES users(id), action text NOT NULL, target_type text NOT NULL,
  target_id text, before_json jsonb, after_json jsonb, ip inet, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS questions (
  id text PRIMARY KEY, topic text NOT NULL, stem text NOT NULL, kind text NOT NULL, answer_spec jsonb NOT NULL,
  difficulty smallint NOT NULL CHECK (difficulty BETWEEN 1 AND 3), co text NOT NULL, status text NOT NULL DEFAULT 'draft',
  ai_generated boolean NOT NULL DEFAULT false, version integer NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS questions_topic_status ON questions(topic, status);
