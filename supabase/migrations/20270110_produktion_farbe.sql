-- Farbe der Produktion: fester Platz für die Wahl im Kalender („Produktionen“ in der Leiste), damit
-- Kalender, PDF und jede andere Seite dieselbe Farbe zeigen statt einer Wahl im localStorage des Browsers.
-- Die Zahl ist die Position in PRODUKTION_FARBEN (kampagneKalenderModell.js). NULL = automatisch nach
-- der Reihenfolge der Produktionen in der Kampagne. Schreiben darf nur das Team (produktion_update).

ALTER TABLE public.produktion
  ADD COLUMN IF NOT EXISTS farbe smallint;

ALTER TABLE public.produktion
  DROP CONSTRAINT IF EXISTS produktion_farbe_gueltig;

ALTER TABLE public.produktion
  ADD CONSTRAINT produktion_farbe_gueltig
  CHECK (farbe IS NULL OR farbe >= 0);

COMMENT ON COLUMN public.produktion.farbe IS
  'Farbe im Kalender: Position in PRODUKTION_FARBEN (kampagneKalenderModell.js). NULL = automatisch nach Reihenfolge.';
