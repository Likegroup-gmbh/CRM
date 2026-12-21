-- Creator-Dashboard: Rechnung einreichen und prüfen (PRD Creator-Dashboard 3.7)
-- Der Creator lädt seine Rechnung als PDF hoch, Liky liest die Angaben, der Creator reicht ein.
--   Eingereicht        → Status "Zur Prüfung", Beträge nur in eingereicht_werte
--   Bestätigen (CRM)   → Beträge in die Spalten, gestellt_am = Rechnungsdatum, Status "Offen"
--   Zurückweisen (CRM) → Status "Zurückgewiesen" mit Grund; der Creator lädt in derselben Zeile neu hoch
-- Bis zum Bestätigen ist die Rechnung nicht gestellt (Glossar „Zur Prüfung“): keine Beträge in
-- den Spalten, kein gestellt_am. So zählt sie in keiner Summe und mindert keinen Restbetrag.
--
-- Rechnungssperre (Glossar „Creator-Rechnung“): Anlegen braucht einen unterschriebenen Vertrag.
-- Ist die Kooperation im Creator-Dashboard freigeschaltet, braucht es zusätzlich eine Anlieferung:
-- eine Datei an einem Video oder Rohmaterial (auch Raw Cut). Model-Verträge und Contracting sind
-- von der Anlieferung ausgenommen, Contracting auch vom Vertrag. Der Trigger, der die Sperre
-- erzwingt, kommt erst mit dem Release (20270131).

BEGIN;

ALTER TABLE public.rechnung
  ADD COLUMN IF NOT EXISTS eingereicht_am timestamptz,
  ADD COLUMN IF NOT EXISTS eingereicht_von text,
  ADD COLUMN IF NOT EXISTS eingereicht_werte jsonb,
  ADD COLUMN IF NOT EXISTS zurueckgewiesen_am timestamptz,
  ADD COLUMN IF NOT EXISTS zurueckgewiesen_von uuid REFERENCES public.benutzer(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS zurueckgewiesen_grund text,
  ADD COLUMN IF NOT EXISTS bestaetigt_am timestamptz,
  ADD COLUMN IF NOT EXISTS bestaetigt_von uuid REFERENCES public.benutzer(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.rechnung.eingereicht_am IS 'Zeitpunkt, an dem der Creator die Rechnung im Dashboard eingereicht hat. Null bei Rechnungen des Teams.';
COMMENT ON COLUMN public.rechnung.eingereicht_von IS 'Name, der beim Öffnen des Dashboards genannt wurde.';
COMMENT ON COLUMN public.rechnung.eingereicht_werte IS
  'Von Liky gelesene und vom Creator korrigierte Angaben samt Abgleich (Brand, PO, Vergütung) und Beträgen. Bis zum Bestätigen die einzige Quelle der Beträge.';
COMMENT ON COLUMN public.rechnung.zurueckgewiesen_grund IS 'Grund der letzten Zurückweisung, sieht der Creator im Dashboard.';

ALTER TABLE public.rechnung DROP CONSTRAINT IF EXISTS rechnung_status_check;
ALTER TABLE public.rechnung ADD CONSTRAINT rechnung_status_check CHECK (status IN (
  'Offen', 'Rückfrage', 'Bezahlt', 'An Qonto gesendet', 'Marc an Qonto gesendet',
  'Zur Prüfung', 'Zurückgewiesen'
));

-- Sperrgrund je Kooperation: 'vertrag', 'anlieferung' oder null (darf abgerechnet werden).
-- Eine Quelle für Trigger, Creator-Dashboard und CRM.
CREATE OR REPLACE FUNCTION public.rechnung_sperren(p_kooperation_ids uuid[])
RETURNS TABLE (kooperation_id uuid, sperre text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT
    k.id,
    CASE
      WHEN v.id IS NULL THEN 'vertrag'
      WHEN v.typ IS DISTINCT FROM 'Model'
        AND EXISTS (
          SELECT 1 FROM dashboard_kooperation dk
          WHERE dk.kooperation_id = k.id AND dk.gesperrt_am IS NULL
        )
        AND NOT EXISTS (
          SELECT 1 FROM kooperation_videos kv
          WHERE kv.kooperation_id = k.id
            AND (
              nullif(btrim(kv.asset_url), '') IS NOT NULL
              OR EXISTS (SELECT 1 FROM kooperation_video_asset a WHERE a.video_id = kv.id)
            )
        )
        AND NOT EXISTS (
          SELECT 1 FROM kooperation_rohmaterial_asset ra WHERE ra.kooperation_id = k.id
        )
      THEN 'anlieferung'
    END
  FROM kooperationen k
  LEFT JOIN LATERAL (
    SELECT vv.id, vv.typ
    FROM vertraege vv
    WHERE vv.status = 'unterschrieben'
      AND NOT coalesce(vv.is_draft, false)
      AND (
        vv.kooperation_id = k.id
        OR EXISTS (SELECT 1 FROM vertrag_kooperation vk WHERE vk.vertrag_id = vv.id AND vk.kooperation_id = k.id)
        OR (vv.creator_id = k.creator_id AND vv.kampagne_id = k.kampagne_id)
      )
    ORDER BY (
      vv.kooperation_id = k.id
      OR EXISTS (SELECT 1 FROM vertrag_kooperation vk WHERE vk.vertrag_id = vv.id AND vk.kooperation_id = k.id)
    ) DESC
    LIMIT 1
  ) v ON true
  WHERE k.id = ANY (p_kooperation_ids);
$function$;

REVOKE ALL ON FUNCTION public.rechnung_sperren(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rechnung_sperren(uuid[]) TO authenticated, service_role;

COMMIT;
