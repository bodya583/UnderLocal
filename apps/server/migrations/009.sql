-- A daily aggregate only. There is no event or visitor table.
CREATE TABLE profile_activity (
 place_id uuid NOT NULL REFERENCES place,
 day date NOT NULL,
 profile integer NOT NULL DEFAULT 0 CHECK (profile>=0),
 menu integer NOT NULL DEFAULT 0 CHECK (menu>=0),
 directions integer NOT NULL DEFAULT 0 CHECK (directions>=0),
 PRIMARY KEY(place_id,day)
);
CREATE INDEX activity_expiry ON profile_activity(day);
GRANT SELECT,INSERT,DELETE ON profile_activity TO fynway_app;
GRANT UPDATE(profile,menu,directions) ON profile_activity TO fynway_app;
