-- Server-side aggregation RPC for /admin/kuma-tenants
-- Eliminates multi-thousand-row client-side fetching & browser freezing.

CREATE OR REPLACE FUNCTION public.get_kuma_tenants_summary()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_guild_stats jsonb;
  v_top_players jsonb;
  v_popular_games jsonb;
  v_totals jsonb;
  v_joins_7d integer := 0;
  v_leaves_7d integer := 0;
BEGIN
  -- Gate behind admin page access (consistent with other admin RPCs)
  IF NOT (
    public.has_page_access('kuma-tenants')
    OR public.has_page_access('overview')
  ) THEN
    RAISE EXCEPTION 'Forbidden: admin access required' USING ERRCODE = '42501';
  END IF;

  -- 1. Per-guild aggregated channels & scores
  WITH ch_agg AS (
    SELECT guild_id, COUNT(*)::int AS channel_count
    FROM public.tenant_minigame_channels
    GROUP BY guild_id
  ),
  sc_agg AS (
    SELECT
      guild_id,
      COUNT(*)::int AS player_count,
      COALESCE(SUM(wins), 0)::bigint AS total_wins,
      COALESCE(SUM(points), 0)::bigint AS total_points
    FROM public.tenant_minigame_scores
    GROUP BY guild_id
  ),
  combined AS (
    SELECT
      COALESCE(c.guild_id, s.guild_id) AS guild_id,
      COALESCE(c.channel_count, 0) AS channel_count,
      COALESCE(s.player_count, 0) AS player_count,
      COALESCE(s.total_wins, 0) AS total_wins,
      COALESCE(s.total_points, 0) AS total_points
    FROM ch_agg c
    FULL OUTER JOIN sc_agg s ON c.guild_id = s.guild_id
  )
  SELECT COALESCE(jsonb_agg(to_jsonb(combined)), '[]'::jsonb)
  INTO v_guild_stats
  FROM combined;

  -- 2. Top 10 global players by points
  SELECT COALESCE(jsonb_agg(row_data), '[]'::jsonb)
  INTO v_top_players
  FROM (
    SELECT guild_id, user_id, points, wins
    FROM public.tenant_minigame_scores
    ORDER BY points DESC, wins DESC
    LIMIT 10
  ) AS row_data;

  -- 3. Most popular games by active channels
  SELECT COALESCE(jsonb_agg(row_data), '[]'::jsonb)
  INTO v_popular_games
  FROM (
    SELECT game_id, COUNT(*)::int AS channel_count
    FROM public.tenant_minigame_channels
    GROUP BY game_id
    ORDER BY channel_count DESC
  ) AS row_data;

  -- 4. System-wide totals
  SELECT jsonb_build_object(
    'total_channels', (SELECT COUNT(*)::int FROM public.tenant_minigame_channels),
    'total_players', (SELECT COUNT(*)::int FROM public.tenant_minigame_scores),
    'total_wins', (SELECT COALESCE(SUM(wins), 0)::bigint FROM public.tenant_minigame_scores),
    'total_points', (SELECT COALESCE(SUM(points), 0)::bigint FROM public.tenant_minigame_scores),
    'active_guilds_count', (SELECT COUNT(DISTINCT guild_id)::int FROM public.tenant_minigame_scores)
  )
  INTO v_totals;

  -- 5. Optional 7-day guild joins/leaves from kuma_lifecycle_events
  BEGIN
    SELECT
      COUNT(*) FILTER (WHERE event_type = 'guild_join')::int,
      COUNT(*) FILTER (WHERE event_type = 'guild_leave')::int
    INTO v_joins_7d, v_leaves_7d
    FROM public.kuma_lifecycle_events
    WHERE created_at >= now() - interval '7 days';
  EXCEPTION
    WHEN undefined_table THEN
      v_joins_7d := 0;
      v_leaves_7d := 0;
  END;

  RETURN jsonb_build_object(
    'guild_stats', v_guild_stats,
    'top_global_players', v_top_players,
    'popular_games', v_popular_games,
    'totals', v_totals,
    'recent_lifecycle_7d', jsonb_build_object(
      'joins', COALESCE(v_joins_7d, 0),
      'leaves', COALESCE(v_leaves_7d, 0)
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_kuma_tenants_summary() TO authenticated;
