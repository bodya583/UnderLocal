CREATE TABLE guest_preferences(
 member uuid PRIMARY KEY REFERENCES guest_user(id) ON DELETE CASCADE,
 version int NOT NULL DEFAULT 1,
 preferences jsonb NOT NULL CHECK(jsonb_typeof(preferences)='object'));
GRANT SELECT,INSERT,UPDATE ON guest_preferences TO fynway_app;