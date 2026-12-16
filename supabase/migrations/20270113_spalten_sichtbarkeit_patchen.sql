-- Spalten-Sichtbarkeit als Patch statt als ganzes Array (ADR 0098).
-- 1. spalten_sichtbarkeit_patchen: entfernt und ergänzt einzelne Einträge in einem UPDATE.
--    Zwei Mitarbeiter, die gleichzeitig Spalten umschalten, überschreiben sich nicht mehr.
-- 2. Masterliste: gespeicherte Listen waren bisher das komplette Set der ausgeblendeten Spalten.
--    Ab jetzt gilt "Eintrag schlägt Standard", die standardmäßig ausgeblendeten Spalten, die in
--    einer gespeicherten Liste sichtbar waren, bekommen deshalb ein ausdrückliches show:.
--
-- Rückwärtskompatibel: alter Code liest show:-Einträge bei sichtbaren Spalten nicht und schreibt
-- weiter das ganze Array. Der Client fällt ohne die Funktion auf Lesen-Ändern-Schreiben zurück.
--
-- ROLLBACK:
--   DROP FUNCTION IF EXISTS public.spalten_sichtbarkeit_patchen(text, uuid, text[], text[]);
--   (die show:-Einträge der Masterliste sind für alten Code folgenlos und bleiben stehen)

BEGIN;

-- ─── 1. Patch-Funktion ─────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.spalten_sichtbarkeit_patchen(
  p_tabelle text,
  p_id uuid,
  p_entfernen text[],
  p_hinzufuegen text[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_spalte text;
  v_liste jsonb;
BEGIN
  v_spalte := CASE p_tabelle
    WHEN 'kampagne' THEN 'video_table_hidden_columns'
    WHEN 'strategie' THEN 'hidden_columns'
    WHEN 'creator_auswahl' THEN 'hidden_columns'
    WHEN 'creator_list' THEN 'hidden_columns'
  END;
  IF v_spalte IS NULL THEN
    RAISE EXCEPTION 'Tabelle % hat keine Spalten-Sichtbarkeit', p_tabelle USING ERRCODE = '22023';
  END IF;

  -- Ein Statement: die Zeilensperre des UPDATE serialisiert gleichzeitige Patches.
  -- Kein Array (NULL, Objekt) gilt als leere Liste. Reihenfolge bleibt erhalten.
  EXECUTE format(
    $f$UPDATE public.%1$I t
       SET %2$I = COALESCE((
         SELECT jsonb_agg(e.wert ORDER BY e.ord)
         FROM jsonb_array_elements(
           CASE WHEN jsonb_typeof(t.%2$I) = 'array' THEN t.%2$I ELSE '[]'::jsonb END
         ) WITH ORDINALITY AS e(wert, ord)
         WHERE jsonb_typeof(e.wert) <> 'string' OR NOT ((e.wert #>> '{}') = ANY($2 || $3))
       ), '[]'::jsonb) || to_jsonb($3)
       WHERE t.id = $1
       RETURNING t.%2$I$f$,
    p_tabelle, v_spalte
  )
  INTO v_liste
  USING p_id, COALESCE(p_entfernen, ARRAY[]::text[]), COALESCE(p_hinzufuegen, ARRAY[]::text[]);

  -- Keine Zeile: gibt es nicht oder RLS erlaubt kein UPDATE
  IF v_liste IS NULL THEN
    RAISE EXCEPTION 'Spalten-Sichtbarkeit konnte nicht gespeichert werden' USING ERRCODE = '42501';
  END IF;

  RETURN v_liste;
END;
$$;

COMMENT ON FUNCTION public.spalten_sichtbarkeit_patchen(text, uuid, text[], text[]) IS
  'Spalten-Sichtbarkeit (ADR 0098): entfernt p_entfernen und hängt p_hinzufuegen an, atomar. Invoker, RLS der Tabelle gilt.';

-- anon: Gäste laufen mit role anon. Invoker + RLS: nicht mehr Rechte als der direkte PATCH.
REVOKE ALL ON FUNCTION public.spalten_sichtbarkeit_patchen(text, uuid, text[], text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.spalten_sichtbarkeit_patchen(text, uuid, text[], text[]) TO anon, authenticated;

-- ─── 2. Masterliste: sichtbare Standard-Ausgeblendete festschreiben ─

UPDATE public.creator_list cl
SET hidden_columns = cl.hidden_columns || (
  SELECT jsonb_agg('show:' || k)
  FROM unnest(ARRAY['ml-col-art', 'ml-col-sprachen', 'ml-col-mail', 'ml-col-telefon']) AS k
  WHERE NOT cl.hidden_columns ? k AND NOT cl.hidden_columns ? ('show:' || k)
)
WHERE jsonb_typeof(cl.hidden_columns) = 'array'
  AND EXISTS (
    SELECT 1
    FROM unnest(ARRAY['ml-col-art', 'ml-col-sprachen', 'ml-col-mail', 'ml-col-telefon']) AS k
    WHERE NOT cl.hidden_columns ? k AND NOT cl.hidden_columns ? ('show:' || k)
  );

COMMIT;
