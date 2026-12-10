-- Realtime-Last pro Tab senken.
--
-- 1. updated_at überall, wo das Nachholen nach einer Realtime-Pause danach filtert.
--    kooperation_videos und kooperation_video_comment haben Spalte und Trigger schon;
--    kooperationen, kooperation_still_comment und custom_column_values nur die Spalte;
--    kooperation_video_zeitkommentar keins von beiden. kooperation_medien_stand nutzt geaendert_at.
-- 2. kampagne_aenderungen_seit: das Delta einer Kampagne in einer RPC statt des kompletten
--    Tabellen-Reloads (rund 40 Requests) je zurückkehrendem Tab.
-- 3. strategie_items_sortieren / creator_auswahl_items_sortieren: ein Statement statt N
--    paralleler PATCHes beim Drag & Drop. Geschrieben werden nur Zeilen, die sich ändern.
--
-- Alles SECURITY INVOKER: RLS des Aufrufers gilt wie bei den direkten Queries.
-- Das Delta nur für authenticated (Gäste abonnieren kein Realtime), Sortieren auch für Gäste.
--
-- Deploy: Migration vor dem Client ist nicht nötig. Der Client fällt ohne die RPCs auf den
-- kompletten Reload bzw. die Einzel-PATCHes zurück.
--
-- ROLLBACK:
--   DROP FUNCTION IF EXISTS public.kampagne_aenderungen_seit(uuid, timestamptz);
--   DROP FUNCTION IF EXISTS public.strategie_items_sortieren(jsonb, boolean);
--   DROP FUNCTION IF EXISTS public.creator_auswahl_items_sortieren(jsonb, boolean);
--   DROP TRIGGER IF EXISTS trg_kooperationen_updated_at ON public.kooperationen;
--   DROP TRIGGER IF EXISTS trg_kooperation_still_comment_updated_at ON public.kooperation_still_comment;
--   DROP TRIGGER IF EXISTS trg_custom_column_values_updated_at ON public.custom_column_values;
--   DROP TRIGGER IF EXISTS trg_kooperation_video_zeitkommentar_updated_at ON public.kooperation_video_zeitkommentar;
--   ALTER TABLE public.kooperation_video_zeitkommentar DROP COLUMN IF EXISTS updated_at;

BEGIN;

-- ============================================================
-- 1. updated_at
-- ============================================================

ALTER TABLE public.kooperation_video_zeitkommentar
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- Bestehende Zeilen bleiben NULL; die RPC liest COALESCE(updated_at, created_at).
ALTER TABLE public.kooperation_still_comment
  ALTER COLUMN updated_at SET DEFAULT now();

DROP TRIGGER IF EXISTS trg_kooperationen_updated_at ON public.kooperationen;
CREATE TRIGGER trg_kooperationen_updated_at
  BEFORE UPDATE ON public.kooperationen
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_kooperation_still_comment_updated_at ON public.kooperation_still_comment;
CREATE TRIGGER trg_kooperation_still_comment_updated_at
  BEFORE UPDATE ON public.kooperation_still_comment
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_custom_column_values_updated_at ON public.custom_column_values;
CREATE TRIGGER trg_custom_column_values_updated_at
  BEFORE UPDATE ON public.custom_column_values
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_kooperation_video_zeitkommentar_updated_at ON public.kooperation_video_zeitkommentar;
CREATE TRIGGER trg_kooperation_video_zeitkommentar_updated_at
  BEFORE UPDATE ON public.kooperation_video_zeitkommentar
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================
-- 2. Delta einer Kampagne
--    Zeilen in derselben Form wie payload.new der Realtime-Events. kooperation_ids sind
--    alle sichtbaren Kooperationen der Kampagne: was der Client kennt und hier fehlt, ist
--    gelöscht. Soft-Deletes (deleted_at) kommen als normale Zeile mit.
-- ============================================================

