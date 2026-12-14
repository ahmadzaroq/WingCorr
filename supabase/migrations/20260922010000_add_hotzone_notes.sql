-- Optional free-text notes on hotzones (separate from the existing document reference stored in `note`)
ALTER TABLE public.zone_hotzones
ADD COLUMN IF NOT EXISTS hotzone_notes TEXT;
