CREATE TABLE catalogue (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 mode text NOT NULL CHECK(mode IN ('demo','live')),
 version bigint NOT NULL DEFAULT 1
);
CREATE TABLE category (
 key text PRIMARY KEY, label jsonb NOT NULL, illustration text NOT NULL, position integer NOT NULL
);
CREATE TABLE place (
 id uuid PRIMARY KEY, version integer NOT NULL DEFAULT 1 CHECK(version>0),
 working uuid NOT NULL, published uuid, published_at timestamptz,
 updated_at timestamptz NOT NULL DEFAULT now(), ever boolean NOT NULL DEFAULT false,
 CHECK ((published IS NULL)=(published_at IS NULL)), CHECK(published IS NULL OR ever)
);
CREATE TABLE revision (
 id uuid PRIMARY KEY, place_id uuid NOT NULL REFERENCES place,
 profile jsonb NOT NULL CHECK(profile ? 'name'), lat double precision CHECK(lat BETWEEN -90 AND 90),
 lng double precision CHECK(lng BETWEEN -180 AND 180), bill integer CHECK(bill>0),
 kind text NOT NULL CHECK(kind IN ('none','structured','photo')), photo jsonb,
 CHECK((lat IS NULL)=(lng IS NULL)), CHECK((kind='photo')=(photo IS NOT NULL)),
 UNIQUE(place_id,id)
);
ALTER TABLE place ADD FOREIGN KEY(id,working) REFERENCES revision(place_id,id) DEFERRABLE INITIALLY DEFERRED,
 ADD FOREIGN KEY(id,published) REFERENCES revision(place_id,id) DEFERRABLE INITIALLY DEFERRED;
CREATE INDEX published_idx ON place(published) WHERE published IS NOT NULL;
CREATE INDEX changed_idx ON place(updated_at DESC,id);
CREATE TABLE evidence (
 revision_id uuid REFERENCES revision, scope text CHECK(scope IN ('profile','bill','hours','menu')),
 kind text NOT NULL CHECK(kind IN ('owner','field','permitted','synthetic')), reference text NOT NULL,
 checked_at timestamptz, media_permission boolean NOT NULL, PRIMARY KEY(revision_id,scope)
);
CREATE TABLE place_category (
 revision_id uuid REFERENCES revision, category_key text REFERENCES category, position integer NOT NULL,
 PRIMARY KEY(revision_id,category_key), UNIQUE(revision_id,position)
);
CREATE INDEX by_category ON place_category(category_key,revision_id);
CREATE TABLE menu_section (
 revision_id uuid REFERENCES revision, id uuid, position integer NOT NULL, title jsonb NOT NULL,
 PRIMARY KEY(revision_id,id), UNIQUE(revision_id,position)
);
CREATE TABLE menu_item (
 revision_id uuid, id uuid, section_id uuid NOT NULL, position integer NOT NULL, item jsonb NOT NULL,
 price integer CHECK(price>=0), PRIMARY KEY(revision_id,id), UNIQUE(revision_id,section_id,position),
 FOREIGN KEY(revision_id,section_id) REFERENCES menu_section
);
CREATE VIEW public_place AS SELECT p.id, p.published AS revision_id, p.published_at,
 r.profile, r.lat,r.lng,r.bill,r.kind,r.photo,
 ARRAY(SELECT category_key FROM place_category WHERE revision_id=r.id ORDER BY position) AS keys,
 (SELECT jsonb_object_agg(scope,checked_at) FROM evidence WHERE revision_id=r.id) AS checks
 FROM place p JOIN revision r ON p.published=r.id AND p.id=r.place_id;
GRANT SELECT ON catalogue,category,public_place,menu_section,menu_item TO fynway_app;
