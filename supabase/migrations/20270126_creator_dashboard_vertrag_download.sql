-- Creator-Dashboard: erster Download des Vertrags (PRD Creator-Dashboard 3.2)
-- Solange der Creator den Vertrag im Dashboard nicht heruntergeladen hat, zeigt der Tab
-- Vertrag den Schritt "Herunterladen" als aktiv, danach "Hochladen".

ALTER TABLE public.vertraege
  ADD COLUMN IF NOT EXISTS dashboard_heruntergeladen_am timestamptz;

COMMENT ON COLUMN public.vertraege.dashboard_heruntergeladen_am IS
  'Erster Download des Vertrags im Creator-Dashboard. Leer: Schritt Herunterladen ist noch offen.';
