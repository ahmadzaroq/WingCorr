-- Create storage bucket for engineering drawings
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'drawings',
  'drawings',
  true,
  52428800, -- 50MB limit
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- Allow public read access to drawings
DROP POLICY IF EXISTS "drawings_public_read" ON storage.objects;
CREATE POLICY "drawings_public_read"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'drawings');

-- Allow authenticated users to upload drawings
DROP POLICY IF EXISTS "drawings_authenticated_upload" ON storage.objects;
CREATE POLICY "drawings_authenticated_upload"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'drawings');

-- Allow authenticated users to update drawings
DROP POLICY IF EXISTS "drawings_authenticated_update" ON storage.objects;
CREATE POLICY "drawings_authenticated_update"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'drawings');

-- Allow authenticated users to delete drawings
DROP POLICY IF EXISTS "drawings_authenticated_delete" ON storage.objects;
CREATE POLICY "drawings_authenticated_delete"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'drawings');
