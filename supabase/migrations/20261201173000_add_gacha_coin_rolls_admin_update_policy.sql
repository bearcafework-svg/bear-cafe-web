-- Allow Owner and admins with 'gift-claims' page access to read & update gacha_coin_rolls
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'gacha_coin_rolls'
  ) THEN
    ALTER TABLE public.gacha_coin_rolls ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS "Admins can view gacha_coin_rolls" ON public.gacha_coin_rolls;
    CREATE POLICY "Admins can view gacha_coin_rolls"
      ON public.gacha_coin_rolls
      FOR SELECT
      TO authenticated
      USING (public.is_owner() OR public.jwt_has_page_access('gift-claims'));

    DROP POLICY IF EXISTS "Admins can update gacha_coin_rolls" ON public.gacha_coin_rolls;
    CREATE POLICY "Admins can update gacha_coin_rolls"
      ON public.gacha_coin_rolls
      FOR UPDATE
      TO authenticated
      USING (public.is_owner() OR public.jwt_has_page_access('gift-claims'))
      WITH CHECK (public.is_owner() OR public.jwt_has_page_access('gift-claims'));

    GRANT SELECT, UPDATE ON TABLE public.gacha_coin_rolls TO authenticated;
  END IF;
END $$;
