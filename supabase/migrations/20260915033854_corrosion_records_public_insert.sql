-- Allow public (anon) users to insert corrosion records
-- Required for hotzone creation flow where admin is not authenticated via Supabase auth

DROP POLICY IF EXISTS "public_insert_corrosion_records" ON public.corrosion_records;
CREATE POLICY "public_insert_corrosion_records"
  ON public.corrosion_records
  FOR INSERT
  TO public
  WITH CHECK (true);

DROP POLICY IF EXISTS "public_update_corrosion_records" ON public.corrosion_records;
CREATE POLICY "public_update_corrosion_records"
  ON public.corrosion_records
  FOR UPDATE
  TO public
  USING (true)
  WITH CHECK (true);
