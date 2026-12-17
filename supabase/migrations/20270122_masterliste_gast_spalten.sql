-- Masterliste für Gäste (Link-Zugang und Code-Zugang): die Spalten folgen der Spaltenauswahl der Liste.
--
-- Bisher lieferte share_liste_lesen für jede Masterliste dieselbe feste Spaltenliste, egal was das
-- Team mit „Tabelle anpassen“ ein- oder ausgeblendet hat. Jetzt gilt (ADR 0103):
--   * Standardspalten: so wie im Team (creator_list.hidden_columns, „Eintrag schlägt Standard“, ADR 0098).
--     Ausgeblendet im Team = nicht in der Antwort, auch nicht als Feld in den Zeilen. Dazu kommen die
--     standardmäßig ausgeblendeten Spalten Creator Art, Sprachen, Mail und Telefon, sobald das Team sie einblendet.
--   * Eigene Spalten (entity_custom_columns, parent_type 'masterliste'): nur mit „Für Kunden sichtbar“
--     (visible_for_kunden) und nur, wenn das Team sie nicht ausgeblendet hat.
--   * Kundenfeedback bleibt am Recht des Zugangs, nicht an der Spaltenauswahl.
--
-- 1. masterliste_gast_felder: welche Standardspalten sichtbar sind und in welche Felder sie münden.
-- 2. masterliste_liste_lesen: Kopf, Spalten, eigene Spalten und Zeilen einer Masterliste.
-- 3. share_liste_lesen: Masterliste geht an masterliste_liste_lesen, Casting bleibt unverändert.
--    masterliste_gast_lesen (20270120) ruft weiter share_liste_lesen und braucht keine Änderung.
--
-- Die Schlüssel und Standards müssen zu MASTERLISTE_SPALTEN (src/modules/creator/masterliste.js) passen;
-- src/__tests__/MasterlisteGastSpaltenMigration.test.js prüft das.
--
-- ROLLBACK: share_liste_lesen(text, uuid, boolean) aus 20270120_masterliste_gast_zeilen_id.sql einspielen,
-- danach DROP FUNCTION masterliste_liste_lesen(uuid, boolean), masterliste_gast_felder(jsonb).

BEGIN;

-- ─── 1. Standardspalten ────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.masterliste_gast_felder(p_hidden jsonb)
RETURNS TABLE (pos integer, spalte text, feld text, sichtbar boolean)
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $$
  WITH liste AS (
    SELECT CASE WHEN jsonb_typeof(p_hidden) = 'array' THEN p_hidden ELSE '[]'::jsonb END AS eintraege
  )
  SELECT
    s.pos,
    s.spalte,
    s.feld,
    (NOT (l.eintraege ? s.spalte)) AND (NOT s.standard_aus OR (l.eintraege ? ('show:' || s.spalte)))
  FROM liste l
  CROSS JOIN (VALUES
    (1,  'ml-col-ig',          'instagram',          false),
    (2,  'ml-col-follower-ig', 'follower_instagram', false),
    (3,  'ml-col-engagement',  'engagement',         false),
    (4,  'ml-col-tt',          'tiktok',             false),
    (5,  'ml-col-follower-tt', 'follower_tiktok',    false),
    (6,  'ml-col-ort',         'ort',                false),
    (7,  'ml-col-branchen',    'branchen',           false),
    (8,  'ml-col-art',         'art',                true),
    (9,  'ml-col-sprachen',    'sprachen',           true),
    (10, 'ml-col-mail',        'mail',               true),
    (11, 'ml-col-telefon',     'telefon',            true)
  ) AS s(pos, spalte, feld, standard_aus)
  ORDER BY s.pos
$$;

