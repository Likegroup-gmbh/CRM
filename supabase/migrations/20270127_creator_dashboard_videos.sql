-- Creator-Dashboard, Tab Videos (PRD Creator-Dashboard 3.5)
--
-- 1. Sichtung: Dateien, die der Creator im Dashboard hochlädt, liegen erst "in_sichtung" und sind nur
--    fürs Team sichtbar. "angenommen" gibt sie frei. Leer = vom Team hochgeladen (zählt als angenommen).
--    Zurückgeben löscht die Datei (SharePoint-Papierkorb), der Kommentar steht in der Rückmeldung.
-- 2. Rohmaterial je Content-Stück: video_id, Bezeichnung, Laufnummer, Originalname, Raw Cut,
--    "Bitte ersetzen" mit Grund.
-- 3. Rückmeldung an Creator: eigene Tabelle je Content-Stück (Rückmeldung, Zurück an Creator).
-- 4. Kunden und Gäste sehen keine Datei in Sichtung (restriktive Policy); is_current und
--    link_content zählen sie nicht mit.

BEGIN;

-- ─── 1. Sichtung ──────────────────────────────────────────────────────────────

ALTER TABLE public.kooperation_video_asset
  ADD COLUMN IF NOT EXISTS sichtung text CHECK (sichtung IN ('in_sichtung', 'angenommen')),
  ADD COLUMN IF NOT EXISTS angenommen_am timestamptz,
  ADD COLUMN IF NOT EXISTS angenommen_von uuid REFERENCES public.benutzer(id) ON DELETE SET NULL;
ALTER TABLE public.kooperation_story_asset
  ADD COLUMN IF NOT EXISTS sichtung text CHECK (sichtung IN ('in_sichtung', 'angenommen')),
  ADD COLUMN IF NOT EXISTS angenommen_am timestamptz,
  ADD COLUMN IF NOT EXISTS angenommen_von uuid REFERENCES public.benutzer(id) ON DELETE SET NULL;
ALTER TABLE public.kooperation_bilder_asset
  ADD COLUMN IF NOT EXISTS sichtung text CHECK (sichtung IN ('in_sichtung', 'angenommen')),
  ADD COLUMN IF NOT EXISTS angenommen_am timestamptz,
  ADD COLUMN IF NOT EXISTS angenommen_von uuid REFERENCES public.benutzer(id) ON DELETE SET NULL;
