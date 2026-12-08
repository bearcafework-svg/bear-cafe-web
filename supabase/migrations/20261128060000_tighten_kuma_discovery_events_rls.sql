-- Tighten INSERT/UPDATE/SELECT policies on kuma_discovery_events
-- Prevents anonymous users from forging server_approved / server_review events or setting processed_at

DROP POLICY IF EXISTS "Allow insert discovery events" ON public.kuma_discovery_events;
DROP POLICY IF EXISTS "Anon insert server_join_click discovery events" ON public.kuma_discovery_events;
DROP POLICY IF EXISTS "Authenticated insert discovery events" ON public.kuma_discovery_events;
DROP POLICY IF EXISTS "Service role full kuma_discovery_events" ON public.kuma_discovery_events;

-- 1. Anonymous guests can only queue 'server_join_click' for an approved discord server
CREATE POLICY "Anon insert server_join_click discovery events"
  ON public.kuma_discovery_events
  FOR INSERT
  TO anon
  WITH CHECK (
    event_type = 'server_join_click'
    AND processed_at IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.discord_servers s
      WHERE s.id = server_id
        AND s.status = 'approved'
    )
  );

-- 2. Authenticated users can queue 'server_join_click' / 'server_review' for approved servers,
--    and admins can queue 'server_approved'
CREATE POLICY "Authenticated insert discovery events"
  ON public.kuma_discovery_events
  FOR INSERT
  TO authenticated
  WITH CHECK (
    processed_at IS NULL
    AND (
      (
        event_type IN ('server_join_click', 'server_review')
        AND EXISTS (
          SELECT 1
          FROM public.discord_servers s
          WHERE s.id = server_id
            AND s.status = 'approved'
        )
      )
      OR (
        event_type = 'server_approved'
        AND (
          public.is_admin_or_owner()
          OR public.has_page_access('discord-servers')
        )
      )
    )
  );

-- 3. Service role retains full access for Kuma Bot Realtime subscriber and mark-processed updates
CREATE POLICY "Service role full kuma_discovery_events"
  ON public.kuma_discovery_events
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);
