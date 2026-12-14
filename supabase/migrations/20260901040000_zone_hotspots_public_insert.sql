-- Fix RLS: allow public (unauthenticated) inserts on zone_hotspots
-- The admin PIN is enforced in the application layer, not at the DB level.

-- Drop the existing authenticated-only manage policy
DROP POLICY IF EXISTS "authenticated_manage_zone_hotspots" ON public.zone_hotspots;

-- Allow public INSERT so the PIN-protected admin UI can save hotspots without a Supabase auth session
DROP POLICY IF EXISTS "public_insert_zone_hotspots" ON public.zone_hotspots;
CREATE POLICY "public_insert_zone_hotspots"
  ON public.zone_hotspots
  FOR INSERT
  TO public
  WITH CHECK (true);

-- Allow public UPDATE and DELETE as well (same PIN-gated admin UI controls these)
DROP POLICY IF EXISTS "public_update_zone_hotspots" ON public.zone_hotspots;
CREATE POLICY "public_update_zone_hotspots"
  ON public.zone_hotspots
  FOR UPDATE
  TO public
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "public_delete_zone_hotspots" ON public.zone_hotspots;
CREATE POLICY "public_delete_zone_hotspots"
  ON public.zone_hotspots
  FOR DELETE
  TO public
  USING (true);
