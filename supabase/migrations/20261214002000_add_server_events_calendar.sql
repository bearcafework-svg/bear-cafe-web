-- ============================================================================
-- Migration: Server Events Calendar (Standard: 1 event | Premium: 3 events + Reminders + Spotlight)
-- Driven by Unified Server Entitlements (server_plan_definitions + get_server_entitlement).
-- ============================================================================

-- 1. Server Events Table
CREATE TABLE IF NOT EXISTS public.server_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  server_id UUID NOT NULL REFERENCES public.discord_servers(id) ON DELETE CASCADE,
  guild_id VARCHAR(32) NOT NULL,
  owner_discord_id VARCHAR(32) NOT NULL,
  title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 100),
  description TEXT CHECK (description IS NULL OR char_length(description) <= 500),
  category VARCHAR(32) NOT NULL DEFAULT 'minigame'
    CHECK (category IN ('minigame', 'giveaway', 'voice', 'tournament', 'community')),
  reward_summary TEXT CHECK (reward_summary IS NULL OR char_length(reward_summary) <= 120),
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ,
  is_premium_event BOOLEAN NOT NULL DEFAULT false,
  notify_channel_id VARCHAR(32),
  reminder_sent_at TIMESTAMPTZ,
  interested_count INT NOT NULL DEFAULT 0,
  status VARCHAR(16) NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_server_events_starts_at_status
  ON public.server_events (starts_at ASC)
  WHERE status = 'scheduled';

CREATE INDEX IF NOT EXISTS idx_server_events_server_id_status
  ON public.server_events (server_id, status, starts_at ASC);

CREATE INDEX IF NOT EXISTS idx_server_events_pending_reminders
  ON public.server_events (starts_at ASC)
  WHERE status = 'scheduled' AND reminder_sent_at IS NULL;

-- 2. Enforce Quota & Entitlement Trigger on server_events
CREATE OR REPLACE FUNCTION public.enforce_server_event_quota()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_server RECORD;
  v_caller_discord_id TEXT;
  v_ent RECORD;
  v_active_count INT := 0;
  v_max_events INT := 1;
  v_is_admin BOOLEAN := false;
BEGIN
  v_is_admin := (
    auth.role() = 'service_role'
    OR current_user IN ('postgres', 'supabase_admin')
    OR public.is_admin_or_owner()
    OR public.has_page_access('discord-servers')
  );

  SELECT id, discord_id, owner_id, status
  INTO v_server
  FROM public.discord_servers
  WHERE id = NEW.server_id
  LIMIT 1;

  IF NOT FOUND OR v_server.status <> 'approved' THEN
    RAISE EXCEPTION 'Server must be approved on Bear Café Discovery before creating events';
  END IF;

  IF NOT v_is_admin THEN
    SELECT p.discord_id INTO v_caller_discord_id
    FROM public.profiles p
    WHERE p.id = auth.uid()
    LIMIT 1;

    IF v_caller_discord_id IS NULL OR v_caller_discord_id <> v_server.owner_id THEN
      RAISE EXCEPTION 'Only the server owner can manage events for this server' USING ERRCODE = '42501';
    END IF;
  END IF;

  -- Lock authoritative columns from DB
  NEW.guild_id := COALESCE(v_server.discord_id, NEW.guild_id);
  NEW.owner_discord_id := v_server.owner_id;
  NEW.updated_at := NOW();

  IF NEW.ends_at IS NULL THEN
    NEW.ends_at := NEW.starts_at + interval '2 hours';
  ELSIF NEW.ends_at <= NEW.starts_at THEN
    RAISE EXCEPTION 'Event end time must be after start time';
  END IF;

  -- Resolve capabilities from Unified Entitlements
  SELECT is_premium, max_calendar_events, allow_event_reminders
  INTO v_ent
  FROM public.get_server_entitlement(v_server.discord_id)
  LIMIT 1;

  v_max_events := COALESCE(v_ent.max_calendar_events, 1);

  IF TG_OP = 'INSERT' THEN
    NEW.is_premium_event := COALESCE(v_ent.is_premium, false);
    NEW.interested_count := 0;
    NEW.reminder_sent_at := NULL;

    IF NOT COALESCE(v_ent.allow_event_reminders, false) THEN
      NEW.notify_channel_id := NULL;
    END IF;

    IF NEW.status = 'scheduled' AND NOT v_is_admin THEN
      SELECT COUNT(*)::INT INTO v_active_count
      FROM public.server_events
      WHERE server_id = NEW.server_id
        AND status = 'scheduled'
        AND COALESCE(ends_at, starts_at + interval '2 hours') > NOW();

      IF v_active_count >= v_max_events THEN
        RAISE EXCEPTION 'Event quota exceeded (%/%)', v_active_count, v_max_events;
      END IF;
    END IF;
  ELSIF TG_OP = 'UPDATE' AND NOT v_is_admin THEN
    -- Prevent tampering with system-managed fields
    NEW.server_id := OLD.server_id;
    NEW.guild_id := OLD.guild_id;
    NEW.owner_discord_id := OLD.owner_discord_id;
    NEW.is_premium_event := OLD.is_premium_event;
    NEW.interested_count := OLD.interested_count;
    NEW.reminder_sent_at := OLD.reminder_sent_at;

    IF NOT COALESCE(v_ent.allow_event_reminders, false) THEN
      NEW.notify_channel_id := NULL;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_server_event_quota ON public.server_events;
