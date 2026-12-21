-- Änderungsprotokoll am Creator (Glossar „Änderungsprotokoll“, PRD Creator-Dashboard 4)
-- Ein Eintrag je Speichern, aus dem Creator-Dashboard und aus dem CRM. Trigger an creator,
-- creator_branchen und creator_besitz schreiben alt und neu je Feld. Das CRM speichert Branchen
-- und Besitz in mehreren Anfragen (löschen, neu einfügen): Änderungen derselben Person innerhalb
-- von 30 Sekunden landen deshalb im selben Eintrag, ein Feld ohne Unterschied fällt wieder heraus.
-- Das Dashboard speichert über creator_dashboard_speichern in einer Transaktion,
-- „Wiederherstellen“ setzt über creator_aenderung_wiederherstellen ein Feld zurück.

BEGIN;

ALTER TABLE public.besitz
  ADD COLUMN IF NOT EXISTS angelegt_von_creator_id uuid REFERENCES public.creator(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.besitz.angelegt_von_creator_id IS
  'Creator, der den Eintrag im Creator-Dashboard angelegt hat (dort als „eigener“ markiert). Leer bei Einträgen des Teams.';

CREATE TABLE IF NOT EXISTS public.creator_aenderung (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES public.creator(id) ON DELETE CASCADE,
  quelle text NOT NULL CHECK (quelle IN ('dashboard', 'crm')),
  von_name text NOT NULL,
  von_benutzer_id uuid REFERENCES public.benutzer(id) ON DELETE SET NULL,
  txid bigint NOT NULL DEFAULT txid_current(),
  felder jsonb NOT NULL DEFAULT '{}'::jsonb,
  wiederhergestellt_aus uuid REFERENCES public.creator_aenderung(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  aktualisiert_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.creator_aenderung IS
  'Änderungsprotokoll: ein Eintrag je Speichern der Stammdaten. felder = { feld: { alt, neu } }, Felder wie private.creator_protokoll_spalten() plus branchen und besitz ([{ id, name }]).';

CREATE INDEX IF NOT EXISTS creator_aenderung_creator_idx ON public.creator_aenderung (creator_id, created_at DESC);

ALTER TABLE public.creator_aenderung ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS creator_aenderung_select_staff ON public.creator_aenderung;
CREATE POLICY creator_aenderung_select_staff ON public.creator_aenderung
  FOR SELECT TO authenticated USING ((SELECT public.is_admin_or_mitarbeiter()));

-- Felder des Protokolls und ihre Spalten. Spiegel: supabase/functions/_shared/stammdaten/felder.ts
CREATE OR REPLACE FUNCTION private.creator_protokoll_spalten()
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT '{
    "mail": ["mail"],
    "telefon": ["telefonnummer"],
    "lieferadresse": ["lieferadresse_strasse", "lieferadresse_hausnummer", "lieferadresse_plz", "lieferadresse_stadt", "lieferadresse_land"],
    "rechnungsadresse": ["rechnungsadresse_abweichend", "rechnungsadresse_strasse", "rechnungsadresse_hausnummer", "rechnungsadresse_plz", "rechnungsadresse_stadt", "rechnungsadresse_land"],
    "geburtsdatum": ["geburtsdatum"],
    "kinder": ["hat_kinder", "kinder_beschreibung"],
    "haustier": ["hat_haustier", "haustier_beschreibung"],
    "instagram": ["instagram"],
    "tiktok": ["tiktok"]
  }'::jsonb
$$;

-- Wert eines Felds aus einer Zeile; leerer Text zählt wie leer
CREATE OR REPLACE FUNCTION private.creator_protokoll_wert(p_zeile jsonb, p_spalten jsonb)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT coalesce(jsonb_object_agg(s, CASE
    WHEN p_zeile -> s IS NULL OR p_zeile -> s = '""'::jsonb THEN 'null'::jsonb
    ELSE p_zeile -> s
  END), '{}'::jsonb)
  FROM jsonb_array_elements_text(p_spalten) s
$$;

-- Branchen oder Besitz als [{ id, name }], nach Name sortiert
CREATE OR REPLACE FUNCTION private.creator_protokoll_liste(p_feld text, p_ids uuid[])
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name) ORDER BY lower(x.name), x.id), '[]'::jsonb)
  FROM (
    SELECT b.id, b.name::text AS name FROM public.branchen_creator b WHERE p_feld = 'branchen' AND b.id = ANY (p_ids)
    UNION ALL
    SELECT s.id, s.name FROM public.besitz s WHERE p_feld = 'besitz' AND s.id = ANY (p_ids)
  ) x
