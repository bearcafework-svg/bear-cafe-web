-- ============================================================================
-- Bear Café Online Exam System
-- Tables: exam_sets, exam_questions, exam_sessions, exam_attempts, exam_audit_logs
-- Storage: exam-images (public read, 5MB limit)
-- Security: All sensitive operations (6-digit codes, answer keys, grading)
--           are enforced server-side via Edge Function `exam-api` (service_role).
-- ============================================================================

-- 1. Exam Sets
CREATE TABLE IF NOT EXISTS public.exam_sets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  time_limit_minutes INTEGER NULL CHECK (time_limit_minutes IS NULL OR (time_limit_minutes >= 1 AND time_limit_minutes <= 300)),
  pass_percentage INTEGER NOT NULL DEFAULT 70 CHECK (pass_percentage >= 0 AND pass_percentage <= 100),
  shuffle_questions BOOLEAN NOT NULL DEFAULT true,
  shuffle_choices BOOLEAN NOT NULL DEFAULT true,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  created_by UUID NULL,
  updated_by UUID NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Exam Questions (strictly 4 choices, correct_index 0..3)
CREATE TABLE IF NOT EXISTS public.exam_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_set_id UUID NOT NULL REFERENCES public.exam_sets(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  question_text TEXT NOT NULL,
  image_url TEXT NULL,
  choices JSONB NOT NULL CHECK (jsonb_typeof(choices) = 'array' AND jsonb_array_length(choices) = 4),
  correct_index SMALLINT NOT NULL CHECK (correct_index >= 0 AND correct_index <= 3),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_exam_questions_set_order
  ON public.exam_questions (exam_set_id, sort_order, created_at);

-- 3. Exam Sessions (Admin-controlled 6-digit rotating code rooms; supports multiple active sessions)
CREATE TABLE IF NOT EXISTS public.exam_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_set_id UUID NOT NULL REFERENCES public.exam_sets(id) ON DELETE CASCADE,
  session_label TEXT NULL,
  code_secret TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'stopped')),
  started_by UUID NULL,
  started_by_name TEXT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  stopped_at TIMESTAMPTZ NULL,
  stopped_by UUID NULL
);

CREATE INDEX IF NOT EXISTS idx_exam_sessions_status
  ON public.exam_sessions (status, started_at DESC);

CREATE INDEX IF NOT EXISTS idx_exam_sessions_set
  ON public.exam_sessions (exam_set_id, started_at DESC);

