-- Evaluation cart: persists hotspot evaluations per aircraft MSN
-- Acts as a shopping cart — technician accumulates entries, evaluates at the end

CREATE TABLE IF NOT EXISTS public.evaluation_cart (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  msn TEXT NOT NULL,
  tail_number TEXT NOT NULL,
  wing_side TEXT NOT NULL DEFAULT 'RH',
  corrosion_id TEXT NOT NULL,
  hotspot_label TEXT NOT NULL,
  zone_label TEXT,
  zone_key TEXT,
  wing_section TEXT,
  stringer TEXT,
  rib TEXT,
  nominal_thickness NUMERIC NOT NULL,
  reduction_limit NUMERIC NOT NULL,
  measured_thickness NUMERIC NOT NULL,
  note TEXT,
  within_limits BOOLEAN,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_evaluation_cart_msn ON public.evaluation_cart(msn);
CREATE INDEX IF NOT EXISTS idx_evaluation_cart_tail ON public.evaluation_cart(tail_number);

ALTER TABLE public.evaluation_cart ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "evaluation_cart_public_all" ON public.evaluation_cart;
CREATE POLICY "evaluation_cart_public_all"
  ON public.evaluation_cart
  FOR ALL
  TO public
  USING (true)
  WITH CHECK (true);
