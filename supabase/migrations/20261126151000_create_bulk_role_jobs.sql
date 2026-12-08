-- Migration: Create bulk_role_jobs table for background role processing
CREATE TABLE IF NOT EXISTS public.bulk_role_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  initiated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  action_type TEXT NOT NULL, -- 'add' | 'remove'
  search_role_id TEXT,
  target_role_id TEXT NOT NULL,
  target_role_name TEXT,
  total_members INT NOT NULL DEFAULT 0,
  processed_count INT NOT NULL DEFAULT 0,
  success_count INT NOT NULL DEFAULT 0,
  skip_count INT NOT NULL DEFAULT 0,
  fail_count INT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'running', -- 'running', 'completed', 'cancelled', 'failed'
  errors JSONB NOT NULL DEFAULT '[]'::jsonb,
  member_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  member_roles_map JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);

-- Index for fast status lookup
CREATE INDEX IF NOT EXISTS idx_bulk_role_jobs_status ON public.bulk_role_jobs(status);
CREATE INDEX IF NOT EXISTS idx_bulk_role_jobs_created_at ON public.bulk_role_jobs(created_at DESC);

-- Enable RLS
ALTER TABLE public.bulk_role_jobs ENABLE ROW LEVEL SECURITY;

-- Policy: Admins and Owners can manage bulk_role_jobs
CREATE POLICY "Admins can view and manage bulk_role_jobs"
ON public.bulk_role_jobs
FOR ALL
TO authenticated
USING (
  public.is_owner() OR
  public.has_page_access('bulk-role-manage') OR
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('owner', 'admin'))
)
WITH CHECK (
  public.is_owner() OR
  public.has_page_access('bulk-role-manage') OR
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('owner', 'admin'))
);