ALTER TABLE public.kooperation_rohmaterial_asset
  ADD COLUMN IF NOT EXISTS sichtung text CHECK (sichtung IN ('in_sichtung', 'angenommen')),
  ADD COLUMN IF NOT EXISTS angenommen_am timestamptz,
  ADD COLUMN IF NOT EXISTS angenommen_von uuid REFERENCES public.benutzer(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.kooperation_video_asset.sichtung IS
  'Creator-Dashboard: in_sichtung = nur Team sieht die Datei, angenommen = freigegeben. Leer = Team-Upload.';

CREATE INDEX IF NOT EXISTS idx_kooperation_video_asset_in_sichtung ON public.kooperation_video_asset (video_id) WHERE sichtung = 'in_sichtung';
CREATE INDEX IF NOT EXISTS idx_kooperation_story_asset_in_sichtung ON public.kooperation_story_asset (video_id) WHERE sichtung = 'in_sichtung';
CREATE INDEX IF NOT EXISTS idx_kooperation_bilder_asset_in_sichtung ON public.kooperation_bilder_asset (video_id) WHERE sichtung = 'in_sichtung';

-- Restriktiv: gilt zusätzlich zu allen Lese-Policies. Team (Admin, Mitarbeiter) sieht alles.
DROP POLICY IF EXISTS sichtung_nur_team ON public.kooperation_video_asset;
CREATE POLICY sichtung_nur_team ON public.kooperation_video_asset AS RESTRICTIVE FOR SELECT
  USING (sichtung IS DISTINCT FROM 'in_sichtung' OR (SELECT public.is_admin_or_mitarbeiter()));
DROP POLICY IF EXISTS sichtung_nur_team ON public.kooperation_story_asset;
CREATE POLICY sichtung_nur_team ON public.kooperation_story_asset AS RESTRICTIVE FOR SELECT
  USING (sichtung IS DISTINCT FROM 'in_sichtung' OR (SELECT public.is_admin_or_mitarbeiter()));
DROP POLICY IF EXISTS sichtung_nur_team ON public.kooperation_bilder_asset;
CREATE POLICY sichtung_nur_team ON public.kooperation_bilder_asset AS RESTRICTIVE FOR SELECT
  USING (sichtung IS DISTINCT FROM 'in_sichtung' OR (SELECT public.is_admin_or_mitarbeiter()));

-- ─── 2. Rohmaterial je Content-Stück ──────────────────────────────────────────

ALTER TABLE public.kooperation_rohmaterial_asset
  ADD COLUMN IF NOT EXISTS video_id uuid REFERENCES public.kooperation_videos(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS raw_cut boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS bezeichnung text,
  ADD COLUMN IF NOT EXISTS laufnummer integer,
  ADD COLUMN IF NOT EXISTS original_name text,
  ADD COLUMN IF NOT EXISTS ersetzen_grund text,
  ADD COLUMN IF NOT EXISTS ersetzen_markiert_am timestamptz,
  ADD COLUMN IF NOT EXISTS ersetzen_markiert_von uuid REFERENCES public.benutzer(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.kooperation_rohmaterial_asset.video_id IS 'Content-Stück der Datei, leer = Allgemein.';
COMMENT ON COLUMN public.kooperation_rohmaterial_asset.raw_cut IS 'Raw Cut des Content-Stücks (Lieferart Raw Cut).';
COMMENT ON COLUMN public.kooperation_rohmaterial_asset.original_name IS 'Name, unter dem der Creator die Datei hochgeladen hat.';
COMMENT ON COLUMN public.kooperation_rohmaterial_asset.ersetzen_grund IS 'Vom Team gesetzt: Creator soll die Datei ersetzen (Bitte ersetzen).';

CREATE INDEX IF NOT EXISTS idx_kooperation_rohmaterial_asset_video ON public.kooperation_rohmaterial_asset (video_id) WHERE video_id IS NOT NULL;

-- ─── 3. Rückmeldung an Creator ────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.kooperation_video_rueckmeldung (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id uuid NOT NULL REFERENCES public.kooperation_videos(id) ON DELETE CASCADE,
  art text NOT NULL CHECK (art IN ('rueckmeldung', 'zurueck')),
  text text NOT NULL CHECK (length(btrim(text)) > 0),
  ueberarbeitung boolean NOT NULL DEFAULT false,
  dateien jsonb NOT NULL DEFAULT '[]'::jsonb,
  autor_benutzer_id uuid REFERENCES public.benutzer(id) ON DELETE SET NULL,
  autor_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.kooperation_video_rueckmeldung IS
  'Creator-Dashboard: Rückmeldungen des Teams an den Creator je Content-Stück. art zurueck = Dateien aus der Sichtung zurückgegeben (dateien: Namen), ueberarbeitung = startet die nächste Feedbackschleife.';

CREATE INDEX IF NOT EXISTS idx_kooperation_video_rueckmeldung_video ON public.kooperation_video_rueckmeldung (video_id, created_at DESC);

ALTER TABLE public.kooperation_video_rueckmeldung ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rueckmeldung_team_select ON public.kooperation_video_rueckmeldung;
CREATE POLICY rueckmeldung_team_select ON public.kooperation_video_rueckmeldung FOR SELECT TO authenticated
  USING ((SELECT public.is_admin_or_mitarbeiter()));
DROP POLICY IF EXISTS rueckmeldung_team_insert ON public.kooperation_video_rueckmeldung;
CREATE POLICY rueckmeldung_team_insert ON public.kooperation_video_rueckmeldung FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_admin_or_mitarbeiter()));

-- ─── 4. is_current und link_content ohne Dateien in Sichtung ──────────────────

CREATE OR REPLACE FUNCTION public.kooperation_video_abgeleitet_sync(p_video_id uuid, p_link boolean DEFAULT true)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_top integer;
  v_link text;
BEGIN
  IF p_video_id IS NULL THEN
    RETURN;
  END IF;

  PERFORM 1 FROM public.kooperation_videos WHERE id = p_video_id FOR UPDATE;

  SELECT max(version_number) INTO v_top
  FROM public.kooperation_video_asset
  WHERE video_id = p_video_id AND NOT is_final AND sichtung IS DISTINCT FROM 'in_sichtung';

  UPDATE public.kooperation_video_asset
  SET is_current = coalesce(NOT is_final AND sichtung IS DISTINCT FROM 'in_sichtung' AND version_number = v_top, false)
  WHERE video_id = p_video_id
    AND is_current IS DISTINCT FROM coalesce(NOT is_final AND sichtung IS DISTINCT FROM 'in_sichtung' AND version_number = v_top, false);

  IF NOT p_link THEN
    RETURN;
  END IF;

  SELECT file_url INTO v_link
  FROM public.kooperation_video_asset
  WHERE video_id = p_video_id AND NOT is_final AND file_url IS NOT NULL AND sichtung IS DISTINCT FROM 'in_sichtung'
  ORDER BY version_number DESC, created_at DESC
  LIMIT 1;

  UPDATE public.kooperation_videos
  SET link_content = v_link
  WHERE id = p_video_id
    AND link_content IS DISTINCT FROM v_link;
END;
$$;

DROP TRIGGER IF EXISTS trg_kooperation_video_asset_abgeleitet ON public.kooperation_video_asset;
CREATE TRIGGER trg_kooperation_video_asset_abgeleitet
  AFTER INSERT OR DELETE OR UPDATE OF video_id, version_number, is_final, file_url, created_at, sichtung
  ON public.kooperation_video_asset
  FOR EACH ROW EXECUTE FUNCTION public.kooperation_video_asset_abgeleitet();

REVOKE EXECUTE ON FUNCTION public.kooperation_video_abgeleitet_sync(uuid, boolean) FROM PUBLIC, anon, authenticated;

-- Kundenfreigabe: aktuelle Feedbackschleife und freigebbare Dateien ohne Dateien in Sichtung
CREATE OR REPLACE FUNCTION public.freigeben_video_kunde(p_video_id uuid, p_finals jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_vorher boolean;
  v_top integer;
  v_user uuid;
  v_eintrag jsonb;
  v_kind text;
  v_source uuid;
  v_slot text;
  v_row jsonb;
  v_video jsonb := '[]'::jsonb;
  v_story jsonb := '[]'::jsonb;
  v_still jsonb := '[]'::jsonb;
BEGIN
  IF p_video_id IS NULL OR NOT private.video_freigabe_erlaubt(p_video_id) THEN
    RAISE EXCEPTION 'Keine Berechtigung, dieses Video freizugeben' USING ERRCODE = '42501';
  END IF;
  IF p_finals IS NULL OR jsonb_typeof(p_finals) <> 'array' OR jsonb_array_length(p_finals) = 0 THEN
    RAISE EXCEPTION 'Keine Dateien zum Freigeben' USING ERRCODE = '22023';
  END IF;

  -- Serialisiert parallele Freigaben und Uploads auf dasselbe Video (wie kooperation_video_abgeleitet_sync)
  SELECT v.freigabe INTO v_vorher FROM public.kooperation_videos v WHERE v.id = p_video_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Video nicht gefunden' USING ERRCODE = 'P0002';
  END IF;

  -- Aktuelle Feedbackschleife: höchste Runde über Videos, Stories und Bilder des Videos
  SELECT max(x.v) INTO v_top FROM (
    SELECT coalesce(a.version_number, 1) AS v FROM public.kooperation_video_asset a WHERE a.video_id = p_video_id AND NOT a.is_final AND a.sichtung IS DISTINCT FROM 'in_sichtung'
    UNION ALL
    SELECT coalesce(s.version_number, 1) FROM public.kooperation_story_asset s WHERE s.video_id = p_video_id AND NOT s.is_final AND s.sichtung IS DISTINCT FROM 'in_sichtung'
    UNION ALL
    SELECT b.version_number FROM public.kooperation_bilder_asset b WHERE b.video_id = p_video_id AND NOT b.is_final AND b.sichtung IS DISTINCT FROM 'in_sichtung'
  ) x;
  IF v_top IS NULL THEN
    RAISE EXCEPTION 'Keine Feedbackschleife vorhanden' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.kooperation_video_asset f
    JOIN public.kooperation_video_asset q ON q.id = f.source_asset_id
    WHERE f.video_id = p_video_id AND f.is_final AND coalesce(q.version_number, 1) = v_top
  ) OR EXISTS (
    SELECT 1 FROM public.kooperation_story_asset f
    JOIN public.kooperation_story_asset q ON q.id = f.source_asset_id
    WHERE f.video_id = p_video_id AND f.is_final AND coalesce(q.version_number, 1) = v_top
  ) OR EXISTS (
    SELECT 1 FROM public.kooperation_bilder_asset f
    JOIN public.kooperation_bilder_asset q ON q.id = f.source_asset_id
    WHERE f.video_id = p_video_id AND f.is_final AND q.version_number = v_top
  ) THEN
    RAISE EXCEPTION 'Diese Feedbackschleife ist bereits freigegeben' USING HINT = 'bereits_freigegeben';
  END IF;

  v_user := (SELECT public.get_current_benutzer_id());

  FOR v_eintrag IN SELECT * FROM jsonb_array_elements(p_finals) LOOP
    v_kind := v_eintrag->>'kind';
    v_source := nullif(v_eintrag->>'source_id', '')::uuid;
    v_slot := v_eintrag->>'slot';
    v_row := NULL;

    IF v_kind IN ('video', 'story') AND (v_slot IS NULL OR v_slot NOT IN ('9:16', '4:5', '1:1')) THEN
      RAISE EXCEPTION 'Unbekanntes Seitenverhältnis: %', coalesce(v_slot, '(leer)') USING ERRCODE = '22023';
    END IF;

    IF v_kind = 'video' THEN
      INSERT INTO public.kooperation_video_asset (
        video_id, file_url, file_path, file_name, file_size, version_number, variant_name, titel,
        is_current, is_final, source_asset_id, description,
        ablage, drive_id, item_id, etag, ctag, breite, hoehe, uploaded_by, created_at
      )
      SELECT q.video_id, q.file_url, q.file_path, q.file_name, q.file_size, 1, v_slot, q.titel,
        false, true, q.id, q.description,
        q.ablage, q.drive_id, q.item_id, q.etag, q.ctag, q.breite, q.hoehe, v_user, now()
      FROM public.kooperation_video_asset q
      WHERE q.id = v_source AND q.video_id = p_video_id AND NOT q.is_final AND q.sichtung IS DISTINCT FROM 'in_sichtung'
        AND coalesce(q.version_number, 1) = v_top
      RETURNING to_jsonb(kooperation_video_asset) INTO v_row;
      IF v_row IS NOT NULL THEN v_video := v_video || jsonb_build_array(v_row); END IF;

    ELSIF v_kind = 'story' THEN
      INSERT INTO public.kooperation_story_asset (
        story_id, video_id, file_url, file_path, file_name, file_size, version_number, variant_name, titel,
        is_current, is_final, source_asset_id,
        ablage, drive_id, item_id, etag, ctag, breite, hoehe, uploaded_by, created_at
      )
      SELECT q.story_id, q.video_id, q.file_url, q.file_path, q.file_name, q.file_size, 1, v_slot, q.titel,
        false, true, q.id,
        q.ablage, q.drive_id, q.item_id, q.etag, q.ctag, q.breite, q.hoehe, v_user, now()
      FROM public.kooperation_story_asset q
      WHERE q.id = v_source AND q.video_id = p_video_id AND NOT q.is_final AND q.sichtung IS DISTINCT FROM 'in_sichtung'
        AND coalesce(q.version_number, 1) = v_top
      RETURNING to_jsonb(kooperation_story_asset) INTO v_row;
      IF v_row IS NOT NULL THEN v_story := v_story || jsonb_build_array(v_row); END IF;

    ELSIF v_kind = 'still' THEN
      INSERT INTO public.kooperation_bilder_asset (
        kooperation_id, video_id, file_url, file_path, file_name, file_size, version_number, variant_name, titel,
        is_current, is_final, source_asset_id,
        ablage, drive_id, item_id, etag, ctag, breite, hoehe, uploaded_by, created_at
      )
      SELECT q.kooperation_id, q.video_id, q.file_url, q.file_path, q.file_name, q.file_size, 1, 'Still', q.titel,
        false, true, q.id,
        q.ablage, q.drive_id, q.item_id, q.etag, q.ctag, q.breite, q.hoehe, v_user, now()
      FROM public.kooperation_bilder_asset q
      WHERE q.id = v_source AND q.video_id = p_video_id AND NOT q.is_final AND q.sichtung IS DISTINCT FROM 'in_sichtung'
        AND q.version_number = v_top
      RETURNING to_jsonb(kooperation_bilder_asset) INTO v_row;
      IF v_row IS NOT NULL THEN v_still := v_still || jsonb_build_array(v_row); END IF;

    ELSE
      RAISE EXCEPTION 'Unbekannte Dateiart: %', coalesce(v_kind, '(leer)') USING ERRCODE = '22023';
    END IF;

    IF v_row IS NULL THEN
      RAISE EXCEPTION 'Datei % gehört nicht zur aktuellen Feedbackschleife', v_source USING ERRCODE = '22023';
    END IF;
  END LOOP;

  UPDATE public.kooperation_videos SET freigabe = true WHERE id = p_video_id AND freigabe IS DISTINCT FROM true;

  RETURN jsonb_build_object(
    'freigabe_vorher', coalesce(v_vorher, false),
    'video', v_video,
    'story', v_story,
    'still', v_still
  );
END;
$$;

COMMIT;
