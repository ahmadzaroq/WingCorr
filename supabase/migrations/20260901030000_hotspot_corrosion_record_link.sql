-- Add corrosion_record_id FK to zone_hotspots so hotspots link to existing corrosion_records
-- Also add wing_section column to support the admin placement form

ALTER TABLE public.zone_hotspots
ADD COLUMN IF NOT EXISTS corrosion_record_id UUID REFERENCES public.corrosion_records(id) ON DELETE SET NULL;

ALTER TABLE public.zone_hotspots
ADD COLUMN IF NOT EXISTS wing_section TEXT;

-- Index for fast lookups by corrosion_record_id
CREATE INDEX IF NOT EXISTS idx_zone_hotspots_corrosion_record_id
  ON public.zone_hotspots(corrosion_record_id);

-- Ensure RLS is still enabled (idempotent)
ALTER TABLE public.zone_hotspots ENABLE ROW LEVEL SECURITY;

-- Public read (technicians can view hotspots without auth)
DROP POLICY IF EXISTS "public_read_zone_hotspots" ON public.zone_hotspots;
CREATE POLICY "public_read_zone_hotspots"
  ON public.zone_hotspots
  FOR SELECT
  TO public
  USING (true);

-- Authenticated users (admins) can insert/update/delete
DROP POLICY IF EXISTS "authenticated_manage_zone_hotspots" ON public.zone_hotspots;
CREATE POLICY "authenticated_manage_zone_hotspots"
  ON public.zone_hotspots
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);
