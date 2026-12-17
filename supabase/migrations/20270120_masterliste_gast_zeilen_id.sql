-- Code-Gäste mit Recht „Ansehen + Feedback“ brauchen je Zeile die ID des Eintrags, um Kundenfeedback
-- zuzuordnen und zu schreiben (creator_list_member_feedback, 20270119_masterliste_kundenfeedback.sql).
--
-- share_liste_lesen bekommt dafür p_mit_zeilen_id (Standard false). Der Link-Zugang über share-view
-- ruft sie weiter ohne und bekommt wie bisher keine IDs. Nur masterliste_gast_lesen setzt es, und nur
-- für Gäste mit Recht „feedback“. Sonst unverändert gegenüber 20270118_share_liste_profilbild.sql.
--
-- ROLLBACK: share_liste_lesen(text, uuid) aus 20270118_share_liste_profilbild.sql einspielen,
-- die Variante mit drei Parametern löschen und masterliste_gast_lesen aus 20270116 einspielen.

DROP FUNCTION IF EXISTS public.share_liste_lesen(text, uuid);

CREATE OR REPLACE FUNCTION public.share_liste_lesen(
  p_entity_type text,
  p_entity_id uuid,
  p_mit_zeilen_id boolean DEFAULT false
)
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
              ), '[]'::jsonb),
              'profilbild', COALESCE(
                NULLIF(to_jsonb(c) ->> 'profilbild_thumb_url', ''),
                NULLIF(to_jsonb(c) ->> 'profilbild_url', ''),
                NULLIF(to_jsonb(p) ->> 'profile_image_thumb_url', ''),
                NULLIF(to_jsonb(p) ->> 'profile_image_url', '')
              )
            ) || CASE
              WHEN p_mit_zeilen_id THEN jsonb_build_object('id', m.id)
              ELSE '{}'::jsonb
            END AS zeile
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
              'branchen', '[]'::jsonb,
              'profilbild', COALESCE(
                NULLIF(to_jsonb(i) ->> 'profile_image_thumb_url', ''),
                NULLIF(to_jsonb(i) ->> 'profile_image_url', ''),
                NULLIF(to_jsonb(c) ->> 'profilbild_thumb_url', ''),
                NULLIF(to_jsonb(c) ->> 'profilbild_url', '')
              )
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

REVOKE ALL ON FUNCTION public.share_liste_lesen(text, uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.share_liste_lesen(text, uuid, boolean) TO service_role;

-- Code-Gäste einer Masterliste: dieselbe feste Spaltenliste, mit Zeilen-ID nur bei Recht „feedback“.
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
  RETURN share_liste_lesen('creator_list', p_list_id, masterliste_feedback_gast_lesen(p_list_id));
END;
$$;

REVOKE ALL ON FUNCTION public.masterliste_gast_lesen(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.masterliste_gast_lesen(uuid) TO anon, authenticated, service_role;
