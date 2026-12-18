-- Creator-Dashboard: Dashboard-Zugang und Freischalten (ADR 0105)
-- Ein Zugang je Creator und je Management, Link + Code ohne Konto. Kooperationen
-- erscheinen im Dashboard erst nach dem Freischalten.
-- Nur neue Tabellen. Kein anon-Zugriff: Prüfen und Lesen laufen über die Edge Function
-- `creator-dashboard` mit Service Role.

BEGIN;

-- =====================================================================
-- 1) dashboard_zugang
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.dashboard_zugang (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token text NOT NULL UNIQUE,
  code_hash text NOT NULL,
  art text NOT NULL CHECK (art IN ('creator', 'management')),
  creator_id uuid REFERENCES public.creator(id) ON DELETE CASCADE,
  management_id uuid REFERENCES public.management(id) ON DELETE CASCADE,
  created_by uuid REFERENCES public.benutzer(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  revoked_by uuid REFERENCES public.benutzer(id) ON DELETE SET NULL,
  last_access_at timestamptz,
  CONSTRAINT dashboard_zugang_art_felder CHECK (
    (art = 'creator' AND creator_id IS NOT NULL AND management_id IS NULL)
    OR
    (art = 'management' AND management_id IS NOT NULL AND creator_id IS NULL)
  )
);

COMMENT ON TABLE public.dashboard_zugang IS
  'Dashboard-Zugang per Link + Code: je Creator für sein eigenes Dashboard, je Management für alle Creator mit aktiver Zuordnung.';

-- Höchstens ein aktiver Zugang je Creator bzw. Management; Widerrufen und neu anlegen geht.
CREATE UNIQUE INDEX IF NOT EXISTS dashboard_zugang_creator_aktiv
  ON public.dashboard_zugang (creator_id) WHERE revoked_at IS NULL AND art = 'creator';
CREATE UNIQUE INDEX IF NOT EXISTS dashboard_zugang_management_aktiv
  ON public.dashboard_zugang (management_id) WHERE revoked_at IS NULL AND art = 'management';

-- =====================================================================
-- 2) dashboard_teilnehmer: Namen, die beim Öffnen genannt wurden
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.dashboard_teilnehmer (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  zugang_id uuid NOT NULL REFERENCES public.dashboard_zugang(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 80),
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (zugang_id, name)
);

-- =====================================================================
-- 3) dashboard_kooperation: Freischalten und Sperren
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.dashboard_kooperation (
  kooperation_id uuid PRIMARY KEY REFERENCES public.kooperationen(id) ON DELETE CASCADE,
  freigeschaltet_am timestamptz NOT NULL DEFAULT now(),
  freigeschaltet_von uuid REFERENCES public.benutzer(id) ON DELETE SET NULL,
  gesperrt_am timestamptz,
  gesperrt_von uuid REFERENCES public.benutzer(id) ON DELETE SET NULL
);

COMMENT ON TABLE public.dashboard_kooperation IS
  'Kooperationen, die im Creator-Dashboard ihres Creators sichtbar sind. Gesperrt = gesperrt_am gesetzt, die Zeile bleibt.';

-- =====================================================================
-- 4) Rate-Limit für Code-Versuche
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.dashboard_verify_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  zugang_id uuid NOT NULL REFERENCES public.dashboard_zugang(id) ON DELETE CASCADE,
  aktion text NOT NULL DEFAULT 'verify' CHECK (aktion IN ('verify', 'upload')),
  ip text,
  attempted_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_dashboard_verify_attempts_window
  ON public.dashboard_verify_attempts (zugang_id, aktion, attempted_at);

-- =====================================================================
-- 5) RLS und Grants: kein anon; Staff liest, schreibt nur über die Edge Function
-- =====================================================================

ALTER TABLE public.dashboard_zugang ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dashboard_teilnehmer ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dashboard_kooperation ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dashboard_verify_attempts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.dashboard_zugang FROM anon, authenticated;
REVOKE ALL ON public.dashboard_teilnehmer FROM anon, authenticated;
REVOKE ALL ON public.dashboard_kooperation FROM anon, authenticated;
REVOKE ALL ON public.dashboard_verify_attempts FROM anon, authenticated;

GRANT SELECT (
  id, token, art, creator_id, management_id, created_by, created_at,
  revoked_at, revoked_by, last_access_at
) ON public.dashboard_zugang TO authenticated;
GRANT SELECT ON public.dashboard_teilnehmer TO authenticated;
GRANT SELECT ON public.dashboard_kooperation TO authenticated;

DROP POLICY IF EXISTS dashboard_zugang_select_staff ON public.dashboard_zugang;
CREATE POLICY dashboard_zugang_select_staff ON public.dashboard_zugang
  FOR SELECT TO authenticated
  USING ((SELECT is_admin_or_mitarbeiter()));

DROP POLICY IF EXISTS dashboard_teilnehmer_select_staff ON public.dashboard_teilnehmer;
CREATE POLICY dashboard_teilnehmer_select_staff ON public.dashboard_teilnehmer
  FOR SELECT TO authenticated
  USING ((SELECT is_admin_or_mitarbeiter()));

DROP POLICY IF EXISTS dashboard_kooperation_select_staff ON public.dashboard_kooperation;
CREATE POLICY dashboard_kooperation_select_staff ON public.dashboard_kooperation
  FOR SELECT TO authenticated
  USING ((SELECT is_admin_or_mitarbeiter()));

-- dashboard_verify_attempts: keine Policies, nur Service Role.

COMMIT;
