-- Migration: Allow public UPDATE on aircraft_parts (admin writes are unauthenticated)
-- Timestamp: 20260917073000

DROP POLICY IF EXISTS "aircraft_parts_public_update" ON public.aircraft_parts;
CREATE POLICY "aircraft_parts_public_update"
  ON public.aircraft_parts
  FOR UPDATE
  TO public
  USING (true)
  WITH CHECK (true);
