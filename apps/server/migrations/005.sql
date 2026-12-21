-- P15. No guest identifier, coordinates of the reporter or contact column.
CREATE TABLE suggestion (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fingerprint text NOT NULL UNIQUE,
  body jsonb NOT NULL,
  place_id uuid,
  revision_id uuid,
  item_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  version integer NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','reject','merge','draft')),
  result_id uuid REFERENCES place,
  reason text CHECK(reason IN ('unrelated','unverifiable','obsolete','duplicate')),
  FOREIGN KEY(place_id, revision_id) REFERENCES revision(place_id,id),
  FOREIGN KEY(revision_id, item_id) REFERENCES menu_item(revision_id,id),
  CHECK ((place_id IS NULL) = (revision_id IS NULL)),
  CHECK (item_id IS NULL OR revision_id IS NOT NULL),
  CHECK ((status IN ('merge','draft')) = (result_id IS NOT NULL)),
  CHECK ((status='reject') = (reason IS NOT NULL))
);
CREATE INDEX suggestion_queue ON suggestion(created_at,id);
-- Non-textual audit survives removal of the original note.
CREATE TABLE suggestion_log (
  ticket uuid NOT NULL, version integer NOT NULL,
  actor uuid NOT NULL REFERENCES team_user,
  action text NOT NULL CHECK(action IN ('reject','merge','draft')),
  result_id uuid REFERENCES place, reason text, acted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (ticket,version)
);
GRANT SELECT, INSERT, DELETE ON suggestion TO fynway_app;
GRANT UPDATE (status,version,result_id,reason) ON suggestion TO fynway_app;
GRANT INSERT ON suggestion_log TO fynway_app;
