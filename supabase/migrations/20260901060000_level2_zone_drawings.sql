-- Migration: level2_zone_drawings
-- Extends the visual reference zone system to support 2 levels deep.
-- Level 1 (close-up drawings): polygon zones + hotspots
-- Level 2 (detail drawings): hotspots only
-- Overview: polygon zones only (unchanged)

-- 1. Add level column to zone_images (1 = close-up, 2 = detail)
ALTER TABLE public.zone_images
ADD COLUMN IF NOT EXISTS zone_level INTEGER NOT NULL DEFAULT 1;

-- 2. Add parent_zone_key for level 2 entries (links detail drawing back to its parent close-up)
ALTER TABLE public.zone_images
ADD COLUMN IF NOT EXISTS parent_zone_key TEXT REFERENCES public.zone_images(zone_key) ON DELETE CASCADE;

-- 3. Create level1_zone_polygons table — polygons drawn on level 1 close-up drawings
--    linking to level 2 detail drawings (zone_images with zone_level = 2)
CREATE TABLE IF NOT EXISTS public.level1_zone_polygons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_zone_key TEXT NOT NULL REFERENCES public.zone_images(zone_key) ON DELETE CASCADE,
  child_zone_key TEXT NOT NULL REFERENCES public.zone_images(zone_key) ON DELETE CASCADE,
  label TEXT NOT NULL,
  points JSONB NOT NULL DEFAULT '[]'::jsonb,
  color TEXT NOT NULL DEFAULT '#3b82f6',
  display_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_level1_zone_polygons_parent_child
  ON public.level1_zone_polygons (parent_zone_key, child_zone_key);

CREATE INDEX IF NOT EXISTS idx_level1_zone_polygons_parent
  ON public.level1_zone_polygons (parent_zone_key);

ALTER TABLE public.level1_zone_polygons ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_level1_zone_polygons" ON public.level1_zone_polygons;
CREATE POLICY "public_read_level1_zone_polygons"
  ON public.level1_zone_polygons
  FOR SELECT
  TO public
  USING (true);

DROP POLICY IF EXISTS "public_write_level1_zone_polygons" ON public.level1_zone_polygons;
CREATE POLICY "public_write_level1_zone_polygons"
  ON public.level1_zone_polygons
  FOR ALL
  TO public
  USING (true)
  WITH CHECK (true);

-- 4. Allow zone_hotspots to reference level 2 zone_images (no schema change needed,
--    zone_hotspots.zone_key already references zone_images.zone_key)

-- 5. Ensure zone_images public write policy exists (for inserting level 2 entries)
DROP POLICY IF EXISTS "public_write_zone_images" ON public.zone_images;
CREATE POLICY "public_write_zone_images"
  ON public.zone_images
  FOR ALL
  TO public
  USING (true)
  WITH CHECK (true);
