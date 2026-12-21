CREATE TABLE shared_collection (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES guest_user ON DELETE CASCADE,
 label text NOT NULL CHECK(char_length(label) BETWEEN 1 AND 42),
 invite_hash text UNIQUE, expires timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX collection_owner ON shared_collection(owner_id);
CREATE TABLE collection_member (
 collection_id uuid REFERENCES shared_collection ON DELETE CASCADE,
 member uuid REFERENCES guest_user ON DELETE CASCADE,
 PRIMARY KEY(collection_id,member)
);
CREATE INDEX collections_by_member ON collection_member(member);
CREATE TABLE collection_place (
 collection_id uuid REFERENCES shared_collection ON DELETE CASCADE,
 place_id uuid REFERENCES place ON DELETE CASCADE,
 added_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(collection_id,place_id)
);
GRANT SELECT,INSERT,DELETE,UPDATE ON shared_collection TO fynway_app;
GRANT SELECT,INSERT,DELETE ON collection_member,collection_place TO fynway_app;
