-- Migration: Add revision column to aircraft_parts
-- Timestamp: 20260917031100

ALTER TABLE public.aircraft_parts
ADD COLUMN IF NOT EXISTS revision TEXT;
