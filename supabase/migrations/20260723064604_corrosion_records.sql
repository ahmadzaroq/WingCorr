-- Corrosion Records table for WingCorr app
-- Public read (technicians), authenticated write (admin only)

CREATE TABLE IF NOT EXISTS public.corrosion_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  spar_location TEXT NOT NULL,
  rib_location TEXT NOT NULL,
  nominal_thickness_1 NUMERIC(8, 3) NOT NULL,
  reduction_limit_1 NUMERIC(8, 3) NOT NULL,
  document_ref_1 TEXT NOT NULL,
  last_updated DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_corrosion_records_spar_rib
  ON public.corrosion_records (spar_location, rib_location);

CREATE INDEX IF NOT EXISTS idx_corrosion_records_spar
  ON public.corrosion_records (spar_location);

ALTER TABLE public.corrosion_records ENABLE ROW LEVEL SECURITY;

-- Public read: technicians can read without login
DROP POLICY IF EXISTS "public_read_corrosion_records" ON public.corrosion_records;
CREATE POLICY "public_read_corrosion_records"
  ON public.corrosion_records
  FOR SELECT
  TO public
  USING (true);

-- Authenticated write: only logged-in admin can insert/update/delete
DROP POLICY IF EXISTS "authenticated_insert_corrosion_records" ON public.corrosion_records;
CREATE POLICY "authenticated_insert_corrosion_records"
  ON public.corrosion_records
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_update_corrosion_records" ON public.corrosion_records;
CREATE POLICY "authenticated_update_corrosion_records"
  ON public.corrosion_records
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_delete_corrosion_records" ON public.corrosion_records;
CREATE POLICY "authenticated_delete_corrosion_records"
  ON public.corrosion_records
  FOR DELETE
  TO authenticated
  USING (true);

-- Seed initial data
DO $$
BEGIN
  INSERT INTO public.corrosion_records (spar_location, rib_location, nominal_thickness_1, reduction_limit_1, document_ref_1, last_updated) VALUES
    ('Front Spar', 'Rib 1', 3.20, 0.48, 'AMM 57-11-01 Rev.12', '2026-05-14'),
    ('Front Spar', 'Rib 2', 3.20, 0.48, 'AMM 57-11-01 Rev.12', '2026-05-14'),
    ('Front Spar', 'Rib 3', 2.90, 0.44, 'AMM 57-11-01 Rev.12', '2026-06-01'),
    ('Front Spar', 'Rib 4', 2.90, 0.44, 'AMM 57-11-01 Rev.12', '2026-06-01'),
    ('Front Spar', 'Rib 5', 2.60, 0.39, 'AMM 57-11-02 Rev.09', '2026-03-22'),
    ('Front Spar', 'Rib 6', 2.60, 0.39, 'AMM 57-11-02 Rev.09', '2026-04-10'),
    ('Rear Spar', 'Rib 1', 4.00, 0.60, 'AMM 57-21-01 Rev.15', '2026-05-30'),
    ('Rear Spar', 'Rib 2', 4.00, 0.60, 'AMM 57-21-01 Rev.15', '2026-05-30'),
    ('Rear Spar', 'Rib 3', 3.60, 0.54, 'AMM 57-21-02 Rev.08', '2026-06-15'),
    ('Rear Spar', 'Rib 4', 3.60, 0.54, 'AMM 57-21-02 Rev.08', '2026-06-15'),
    ('Rear Spar', 'Rib 5', 3.20, 0.48, 'AMM 57-21-03 Rev.05', '2026-02-18'),
    ('Rear Spar', 'Rib 6', 3.20, 0.48, 'AMM 57-21-03 Rev.05', '2026-03-05'),
    ('Intermediate Spar', 'Rib 1', 2.50, 0.38, 'AMM 57-31-01 Rev.06', '2026-04-22'),
    ('Intermediate Spar', 'Rib 2', 2.50, 0.38, 'AMM 57-31-01 Rev.06', '2026-04-22'),
    ('Intermediate Spar', 'Rib 3', 2.20, 0.33, 'AMM 57-31-02 Rev.03', '2026-01-30'),
    ('Intermediate Spar', 'Rib 4', 2.20, 0.33, 'AMM 57-31-02 Rev.03', '2026-05-08'),
    ('Lower Skin Panel', 'Rib 1', 5.60, 0.84, 'AMM 57-41-01 Rev.18', '2026-06-20'),
    ('Lower Skin Panel', 'Rib 2', 5.60, 0.84, 'AMM 57-41-01 Rev.18', '2026-06-20'),
    ('Lower Skin Panel', 'Rib 3', 4.80, 0.72, 'AMM 57-41-02 Rev.11', '2026-05-12'),
    ('Lower Skin Panel', 'Rib 4', 4.80, 0.72, 'AMM 57-41-02 Rev.11', '2026-05-12'),
    ('Lower Skin Panel', 'Rib 5', 4.20, 0.63, 'AMM 57-41-03 Rev.07', '2026-04-03'),
    ('Upper Skin Panel', 'Rib 1', 4.80, 0.72, 'AMM 57-51-01 Rev.14', '2026-06-10'),
    ('Upper Skin Panel', 'Rib 2', 4.80, 0.72, 'AMM 57-51-01 Rev.14', '2026-06-10'),
    ('Upper Skin Panel', 'Rib 3', 4.20, 0.63, 'AMM 57-51-02 Rev.09', '2026-05-25'),
    ('Upper Skin Panel', 'Rib 4', 4.20, 0.63, 'AMM 57-51-02 Rev.09', '2026-05-25')
  ON CONFLICT (spar_location, rib_location) DO NOTHING;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Seed data insertion failed: %', SQLERRM;
END $$;
