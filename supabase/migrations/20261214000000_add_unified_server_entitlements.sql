-- ============================================================================
-- Migration: Unified Server Premium & Entitlements (Bot + Web Single Source of Truth)
-- Supports future plan tiers, dynamic capability changes, and subscription ledger.
-- ============================================================================

-- 1. Data-Driven Plan Definitions Table
CREATE TABLE IF NOT EXISTS public.server_plan_definitions (
  plan_code VARCHAR(32) PRIMARY KEY,
  display_name TEXT NOT NULL,
  rank_order INT NOT NULL DEFAULT 0,
  max_minigames INT NOT NULL DEFAULT 5,
  allow_heavy_games BOOLEAN NOT NULL DEFAULT false,
  max_store_items INT NOT NULL DEFAULT 10,
  max_calendar_events INT NOT NULL DEFAULT 1,
  allow_event_reminders BOOLEAN NOT NULL DEFAULT false,
  allow_event_spotlight BOOLEAN NOT NULL DEFAULT false,
  allow_live_voice_rooms BOOLEAN NOT NULL DEFAULT false,
  allow_custom_slug BOOLEAN NOT NULL DEFAULT false,
  bump_cooldown_days INT NOT NULL DEFAULT 7,
  extra_features JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.server_plan_definitions (
  plan_code, display_name, rank_order,
  max_minigames, allow_heavy_games, max_store_items,
  max_calendar_events, allow_event_reminders, allow_event_spotlight,
  allow_live_voice_rooms, allow_custom_slug, bump_cooldown_days, extra_features
)
VALUES
  (
    'standard', 'Standard', 0,
    5, false, 10,
    1, false, false,
    false, false, 7, '{}'::jsonb
  ),
  (
    'premium', 'Bear Café Premium', 10,
    99, true, 30,
    3, true, true,
    true, true, 3, '{}'::jsonb
  )
ON CONFLICT (plan_code) DO NOTHING;

ALTER TABLE public.server_plan_definitions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read server_plan_definitions" ON public.server_plan_definitions;
CREATE POLICY "Public read server_plan_definitions"
  ON public.server_plan_definitions
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins manage server_plan_definitions" ON public.server_plan_definitions;
CREATE POLICY "Admins manage server_plan_definitions"
  ON public.server_plan_definitions
  FOR ALL
  TO authenticated
  USING (public.is_admin_or_owner() OR public.has_page_access('kuma-tenants'))
  WITH CHECK (public.is_admin_or_owner() OR public.has_page_access('kuma-tenants'));

GRANT SELECT ON public.server_plan_definitions TO anon, authenticated;

-- 2. Extend tenant_configs with Paid vs Earned tracking (100% backward-compatible with plan/expires_at)
ALTER TABLE public.tenant_configs
  ADD COLUMN IF NOT EXISTS paid_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS earned_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS earned_days_month_key VARCHAR(7),
  ADD COLUMN IF NOT EXISTS earned_days_this_month INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_earned_reward_date DATE,
  ADD COLUMN IF NOT EXISTS active_streak_days INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_expiry_warn_at TIMESTAMPTZ;

-- Backfill existing paid/manual premium customers safely
UPDATE public.tenant_configs
SET paid_expires_at = expires_at
WHERE plan = 'premium'
  AND expires_at IS NOT NULL
  AND paid_expires_at IS NULL;

-- 3. Extend discord_servers with Kuma Active Boost metadata (needed by unified entitlement resolver)
ALTER TABLE public.discord_servers
  ADD COLUMN IF NOT EXISTS kuma_boost_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS kuma_active_players_today INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS kuma_last_active_date DATE;

CREATE INDEX IF NOT EXISTS idx_discord_servers_kuma_boost
  ON public.discord_servers (kuma_boost_expires_at)
  WHERE kuma_boost_expires_at IS NOT NULL;

-- 4. Subscription Ledger / Audit Log (for Activity, Admin, Web Payments, Plan Changes, Transfers)
CREATE TABLE IF NOT EXISTS public.server_subscription_ledger (
  id BIGSERIAL PRIMARY KEY,
  guild_id VARCHAR(32) NOT NULL,
  source VARCHAR(32) NOT NULL
    CHECK (source IN ('kuma_activity', 'admin_grant', 'web_purchase', 'voucher', 'plan_change', 'transfer', 'revoke')),
  plan_code VARCHAR(32) NOT NULL DEFAULT 'premium',
  days_delta INT NOT NULL DEFAULT 0,
  previous_expires_at TIMESTAMPTZ,
  new_expires_at TIMESTAMPTZ,
  actor_discord_id VARCHAR(32),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_server_sub_ledger_guild_created
  ON public.server_subscription_ledger (guild_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_server_sub_ledger_source_created
  ON public.server_subscription_ledger (source, created_at DESC);

ALTER TABLE public.server_subscription_ledger ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins read server_subscription_ledger" ON public.server_subscription_ledger;
CREATE POLICY "Admins read server_subscription_ledger"
  ON public.server_subscription_ledger
  FOR SELECT
  TO authenticated
  USING (public.is_admin_or_owner() OR public.has_page_access('kuma-tenants'));

-- 5. Unified Entitlement Resolver View (Single Source of Truth for Bot & Web)
CREATE OR REPLACE VIEW public.v_server_entitlements AS
WITH base AS (
  SELECT
    tc.guild_id,
    tc.plan AS raw_plan,
    tc.status,
    tc.expires_at,
    tc.paid_expires_at,
    tc.earned_expires_at,
    tc.earned_days_month_key,
    tc.earned_days_this_month,
    tc.last_earned_reward_date,
    tc.active_streak_days,
    ds.kuma_boost_expires_at,
    ds.is_partner,
    CASE
      WHEN tc.plan = 'premium' AND tc.expires_at IS NULL AND tc.paid_expires_at IS NULL AND tc.earned_expires_at IS NULL THEN 'lifetime'
      WHEN tc.paid_expires_at IS NOT NULL AND tc.paid_expires_at > NOW() THEN 'paid'
      WHEN tc.earned_expires_at IS NOT NULL AND tc.earned_expires_at > NOW() THEN 'earned'
      WHEN tc.plan = 'premium' AND (tc.expires_at IS NULL OR tc.expires_at > NOW()) THEN 'paid'
      ELSE 'none'
    END AS premium_source,
    CASE
      WHEN (tc.plan = 'premium' AND tc.expires_at IS NULL)
        OR (tc.paid_expires_at IS NOT NULL AND tc.paid_expires_at > NOW())
        OR (tc.earned_expires_at IS NOT NULL AND tc.earned_expires_at > NOW())
        OR (tc.plan = 'premium' AND tc.expires_at > NOW())
      THEN COALESCE(NULLIF(tc.plan, 'standard'), 'premium')
      ELSE 'standard'
    END AS effective_plan,
    GREATEST(
      COALESCE(tc.paid_expires_at, '-infinity'::timestamptz),
      COALESCE(tc.earned_expires_at, '-infinity'::timestamptz),
      COALESCE(tc.expires_at, '-infinity'::timestamptz)
    ) AS raw_max_expires_at
  FROM public.tenant_configs tc
  LEFT JOIN LATERAL (
    SELECT d.kuma_boost_expires_at, d.is_partner
    FROM public.discord_servers d
    WHERE d.discord_id = tc.guild_id
      AND d.status = 'approved'
    ORDER BY d.updated_at DESC NULLS LAST
    LIMIT 1
  ) ds ON true
)
SELECT
  b.guild_id,
  b.effective_plan,
  (b.effective_plan <> 'standard') AS is_premium,
  b.premium_source,
  CASE
    WHEN b.raw_max_expires_at = '-infinity'::timestamptz THEN NULL
    ELSE b.raw_max_expires_at
  END AS effective_expires_at,
  b.paid_expires_at,
  b.earned_expires_at,
  b.earned_days_month_key,
  b.earned_days_this_month,
  b.last_earned_reward_date,
  b.active_streak_days,
  b.kuma_boost_expires_at,
  (b.kuma_boost_expires_at IS NOT NULL AND b.kuma_boost_expires_at > NOW()) AS is_kuma_boost_active,
  COALESCE(pd.display_name, 'Standard') AS plan_display_name,
  COALESCE(pd.rank_order, 0) AS plan_rank_order,
  COALESCE(pd.max_minigames, 5) AS max_minigames,
  COALESCE(pd.allow_heavy_games, false) AS allow_heavy_games,
  COALESCE(pd.max_store_items, 10) AS max_store_items,
  COALESCE(pd.max_calendar_events, 1) AS max_calendar_events,
  COALESCE(pd.allow_event_reminders, false) AS allow_event_reminders,
  COALESCE(pd.allow_event_spotlight, false) AS allow_event_spotlight,
  COALESCE(pd.allow_live_voice_rooms, false) AS allow_live_voice_rooms,
  (COALESCE(pd.allow_custom_slug, false) OR COALESCE(b.is_partner, false)) AS allow_custom_slug,
  LEAST(
    COALESCE(pd.bump_cooldown_days, 7),
    CASE WHEN b.kuma_boost_expires_at IS NOT NULL AND b.kuma_boost_expires_at > NOW() THEN 3 ELSE 7 END
  ) AS effective_bump_cooldown_days,
  COALESCE(pd.extra_features, '{}'::jsonb) AS extra_features
FROM base b
LEFT JOIN public.server_plan_definitions pd
  ON pd.plan_code = b.effective_plan;

GRANT SELECT ON public.v_server_entitlements TO anon, authenticated;

-- 6. Function: get_server_entitlement(p_guild_id) with guaranteed Standard fallback
CREATE OR REPLACE FUNCTION public.get_server_entitlement(p_guild_id TEXT)
RETURNS TABLE (
  guild_id VARCHAR(32),
  effective_plan TEXT,
  is_premium BOOLEAN,
  premium_source TEXT,
  effective_expires_at TIMESTAMPTZ,
  paid_expires_at TIMESTAMPTZ,
  earned_expires_at TIMESTAMPTZ,
  earned_days_month_key VARCHAR(7),
  earned_days_this_month INT,
  active_streak_days INT,
  kuma_boost_expires_at TIMESTAMPTZ,
  is_kuma_boost_active BOOLEAN,
  max_minigames INT,
  allow_heavy_games BOOLEAN,
  max_store_items INT,
  max_calendar_events INT,
  allow_event_reminders BOOLEAN,
  allow_event_spotlight BOOLEAN,
  allow_live_voice_rooms BOOLEAN,
  allow_custom_slug BOOLEAN,
  effective_bump_cooldown_days INT,
  extra_features JSONB
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_found BOOLEAN := false;
  v_boost_exp TIMESTAMPTZ;
  v_is_partner BOOLEAN := false;
BEGIN
  RETURN QUERY
  SELECT
    e.guild_id,
    e.effective_plan::TEXT,
    e.is_premium,
    e.premium_source::TEXT,
    e.effective_expires_at,
    e.paid_expires_at,
    e.earned_expires_at,
    e.earned_days_month_key,
    e.earned_days_this_month,
    e.active_streak_days,
    e.kuma_boost_expires_at,
    e.is_kuma_boost_active,
    e.max_minigames,
    e.allow_heavy_games,
    e.max_store_items,
    e.max_calendar_events,
    e.allow_event_reminders,
    e.allow_event_spotlight,
    e.allow_live_voice_rooms,
    e.allow_custom_slug,
    e.effective_bump_cooldown_days,
    e.extra_features
  FROM public.v_server_entitlements e
  WHERE e.guild_id = p_guild_id
  LIMIT 1;

  IF FOUND THEN
    RETURN;
  END IF;

  -- Fallback for guilds not yet registered in tenant_configs
  SELECT d.kuma_boost_expires_at, COALESCE(d.is_partner, false)
  INTO v_boost_exp, v_is_partner
  FROM public.discord_servers d
  WHERE d.discord_id = p_guild_id
    AND d.status = 'approved'
  ORDER BY d.updated_at DESC NULLS LAST
  LIMIT 1;

  RETURN QUERY
  SELECT
    p_guild_id::VARCHAR(32),
    'standard'::TEXT,
    false,
    'none'::TEXT,
    NULL::TIMESTAMPTZ,
    NULL::TIMESTAMPTZ,
    NULL::TIMESTAMPTZ,
    NULL::VARCHAR(7),
    0,
    0,
    v_boost_exp,
    (v_boost_exp IS NOT NULL AND v_boost_exp > NOW()),
    COALESCE(pd.max_minigames, 5),
    COALESCE(pd.allow_heavy_games, false),
    COALESCE(pd.max_store_items, 10),
    COALESCE(pd.max_calendar_events, 1),
    COALESCE(pd.allow_event_reminders, false),
    COALESCE(pd.allow_event_spotlight, false),
    COALESCE(pd.allow_live_voice_rooms, false),
    (COALESCE(pd.allow_custom_slug, false) OR v_is_partner),
    LEAST(
      COALESCE(pd.bump_cooldown_days, 7),
      CASE WHEN v_boost_exp IS NOT NULL AND v_boost_exp > NOW() THEN 3 ELSE 7 END
    ),
    COALESCE(pd.extra_features, '{}'::jsonb)
  FROM public.server_plan_definitions pd
  WHERE pd.plan_code = 'standard'
  LIMIT 1;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_server_entitlement(TEXT) TO anon, authenticated;

-- 7. Central Mutation RPC: grant_server_premium (for Admin, Future Web Payments, Vouchers, Plan Changes)
CREATE OR REPLACE FUNCTION public.grant_server_premium(
  p_guild_id TEXT,
  p_source TEXT DEFAULT 'admin_grant',
  p_plan_code TEXT DEFAULT 'premium',
  p_days INT DEFAULT 30,
  p_set_lifetime BOOLEAN DEFAULT false,
  p_actor_discord_id TEXT DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing RECORD;
  v_prev_exp TIMESTAMPTZ;
  v_new_paid_exp TIMESTAMPTZ;
  v_new_eff_exp TIMESTAMPTZ;
BEGIN
  IF NOT (
    auth.role() = 'service_role'
    OR current_user IN ('postgres', 'supabase_admin')
    OR public.is_admin_or_owner()
    OR public.has_page_access('kuma-tenants')
  ) THEN
    RAISE EXCEPTION 'Forbidden: admin or service access required' USING ERRCODE = '42501';
  END IF;

  IF p_guild_id IS NULL OR btrim(p_guild_id) = '' THEN
    RAISE EXCEPTION 'guild_id is required';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.server_plan_definitions WHERE plan_code = p_plan_code) THEN
    RAISE EXCEPTION 'Unknown plan_code: %', p_plan_code;
  END IF;

  INSERT INTO public.tenant_configs (guild_id, status, plan, updated_at)
  VALUES (p_guild_id, 'active', 'standard', NOW())
  ON CONFLICT (guild_id) DO NOTHING;

  SELECT * INTO v_existing
  FROM public.tenant_configs
  WHERE guild_id = p_guild_id
  FOR UPDATE;

  v_prev_exp := v_existing.expires_at;

  IF p_plan_code = 'standard' OR p_source = 'revoke' THEN
    -- Downgrade / revoke paid premium (keep earned_expires_at if still valid unless explicit revoke)
    v_new_paid_exp := NULL;
    IF p_source = 'revoke' THEN
      v_new_eff_exp := NULL;
      UPDATE public.tenant_configs
      SET plan = 'standard',
          paid_expires_at = NULL,
          earned_expires_at = NULL,
          expires_at = NULL,
          updated_at = NOW()
      WHERE guild_id = p_guild_id;
    ELSE
      v_new_eff_exp := CASE
        WHEN v_existing.earned_expires_at IS NOT NULL AND v_existing.earned_expires_at > NOW()
        THEN v_existing.earned_expires_at
        ELSE NULL
      END;
      UPDATE public.tenant_configs
      SET plan = CASE WHEN v_new_eff_exp IS NOT NULL THEN 'premium' ELSE 'standard' END,
          paid_expires_at = NULL,
          expires_at = v_new_eff_exp,
          updated_at = NOW()
      WHERE guild_id = p_guild_id;
    END IF;
  ELSIF p_set_lifetime THEN
    v_new_paid_exp := NULL;
    v_new_eff_exp := NULL;
    UPDATE public.tenant_configs
    SET plan = p_plan_code,
        paid_expires_at = NULL,
        expires_at = NULL,
        updated_at = NOW()
    WHERE guild_id = p_guild_id;
  ELSE
    v_new_paid_exp := GREATEST(COALESCE(v_existing.paid_expires_at, NOW()), NOW())
                      + make_interval(days => GREATEST(1, COALESCE(p_days, 30)));
    v_new_eff_exp := GREATEST(
      v_new_paid_exp,
      COALESCE(v_existing.earned_expires_at, '-infinity'::timestamptz)
    );
    UPDATE public.tenant_configs
    SET plan = p_plan_code,
        paid_expires_at = v_new_paid_exp,
        expires_at = v_new_eff_exp,
        updated_at = NOW()
    WHERE guild_id = p_guild_id;
  END IF;

  INSERT INTO public.server_subscription_ledger (
    guild_id, source, plan_code, days_delta,
    previous_expires_at, new_expires_at, actor_discord_id, metadata
  )
  VALUES (
    p_guild_id,
    p_source,
    p_plan_code,
    CASE WHEN p_set_lifetime THEN 0 ELSE COALESCE(p_days, 0) END,
    v_prev_exp,
    v_new_eff_exp,
    p_actor_discord_id,
    COALESCE(p_metadata, '{}'::jsonb)
  );

  RETURN jsonb_build_object(
    'guild_id', p_guild_id,
    'plan_code', p_plan_code,
    'paid_expires_at', v_new_paid_exp,
    'expires_at', v_new_eff_exp,
    'is_lifetime', p_set_lifetime
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.grant_server_premium(TEXT, TEXT, TEXT, INT, BOOLEAN, TEXT, JSONB) TO authenticated;