CREATE TRIGGER trg_enforce_server_event_quota
  BEFORE INSERT OR UPDATE ON public.server_events
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_server_event_quota();

ALTER TABLE public.server_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public view scheduled server events" ON public.server_events;
CREATE POLICY "Public view scheduled server events"
  ON public.server_events
  FOR SELECT
  TO anon, authenticated
  USING (
    status = 'scheduled'
    AND EXISTS (
      SELECT 1 FROM public.discord_servers d
      WHERE d.id = server_events.server_id
        AND d.status = 'approved'
    )
  );

DROP POLICY IF EXISTS "Owners manage own server events" ON public.server_events;
CREATE POLICY "Owners manage own server events"
  ON public.server_events
  FOR ALL
  TO authenticated
  USING (
    public.is_admin_or_owner()
    OR public.has_page_access('discord-servers')
    OR owner_discord_id = (SELECT p.discord_id FROM public.profiles p WHERE p.id = auth.uid() LIMIT 1)
  )
  WITH CHECK (
    public.is_admin_or_owner()
    OR public.has_page_access('discord-servers')
    OR EXISTS (
      SELECT 1 FROM public.discord_servers d
      JOIN public.profiles p ON p.id = auth.uid()
      WHERE d.id = server_events.server_id
        AND d.owner_id = p.discord_id
        AND d.status = 'approved'
    )
  );

GRANT SELECT ON public.server_events TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.server_events TO authenticated;

-- 3. Server Event Reminders / Interested Table
CREATE TABLE IF NOT EXISTS public.server_event_reminders (
  event_id UUID NOT NULL REFERENCES public.server_events(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  discord_id VARCHAR(32),
  notify_discord_dm BOOLEAN NOT NULL DEFAULT true,
  reminded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (event_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_server_event_reminders_user
  ON public.server_event_reminders (user_id);

CREATE INDEX IF NOT EXISTS idx_server_event_reminders_pending
  ON public.server_event_reminders (event_id)
  WHERE reminded_at IS NULL;

CREATE OR REPLACE FUNCTION public.sync_server_event_interested_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.server_events
    SET interested_count = COALESCE(interested_count, 0) + 1
    WHERE id = NEW.event_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.server_events
    SET interested_count = GREATEST(0, COALESCE(interested_count, 0) - 1)
    WHERE id = OLD.event_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_server_event_interested_count ON public.server_event_reminders;
CREATE TRIGGER trg_sync_server_event_interested_count
  AFTER INSERT OR DELETE ON public.server_event_reminders
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_server_event_interested_count();

ALTER TABLE public.server_event_reminders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own event reminders" ON public.server_event_reminders;
CREATE POLICY "Users manage own event reminders"
  ON public.server_event_reminders
  FOR ALL
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.server_event_reminders TO authenticated;
