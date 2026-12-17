-- Ampel des Ist-CPM je Kampagne (Auswertung, „Ampel anpassen“, ADR 0099).
--
-- Bisher standen die Grenzen der fünf Stufen fest im Client (20, 30, 50, 60 €). Das Team stellt
-- sie jetzt je Kampagne ein: vier Grenzen in Euro, aufsteigend, jede inklusive. NULL heißt
-- Standard. Kunden lesen die Spalte über kampagne_select_policy mit, damit Spalte und Kachel bei
-- ihnen dieselben Stufen zeigen. Schreiben darf nur das Team (Admin, Mitarbeiter), auch wenn eine
-- andere Rolle die Kampagne aktualisieren darf: dafür der Trigger.
--
-- Deploy: erst diese Migration, dann der Client. Ohne Spalte fällt der Client auf den Standard
-- zurück und „Speichern“ meldet einen Fehler, es bricht nichts.
--
-- ROLLBACK:
--   DROP TRIGGER IF EXISTS trg_kampagne_cpm_grenzen_nur_team ON public.kampagne;
--   DROP FUNCTION IF EXISTS public.trg_kampagne_cpm_grenzen_nur_team();
--   ALTER TABLE public.kampagne DROP COLUMN IF EXISTS cpm_grenzen;

BEGIN;

ALTER TABLE public.kampagne ADD COLUMN IF NOT EXISTS cpm_grenzen jsonb DEFAULT NULL;

ALTER TABLE public.kampagne DROP CONSTRAINT IF EXISTS kampagne_cpm_grenzen_form;
ALTER TABLE public.kampagne ADD CONSTRAINT kampagne_cpm_grenzen_form CHECK (
  cpm_grenzen IS NULL
  OR (jsonb_typeof(cpm_grenzen) = 'array' AND jsonb_array_length(cpm_grenzen) = 4)
);

COMMENT ON COLUMN public.kampagne.cpm_grenzen IS
  'Ampel des Ist-CPM: vier aufsteigende Grenzen in Euro (Top, Günstig, Üblich, Teuer, jeweils inklusive). NULL = Standard 20/30/50/60.';

CREATE OR REPLACE FUNCTION public.trg_kampagne_cpm_grenzen_nur_team()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN
  IF (SELECT auth.uid()) IS NOT NULL AND NOT (SELECT public.is_admin_or_mitarbeiter()) THEN
    RAISE EXCEPTION 'Nur das Team darf die Ampel einer Kampagne ändern' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_kampagne_cpm_grenzen_nur_team ON public.kampagne;
CREATE TRIGGER trg_kampagne_cpm_grenzen_nur_team
  BEFORE UPDATE OF cpm_grenzen
  ON public.kampagne
  FOR EACH ROW
  WHEN (OLD.cpm_grenzen IS DISTINCT FROM NEW.cpm_grenzen)
  EXECUTE FUNCTION public.trg_kampagne_cpm_grenzen_nur_team();

COMMIT;
