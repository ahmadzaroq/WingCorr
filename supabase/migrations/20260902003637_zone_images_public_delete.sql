-- Allow public (anon) users to delete zone_images rows so that
-- admin users can remove Level 2 detail drawing records.
-- Without this policy the DELETE silently fails (RLS blocks it)
-- and the row remains in the database after confirmation.

DROP POLICY IF EXISTS "public_delete_zone_images" ON public.zone_images;
CREATE POLICY "public_delete_zone_images" ON public.zone_images
  FOR DELETE TO public
  USING (true);
