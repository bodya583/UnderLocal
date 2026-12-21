
CREATE TABLE owner_user (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), login text UNIQUE NOT NULL,
 hash text NOT NULL, active boolean NOT NULL DEFAULT true,
 role text NOT NULL DEFAULT 'owner' CHECK(role='owner')
);
CREATE TABLE owner_session (
 digest text PRIMARY KEY, csrf text NOT NULL, member uuid REFERENCES owner_user,
 idle timestamptz NOT NULL DEFAULT now()+interval '30 minutes',
 expires timestamptz NOT NULL DEFAULT now()+interval '8 hours'
);
CREATE INDEX owner_expiry ON owner_session(idle);
CREATE INDEX owner_sessions ON owner_session(member);
CREATE TABLE owner_claim (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), applicant uuid NOT NULL REFERENCES owner_user,
 place_id uuid NOT NULL REFERENCES place, publication uuid NOT NULL REFERENCES revision,
 channel text NOT NULL CHECK(channel IN ('phone','onsite')),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','approved','rejected','withdrawn')),
 created timestamptz NOT NULL DEFAULT now(), closed timestamptz, reviewer uuid REFERENCES team_user,
 reason varchar(280), note varchar(280),
 UNIQUE (id,applicant,place_id)
);
CREATE UNIQUE INDEX pending_application ON owner_claim(applicant,place_id) WHERE state='pending';
CREATE TABLE membership (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), claim_id uuid UNIQUE NOT NULL,
 applicant uuid NOT NULL, place_id uuid NOT NULL,
 FOREIGN KEY(claim_id,applicant,place_id) REFERENCES owner_claim(id,applicant,place_id),
 created timestamptz NOT NULL DEFAULT now(), revoked timestamptz, reviewer uuid REFERENCES team_user, reason varchar(280)
);
CREATE UNIQUE INDEX active_membership ON membership(applicant,place_id) WHERE revoked IS NULL;
CREATE TABLE proposal (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), grant_id uuid NOT NULL REFERENCES membership,
 version int NOT NULL, publication uuid NOT NULL REFERENCES revision, draft jsonb NOT NULL,
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','approved','rejected','withdrawn')),
 created timestamptz NOT NULL DEFAULT now(), closed timestamptz, reviewer uuid REFERENCES team_user, reason varchar(280)
);
CREATE UNIQUE INDEX pending_proposal ON proposal(grant_id) WHERE state='pending';
GRANT SELECT, INSERT ON owner_user TO fynway_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON owner_session TO fynway_app;
GRANT SELECT, INSERT, UPDATE ON owner_claim, membership, proposal TO fynway_app;
