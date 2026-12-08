-- Public aggregate stats RPC for Kuma Bot Showcase (Hero button & Showcase Modal)
-- Returns only 3 non-sensitive aggregate numbers (~60 bytes JSON).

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

  RETURN jsonb_build_object(
    'guild_count', COALESCE(v_guild_count, 0),
    'player_count', COALESCE(v_player_count, 0),
    'total_wins', COALESCE(v_total_wins, 0)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_kuma_public_stats() TO anon, authenticated;
