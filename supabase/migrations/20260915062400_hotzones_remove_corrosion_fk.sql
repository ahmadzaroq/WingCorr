-- Remove corrosion_record_id FK from zone_hotzones and add doc_reference column
-- The hotzone now stores all corrosion data directly (spar, rib, nominal, reduction, doc ref)
-- Part number lookup uses tail_number + side + wing_section from aircraft_parts

-- Drop the FK constraint on corrosion_record_id
ALTER TABLE public.zone_hotzones
  DROP CONSTRAINT IF EXISTS zone_hotzones_corrosion_record_id_fkey;

-- Nullify the column (keep it for backward compat but it's no longer used)
ALTER TABLE public.zone_hotzones
  ALTER COLUMN corrosion_record_id DROP NOT NULL;

-- Add doc_reference column if not already present (the old column was called "note")
-- We keep "note" as-is since it already stores the doc reference value
-- No schema change needed — note column already exists and is used for doc reference
