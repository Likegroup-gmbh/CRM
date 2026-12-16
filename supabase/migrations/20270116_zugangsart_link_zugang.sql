-- Zugangsart: Code-Zugang (Link + 6-stelliger Code, Gast-JWT, RLS) oder Link-Zugang
-- (nur Link, liest ausschliesslich ueber die Edge Function share-view, nie ueber RLS).
--
-- 1) list_shares: zugangsart, token_hash, session_version; token/code_hash nur beim Code-Zugang.
-- 2) Masterliste (creator_list) als teilbare Ressource.
-- 3) share_claim_has_access / can_gast_access_skript: nur Code-Zugaenge, nur aktuelle Sitzung
--    (Claim sv). rotate_code erhoeht session_version und beendet damit alte Gast-Sitzungen.
--    JWTs ohne sv (vor dieser Migration ausgestellt) zaehlen als Version 1.
-- 4) Staff liest code_hash und token_hash nicht mehr (Spalten-Grants).
-- 5) share_liste_lesen: feste Spaltenliste fuer Masterliste und Casting (nur service_role),
--    masterliste_gast_lesen: dieselbe Liste fuer Code-Gaeste der Masterliste.
--
-- ROLLBACK: share_claim_has_access und can_gast_access_skript aus
-- 20261217_share_vorschau_nur_lesen.sql einspielen, GRANT SELECT ON list_shares TO authenticated,
-- DROP FUNCTION share_liste_lesen, masterliste_gast_lesen, share_claim_sitzung_passt;
-- Link-Zugaenge widerrufen, danach Spalten und Constraints entfernen.

-- =====================================================================
-- 1) list_shares
-- =====================================================================

ALTER TABLE public.list_shares
  ADD COLUMN IF NOT EXISTS zugangsart text NOT NULL DEFAULT 'code',
  ADD COLUMN IF NOT EXISTS token_hash text,
  ADD COLUMN IF NOT EXISTS session_version integer NOT NULL DEFAULT 1;

ALTER TABLE public.list_shares
  DROP CONSTRAINT IF EXISTS list_shares_zugangsart_check;
ALTER TABLE public.list_shares
  ADD CONSTRAINT list_shares_zugangsart_check CHECK (zugangsart IN ('code', 'link'));

ALTER TABLE public.list_shares ALTER COLUMN token DROP NOT NULL;
ALTER TABLE public.list_shares ALTER COLUMN code_hash DROP NOT NULL;

-- Code-Zugang: Code-Hash und ein Link (Klartext-Token oder, nach "Code hinzufuegen", nur der Hash).
-- Link-Zugang: nur der Hash des Tokens, kein Klartext, kein Code.
ALTER TABLE public.list_shares
  DROP CONSTRAINT IF EXISTS list_shares_zugangsart_felder;
ALTER TABLE public.list_shares
  ADD CONSTRAINT list_shares_zugangsart_felder CHECK (
    (zugangsart = 'code' AND code_hash IS NOT NULL AND (token IS NOT NULL OR token_hash IS NOT NULL))
    OR (zugangsart = 'link' AND token IS NULL AND token_hash IS NOT NULL AND code_hash IS NULL)
  );

CREATE UNIQUE INDEX IF NOT EXISTS uq_list_shares_token_hash
  ON public.list_shares (token_hash) WHERE token_hash IS NOT NULL;

ALTER TABLE public.list_shares
  DROP CONSTRAINT IF EXISTS list_shares_entity_type_check;
ALTER TABLE public.list_shares
  ADD CONSTRAINT list_shares_entity_type_check
  CHECK (entity_type IN ('kampagne', 'sourcing', 'strategie', 'skript', 'skript_paket', 'creator_list'));

COMMENT ON COLUMN public.list_shares.zugangsart IS
  'code: Link + Code, Gast-JWT unter RLS. link: nur Link, Daten nur ueber share-view (feste Spalten).';
COMMENT ON COLUMN public.list_shares.token_hash IS
  'sha256("share-token:" || token). Link-Zugaenge speichern nur den Hash.';
COMMENT ON COLUMN public.list_shares.session_version IS
  'Steigt mit rotate_code. Gast-JWTs tragen sie als Claim sv; aeltere Sitzungen verlieren den Zugriff.';

-- Versuchs-Tabelle trennt Code-Eingaben (verify) von Aufrufen eines Link-Zugangs (view).
ALTER TABLE public.share_verify_attempts
  ADD COLUMN IF NOT EXISTS aktion text NOT NULL DEFAULT 'verify';
CREATE INDEX IF NOT EXISTS idx_share_verify_attempts_aktion
  ON public.share_verify_attempts (share_id, aktion, attempted_at);

-- =====================================================================
-- 4) Spalten-Grants: Staff liest keine Hashes
-- =====================================================================

