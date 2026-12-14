-- Allow public (anon) users to update zone_images rows so that
-- uploaded drawing paths are persisted to the database.
-- Without this policy the UPDATE in handleUpload silently fails
-- (RLS blocks it) and storage_path stays NULL, causing the image
-- to disappear on next page load.

DROP POLICY IF EXISTS "public_update_zone_images" ON public.zone_images;
CREATE POLICY "public_update_zone_images" ON public.zone_images
  FOR UPDATE TO public
  USING (true)
  WITH CHECK (true);
