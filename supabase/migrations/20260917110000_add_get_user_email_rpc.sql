-- Fix login flow: username lookup fails because user_profiles RLS blocks anon reads
-- Solution: Create a SECURITY DEFINER function that resolves username → auth email
-- This bypasses RLS safely (only returns email, no sensitive data exposed)

-- Drop the old function if it exists (different signature/language)
DROP FUNCTION IF EXISTS public.get_user_email_by_profile_id(UUID);

-- New function: resolve username directly to auth email (used during login before auth)
CREATE OR REPLACE FUNCTION public.get_email_by_username(p_username TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user_id UUID;
  v_email TEXT;
BEGIN
  -- Look up the user_profiles row by username (case-insensitive)
  SELECT id INTO v_user_id
  FROM public.user_profiles
  WHERE lower(username) = lower(p_username)
  LIMIT 1;

  IF v_user_id IS NULL THEN
    RETURN NULL;
  END IF;

  -- Get the email from auth.users
  SELECT email INTO v_email
  FROM auth.users
  WHERE id = v_user_id
  LIMIT 1;

  RETURN v_email;
END;
$$;

-- Recreate get_user_email_by_profile_id for any existing callers
CREATE OR REPLACE FUNCTION public.get_user_email_by_profile_id(profile_id UUID)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT email FROM auth.users WHERE id = profile_id LIMIT 1;
$$;

-- Grant execute to anon and authenticated so login flow works before sign-in
GRANT EXECUTE ON FUNCTION public.get_email_by_username(TEXT) TO anon;
GRANT EXECUTE ON FUNCTION public.get_email_by_username(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_user_email_by_profile_id(UUID) TO anon;
GRANT EXECUTE ON FUNCTION public.get_user_email_by_profile_id(UUID) TO authenticated;
