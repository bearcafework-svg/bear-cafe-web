-- Public-safe RPC to fetch server reviews along with reviewer display name & avatar
-- Allows non-logged-in visitors (anon) to see reviewer names/avatars without opening SELECT RLS on public.profiles.

CREATE OR REPLACE FUNCTION public.get_server_reviews(_server_id uuid)
RETURNS TABLE (
  id uuid,
  server_id uuid,
  user_id text,
  rating smallint,
  comment text,
  created_at timestamptz,
  updated_at timestamptz,
  username text,
  discord_username text,
  avatar_url text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    sr.id,
    sr.server_id,
    sr.user_id,
    sr.rating,
    sr.comment,
    sr.created_at,
    sr.updated_at,
    p.username,
    p.discord_username,
    p.avatar_url
  FROM public.server_ratings sr
  LEFT JOIN LATERAL (
    SELECT pr.username, pr.discord_username, pr.avatar_url
    FROM public.profiles pr
    WHERE pr.discord_id = sr.user_id
    ORDER BY pr.updated_at DESC NULLS LAST
    LIMIT 1
  ) p ON true
  WHERE sr.server_id = _server_id
  ORDER BY sr.updated_at DESC;
$$;

GRANT EXECUTE ON FUNCTION public.get_server_reviews(uuid) TO anon, authenticated;
