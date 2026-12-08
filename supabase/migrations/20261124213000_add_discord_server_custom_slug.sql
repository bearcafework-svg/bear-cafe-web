-- Migration: Add custom_slug to discord_servers for Kuma Premium servers
ALTER TABLE public.discord_servers
  ADD COLUMN IF NOT EXISTS custom_slug text UNIQUE;

-- Add index on custom_slug for fast lookup
CREATE INDEX IF NOT EXISTS idx_discord_servers_custom_slug
  ON public.discord_servers (custom_slug)
  WHERE custom_slug IS NOT NULL;

COMMENT ON COLUMN public.discord_servers.custom_slug IS 'Custom Vanity URL slug for Kuma Premium community servers (e.g. ?review=cat-home)';
