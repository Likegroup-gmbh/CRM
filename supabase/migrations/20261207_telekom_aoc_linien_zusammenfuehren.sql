-- Telekom "AOC – Q4 2026 - FK": je Produktion die Linien UGC und Influencer zu einer Linie zusammenführen.
-- Kampagne: e1a0c4c0-2979-4521-a100-0d571af076e5 (Deutsche Telekom AG, PO-Telekom-2026-8-791)
-- Vier Produktionen (Mobilfunk, Festnetz & Glasfaser, Apps & Service, MagentaTV), je zwei Linien.
--
-- Bleibt: die UGC-Linie. Sie trägt das ausgefüllte Briefing, Chat, PDF-Jobs, Liky-Vorschläge,
--   Produkte und Skripte; ihre Id bleibt, ihr Name verliert das " - UGC" (Casting und Konzept
--   ziehen den Namen über den Trigger sync_produktion_line_names nach).
-- Geht auf: die Influencer-Linie. Ihre Kooperationen (Videos, Verträge, Rechnungen hängen daran),
--   Casting-Einträge und Konzept-Ideen wandern in die UGC-Linie, danach werden ihr leeres
--   Konzept, ihr Casting und ihr Briefing gelöscht.
-- Tag: jede Kooperation bekommt vorher den Tag ihrer Herkunftslinie ("UGC" bzw. "Influencer",
--   bestehende Tag-Typen), alle anderen Tags bleiben.
-- Casting nach dem Zusammenführen: Ansicht der (größeren) Influencer-Liste mit allen Spalten,
--   liste_typ 'influencer' mit Instagram + TikTok, Reel + Story.
-- Verträge: vier Influencer-Verträge ohne produktion_id bekommen die der Kooperation (ADR 0058).
-- Produktion, Budget, Kampagne, Auftrag, Rechnungen, Verträge und Videos selbst bleiben unberührt.
-- Backup: backups/2026-12-07-telekom-aoc-linien-zusammenfuehren.json

BEGIN;

