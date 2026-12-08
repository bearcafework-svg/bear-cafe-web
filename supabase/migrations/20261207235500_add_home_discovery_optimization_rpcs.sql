-- Home Discovery Performance Optimization RPCs
-- 1. Server-side aggregation for server_ratings & server_saves (prevents 1,000-row cap & reduces Egress)
-- 2. Batched impression counter (reduces N per-card RPC calls to 1 batched call)

CREATE OR REPLACE FUNCTION public.get_discord_servers_engagement_summary(_user_id text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ratings jsonb;
  v_saves jsonb;
BEGIN
  SELECT COALESCE(jsonb_agg(row_data), '[]'::jsonb)
  INTO v_ratings
  FROM (
    SELECT
      server_id,
      COALESCE(SUM(rating), 0)::double precision AS rating_sum,
      COUNT(*)::int AS rating_count,
      COALESCE(MAX(CASE WHEN _user_id IS NOT NULL AND user_id = _user_id THEN rating ELSE 0 END), 0)::int AS my_rating
    FROM public.server_ratings
    GROUP BY server_id
  ) AS row_data;

  SELECT COALESCE(jsonb_agg(row_data), '[]'::jsonb)
  INTO v_saves
  FROM (
    SELECT
      server_id,
      COUNT(*)::int AS save_count,
      BOOL_OR(_user_id IS NOT NULL AND user_id = _user_id) AS is_saved
    FROM public.server_saves
    GROUP BY server_id
  ) AS row_data;

  RETURN jsonb_build_object(
    'ratings', v_ratings,
    'saves', v_saves
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_discord_servers_engagement_summary(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.increment_impressions_batch(_server_ids uuid[])
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF _server_ids IS NULL OR array_length(_server_ids, 1) IS NULL THEN
    RETURN;
  END IF;

  UPDATE public.discord_servers
  SET impression_count = COALESCE(impression_count, 0) + 1
  WHERE id = ANY(_server_ids);
END;
$$;

GRANT EXECUTE ON FUNCTION public.increment_impressions_batch(uuid[]) TO anon, authenticated;
