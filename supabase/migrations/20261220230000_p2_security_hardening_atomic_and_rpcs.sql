-- ============================================================================
-- P2 Security Hardening Migration:
--   - [MED-01] Atomic slot claim RPCs for redeem-code & check-in (anti-TOCTOU)
--   - [MED-04] Lock direct writes on server_click_stats -> increment-only RPC
--   - [POT-03] Revoke unnecessary EXECUTE grants on internal RPCs
--   - [POT-04] Lock bump_count tampering in guard_discord_servers_owner_update
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. [MED-01a] Atomic Redeem Code Slot Claim (prevents concurrent double-redeem)
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.redeem_logs') IS NOT NULL THEN
    -- Deduplicate any legacy duplicate (discord_id, code) rows before adding unique index
    DELETE FROM public.redeem_logs a
    USING public.redeem_logs b
    WHERE a.discord_id = b.discord_id
      AND a.code = b.code
      AND a.ctid < b.ctid;

    IF NOT EXISTS (
      SELECT 1 FROM pg_indexes
      WHERE schemaname = 'public' AND indexname = 'uq_redeem_logs_discord_id_code'
    ) THEN
      CREATE UNIQUE INDEX uq_redeem_logs_discord_id_code
        ON public.redeem_logs (discord_id, code);
    END IF;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.claim_redeem_code_slot(
  _discord_id text,
  _code text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code_row public.redeem_codes%ROWTYPE;
BEGIN
  IF NOT (auth.role() = 'service_role' OR current_user IN ('postgres', 'supabase_admin')) THEN
    RAISE EXCEPTION 'Forbidden: service_role required' USING ERRCODE = '42501';
  END IF;

  -- Lock the redeem_codes row so concurrent requests serialize cleanly
  SELECT * INTO v_code_row
  FROM public.redeem_codes
  WHERE code = _code
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_code');
  END IF;

  IF NOT COALESCE(v_code_row.is_enabled, false) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'disabled');
  END IF;

  IF v_code_row.start_at IS NOT NULL AND v_code_row.start_at > now() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_started');
  END IF;

  IF v_code_row.end_at IS NOT NULL AND v_code_row.end_at < now() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'expired');
  END IF;

  IF v_code_row.max_uses IS NOT NULL AND v_code_row.max_uses > 0
     AND COALESCE(v_code_row.used_count, 0) >= v_code_row.max_uses THEN
    RETURN jsonb_build_object('ok', false, 'error', 'limit_reached');
  END IF;

  -- Insert-first enforces atomic single-redemption per user via unique index
  BEGIN
    INSERT INTO public.redeem_logs (discord_id, code, reward_details)
    VALUES (_discord_id, v_code_row.code, '{}'::jsonb);
  EXCEPTION WHEN unique_violation THEN
    RETURN jsonb_build_object('ok', false, 'error', 'already_redeemed');
  END;

  UPDATE public.redeem_codes
  SET used_count = COALESCE(used_count, 0) + 1
  WHERE code = v_code_row.code;

  RETURN jsonb_build_object(
    'ok', true,
    'code', v_code_row.code,
    'reward_type', v_code_row.reward_type,
    'points', v_code_row.points,
    'role_id', v_code_row.role_id
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.claim_redeem_code_slot(text, text) FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.claim_redeem_code_slot(text, text) TO service_role;

-- ----------------------------------------------------------------------------
-- 2. [MED-01b] Atomic Check-in Day Slot Claim (daily & makeup)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.claim_checkin_day_slot(
  _discord_id text,
  _year int,
  _month int,
  _day_number int,
  _is_makeup boolean DEFAULT false,
  _makeup_max int DEFAULT 5
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cycle public.checkin_cycles%ROWTYPE;
  v_completed int[];
  v_makeup int[];
BEGIN
  IF NOT (auth.role() = 'service_role' OR current_user IN ('postgres', 'supabase_admin')) THEN
    RAISE EXCEPTION 'Forbidden: service_role required' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.checkin_cycles (discord_id, year, month)
  VALUES (_discord_id, _year, _month)
  ON CONFLICT (discord_id, year, month) DO NOTHING;

  SELECT * INTO v_cycle
  FROM public.checkin_cycles
  WHERE discord_id = _discord_id AND year = _year AND month = _month
  FOR UPDATE;

  v_completed := COALESCE(v_cycle.completed_days, ARRAY[]::int[]);
  v_makeup := COALESCE(v_cycle.makeup_days, ARRAY[]::int[]);

  IF _day_number = ANY(v_completed) OR _day_number = ANY(v_makeup) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', CASE WHEN _is_makeup THEN 'day_already_filled' ELSE 'already_checked_in' END
    );
  END IF;

  IF _is_makeup THEN
    IF COALESCE(array_length(v_makeup, 1), 0) >= _makeup_max THEN
      RETURN jsonb_build_object('ok', false, 'error', 'makeup_quota_exceeded');
    END IF;
    v_makeup := array_append(v_makeup, _day_number);
    UPDATE public.checkin_cycles
    SET makeup_days = v_makeup
    WHERE id = v_cycle.id;
  ELSE
    v_completed := array_append(v_completed, _day_number);
    UPDATE public.checkin_cycles
    SET completed_days = v_completed
    WHERE id = v_cycle.id;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'cycle_id', v_cycle.id,
    'completed_days', v_completed,
    'makeup_days', v_makeup,
    'big_reward_claimed', COALESCE(v_cycle.big_reward_claimed, false)
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.claim_checkin_day_slot(text, int, int, int, boolean, int) FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.claim_checkin_day_slot(text, int, int, int, boolean, int) TO service_role;

-- ----------------------------------------------------------------------------
-- 3. [MED-04] Lock direct public INSERT/UPDATE on server_click_stats
--    Replace with increment-only SECURITY DEFINER RPC (+1 per call)
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.server_click_stats') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "Allow public insert server_click_stats" ON public.server_click_stats';
    EXECUTE 'DROP POLICY IF EXISTS "Allow public update server_click_stats" ON public.server_click_stats';
    EXECUTE 'DROP POLICY IF EXISTS "Allow authenticated insert server_click_stats" ON public.server_click_stats';
    EXECUTE 'DROP POLICY IF EXISTS "Allow authenticated update server_click_stats" ON public.server_click_stats';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.increment_server_click_stat(_server_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Bangkok')::date;
  v_existing_id uuid;
BEGIN
  -- Verify server exists and is approved
  IF NOT EXISTS (
    SELECT 1 FROM public.discord_servers
    WHERE id = _server_id AND status = 'approved'
  ) THEN
    RETURN;
  END IF;

  SELECT id INTO v_existing_id
  FROM public.server_click_stats
  WHERE server_id = _server_id AND stat_date = v_today
  FOR UPDATE;

  IF v_existing_id IS NOT NULL THEN
    UPDATE public.server_click_stats
    SET click_count = COALESCE(click_count, 0) + 1
    WHERE id = v_existing_id;
  ELSE
    INSERT INTO public.server_click_stats (server_id, stat_date, click_count)
    VALUES (_server_id, v_today, 1);
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.increment_server_click_stat(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.increment_server_click_stat(uuid) TO anon, authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 4. [POT-03] Revoke unnecessary EXECUTE grants on internal RPCs
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regprocedure('public.clean_old_dm_broadcast_logs()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.clean_old_dm_broadcast_logs() FROM anon, authenticated, public;
    GRANT EXECUTE ON FUNCTION public.clean_old_dm_broadcast_logs() TO service_role;
  END IF;

  IF to_regprocedure('public.cleanup_old_sessions()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.cleanup_old_sessions() FROM anon, public;
  END IF;

  IF to_regprocedure('public.complete_expired_sessions()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.complete_expired_sessions() FROM anon, public;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 5. [POT-04] Lock bump_count tampering in guard_discord_servers_owner_update
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_discord_servers_owner_update()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_cooldown_days INT := 7;
BEGIN
  -- Allow service role, database superuser/admin, and staff with discord-servers access
  IF auth.role() = 'service_role'
     OR current_user IN ('postgres', 'supabase_admin')
     OR public.is_admin_or_owner()
     OR public.has_page_access('discord-servers') THEN
    RETURN NEW;
  END IF;

  -- Prevent non-admin server owners from tampering with admin-managed or system-managed columns
  IF NEW.status IS DISTINCT FROM OLD.status
     OR NEW.is_verified IS DISTINCT FROM OLD.is_verified
     OR NEW.is_partner IS DISTINCT FROM OLD.is_partner
     OR NEW.is_pinned IS DISTINCT FROM OLD.is_pinned
     OR NEW.owner_id IS DISTINCT FROM OLD.owner_id
     OR NEW.discord_id IS DISTINCT FROM OLD.discord_id
     OR NEW.qc_comment IS DISTINCT FROM OLD.qc_comment
     OR NEW.click_count IS DISTINCT FROM OLD.click_count
     OR NEW.custom_slug IS DISTINCT FROM OLD.custom_slug
     OR NEW.kuma_boost_expires_at IS DISTINCT FROM OLD.kuma_boost_expires_at
     OR NEW.kuma_active_players_today IS DISTINCT FROM OLD.kuma_active_players_today
     OR NEW.kuma_last_active_date IS DISTINCT FROM OLD.kuma_last_active_date THEN
    RAISE EXCEPTION 'Unauthorized modification of protected discord_servers column';
  END IF;

  -- Prevent arbitrary bump_count manipulation (only allow +1 when bumped_at legitimately advances)
  IF NEW.bump_count IS DISTINCT FROM OLD.bump_count THEN
    IF NEW.bumped_at IS NOT DISTINCT FROM OLD.bumped_at
       OR NEW.bump_count IS DISTINCT FROM (COALESCE(OLD.bump_count, 0) + 1) THEN
      RAISE EXCEPTION 'Unauthorized modification of bump_count';
    END IF;
  END IF;

  -- Prevent setting bumped_at into the future and enforce dynamic bump cooldown (3d Premium/Boost vs 7d Standard)
  IF NEW.bumped_at IS DISTINCT FROM OLD.bumped_at THEN
    IF NEW.bumped_at > (NOW() + interval '1 minute') THEN
      RAISE EXCEPTION 'Invalid bumped_at timestamp';
    END IF;

    IF OLD.bumped_at IS NOT NULL THEN
      SELECT COALESCE(e.effective_bump_cooldown_days, 7)
      INTO v_cooldown_days
      FROM public.get_server_entitlement(OLD.discord_id) e
      LIMIT 1;

      IF NOW() < (OLD.bumped_at + make_interval(days => GREATEST(1, COALESCE(v_cooldown_days, 7)))) THEN
        RAISE EXCEPTION 'Bump cooldown active (% days required)', COALESCE(v_cooldown_days, 7);
      END IF;
    END IF;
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
