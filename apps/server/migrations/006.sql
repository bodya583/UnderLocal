-- P19. Store only re-encoded derivatives. Never persist the submitted file.
CREATE TABLE photo_asset (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  place_id uuid NOT NULL REFERENCES place,
  item_id uuid,
  uploader uuid NOT NULL REFERENCES team_user,
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewer uuid REFERENCES team_user,
  reviewed_at timestamptz,
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','revoked','expired')),
  width integer NOT NULL CHECK(width BETWEEN 1 AND 1440),
  height integer NOT NULL CHECK(height BETWEEN 1 AND 1440),
  alt jsonb,
  rights text CHECK(length(rights) BETWEEN 6 AND 300),
  preview bytea,
  picture bytea,
  deleted_at timestamptz,
  CHECK ((status='approved')=(alt IS NOT NULL AND rights IS NOT NULL)),
  CHECK ((status IN ('pending','approved'))=(deleted_at IS NULL)),
  CHECK ((deleted_at IS NULL)=(preview IS NOT NULL)),
  CHECK ((deleted_at IS NULL)=(picture IS NOT NULL))
);
CREATE INDEX photo_by_place ON photo_asset(place_id,created_at DESC);
GRANT SELECT, INSERT ON photo_asset TO fynway_app;
GRANT UPDATE (status,reviewer,reviewed_at,alt,rights,preview,picture,deleted_at) ON photo_asset TO fynway_app;
