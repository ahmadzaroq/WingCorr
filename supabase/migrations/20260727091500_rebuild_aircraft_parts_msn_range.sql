-- Migration: Rebuild aircraft_parts to use MSN ranges instead of tail numbers
-- Timestamp: 20260727091500

-- 1. Drop the old aircraft_parts table (0 rows — safe to drop)
--    Must drop indexes and policies first
DROP INDEX IF EXISTS public.idx_aircraft_parts_tail_side_wing;
DROP INDEX IF EXISTS public.idx_aircraft_parts_tail_wing;
DROP INDEX IF EXISTS public.idx_aircraft_parts_tail_number;

DROP POLICY IF EXISTS "aircraft_parts_public_read" ON public.aircraft_parts;

DROP TABLE IF EXISTS public.aircraft_parts;

-- 2. Create new aircraft_parts table with MSN range columns
CREATE TABLE IF NOT EXISTS public.aircraft_parts (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  msn_from     INTEGER NOT NULL,
  msn_to       INTEGER NOT NULL,
  side         TEXT NOT NULL CHECK (side IN ('LH', 'RH')),
  wing_section TEXT NOT NULL,
  part_number  TEXT NOT NULL,
  created_at   TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 3. Unique constraint: one part number per MSN range + side + wing section
CREATE UNIQUE INDEX IF NOT EXISTS idx_aircraft_parts_range_side_wing
  ON public.aircraft_parts (msn_from, msn_to, side, wing_section);

-- 4. Index for fast range lookups (msn_from, msn_to)
CREATE INDEX IF NOT EXISTS idx_aircraft_parts_msn_range
  ON public.aircraft_parts (msn_from, msn_to);

-- 5. Enable RLS
ALTER TABLE public.aircraft_parts ENABLE ROW LEVEL SECURITY;

-- 6. RLS: public read (technicians are unauthenticated — same pattern as aircraft table)
DROP POLICY IF EXISTS "aircraft_parts_public_read" ON public.aircraft_parts;
CREATE POLICY "aircraft_parts_public_read"
  ON public.aircraft_parts
  FOR SELECT
  TO public
  USING (true);
