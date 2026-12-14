-- ============================================================
-- Fix admin visibility: update is_admin_user() to check
-- user_profiles table as fallback, and add SECURITY DEFINER
-- RPC so admins can fetch all profiles bypassing RLS.
-- ============================================================

-- 1. Update is_admin_user() to check user_profiles role as fallback
CREATE OR REPLACE FUNCTION public.is_admin_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1 FROM auth.users au
    WHERE au.id = auth.uid()
    AND (au.raw_user_meta_data->>'role' = 'admin')
  )
  OR EXISTS (
    SELECT 1 FROM public.user_profiles up
    WHERE up.id = auth.uid()
    AND up.role = 'admin'
  )
$$;

-- 2. Add SECURITY DEFINER RPC for admins to fetch all user profiles
CREATE OR REPLACE FUNCTION public.get_all_user_profiles()
RETURNS TABLE (
  id UUID,
  username TEXT,
  employee_id TEXT,
  role TEXT,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
AS $$
BEGIN
  -- Only allow admins to call this function
  IF NOT public.is_admin_user() THEN
    RAISE EXCEPTION 'Access denied: admin role required';
  END IF;

  RETURN QUERY
  SELECT
    up.id,
    up.username,
    up.employee_id,
    up.role,
    up.created_at
  FROM public.user_profiles up
  ORDER BY up.username ASC;
END;
$$;
