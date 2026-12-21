-- Creator-Dashboard, Tab Skripte (PRD Creator-Dashboard 3.4)
--
-- Rückfragen des Creators zu einem freigegebenen Skript, optional an einer Stelle (Zitat + Sektion).
-- Eigene Tabelle statt skript_kommentare: Kunden-Gäste lesen dort alle Kommentare eines Skripts,
-- Rückfragen sieht aber nur das Team. Ein Skript gilt oft für mehrere Creator, darum hängt jede
-- Rückfrage an der Kooperation; der Creator sieht nur die seiner Kooperation.
-- Antworten des Teams sind Zeilen mit parent_id. Der Creator schreibt über die Edge Function
-- creator-dashboard (Service Role), nie direkt.

BEGIN;

CREATE TABLE IF NOT EXISTS public.skript_rueckfragen (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  skript_id uuid NOT NULL REFERENCES public.skripte(id) ON DELETE CASCADE,
  kooperation_id uuid NOT NULL REFERENCES public.kooperationen(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES public.skript_rueckfragen(id) ON DELETE CASCADE,
  sektion text CHECK (sektion IN ('hook', 'hauptteil', 'cta')),
  ist_visuell boolean NOT NULL DEFAULT false,
  selektion_text text,
  inhalt text NOT NULL CHECK (length(btrim(inhalt)) > 0),
  author_name text,
  dashboard_zugang_id uuid REFERENCES public.dashboard_zugang(id) ON DELETE SET NULL,
  created_by uuid REFERENCES public.benutzer(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  erledigt_at timestamptz,
  erledigt_von uuid REFERENCES public.benutzer(id) ON DELETE SET NULL
);

COMMENT ON TABLE public.skript_rueckfragen IS
  'Creator-Dashboard: Rückfragen des Creators zu einem Skript (Wurzel, created_by leer, author_name) und Antworten des Teams (parent_id, created_by). Nur Team sichtbar, nie Kunde oder Gast.';

CREATE INDEX IF NOT EXISTS idx_skript_rueckfragen_skript ON public.skript_rueckfragen (skript_id, created_at);
CREATE INDEX IF NOT EXISTS idx_skript_rueckfragen_kooperation ON public.skript_rueckfragen (kooperation_id, skript_id);
CREATE INDEX IF NOT EXISTS idx_skript_rueckfragen_offen ON public.skript_rueckfragen (skript_id)
  WHERE parent_id IS NULL AND erledigt_at IS NULL;

-- Antworten gehören immer zum Thread ihrer Rückfrage, ohne eigenen Anker.
CREATE OR REPLACE FUNCTION public.skript_rueckfrage_antwort_erben()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.parent_id IS NOT NULL THEN
    SELECT skript_id, kooperation_id INTO NEW.skript_id, NEW.kooperation_id
    FROM public.skript_rueckfragen WHERE id = NEW.parent_id;
    NEW.sektion := NULL;
    NEW.ist_visuell := false;
    NEW.selektion_text := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_skript_rueckfrage_antwort ON public.skript_rueckfragen;
CREATE TRIGGER trg_skript_rueckfrage_antwort BEFORE INSERT ON public.skript_rueckfragen
  FOR EACH ROW EXECUTE FUNCTION public.skript_rueckfrage_antwort_erben();

ALTER TABLE public.skript_rueckfragen ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rueckfragen_team_select ON public.skript_rueckfragen;
CREATE POLICY rueckfragen_team_select ON public.skript_rueckfragen FOR SELECT TO authenticated
  USING ((SELECT public.is_admin_or_mitarbeiter()));
DROP POLICY IF EXISTS rueckfragen_team_insert ON public.skript_rueckfragen;
CREATE POLICY rueckfragen_team_insert ON public.skript_rueckfragen FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_admin_or_mitarbeiter()) AND parent_id IS NOT NULL
    AND created_by = (SELECT public.get_current_benutzer_id()));
DROP POLICY IF EXISTS rueckfragen_team_update ON public.skript_rueckfragen;
CREATE POLICY rueckfragen_team_update ON public.skript_rueckfragen FOR UPDATE TO authenticated
  USING ((SELECT public.is_admin_or_mitarbeiter()))
  WITH CHECK ((SELECT public.is_admin_or_mitarbeiter()));

COMMIT;
