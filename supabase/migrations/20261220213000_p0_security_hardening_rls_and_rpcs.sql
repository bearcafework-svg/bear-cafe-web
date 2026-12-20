-- ============================================================================
-- P0 Security Hardening Migration: RLS, Triggers, RPCs & Storage Policies
-- Addresses: CRIT-02, CRIT-08, CRIT-09, CRIT-10, HIGH-03, HIGH-04, HIGH-05,
--            HIGH-07, MED-03
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. [CRIT-02] Protect sensitive columns on public.profiles via BEFORE UPDATE
--    Prevents authenticated users from self-promoting to role='owner',
--    unbanning themselves, or spoofing discord_id / is_bear_member.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_profiles_self_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_service boolean;
  v_is_owner   boolean;
  v_has_users  boolean;
BEGIN
  v_is_service := (
    auth.role() = 'service_role'
    OR current_user IN ('postgres', 'supabase_admin')
  );

  IF v_is_service THEN
    RETURN NEW;
  END IF;

  -- Evaluate caller privileges against committed state BEFORE applying NEW
  v_is_owner := public.is_owner();
  v_has_users := public.has_page_access('users');

  -- Only site owner (or service_role) can change profiles.role
  IF NEW.role IS DISTINCT FROM OLD.role AND NOT v_is_owner THEN
    RAISE EXCEPTION 'Unauthorized modification of profiles.role' USING ERRCODE = '42501';
  END IF;

  -- Only site owner or staff with 'users' page access can change ban / identity fields
  IF NOT (v_is_owner OR v_has_users) THEN
    IF NEW.is_banned IS DISTINCT FROM OLD.is_banned
       OR NEW.ban_reason IS DISTINCT FROM OLD.ban_reason
       OR NEW.discord_id IS DISTINCT FROM OLD.discord_id
       OR NEW.is_bear_member IS DISTINCT FROM OLD.is_bear_member THEN
      RAISE EXCEPTION 'Unauthorized modification of protected profile column' USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_profiles_self_update ON public.profiles;
CREATE TRIGGER trg_guard_profiles_self_update
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_profiles_self_update();

