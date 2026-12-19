CREATE TABLE IF NOT EXISTS course_records (
    collection text NOT NULL,
    owner_key text NOT NULL,
    record_id text NOT NULL,
    payload jsonb NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (collection, owner_key, record_id)
);
