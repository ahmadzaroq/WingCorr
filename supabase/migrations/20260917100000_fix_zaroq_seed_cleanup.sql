-- ============================================================
-- Fix Zaroq Seed: Remove orphaned user_profiles row
-- The previous migration inserted a user_profiles row directly
-- but the auth.users insert may have failed silently on Supabase Cloud.
-- This cleans up the orphaned profile so the seed edge function
-- can create the auth user properly (which triggers profile creation).
-- ============================================================

DO $$
BEGIN
  -- Remove any user_profiles row for 'Zaroq' that has no matching auth.users entry
  DELETE FROM public.user_profiles
  WHERE username = 'Zaroq'
    AND NOT EXISTS (
      SELECT 1 FROM auth.users WHERE auth.users.id = public.user_profiles.id
    );

  RAISE NOTICE 'Cleaned up orphaned user_profiles rows for Zaroq (if any).';
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Cleanup step skipped: %', SQLERRM;
END $$;
