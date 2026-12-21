CREATE TABLE guest_user (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), login text UNIQUE NOT NULL,
 hash text NOT NULL, active boolean NOT NULL DEFAULT true,
 version int NOT NULL DEFAULT 1 CHECK(version>0),
 role text NOT NULL DEFAULT 'guest' CHECK(role='guest')
);
CREATE TABLE guest_session (
 digest text PRIMARY KEY, csrf text NOT NULL, member uuid REFERENCES guest_user ON DELETE CASCADE,
 idle timestamptz NOT NULL DEFAULT now()+interval '30 minutes',
 expires timestamptz NOT NULL DEFAULT now()+interval '8 hours'
);
CREATE INDEX guest_expiry ON guest_session(idle);
CREATE INDEX guest_sessions ON guest_session(member);
CREATE TABLE saved_place (
 member uuid NOT NULL REFERENCES guest_user ON DELETE CASCADE,
 place_id uuid NOT NULL REFERENCES place,
 position bigint NOT NULL CHECK(position>0),
 removed_at_version int,
 PRIMARY KEY(member,place_id)
);
GRANT SELECT, INSERT, DELETE ON guest_user TO fynway_app;
GRANT UPDATE (version) ON guest_user TO fynway_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON guest_session TO fynway_app;
GRANT SELECT, INSERT, UPDATE ON saved_place TO fynway_app;
