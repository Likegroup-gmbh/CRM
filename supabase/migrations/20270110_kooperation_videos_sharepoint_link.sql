-- Von Hand hinterlegter SharePoint-Link je Kooperationsvideo (Kooperationstabelle, Content-Zelle).
-- Mitarbeiter laden selbst nach SharePoint hoch; der Link wird serverseitig (ablage-fremdlink) aufgeloest
-- und als drive_id/item_id gespeichert, damit Kunden-Leselink, Übersicht und ZIP darauf arbeiten koennen.
--
-- Nur der Server (service_role) darf die Spalten schreiben: aus item_id entsteht ein anonymer Leselink,
-- eine frei setzbare item_id waere ein Weg an beliebige Dateien des Tenants.

BEGIN;

ALTER TABLE public.kooperation_videos
  ADD COLUMN IF NOT EXISTS sharepoint_link text,
  ADD COLUMN IF NOT EXISTS sharepoint_drive_id text,
  ADD COLUMN IF NOT EXISTS sharepoint_item_id text;

COMMENT ON COLUMN public.kooperation_videos.sharepoint_link IS 'Von Hand hinterlegter SharePoint-Link (Datei oder Ordner), gesetzt ueber ablage-fremdlink';
COMMENT ON COLUMN public.kooperation_videos.sharepoint_drive_id IS 'Aufgeloeste Bibliothek des sharepoint_link';
COMMENT ON COLUMN public.kooperation_videos.sharepoint_item_id IS 'Aufgeloestes driveItem des sharepoint_link';

CREATE OR REPLACE FUNCTION public.kooperation_videos_sharepoint_schutz()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.sharepoint_link := NULL;
    NEW.sharepoint_drive_id := NULL;
    NEW.sharepoint_item_id := NULL;
  ELSE
    NEW.sharepoint_link := OLD.sharepoint_link;
    NEW.sharepoint_drive_id := OLD.sharepoint_drive_id;
    NEW.sharepoint_item_id := OLD.sharepoint_item_id;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS kooperation_videos_sharepoint_schutz ON public.kooperation_videos;
CREATE TRIGGER kooperation_videos_sharepoint_schutz
  BEFORE INSERT OR UPDATE ON public.kooperation_videos
  FOR EACH ROW EXECUTE FUNCTION public.kooperation_videos_sharepoint_schutz();

COMMIT;
