-- Optional local editorial pilot. No changes to place publication or memberships.
CREATE TABLE food_trail (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version integer NOT NULL DEFAULT 1 CHECK(version>0),
  draft jsonb NOT NULL CHECK(jsonb_typeof(draft)='object'),
  published jsonb CHECK(jsonb_typeof(published)='object'),
  reviewer uuid REFERENCES team_user,
  edited_by uuid NOT NULL REFERENCES team_user,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((published IS NULL) = (reviewer IS NULL))
);
GRANT SELECT,INSERT,UPDATE ON food_trail TO fynway_app;
