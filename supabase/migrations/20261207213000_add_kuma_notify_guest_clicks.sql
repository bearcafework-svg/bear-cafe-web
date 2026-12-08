-- Add Kuma Discovery notification columns (idempotent) + guest click toggle
ALTER TABLE public.discord_servers
  ADD COLUMN IF NOT EXISTS notify_join_channel_id text,
  ADD COLUMN IF NOT EXISTS notify_review_channel_id text,
  ADD COLUMN IF NOT EXISTS notify_join_guest_clicks boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.discord_servers.notify_join_guest_clicks IS
  'When true, Kuma bot also notifies on unauthenticated guest link clicks; default false notifies only verified guildMemberAdd joins.';