REVOKE SELECT ON public.list_shares FROM anon, authenticated;
GRANT SELECT (
  id, token, entity_type, entity_id, rechte, label, expires_at, ends_with_kampagne,
  skript_scope, empfaenger_emails, created_by, created_at, revoked_at, last_access_at,
  zugangsart, session_version
) ON public.list_shares TO authenticated;

-- =====================================================================
-- 3) RLS-Helfer: nur Code-Zugaenge, nur aktuelle Sitzung
-- =====================================================================

CREATE OR REPLACE FUNCTION public.share_claim_sitzung_passt(p_zugangsart text, p_session_version integer)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $$
  SELECT p_zugangsart = 'code'
    AND p_session_version = COALESCE(NULLIF(auth.jwt() ->> 'sv', '')::integer, 1);
$$;

CREATE OR REPLACE FUNCTION public.share_claim_has_access(
  p_entity_type text,
  p_entity_id uuid,
  p_write boolean DEFAULT false
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM list_shares ls
    WHERE ls.id::text = NULLIF(auth.jwt() ->> 'share_id', '')
      AND ls.entity_type = p_entity_type
      AND ls.entity_id = p_entity_id
      AND share_claim_sitzung_passt(ls.zugangsart, ls.session_version)
      AND ls.revoked_at IS NULL
      AND (ls.expires_at IS NULL OR ls.expires_at > now())
      AND (
        NOT ls.ends_with_kampagne
        OR share_resolved_kampagne_id(ls.entity_type, ls.entity_id) IS NULL
        OR NOT kampagne_is_completed(share_resolved_kampagne_id(ls.entity_type, ls.entity_id))
      )
      AND (NOT p_write OR (ls.rechte = 'feedback' AND NOT share_claim_ist_vorschau()))
  );
$$;

CREATE OR REPLACE FUNCTION public.can_gast_access_skript(
  p_skript_id uuid,
  p_write boolean DEFAULT false
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM list_shares ls
    JOIN skripte target ON target.id = p_skript_id
    LEFT JOIN skripte shared ON shared.id = ls.entity_id
    WHERE ls.id::text = NULLIF(auth.jwt() ->> 'share_id', '')
      AND ls.entity_type = 'skript'
      AND share_claim_sitzung_passt(ls.zugangsart, ls.session_version)
      AND ls.revoked_at IS NULL
      AND (ls.expires_at IS NULL OR ls.expires_at > now())
      AND (
        NOT ls.ends_with_kampagne
        OR share_resolved_kampagne_id(ls.entity_type, ls.entity_id) IS NULL
        OR NOT kampagne_is_completed(share_resolved_kampagne_id(ls.entity_type, ls.entity_id))
      )
      AND (NOT p_write OR (ls.rechte = 'feedback' AND NOT share_claim_ist_vorschau()))
      AND (
        ls.entity_id = p_skript_id
        OR (
          ls.skript_scope = 'kampagne'
          AND shared.kampagne_id IS NOT NULL
          AND shared.kampagne_id = target.kampagne_id
        )
      )
  )
  OR EXISTS (
    SELECT 1
    FROM list_shares ls
    JOIN skript_paket_eintraege e ON e.paket_id = ls.entity_id AND e.skript_id = p_skript_id
    WHERE ls.id::text = NULLIF(auth.jwt() ->> 'share_id', '')
      AND ls.entity_type = 'skript_paket'
      AND share_claim_sitzung_passt(ls.zugangsart, ls.session_version)
      AND ls.revoked_at IS NULL
      AND (ls.expires_at IS NULL OR ls.expires_at > now())
      AND (
        NOT ls.ends_with_kampagne
        OR share_resolved_kampagne_id(ls.entity_type, ls.entity_id) IS NULL
        OR NOT kampagne_is_completed(share_resolved_kampagne_id(ls.entity_type, ls.entity_id))
      )
      AND (NOT p_write OR (ls.rechte = 'feedback' AND NOT share_claim_ist_vorschau()))
  );
$$;

GRANT EXECUTE ON FUNCTION public.share_claim_sitzung_passt(text, integer) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.share_claim_has_access(text, uuid, boolean) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_gast_access_skript(uuid, boolean) TO anon, authenticated, service_role;

-- =====================================================================
-- 5) Feste Spaltenliste fuer geteilte Listen
-- =====================================================================
-- Ueber to_jsonb gelesen, damit eine fehlende Spalte null liefert statt die Funktion zu brechen.
-- Keine IDs, keine Kontaktdaten, keine Preise: nur was eine geteilte Liste zeigen darf.

