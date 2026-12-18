-- Casting-Tabelle: neue Spalte "Creator-Angebot (intern)" und neue Reihenfolge hinter "Warum passend?":
--   Warum passend? | Creator-Angebot (intern) | Kundenentscheidung | Buchungsstatus | Rückmeldung Kunde
-- Die Spalte Einladung ist im Frontend abgeschaltet (DEAKTIVIERTE_SPALTEN), ihre Daten bleiben.
--
-- creator_angebot: Betrag in Euro, den der Creator selbst aufruft. Nur fürs Team, das Frontend
-- blendet die Spalte für Kunden und Gäste aus.

ALTER TABLE public.creator_auswahl_items
  ADD COLUMN IF NOT EXISTS creator_angebot numeric;

COMMENT ON COLUMN public.creator_auswahl_items.creator_angebot IS
  'Angebot des Creators in Euro (intern). Kunden sehen es nicht, Spalte Creator-Angebot (intern) im Casting.';

-- Gespeicherte Spaltenfolgen (creator_auswahl.column_order) schlagen die Standardfolge im Code.
-- Wer den Block "Warum passend? / Kundenentscheidung / Rückmeldung Kunde / Buchungsstatus" nie
-- umsortiert hat, bekommt die neue Folge. Umsortierte Listen bleiben unberührt, die neue Spalte
-- setzt das Frontend dort hinter "Warum passend?".
--
-- Idempotent: nach dem ersten Lauf passt das alte Muster nirgends mehr.

UPDATE public.creator_auswahl
SET column_order = replace(
  column_order::text,
  '"cp-col-notiz", "cp-col-kunden-feedback", "cp-col-feedback", "cp-col-status"',
  '"cp-col-notiz", "cp-col-angebot-intern", "cp-col-kunden-feedback", "cp-col-status", "cp-col-feedback"'
)::jsonb
WHERE jsonb_typeof(column_order) = 'array'
  AND column_order::text LIKE '%"cp-col-notiz", "cp-col-kunden-feedback", "cp-col-feedback", "cp-col-status"%';
