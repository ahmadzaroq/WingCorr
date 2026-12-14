-- ============================================================
-- Fix evaluation_cart RLS so authenticated users can SELECT
-- their own rows. The previous migration added FOR ALL policy
-- but the original "evaluation_cart_public_all" (TO public)
-- does not cover the authenticated role in Supabase.
-- We add an explicit SELECT policy for authenticated users.
-- ============================================================

-- Drop the overly broad public policy that doesn't cover authenticated role
DROP POLICY IF EXISTS "evaluation_cart_public_all" ON public.evaluation_cart;

-- Allow authenticated users to SELECT their own cart entries
DROP POLICY IF EXISTS "evaluation_cart_authenticated_select" ON public.evaluation_cart;
CREATE POLICY "evaluation_cart_authenticated_select"
  ON public.evaluation_cart
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR user_id IS NULL);

-- Allow authenticated users to INSERT cart entries
DROP POLICY IF EXISTS "evaluation_cart_authenticated_insert" ON public.evaluation_cart;
CREATE POLICY "evaluation_cart_authenticated_insert"
  ON public.evaluation_cart
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid() OR user_id IS NULL);

-- Allow authenticated users to UPDATE their own cart entries
DROP POLICY IF EXISTS "evaluation_cart_authenticated_update" ON public.evaluation_cart;
CREATE POLICY "evaluation_cart_authenticated_update"
  ON public.evaluation_cart
  FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid() OR user_id IS NULL)
  WITH CHECK (user_id = auth.uid() OR user_id IS NULL);

-- Allow authenticated users to DELETE their own cart entries
DROP POLICY IF EXISTS "evaluation_cart_authenticated_delete" ON public.evaluation_cart;
CREATE POLICY "evaluation_cart_authenticated_delete"
  ON public.evaluation_cart
  FOR DELETE
  TO authenticated
  USING (user_id = auth.uid() OR user_id IS NULL);

-- Keep admin read-all policy (already exists, re-create idempotently)
DROP POLICY IF EXISTS "admin_read_all_evaluation_cart" ON public.evaluation_cart;
CREATE POLICY "admin_read_all_evaluation_cart"
  ON public.evaluation_cart
  FOR SELECT
  TO authenticated
  USING (public.is_admin_user());

-- Drop duplicate policies from previous migration that may conflict
DROP POLICY IF EXISTS "authenticated_insert_evaluation_cart" ON public.evaluation_cart;
DROP POLICY IF EXISTS "authenticated_manage_evaluation_cart" ON public.evaluation_cart;

-- Fallback: allow anon/public read for legacy rows with no user_id
DROP POLICY IF EXISTS "evaluation_cart_anon_read_legacy" ON public.evaluation_cart;
CREATE POLICY "evaluation_cart_anon_read_legacy"
  ON public.evaluation_cart
  FOR SELECT
  TO anon
  USING (user_id IS NULL);