-- 4. Exam Attempts (1 attempt per user per session)
CREATE TABLE IF NOT EXISTS public.exam_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.exam_sessions(id) ON DELETE CASCADE,
  exam_set_id UUID NOT NULL REFERENCES public.exam_sets(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  discord_id TEXT NULL,
  username TEXT NOT NULL DEFAULT 'ผู้ใช้',
  discord_username TEXT NULL,
  avatar_url TEXT NULL,
  status TEXT NOT NULL DEFAULT 'in_progress'
    CHECK (status IN ('in_progress', 'submitted', 'auto_submitted_timeout', 'auto_submitted_violation')),
  question_order JSONB NOT NULL DEFAULT '[]'::jsonb,
  choice_orders JSONB NOT NULL DEFAULT '{}'::jsonb,
  answers JSONB NOT NULL DEFAULT '{}'::jsonb,
  current_question_index INTEGER NOT NULL DEFAULT 0,
  total_questions INTEGER NOT NULL DEFAULT 0,
  score INTEGER NULL,
  percentage NUMERIC(5, 2) NULL,
  passed BOOLEAN NULL,
  violation_count INTEGER NOT NULL DEFAULT 0,
  violation_events JSONB NOT NULL DEFAULT '[]'::jsonb,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NULL,
  submitted_at TIMESTAMPTZ NULL,
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_exam_attempts_session_user UNIQUE (session_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_exam_attempts_status_active
  ON public.exam_attempts (status, last_active_at DESC);

CREATE INDEX IF NOT EXISTS idx_exam_attempts_user_status
  ON public.exam_attempts (user_id, status);

CREATE INDEX IF NOT EXISTS idx_exam_attempts_set_submitted
  ON public.exam_attempts (exam_set_id, submitted_at DESC);

-- 5. Exam Audit Logs (records every admin CRUD / import / session action)
CREATE TABLE IF NOT EXISTS public.exam_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID NULL,
  actor_name TEXT NOT NULL DEFAULT 'System',
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id UUID NULL,
  target_label TEXT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_exam_audit_logs_created
  ON public.exam_audit_logs (created_at DESC);

-- ============================================================================
-- Helper Function for Staff Read Access (Realtime Live Monitor)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.can_access_exam_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_profile_id UUID;
  v_profile_role TEXT;
  v_has_role BOOLEAN := false;
  v_has_page BOOLEAN := false;
BEGIN
  IF v_uid IS NULL THEN
    RETURN false;
  END IF;

  SELECT id, role INTO v_profile_id, v_profile_role
  FROM public.profiles
  WHERE id = v_uid
  LIMIT 1;

  IF v_profile_role IN ('owner', 'admin') THEN
    RETURN true;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id IN (v_uid, COALESCE(v_profile_id, v_uid))
      AND role IN ('admin', 'moderator')
  ) INTO v_has_role;

  IF v_has_role THEN
    RETURN true;
  END IF;

  BEGIN
    SELECT public.has_any_page_access(COALESCE(v_profile_id, v_uid), ARRAY['exams']) INTO v_has_page;
  EXCEPTION WHEN undefined_function THEN
    v_has_page := false;
  END;

  RETURN COALESCE(v_has_page, false);
END;
$$;

-- ============================================================================
-- Row Level Security (Fail-Closed: Members NEVER read questions/codes directly)
-- ============================================================================
ALTER TABLE public.exam_sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_audit_logs ENABLE ROW LEVEL SECURITY;

-- Deny all direct access to exam_questions (contains correct_index) & exam_sessions (contains code_secret)
-- Edge Function `exam-api` uses service_role which bypasses RLS.
DROP POLICY IF EXISTS "Deny direct access to exam_sets" ON public.exam_sets;
CREATE POLICY "Deny direct access to exam_sets"
  ON public.exam_sets FOR ALL USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS "Deny direct access to exam_questions" ON public.exam_questions;
CREATE POLICY "Deny direct access to exam_questions"
  ON public.exam_questions FOR ALL USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS "Deny direct access to exam_sessions" ON public.exam_sessions;
CREATE POLICY "Deny direct access to exam_sessions"
  ON public.exam_sessions FOR ALL USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS "Deny direct access to exam_audit_logs" ON public.exam_audit_logs;
CREATE POLICY "Deny direct access to exam_audit_logs"
  ON public.exam_audit_logs FOR ALL USING (false) WITH CHECK (false);

-- Allow ONLY authorized exam staff to SELECT exam_attempts so Supabase Realtime works for Live Monitor
DROP POLICY IF EXISTS "Exam staff can read exam_attempts for live monitor" ON public.exam_attempts;
CREATE POLICY "Exam staff can read exam_attempts for live monitor"
  ON public.exam_attempts FOR SELECT
  TO authenticated
  USING (public.can_access_exam_admin());

-- Enable Realtime on exam_attempts for Admin Live Monitor
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'exam_attempts'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.exam_attempts;
  END IF;
END $$;

-- ============================================================================
-- Storage Bucket: exam-images (Question illustration images)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'exam-images',
  'exam-images',
  true,
  5242880,
  ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE
SET public = true,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

DROP POLICY IF EXISTS "Public can view exam images" ON storage.objects;
CREATE POLICY "Public can view exam images"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'exam-images');

DROP POLICY IF EXISTS "Exam staff can upload exam images" ON storage.objects;
CREATE POLICY "Exam staff can upload exam images"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'exam-images' AND public.can_access_exam_admin());

DROP POLICY IF EXISTS "Exam staff can delete exam images" ON storage.objects;
CREATE POLICY "Exam staff can delete exam images"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'exam-images' AND public.can_access_exam_admin());
