-- Skript-Dokument (ADR 0062): Kunden und Share-Gaeste mit Bearbeiten-Recht
-- (list_shares.rechte = 'feedback') duerfen Bilder in die Freien Bloecke
-- einfuegen, die Breite ihrer eigenen Bilder aendern und sie wieder entfernen.
-- Alles andere an den Bloecken bleibt beim Team.
--
--   * Eigene Bilder tragen extern = true; nur diese duerfen Kunde/Gast anfassen.
--   * Kein direktes UPDATE auf skripte: die RPCs arbeiten auf dem aktuellen
--     DB-Stand (FOR UPDATE), zaehlen dokument_bloecke_rev hoch und schreiben
--     eine Info-Zeile in skript_kommentare. Team-Bloecke koennen so nicht
--     ueberschrieben werden.
--   * Storage: Upload nach skript-bilder/<skript_id>/... fuer Kunde/Gast mit
--     Schreibrecht am Skript. Gast-JWTs tragen role = 'anon'.
--   * Die Datei bleibt beim Entfernen im Bucket (DELETE bleibt Staff).
--
-- Rollback:
--   DROP POLICY IF EXISTS "skript_bilder_insert_extern" ON storage.objects;
--   DROP FUNCTION IF EXISTS public.skript_extern_bild_einfuegen(uuid, text, integer, integer, text);
--   DROP FUNCTION IF EXISTS public.skript_extern_bild_breite(uuid, text, text);
--   DROP FUNCTION IF EXISTS public.skript_extern_bild_entfernen(uuid, text);
--   DROP FUNCTION IF EXISTS public.skript_extern_info(uuid, text);
--   DROP FUNCTION IF EXISTS public.skript_extern_darf_schreiben_pfad(text);
--   DROP FUNCTION IF EXISTS public.skript_extern_darf_schreiben(uuid);

BEGIN;

-- ============================================================
-- Schreibrecht Kunde / Gast
-- ============================================================

