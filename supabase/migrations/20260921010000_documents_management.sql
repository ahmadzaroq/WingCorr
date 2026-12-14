-- Documents management: document number (used as document reference) + latest revision only

CREATE TABLE IF NOT EXISTS public.documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_number TEXT NOT NULL,
  revision TEXT,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_documents_document_number_unique
  ON public.documents (document_number);

ALTER TABLE public.zone_hotzones
  ADD COLUMN IF NOT EXISTS document_id UUID REFERENCES public.documents(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_zone_hotzones_document_id
  ON public.zone_hotzones (document_id);

ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "documents_public_read" ON public.documents;
CREATE POLICY "documents_public_read"
  ON public.documents
  FOR SELECT
  TO public
  USING (true);

DROP POLICY IF EXISTS "documents_authenticated_insert" ON public.documents;
CREATE POLICY "documents_authenticated_insert"
  ON public.documents
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "documents_authenticated_update" ON public.documents;
CREATE POLICY "documents_authenticated_update"
  ON public.documents
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "documents_authenticated_delete" ON public.documents;
CREATE POLICY "documents_authenticated_delete"
  ON public.documents
  FOR DELETE
  TO authenticated
  USING (true);

-- Prefill from unique document references already typed into hotzones
INSERT INTO public.documents (document_number)
SELECT DISTINCT btrim(note)
FROM public.zone_hotzones
WHERE note IS NOT NULL AND btrim(note) <> ''
ON CONFLICT (document_number) DO NOTHING;

-- Link existing hotzones to their document
UPDATE public.zone_hotzones zh
SET document_id = d.id
FROM public.documents d
WHERE zh.note IS NOT NULL
  AND btrim(zh.note) = d.document_number
  AND zh.document_id IS NULL;
