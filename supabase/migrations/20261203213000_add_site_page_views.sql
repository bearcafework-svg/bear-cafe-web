-- Migration: Add Website Page View & Unique Visitor Tracking (excluding Staff / Admin)
-- Date: 2026-12-03

-- ============================================================================
-- 1. Table: public.site_page_views
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.site_page_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id text NOT NULL,
  session_id text NOT NULL,
  user_id text,
  path text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT site_page_views_visitor_id_chk CHECK (char_length(visitor_id) BETWEEN 8 AND 80),
  CONSTRAINT site_page_views_session_id_chk CHECK (char_length(session_id) BETWEEN 8 AND 80),
  CONSTRAINT site_page_views_user_id_chk CHECK (user_id IS NULL OR char_length(user_id) BETWEEN 1 AND 64),
  CONSTRAINT site_page_views_path_chk CHECK (char_length(path) BETWEEN 1 AND 200 AND path NOT LIKE '/admin%')
);

CREATE INDEX IF NOT EXISTS idx_site_page_views_created_at
  ON public.site_page_views (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_site_page_views_visitor_created
  ON public.site_page_views (visitor_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_site_page_views_user_created
  ON public.site_page_views (user_id, created_at DESC)
  WHERE user_id IS NOT NULL;

ALTER TABLE public.site_page_views ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public insert site page views" ON public.site_page_views;
CREATE POLICY "Allow public insert site page views"
  ON public.site_page_views
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    user_id IS NULL
    OR user_id = (SELECT p.discord_id FROM public.profiles p WHERE p.id = auth.uid())
  );

DROP POLICY IF EXISTS "Only staff can view site page views" ON public.site_page_views;
CREATE POLICY "Only staff can view site page views"
  ON public.site_page_views
  FOR SELECT
  TO authenticated
  USING (
    public.is_admin_or_owner()
    OR public.has_page_access('overview')
  );

-- ============================================================================
-- 2. RPC Function: public.get_site_traffic_summary(p_days integer DEFAULT 30)
--    Returns visit counts & unique visitors excluding all Staff / Admin / Owner
-- ============================================================================
DROP FUNCTION IF EXISTS public.get_site_traffic_summary(integer);
DROP FUNCTION IF EXISTS public.get_site_traffic_summary();

CREATE OR REPLACE FUNCTION public.get_site_traffic_summary(p_days integer DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_days integer;
  v_today_bkk date;
  v_result jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT (
    public.is_admin_or_owner()
    OR public.has_page_access('overview')
  ) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  v_days := LEAST(GREATEST(COALESCE(p_days, 30), 1), 365);
  v_today_bkk := (now() AT TIME ZONE 'Asia/Bangkok')::date;

  WITH staff_discord_ids AS (
    SELECT DISTINCT p.discord_id
    FROM public.profiles p
    WHERE p.discord_id IS NOT NULL
      AND (
        p.role IN ('owner', 'admin')
        OR EXISTS (
          SELECT 1 FROM public.user_roles ur
          WHERE ur.user_id = p.id
            AND ur.role IN ('moderator', 'admin')
        )
        OR EXISTS (
          SELECT 1
          FROM public.user_custom_permissions ucp
          JOIN public.custom_permissions cp ON cp.id = ucp.permission_id
          WHERE ucp.user_id = p.id
            AND cardinality(cp.allowed_pages) > 0
        )
      )
  ),
  staff_visitor_ids AS (
    SELECT DISTINCT spv.visitor_id
    FROM public.site_page_views spv
    WHERE spv.user_id IN (SELECT discord_id FROM staff_discord_ids)
  ),
  clean_views AS (
    SELECT
      spv.visitor_id,
      spv.session_id,
      spv.path,
      spv.created_at,
      (spv.created_at AT TIME ZONE 'Asia/Bangkok')::date AS view_date
    FROM public.site_page_views spv
    WHERE spv.path NOT LIKE '/admin%'
      AND (spv.user_id IS NULL OR spv.user_id NOT IN (SELECT discord_id FROM staff_discord_ids))
      AND spv.visitor_id NOT IN (SELECT visitor_id FROM staff_visitor_ids)
  ),
  totals AS (
    SELECT
      COUNT(*)::bigint AS total_visits,
      COUNT(DISTINCT visitor_id)::bigint AS unique_visitors,
      COUNT(*) FILTER (WHERE view_date = v_today_bkk)::bigint AS today_visits,
      COUNT(DISTINCT visitor_id) FILTER (WHERE view_date = v_today_bkk)::bigint AS today_unique_visitors,
      COUNT(*) FILTER (WHERE created_at >= now() - make_interval(days => v_days))::bigint AS period_visits,
      COUNT(DISTINCT visitor_id) FILTER (WHERE created_at >= now() - make_interval(days => v_days))::bigint AS period_unique_visitors
    FROM clean_views
  ),
  date_series AS (
    SELECT generate_series(v_today_bkk - 13, v_today_bkk, interval '1 day')::date AS d
  ),
  daily_agg AS (
    SELECT
      ds.d AS view_date,
      COUNT(cv.visitor_id)::bigint AS visits,
      COUNT(DISTINCT cv.visitor_id)::bigint AS unique_visitors
    FROM date_series ds
    LEFT JOIN clean_views cv ON cv.view_date = ds.d
    GROUP BY ds.d
    ORDER BY ds.d ASC
  ),
  top_paths_agg AS (
    SELECT
      path,
      COUNT(*)::bigint AS visits,
      COUNT(DISTINCT visitor_id)::bigint AS unique_visitors
    FROM clean_views
    WHERE created_at >= now() - make_interval(days => v_days)
    GROUP BY path
    ORDER BY visits DESC
    LIMIT 5
  )
  SELECT jsonb_build_object(
    'total_visits', t.total_visits,
    'unique_visitors', t.unique_visitors,
    'today_visits', t.today_visits,
    'today_unique_visitors', t.today_unique_visitors,
    'period_visits', t.period_visits,
    'period_unique_visitors', t.period_unique_visitors,
    'period_days', v_days,
    'daily', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'date', to_char(da.view_date, 'YYYY-MM-DD'),
            'visits', da.visits,
            'unique_visitors', da.unique_visitors
          )
          ORDER BY da.view_date ASC
        )
        FROM daily_agg da
      ),
      '[]'::jsonb
    ),
    'top_paths', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'path', tp.path,
            'visits', tp.visits,
            'unique_visitors', tp.unique_visitors
          )
          ORDER BY tp.visits DESC
        )
        FROM top_paths_agg tp
      ),
      '[]'::jsonb
    )
  )
  INTO v_result
  FROM totals t;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_site_traffic_summary(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_site_traffic_summary(integer) TO authenticated;