$$;

-- Eine Änderung in den passenden Eintrag schreiben. Wer: app.aenderung_von (Dashboard) oder der
-- angemeldete Mitarbeiter, sonst „System“. app.aenderung_neu = 'on' fasst nur innerhalb der
-- Transaktion zusammen (Dashboard, Wiederherstellen), app.aenderung_aus verweist auf den Ursprung.
CREATE OR REPLACE FUNCTION private.creator_aenderung_merken(p_creator uuid, p_feld text, p_alt jsonb, p_neu jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_quelle text := coalesce(nullif(current_setting('app.aenderung_quelle', true), ''), 'crm');
  v_von text := nullif(current_setting('app.aenderung_von', true), '');
  v_nur_transaktion boolean := coalesce(current_setting('app.aenderung_neu', true), '') = 'on';
  v_aus uuid := nullif(current_setting('app.aenderung_aus', true), '')::uuid;
  v_benutzer uuid;
  v_eintrag record;
  v_alt jsonb;
  v_felder jsonb;
BEGIN
  IF p_alt IS NOT DISTINCT FROM p_neu THEN
    RETURN;
  END IF;
  -- Anlegen ist keine Änderung: das CRM setzt Branchen und Besitz direkt nach dem Insert
  IF NOT EXISTS (
    SELECT 1 FROM public.creator c WHERE c.id = p_creator AND (c.created_at IS NULL OR c.created_at < now() - interval '30 seconds')
  ) THEN
    RETURN;
  END IF;

  IF v_quelle = 'crm' THEN
    v_benutzer := public.get_current_benutzer_id();
  END IF;
  IF v_von IS NULL AND v_benutzer IS NOT NULL THEN
    SELECT coalesce(nullif(trim(b.name), ''), nullif(trim(concat_ws(' ', b.vorname, b.nachname)), ''), b.email)
      INTO v_von
      FROM public.benutzer b WHERE b.id = v_benutzer;
  END IF;
  v_von := coalesce(v_von, 'System');

  SELECT a.id, a.felder INTO v_eintrag
  FROM public.creator_aenderung a
  WHERE a.creator_id = p_creator
    AND a.quelle = v_quelle
    AND a.von_name = v_von
    AND a.von_benutzer_id IS NOT DISTINCT FROM v_benutzer
    AND (
      a.txid = txid_current()
      OR (NOT v_nur_transaktion AND a.wiederhergestellt_aus IS NULL AND a.aktualisiert_at > now() - interval '30 seconds')
    )
  ORDER BY a.aktualisiert_at DESC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.creator_aenderung (creator_id, quelle, von_name, von_benutzer_id, felder, wiederhergestellt_aus)
    VALUES (p_creator, v_quelle, v_von, v_benutzer, jsonb_build_object(p_feld, jsonb_build_object('alt', p_alt, 'neu', p_neu)), v_aus);
    RETURN;
  END IF;

  v_alt := coalesce(v_eintrag.felder -> p_feld -> 'alt', p_alt);
  IF v_alt = p_neu THEN
    v_felder := v_eintrag.felder - p_feld;
  ELSE
    v_felder := v_eintrag.felder || jsonb_build_object(p_feld, jsonb_build_object('alt', v_alt, 'neu', p_neu));
  END IF;

  IF v_felder = '{}'::jsonb THEN
    DELETE FROM public.creator_aenderung WHERE id = v_eintrag.id;
  ELSE
    UPDATE public.creator_aenderung SET felder = v_felder, aktualisiert_at = now() WHERE id = v_eintrag.id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION private.creator_protokoll_stammdaten()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_alt jsonb := to_jsonb(OLD);
  v_neu jsonb := to_jsonb(NEW);
  v_feld text;
  v_spalten jsonb;
BEGIN
  FOR v_feld, v_spalten IN SELECT key, value FROM jsonb_each(private.creator_protokoll_spalten()) LOOP
    PERFORM private.creator_aenderung_merken(
      NEW.id, v_feld,
      private.creator_protokoll_wert(v_alt, v_spalten),
      private.creator_protokoll_wert(v_neu, v_spalten)
    );
  END LOOP;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS creator_aenderungsprotokoll ON public.creator;
CREATE TRIGGER creator_aenderungsprotokoll
  AFTER UPDATE OF mail, telefonnummer,
    lieferadresse_strasse, lieferadresse_hausnummer, lieferadresse_plz, lieferadresse_stadt, lieferadresse_land,
    rechnungsadresse_abweichend, rechnungsadresse_strasse, rechnungsadresse_hausnummer, rechnungsadresse_plz,
    rechnungsadresse_stadt, rechnungsadresse_land,
    geburtsdatum, hat_kinder, kinder_beschreibung, hat_haustier, haustier_beschreibung, instagram, tiktok
  ON public.creator
  FOR EACH ROW EXECUTE FUNCTION private.creator_protokoll_stammdaten();

CREATE OR REPLACE FUNCTION private.creator_protokoll_zuordnung()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_feld text := CASE WHEN TG_TABLE_NAME = 'creator_branchen' THEN 'branchen' ELSE 'besitz' END;
  v_zeile jsonb := CASE WHEN TG_OP = 'DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
  v_creator uuid := (v_zeile ->> 'creator_id')::uuid;
  v_id uuid := (v_zeile ->> CASE WHEN v_feld = 'branchen' THEN 'branche_id' ELSE 'besitz_id' END)::uuid;
  v_jetzt uuid[];
  v_vorher uuid[];
BEGIN
  IF v_feld = 'branchen' THEN
    SELECT coalesce(array_agg(DISTINCT cb.branche_id), '{}') INTO v_jetzt
      FROM public.creator_branchen cb WHERE cb.creator_id = v_creator;
  ELSE
    SELECT coalesce(array_agg(DISTINCT cb.besitz_id), '{}') INTO v_jetzt
      FROM public.creator_besitz cb WHERE cb.creator_id = v_creator;
  END IF;
  v_vorher := CASE WHEN TG_OP = 'DELETE' THEN array_append(v_jetzt, v_id) ELSE array_remove(v_jetzt, v_id) END;
  PERFORM private.creator_aenderung_merken(
    v_creator, v_feld,
    private.creator_protokoll_liste(v_feld, v_vorher),
    private.creator_protokoll_liste(v_feld, v_jetzt)
  );
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS creator_branchen_aenderungsprotokoll ON public.creator_branchen;
CREATE TRIGGER creator_branchen_aenderungsprotokoll
  AFTER INSERT OR DELETE ON public.creator_branchen
  FOR EACH ROW EXECUTE FUNCTION private.creator_protokoll_zuordnung();

DROP TRIGGER IF EXISTS creator_besitz_aenderungsprotokoll ON public.creator_besitz;
CREATE TRIGGER creator_besitz_aenderungsprotokoll
  AFTER INSERT OR DELETE ON public.creator_besitz
  FOR EACH ROW EXECUTE FUNCTION private.creator_protokoll_zuordnung();

-- Speichern aus dem Creator-Dashboard (nur Service Role, über die Edge Function creator-dashboard).
-- p_werte enthält nur Spalten aus private.creator_protokoll_spalten(), schon geprüft und normalisiert.
-- p_branchen bzw. p_besitz NULL lässt die Zuordnung unverändert. p_besitz_neu legt fehlende Einträge an.
CREATE OR REPLACE FUNCTION public.creator_dashboard_speichern(
  p_creator uuid,
  p_werte jsonb,
  p_branchen uuid[],
  p_besitz uuid[],
  p_besitz_neu text[],
  p_von text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_set text;
  v_name text;
  v_id uuid;
  v_besitz uuid[] := coalesce(p_besitz, '{}');
BEGIN
  PERFORM set_config('app.aenderung_quelle', 'dashboard', true);
  PERFORM set_config('app.aenderung_von', coalesce(nullif(trim(p_von), ''), 'Creator-Dashboard'), true);
  PERFORM set_config('app.aenderung_neu', 'on', true);

  SELECT string_agg(format('%I = r.%I', s, s), ', ') INTO v_set
  FROM jsonb_each(private.creator_protokoll_spalten()) f, jsonb_array_elements_text(f.value) s
  WHERE coalesce(p_werte, '{}'::jsonb) ? s;

  IF v_set IS NOT NULL THEN
    EXECUTE format(
      'UPDATE public.creator c SET %s, updated_at = now() FROM jsonb_populate_record(NULL::public.creator, $1) r WHERE c.id = $2',
      v_set
    ) USING p_werte, p_creator;
  END IF;

  FOREACH v_name IN ARRAY coalesce(p_besitz_neu, '{}'::text[]) LOOP
    v_name := left(regexp_replace(trim(v_name), '\s+', ' ', 'g'), 60);
    CONTINUE WHEN v_name = '';
    SELECT s.id INTO v_id FROM public.besitz s WHERE lower(s.name) = lower(v_name) LIMIT 1;
    IF v_id IS NULL THEN
      INSERT INTO public.besitz (name, angelegt_von_creator_id) VALUES (v_name, p_creator) RETURNING id INTO v_id;
    END IF;
    v_besitz := array_append(v_besitz, v_id);
  END LOOP;

  IF p_branchen IS NOT NULL THEN
    DELETE FROM public.creator_branchen WHERE creator_id = p_creator AND NOT (branche_id = ANY (p_branchen));
    INSERT INTO public.creator_branchen (creator_id, branche_id)
      SELECT p_creator, b.id FROM public.branchen_creator b WHERE b.id = ANY (p_branchen)
      ON CONFLICT DO NOTHING;
  END IF;

  IF p_besitz IS NOT NULL THEN
    DELETE FROM public.creator_besitz WHERE creator_id = p_creator AND NOT (besitz_id = ANY (v_besitz));
  END IF;
  IF p_besitz IS NOT NULL OR p_besitz_neu IS NOT NULL THEN
    INSERT INTO public.creator_besitz (creator_id, besitz_id)
      SELECT p_creator, s.id FROM public.besitz s WHERE s.id = ANY (v_besitz)
      ON CONFLICT DO NOTHING;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.creator_dashboard_speichern(uuid, jsonb, uuid[], uuid[], text[], text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.creator_dashboard_speichern(uuid, jsonb, uuid[], uuid[], text[], text) TO service_role;

-- „Wiederherstellen“ im CRM: setzt ein Feld auf den alten Wert eines Eintrags und schreibt dabei
-- selbst einen neuen Eintrag (mit Verweis auf den Ursprung).
CREATE OR REPLACE FUNCTION public.creator_aenderung_wiederherstellen(p_eintrag uuid, p_feld text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_eintrag record;
  v_alt jsonb;
  v_spalten jsonb;
  v_set text;
  v_ids uuid[];
BEGIN
  IF NOT public.is_admin_or_mitarbeiter() OR public.is_agent() OR public.is_archiv() THEN
    RAISE EXCEPTION 'Nur Mitarbeiter können Stammdaten wiederherstellen.' USING ERRCODE = '42501';
  END IF;

  SELECT a.creator_id, a.felder INTO v_eintrag FROM public.creator_aenderung a WHERE a.id = p_eintrag;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Diesen Eintrag gibt es nicht mehr.' USING ERRCODE = 'P0002';
  END IF;
  v_alt := v_eintrag.felder -> p_feld -> 'alt';
  IF v_alt IS NULL THEN
    RAISE EXCEPTION 'Das Feld steht nicht in diesem Eintrag.' USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('app.aenderung_neu', 'on', true);
  PERFORM set_config('app.aenderung_aus', p_eintrag::text, true);

  IF p_feld IN ('branchen', 'besitz') THEN
    SELECT coalesce(array_agg((e ->> 'id')::uuid), '{}') INTO v_ids FROM jsonb_array_elements(v_alt) e;
    IF p_feld = 'branchen' THEN
      DELETE FROM public.creator_branchen WHERE creator_id = v_eintrag.creator_id AND NOT (branche_id = ANY (v_ids));
      INSERT INTO public.creator_branchen (creator_id, branche_id)
        SELECT v_eintrag.creator_id, b.id FROM public.branchen_creator b WHERE b.id = ANY (v_ids)
        ON CONFLICT DO NOTHING;
    ELSE
      DELETE FROM public.creator_besitz WHERE creator_id = v_eintrag.creator_id AND NOT (besitz_id = ANY (v_ids));
      INSERT INTO public.creator_besitz (creator_id, besitz_id)
        SELECT v_eintrag.creator_id, s.id FROM public.besitz s WHERE s.id = ANY (v_ids)
        ON CONFLICT DO NOTHING;
    END IF;
    RETURN;
  END IF;

  v_spalten := private.creator_protokoll_spalten() -> p_feld;
  IF v_spalten IS NULL THEN
    RAISE EXCEPTION 'Unbekanntes Feld.' USING ERRCODE = '22023';
  END IF;
  SELECT string_agg(format('%I = r.%I', s, s), ', ') INTO v_set FROM jsonb_array_elements_text(v_spalten) s;
  EXECUTE format(
    'UPDATE public.creator c SET %s, updated_at = now() FROM jsonb_populate_record(NULL::public.creator, $1) r WHERE c.id = $2',
    v_set
  ) USING v_alt, v_eintrag.creator_id;
END;
$$;

REVOKE ALL ON FUNCTION public.creator_aenderung_wiederherstellen(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.creator_aenderung_wiederherstellen(uuid, text) TO authenticated;

COMMIT;
