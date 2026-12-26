-- Použij samostatnou neveřejnou databázi, přístup jen ze serveru.
CREATE TABLE IF NOT EXISTS radar_workspace (
  org text PRIMARY KEY, version integer NOT NULL CHECK (version > 0),
  body jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS radar_event (
  id text PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS radar_file (
  org text NOT NULL,id uuid NOT NULL,name text NOT NULL,author text NOT NULL,
  content bytea NOT NULL CHECK(octet_length(content)<=3000000),
  created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(org,id)
);
CREATE TABLE IF NOT EXISTS radar_feed (
  name text PRIMARY KEY,body text NOT NULL,revision bigint NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS radar_raynet (
  id text PRIMARY KEY, lead integer NOT NULL CHECK(lead > 0)
);
