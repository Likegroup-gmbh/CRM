-- Rechnungssperre im Trigger (Glossar „Creator-Rechnung“, PRD Creator-Dashboard 3.7)
-- Erst mit dem Release des Creator-Dashboards anwenden: ab dann braucht jede Rechnung außer
-- Contracting einen unterschriebenen Vertrag, freigeschaltete Kooperationen zusätzlich eine Anlieferung.
-- Der Sperrgrund kommt aus rechnung_sperren (20270128).

BEGIN;

CREATE OR REPLACE FUNCTION public.enforce_rechnung_vertrag_exists()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  v_koop record;
  v_sperre text;
BEGIN
  IF NEW.rechnungstyp = 'contracting' THEN
    RETURN NEW;
  END IF;

  IF NEW.kooperation_id IS NULL THEN
    RAISE EXCEPTION USING message = 'RECHNUNG_VERTRAG_REQUIRED: Kooperation ist Pflicht fuer die Rechnungserstellung.';
  END IF;

  SELECT k.id, k.creator_id, k.kampagne_id INTO v_koop
  FROM public.kooperationen k
  WHERE k.id = NEW.kooperation_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING message = 'RECHNUNG_VERTRAG_REQUIRED: Zugehoerige Kooperation wurde nicht gefunden.';
  END IF;

  IF v_koop.creator_id IS NULL OR v_koop.kampagne_id IS NULL THEN
    RAISE EXCEPTION USING message = 'RECHNUNG_VERTRAG_REQUIRED: Kooperation ist unvollstaendig (Creator oder Kampagne fehlt).';
  END IF;

  SELECT s.sperre INTO v_sperre FROM public.rechnung_sperren(ARRAY[NEW.kooperation_id]) s;

  IF v_sperre = 'vertrag' THEN
    RAISE EXCEPTION USING message = 'RECHNUNG_VERTRAG_REQUIRED: Vor der Rechnung muss der Vertrag unterschrieben sein.';
  END IF;

  IF v_sperre = 'anlieferung' THEN
    RAISE EXCEPTION USING message = 'RECHNUNG_ANLIEFERUNG_REQUIRED: Vor der Rechnung muss zur Kooperation ein Video oder Rohmaterial hochgeladen sein.';
  END IF;

  RETURN NEW;
END;
$function$;

COMMIT;
