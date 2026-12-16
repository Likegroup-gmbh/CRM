# 0098 Spalten-Sichtbarkeit: ausdrückliche Einträge, Speichern per Patch

Mitarbeiter meldeten, dass eigene Spalten der Kooperationstabelle nach Updates ihren Sichtbarkeitsstatus verlieren. Die Ursachen lagen in allen vier Tabellen mit „Tabelle anpassen“ (Kooperation, Konzept, Casting, Masterliste):

- **Ganze Liste überschrieben:** Jeder Schalter schrieb die komplette Liste aus dem Speicher des Browsers. Ein veralteter Stand (zweiter Tab, Kollege, Kanban → Tabelle, Konzept-Singleton nach Wechsel des Konzepts) überschrieb fremde und eigene Änderungen.
- **Standards im Code:** Ein Schalter auf den Standard schrieb keinen Eintrag. Änderte ein Update den Standard (z. B. Kooperationstabelle am 30.11.2026, `4fa7a3d3`), kippte die Ansicht überall, wo nie ein Eintrag geschrieben wurde.
- **Fehler verschluckt:** Schlug das Laden fehl, galt eine leere Liste, und der nächste Schalter speicherte sie. Bei eigenen Spalten speicherte ein Ladefehler zusätzlich eine `column_order` ohne sie.

## Entscheidung

- **Eine Liste je Datensatz, ausdrückliche Einträge:** `key` heißt ausgeblendet, `show:key` eingeblendet. Ein Eintrag schlägt immer den Standard. Jeder Schalter schreibt einen Eintrag, auch beim Zurückschalten auf den Standard (`src/core/table/spaltenSichtbarkeit.js`).
- **Speichern per Patch:** Die RPC `spalten_sichtbarkeit_patchen(tabelle, id, entfernen, hinzufuegen)` ändert genau eine Spalte atomar (Zeilensperre, RLS gilt, Whitelist der vier Tabellen) und gibt die neue Liste zurück. Fehlt die RPC noch, liest der Client frisch, wendet den Patch an und schreibt (`spaltenSichtbarkeitSpeichern.js`).
- **Optimistisch mit Rollback:** Der Schalter wirkt sofort. Bei Fehler gibt es einen Toast und den Stand vom Server. Überschneiden sich Schalter, wird am Ende frisch geladen.
- **Frisch laden beim Öffnen:** „Tabelle anpassen“ lädt die Liste beim Öffnen neu. Schlägt das fehl, bleiben die Schalter gesperrt (Kooperation) bzw. das Spalten-Menü zu (Masterliste).
- **Eine Quelle je Seite:** Kooperation liest nur noch `kampagneData.video_table_hidden_columns`, Konzept lädt bei jedem `init` mit neuer ID frisch.
- **Standards bestehender Spalten sind eingefroren:** `SpaltenStandardsEingefroren.test.js` schlägt fehl, wenn ein Update den Standard einer bestehenden Spalte ändert. Umstellen geht nur mit einer Migration, die den alten Stand für Datensätze ohne Eintrag festschreibt.
- **Masterliste:** `resolveHidden(null)` liefert die leere Liste, die Standards (`defaultHidden`) kommen aus dem Code. Die Migration schreibt für bestehende Listen `show:` für Creator Art, Sprachen, Mail und Telefon, wo kein Eintrag stand, damit sie sichtbar bleiben.
- **Casting:** Steht in der gespeicherten Liste noch Altbestand, schreibt derselbe Patch die Migration (`migrateHiddenColumns`) mit, sonst würde sie den Schalter beim nächsten Laden überstimmen.
- **Ladefehler eigener Spalten:** Der bisherige Stand bleibt, `column_order` wird nicht gespeichert, solange `store.spaltenStandUnsicher` gesetzt ist.

## Folgen

- Die Sichtbarkeit bleibt geteilt je Datensatz, nicht je Nutzer.
- Kein Backfill auf den Stand vor dem 30.11.2026: Die Standards der Kooperationstabelle bleiben die neuen.
- Rollout: erst Migration `20270113_spalten_sichtbarkeit_patchen.sql`, dann Code. Der alte Code läuft mit der Migration weiter.
- Presets im Casting (`wendePresetAn`) ersetzen weiter die ganze Liste ihrer Spalten, das ist gewollt.
