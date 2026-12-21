-- Creator-Dashboard: Vertrag unterschrieben hochladen und prüfen (PRD Creator-Dashboard 3.2)
-- Der Creator lädt das unterschriebene PDF im Dashboard hoch. Es liegt als eigener
-- Dateisatz "eingereicht" am Vertrag, nicht im Dateisatz "unterschrieben": alles, was
-- heute an einer unterschriebenen Datei hängt (Status, Kooperations-Häkchen, Rechnungen),
-- greift erst, wenn das Team die Unterschrift bestätigt.
--   Eingereicht       → Status zur_pruefung
--   Bestätigen (CRM)  → Dateisatz wandert nach "unterschrieben", Status unterschrieben
--   Zurückweisen (CRM) → Datei in den Papierkorb, Grund steht am Vertrag, Status gesendet

BEGIN;

ALTER TABLE public.vertraege
  ADD COLUMN IF NOT EXISTS eingereicht_ablage text NOT NULL DEFAULT 'dropbox',
  ADD COLUMN IF NOT EXISTS eingereicht_drive_id text,
  ADD COLUMN IF NOT EXISTS eingereicht_item_id text,
  ADD COLUMN IF NOT EXISTS eingereicht_url text,
  ADD COLUMN IF NOT EXISTS eingereicht_path text,
  ADD COLUMN IF NOT EXISTS eingereicht_am timestamptz,
  ADD COLUMN IF NOT EXISTS eingereicht_von text,
  ADD COLUMN IF NOT EXISTS zurueckgewiesen_am timestamptz,
  ADD COLUMN IF NOT EXISTS zurueckgewiesen_von uuid REFERENCES public.benutzer(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS zurueckgewiesen_grund text,
  ADD COLUMN IF NOT EXISTS bestaetigt_am timestamptz,
  ADD COLUMN IF NOT EXISTS bestaetigt_von uuid REFERENCES public.benutzer(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.vertraege.eingereicht_url IS
  'Vom Creator im Dashboard hochgeladenes PDF, wartet auf die Prüfung. Zählt nicht als unterschrieben.';
COMMENT ON COLUMN public.vertraege.eingereicht_von IS 'Name, der beim Öffnen des Dashboards genannt wurde.';
COMMENT ON COLUMN public.vertraege.zurueckgewiesen_grund IS 'Grund der letzten Zurückweisung, sieht der Creator im Dashboard.';

ALTER TABLE public.vertraege DROP CONSTRAINT IF EXISTS vertraege_eingereicht_ablage_check;
ALTER TABLE public.vertraege ADD CONSTRAINT vertraege_eingereicht_ablage_check CHECK (
  eingereicht_ablage IN ('dropbox', 'sharepoint')
  AND (eingereicht_ablage = 'dropbox' OR (eingereicht_drive_id IS NOT NULL AND eingereicht_item_id IS NOT NULL))
);

ALTER TABLE public.vertraege DROP CONSTRAINT IF EXISTS vertraege_status_check;
ALTER TABLE public.vertraege ADD CONSTRAINT vertraege_status_check CHECK (status IN (
  'entwurf', 'erstellt', 'gesendet', 'zur_pruefung', 'unterschrieben', 'verzoegert', 'abgelehnt'
));

CREATE OR REPLACE FUNCTION public.sync_vertrag_status()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF coalesce(NEW.is_draft, false) THEN
    NEW.status := 'entwurf';
  ELSIF nullif(btrim(NEW.dropbox_file_url), '') IS NOT NULL
     OR nullif(btrim(NEW.unterschriebener_vertrag_url), '') IS NOT NULL THEN
    NEW.status := 'unterschrieben';
  ELSIF nullif(btrim(NEW.eingereicht_item_id), '') IS NOT NULL
     OR nullif(btrim(NEW.eingereicht_url), '') IS NOT NULL THEN
    NEW.status := 'zur_pruefung';
  ELSIF NEW.status IN ('gesendet', 'verzoegert', 'abgelehnt') THEN
    NULL;
  ELSIF NEW.status = 'zur_pruefung' THEN
    -- Eingereichte Datei ist weg (zurückgewiesen oder in der Ablage gelöscht): wieder beim Creator
    NEW.status := 'gesendet';
  ELSIF nullif(btrim(NEW.datei_url), '') IS NOT NULL THEN
    NEW.status := 'erstellt';
  ELSE
    NEW.status := 'entwurf';
  END IF;

  RETURN NEW;
END;
$function$;

-- Upload-Kontext der Ablage kennt den neuen Dokument-Typ
ALTER TABLE public.ablage_upload DROP CONSTRAINT IF EXISTS ablage_upload_typ_check;
ALTER TABLE public.ablage_upload ADD CONSTRAINT ablage_upload_typ_check CHECK (typ IN (
  'video', 'story', 'still', 'roh', 'spalte',
  'vertrag', 'vertrag_unterschrieben', 'vertrag_eingereicht', 'rechnung', 'beleg', 'auftragsdokument'
));

COMMIT;
