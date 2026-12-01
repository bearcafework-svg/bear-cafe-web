-- Allow Owner and admins with 'gift' page access to manage gacha_coin_rewards and gacha_coin_tier_rates
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'gacha_coin_rewards'
  ) THEN
    ALTER TABLE public.gacha_coin_rewards ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS "Admins can view gacha_coin_rewards" ON public.gacha_coin_rewards;
    CREATE POLICY "Admins can view gacha_coin_rewards"
      ON public.gacha_coin_rewards
      FOR SELECT
      TO authenticated
      USING (public.is_owner() OR public.jwt_has_page_access('gift') OR public.jwt_has_page_access('gift-claims'));

    DROP POLICY IF EXISTS "Admins can insert gacha_coin_rewards" ON public.gacha_coin_rewards;
    CREATE POLICY "Admins can insert gacha_coin_rewards"
      ON public.gacha_coin_rewards
      FOR INSERT
      TO authenticated
      WITH CHECK (public.is_owner() OR public.jwt_has_page_access('gift'));

    DROP POLICY IF EXISTS "Admins can update gacha_coin_rewards" ON public.gacha_coin_rewards;
    CREATE POLICY "Admins can update gacha_coin_rewards"
      ON public.gacha_coin_rewards
      FOR UPDATE
      TO authenticated
      USING (public.is_owner() OR public.jwt_has_page_access('gift'))
      WITH CHECK (public.is_owner() OR public.jwt_has_page_access('gift'));

    DROP POLICY IF EXISTS "Admins can delete gacha_coin_rewards" ON public.gacha_coin_rewards;
    CREATE POLICY "Admins can delete gacha_coin_rewards"
      ON public.gacha_coin_rewards
      FOR DELETE
      TO authenticated
      USING (public.is_owner() OR public.jwt_has_page_access('gift'));

    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.gacha_coin_rewards TO authenticated;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'gacha_coin_tier_rates'
  ) THEN
    ALTER TABLE public.gacha_coin_tier_rates ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS "Admins can view gacha_coin_tier_rates" ON public.gacha_coin_tier_rates;
    CREATE POLICY "Admins can view gacha_coin_tier_rates"
      ON public.gacha_coin_tier_rates
      FOR SELECT
      TO authenticated
      USING (public.is_owner() OR public.jwt_has_page_access('gift') OR public.jwt_has_page_access('gift-claims'));

    DROP POLICY IF EXISTS "Admins can insert gacha_coin_tier_rates" ON public.gacha_coin_tier_rates;
    CREATE POLICY "Admins can insert gacha_coin_tier_rates"
      ON public.gacha_coin_tier_rates
      FOR INSERT
      TO authenticated
      WITH CHECK (public.is_owner() OR public.jwt_has_page_access('gift'));

    DROP POLICY IF EXISTS "Admins can update gacha_coin_tier_rates" ON public.gacha_coin_tier_rates;
    CREATE POLICY "Admins can update gacha_coin_tier_rates"
      ON public.gacha_coin_tier_rates
      FOR UPDATE
      TO authenticated
      USING (public.is_owner() OR public.jwt_has_page_access('gift'))
      WITH CHECK (public.is_owner() OR public.jwt_has_page_access('gift'));

    GRANT SELECT, INSERT, UPDATE ON TABLE public.gacha_coin_tier_rates TO authenticated;
  END IF;
END $$;
