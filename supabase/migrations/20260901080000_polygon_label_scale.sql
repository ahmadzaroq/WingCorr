-- Migration: add label scale columns to wing_zone_polygons
-- Allows admin to stretch or shrink the label text horizontally and vertically.

ALTER TABLE public.wing_zone_polygons
  ADD COLUMN IF NOT EXISTS label_scale_x FLOAT DEFAULT 1,
  ADD COLUMN IF NOT EXISTS label_scale_y FLOAT DEFAULT 1;
