-- Drawing annotations (lines, arrows, text) for Overview, Level 1 and Level 2 drawings.
-- Visible to everyone; writes allowed for authenticated users (admin mode is enforced in the app,
-- consistent with the other drawing tables).

CREATE TABLE IF NOT EXISTS public.drawing_annotations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  drawing_key TEXT NOT NULL,
  wing_side TEXT NOT NULL,
  kind TEXT NOT NULL,
  x1 DOUBLE PRECISION NOT NULL DEFAULT 0,
  y1 DOUBLE PRECISION NOT NULL DEFAULT 0,
  x2 DOUBLE PRECISION,
  y2 DOUBLE PRECISION,
  text_content TEXT,
  color TEXT NOT NULL DEFAULT '#ef4444',
  stroke_width DOUBLE PRECISION NOT NULL DEFAULT 0.4,
  font_size DOUBLE PRECISION NOT NULL DEFAULT 2.5,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_drawing_annotations_key_side
  ON public.drawing_annotations(drawing_key, wing_side);

ALTER TABLE public.drawing_annotations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "drawing_annotations_public_read" ON public.drawing_annotations;
CREATE POLICY "drawing_annotations_public_read"
  ON public.drawing_annotations
  FOR SELECT
  TO public
  USING (true);

DROP POLICY IF EXISTS "drawing_annotations_authenticated_read" ON public.drawing_annotations;
CREATE POLICY "drawing_annotations_authenticated_read"
  ON public.drawing_annotations
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "drawing_annotations_authenticated_insert" ON public.drawing_annotations;
CREATE POLICY "drawing_annotations_authenticated_insert"
  ON public.drawing_annotations
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "drawing_annotations_authenticated_update" ON public.drawing_annotations;
CREATE POLICY "drawing_annotations_authenticated_update"
  ON public.drawing_annotations
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "drawing_annotations_authenticated_delete" ON public.drawing_annotations;
CREATE POLICY "drawing_annotations_authenticated_delete"
  ON public.drawing_annotations
  FOR DELETE
  TO authenticated
  USING (true);
