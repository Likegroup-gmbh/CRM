-- Creator-Dashboard, Tab Insights (PRD 3.6): Der Creator gibt je Content-Stück einen Link oder
-- Insights-Screenshots ab. Daraus wird ein Post wie in der Auswertung (ADR 0078); woher er kommt,
-- steht am Post, damit Erfassen „Entwurf aus dem Creator-Dashboard“ zeigen kann.
-- KI-Lauf und Link-Abruf aus dem Dashboard zählen je Zugang in derselben Versuchstabelle wie Code und Upload.

BEGIN;

ALTER TABLE public.kooperation_post
  ADD COLUMN IF NOT EXISTS dashboard_eingereicht_at timestamptz,
  ADD COLUMN IF NOT EXISTS dashboard_eingereicht_von text;

COMMENT ON COLUMN public.kooperation_post.dashboard_eingereicht_at IS
  'Zuletzt vom Creator im Dashboard gespeichert (Link oder Screenshots). Leer: vom Team angelegt.';
COMMENT ON COLUMN public.kooperation_post.dashboard_eingereicht_von IS
  'Name aus der Dashboard-Sitzung, die zuletzt gespeichert hat.';

ALTER TABLE public.dashboard_verify_attempts DROP CONSTRAINT IF EXISTS dashboard_verify_attempts_aktion_check;
ALTER TABLE public.dashboard_verify_attempts ADD CONSTRAINT dashboard_verify_attempts_aktion_check
  CHECK (aktion IN ('verify', 'upload', 'rechnung_lesen', 'insights_lesen', 'insights_abruf'));

COMMIT;
