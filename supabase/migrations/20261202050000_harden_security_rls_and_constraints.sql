-- Migration: Harden RLS policies, triggers, and CHECK constraints for
-- server_ratings, discord_servers, and healing_messages.

-- ============================================================================
-- 1. server_ratings: Tighten RLS (own user_id, block self-review) & CHECKs
-- ============================================================================

DROP POLICY IF EXISTS "server_ratings_manage" ON public.server_ratings;
DROP POLICY IF EXISTS "Users can delete own rating" ON public.server_ratings;
DROP POLICY IF EXISTS "server_ratings_insert_own" ON public.server_ratings;
DROP POLICY IF EXISTS "server_ratings_update_own" ON public.server_ratings;
DROP POLICY IF EXISTS "server_ratings_delete_own" ON public.server_ratings;

CREATE POLICY "server_ratings_insert_own"
  ON public.server_ratings
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = (SELECT p.discord_id FROM public.profiles p WHERE p.id = auth.uid())
    AND NOT EXISTS (
      SELECT 1
      FROM public.discord_servers s
      WHERE s.id = server_id
        AND s.owner_id = user_id
    )
  );

CREATE POLICY "server_ratings_update_own"
  ON public.server_ratings
  FOR UPDATE
  TO authenticated
  USING (
    user_id = (SELECT p.discord_id FROM public.profiles p WHERE p.id = auth.uid())
    OR public.is_admin_or_owner()
  )
  WITH CHECK (
    public.is_admin_or_owner()
    OR (
      user_id = (SELECT p.discord_id FROM public.profiles p WHERE p.id = auth.uid())
      AND NOT EXISTS (
        SELECT 1
        FROM public.discord_servers s
        WHERE s.id = server_id
          AND s.owner_id = user_id
      )
    )
  );

CREATE POLICY "server_ratings_delete_own"
  ON public.server_ratings
  FOR DELETE
  TO authenticated
  USING (
    user_id = (SELECT p.discord_id FROM public.profiles p WHERE p.id = auth.uid())
    OR public.is_admin_or_owner()
  );

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'server_ratings_rating_range_chk'
      AND conrelid = 'public.server_ratings'::regclass
  ) THEN
    ALTER TABLE public.server_ratings
      ADD CONSTRAINT server_ratings_rating_range_chk
      CHECK (rating >= 1 AND rating <= 5) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'server_ratings_comment_length_chk'
      AND conrelid = 'public.server_ratings'::regclass
  ) THEN
    ALTER TABLE public.server_ratings
      ADD CONSTRAINT server_ratings_comment_length_chk
      CHECK (comment IS NULL OR char_length(comment) <= 500) NOT VALID;
  END IF;
END $$;

-- ============================================================================
-- 2. discord_servers: BEFORE UPDATE trigger locking admin columns & invite_url
-- ============================================================================

CREATE OR REPLACE FUNCTION public.guard_discord_servers_owner_update()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  -- Allow service role, database superuser/admin, and staff with discord-servers access
  IF auth.role() = 'service_role'
     OR current_user IN ('postgres', 'supabase_admin')
     OR public.is_admin_or_owner()
     OR public.has_page_access('discord-servers') THEN
    RETURN NEW;
  END IF;

  -- Prevent non-admin server owners from tampering with admin-managed or immutable columns
  IF NEW.status IS DISTINCT FROM OLD.status
     OR NEW.is_verified IS DISTINCT FROM OLD.is_verified
     OR NEW.is_partner IS DISTINCT FROM OLD.is_partner
     OR NEW.is_pinned IS DISTINCT FROM OLD.is_pinned
     OR NEW.owner_id IS DISTINCT FROM OLD.owner_id
     OR NEW.discord_id IS DISTINCT FROM OLD.discord_id
     OR NEW.qc_comment IS DISTINCT FROM OLD.qc_comment
     OR NEW.click_count IS DISTINCT FROM OLD.click_count
     OR NEW.custom_slug IS DISTINCT FROM OLD.custom_slug THEN
    RAISE EXCEPTION 'Unauthorized modification of protected discord_servers column';
  END IF;

  -- Prevent setting bumped_at into the future to permanently pin to top
  IF NEW.bumped_at IS DISTINCT FROM OLD.bumped_at
     AND NEW.bumped_at > (now() + interval '1 minute') THEN
    RAISE EXCEPTION 'Invalid bumped_at timestamp';
  END IF;

  -- Enforce legitimate HTTPS Discord invite URL format when updated by owner
  IF NEW.invite_url IS DISTINCT FROM OLD.invite_url THEN
    IF NEW.invite_url IS NULL
       OR NEW.invite_url !~* '^https://(www\.)?(discord\.gg|discord\.com/invite|discordapp\.com/invite)/[A-Za-z0-9-]+$' THEN
      RAISE EXCEPTION 'Invalid Discord invite_url format';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_discord_servers_owner_update ON public.discord_servers;
CREATE TRIGGER trg_guard_discord_servers_owner_update
  BEFORE UPDATE ON public.discord_servers
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_discord_servers_owner_update();

-- ============================================================================
-- 3. healing_messages: Enforce status = 'pending' in RLS & length 10..150 CHECK
-- ============================================================================

DROP POLICY IF EXISTS "healing_messages_insert_own" ON public.healing_messages;
CREATE POLICY "healing_messages_insert_own"
  ON public.healing_messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    author_id = auth.uid()
    AND status = 'pending'
  );

DROP POLICY IF EXISTS "healing_messages_update_own" ON public.healing_messages;
CREATE POLICY "healing_messages_update_own"
  ON public.healing_messages
  FOR UPDATE
  TO authenticated
  USING (author_id = auth.uid())
  WITH CHECK (
    author_id = auth.uid()
    AND status = 'pending'
  );

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'healing_messages_length_chk'
      AND conrelid = 'public.healing_messages'::regclass
  ) THEN
    ALTER TABLE public.healing_messages
      ADD CONSTRAINT healing_messages_length_chk
      CHECK (char_length(btrim(message)) >= 10 AND char_length(btrim(message)) <= 150) NOT VALID;
  END IF;
END $$;
