-- Add zone column to corrosion_records for Forward/Aft Reinforcement Plate support
-- Each Reinforcement Plate now has two rows: one for Forward zone, one for Aft zone

-- Step 1: Add zone column (nullable so existing non-RP records are unaffected)
ALTER TABLE public.corrosion_records
ADD COLUMN IF NOT EXISTS zone TEXT DEFAULT NULL;

-- Step 2: Drop old unique index on (spar_location, rib_location) — no longer valid
DROP INDEX IF EXISTS idx_corrosion_records_spar_rib;

-- Step 3: Create new unique index that includes wing_section and zone
CREATE UNIQUE INDEX IF NOT EXISTS idx_corrosion_records_unique_location
  ON public.corrosion_records (wing_section, spar_location, rib_location, zone)
  WHERE zone IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_corrosion_records_unique_location_no_zone
  ON public.corrosion_records (wing_section, spar_location, rib_location)
  WHERE zone IS NULL;

-- Step 4: Seed Forward and Aft rows for all 15 Reinforcement Plates
-- These are placeholder values — admin should update with actual AMM data
DO $$
BEGIN
  -- Plate 1
  INSERT INTO public.corrosion_records (wing_section, spar_location, rib_location, nominal_thickness_1, reduction_limit_1, document_ref_1, zone, last_updated)
  VALUES
    ('Reinforcement Plate', 'Plate 1', '', 2.50, 0.38, 'AMM 57-61-01 Rev.01', 'Forward', '2026-08-31'),
    ('Reinforcement Plate', 'Plate 1', '', 2.80, 0.42, 'AMM 57-61-01 Rev.01', 'Aft', '2026-08-31')
  ON CONFLICT DO NOTHING;

  -- Plate 2
  INSERT INTO public.corrosion_records (wing_section, spar_location, rib_location, nominal_thickness_1, reduction_limit_1, document_ref_1, zone, last_updated)
  VALUES
    ('Reinforcement Plate', 'Plate 2', '', 2.50, 0.38, 'AMM 57-61-01 Rev.01', 'Forward', '2026-08-31'),
    ('Reinforcement Plate', 'Plate 2', '', 2.80, 0.42, 'AMM 57-61-01 Rev.01', 'Aft', '2026-08-31')
  ON CONFLICT DO NOTHING;

  -- Plate 3
  INSERT INTO public.corrosion_records (wing_section, spar_location, rib_location, nominal_thickness_1, reduction_limit_1, document_ref_1, zone, last_updated)
  VALUES
    ('Reinforcement Plate', 'Plate 3', '', 2.50, 0.38, 'AMM 57-61-01 Rev.01', 'Forward', '2026-08-31'),
    ('Reinforcement Plate', 'Plate 3', '', 2.80, 0.42, 'AMM 57-61-01 Rev.01', 'Aft', '2026-08-31')
  ON CONFLICT DO NOTHING;

  -- Plate 4
  INSERT INTO public.corrosion_records (wing_section, spar_location, rib_location, nominal_thickness_1, reduction_limit_1, document_ref_1, zone, last_updated)
  VALUES
    ('Reinforcement Plate', 'Plate 4', '', 2.50, 0.38, 'AMM 57-61-01 Rev.01', 'Forward', '2026-08-31'),
    ('Reinforcement Plate', 'Plate 4', '', 2.80, 0.42, 'AMM 57-61-01 Rev.01', 'Aft', '2026-08-31')
  ON CONFLICT DO NOTHING;

  -- Plate 5
  INSERT INTO public.corrosion_records (wing_section, spar_location, rib_location, nominal_thickness_1, reduction_limit_1, document_ref_1, zone, last_updated)
  VALUES
    ('Reinforcement Plate', 'Plate 5', '', 2.50, 0.38, 'AMM 57-61-01 Rev.01', 'Forward', '2026-08-31'),
    ('Reinforcement Plate', 'Plate 5', '', 2.80, 0.42, 'AMM 57-61-01 Rev.01', 'Aft', '2026-08-31')
  ON CONFLICT DO NOTHING;

  -- Plate 6
  INSERT INTO public.corrosion_records (wing_section, spar_location, rib_location, nominal_thickness_1, reduction_limit_1, document_ref_1, zone, last_updated)
  VALUES
    ('Reinforcement Plate', 'Plate 6', '', 2.50, 0.38, 'AMM 57-61-01 Rev.01', 'Forward', '2026-08-31'),
    ('Reinforcement Plate', 'Plate 6', '', 2.80, 0.42, 'AMM 57-61-01 Rev.01', 'Aft', '2026-08-31')
  ON CONFLICT DO NOTHING;

  -- Plate 7
  INSERT INTO public.corrosion_records (wing_section, spar_location, rib_location, nominal_thickness_1, reduction_limit_1, document_ref_1, zone, last_updated)
  VALUES
    ('Reinforcement Plate', 'Plate 7', '', 2.50, 0.38, 'AMM 57-61-01 Rev.01', 'Forward', '2026-08-31'),
    ('Reinforcement Plate', 'Plate 7', '', 2.80, 0.42, 'AMM 57-61-01 Rev.01', 'Aft', '2026-08-31')
  ON CONFLICT DO NOTHING;

  -- Plate 8
  INSERT INTO public.corrosion_records (wing_section, spar_location, rib_location, nominal_thickness_1, reduction_limit_1, document_ref_1, zone, last_updated)
  VALUES
    ('Reinforcement Plate', 'Plate 8', '', 2.50, 0.38, 'AMM 57-61-01 Rev.01', 'Forward', '2026-08-31'),
    ('Reinforcement Plate', 'Plate 8', '', 2.80, 0.42, 'AMM 57-61-01 Rev.01', 'Aft', '2026-08-31')
  ON CONFLICT DO NOTHING;

  -- Plate 9
  INSERT INTO public.corrosion_records (wing_section, spar_location, rib_location, nominal_thickness_1, reduction_limit_1, document_ref_1, zone, last_updated)
  VALUES
    ('Reinforcement Plate', 'Plate 9', '', 2.50, 0.38, 'AMM 57-61-01 Rev.01', 'Forward', '2026-08-31'),
    ('Reinforcement Plate', 'Plate 9', '', 2.80, 0.42, 'AMM 57-61-01 Rev.01', 'Aft', '2026-08-31')
  ON CONFLICT DO NOTHING;

  -- Plate 10
  INSERT INTO public.corrosion_records (wing_section, spar_location, rib_location, nominal_thickness_1, reduction_limit_1, document_ref_1, zone, last_updated)
  VALUES
    ('Reinforcement Plate', 'Plate 10', '', 2.50, 0.38, 'AMM 57-61-01 Rev.01', 'Forward', '2026-08-31'),
    ('Reinforcement Plate', 'Plate 10', '', 2.80, 0.42, 'AMM 57-61-01 Rev.01', 'Aft', '2026-08-31')
  ON CONFLICT DO NOTHING;

  -- Plate 11
  INSERT INTO public.corrosion_records (wing_section, spar_location, rib_location, nominal_thickness_1, reduction_limit_1, document_ref_1, zone, last_updated)
  VALUES
    ('Reinforcement Plate', 'Plate 11', '', 2.50, 0.38, 'AMM 57-61-01 Rev.01', 'Forward', '2026-08-31'),
    ('Reinforcement Plate', 'Plate 11', '', 2.80, 0.42, 'AMM 57-61-01 Rev.01', 'Aft', '2026-08-31')
  ON CONFLICT DO NOTHING;

  -- Plate 12
  INSERT INTO public.corrosion_records (wing_section, spar_location, rib_location, nominal_thickness_1, reduction_limit_1, document_ref_1, zone, last_updated)
  VALUES
    ('Reinforcement Plate', 'Plate 12', '', 2.50, 0.38, 'AMM 57-61-01 Rev.01', 'Forward', '2026-08-31'),
    ('Reinforcement Plate', 'Plate 12', '', 2.80, 0.42, 'AMM 57-61-01 Rev.01', 'Aft', '2026-08-31')
  ON CONFLICT DO NOTHING;

  -- Plate 13
  INSERT INTO public.corrosion_records (wing_section, spar_location, rib_location, nominal_thickness_1, reduction_limit_1, document_ref_1, zone, last_updated)
  VALUES
    ('Reinforcement Plate', 'Plate 13', '', 2.50, 0.38, 'AMM 57-61-01 Rev.01', 'Forward', '2026-08-31'),
    ('Reinforcement Plate', 'Plate 13', '', 2.80, 0.42, 'AMM 57-61-01 Rev.01', 'Aft', '2026-08-31')
  ON CONFLICT DO NOTHING;

  -- Plate 14
  INSERT INTO public.corrosion_records (wing_section, spar_location, rib_location, nominal_thickness_1, reduction_limit_1, document_ref_1, zone, last_updated)
  VALUES
    ('Reinforcement Plate', 'Plate 14', '', 2.50, 0.38, 'AMM 57-61-01 Rev.01', 'Forward', '2026-08-31'),
    ('Reinforcement Plate', 'Plate 14', '', 2.80, 0.42, 'AMM 57-61-01 Rev.01', 'Aft', '2026-08-31')
  ON CONFLICT DO NOTHING;

  -- Plate 15
  INSERT INTO public.corrosion_records (wing_section, spar_location, rib_location, nominal_thickness_1, reduction_limit_1, document_ref_1, zone, last_updated)
  VALUES
    ('Reinforcement Plate', 'Plate 15', '', 2.50, 0.38, 'AMM 57-61-01 Rev.01', 'Forward', '2026-08-31'),
    ('Reinforcement Plate', 'Plate 15', '', 2.80, 0.42, 'AMM 57-61-01 Rev.01', 'Aft', '2026-08-31')
  ON CONFLICT DO NOTHING;

EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Zone seed data insertion failed: %', SQLERRM;
END $$;
