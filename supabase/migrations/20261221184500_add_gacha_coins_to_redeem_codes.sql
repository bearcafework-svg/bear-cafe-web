-- ============================================================================
-- Add gacha_coins reward support to redeem_codes & claim_redeem_code_slot RPC
-- ============================================================================

ALTER TABLE public.redeem_codes
  ADD COLUMN IF NOT EXISTS gacha_coins integer NOT NULL DEFAULT 0;

ALTER TABLE public.user_points
  ADD COLUMN IF NOT EXISTS gacha_coins integer NOT NULL DEFAULT 0;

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
    'points', COALESCE(v_code_row.points, 0),
    'gacha_coins', COALESCE(v_code_row.gacha_coins, 0),
    'role_id', v_code_row.role_id
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.claim_redeem_code_slot(text, text) FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.claim_redeem_code_slot(text, text) TO service_role;
