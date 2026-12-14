-- Add wing_section column to corrosion_records
-- wing_section + spar_location + rib_location forms the new unique key

-- 1. Add wing_section column (nullable first so existing rows don't fail)
ALTER TABLE public.corrosion_records
ADD COLUMN IF NOT EXISTS wing_section TEXT NOT NULL DEFAULT '';

-- 2. Drop the old unique index on (spar_location, rib_location)
DROP INDEX IF EXISTS idx_corrosion_records_spar_rib;

-- 3. Create new unique index on (wing_section, spar_location, rib_location)
CREATE UNIQUE INDEX IF NOT EXISTS idx_corrosion_records_wing_spar_rib
  ON public.corrosion_records (wing_section, spar_location, rib_location);

-- 4. Add index for wing_section filtering
CREATE INDEX IF NOT EXISTS idx_corrosion_records_wing_section
  ON public.corrosion_records (wing_section);
