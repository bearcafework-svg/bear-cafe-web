-- ============================================================================
-- Migration: Kuma Active-to-Earn Premium & 3-Day Web Bump Boost
-- Strict Anti-Farm: >= 5 unique qualified players (>= 2 wins each) AND >= 30
-- counted wins/day (max 10 counted wins per player) + approved web listing.
-- Monetization-Safe Cap: Rolling 3-day buffer + 14 earned days/month max.
-- ============================================================================

-- 1. Daily Guild Minigame Activity Tracking Table
CREATE TABLE IF NOT EXISTS public.kuma_guild_daily_activity (
  stat_date DATE NOT NULL,
  guild_id VARCHAR(32) NOT NULL,
  player_wins JSONB NOT NULL DEFAULT '{}'::jsonb,
  qualified_players INT NOT NULL DEFAULT 0,
  counted_wins INT NOT NULL DEFAULT 0,
  goal_reached BOOLEAN NOT NULL DEFAULT false,
  reward_granted BOOLEAN NOT NULL DEFAULT false,
  reward_status VARCHAR(32) NOT NULL DEFAULT 'pending',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (stat_date, guild_id)
);

CREATE INDEX IF NOT EXISTS idx_kuma_guild_daily_activity_guild_date
  ON public.kuma_guild_daily_activity (guild_id, stat_date DESC);

ALTER TABLE public.kuma_guild_daily_activity ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins read kuma_guild_daily_activity" ON public.kuma_guild_daily_activity;
CREATE POLICY "Admins read kuma_guild_daily_activity"
  ON public.kuma_guild_daily_activity
  FOR SELECT
  TO authenticated
  USING (public.is_admin_or_owner() OR public.has_page_access('kuma-tenants'));

