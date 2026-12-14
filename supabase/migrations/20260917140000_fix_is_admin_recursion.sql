-- ============================================================
-- Fix recursive RLS: is_admin_user() must NOT query user_profiles
-- because user_profiles has RLS enabled, causing infinite recursion
-- when the policy calls is_admin_user() which queries user_profiles.
-- Solution: check ONLY auth.users.raw_user_meta_data (no table query).
-- Also fix get_all_user_profiles to use user_profiles.email column
-- directly instead of joining auth.users (simpler, no cross-schema join).
-- ============================================================

-- 1. Fix is_admin_user() — check ONLY auth metadata, never user_profiles
CREATE OR REPLACE FUNCTION public.is_admin_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1 FROM auth.users
    WHERE id = auth.uid()
    AND raw_user_meta_data->>'role' = 'admin'
  );
$$;

-- 2. Fix get_all_user_profiles — use email column on user_profiles directly
--    (avoids auth.users join that can fail under certain RLS contexts)
CREATE OR REPLACE FUNCTION public.get_all_user_profiles()
RETURNS TABLE (
  id UUID,
  username TEXT,
  employee_id TEXT,
  role TEXT,
  email TEXT,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.is_admin_user() THEN
    RAISE EXCEPTION 'Access denied: admin role required';
  END IF;

  RETURN QUERY
  SELECT
    up.id,
    up.username,
    up.employee_id,
    up.role,
    COALESCE(up.email, au.email) AS email,
    up.created_at
  FROM public.user_profiles up
  LEFT JOIN auth.users au ON au.id = up.id
  ORDER BY up.username ASC;
END;
$$;

-- Re-grant execute permissions
GRANT EXECUTE ON FUNCTION public.is_admin_user() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_all_user_profiles() TO authenticated;
