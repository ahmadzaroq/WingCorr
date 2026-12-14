-- Add side column to zone_hotzones to link hotzones to the correct aircraft part (LH/RH)
ALTER TABLE public.zone_hotzones
ADD COLUMN IF NOT EXISTS side text;
