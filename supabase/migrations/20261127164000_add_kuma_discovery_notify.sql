-- Add per-guild website notification channels on discord_servers
ALTER TABLE public.discord_servers
  ADD COLUMN IF NOT EXISTS notify_join_channel_id TEXT,
  ADD COLUMN IF NOT EXISTS notify_review_channel_id TEXT;

-- Event queue table for Kuma Bot (Approval DM, Join Click, Review Alert)
CREATE TABLE IF NOT EXISTS public.kuma_discovery_events (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type        text NOT NULL CHECK (event_type IN ('server_approved', 'server_join_click', 'server_review')),
  server_id         uuid NOT NULL REFERENCES public.discord_servers(id) ON DELETE CASCADE,
  guild_id          text,
  actor_discord_id  text,
  target_discord_id text,
  payload           jsonb NOT NULL DEFAULT '{}'::jsonb,
  processed_at      timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kuma_discovery_events_unprocessed
  ON public.kuma_discovery_events (created_at)
  WHERE processed_at IS NULL;

ALTER TABLE public.kuma_discovery_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow insert discovery events" ON public.kuma_discovery_events;
CREATE POLICY "Allow insert discovery events"
  ON public.kuma_discovery_events
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'kuma_discovery_events'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.kuma_discovery_events;
  END IF;
END $$;