-- ----------------------------------------------------------------------------
-- 2. [CRIT-08] Harden SECURITY DEFINER RPCs:
--    approve_promotion_submission & rollback_promotion_approval
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.approve_promotion_submission(
  p_operator_id uuid,
  p_submission_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_submission        record;
  v_points            integer;
  v_discord_id        text;
  v_user_points_exist boolean;
  v_operator_id       uuid;
  v_result            jsonb;
BEGIN
  -- Enforce Admin / Owner / Staff ('manage-staff') authorization
  IF NOT (
    auth.role() = 'service_role'
    OR current_user IN ('postgres', 'supabase_admin')
    OR public.is_owner()
    OR public.has_page_access('manage-staff')
    OR EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = auth.uid() AND role IN ('admin', 'moderator')
    )
  ) THEN
    RAISE EXCEPTION 'Forbidden: admin or owner access required' USING ERRCODE = '42501';
  END IF;

  -- Prevent operator impersonation in audit logs when invoked by a user JWT
  v_operator_id := COALESCE(auth.uid(), p_operator_id);

  -- 1. Lock & verify pending status
  SELECT * INTO v_submission
  FROM public.promotion_submissions
  WHERE id = p_submission_id FOR UPDATE;

  IF v_submission IS NULL THEN
    RAISE EXCEPTION 'Submission not found';
  END IF;

  IF v_submission.status <> 'pending' THEN
    RAISE EXCEPTION 'Submission is already processed';
  END IF;

  v_discord_id := v_submission.discord_id;

  SELECT COALESCE(
    CASE
      WHEN v_submission.submission_type = 'โพสต์' THEN (value->>'post_points')::integer * v_submission.count
      WHEN v_submission.submission_type = 'คอมเมนต์' THEN (value->>'comment_points')::integer * v_submission.count
      ELSE 0
    END, 0
  ) INTO v_points
  FROM public.system_settings
  WHERE key = 'promotion_settings';

  -- 2. Credit user_points
  SELECT EXISTS(SELECT 1 FROM public.user_points WHERE discord_id = v_discord_id) INTO v_user_points_exist;

  IF v_user_points_exist THEN
    UPDATE public.user_points
    SET points = points + v_points,
        updated_at = now()
    WHERE discord_id = v_discord_id;
  ELSE
    INSERT INTO public.user_points (discord_id, points, max_cap)
    VALUES (v_discord_id, v_points, 0);
  END IF;

  -- 3. Mark submission approved
  UPDATE public.promotion_submissions
  SET status = 'approved',
      approved_by = v_operator_id,
      approved_at = now(),
      points_awarded = v_points,
      updated_at = now()
  WHERE id = p_submission_id;

  -- 4. Notify user
  INSERT INTO public.web_notifications (user_id, title, message, type)
  VALUES (
    v_submission.user_id,
    'อนุมัติงานโปรโมทแล้ว 🎉',
    'งานโปรโมทประเภท ' || v_submission.submission_type || ' สัปดาห์ที่ ' || v_submission.week_number || ' ได้รับการอนุมัติแล้ว คุณได้รับแต้มสะสม +' || v_points || ' แต้ม',
    'success'
  );

  -- 5. Audit log
  INSERT INTO public.staff_audit_logs (staff_member_id, action, operator_id, operator_name, before_data, after_data)
  VALUES (
    (SELECT id FROM public.staff_members WHERE discord_id = v_discord_id LIMIT 1),
    'approve_submission',
    v_operator_id,
    (SELECT username FROM public.profiles WHERE id = v_operator_id LIMIT 1),
    row_to_json(v_submission)::jsonb,
    row_to_json((SELECT r FROM public.promotion_submissions r WHERE r.id = p_submission_id))::jsonb
  );

  v_result := jsonb_build_object(
    'success', true,
    'points_awarded', v_points,
    'discord_id', v_discord_id,
    'user_id', v_submission.user_id
  );

  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.rollback_promotion_approval(
  p_operator_id uuid,
  p_submission_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_submission  record;
  v_operator_id uuid;
BEGIN
  IF NOT (
    auth.role() = 'service_role'
    OR current_user IN ('postgres', 'supabase_admin')
    OR public.is_owner()
    OR public.has_page_access('manage-staff')
    OR EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = auth.uid() AND role IN ('admin', 'moderator')
    )
  ) THEN
    RAISE EXCEPTION 'Forbidden: admin or owner access required' USING ERRCODE = '42501';
  END IF;

  v_operator_id := COALESCE(auth.uid(), p_operator_id);

  SELECT * INTO v_submission
  FROM public.promotion_submissions
  WHERE id = p_submission_id FOR UPDATE;

  IF v_submission IS NULL OR v_submission.status <> 'approved' THEN
    RETURN false;
  END IF;

  UPDATE public.user_points
  SET points = GREATEST(0, points - v_submission.points_awarded),
      updated_at = now()
  WHERE discord_id = v_submission.discord_id;

  UPDATE public.promotion_submissions
  SET status = 'pending',
      approved_by = NULL,
      approved_at = NULL,
      points_awarded = 0,
      updated_at = now()
  WHERE id = p_submission_id;

  INSERT INTO public.web_notifications (user_id, title, message, type)
  VALUES (
    v_submission.user_id,
    'ระบบขัดข้อง: ยกเลิกการอนุมัติงานโปรโมท ⚠️',
    'เกิดความผิดพลาดในการส่งข้อความ Discord DM จึงยกเลิกแต้มและการอนุมัติ กรุณาติดต่อทีมงาน',
    'error'
  );

  INSERT INTO public.staff_audit_logs (staff_member_id, action, operator_id, operator_name, before_data, after_data)
  VALUES (
    (SELECT id FROM public.staff_members WHERE discord_id = v_submission.discord_id LIMIT 1),
    'rollback_approve_submission',
    v_operator_id,
    (SELECT username FROM public.profiles WHERE id = v_operator_id LIMIT 1),
    row_to_json(v_submission)::jsonb,
    row_to_json((SELECT r FROM public.promotion_submissions r WHERE r.id = p_submission_id))::jsonb
  );

  RETURN true;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.approve_promotion_submission(uuid, uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.approve_promotion_submission(uuid, uuid) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.rollback_promotion_approval(uuid, uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.rollback_promotion_approval(uuid, uuid) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 3. [CRIT-09] Lock public.rent_house_settings (remove missing TO service_role
--    and public password exposure)
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.rent_house_settings') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.rent_house_settings ENABLE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS "Allow public read access to rent_house_settings" ON public.rent_house_settings';
    EXECUTE 'DROP POLICY IF EXISTS "Allow service_role full access to rent_house_settings" ON public.rent_house_settings';
    EXECUTE 'DROP POLICY IF EXISTS "Service role full access to rent_house_settings" ON public.rent_house_settings';
    EXECUTE 'DROP POLICY IF EXISTS "Owners and staff can read own rent_house_settings" ON public.rent_house_settings';

    EXECUTE '
      CREATE POLICY "Service role full access to rent_house_settings"
        ON public.rent_house_settings
        FOR ALL
        TO service_role
        USING (true)
        WITH CHECK (true)
    ';
    EXECUTE '
      CREATE POLICY "Owners and staff can read own rent_house_settings"
        ON public.rent_house_settings
        FOR SELECT
        TO authenticated
        USING (
          owner_id = public.get_jwt_discord_id()
          OR public.is_owner()
          OR public.has_page_access(''contracts'')
        )
    ';
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 4. [CRIT-10] Lock public.campaign_messages to Owner / Campaigns Staff
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.campaign_messages') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.campaign_messages ENABLE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS "campaign_messages_admin_all" ON public.campaign_messages';
    EXECUTE '
      CREATE POLICY "campaign_messages_admin_all"
        ON public.campaign_messages
        FOR ALL
        TO authenticated
        USING (public.is_owner() OR public.has_page_access(''campaigns''))
        WITH CHECK (public.is_owner() OR public.has_page_access(''campaigns''))
    ';
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 5. [HIGH-03] Drop residual permissive policies on public.server_ratings
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.server_ratings') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "Users can upsert own rating" ON public.server_ratings';
    EXECUTE 'DROP POLICY IF EXISTS "Users can update own rating" ON public.server_ratings';
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 6. [HIGH-04] Lock public.session_ads, public.tarot_queues,
--    and public.dm_broadcast_system_logs
-- ----------------------------------------------------------------------------
-- 6a. session_ads: keep SELECT for displaying ads, restrict writes to staff
DO $$
BEGIN
  IF to_regclass('public.session_ads') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "authenticated insert session_ads" ON public.session_ads';
    EXECUTE 'DROP POLICY IF EXISTS "authenticated update session_ads" ON public.session_ads';
    EXECUTE 'DROP POLICY IF EXISTS "authenticated delete session_ads" ON public.session_ads';
    EXECUTE 'DROP POLICY IF EXISTS "Staff insert session_ads" ON public.session_ads';
    EXECUTE 'DROP POLICY IF EXISTS "Staff update session_ads" ON public.session_ads';
    EXECUTE 'DROP POLICY IF EXISTS "Staff delete session_ads" ON public.session_ads';

    EXECUTE '
      CREATE POLICY "Staff insert session_ads"
        ON public.session_ads
        FOR INSERT
        TO authenticated
        WITH CHECK (public.is_owner() OR public.has_page_access(''session-ads''))
    ';
    EXECUTE '
      CREATE POLICY "Staff update session_ads"
        ON public.session_ads
        FOR UPDATE
        TO authenticated
        USING (public.is_owner() OR public.has_page_access(''session-ads''))
        WITH CHECK (public.is_owner() OR public.has_page_access(''session-ads''))
    ';
    EXECUTE '
      CREATE POLICY "Staff delete session_ads"
        ON public.session_ads
        FOR DELETE
        TO authenticated
        USING (public.is_owner() OR public.has_page_access(''session-ads''))
    ';
  END IF;
END $$;

-- 6b. tarot_queues: /tarot is OwnerRoute — restrict all access to Owner & service_role
DO $$
BEGIN
  IF to_regclass('public.tarot_queues') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.tarot_queues ENABLE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS "tarot_queues_public_all" ON public.tarot_queues';
    EXECUTE 'DROP POLICY IF EXISTS "tarot_queues_owner_only" ON public.tarot_queues';
    EXECUTE 'DROP POLICY IF EXISTS "tarot_queues_service_role_all" ON public.tarot_queues';
    EXECUTE 'REVOKE ALL ON public.tarot_queues FROM anon, public';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON public.tarot_queues TO authenticated';
    EXECUTE 'GRANT ALL ON public.tarot_queues TO service_role';

    EXECUTE '
      CREATE POLICY "tarot_queues_owner_only"
        ON public.tarot_queues
        FOR ALL
        TO authenticated
        USING (public.is_owner())
        WITH CHECK (public.is_owner())
    ';
    EXECUTE '
      CREATE POLICY "tarot_queues_service_role_all"
        ON public.tarot_queues
        FOR ALL
        TO service_role
        USING (true)
        WITH CHECK (true)
    ';
  END IF;
END $$;

-- 6c. dm_broadcast_system_logs: restrict writes/deletes to Owner/Campaigns Staff
DO $$
BEGIN
  IF to_regclass('public.dm_broadcast_system_logs') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.dm_broadcast_system_logs ENABLE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS "Allow public read dm_broadcast_system_logs" ON public.dm_broadcast_system_logs';
    EXECUTE 'DROP POLICY IF EXISTS "Allow public insert dm_broadcast_system_logs" ON public.dm_broadcast_system_logs';
    EXECUTE 'DROP POLICY IF EXISTS "Allow public delete dm_broadcast_system_logs" ON public.dm_broadcast_system_logs';
    EXECUTE 'DROP POLICY IF EXISTS "Service role full access dm_broadcast_system_logs" ON public.dm_broadcast_system_logs';
    EXECUTE 'DROP POLICY IF EXISTS "Staff manage dm_broadcast_system_logs" ON public.dm_broadcast_system_logs';

    EXECUTE '
      CREATE POLICY "Service role full access dm_broadcast_system_logs"
        ON public.dm_broadcast_system_logs
        FOR ALL
        TO service_role
        USING (true)
        WITH CHECK (true)
    ';
    EXECUTE '
      CREATE POLICY "Staff manage dm_broadcast_system_logs"
        ON public.dm_broadcast_system_logs
        FOR ALL
        TO authenticated
        USING (public.is_owner() OR public.has_page_access(''campaigns''))
        WITH CHECK (public.is_owner() OR public.has_page_access(''campaigns''))
    ';
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 7. [HIGH-05] Lock user_gacha_stats & increment_gacha_claimed_count (if present)
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.user_gacha_stats') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "Allow update own stats" ON public.user_gacha_stats';
  END IF;

  IF to_regprocedure('public.increment_gacha_claimed_count(uuid)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.increment_gacha_claimed_count(uuid) FROM anon, authenticated, public;
    GRANT EXECUTE ON FUNCTION public.increment_gacha_claimed_count(uuid) TO service_role;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 8. [HIGH-07] Lock storage delete on promotion-submissions to owner/admin
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "storage_promotion_submissions_delete" ON storage.objects;
CREATE POLICY "storage_promotion_submissions_delete"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'promotion-submissions'
    AND (
      owner = auth.uid()
      OR public.is_owner()
      OR public.has_page_access('manage-staff')
    )
  );

-- ----------------------------------------------------------------------------
-- 9. [MED-03] Drop legacy permissive INSERT on web_notifications
--    (Review notifications continue working via SECURITY DEFINER RPC
--     notify_server_owner_review)
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.web_notifications') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "Allow insert notifications" ON public.web_notifications';
    EXECUTE 'DROP POLICY IF EXISTS "Admins insert web_notifications" ON public.web_notifications';
    EXECUTE '
      CREATE POLICY "Admins insert web_notifications"
        ON public.web_notifications
        FOR INSERT
        TO authenticated
        WITH CHECK (
          public.is_owner()
          OR EXISTS (
            SELECT 1 FROM public.user_roles
            WHERE user_id = auth.uid() AND role IN (''admin'', ''moderator'')
          )
        )
    ';
  END IF;
END $$;
