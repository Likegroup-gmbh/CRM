-- Kooperationstabelle neu (ADR 0088 bis 0091).
-- 1. Content-Format als Mehrfachauswahl am Content-Stück (kooperation_videos.content_format).
-- 2. Produkte der Kooperation mit "versendet" (kooperation_produkt).
-- 3. Finale Content-Freigabe zurücknehmen durchs Team (freigabe_aufheben_video).
-- 4. Live-Link: Plattform "youtube" für kooperation_post.
-- 5. Gespeicherte Spaltenreihenfolge einmalig zurücksetzen, damit die neue Standardfolge greift.
--
-- ROLLBACK:
--   (YouTube-Posts vorher löschen) ALTER TABLE public.kooperation_post DROP CONSTRAINT kooperation_post_plattform_check;
--     ALTER TABLE public.kooperation_post ADD CONSTRAINT kooperation_post_plattform_check CHECK (plattform IN ('ig_reel','ig_story','ig_post','tiktok'));
--   DROP FUNCTION IF EXISTS public.freigabe_aufheben_video(uuid);
--   DROP TABLE IF EXISTS public.kooperation_produkt;
--   ALTER TABLE public.kooperation_videos DROP CONSTRAINT IF EXISTS kooperation_videos_content_format_check;
--   ALTER TABLE public.kooperation_videos DROP COLUMN IF EXISTS content_format;
--   (column_order lässt sich nicht wiederherstellen; die Tabelle fällt dann auf die Standardfolge zurück.)

BEGIN;

-- ─── 1. Content-Format ─────────────────────────────────────────

ALTER TABLE public.kooperation_videos
  ADD COLUMN IF NOT EXISTS content_format text[] NOT NULL DEFAULT '{}';

ALTER TABLE public.kooperation_videos DROP CONSTRAINT IF EXISTS kooperation_videos_content_format_check;
ALTER TABLE public.kooperation_videos
  ADD CONSTRAINT kooperation_videos_content_format_check CHECK (
    content_format <@ ARRAY[
      'Instagram Reel', 'Instagram Story', 'TikTok', 'YouTube Long', 'YouTube Short',
      'Influencer', 'UGC', 'IGC', 'Partnership Ad'
    ]::text[]
  );

COMMENT ON COLUMN public.kooperation_videos.content_format IS
  'Content-Format des Content-Stücks, Mehrfachauswahl (ADR 0089). content_art ist Altfeld.';

-- ─── 2. Produkte der Kooperation ───────────────────────────────

CREATE TABLE IF NOT EXISTS public.kooperation_produkt (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kooperation_id uuid NOT NULL REFERENCES public.kooperationen(id) ON DELETE CASCADE,
  produkt_id uuid NOT NULL REFERENCES public.produkt(id) ON DELETE CASCADE,
  versendet boolean NOT NULL DEFAULT false,
  versendet_am timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid DEFAULT public.get_current_benutzer_id(),
  CONSTRAINT kooperation_produkt_unique UNIQUE (kooperation_id, produkt_id)
);

CREATE INDEX IF NOT EXISTS idx_kooperation_produkt_produkt ON public.kooperation_produkt (produkt_id);

COMMENT ON TABLE public.kooperation_produkt IS
  'Produkte, die der Creator für eine Kooperation bekommt, mit Versand-Häkchen. Tracking und Adresse bleiben in kooperation_versand.';

CREATE OR REPLACE FUNCTION public.kooperation_produkt_versendet_am()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $$
BEGIN
  IF NEW.versendet AND (TG_OP = 'INSERT' OR OLD.versendet IS DISTINCT FROM true) THEN
    NEW.versendet_am := now();
  ELSIF NOT NEW.versendet THEN
    NEW.versendet_am := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_kooperation_produkt_versendet_am ON public.kooperation_produkt;
