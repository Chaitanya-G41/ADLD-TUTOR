ALTER TABLE sessions ADD COLUMN IF NOT EXISTS totp_verified boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_enrolled boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS section_code text;
ALTER TABLE role_allowlist ADD COLUMN IF NOT EXISTS sections text[] NOT NULL DEFAULT '{}';
CREATE TABLE IF NOT EXISTS student_roster (
    email text PRIMARY KEY, usn text NOT NULL, name text NOT NULL,
    section text NOT NULL, branch text NOT NULL, semester integer NOT NULL
);
