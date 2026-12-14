-- Migration: Add side (LH/RH) column to aircraft_parts
-- Timestamp: 20260727090000

-- 1. Add side column with default 'LH' so existing rows are valid
ALTER TABLE public.aircraft_parts
  ADD COLUMN IF NOT EXISTS side TEXT NOT NULL DEFAULT 'LH';

-- 2. Drop the old unique index (tail_number + wing_section)
DROP INDEX IF EXISTS idx_aircraft_parts_tail_wing;

-- 3. Create new unique index: tail_number + side + wing_section
CREATE UNIQUE INDEX IF NOT EXISTS idx_aircraft_parts_tail_side_wing
  ON public.aircraft_parts (tail_number, side, wing_section);
