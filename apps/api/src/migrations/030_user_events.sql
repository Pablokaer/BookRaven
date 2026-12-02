-- What new accounts do between signing up and their first book (Admin → Activation): a short, fixed
-- list of events the web and Android apps report (lib/userEvents.ts), such as opening the file picker
-- or an upload failing and why. First-party only; rows older than 180 days are deleted.
CREATE TABLE user_event (
  id         bigserial PRIMARY KEY,
  user_id    text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  name       text NOT NULL,
  platform   text NOT NULL,
  props      jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX user_event_user_name ON user_event (user_id, name, created_at);
CREATE INDEX user_event_created ON user_event (created_at);