-- 2. Atomic Batch Processor RPC (called by Kuma Bot every 5 minutes)
CREATE OR REPLACE FUNCTION public.process_kuma_daily_activity_batch(p_batch JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item JSONB;
  v_stat_date DATE;
  v_guild_id VARCHAR(32);
  v_deltas JSONB;
  v_existing_wins JSONB;
  v_merged_wins JSONB;
  v_key TEXT;
  v_val INT;
  v_qualified INT;
  v_counted INT;
  v_already_granted BOOLEAN;
  v_has_approved_listing BOOLEAN;
  v_server_name TEXT;
  v_server_owner_id TEXT;
  v_tenant RECORD;
  v_month_key VARCHAR(7);
  v_earned_days INT;
  v_streak INT;
  v_prev_exp TIMESTAMPTZ;
  v_new_earned_exp TIMESTAMPTZ;
  v_new_eff_exp TIMESTAMPTZ;
  v_boost_exp TIMESTAMPTZ;
  v_today_bkk DATE;
  v_unlocked JSONB := '[]'::jsonb;
  -- Policy Constants (strict anti-farm + monetization-safe caps)
  c_min_qualified_players CONSTANT INT := 5;
  c_min_wins_per_player   CONSTANT INT := 2;
  c_max_counted_per_user  CONSTANT INT := 10;
  c_min_counted_wins      CONSTANT INT := 30;
  c_rolling_cap_days      CONSTANT INT := 3;
  c_monthly_earned_quota  CONSTANT INT := 14;
BEGIN
  IF NOT (
    auth.role() = 'service_role'
    OR current_user IN ('postgres', 'supabase_admin')
  ) THEN
    RAISE EXCEPTION 'Forbidden: service_role required' USING ERRCODE = '42501';
  END IF;

  IF p_batch IS NULL OR jsonb_typeof(p_batch) <> 'array' THEN
    RETURN '[]'::jsonb;
  END IF;

  v_today_bkk := (NOW() AT TIME ZONE 'Asia/Bangkok')::DATE;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_batch)
  LOOP
    v_stat_date := (v_item->>'stat_date')::DATE;
    v_guild_id := v_item->>'guild_id';
    v_deltas := COALESCE(v_item->'player_deltas', '{}'::jsonb);

    IF v_stat_date IS NULL OR v_guild_id IS NULL OR btrim(v_guild_id) = '' THEN
      CONTINUE;
    END IF;

    -- Lock or insert daily row
    INSERT INTO public.kuma_guild_daily_activity (stat_date, guild_id)
    VALUES (v_stat_date, v_guild_id)
    ON CONFLICT (stat_date, guild_id) DO NOTHING;

    SELECT player_wins, reward_granted
    INTO v_existing_wins, v_already_granted
    FROM public.kuma_guild_daily_activity
    WHERE stat_date = v_stat_date AND guild_id = v_guild_id
    FOR UPDATE;

    v_merged_wins := COALESCE(v_existing_wins, '{}'::jsonb);

    -- Merge per-user win deltas
    FOR v_key, v_val IN
      SELECT key, GREATEST(0, (value::TEXT)::INT)
      FROM jsonb_each(v_deltas)
    LOOP
      IF v_val > 0 THEN
        v_merged_wins := jsonb_set(
          v_merged_wins,
          ARRAY[v_key],
          to_jsonb(COALESCE((v_merged_wins->>v_key)::INT, 0) + v_val),
          true
        );
      END IF;
    END LOOP;

    -- Calculate strict anti-farm metrics
    SELECT
      COUNT(*) FILTER (WHERE (value::TEXT)::INT >= c_min_wins_per_player)::INT,
      COALESCE(SUM(LEAST((value::TEXT)::INT, c_max_counted_per_user)), 0)::INT
    INTO v_qualified, v_counted
    FROM jsonb_each(v_merged_wins);

    -- Sync today's active players count onto discord_servers for UI badge
    IF v_stat_date = v_today_bkk THEN
      UPDATE public.discord_servers
      SET kuma_active_players_today = v_qualified
      WHERE discord_id = v_guild_id
        AND status = 'approved';
    END IF;

    IF v_qualified >= c_min_qualified_players AND v_counted >= c_min_counted_wins THEN
      IF NOT v_already_granted THEN
        -- Check approved listing on bear-cafe-web
        SELECT true, name, owner_id
        INTO v_has_approved_listing, v_server_name, v_server_owner_id
        FROM public.discord_servers
        WHERE discord_id = v_guild_id
          AND status = 'approved'
        ORDER BY updated_at DESC NULLS LAST
        LIMIT 1;

        IF NOT COALESCE(v_has_approved_listing, false) THEN
          UPDATE public.kuma_guild_daily_activity
          SET player_wins = v_merged_wins,
              qualified_players = v_qualified,
              counted_wins = v_counted,
              goal_reached = true,
              reward_status = 'not_promoted',
              updated_at = NOW()
          WHERE stat_date = v_stat_date AND guild_id = v_guild_id;
          CONTINUE;
        END IF;

        -- Grant 7-day 3-day-bump visibility boost on bear-cafe-web
        v_boost_exp := NOW() + interval '7 days';
        UPDATE public.discord_servers
        SET kuma_boost_expires_at = GREATEST(COALESCE(kuma_boost_expires_at, NOW()), v_boost_exp),
            kuma_last_active_date = v_stat_date,
            kuma_active_players_today = v_qualified
        WHERE discord_id = v_guild_id
          AND status = 'approved';

        -- Ensure tenant_configs row exists & lock it
        INSERT INTO public.tenant_configs (guild_id, status, plan, updated_at)
        VALUES (v_guild_id, 'active', 'standard', NOW())
        ON CONFLICT (guild_id) DO NOTHING;

        SELECT * INTO v_tenant
        FROM public.tenant_configs
        WHERE guild_id = v_guild_id
        FOR UPDATE;

        v_month_key := to_char(v_stat_date, 'YYYY-MM');
        IF v_tenant.earned_days_month_key = v_month_key THEN
          v_earned_days := COALESCE(v_tenant.earned_days_this_month, 0);
        ELSE
          v_earned_days := 0;
        END IF;

        IF v_tenant.last_earned_reward_date = (v_stat_date - 1) THEN
          v_streak := COALESCE(v_tenant.active_streak_days, 0) + 1;
        ELSIF v_tenant.last_earned_reward_date = v_stat_date THEN
          v_streak := GREATEST(1, COALESCE(v_tenant.active_streak_days, 1));
        ELSE
          v_streak := 1;
        END IF;

        v_prev_exp := v_tenant.expires_at;

        IF v_earned_days < c_monthly_earned_quota THEN
          v_new_earned_exp := LEAST(
            GREATEST(COALESCE(v_tenant.earned_expires_at, NOW()), NOW()) + interval '1 day',
            NOW() + make_interval(days => c_rolling_cap_days)
          );
          v_new_eff_exp := GREATEST(
            COALESCE(v_tenant.paid_expires_at, '-infinity'::timestamptz),
            v_new_earned_exp
          );

          UPDATE public.tenant_configs
          SET plan = 'premium',
              earned_expires_at = v_new_earned_exp,
              expires_at = CASE
                WHEN v_tenant.plan = 'premium' AND v_tenant.expires_at IS NULL AND v_tenant.paid_expires_at IS NULL THEN NULL
                ELSE v_new_eff_exp
              END,
              earned_days_month_key = v_month_key,
              earned_days_this_month = v_earned_days + 1,
              last_earned_reward_date = v_stat_date,
              active_streak_days = v_streak,
              updated_at = NOW()
          WHERE guild_id = v_guild_id;

          INSERT INTO public.server_subscription_ledger (
            guild_id, source, plan_code, days_delta,
            previous_expires_at, new_expires_at, metadata
          )
          VALUES (
            v_guild_id,
            'kuma_activity',
            'premium',
            1,
            v_prev_exp,
            v_new_eff_exp,
            jsonb_build_object(
              'stat_date', v_stat_date,
              'qualified_players', v_qualified,
              'counted_wins', v_counted,
              'earned_days_this_month', v_earned_days + 1,
              'streak_days', v_streak
            )
          );

          UPDATE public.kuma_guild_daily_activity
          SET player_wins = v_merged_wins,
              qualified_players = v_qualified,
              counted_wins = v_counted,
              goal_reached = true,
              reward_granted = true,
              reward_status = 'granted_premium_and_boost',
              updated_at = NOW()
          WHERE stat_date = v_stat_date AND guild_id = v_guild_id;

          v_unlocked := v_unlocked || jsonb_build_array(
            jsonb_build_object(
              'guild_id', v_guild_id,
              'server_name', COALESCE(v_server_name, v_tenant.guild_name),
              'owner_discord_id', COALESCE(v_server_owner_id, v_tenant.owner_id),
              'reward_status', 'granted_premium_and_boost',
              'earned_expires_at', v_new_earned_exp,
              'boost_expires_at', v_boost_exp,
              'earned_days_this_month', v_earned_days + 1,
              'monthly_quota', c_monthly_earned_quota,
              'streak_days', v_streak,
              'qualified_players', v_qualified,
              'counted_wins', v_counted
            )
          );
        ELSE
          -- Monthly free premium quota (14 days) reached -> still extend web 3-day bump boost!
          UPDATE public.tenant_configs
          SET earned_days_month_key = v_month_key,
              earned_days_this_month = v_earned_days,
              last_earned_reward_date = v_stat_date,
              active_streak_days = v_streak,
              updated_at = NOW()
          WHERE guild_id = v_guild_id;

          UPDATE public.kuma_guild_daily_activity
          SET player_wins = v_merged_wins,
              qualified_players = v_qualified,
              counted_wins = v_counted,
              goal_reached = true,
              reward_granted = true,
              reward_status = 'boost_only_monthly_cap',
              updated_at = NOW()
          WHERE stat_date = v_stat_date AND guild_id = v_guild_id;

          v_unlocked := v_unlocked || jsonb_build_array(
            jsonb_build_object(
              'guild_id', v_guild_id,
              'server_name', COALESCE(v_server_name, v_tenant.guild_name),
              'owner_discord_id', COALESCE(v_server_owner_id, v_tenant.owner_id),
              'reward_status', 'boost_only_monthly_cap',
              'earned_expires_at', v_tenant.earned_expires_at,
              'boost_expires_at', v_boost_exp,
              'earned_days_this_month', v_earned_days,
              'monthly_quota', c_monthly_earned_quota,
              'streak_days', v_streak,
              'qualified_players', v_qualified,
              'counted_wins', v_counted
            )
          );
        END IF;
      ELSE
        -- Already granted today, just persist updated stats
        UPDATE public.kuma_guild_daily_activity
        SET player_wins = v_merged_wins,
            qualified_players = v_qualified,
            counted_wins = v_counted,
            updated_at = NOW()
        WHERE stat_date = v_stat_date AND guild_id = v_guild_id;
      END IF;
    ELSE
      UPDATE public.kuma_guild_daily_activity
      SET player_wins = v_merged_wins,
          qualified_players = v_qualified,
          counted_wins = v_counted,
          updated_at = NOW()
      WHERE stat_date = v_stat_date AND guild_id = v_guild_id;
    END IF;
  END LOOP;

  RETURN v_unlocked;
END;
$$;

-- 3. Update guard_discord_servers_owner_update() to protect new columns & enforce dynamic Bump Cooldown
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
