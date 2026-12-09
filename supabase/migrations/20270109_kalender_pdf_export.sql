-- Kalender-PDF aus dem Kalender (Kampagnenseite und Videos-Tab), fuer Team und Kunden.
-- Jobs anlegen und die eigenen PDFs lesen darf jeder angemeldete Nutzer; welche Vorlage
-- er drucken darf, prueft report-pdf-background (Report-PDF weiter nur Admins, ADR 0080).

BEGIN;

DROP POLICY IF EXISTS report_pdf_jobs_insert ON report_pdf_jobs;
CREATE POLICY report_pdf_jobs_insert ON report_pdf_jobs
  FOR INSERT TO authenticated
  WITH CHECK (created_by = (SELECT auth.uid()));

DROP POLICY IF EXISTS "report_pdfs_select_eigene_vorlagen" ON storage.objects;
CREATE POLICY "report_pdfs_select_eigene_vorlagen" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'report-pdfs'
    AND (storage.foldername(name))[1] = 'vorlagen'
    AND (storage.foldername(name))[2] = (SELECT auth.uid())::text
  );

COMMIT;
