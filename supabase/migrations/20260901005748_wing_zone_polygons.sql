-- Migration: wing_zone_polygons
-- Stores freeform polygon zone overlays drawn by admin on the wing overview image.
-- Points are stored as percentage coordinates so they scale across screen sizes.

CREATE TABLE IF NOT EXISTS public.wing_zone_polygons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_key TEXT NOT NULL,
  wing_side TEXT NOT NULL CHECK (wing_side IN ('RH', 'LH')),
  label TEXT NOT NULL,
  -- points stored as JSONB array of {x: number, y: number} percentage objects
  points JSONB NOT NULL DEFAULT '[]'::jsonb,
  color TEXT NOT NULL DEFAULT '#3b82f6',
  display_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_wing_zone_polygons_zone_side
  ON public.wing_zone_polygons (zone_key, wing_side);

CREATE INDEX IF NOT EXISTS idx_wing_zone_polygons_wing_side
  ON public.wing_zone_polygons (wing_side);

ALTER TABLE public.wing_zone_polygons ENABLE ROW LEVEL SECURITY;

-- Public read: technicians can see zones
DROP POLICY IF EXISTS "public_read_wing_zone_polygons" ON public.wing_zone_polygons;
CREATE POLICY "public_read_wing_zone_polygons"
  ON public.wing_zone_polygons
  FOR SELECT
  TO public
  USING (true);

-- Public write: admin (PIN-protected in app) can insert/update/delete
-- Access control is enforced at the application layer via PIN
DROP POLICY IF EXISTS "public_write_wing_zone_polygons" ON public.wing_zone_polygons;
CREATE POLICY "public_write_wing_zone_polygons"
  ON public.wing_zone_polygons
  FOR ALL
  TO public
  USING (true)
  WITH CHECK (true);
