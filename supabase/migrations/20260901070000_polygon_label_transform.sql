-- Migration: add label transform columns to wing_zone_polygons
-- Allows admin to reposition, resize, and rotate the label text within each polygon.

ALTER TABLE public.wing_zone_polygons
  ADD COLUMN IF NOT EXISTS label_offset_x FLOAT DEFAULT 0,
  ADD COLUMN IF NOT EXISTS label_offset_y FLOAT DEFAULT 0,
  ADD COLUMN IF NOT EXISTS label_font_size FLOAT DEFAULT 2.8,
  ADD COLUMN IF NOT EXISTS label_rotation FLOAT DEFAULT 0;