CREATE OR REPLACE FUNCTION public.skript_extern_darf_schreiben(p_skript_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE((SELECT can_gast_access_skript(p_skript_id, true)), false)
    OR COALESCE((
      SELECT can_kunde_access_skript(s.unternehmen_id, s.marke_id, s.kampagne_id)
      FROM skripte s
      WHERE s.id = p_skript_id
    ), false);
$$;

-- Storage-Pfad: erster Ordner ist die Skript-ID; alles andere ist kein Schreibrecht.
CREATE OR REPLACE FUNCTION public.skript_extern_darf_schreiben_pfad(p_ordner text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT CASE
    WHEN p_ordner ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      THEN skript_extern_darf_schreiben(p_ordner::uuid)
    ELSE false
  END;
$$;

REVOKE EXECUTE ON FUNCTION public.skript_extern_darf_schreiben(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.skript_extern_darf_schreiben_pfad(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.skript_extern_darf_schreiben(uuid) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.skript_extern_darf_schreiben_pfad(text) TO anon, authenticated, service_role;

DROP POLICY IF EXISTS "skript_bilder_insert_extern" ON storage.objects;
CREATE POLICY "skript_bilder_insert_extern" ON storage.objects
  FOR INSERT TO anon, authenticated
  WITH CHECK (
    bucket_id = 'skript-bilder'
    AND (SELECT public.skript_extern_darf_schreiben_pfad((storage.foldername(name))[1]))
  );

-- ============================================================
-- Info-Zeile im Feedback-Verlauf
--   Kunde: created_by = benutzer; Gast: NULL, der Trigger setzt Autor und
--   guest_participant_id aus dem Gast-JWT (wie save_skript_gast_aenderung).
-- ============================================================

CREATE OR REPLACE FUNCTION public.skript_extern_info(p_skript_id uuid, p_text text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  INSERT INTO public.skript_kommentare (
    skript_id, parent_id, sektion, ist_visuell, inhalt, typ, created_by
  ) VALUES (
    p_skript_id,
    NULL,
    'gesamt',
    false,
    p_text,
    'aenderung',
    CASE WHEN NULLIF(auth.jwt() ->> 'share_id', '') IS NULL
      THEN (SELECT get_current_benutzer_id())
      ELSE NULL
    END
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.skript_extern_info(uuid, text) FROM PUBLIC, anon, authenticated;

-- ============================================================
-- Bild einfuegen
-- ============================================================

CREATE OR REPLACE FUNCTION public.skript_extern_bild_einfuegen(
  p_skript_id uuid,
  p_pfad text,
  p_breite_px integer DEFAULT NULL,
  p_hoehe_px integer DEFAULT NULL,
  p_nach_id text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_bloecke jsonb;
  v_rev integer;
  v_block jsonb;
  v_neu jsonb;
BEGIN
  IF (SELECT skript_extern_darf_schreiben(p_skript_id)) IS NOT TRUE THEN
    RAISE EXCEPTION 'Kein Schreibzugriff auf dieses Skript';
  END IF;

  IF p_pfad IS NULL
     OR p_pfad !~ ('^' || p_skript_id::text || '/[0-9a-f-]{36}\.(png|jpg|webp)$') THEN
    RAISE EXCEPTION 'Ungueltiger Bildpfad';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM storage.objects WHERE bucket_id = 'skript-bilder' AND name = p_pfad
  ) THEN
    RAISE EXCEPTION 'Bild nicht gefunden';
  END IF;

  SELECT dokument_bloecke, dokument_bloecke_rev INTO v_bloecke, v_rev
  FROM public.skripte WHERE id = p_skript_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Skript nicht gefunden';
  END IF;

  IF v_bloecke IS NULL OR jsonb_array_length(v_bloecke) = 0 THEN
    v_bloecke := jsonb_build_array(jsonb_build_object('id', 'skript-tabelle', 'typ', 'skript_tabelle'));
  END IF;

  v_block := jsonb_build_object(
    'id', gen_random_uuid()::text,
    'typ', 'bild',
    'pfad', p_pfad,
    'breite', 'mittel',
    'unterschrift', '',
    'intern', false,
    'extern', true
  );
  IF p_breite_px > 0 AND p_hoehe_px > 0 THEN
    v_block := v_block || jsonb_build_object('breite_px', p_breite_px, 'hoehe_px', p_hoehe_px);
  END IF;

  WITH e AS (
    SELECT b, ord FROM jsonb_array_elements(v_bloecke) WITH ORDINALITY AS t(b, ord)
  )
  SELECT jsonb_agg(x.b ORDER BY x.o) INTO v_neu
  FROM (
    SELECT b, ord::numeric AS o FROM e
    UNION ALL
    SELECT v_block, COALESCE(
      (SELECT ord FROM e WHERE e.b ->> 'id' = p_nach_id LIMIT 1),
      (SELECT max(ord) FROM e)
    ) + 0.5
  ) x;

  UPDATE public.skripte
     SET dokument_bloecke = v_neu, dokument_bloecke_rev = v_rev + 1
   WHERE id = p_skript_id;

  PERFORM skript_extern_info(p_skript_id, 'Bild hinzugefügt');

  RETURN jsonb_build_object('bloecke', v_neu, 'rev', v_rev + 1);
END;
$$;

-- ============================================================
-- Breite eines eigenen Bildes
-- ============================================================

CREATE OR REPLACE FUNCTION public.skript_extern_bild_breite(
  p_skript_id uuid,
  p_block_id text,
  p_breite text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_bloecke jsonb;
  v_rev integer;
  v_neu jsonb;
BEGIN
  IF (SELECT skript_extern_darf_schreiben(p_skript_id)) IS NOT TRUE THEN
    RAISE EXCEPTION 'Kein Schreibzugriff auf dieses Skript';
  END IF;
  IF p_breite IS NULL OR p_breite NOT IN ('klein', 'mittel', 'voll') THEN
    RAISE EXCEPTION 'Ungueltige Bildbreite';
  END IF;

  SELECT dokument_bloecke, dokument_bloecke_rev INTO v_bloecke, v_rev
  FROM public.skripte WHERE id = p_skript_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Skript nicht gefunden';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(COALESCE(v_bloecke, '[]'::jsonb)) b
    WHERE b ->> 'id' = p_block_id AND b ->> 'typ' = 'bild' AND (b ->> 'extern')::boolean IS TRUE
  ) THEN
    RAISE EXCEPTION 'Nur eigene Bilder sind änderbar';
  END IF;

  SELECT jsonb_agg(
    CASE WHEN b ->> 'id' = p_block_id THEN b || jsonb_build_object('breite', p_breite) ELSE b END
    ORDER BY ord
  ) INTO v_neu
  FROM jsonb_array_elements(v_bloecke) WITH ORDINALITY AS t(b, ord);

  UPDATE public.skripte
     SET dokument_bloecke = v_neu, dokument_bloecke_rev = v_rev + 1
   WHERE id = p_skript_id;

  RETURN jsonb_build_object('bloecke', v_neu, 'rev', v_rev + 1);
END;
$$;

-- ============================================================
-- Eigenes Bild entfernen
-- ============================================================

CREATE OR REPLACE FUNCTION public.skript_extern_bild_entfernen(
  p_skript_id uuid,
  p_block_id text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_bloecke jsonb;
  v_rev integer;
  v_neu jsonb;
BEGIN
  IF (SELECT skript_extern_darf_schreiben(p_skript_id)) IS NOT TRUE THEN
    RAISE EXCEPTION 'Kein Schreibzugriff auf dieses Skript';
  END IF;

  SELECT dokument_bloecke, dokument_bloecke_rev INTO v_bloecke, v_rev
  FROM public.skripte WHERE id = p_skript_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Skript nicht gefunden';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(COALESCE(v_bloecke, '[]'::jsonb)) b
    WHERE b ->> 'id' = p_block_id AND b ->> 'typ' = 'bild' AND (b ->> 'extern')::boolean IS TRUE
  ) THEN
    RAISE EXCEPTION 'Nur eigene Bilder sind entfernbar';
  END IF;

  SELECT jsonb_agg(b ORDER BY ord) INTO v_neu
  FROM jsonb_array_elements(v_bloecke) WITH ORDINALITY AS t(b, ord)
  WHERE b ->> 'id' <> p_block_id;

  -- Nur noch die Skript-Tabelle: NULL wie vor dem Dokument (fuerSpeichern im Client).
  IF v_neu IS NULL OR NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_neu) b WHERE b ->> 'typ' <> 'skript_tabelle'
  ) THEN
    v_neu := NULL;
  END IF;

  UPDATE public.skripte
     SET dokument_bloecke = v_neu, dokument_bloecke_rev = v_rev + 1
   WHERE id = p_skript_id;

  PERFORM skript_extern_info(p_skript_id, 'Bild entfernt');

  RETURN jsonb_build_object('bloecke', v_neu, 'rev', v_rev + 1);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.skript_extern_bild_einfuegen(uuid, text, integer, integer, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.skript_extern_bild_breite(uuid, text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.skript_extern_bild_entfernen(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.skript_extern_bild_einfuegen(uuid, text, integer, integer, text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.skript_extern_bild_breite(uuid, text, text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.skript_extern_bild_entfernen(uuid, text) TO anon, authenticated, service_role;

COMMIT;
