-- Zone images and hotspots for WingCorr visual reference
-- Each zone has one image stored in Supabase Storage (drawings bucket)
-- Hotspots are stored per zone with position (% x/y) and thickness data

CREATE TABLE IF NOT EXISTS public.zone_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_key TEXT NOT NULL UNIQUE,
  zone_label TEXT NOT NULL,
  zone_group TEXT NOT NULL,
  rib_from TEXT,
  rib_to TEXT,
  storage_path TEXT,
  display_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS public.zone_hotspots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_key TEXT NOT NULL REFERENCES public.zone_images(zone_key) ON DELETE CASCADE,
  label TEXT NOT NULL,
  x_pct NUMERIC(5,2) NOT NULL,
  y_pct NUMERIC(5,2) NOT NULL,
  stringer TEXT,
  rib TEXT,
  nominal_thickness NUMERIC(6,3) NOT NULL,
  reduction_limit NUMERIC(6,3) NOT NULL,
  note TEXT,
  display_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_zone_hotspots_zone_key ON public.zone_hotspots(zone_key);
CREATE INDEX IF NOT EXISTS idx_zone_images_display_order ON public.zone_images(display_order);

ALTER TABLE public.zone_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.zone_hotspots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_zone_images" ON public.zone_images;
CREATE POLICY "public_read_zone_images" ON public.zone_images
  FOR SELECT TO public USING (true);

DROP POLICY IF EXISTS "public_read_zone_hotspots" ON public.zone_hotspots;
CREATE POLICY "public_read_zone_hotspots" ON public.zone_hotspots
  FOR SELECT TO public USING (true);

-- Seed the 7 zones
INSERT INTO public.zone_images (zone_key, zone_label, zone_group, rib_from, rib_to, display_order)
VALUES
  ('fus-area-1', 'Front Upper Skin — Area 1', 'Front Upper Skin', 'RIB 1', 'RIB 10', 1),
  ('fus-area-2', 'Front Upper Skin — Area 2', 'Front Upper Skin', 'RIB 10', 'RIB 19', 2),
  ('fus-area-3', 'Front Upper Skin — Area 3', 'Front Upper Skin', 'RIB 19', 'RIB 28', 3),
  ('rus-area-1', 'Rear Upper Skin — Area 1',  'Rear Upper Skin',  'RIB 1', 'RIB 10', 4),
  ('rus-area-2', 'Rear Upper Skin — Area 2',  'Rear Upper Skin',  'RIB 10', 'RIB 19', 5),
  ('rus-area-3', 'Rear Upper Skin — Area 3',  'Rear Upper Skin',  'RIB 19', 'RIB 28', 6),
  ('fte-skin',   'FTE Skin',                  'FTE Skin',         'RIB 1', 'RIB 28', 7)
ON CONFLICT (zone_key) DO NOTHING;

-- Seed hotspots for Front Upper Skin Area 1 (from drawing 190-33051-009)
INSERT INTO public.zone_hotspots (zone_key, label, x_pct, y_pct, stringer, rib, nominal_thickness, reduction_limit, note, display_order)
VALUES
  ('fus-area-1', 'STGR 5 / RIB 7',  28, 42, 'STGR 5', 'RIB 7',  8.0,  6.4,  'Highest nominal thickness zone — root bay thickening', 1),
  ('fus-area-1', 'STGR 6 / RIB 7',  33, 52, 'STGR 6', 'RIB 7',  7.5,  6.0,  'Adjacent to STGR 5 — verify both zones during inspection', 2),
  ('fus-area-1', 'STGR 1 / RIB 1',  10, 22, 'STGR 1', 'RIB 1',  7.0,  5.6,  'Root station — tapers significantly outboard', 3),
  ('fus-area-1', 'STGR 8 / RIB 7',  28, 72, 'STGR 8', 'RIB 7',  6.5,  5.2,  'Aft stringer — tapers to 2.2 mm at RIB 28', 4)
ON CONFLICT (id) DO NOTHING;

-- Seed hotspots for Front Upper Skin Area 2
INSERT INTO public.zone_hotspots (zone_key, label, x_pct, y_pct, stringer, rib, nominal_thickness, reduction_limit, note, display_order)
VALUES
  ('fus-area-2', 'STGR 3 / RIB 13', 52, 35, 'STGR 3', 'RIB 13', 5.2, 4.16, 'Local thickening at mid-span splice region', 1),
  ('fus-area-2', 'STGR 4 / RIB 15', 60, 45, 'STGR 4', 'RIB 15', 5.5, 4.4,  'Notable local thickening — check for corrosion at splice step', 2)
ON CONFLICT (id) DO NOTHING;
