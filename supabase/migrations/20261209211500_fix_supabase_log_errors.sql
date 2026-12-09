-- Fix production Supabase log errors:
-- 1. site_page_views 401 ("permission denied for table profiles" for anon)
-- 2. discord_servers.custom_slug missing column
-- 3. server_clicks missing UNIQUE (server_id, user_id) & server_click_stats RLS
-- 4. web_notifications 403 on review submission via safe SECURITY DEFINER RPC

-- 1. Split site_page_views INSERT policy so anon never references public.profiles
DROP POLICY IF EXISTS "Allow public insert site page views" ON public.site_page_views;
DROP POLICY IF EXISTS "Allow anon insert site page views" ON public.site_page_views;
DROP POLICY IF EXISTS "Allow authenticated insert site page views" ON public.site_page_views;

CREATE POLICY "Allow anon insert site page views"
  ON public.site_page_views
  FOR INSERT
  TO anon
  WITH CHECK (user_id IS NULL);

CREATE POLICY "Allow authenticated insert site page views"
  ON public.site_page_views
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id IS NULL
    OR user_id = (SELECT p.discord_id FROM public.profiles p WHERE p.id = auth.uid())
  );

-- 2. Ensure custom_slug exists on discord_servers
ALTER TABLE public.discord_servers
  ADD COLUMN IF NOT EXISTS custom_slug text;

CREATE INDEX IF NOT EXISTS idx_discord_servers_custom_slug
  ON public.discord_servers (custom_slug)
  WHERE custom_slug IS NOT NULL;

-- 3a. Ensure UNIQUE (server_id, user_id) on server_clicks
DELETE FROM public.server_clicks a
USING public.server_clicks b
WHERE a.server_id = b.server_id
  AND a.user_id = b.user_id
  AND a.ctid < b.ctid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.server_clicks'::regclass AND contype = 'u'
  ) THEN
    ALTER TABLE public.server_clicks
      ADD CONSTRAINT server_clicks_server_id_user_id_key UNIQUE (server_id, user_id);
  END IF;
END $$;

-- 3b. Allow public insert/update on server_click_stats
DROP POLICY IF EXISTS "Allow public insert server_click_stats" ON public.server_click_stats;
CREATE POLICY "Allow public insert server_click_stats"
  ON public.server_click_stats
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public update server_click_stats" ON public.server_click_stats;
CREATE POLICY "Allow public update server_click_stats"
  ON public.server_click_stats
  FOR UPDATE
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

-- 4. Safe SECURITY DEFINER RPC to notify server owner in web_notifications when reviewed
--    (keeps web_notifications RLS locked so regular users cannot insert arbitrary notifications)
CREATE OR REPLACE FUNCTION public.notify_server_owner_review(
  _server_id uuid,
  _rating smallint,
  _comment text DEFAULT NULL,
  _is_edit boolean DEFAULT false
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_discord_id text;
  v_caller_name text;
  v_server_name text;
  v_owner_discord_id text;
  v_owner_profile_id uuid;
  v_snippet text := '';
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN;
  END IF;

  IF _rating IS NULL OR _rating < 1 OR _rating > 5 THEN
    RETURN;
  END IF;

  SELECT p.discord_id, COALESCE(NULLIF(p.username, ''), NULLIF(p.discord_username, ''), 'สมาชิกในคอมมูนิตี้')
  INTO v_caller_discord_id, v_caller_name
  FROM public.profiles p
  WHERE p.id = auth.uid()
  LIMIT 1;

  SELECT s.name, s.owner_id
  INTO v_server_name, v_owner_discord_id
  FROM public.discord_servers s
  WHERE s.id = _server_id
  LIMIT 1;

  IF v_owner_discord_id IS NULL OR v_owner_discord_id = v_caller_discord_id THEN
    RETURN;
  END IF;

  SELECT p.id
  INTO v_owner_profile_id
  FROM public.profiles p
  WHERE p.discord_id = v_owner_discord_id
  ORDER BY p.updated_at DESC NULLS LAST
  LIMIT 1;

  IF v_owner_profile_id IS NULL THEN
    RETURN;
  END IF;

  IF _comment IS NOT NULL AND btrim(_comment) <> '' THEN
    v_snippet := E'\n"' || CASE
      WHEN char_length(btrim(_comment)) > 100 THEN left(btrim(_comment), 97) || '...'
      ELSE btrim(_comment)
    END || '"';
  END IF;

  INSERT INTO public.web_notifications (user_id, title, message, type)
  VALUES (
    v_owner_profile_id,
    CASE
      WHEN _is_edit THEN 'มีผู้แก้ไขรีวิวสำหรับ "' || v_server_name || '" ⭐'
      ELSE 'มีรีวิวใหม่สำหรับ "' || v_server_name || '" ⭐'
    END,
    v_caller_name || ' ให้คะแนน ' || _rating || '/5 ดาว' || v_snippet,
    'info'
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.notify_server_owner_review(uuid, smallint, text, boolean) TO authenticated;
