-- Create zone_hotzones table: polygon boundaries drawn on drawings, linked to corrosion records
CREATE TABLE IF NOT EXISTS public.zone_hotzones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_key text NOT NULL,
  label text NOT NULL,
  points jsonb NOT NULL DEFAULT '[]'::jsonb,
  corrosion_record_id uuid REFERENCES public.corrosion_records(id) ON DELETE SET NULL,
  wing_section text,
  stringer text,
  rib text,
  nominal_thickness numeric NOT NULL DEFAULT 0,
  reduction_limit numeric NOT NULL DEFAULT 0,
  note text,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.zone_hotzones ENABLE ROW LEVEL SECURITY;

-- Public read
CREATE POLICY "zone_hotzones_public_read" ON public.zone_hotzones
  FOR SELECT USING (true);

-- Public insert
CREATE POLICY "zone_hotzones_public_insert" ON public.zone_hotzones
  FOR INSERT WITH CHECK (true);

-- Public update
CREATE POLICY "zone_hotzones_public_update" ON public.zone_hotzones
  FOR UPDATE USING (true) WITH CHECK (true);

-- Public delete
CREATE POLICY "zone_hotzones_public_delete" ON public.zone_hotzones
  FOR DELETE USING (true);

-- Index for fast lookup by zone_key
CREATE INDEX IF NOT EXISTS zone_hotzones_zone_key_idx ON public.zone_hotzones (zone_key);
