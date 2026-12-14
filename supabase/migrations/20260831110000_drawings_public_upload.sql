-- Allow public (anon) users to upload to the drawings bucket
-- The Visual Reference page does not require authentication, so uploads must be
-- permitted for the anon role as well as authenticated users.

DROP POLICY IF EXISTS "drawings_public_upload" ON storage.objects;
CREATE POLICY "drawings_public_upload"
ON storage.objects FOR INSERT
TO anon
WITH CHECK (bucket_id = 'drawings');

DROP POLICY IF EXISTS "drawings_public_update" ON storage.objects;
CREATE POLICY "drawings_public_update"
ON storage.objects FOR UPDATE
TO anon
USING (bucket_id = 'drawings');