CREATE OR REPLACE FUNCTION public.share_liste_lesen(p_entity_type text, p_entity_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_result jsonb;
BEGIN
  IF p_entity_type = 'creator_list' THEN
    SELECT jsonb_build_object(
      'titel', l.name,
      'beschreibung', l.beschreibung,
      'unternehmen', u.firmenname,
      'zeilen', COALESCE((
        SELECT jsonb_agg(z.zeile ORDER BY z.pos NULLS LAST, z.added_at DESC)
        FROM (
          SELECT
            m.position AS pos,
            m.added_at,
            jsonb_build_object(
              'name', COALESCE(
                NULLIF(trim(concat_ws(' ', c.vorname, c.nachname)), ''),
                NULLIF(trim(m.name), ''),
                NULLIF(trim(to_jsonb(p) ->> 'name'), ''),
                m.ig_username
              ),
              'instagram', COALESCE(NULLIF(c.instagram, ''), NULLIF(to_jsonb(p) ->> 'link_instagram', ''), m.ig_username),
              'tiktok', COALESCE(NULLIF(c.tiktok, ''), NULLIF(m.link_tiktok, '')),
              'follower_instagram', COALESCE(
                to_jsonb(c) ->> 'instagram_follower',
                to_jsonb(p) ->> 'follower_instagram',
                m.follower_instagram::text
              ),
              'follower_tiktok', COALESCE(to_jsonb(c) ->> 'tiktok_follower', m.follower_tiktok::text),
              'engagement', COALESCE(
                to_jsonb(c) ->> 'ig_engagement_rate',
                to_jsonb(p) -> 'ig_stats' ->> 'engagement_rate'
              ),
              'ort', COALESCE(
                NULLIF(concat_ws(', ', NULLIF(c.lieferadresse_stadt, ''), NULLIF(c.lieferadresse_land, '')), ''),
                NULLIF(m.wohnort, ''),
                NULLIF(to_jsonb(p) ->> 'wohnort', '')
              ),
              'branchen', COALESCE((
                SELECT jsonb_agg(br.name ORDER BY br.name)
                FROM creator_branchen cb
                JOIN branchen_creator br ON br.id = cb.branche_id
                WHERE cb.creator_id = c.id
              ), '[]'::jsonb)
            ) AS zeile
          FROM creator_list_member m
          LEFT JOIN creator c ON c.id = m.creator_id
          LEFT JOIN sourcing_creator p ON p.id = m.sourcing_creator_id
          WHERE m.list_id = l.id
        ) z
      ), '[]'::jsonb)
    )
    INTO v_result
    FROM creator_list l
    LEFT JOIN unternehmen u ON u.id = l.unternehmen_id
    WHERE l.id = p_entity_id;
    RETURN v_result;
  END IF;

  IF p_entity_type = 'sourcing' THEN
    SELECT jsonb_build_object(
      'titel', a.name,
      'beschreibung', NULL,
      'unternehmen', NULL,
      'zeilen', COALESCE((
        SELECT jsonb_agg(z.zeile ORDER BY z.sortierung NULLS LAST)
        FROM (
          SELECT
            (to_jsonb(i) ->> 'sortierung')::numeric AS sortierung,
            jsonb_build_object(
              'name', COALESCE(
                NULLIF(trim(to_jsonb(i) ->> 'name'), ''),
                NULLIF(trim(concat_ws(' ', c.vorname, c.nachname)), '')
              ),
              'instagram', COALESCE(NULLIF(to_jsonb(i) ->> 'link_instagram', ''), NULLIF(c.instagram, '')),
              'tiktok', COALESCE(NULLIF(to_jsonb(i) ->> 'link_tiktok', ''), NULLIF(c.tiktok, '')),
              'follower_instagram', to_jsonb(i) ->> 'follower_instagram',
              'follower_tiktok', to_jsonb(i) ->> 'follower_tiktok',
              'engagement', COALESCE(
                to_jsonb(i) -> 'ig_stats' ->> 'engagement_rate',
                to_jsonb(c) ->> 'ig_engagement_rate'
              ),
              'ort', NULL,
              'branchen', '[]'::jsonb
            ) AS zeile
          FROM creator_auswahl_items i
          LEFT JOIN creator c ON c.id = i.creator_id
          WHERE i.creator_auswahl_id = a.id
            AND COALESCE((to_jsonb(i) ->> 'absage')::boolean, false) = false
        ) z
      ), '[]'::jsonb)
    )
    INTO v_result
    FROM creator_auswahl a
    WHERE a.id = p_entity_id;
    RETURN v_result;
  END IF;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.share_liste_lesen(text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.share_liste_lesen(text, uuid) TO service_role;

-- Code-Gaeste einer Masterliste: dieselbe feste Spaltenliste, keine Policy auf creator.
CREATE OR REPLACE FUNCTION public.masterliste_gast_lesen(p_list_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NOT share_claim_has_access('creator_list', p_list_id) THEN
    RAISE EXCEPTION 'Kein Zugriff auf diese Masterliste.' USING ERRCODE = '42501';
  END IF;
  RETURN share_liste_lesen('creator_list', p_list_id);
END;
$$;

REVOKE ALL ON FUNCTION public.masterliste_gast_lesen(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.masterliste_gast_lesen(uuid) TO anon, authenticated, service_role;
