-- Rolle archiv: ehemalige Mitarbeiter. Kein Lesen, kein Schreiben.
--
-- Viele Tabellen lassen jedes eingeloggte Konto lesen (*_select_authenticated).
-- Restriktive Policies schliessen archiv dort aus, analog zu agent_nur_lesen_*
-- in 20261015_rolle_agent.sql, zusaetzlich fuer SELECT.
--
-- Neue Tabellen mit Row Level Security brauchen dieselben vier Policies
-- archiv_kein_zugriff_select/insert/update/delete, sonst kann archiv dort lesen.

-- ============================================================================
-- 1. Erkennung
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_archiv()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.benutzer
    WHERE auth_user_id = (SELECT auth.uid())
      AND rolle = 'archiv'
  );
$function$;

-- ============================================================================
-- 2. Kein Zugriff auf bestehende Tabellen und Storage
-- ============================================================================

DO $do$
DECLARE
  t record;
BEGIN
  FOR t IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind IN ('r', 'p')
      AND c.relrowsecurity
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS archiv_kein_zugriff_select ON public.%I', t.relname);
    EXECUTE format('DROP POLICY IF EXISTS archiv_kein_zugriff_insert ON public.%I', t.relname);
    EXECUTE format('DROP POLICY IF EXISTS archiv_kein_zugriff_update ON public.%I', t.relname);
    EXECUTE format('DROP POLICY IF EXISTS archiv_kein_zugriff_delete ON public.%I', t.relname);
    EXECUTE format(
      'CREATE POLICY archiv_kein_zugriff_select ON public.%I AS RESTRICTIVE FOR SELECT TO public USING (NOT (SELECT public.is_archiv()))',
      t.relname
    );
    EXECUTE format(
      'CREATE POLICY archiv_kein_zugriff_insert ON public.%I AS RESTRICTIVE FOR INSERT TO public WITH CHECK (NOT (SELECT public.is_archiv()))',
      t.relname
    );
    EXECUTE format(
      'CREATE POLICY archiv_kein_zugriff_update ON public.%I AS RESTRICTIVE FOR UPDATE TO public USING (NOT (SELECT public.is_archiv()))',
      t.relname
    );
    EXECUTE format(
      'CREATE POLICY archiv_kein_zugriff_delete ON public.%I AS RESTRICTIVE FOR DELETE TO public USING (NOT (SELECT public.is_archiv()))',
      t.relname
    );
  END LOOP;
END
$do$;

