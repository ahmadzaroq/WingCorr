-- Migration: aircraft and aircraft_parts tables
-- Timestamp: 20260727062000

-- 1. aircraft table: maps tail number to MSN
CREATE TABLE IF NOT EXISTS public.aircraft (
  tail_number TEXT PRIMARY KEY,
  msn         TEXT NOT NULL,
  created_at  TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 2. aircraft_parts table: maps tail number + wing section to part number
CREATE TABLE IF NOT EXISTS public.aircraft_parts (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tail_number  TEXT NOT NULL REFERENCES public.aircraft(tail_number) ON DELETE CASCADE,
  wing_section TEXT NOT NULL,
  part_number  TEXT NOT NULL,
  created_at   TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- Unique constraint: one part number per tail + wing section
CREATE UNIQUE INDEX IF NOT EXISTS idx_aircraft_parts_tail_wing
  ON public.aircraft_parts (tail_number, wing_section);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_aircraft_parts_tail_number
  ON public.aircraft_parts (tail_number);

-- Enable RLS
ALTER TABLE public.aircraft ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aircraft_parts ENABLE ROW LEVEL SECURITY;

-- RLS: public read (technicians are not authenticated users — same pattern as corrosion_records)
DROP POLICY IF EXISTS "aircraft_public_read" ON public.aircraft;
CREATE POLICY "aircraft_public_read"
  ON public.aircraft
  FOR SELECT
  TO public
  USING (true);

DROP POLICY IF EXISTS "aircraft_parts_public_read" ON public.aircraft_parts;
CREATE POLICY "aircraft_parts_public_read"
  ON public.aircraft_parts
  FOR SELECT
  TO public
  USING (true);