CREATE TRIGGER trg_kooperation_produkt_versendet_am
  BEFORE INSERT OR UPDATE OF versendet ON public.kooperation_produkt
  FOR EACH ROW EXECUTE FUNCTION public.kooperation_produkt_versendet_am();

ALTER TABLE public.kooperation_produkt ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS kooperation_produkt_select ON public.kooperation_produkt;
CREATE POLICY kooperation_produkt_select ON public.kooperation_produkt
  FOR SELECT TO authenticated
  USING ((SELECT public.is_admin()) OR kooperation_id IN (SELECT private.rls_my_kooperation_ids()));

DROP POLICY IF EXISTS kooperation_produkt_gast_select ON public.kooperation_produkt;
CREATE POLICY kooperation_produkt_gast_select ON public.kooperation_produkt
  FOR SELECT TO public
  USING ((SELECT public.current_role_is_gast()) AND public.gast_can_access_kooperation(kooperation_id, false));

DROP POLICY IF EXISTS investor_select ON public.kooperation_produkt;
CREATE POLICY investor_select ON public.kooperation_produkt
  FOR SELECT TO authenticated
  USING ((SELECT public.is_investor()));

DROP POLICY IF EXISTS kooperation_produkt_insert ON public.kooperation_produkt;
CREATE POLICY kooperation_produkt_insert ON public.kooperation_produkt
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.is_admin_or_mitarbeiter())
    AND ((SELECT public.is_admin()) OR kooperation_id IN (SELECT private.rls_my_kooperation_ids()))
  );

DROP POLICY IF EXISTS kooperation_produkt_update ON public.kooperation_produkt;
CREATE POLICY kooperation_produkt_update ON public.kooperation_produkt
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.is_admin_or_mitarbeiter())
    AND ((SELECT public.is_admin()) OR kooperation_id IN (SELECT private.rls_my_kooperation_ids()))
  )
  WITH CHECK (
    (SELECT public.is_admin_or_mitarbeiter())
    AND ((SELECT public.is_admin()) OR kooperation_id IN (SELECT private.rls_my_kooperation_ids()))
  );

DROP POLICY IF EXISTS kooperation_produkt_delete ON public.kooperation_produkt;
CREATE POLICY kooperation_produkt_delete ON public.kooperation_produkt
  FOR DELETE TO authenticated
  USING (
    (SELECT public.is_admin_or_mitarbeiter())
    AND ((SELECT public.is_admin()) OR kooperation_id IN (SELECT private.rls_my_kooperation_ids()))
  );

DROP POLICY IF EXISTS agent_nur_lesen_insert ON public.kooperation_produkt;
CREATE POLICY agent_nur_lesen_insert ON public.kooperation_produkt
  AS RESTRICTIVE FOR INSERT TO public WITH CHECK (NOT (SELECT public.is_agent()));

DROP POLICY IF EXISTS agent_nur_lesen_update ON public.kooperation_produkt;
CREATE POLICY agent_nur_lesen_update ON public.kooperation_produkt
  AS RESTRICTIVE FOR UPDATE TO public USING (NOT (SELECT public.is_agent()));

DROP POLICY IF EXISTS agent_nur_lesen_delete ON public.kooperation_produkt;
CREATE POLICY agent_nur_lesen_delete ON public.kooperation_produkt
  AS RESTRICTIVE FOR DELETE TO public USING (NOT (SELECT public.is_agent()));

DROP POLICY IF EXISTS testunternehmen_hide ON public.kooperation_produkt;
CREATE POLICY testunternehmen_hide ON public.kooperation_produkt
  AS RESTRICTIVE FOR ALL TO public
  USING ((SELECT public.is_admin()) OR NOT (kooperation_id = ANY ((SELECT private.rls_test_kooperation_ids())::uuid[])))
  WITH CHECK ((SELECT public.testunternehmen_ok_kooperation(kooperation_id)));

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.kooperation_produkt TO authenticated, service_role;
GRANT SELECT ON TABLE public.kooperation_produkt TO anon;

