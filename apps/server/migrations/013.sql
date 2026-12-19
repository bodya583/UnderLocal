-- Local foreground pilot. The browser keeps an opaque HttpOnly cookie.
-- There is no push endpoint, account, search, location or message history.
CREATE TABLE notice_device (
  digest text PRIMARY KEY CHECK (length(digest)=64),
  topic text CHECK(topic IN ('catalogue','coffee')),
  lang text CHECK(lang IN ('uk','en')),
  started timestamptz NOT NULL,
  expires timestamptz NOT NULL,
  last_attempt timestamptz,
  retired timestamptz,
  reason text CHECK(reason IN ('user','permission','invalid','expired')),
  CHECK (expires>started),
  CHECK ((retired IS NULL AND reason IS NULL AND topic IS NOT NULL AND lang IS NOT NULL)
      OR (retired IS NOT NULL AND reason IS NOT NULL AND topic IS NULL AND lang IS NULL))
);
CREATE INDEX notice_cleanup ON notice_device(coalesce(retired,expires));
GRANT SELECT, INSERT, UPDATE, DELETE ON notice_device TO fynway_app;
