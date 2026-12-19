-- Optional mapping. No legacy place is classified or republished by this DDL.
CREATE TABLE place_city (
  place_id uuid PRIMARY KEY REFERENCES place(id) ON DELETE CASCADE,
  city_id text NOT NULL CHECK(city_id IN ('zhytomyr','test-east')),
  migrated boolean NOT NULL DEFAULT false,
  CHECK(NOT migrated OR city_id='zhytomyr')
);
CREATE INDEX city_places ON place_city(city_id,place_id);
GRANT SELECT,INSERT (place_id,city_id) ON place_city TO fynway_app;
