-- ============================================================
-- Backfill email column on user_profiles for existing users
-- who were created before the email column was added.
-- ============================================================
UPDATE public.user_profiles up
SET email = au.email
FROM auth.users au
WHERE au.id = up.id
  AND up.email IS NULL;
