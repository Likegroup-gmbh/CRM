-- Masterliste: Kundenfeedback je Eintrag als Verlauf (Name, Zeit, Text), wie in der Konzept-Tabelle
-- (20270114_konzept_tabelle_o4.sql, strategie_item_feedback).
--
-- Lesen:     Team, Investor, Kunde des Unternehmens der Liste, Code-Gast mit Recht „feedback“.
-- Schreiben: Team, Kunde des Unternehmens, Code-Gast mit Recht „feedback“. Immer als sich selbst.
-- Löschen und Bearbeiten: gibt es nicht (keine UPDATE-/DELETE-Policy). Einträge verschwinden nur mit dem
-- Eintrag oder der Liste (ON DELETE CASCADE).
-- Link-Zugänge lesen nie darüber, sie bekommen die Liste nur über share-view (ADR 0099).
--
-- ROLLBACK: DROP TABLE public.creator_list_member_feedback;
--           DROP FUNCTION public.masterliste_feedback_gast_lesen(uuid), private.masterliste_unternehmen_id(uuid),
--           public.creator_list_member_feedback_set_liste();

-- =====================================================================
-- 1) Tabelle
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.creator_list_member_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  list_member_id uuid NOT NULL REFERENCES public.creator_list_member(id) ON DELETE CASCADE,
  list_id uuid NOT NULL REFERENCES public.creator_list(id) ON DELETE CASCADE,
  author_id uuid DEFAULT auth.uid(),
  author_name text NOT NULL,
  ist_kunde boolean NOT NULL DEFAULT false,
  text text NOT NULL CHECK (char_length(btrim(text)) BETWEEN 1 AND 4000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS creator_list_member_feedback_liste_idx
  ON public.creator_list_member_feedback (list_id, created_at);
CREATE INDEX IF NOT EXISTS creator_list_member_feedback_member_idx
  ON public.creator_list_member_feedback (list_member_id);

COMMENT ON TABLE public.creator_list_member_feedback IS
  'Kundenfeedback zu einem Eintrag der Masterliste: Verlauf mit Autor und Zeit.';
COMMENT ON COLUMN public.creator_list_member_feedback.ist_kunde IS
  'Von der Kundenseite (Kunde oder Gast) geschrieben, nicht vom Team. Zählt im Tag „N Kunden-Feedback“.';

-- list_id kommt immer vom Eintrag, nie vom Client.
CREATE OR REPLACE FUNCTION public.creator_list_member_feedback_set_liste()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  SELECT m.list_id INTO new.list_id
  FROM public.creator_list_member m
  WHERE m.id = new.list_member_id;
  IF new.list_id IS NULL THEN
    RAISE EXCEPTION 'Eintrag der Masterliste nicht gefunden';
  END IF;
  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS creator_list_member_feedback_set_liste ON public.creator_list_member_feedback;
CREATE TRIGGER creator_list_member_feedback_set_liste
  BEFORE INSERT ON public.creator_list_member_feedback
  FOR EACH ROW EXECUTE FUNCTION public.creator_list_member_feedback_set_liste();

-- =====================================================================
-- 2) RLS-Helfer
-- =====================================================================

-- Unternehmen der Liste, ohne dass die Policy selbst unter RLS auf creator_list liest.
CREATE OR REPLACE FUNCTION private.masterliste_unternehmen_id(p_list_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
  SELECT l.unternehmen_id FROM public.creator_list l WHERE l.id = p_list_id;
$$;

REVOKE ALL ON FUNCTION private.masterliste_unternehmen_id(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.masterliste_unternehmen_id(uuid) TO authenticated, anon;

-- Code-Gast darf das Feedback einer Liste lesen: gültiger Zugang und Recht „feedback“.
-- Wer nur ansieht, sieht das Feedback anderer nicht, auch nicht über die API.
CREATE OR REPLACE FUNCTION public.masterliste_feedback_gast_lesen(p_list_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT share_claim_has_access('creator_list', p_list_id)
    AND EXISTS (
      SELECT 1
      FROM list_shares ls
      WHERE ls.id::text = NULLIF(auth.jwt() ->> 'share_id', '')
        AND ls.rechte = 'feedback'
    );
$$;

REVOKE ALL ON FUNCTION public.masterliste_feedback_gast_lesen(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.masterliste_feedback_gast_lesen(uuid) TO anon, authenticated, service_role;

-- =====================================================================
-- 3) Policies
-- =====================================================================

ALTER TABLE public.creator_list_member_feedback ENABLE ROW LEVEL SECURITY;

CREATE POLICY masterliste_feedback_select ON public.creator_list_member_feedback
  FOR SELECT USING (
    (SELECT is_admin_or_mitarbeiter())
    OR (SELECT is_investor())
    OR ((SELECT get_current_user_rolle()) IN ('kunde', 'kunde_editor')
        AND (SELECT private.masterliste_unternehmen_id(list_id)) = ANY ((SELECT private.rls_my_unternehmen_ids())::uuid[]))
    OR ((SELECT current_role_is_gast()) AND (SELECT masterliste_feedback_gast_lesen(list_id)))
  );

CREATE POLICY masterliste_feedback_insert ON public.creator_list_member_feedback
  FOR INSERT WITH CHECK (
    author_id IS NOT DISTINCT FROM auth.uid()
    AND (
      (SELECT is_admin_or_mitarbeiter())
      OR ((SELECT get_current_user_rolle()) IN ('kunde', 'kunde_editor')
          AND (SELECT private.masterliste_unternehmen_id(list_id)) = ANY ((SELECT private.rls_my_unternehmen_ids())::uuid[]))
      OR gast_has_share('creator_list', list_id, true)
    )
  );

CREATE POLICY agent_nur_lesen_insert ON public.creator_list_member_feedback
  AS RESTRICTIVE FOR INSERT WITH CHECK (NOT (SELECT is_agent()));
CREATE POLICY archiv_kein_zugriff_select ON public.creator_list_member_feedback
  AS RESTRICTIVE FOR SELECT USING (NOT (SELECT is_archiv()));
CREATE POLICY archiv_kein_zugriff_insert ON public.creator_list_member_feedback
  AS RESTRICTIVE FOR INSERT WITH CHECK (NOT (SELECT is_archiv()));

-- Listen eines Testunternehmens sieht nur der Admin.
CREATE POLICY testunternehmen_hide ON public.creator_list_member_feedback
  AS RESTRICTIVE FOR ALL
  USING (
    (SELECT is_admin())
    OR (SELECT private.masterliste_unternehmen_id(list_id)) IS NULL
    OR NOT ((SELECT private.masterliste_unternehmen_id(list_id)) = ANY ((SELECT private.rls_test_unternehmen_ids())::uuid[]))
  );

GRANT SELECT, INSERT ON public.creator_list_member_feedback TO authenticated;
-- Die Standardrechte des Schemas geben auch DELETE; Feedback bleibt stehen, auch wenn später jemand eine Policy ergänzt.
REVOKE DELETE ON public.creator_list_member_feedback FROM anon, authenticated;
