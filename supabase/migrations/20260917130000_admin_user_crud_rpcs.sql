-- ============================================================
-- Admin User CRUD RPCs
-- Adds admin_delete_user and admin_update_user_profile RPCs
-- ============================================================

-- 1. Update get_all_user_profiles to also return email from auth.users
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
    au.email,
    up.created_at
  FROM public.user_profiles up
  LEFT JOIN auth.users au ON au.id = up.id
  ORDER BY up.username ASC;
END;
$$;

-- 2. Admin delete user: removes from auth.users (cascades to user_profiles)
-- Drop first to allow parameter rename from p_user_id -> target_user_id
DROP FUNCTION IF EXISTS public.admin_delete_user(uuid);

CREATE FUNCTION public.admin_delete_user(target_user_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.is_admin_user() THEN
    RAISE EXCEPTION 'Access denied: admin role required';
  END IF;

  -- Prevent deleting yourself
  IF target_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Cannot delete your own account';
  END IF;

  DELETE FROM auth.users WHERE id = target_user_id;
END;
$$;

-- 3. Admin update user profile (username, employee_id, role)
CREATE OR REPLACE FUNCTION public.admin_update_user_profile(
  target_user_id UUID,
  new_username TEXT,
  new_employee_id TEXT,
  new_role TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.is_admin_user() THEN
    RAISE EXCEPTION 'Access denied: admin role required';
  END IF;

  UPDATE public.user_profiles
  SET
    username = new_username,
    employee_id = new_employee_id,
    role = new_role,
    updated_at = CURRENT_TIMESTAMP
  WHERE id = target_user_id;
END;
$$;

-- Grant execute to authenticated users (RPC enforces admin check internally)
GRANT EXECUTE ON FUNCTION public.get_all_user_profiles() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_user(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_user_profile(UUID, TEXT, TEXT, TEXT) TO authenticated;
