-- Creator-Dashboard, Tab Konzepte (PRD Creator-Dashboard 3.3)
--
-- Rückmeldung des Teams an den Creator, wenn seine Idee abgelehnt ist: beim Verwerfen der Einreichung
-- oder beim Setzen der Videoidee auf „Nicht umsetzen“. Sie hängt an der Einreichung (nur Team lesbar,
-- ADR 0059), nicht an strategie_items, die Kunden lesen. Der Creator sieht sie im Dashboard über die
-- Edge Function creator-dashboard. Der Schutz-Trigger der Einreichung lässt die Spalte änderbar.

ALTER TABLE public.einreichung
  ADD COLUMN IF NOT EXISTS rueckmeldung text;

ALTER TABLE public.einreichung
  DROP CONSTRAINT IF EXISTS einreichung_rueckmeldung_laenge;
ALTER TABLE public.einreichung
  ADD CONSTRAINT einreichung_rueckmeldung_laenge CHECK (rueckmeldung IS NULL OR char_length(rueckmeldung) <= 2000);

-- Mitarbeiter ändern nur freigegebene Spalten (Status, Verknüpfungen); die Rückmeldung kommt dazu.
GRANT UPDATE (rueckmeldung) ON public.einreichung TO authenticated;

COMMENT ON COLUMN public.einreichung.rueckmeldung IS
  'Konzept-Einreichung: Rückmeldung des Teams an den Creator bei Ablehnung (Verwerfen oder Nicht umsetzen). Erscheint im Creator-Dashboard.';
