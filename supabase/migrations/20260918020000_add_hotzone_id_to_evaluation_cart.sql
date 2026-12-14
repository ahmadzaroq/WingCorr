-- Link each cart entry to the specific hotzone it was created from.
-- Nullable so entries saved before this change keep working (location/label fallback).
ALTER TABLE public.evaluation_cart
  ADD COLUMN IF NOT EXISTS hotzone_id UUID;

CREATE INDEX IF NOT EXISTS idx_evaluation_cart_hotzone_id
  ON public.evaluation_cart(hotzone_id);
