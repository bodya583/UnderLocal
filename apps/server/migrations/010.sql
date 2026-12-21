-- Optional P25 rehearsal. One current campaign per showcase place, independent
-- of organic publication. Versions survive cancellation and replacement.
CREATE TABLE promotion (
 place_id uuid PRIMARY KEY,
 revision_id uuid NOT NULL,
 published_at timestamptz NOT NULL,
 version integer NOT NULL CHECK(version>0),
 creative text NOT NULL CHECK(creative IN ('profile-v1','menu-v1')),
 disclosure text NOT NULL CHECK(disclosure='paid-sample-v1'),
 starts_at timestamptz NOT NULL,
 ends_at timestamptz NOT NULL,
 state text NOT NULL CHECK(state IN ('pending','approved','suspended','cancelled')),
 author uuid NOT NULL REFERENCES team_user,
 reviewer uuid REFERENCES team_user,
 CHECK(starts_at<ends_at AND ends_at-starts_at<=interval '168 hours'),
 CHECK(author<>reviewer),
 CHECK(state NOT IN ('approved','suspended') OR reviewer IS NOT NULL),
 CHECK(state<>'pending' OR reviewer IS NULL),
 FOREIGN KEY(place_id,revision_id) REFERENCES revision(place_id,id)
);
GRANT SELECT,INSERT,UPDATE ON promotion TO fynway_app;
