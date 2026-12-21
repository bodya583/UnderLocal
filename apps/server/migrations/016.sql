-- PR 13 adapted to existing guest sessions. A pending signup is not an account.
CREATE TABLE guest_email_code (
 id uuid PRIMARY KEY, session_digest text NOT NULL REFERENCES guest_session(digest) ON DELETE CASCADE,
 email text NOT NULL UNIQUE, purpose text NOT NULL CHECK(purpose IN ('signup','login')),
 password_hash text NOT NULL, member uuid REFERENCES guest_user(id) ON DELETE CASCADE,
 code_hash text NOT NULL, attempts int NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),
 sent_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL,
 CHECK ((purpose='login')=(member IS NOT NULL))
);
CREATE INDEX guest_email_expiry ON guest_email_code(expires_at);
GRANT SELECT,INSERT,UPDATE,DELETE ON guest_email_code TO fynway_app;
