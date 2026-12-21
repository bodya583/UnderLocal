-- P22. The catalogue never reads or ranks by reviews.
CREATE TABLE place_review (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 place_id uuid NOT NULL REFERENCES place,
 author uuid NOT NULL REFERENCES guest_user ON DELETE CASCADE,
 score smallint NOT NULL CHECK(score BETWEEN 1 AND 5),
 body text NOT NULL CHECK(char_length(body) BETWEEN 5 AND 1000),
 lang text NOT NULL CHECK(lang IN ('uk','en')),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','published','rejected','hidden','appealed')),
 revision int NOT NULL DEFAULT 1 CHECK(revision>0),
 edition int NOT NULL DEFAULT 1 CHECK(edition>0),
 moderator uuid REFERENCES team_user,
 reason text CHECK(reason IN ('spam','abuse','privacy','offTopic')),
 appeal text CHECK(char_length(appeal) BETWEEN 5 AND 400),
 updated timestamptz NOT NULL DEFAULT now(),
 UNIQUE(author,place_id),
 CHECK((state IN ('rejected','hidden','appealed'))=(reason IS NOT NULL)),
 CHECK(state<>'appealed' OR appeal IS NOT NULL)
);
CREATE INDEX review_feed ON place_review(place_id,updated DESC,id) WHERE state='published';
CREATE INDEX review_queue ON place_review(state,updated,id);
CREATE TABLE review_report (
 review_id uuid NOT NULL REFERENCES place_review ON DELETE CASCADE,
 edition int NOT NULL,
 reporter uuid NOT NULL REFERENCES guest_user ON DELETE CASCADE,
 reason text NOT NULL CHECK(reason IN ('spam','abuse','privacy','offTopic')),
 created timestamptz NOT NULL DEFAULT now(),
 closed timestamptz,
 PRIMARY KEY(review_id,edition,reporter)
);
CREATE INDEX review_flags ON review_report(review_id) WHERE closed IS NULL;
-- No review text, appeal text or logins in the event stream.
CREATE TABLE review_event (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 review_id uuid NOT NULL,
 place_id uuid NOT NULL REFERENCES place,
 revision int NOT NULL,
 action text NOT NULL CHECK(action IN ('submit','edit','remove','report','appeal','approve','reject','hide','dismiss')),
 reason text CHECK(reason IN ('spam','abuse','privacy','offTopic')),
 member uuid REFERENCES guest_user ON DELETE SET NULL,
 moderator uuid REFERENCES team_user,
 created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX review_history ON review_event(review_id,created);
CREATE INDEX review_limits ON review_event(member,created);
GRANT SELECT,INSERT,UPDATE,DELETE ON place_review TO fynway_app;
GRANT SELECT,INSERT ON review_report TO fynway_app;
GRANT UPDATE(closed) ON review_report TO fynway_app;
GRANT SELECT,INSERT ON review_event TO fynway_app;
