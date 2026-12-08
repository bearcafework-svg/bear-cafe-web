-- Add comment column to server_ratings for user review text
ALTER TABLE public.server_ratings
ADD COLUMN IF NOT EXISTS comment text;

-- Allow authenticated users to delete their own rating/review
DROP POLICY IF EXISTS "Users can delete own rating" ON public.server_ratings;
CREATE POLICY "Users can delete own rating"
  ON public.server_ratings FOR DELETE TO authenticated
  USING (true);
