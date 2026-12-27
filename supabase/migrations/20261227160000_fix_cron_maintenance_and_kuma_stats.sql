-- Migration: Fix broken pg_cron maintenance jobs & extend get_kuma_public_stats RPC
-- Date: 2026-12-27
-- Fixes:
--   1. daily_light_maintenance failed nightly with: ERROR: column "won_at" does not exist
--      (minigame_wins uses created_at, and dm_broadcast_logs was dropped in 20261030204500)
--   2. auto-cleanup-system-logs had VACUUM ANALYZE inside a multi-statement cron transaction block
--   3. Add site_page_views 90-day retention & tighten server_discovery_events to 14 days
--   4. Include popular_game_id in get_kuma_public_stats() so Kuma Bot avoids full-table scans every 5m

-- 1. Upgrade get_kuma_public_stats() to include popular_game_id (~80 bytes JSON total)
CREATE OR REPLACE FUNCTION public.get_kuma_public_stats()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_guild_count integer := 0;
  v_player_count integer := 0;
  v_total_wins bigint := 0;
  v_popular_game_id integer := NULL;
BEGIN
  SELECT COUNT(*)::int
  INTO v_guild_count
  FROM public.tenant_configs
  WHERE status = 'active';

  SELECT
    COUNT(*)::int,
    COALESCE(SUM(wins), 0)::bigint
  INTO v_player_count, v_total_wins
  FROM public.tenant_minigame_scores;

  SELECT game_id::int
  INTO v_popular_game_id
  FROM public.tenant_minigame_channels
  WHERE game_id IS NOT NULL
  GROUP BY game_id
  ORDER BY COUNT(*) DESC
  LIMIT 1;

  RETURN jsonb_build_object(
    'guild_count', COALESCE(v_guild_count, 0),
    'player_count', COALESCE(v_player_count, 0),
    'total_wins', COALESCE(v_total_wins, 0),
    'popular_game_id', v_popular_game_id
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_kuma_public_stats() TO anon, authenticated, service_role;

-- 2. Reschedule daily_light_maintenance (fix created_at, remove dropped dm_broadcast_logs, add site_page_views)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'daily_light_maintenance') THEN
      PERFORM cron.unschedule('daily_light_maintenance');
    END IF;

    PERFORM cron.schedule(
      'daily_light_maintenance',
      '0 21 * * *',
      $cron$
        TRUNCATE TABLE net._http_response;
        DELETE FROM cron.job_run_details WHERE start_time < NOW() - INTERVAL '2 days';
        DELETE FROM public.processed_events WHERE created_at < NOW() - INTERVAL '14 days';
        DELETE FROM public.server_discovery_events WHERE created_at < NOW() - INTERVAL '14 days';
        DELETE FROM public.minigame_wins WHERE created_at < NOW() - INTERVAL '45 days';
        DELETE FROM public.site_page_views WHERE created_at < NOW() - INTERVAL '90 days';
      $cron$
    );

    -- Remove invalid VACUUM ANALYZE from auto-cleanup-system-logs if present
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'auto-cleanup-system-logs') THEN
      PERFORM cron.unschedule('auto-cleanup-system-logs');
      PERFORM cron.schedule(
        'auto-cleanup-system-logs',
        '0 0 * * 0',
        $cron$
          TRUNCATE TABLE net._http_response;
          DELETE FROM cron.job_run_details WHERE start_time < NOW() - INTERVAL '7 days';
          DELETE FROM public.processed_events WHERE created_at < NOW() - INTERVAL '7 days';
          DELETE FROM public.role_migration_log WHERE created_at < NOW() - INTERVAL '30 days';
        $cron$
      );
    END IF;
  END IF;
END $$;
