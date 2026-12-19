-- Isolated test roster. Only the migration operator may authorise participants.
CREATE TABLE loyalty_tester (
 guest_id uuid REFERENCES guest_user ON DELETE CASCADE,
 place_id uuid REFERENCES place,
 PRIMARY KEY(guest_id,place_id)
);
CREATE TABLE loyalty_operator (
 grant_id uuid PRIMARY KEY REFERENCES membership
);
CREATE TABLE loyalty_card (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 code text UNIQUE NOT NULL CHECK(code ~ '^[A-F0-9]{12}$'),
 guest_id uuid NOT NULL, place_id uuid NOT NULL,
 FOREIGN KEY(guest_id,place_id) REFERENCES loyalty_tester ON DELETE CASCADE,
 UNIQUE(guest_id,place_id),
 join_key uuid NOT NULL,
 rules text NOT NULL CHECK(rules='pilot-1'),
 joined timestamptz NOT NULL, expires timestamptz NOT NULL,
 closed timestamptz,
 CHECK(expires=joined+interval '720 hours'),
 CHECK(closed IS NULL OR closed>=joined)
);
-- No editable balance. Corrections reference the original entry on this card.
CREATE TABLE loyalty_event (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 card_id uuid NOT NULL REFERENCES loyalty_card ON DELETE CASCADE,
 seq integer NOT NULL CHECK(seq>0),
 grant_id uuid REFERENCES loyalty_operator,
 request_key uuid NOT NULL,
 action text NOT NULL CHECK(action IN ('issue','redeem','reverse','dispute','decline','leave')),
 target uuid, delta integer NOT NULL, recorded timestamptz NOT NULL,
 rejection text CHECK(rejection IN ('expired','closed','insufficient','alreadyHandled','unavailable')),
 UNIQUE(card_id,seq), UNIQUE(card_id,request_key), UNIQUE(card_id,id),
 FOREIGN KEY(card_id,target) REFERENCES loyalty_event(card_id,id),
 CHECK((action IN ('dispute','leave'))=(grant_id IS NULL)),
 CHECK((action IN ('reverse','dispute','decline'))=(target IS NOT NULL)),
 CHECK(CASE WHEN rejection IS NOT NULL THEN delta=0
   WHEN action='issue' THEN delta=1 WHEN action='redeem' THEN delta=-5
   WHEN action='reverse' THEN delta IN (-1,5)
   ELSE delta=0 END)
);
CREATE UNIQUE INDEX loyalty_once ON loyalty_event(card_id,target,action)
 WHERE rejection IS NULL AND target IS NOT NULL;
CREATE INDEX loyalty_outlet ON loyalty_card(place_id);
GRANT SELECT ON loyalty_tester, loyalty_operator TO fynway_app;
GRANT SELECT,INSERT ON loyalty_card,loyalty_event TO fynway_app;
GRANT UPDATE(closed) ON loyalty_card TO fynway_app;
