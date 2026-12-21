CREATE TABLE team_user(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), login text UNIQUE NOT NULL,
 hash text NOT NULL, active boolean NOT NULL DEFAULT true,
 role text NOT NULL DEFAULT 'team' CHECK(role='team')
);
CREATE TABLE team_session(
 digest text PRIMARY KEY, csrf text NOT NULL, member uuid REFERENCES team_user,
 idle timestamptz NOT NULL DEFAULT now()+interval '30 minutes',
 expires timestamptz NOT NULL DEFAULT now()+interval '8 hours'
);
CREATE INDEX session_expiry ON team_session(idle);
CREATE INDEX member_sessions ON team_session(member);
CREATE TABLE change_log(
 actor uuid NOT NULL REFERENCES team_user, place_id uuid NOT NULL REFERENCES place,
 action text NOT NULL CHECK(action IN ('create','save','publish','unpublish')),
 version integer NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(place_id,version)
);
GRANT SELECT ON team_user TO fynway_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON team_session TO fynway_app;
GRANT SELECT, INSERT ON place, revision, evidence, place_category, menu_section, menu_item TO fynway_app;
GRANT UPDATE ON place TO fynway_app;
GRANT INSERT ON change_log TO fynway_app;
GRANT UPDATE (version) ON catalogue TO fynway_app;
