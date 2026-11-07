/** Plain Postgres, no extensions: runs on any managed host. Spatial work happens in code (turf) around new notices. */
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS county       (mkood text PRIMARY KEY, name text NOT NULL);
CREATE TABLE IF NOT EXISTS municipality (okood text PRIMARY KEY, mkood text NOT NULL REFERENCES county, name text NOT NULL);
CREATE TABLE IF NOT EXISTS settlement   (akood text PRIMARY KEY, okood text NOT NULL REFERENCES municipality, name text NOT NULL, geom jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS meta         (key text PRIMARY KEY, value text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());

-- one row per stand (eraldis) on a notice, as the register lists it
CREATE TABLE IF NOT EXISTS stand (
  notice_id text NOT NULL, katastri_nr text NOT NULL DEFAULT '', eraldise_nr int NOT NULL DEFAULT 0,
  register text NOT NULL CHECK (register IN ('valid','archive')),
  approved date, valid_until date, felling_type text, area_ha numeric, volume_m3 numeric, decision text, owner text,
  lon double precision NOT NULL, lat double precision NOT NULL, version numeric,
  PRIMARY KEY (notice_id, katastri_nr, eraldise_nr)
);
CREATE INDEX IF NOT EXISTS stand_approved_idx ON stand (approved);

-- one row per notice, rebuilt from its stands
CREATE TABLE IF NOT EXISTS notice (
  id text PRIMARY KEY, register text NOT NULL, approved date, valid_until date, decision text,
  types text, area_ha numeric, stands int, lon double precision, lat double precision, owner text,
  akood text, okood text, mkood text,
  reason text, first_seen timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notice_approved_idx ON notice (approved DESC);
CREATE INDEX IF NOT EXISTS notice_county_idx   ON notice (mkood, approved DESC);
CREATE INDEX IF NOT EXISTS notice_muni_idx     ON notice (okood, approved DESC);

-- every load, so a failed night is visible and a month is not loaded twice by mistake
CREATE TABLE IF NOT EXISTS run (
  id bigserial PRIMARY KEY, kind text NOT NULL, from_date date, to_date date,
  started_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz,
  stands_read int, notices_touched int, untagged int, status text NOT NULL DEFAULT 'running', error text
);
`;
