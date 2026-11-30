-- Kooperationstabelle neu (ADR 0088): gespeicherte Spaltenreihenfolge einmalig zurücksetzen,
-- damit die neue Standardfolge greift. Erst beim Merge von dezember-updates auf main einspielen,
-- die Datenbank teilen sich alle Branches.
--
-- ROLLBACK: keiner; column_order lässt sich nicht wiederherstellen, die Tabelle fällt auf die Standardfolge zurück.

UPDATE public.kampagne SET column_order = NULL WHERE column_order IS NOT NULL;
