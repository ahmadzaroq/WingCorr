-- Hotzone flag: admin marks areas that must always be raised to engineering.
-- Existing hotzones default to false (unticked).
ALTER TABLE public.zone_hotzones
  ADD COLUMN IF NOT EXISTS raise_to_engineering BOOLEAN NOT NULL DEFAULT false;

-- Snapshot of the flag on each cart entry at the time it was added.
-- Previously saved cart entries default to false (no badge).
ALTER TABLE public.evaluation_cart
  ADD COLUMN IF NOT EXISTS raise_to_engineering BOOLEAN NOT NULL DEFAULT false;
