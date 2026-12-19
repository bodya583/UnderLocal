-- A null duration is a withdrawal. Never fall back to an older event.
CREATE TABLE wait_event (
 place_id uuid NOT NULL REFERENCES place,
 version int NOT NULL CHECK(version>0),
 publication uuid NOT NULL,
 published_at timestamptz NOT NULL,
 team_id uuid REFERENCES team_user,
 grant_id uuid REFERENCES membership,
 minutes smallint CHECK(minutes BETWEEN 0 AND 120),
 observed_at timestamptz NOT NULL,
 recorded_at timestamptz NOT NULL,
 expires_at timestamptz NOT NULL,
 PRIMARY KEY(place_id,version),
 FOREIGN KEY(place_id,publication) REFERENCES revision(place_id,id),
 CHECK((team_id IS NULL)<>(grant_id IS NULL)),
 CHECK(observed_at<=recorded_at),
 CHECK((minutes IS NULL AND observed_at=recorded_at AND expires_at=observed_at)
    OR (minutes IS NOT NULL AND expires_at=observed_at+interval '10 minutes' AND expires_at>recorded_at))
);
GRANT SELECT, INSERT ON wait_event TO fynway_app;