-- Reihenfolge der Spalten-Anker (custom_column_order): Einträge beider Seiten, je Spalte einmal
CREATE FUNCTION pg_temp.spalten_union(a jsonb, b jsonb) RETURNS jsonb LANGUAGE sql AS $f$
  SELECT CASE WHEN a IS NULL AND b IS NULL THEN NULL ELSE coalesce((
    SELECT jsonb_agg(e ORDER BY o)
    FROM (
      SELECT DISTINCT ON (key) e, o
      FROM (
        SELECT e, o, coalesce(e->>'id', e #>> '{}') AS key
        FROM jsonb_array_elements(coalesce(a, '[]'::jsonb)) WITH ORDINALITY AS x(e, o)
        UNION ALL
        SELECT e, o + 1000, coalesce(e->>'id', e #>> '{}')
        FROM jsonb_array_elements(coalesce(b, '[]'::jsonb)) WITH ORDINALITY AS x(e, o)
      ) u
      ORDER BY key, o
    ) dd
  ), '[]'::jsonb) END
$f$;

-- Kennzahlen, die sich durch das Umhängen nicht ändern dürfen
CREATE FUNCTION pg_temp.kennzahlen(k uuid) RETURNS jsonb LANGUAGE sql AS $f$
  SELECT jsonb_build_object(
    'kooperationen', (SELECT count(*) FROM kooperationen WHERE kampagne_id = k),
    'videos', (SELECT count(*) FROM kooperation_videos v JOIN kooperationen ko ON ko.id = v.kooperation_id WHERE ko.kampagne_id = k),
    'vertraege', (SELECT count(*) FROM vertraege WHERE kampagne_id = k),
    'vertrag_kooperation', (SELECT count(*) FROM vertrag_kooperation vk JOIN vertraege v ON v.id = vk.vertrag_id WHERE v.kampagne_id = k),
    'rechnungen', (SELECT count(*) FROM rechnung WHERE kampagne_id = k),
    'casting_eintraege', (SELECT count(*) FROM creator_auswahl_items i JOIN creator_auswahl ca ON ca.id = i.creator_auswahl_id WHERE ca.kampagne_id = k),
    'konzept_ideen', (SELECT count(*) FROM strategie_items i JOIN strategie s ON s.id = i.strategie_id WHERE s.kampagne_id = k),
    'skripte', (SELECT count(*) FROM skripte WHERE kampagne_id = k),
    'einkauf_gesamt', (SELECT coalesce(sum(einkaufspreis_gesamt), 0) FROM kooperationen WHERE kampagne_id = k),
    'verkauf_gesamt', (SELECT coalesce(sum(verkaufspreis_gesamt), 0) FROM kooperationen WHERE kampagne_id = k),
    'verbrauch', (SELECT jsonb_object_agg(v.produktion_id::text, v.budget_used) FROM produktion_verbrauch v JOIN produktion p ON p.id = v.produktion_id WHERE p.kampagne_id = k)
  )
$f$;

DO $$
DECLARE
  k constant uuid := 'e1a0c4c0-2979-4521-a100-0d571af076e5';
  tag_ugc uuid;
  tag_inf uuid;
  lin record;
  s_ca uuid; d_ca uuid; s_st uuid; d_st uuid;
  ca_offset integer; st_offset integer;
  n_ugc bigint; n_inf bigint;
  erster_lauf boolean;
  rest bigint;
  vor jsonb;
  nach jsonb;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM kampagne WHERE id = k) THEN
    RAISE NOTICE 'Kampagne % fehlt, nichts zu tun', k;
    RETURN;
  END IF;

  -- 0) Kennzahlen vorher. Das Team arbeitet live, deshalb keine festen Mengen, sondern
  --    Vergleich vorher/nachher innerhalb dieser Transaktion. Je Linie prüft die Schleife die Struktur.
  vor := pg_temp.kennzahlen(k);
  SELECT count(*) INTO n_ugc FROM kooperationen
   WHERE briefing_id IN ('3bf0ad6d-7894-4333-9127-6fe6342a8395', 'af818339-90f6-43ca-9483-ad53cbf2873f',
                         'd12990ba-b59e-47bd-b3d0-258e6561b027', '8d41de7a-6f60-4214-8f81-575e805c84c4');
  SELECT count(*) INTO n_inf FROM kooperationen
   WHERE briefing_id IN ('7cb19e96-157e-43e5-9393-14409a83fdd1', '8b0370cb-a43e-4396-8d30-3fabd389efb2',
                         '01a9a2af-53fe-4235-b356-c3d1a5119a21', '05b2d9d8-68d4-4a13-96f4-8130a3f631d1');
  erster_lauf := EXISTS (SELECT 1 FROM campaign_briefings WHERE id IN (
    '7cb19e96-157e-43e5-9393-14409a83fdd1', '8b0370cb-a43e-4396-8d30-3fabd389efb2',
    '01a9a2af-53fe-4235-b356-c3d1a5119a21', '05b2d9d8-68d4-4a13-96f4-8130a3f631d1'));

  -- Tag-Typen (global, nach Name)
  SELECT id INTO tag_ugc FROM kooperation_tag_typen WHERE name = 'UGC' ORDER BY created_at LIMIT 1;
  IF tag_ugc IS NULL THEN
    INSERT INTO kooperation_tag_typen (name) VALUES ('UGC') RETURNING id INTO tag_ugc;
  END IF;
  SELECT id INTO tag_inf FROM kooperation_tag_typen WHERE name = 'Influencer' ORDER BY created_at LIMIT 1;
  IF tag_inf IS NULL THEN
    INSERT INTO kooperation_tag_typen (name) VALUES ('Influencer') RETURNING id INTO tag_inf;
  END IF;

  FOR lin IN
    SELECT * FROM (VALUES
      ('55a7f9d1-de1f-4c96-819b-c6390b4b08c5'::uuid, '3bf0ad6d-7894-4333-9127-6fe6342a8395'::uuid, '7cb19e96-157e-43e5-9393-14409a83fdd1'::uuid),
      ('96e63e8e-8529-4b17-bdd8-b65e29408dcd'::uuid, 'af818339-90f6-43ca-9483-ad53cbf2873f'::uuid, '8b0370cb-a43e-4396-8d30-3fabd389efb2'::uuid),
      ('67cb2f29-abd1-4c4e-9ee0-c7289dbe10dd'::uuid, 'd12990ba-b59e-47bd-b3d0-258e6561b027'::uuid, '01a9a2af-53fe-4235-b356-c3d1a5119a21'::uuid),
      ('166c3b71-98d8-4d33-862f-aedb56cf9de5'::uuid, '8d41de7a-6f60-4214-8f81-575e805c84c4'::uuid, '05b2d9d8-68d4-4a13-96f4-8130a3f631d1'::uuid)
    ) AS t(produktion_id, ugc_id, inf_id)
  LOOP
    CONTINUE WHEN NOT EXISTS (SELECT 1 FROM campaign_briefings WHERE id = lin.inf_id);

    IF (SELECT count(*) FROM campaign_briefings
         WHERE id IN (lin.ugc_id, lin.inf_id) AND kampagne_id = k AND produktion_id = lin.produktion_id) <> 2
       OR (SELECT count(*) FROM creator_auswahl WHERE briefing_id IN (lin.ugc_id, lin.inf_id)) <> 2
       OR (SELECT count(*) FROM strategie WHERE briefing_id IN (lin.ugc_id, lin.inf_id)) <> 2 THEN
      RAISE EXCEPTION 'Produktion %: Linien, Casting oder Konzept stimmen nicht', lin.produktion_id;
    END IF;

    SELECT id INTO s_ca FROM creator_auswahl WHERE briefing_id = lin.ugc_id;
    SELECT id INTO d_ca FROM creator_auswahl WHERE briefing_id = lin.inf_id;
    SELECT id INTO s_st FROM strategie WHERE briefing_id = lin.ugc_id;
    SELECT id INTO d_st FROM strategie WHERE briefing_id = lin.inf_id;

    -- 1) Tag der Herkunftslinie, solange man die Kooperationen noch unterscheiden kann
    INSERT INTO kooperation_tags (kooperation_id, tag_id)
    SELECT id, tag_ugc FROM kooperationen WHERE briefing_id = lin.ugc_id
    ON CONFLICT DO NOTHING;
    INSERT INTO kooperation_tags (kooperation_id, tag_id)
    SELECT id, tag_inf FROM kooperationen WHERE briefing_id = lin.inf_id
    ON CONFLICT DO NOTHING;

    -- 2) Kooperationen (mit Videos, Verträgen, Rechnungen), Skripte, Produkte
    UPDATE kooperationen SET briefing_id = lin.ugc_id WHERE briefing_id = lin.inf_id;
    UPDATE skripte SET briefing_id = lin.ugc_id WHERE briefing_id = lin.inf_id;
    INSERT INTO campaign_briefing_produkt (briefing_id, produkt_id)
    SELECT lin.ugc_id, produkt_id FROM campaign_briefing_produkt WHERE briefing_id = lin.inf_id
    ON CONFLICT DO NOTHING;

    -- 3) Casting: Einträge hinten anhängen, Listenansicht der Influencer-Liste übernehmen
    SELECT coalesce(max(sortierung), 0) + 1 INTO ca_offset FROM creator_auswahl_items WHERE creator_auswahl_id = s_ca;
    UPDATE creator_auswahl_items
       SET creator_auswahl_id = s_ca, sortierung = coalesce(sortierung, 0) + ca_offset
     WHERE creator_auswahl_id = d_ca;

    UPDATE creator_auswahl s
       SET liste_typ = 'influencer',
           plattformen = 'instagram,tiktok',
           ig_formate = 'reel,story',
           tkp = coalesce(d.tkp, s.tkp),
           hidden_columns = coalesce(d.hidden_columns, s.hidden_columns),
           column_order = coalesce(d.column_order, s.column_order),
           custom_column_order = pg_temp.spalten_union(d.custom_column_order, s.custom_column_order)
      FROM creator_auswahl d
     WHERE s.id = s_ca AND d.id = d_ca;

    -- 4) Konzept: Ideen hinten anhängen
    SELECT coalesce(max(sortierung), 0) + 1 INTO st_offset FROM strategie_items WHERE strategie_id = s_st;
    UPDATE strategie_items
       SET strategie_id = s_st, sortierung = coalesce(sortierung, 0) + st_offset
     WHERE strategie_id = d_st;

    UPDATE strategie s
       SET hidden_columns = coalesce(s.hidden_columns, d.hidden_columns),
           column_order = coalesce(s.column_order, d.column_order),
           custom_column_order = pg_temp.spalten_union(d.custom_column_order, s.custom_column_order)
      FROM strategie d
     WHERE s.id = s_st AND d.id = d_st;

    -- 5) Keine Verweise mehr auf die aufgelöste Linie, sonst Abbruch (CASCADE/SET NULL würde still mitnehmen)
    SELECT
        (SELECT count(*) FROM kooperationen WHERE briefing_id = lin.inf_id)
      + (SELECT count(*) FROM skripte WHERE briefing_id = lin.inf_id)
      + (SELECT count(*) FROM einladung WHERE briefing_id = lin.inf_id)
      + (SELECT count(*) FROM einreichung WHERE briefing_id = lin.inf_id)
      + (SELECT count(*) FROM kundenbriefings WHERE briefing_id = lin.inf_id)
      + (SELECT count(*) FROM briefing_chat_messages WHERE briefing_id = lin.inf_id)
      + (SELECT count(*) FROM briefing_pdf_jobs WHERE briefing_id = lin.inf_id)
      + (SELECT count(*) FROM kampagne WHERE briefing_id = lin.inf_id)
      + (SELECT count(*) FROM creator_auswahl_items WHERE creator_auswahl_id = d_ca)
      + (SELECT count(*) FROM casting_vorschlag WHERE casting_id = d_ca)
      + (SELECT count(*) FROM casting_vorschlag_jobs WHERE casting_id = d_ca)
      + (SELECT count(*) FROM bewerbung WHERE creator_auswahl_id = d_ca)
      + (SELECT count(*) FROM creator_anfrage WHERE creator_auswahl_id = d_ca)
      + (SELECT count(*) FROM management_anfrage_link WHERE creator_auswahl_id = d_ca)
      + (SELECT count(*) FROM strategie_items WHERE strategie_id = d_st)
      + (SELECT count(*) FROM konzept_chat_messages WHERE strategie_id = d_st)
      + (SELECT count(*) FROM strategie_idee_jobs WHERE strategie_id = d_st)
    INTO rest;
    IF rest <> 0 THEN
      RAISE EXCEPTION 'Produktion %: noch % Verweise auf die Influencer-Linie', lin.produktion_id, rest;
    END IF;

    -- 6) Aufgelöste Linie löschen (Casting und Konzept verweisen mit RESTRICT aufeinander)
    UPDATE creator_auswahl SET strategie_id = NULL WHERE id = d_ca;
    UPDATE strategie SET creator_auswahl_id = NULL WHERE id = d_st;
    DELETE FROM creator_auswahl WHERE id = d_ca;
    DELETE FROM strategie WHERE id = d_st;
    DELETE FROM campaign_briefings WHERE id = lin.inf_id;

    -- 7) Name ohne " - UGC" (zieht Casting- und Konzept-Namen über den Trigger nach)
    UPDATE campaign_briefings
       SET aktivierung_name = regexp_replace(btrim(aktivierung_name), '\s*[-–]\s*UGC$', '')
     WHERE id = lin.ugc_id;
  END LOOP;

  -- 8) Verträge ohne Produktion: die der Kooperation
  UPDATE vertraege v
     SET produktion_id = ko.produktion_id
    FROM kooperationen ko
   WHERE ko.id = v.kooperation_id AND v.kampagne_id = k AND v.produktion_id IS NULL;

  -- 9) Nachbedingungen
  nach := pg_temp.kennzahlen(k);
  IF nach <> vor THEN
    RAISE EXCEPTION 'Kennzahlen nach dem Zusammenführen weichen ab: vorher % / nachher %', vor, nach;
  END IF;
  IF (SELECT count(*) FROM campaign_briefings WHERE kampagne_id = k) <> 4
     OR EXISTS (SELECT 1 FROM produktion p WHERE p.kampagne_id = k
                  AND (SELECT count(*) FROM campaign_briefings b WHERE b.produktion_id = p.id) <> 1)
     OR (SELECT count(*) FROM creator_auswahl WHERE kampagne_id = k) <> 4
     OR (SELECT count(*) FROM strategie WHERE kampagne_id = k) <> 4 THEN
    RAISE EXCEPTION 'Nachher: je Produktion muss genau eine Linie mit einem Casting und einem Konzept bleiben';
  END IF;
  IF EXISTS (SELECT 1 FROM kooperationen ko JOIN campaign_briefings b ON b.id = ko.briefing_id
              WHERE ko.kampagne_id = k AND b.produktion_id IS DISTINCT FROM ko.produktion_id) THEN
    RAISE EXCEPTION 'Nachher: Kooperation liegt in einer Linie einer anderen Produktion';
  END IF;
  IF erster_lauf AND (
     (SELECT count(*) FROM kooperation_tags kt JOIN kooperationen ko ON ko.id = kt.kooperation_id
       WHERE ko.kampagne_id = k AND kt.tag_id = tag_ugc) <> n_ugc
     OR (SELECT count(*) FROM kooperation_tags kt JOIN kooperationen ko ON ko.id = kt.kooperation_id
          WHERE ko.kampagne_id = k AND kt.tag_id = tag_inf) <> n_inf) THEN
    RAISE EXCEPTION 'Nachher: Tags UGC (%) / Influencer (%) stimmen nicht', n_ugc, n_inf;
  END IF;
  IF EXISTS (SELECT 1 FROM vertraege WHERE kampagne_id = k AND produktion_id IS NULL) THEN
    RAISE EXCEPTION 'Nachher: Vertrag ohne Produktion';
  END IF;
END $$;

COMMIT;
