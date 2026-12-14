-- ============================================================
-- Fix is_admin_user() to check BOTH auth metadata AND user_profiles.role
-- Root cause: admin account may not have raw_user_meta_data->>'role' set,
-- but user_profiles.role = 'admin' IS correctly set.
-- SECURITY DEFINER + SET search_path bypasses RLS on user_profiles,
-- so querying it here is safe and does NOT cause recursion.
-- ============================================================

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
  )
  OR EXISTS (
    SELECT 1 FROM public.user_profiles
    WHERE id = auth.uid()
    AND role = 'admin'
  );
$$;

-- Re-grant execute permissions
GRANT EXECUTE ON FUNCTION public.is_admin_user() TO authenticated;
