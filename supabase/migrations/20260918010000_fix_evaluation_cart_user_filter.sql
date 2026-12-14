-- ============================================================
-- Tighten evaluation_cart RLS so each user only sees their
-- own rows. Remove the "OR user_id IS NULL" loophole that
-- allowed all authenticated users to see legacy null-user rows.
-- ============================================================

-- Drop existing SELECT policies
DROP POLICY IF EXISTS "evaluation_cart_authenticated_select" ON public.evaluation_cart;
DROP POLICY IF EXISTS "admin_read_all_evaluation_cart" ON public.evaluation_cart;
DROP POLICY IF EXISTS "evaluation_cart_anon_read_legacy" ON public.evaluation_cart;

-- Authenticated users can only SELECT their own rows
CREATE POLICY "evaluation_cart_authenticated_select"
  ON public.evaluation_cart
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- Admins can SELECT all rows (for the admin view-other-user feature)
CREATE POLICY "admin_read_all_evaluation_cart"
  ON public.evaluation_cart
  FOR SELECT
  TO authenticated
  USING (public.is_admin_user());