CREATE OR REPLACE FUNCTION public.kampagne_aenderungen_seit(p_kampagne_id uuid, p_seit timestamptz)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  WITH ko AS (
    SELECT k.* FROM public.kooperationen k WHERE k.kampagne_id = p_kampagne_id
  ),
  vi AS (
    SELECT v.* FROM public.kooperation_videos v WHERE v.kooperation_id IN (SELECT ko.id FROM ko)
  )
  SELECT jsonb_build_object(
    'kooperation_ids',
      COALESCE((SELECT jsonb_agg(ko.id) FROM ko), '[]'::jsonb),
    'kooperationen',
      COALESCE((SELECT jsonb_agg(to_jsonb(ko)) FROM ko WHERE ko.updated_at > p_seit), '[]'::jsonb),
    'kooperation_videos',
      COALESCE((SELECT jsonb_agg(to_jsonb(vi)) FROM vi WHERE vi.updated_at > p_seit), '[]'::jsonb),
    'kooperation_video_comment',
      COALESCE((SELECT jsonb_agg(to_jsonb(c)) FROM public.kooperation_video_comment c
                WHERE c.video_id IN (SELECT vi.id FROM vi)
                  AND COALESCE(c.updated_at, c.created_at) > p_seit), '[]'::jsonb),
    'kooperation_video_zeitkommentar',
      COALESCE((SELECT jsonb_agg(to_jsonb(z)) FROM public.kooperation_video_zeitkommentar z
                WHERE z.video_id IN (SELECT vi.id FROM vi)
                  AND z.updated_at > p_seit), '[]'::jsonb),
    'kooperation_still_comment',
      COALESCE((SELECT jsonb_agg(to_jsonb(s)) FROM public.kooperation_still_comment s
                WHERE s.video_id IN (SELECT vi.id FROM vi)
                  AND COALESCE(s.updated_at, s.created_at) > p_seit), '[]'::jsonb),
    'custom_column_values',
      COALESCE((SELECT jsonb_agg(to_jsonb(cv)) FROM public.custom_column_values cv
                WHERE cv.entity_id IN (SELECT ko.id FROM ko UNION ALL SELECT vi.id FROM vi)
                  AND cv.updated_at > p_seit), '[]'::jsonb),
    'kooperation_medien_stand',
      COALESCE((SELECT jsonb_agg(to_jsonb(m)) FROM public.kooperation_medien_stand m
                WHERE m.kampagne_id = p_kampagne_id
                  AND m.geaendert_at > p_seit), '[]'::jsonb)
  );
$$;

REVOKE ALL ON FUNCTION public.kampagne_aenderungen_seit(uuid, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.kampagne_aenderungen_seit(uuid, timestamptz) TO authenticated;

-- ============================================================
-- 3. Sortierung in einem Statement
--    p_items = [{ id, sortierung, teilbereich? }] bzw. [{ id, sortierung, kategorie?, nicht_umsetzen? }]
-- ============================================================

CREATE OR REPLACE FUNCTION public.strategie_items_sortieren(p_items jsonb, p_mit_teilbereich boolean DEFAULT false)
RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  UPDATE public.strategie_items s
  SET sortierung = n.sortierung,
      teilbereich = CASE WHEN n.setzt_teilbereich THEN n.teilbereich ELSE s.teilbereich END
  FROM (
    -- Fehlt der Schlüssel (undefined im Client), bleibt der Teilbereich wie bisher beim PATCH stehen
    SELECT (e->>'id')::uuid AS id,
           (e->>'sortierung')::integer AS sortierung,
           e->>'teilbereich' AS teilbereich,
           (p_mit_teilbereich AND e ? 'teilbereich') AS setzt_teilbereich
    FROM jsonb_array_elements(p_items) AS e
  ) n
  WHERE s.id = n.id
    AND (s.sortierung IS DISTINCT FROM n.sortierung
         OR (n.setzt_teilbereich AND s.teilbereich IS DISTINCT FROM n.teilbereich));
$$;

-- anon: Gäste laufen mit role anon (share-list) und sortieren über die gast_update-Policies.
-- Invoker + RLS + gast_column_guard: nicht mehr Rechte als der direkte PATCH.
REVOKE ALL ON FUNCTION public.strategie_items_sortieren(jsonb, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.strategie_items_sortieren(jsonb, boolean) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.creator_auswahl_items_sortieren(p_items jsonb, p_mit_kategorie boolean DEFAULT false)
RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  UPDATE public.creator_auswahl_items c
  SET sortierung = n.sortierung,
      kategorie = CASE WHEN p_mit_kategorie THEN n.kategorie ELSE c.kategorie END,
      nicht_umsetzen = CASE WHEN p_mit_kategorie THEN n.nicht_umsetzen ELSE c.nicht_umsetzen END
  FROM (
    SELECT (e->>'id')::uuid AS id,
           (e->>'sortierung')::integer AS sortierung,
           e->>'kategorie' AS kategorie,
           COALESCE((e->>'nicht_umsetzen')::boolean, false) AS nicht_umsetzen
    FROM jsonb_array_elements(p_items) AS e
  ) n
  WHERE c.id = n.id
    AND (c.sortierung IS DISTINCT FROM n.sortierung
         OR (p_mit_kategorie AND (c.kategorie IS DISTINCT FROM n.kategorie
                                  OR c.nicht_umsetzen IS DISTINCT FROM n.nicht_umsetzen)));
$$;

REVOKE ALL ON FUNCTION public.creator_auswahl_items_sortieren(jsonb, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.creator_auswahl_items_sortieren(jsonb, boolean) TO anon, authenticated;

COMMIT;