REVOKE ALL ON FUNCTION public.masterliste_gast_felder(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.masterliste_gast_felder(jsonb) TO service_role;

-- ─── 2. Masterliste lesen ──────────────────────────────────────

CREATE OR REPLACE FUNCTION public.masterliste_liste_lesen(p_list_id uuid, p_mit_zeilen_id boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_liste creator_list%ROWTYPE;
  v_unternehmen text;
  v_versteckt jsonb;
  v_sichtbar text[];
  v_weg text[];
  v_eigene jsonb;
  v_werte jsonb;
BEGIN
  SELECT * INTO v_liste FROM creator_list WHERE id = p_list_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT u.firmenname INTO v_unternehmen FROM unternehmen u WHERE u.id = v_liste.unternehmen_id;

  v_versteckt := CASE WHEN jsonb_typeof(v_liste.hidden_columns) = 'array' THEN v_liste.hidden_columns ELSE '[]'::jsonb END;
  v_sichtbar := ARRAY(
    SELECT f.spalte FROM masterliste_gast_felder(v_liste.hidden_columns) f WHERE f.sichtbar ORDER BY f.pos
  );
  -- Felder der ausgeblendeten Spalten fliegen aus jeder Zeile.
  v_weg := ARRAY(
    SELECT f.feld FROM masterliste_gast_felder(v_liste.hidden_columns) f WHERE NOT f.sichtbar
  );

  -- Eigene Spalten: nur „Für Kunden sichtbar“, nur eingeblendete, nur lesbare Typen.
  -- Reihenfolge und Anker wie im Team (custom_column_order); was dort fehlt, steht hinten nach position.
  SELECT COALESCE(jsonb_agg(
           jsonb_build_object('id', c.id, 'name', c.name, 'typ', c.field_type, 'anker', k.anker)
           ORDER BY k.sortierung NULLS LAST, c.position
         ), '[]'::jsonb)
    INTO v_eigene
    FROM entity_custom_columns c
    LEFT JOIN LATERAL (
      SELECT e.ord AS sortierung,
             CASE WHEN jsonb_typeof(e.wert) = 'object' THEN e.wert ->> 'after' END AS anker
        FROM jsonb_array_elements(
               CASE WHEN jsonb_typeof(v_liste.custom_column_order) = 'array'
                    THEN v_liste.custom_column_order ELSE '[]'::jsonb END
             ) WITH ORDINALITY AS e(wert, ord)
       WHERE CASE WHEN jsonb_typeof(e.wert) = 'object' THEN e.wert ->> 'id' ELSE e.wert #>> '{}' END
             = 'custom:' || c.id::text
       ORDER BY e.ord
       LIMIT 1
    ) k ON true
   WHERE c.parent_type = 'masterliste'
     AND c.parent_id::text = p_list_id::text
     AND c.visible_for_kunden
     AND c.field_type IN ('text', 'link', 'date', 'boolean', 'dropdown', 'number')
     AND NOT (v_versteckt ? ('custom:' || c.id::text));

  -- Werte dieser Spalten, einmal je Eintrag der Liste: { <list_member_id>: { <spalten_id>: wert } }
  SELECT COALESCE(jsonb_object_agg(w.eintrag, w.werte), '{}'::jsonb)
    INTO v_werte
    FROM (
      SELECT v.entity_id::text AS eintrag,
             jsonb_object_agg(v.custom_column_id::text, v.value::text) AS werte
        FROM entity_custom_column_values v
       WHERE v.custom_column_id IN (
               SELECT c.id FROM entity_custom_columns c
                WHERE c.id::text IN (SELECT x ->> 'id' FROM jsonb_array_elements(v_eigene) AS x)
             )
         AND v.value IS NOT NULL
       GROUP BY v.entity_id::text
    ) w;

  RETURN jsonb_build_object(
    'titel', v_liste.name,
    'beschreibung', v_liste.beschreibung,
    'unternehmen', v_unternehmen,
    'spalten', to_jsonb(v_sichtbar),
    'eigene', v_eigene,
    'zeilen', COALESCE((
      SELECT jsonb_agg(z.zeile ORDER BY z.pos NULLS LAST, z.added_at DESC)
      FROM (
        SELECT
          m.position AS pos,
          m.added_at,
          (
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
              'art', CASE
                WHEN c.id IS NOT NULL THEN COALESCE((
                  SELECT jsonb_agg(t.name ORDER BY t.name)
                  FROM creator_creator_type cct
                  JOIN creator_type t ON t.id = cct.creator_type_id
                  WHERE cct.creator_id = c.id
                ), '[]'::jsonb)
                WHEN NULLIF(trim(m.typ), '') IS NOT NULL THEN jsonb_build_array(trim(m.typ))
                ELSE '[]'::jsonb
              END,
              'sprachen', COALESCE((
                SELECT jsonb_agg(sp.name ORDER BY sp.name)
                FROM creator_sprachen cs
                JOIN sprachen sp ON sp.id = cs.sprache_id
                WHERE cs.creator_id = c.id
              ), '[]'::jsonb),
              'mail', CASE
                WHEN c.id IS NOT NULL THEN NULLIF(trim(c.mail::text), '')
                ELSE COALESCE(NULLIF(trim(m.email::text), ''), NULLIF(trim(p.email::text), ''))
              END,
              'telefon', CASE
                WHEN c.id IS NOT NULL THEN NULLIF(trim(c.telefonnummer::text), '')
                ELSE COALESCE(NULLIF(trim(m.telefon::text), ''), NULLIF(trim(p.telefon::text), ''))
              END,
              'profilbild', COALESCE(
                NULLIF(to_jsonb(c) ->> 'profilbild_thumb_url', ''),
                NULLIF(to_jsonb(c) ->> 'profilbild_url', ''),
                NULLIF(to_jsonb(p) ->> 'profile_image_thumb_url', ''),
                NULLIF(to_jsonb(p) ->> 'profile_image_url', '')
              )
            ) - v_weg
          )
          || CASE
               WHEN p_mit_zeilen_id THEN jsonb_build_object('id', m.id)
               ELSE '{}'::jsonb
             END
          || jsonb_build_object('eigene', COALESCE(v_werte -> m.id::text, '{}'::jsonb)) AS zeile
        FROM creator_list_member m
        LEFT JOIN creator c ON c.id = m.creator_id
        LEFT JOIN sourcing_creator p ON p.id = m.sourcing_creator_id
        WHERE m.list_id = v_liste.id
      ) z
    ), '[]'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.masterliste_liste_lesen(uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.masterliste_liste_lesen(uuid, boolean) TO service_role;

-- ─── 3. share_liste_lesen ──────────────────────────────────────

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
    RETURN masterliste_liste_lesen(p_entity_id, p_mit_zeilen_id);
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

COMMIT;
