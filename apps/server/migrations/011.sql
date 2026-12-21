-- Local rehearsal only. One independent monotonic cycle per tester.
-- No relation to a place, a campaign, or an external account.
CREATE TABLE subscription_simulation (
 tester uuid PRIMARY KEY REFERENCES team_user(id),
 cycle integer NOT NULL CHECK(cycle>0),
 status text NOT NULL CHECK(status IN ('pending','active','expired','cancelled','revoked')),
 started_at timestamptz NOT NULL,
 ends_at timestamptz NOT NULL,
 CHECK(ends_at=started_at+interval '5 minutes')
);
GRANT SELECT,INSERT ON subscription_simulation TO fynway_app;
GRANT UPDATE(cycle,status,started_at,ends_at) ON subscription_simulation TO fynway_app;
