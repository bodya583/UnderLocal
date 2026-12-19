-- Installed only by db:counter-samples on an isolated PostgreSQL 17 demo.
-- This file is deliberately outside the numbered MVP migration chain.
CREATE TABLE counter_station (
  id uuid PRIMARY KEY,
  name jsonb NOT NULL,
  nonstop boolean NOT NULL,
  published boolean NOT NULL DEFAULT false,
  checked_at timestamptz,
  evidence text NOT NULL
);
CREATE TABLE food_counter (
  place_id uuid PRIMARY KEY REFERENCES place(id),
  station_id uuid NOT NULL REFERENCES counter_station(id),
  unit text NOT NULL CHECK(btrim(unit)<>''),
  approved_name text NOT NULL,
  approved_address text NOT NULL,
  lat double precision NOT NULL,
  lng double precision NOT NULL,
  UNIQUE(station_id,unit),
  UNIQUE(approved_name,approved_address)
);
-- A new label or schedule needs a fresh, separate review. No update rights
-- on either table are granted to guest, team or venue sessions.
CREATE FUNCTION counter_station_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.name,NEW.nonstop) IS DISTINCT FROM (OLD.name,OLD.nonstop) THEN
    NEW.checked_at := NULL;
  END IF;
  UPDATE catalogue SET version=version+1;
  RETURN NEW;
END $$;
CREATE TRIGGER station_change BEFORE UPDATE ON counter_station
  FOR EACH ROW EXECUTE FUNCTION counter_station_changed();

CREATE VIEW counter_context AS
  SELECT f.place_id, s.name, s.nonstop, s.checked_at
  FROM food_counter f LEFT JOIN counter_station s ON s.id=f.station_id
    AND s.published AND s.checked_at<=now() AND s.checked_at>=now()-interval '720 hours';
GRANT SELECT ON food_counter, counter_context TO fynway_app;

-- One switch applies to public projection, team lists, direct lookups and
-- joins by place ID. It does not create or transfer any P12 membership.
ALTER TABLE place ENABLE ROW LEVEL SECURITY;
CREATE POLICY rehearsal_places ON place FOR ALL TO fynway_app USING (
  current_setting('fynway.counters',true)='on'
  OR NOT EXISTS(SELECT 1 FROM food_counter f WHERE f.place_id=place.id)
);
ALTER VIEW public_place SET (security_invoker=true);
