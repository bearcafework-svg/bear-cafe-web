-- Ensure UNIQUE (server_id, user_id) constraint exists on public.server_ratings
-- Fixes Postgres 42P10: "there is no unique or exclusion constraint matching the ON CONFLICT specification"

-- 1. Deduplicate any existing duplicate (server_id, user_id) rows, keeping the most recently updated row
DELETE FROM public.server_ratings a
USING public.server_ratings b
WHERE a.server_id = b.server_id
  AND a.user_id = b.user_id
  AND (
    a.updated_at < b.updated_at
    OR (a.updated_at = b.updated_at AND a.created_at < b.created_at)
    OR (a.updated_at = b.updated_at AND a.created_at = b.created_at AND a.id < b.id)
  );

-- 2. Add UNIQUE (server_id, user_id) constraint idempotently
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.server_ratings'::regclass
      AND contype = 'u'
      AND conkey = (
        SELECT array_agg(attnum ORDER BY array_position(ARRAY['server_id', 'user_id'], attname::text))
        FROM pg_attribute
        WHERE attrelid = 'public.server_ratings'::regclass
          AND attname IN ('server_id', 'user_id')
          AND NOT attisdropped
      )
  ) THEN
    ALTER TABLE public.server_ratings
      ADD CONSTRAINT server_ratings_server_id_user_id_key UNIQUE (server_id, user_id);
  END IF;
END $$;
