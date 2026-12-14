-- Add drawing_ref_1 column to corrosion_records table
ALTER TABLE public.corrosion_records
ADD COLUMN IF NOT EXISTS drawing_ref_1 TEXT DEFAULT '';
