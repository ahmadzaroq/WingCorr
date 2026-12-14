-- Add label transform columns to level1_zone_polygons (matching wing_zone_polygons)
ALTER TABLE public.level1_zone_polygons
ADD COLUMN IF NOT EXISTS label_offset_x double precision DEFAULT 0,
ADD COLUMN IF NOT EXISTS label_offset_y double precision DEFAULT 0,
ADD COLUMN IF NOT EXISTS label_font_size double precision DEFAULT 2.8,
ADD COLUMN IF NOT EXISTS label_rotation double precision DEFAULT 0,
ADD COLUMN IF NOT EXISTS label_scale_x double precision DEFAULT 1,
ADD COLUMN IF NOT EXISTS label_scale_y double precision DEFAULT 1;
