-- Dashboard-Zugang im CRM (Tab „Dashboard-Zugang“ in Creator- und Management-Akte):
-- „Code erstellt am …“ zeigt, seit wann der aktuelle Code gilt. „Neuer Code“ setzt den Zeitpunkt neu.

ALTER TABLE public.dashboard_zugang
  ADD COLUMN IF NOT EXISTS code_erstellt_am timestamptz NOT NULL DEFAULT now();

UPDATE public.dashboard_zugang SET code_erstellt_am = created_at WHERE code_erstellt_am <> created_at;

-- Spaltenweise Leserechte wie die übrigen Spalten (code_hash bleibt gesperrt).
GRANT SELECT (code_erstellt_am) ON public.dashboard_zugang TO authenticated;

COMMENT ON COLUMN public.dashboard_zugang.code_erstellt_am IS
  'Zeitpunkt des aktuellen Codes (Anlegen oder „Neuer Code“). Laufende Sitzungen bleiben bei einem neuen Code gültig.';
