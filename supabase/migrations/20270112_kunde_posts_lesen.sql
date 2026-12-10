-- Kunden lesen bestätigte Posts ihrer Kooperationen über eine Function (Auswertung, ADR 0095).
--
-- Bisher las nur das Team kooperation_post (20261223, ADR 0078). Der Kunde sieht die Auswertung
-- jetzt wie das Team, nur lesend: Kennzahlen und Tabelle der Posts, ohne Erfassen, Abrufen,
-- Spiegeln, Freigabe und PDF. Kosten und Ist-CPM bleiben an der Preis-Sicht (Client).
--
-- Bewusst keine SELECT-Policy auf kooperation_post: Die Post-Functions (post-link-abruf,
-- post-screenshot-background) und die Policies des Buckets post-screenshots entscheiden über
-- „Post unter RLS sichtbar“. Eine Policy für Kunden würde ihnen Abruf, KI-Lauf und Screenshots
-- öffnen. Die Function gibt dagegen nur eine feste Spaltenliste zurück, ohne api_raw,
-- Screenshot-Pfade, KI-Felder und Bestätiger.
--
-- Was der Kunde liest:
--   - nur bestätigte Posts (status = 'confirmed'), keine KI-Entwürfe und keine offenen Posts
--   - nur Kooperationen seiner Marken und Unternehmen (private.rls_my_kooperation_ids, wie bei
--     kooperation_videos), keine Testunternehmen
--   - Rollen kunde und kunde_editor; Gäste (Freigabelink), Agent und alle anderen bekommen nichts
--
-- Deploy: erst diese Migration, dann der Client. Ohne Migration zeigt der Report dem Kunden
-- „Noch keine Zahlen“ (der Client fängt die fehlende Function ab), es bricht nichts.
--
-- ROLLBACK:
--   DROP FUNCTION IF EXISTS public.kunde_posts_lesen(uuid, uuid);

BEGIN;

CREATE OR REPLACE FUNCTION public.kunde_posts_lesen(p_kampagne_id uuid, p_produktion_id uuid DEFAULT NULL)
RETURNS TABLE (
  id uuid,
  kampagne_id uuid,
  produktion_id uuid,
  kooperation_id uuid,
  video_id uuid,
  story_id uuid,
  still_id uuid,
  video_asset_id uuid,
  story_asset_id uuid,
  plattform text,
  account_handle text,
  link text,
  posted_at date,
  measured_at date,
  metrics jsonb,
  source text,
  status text,
  confirmed_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p.id, p.kampagne_id, p.produktion_id, p.kooperation_id,
    p.video_id, p.story_id, p.still_id, p.video_asset_id, p.story_asset_id,
    p.plattform, p.account_handle, p.link, p.posted_at, p.measured_at,
    p.metrics, p.source, p.status, p.confirmed_at, p.created_at, p.updated_at
  FROM public.kooperation_post p
  WHERE p.kampagne_id = p_kampagne_id
    AND (p_produktion_id IS NULL OR p.produktion_id = p_produktion_id)
    AND p.status = 'confirmed'
    AND (SELECT get_current_user_rolle()) = ANY (ARRAY['kunde'::text, 'kunde_editor'::text])
    AND p.kooperation_id IN (SELECT private.rls_my_kooperation_ids())
    AND NOT (p.kooperation_id = ANY ((SELECT private.rls_test_kooperation_ids())::uuid[]))
  ORDER BY p.created_at;
$$;

REVOKE ALL ON FUNCTION public.kunde_posts_lesen(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.kunde_posts_lesen(uuid, uuid) TO authenticated;

COMMIT;
