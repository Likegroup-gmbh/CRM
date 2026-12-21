-- Creator-Dashboard: Liky liest Rechnungen (PRD 3.7). Begrenzung je Zugang über dieselbe Versuchstabelle
-- wie Code und Upload; die KI-Limits je Benutzer greifen ohne Konto nicht.

BEGIN;

ALTER TABLE public.dashboard_verify_attempts DROP CONSTRAINT IF EXISTS dashboard_verify_attempts_aktion_check;
ALTER TABLE public.dashboard_verify_attempts ADD CONSTRAINT dashboard_verify_attempts_aktion_check
  CHECK (aktion IN ('verify', 'upload', 'rechnung_lesen'));

COMMIT;