-- ─── 3. Finale Content-Freigabe zurücknehmen (Team) ───────────

/**
 * Switch "Finale Content-Freigabe" aus (ADR 0091): löscht die Finalen mit Quelle aus der
 * aktuellen Feedbackschleife und setzt freigabe = false. Direkt hochgeladene Finale bleiben.
 * Rückgabe: Anzahl gelöschter Final-Zeilen.
 */
CREATE OR REPLACE FUNCTION public.freigabe_aufheben_video(p_video_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_koop uuid;
  v_top integer;
  v_anzahl integer := 0;
  v_teil integer;
BEGIN
  SELECT v.kooperation_id INTO v_koop FROM public.kooperation_videos v WHERE v.id = p_video_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Video nicht gefunden' USING ERRCODE = 'P0002';
  END IF;
  IF NOT (SELECT public.is_admin_or_mitarbeiter()) OR (SELECT public.is_agent())
     OR NOT (SELECT public.can_access_kooperation_video(v_koop)) THEN
    RAISE EXCEPTION 'Keine Berechtigung, diese Freigabe zurückzunehmen' USING ERRCODE = '42501';
  END IF;

  SELECT max(x.v) INTO v_top FROM (
    SELECT coalesce(a.version_number, 1) AS v FROM public.kooperation_video_asset a WHERE a.video_id = p_video_id AND NOT a.is_final
    UNION ALL
    SELECT coalesce(s.version_number, 1) FROM public.kooperation_story_asset s WHERE s.video_id = p_video_id AND NOT s.is_final
    UNION ALL
    SELECT b.version_number FROM public.kooperation_bilder_asset b WHERE b.video_id = p_video_id AND NOT b.is_final
  ) x;

  IF v_top IS NOT NULL THEN
    DELETE FROM public.kooperation_video_asset f
    USING public.kooperation_video_asset q
    WHERE f.video_id = p_video_id AND f.is_final AND f.source_asset_id = q.id AND coalesce(q.version_number, 1) = v_top;
    GET DIAGNOSTICS v_teil = ROW_COUNT;
    v_anzahl := v_anzahl + v_teil;

    DELETE FROM public.kooperation_story_asset f
    USING public.kooperation_story_asset q
    WHERE f.video_id = p_video_id AND f.is_final AND f.source_asset_id = q.id AND coalesce(q.version_number, 1) = v_top;
    GET DIAGNOSTICS v_teil = ROW_COUNT;
    v_anzahl := v_anzahl + v_teil;

    DELETE FROM public.kooperation_bilder_asset f
    USING public.kooperation_bilder_asset q
    WHERE f.video_id = p_video_id AND f.is_final AND f.source_asset_id = q.id AND q.version_number = v_top;
    GET DIAGNOSTICS v_teil = ROW_COUNT;
    v_anzahl := v_anzahl + v_teil;
  END IF;

  UPDATE public.kooperation_videos SET freigabe = false WHERE id = p_video_id AND freigabe IS DISTINCT FROM false;
  RETURN v_anzahl;
END;
$$;

REVOKE ALL ON FUNCTION public.freigabe_aufheben_video(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.freigabe_aufheben_video(uuid) TO authenticated;

-- ─── 4. Live-Link: YouTube als Plattform eines Posts ──────────

ALTER TABLE public.kooperation_post DROP CONSTRAINT IF EXISTS kooperation_post_plattform_check;
ALTER TABLE public.kooperation_post
  ADD CONSTRAINT kooperation_post_plattform_check
  CHECK (plattform IN ('ig_reel', 'ig_story', 'ig_post', 'tiktok', 'youtube'));

-- ─── 5. Spaltenreihenfolge zurücksetzen ───────────────────────

UPDATE public.kampagne SET column_order = NULL WHERE column_order IS NOT NULL;

COMMIT;