-- Eigene Zeile bleibt lesbar, damit die Anmeldung den Hinweis zeigen kann.
-- Die Policy prueft den Aufrufer: Admins sehen archivierte Konten weiter.
DROP POLICY IF EXISTS archiv_kein_zugriff_select ON public.benutzer;
CREATE POLICY archiv_kein_zugriff_select ON public.benutzer
  AS RESTRICTIVE
  FOR SELECT
  TO public
  USING (
    NOT (SELECT public.is_archiv())
    OR auth_user_id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS archiv_kein_zugriff_select ON storage.objects;
DROP POLICY IF EXISTS archiv_kein_zugriff_insert ON storage.objects;
DROP POLICY IF EXISTS archiv_kein_zugriff_update ON storage.objects;
DROP POLICY IF EXISTS archiv_kein_zugriff_delete ON storage.objects;
CREATE POLICY archiv_kein_zugriff_select ON storage.objects
  AS RESTRICTIVE FOR SELECT TO public
  USING (NOT (SELECT public.is_archiv()));
CREATE POLICY archiv_kein_zugriff_insert ON storage.objects
  AS RESTRICTIVE FOR INSERT TO public
  WITH CHECK (NOT (SELECT public.is_archiv()));
CREATE POLICY archiv_kein_zugriff_update ON storage.objects
  AS RESTRICTIVE FOR UPDATE TO public
  USING (NOT (SELECT public.is_archiv()));
CREATE POLICY archiv_kein_zugriff_delete ON storage.objects
  AS RESTRICTIVE FOR DELETE TO public
  USING (NOT (SELECT public.is_archiv()));

-- ============================================================================
-- 3. Security-Definer-RPCs ohne eigene Rollenpruefung
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_unternehmen_folders()
RETURNS TABLE(id uuid, firmenname text, logo_url text, count bigint)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF (SELECT public.is_archiv()) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT u.id, u.firmenname::text, u.logo_url::text, count(v.id)
  FROM vertraege v
  JOIN unternehmen u ON u.id = v.kunde_unternehmen_id
  WHERE v.kunde_unternehmen_id IS NOT NULL
  GROUP BY u.id, u.firmenname, u.logo_url
  ORDER BY u.firmenname;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_vertrag_filter_options()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF (SELECT public.is_archiv()) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  RETURN (
    SELECT jsonb_build_object(
      'typ', COALESCE(
        (SELECT jsonb_agg(DISTINCT v.typ ORDER BY v.typ)
         FROM vertraege v
         WHERE v.typ IS NOT NULL),
        '[]'::jsonb
      ),
      'kunde_unternehmen_id', COALESCE(
        (SELECT jsonb_agg(jsonb_build_object('value', u.id, 'label', u.firmenname) ORDER BY u.firmenname)
         FROM unternehmen u
         WHERE u.id IN (SELECT DISTINCT kunde_unternehmen_id FROM vertraege WHERE kunde_unternehmen_id IS NOT NULL)),
        '[]'::jsonb
      ),
      'kampagne_id', COALESCE(
        (SELECT jsonb_agg(jsonb_build_object('value', k.id, 'label', COALESCE(k.eigener_name, k.kampagnenname)) ORDER BY COALESCE(k.eigener_name, k.kampagnenname))
         FROM kampagne k
         WHERE k.id IN (SELECT DISTINCT kampagne_id FROM vertraege WHERE kampagne_id IS NOT NULL)),
        '[]'::jsonb
      ),
      'creator_id', COALESCE(
        (SELECT jsonb_agg(jsonb_build_object('value', c.id, 'label', TRIM(c.vorname || ' ' || COALESCE(c.nachname, ''))) ORDER BY c.vorname)
         FROM creator c
         WHERE c.id IN (SELECT DISTINCT creator_id FROM vertraege WHERE creator_id IS NOT NULL)),
        '[]'::jsonb
      )
    )
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.increment_po_counter()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  new_value integer;
BEGIN
  IF (SELECT public.is_archiv()) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  UPDATE po_counter
  SET current_value = current_value + 1, updated_at = NOW()
  WHERE counter_name = 'gesamt_po'
  RETURNING current_value INTO new_value;
  RETURN new_value;
END;
$function$;

CREATE OR REPLACE FUNCTION public.check_creator_duplicate(p_vorname text, p_nachname text, p_exclude_id uuid DEFAULT NULL::uuid)
RETURNS TABLE(is_duplicate boolean, similar_entries jsonb)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_vorname_normalized text;
  v_nachname_normalized text;
  v_exact_match boolean;
  v_similar jsonb;
BEGIN
  IF (SELECT public.is_archiv()) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  v_vorname_normalized := lower(trim(p_vorname));
  v_nachname_normalized := lower(trim(p_nachname));

  SELECT count(*) > 0 INTO v_exact_match
  FROM creator
  WHERE (
    (lower(trim(vorname)) = v_vorname_normalized AND lower(trim(nachname)) = v_nachname_normalized)
    OR (lower(trim(vorname)) = v_nachname_normalized AND lower(trim(nachname)) = v_vorname_normalized)
  )
  AND (p_exclude_id IS NULL OR id != p_exclude_id);

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', id,
        'vorname', vorname,
        'nachname', nachname,
        'instagram', instagram,
        'mail', mail
      )
    ),
    '[]'::jsonb
  ) INTO v_similar
  FROM creator
  WHERE (
    (lower(trim(vorname)) = v_vorname_normalized AND lower(trim(nachname)) = v_nachname_normalized)
    OR (lower(trim(vorname)) = v_nachname_normalized AND lower(trim(nachname)) = v_vorname_normalized)
  )
  AND (p_exclude_id IS NULL OR id != p_exclude_id);

  RETURN QUERY SELECT v_exact_match, v_similar;
END;
$function$;

CREATE OR REPLACE FUNCTION public.check_marke_duplicate(p_markenname text, p_exclude_id uuid DEFAULT NULL::uuid)
RETURNS TABLE(is_duplicate boolean, similar_entries jsonb)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_normalized_name text;
  v_exact_match boolean;
  v_similar jsonb;
BEGIN
  IF (SELECT public.is_archiv()) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  v_normalized_name := lower(trim(p_markenname));

  SELECT count(*) > 0 INTO v_exact_match
  FROM marke
  WHERE lower(trim(markenname)) = v_normalized_name
    AND (p_exclude_id IS NULL OR id != p_exclude_id);

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', m.id,
        'markenname', m.markenname,
        'unternehmen_id', m.unternehmen_id,
        'unternehmen_name', u.firmenname
      )
    ),
    '[]'::jsonb
  ) INTO v_similar
  FROM marke m
  LEFT JOIN unternehmen u ON u.id = m.unternehmen_id
  WHERE lower(trim(m.markenname)) = v_normalized_name
    AND (p_exclude_id IS NULL OR m.id != p_exclude_id);

  RETURN QUERY SELECT v_exact_match, v_similar;
