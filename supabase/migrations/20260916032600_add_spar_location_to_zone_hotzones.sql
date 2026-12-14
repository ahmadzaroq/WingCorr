-- Migration: Add spar_location column to zone_hotzones
-- Used for Reinforcement Plate hotzones where part lookup requires Side + Wing Section + Spar Location
-- Timestamp: 20260916032600

ALTER TABLE public.zone_hotzones
ADD COLUMN IF NOT EXISTS spar_location TEXT;
