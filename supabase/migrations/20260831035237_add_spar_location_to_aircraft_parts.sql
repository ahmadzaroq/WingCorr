-- Migration: Add optional spar_location column to aircraft_parts
-- Used for Reinforcement Plate wing sections where each plate has a unique part number
-- Timestamp: 20260831035237

-- 1. Add optional spar_location column
ALTER TABLE public.aircraft_parts
ADD COLUMN IF NOT EXISTS spar_location TEXT;

-- 2. Drop the existing unique index (it doesn't include spar_location)
DROP INDEX IF EXISTS idx_aircraft_parts_range_side_wing;

-- 3. Recreate unique indexes:
--    - For non-plate rows (spar_location IS NULL): unique on (msn_from, msn_to, side, wing_section)
--    - For plate rows (spar_location IS NOT NULL): unique on (msn_from, msn_to, side, wing_section, spar_location)
CREATE UNIQUE INDEX IF NOT EXISTS idx_aircraft_parts_range_side_wing_no_spar
  ON public.aircraft_parts (msn_from, msn_to, side, wing_section)
  WHERE spar_location IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_aircraft_parts_range_side_wing_spar
  ON public.aircraft_parts (msn_from, msn_to, side, wing_section, spar_location)
  WHERE spar_location IS NOT NULL;