END;
$function$;

CREATE OR REPLACE FUNCTION public.check_unternehmen_duplicate(p_firmenname text, p_exclude_id uuid DEFAULT NULL::uuid)
RETURNS TABLE(is_duplicate boolean, similar_entries jsonb)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_normalized_name text;
  v_exact_match boolean;
  v_similar jsonb;
BEGIN
  IF (SELECT public.is_archiv()) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  v_normalized_name := lower(trim(p_firmenname));

  SELECT count(*) > 0 INTO v_exact_match
  FROM unternehmen
  WHERE lower(trim(firmenname)) = v_normalized_name
    AND (p_exclude_id IS NULL OR id != p_exclude_id);

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', id,
        'firmenname', firmenname,
        'webseite', webseite
      )
    ),
    '[]'::jsonb
  ) INTO v_similar
  FROM unternehmen
  WHERE lower(trim(firmenname)) = v_normalized_name
    AND (p_exclude_id IS NULL OR id != p_exclude_id);

  RETURN QUERY SELECT v_exact_match, v_similar;
END;
$function$;

-- ============================================================================
-- 4. Sitzungen beenden, sobald ein Konto archiviert wird
-- ============================================================================

CREATE OR REPLACE FUNCTION public.archiv_sitzungen_beenden()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.auth_user_id IS NOT NULL THEN
    DELETE FROM auth.sessions WHERE user_id = NEW.auth_user_id;
  END IF;
  RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.archiv_sitzungen_beenden() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS archiv_sitzungen_beenden ON public.benutzer;
CREATE TRIGGER archiv_sitzungen_beenden
  AFTER UPDATE OF rolle ON public.benutzer
  FOR EACH ROW
  WHEN (NEW.rolle = 'archiv' AND OLD.rolle IS DISTINCT FROM 'archiv')
  EXECUTE FUNCTION public.archiv_sitzungen_beenden();

-- ============================================================================
-- 5. Die acht ehemaligen Mitarbeiter
-- ============================================================================

DO $do$
DECLARE
  n integer;
BEGIN
  UPDATE public.benutzer AS b
  SET rolle = 'archiv',
      freigeschaltet = false,
      zugriffsrechte = NULL
  FROM (VALUES
    ('16595212-0d87-409c-a7d4-726df71b7169'::uuid, 'Vanessa Ziggel'),
    ('8dd78df1-1818-4f94-87f3-e0b310343187'::uuid, 'Rebecca Hahn'),
    ('8b699e82-6597-46d7-a2ae-926aa902d04d'::uuid, 'Michelle Steinhauer'),
    ('1b753e87-8f67-4095-8b94-4b60347c314a'::uuid, 'Elma Placo'),
    ('8651b586-f31a-44b6-883b-4ae2122eecb2'::uuid, 'Alina Zaborovska'),
    ('39dfed99-daa4-4e88-906b-34b92154cb1a'::uuid, 'Ruwen Rosenberg'),
    ('1c7d77c3-ca1f-44eb-98e3-4b0be7f4469d'::uuid, 'Mona Hariri'),
    ('a036a131-ad73-4da3-9092-46722281ddbf'::uuid, 'Katrin Balke')
  ) AS soll(id, name)
  WHERE b.id = soll.id
    AND b.name = soll.name
    AND b.rolle IN ('mitarbeiter', 'archiv');

  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 8 THEN
    RAISE EXCEPTION 'Archiv-Umstellung: % Konten statt 8', n;
  END IF;
END
$do$;

DELETE FROM public.user_permissions
WHERE user_id IN (
  '16595212-0d87-409c-a7d4-726df71b7169',
  '8dd78df1-1818-4f94-87f3-e0b310343187',
  '8b699e82-6597-46d7-a2ae-926aa902d04d',
  '1b753e87-8f67-4095-8b94-4b60347c314a',
  '8651b586-f31a-44b6-883b-4ae2122eecb2',
  '39dfed99-daa4-4e88-906b-34b92154cb1a',
  '1c7d77c3-ca1f-44eb-98e3-4b0be7f4469d',
  'a036a131-ad73-4da3-9092-46722281ddbf'
);
