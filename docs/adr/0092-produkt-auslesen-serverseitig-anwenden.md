# Ausgelesene Produktdaten schreibt der Server

Aus der Kooperationstabelle legt das Team ein Produkt per Link an („Produkt hinzufügen“). Das Produkt soll sofort verknüpft sein, mit Link zur Detailseite, während der Scraper Texte, Preise und Bilder nachliefert. Bisher wendete der Browser das Ergebnis an (`wendeAuslesenAn`, ADR 0074). Wer den Tab schloss oder die Seite wechselte, bekam ein Produkt, das ein Platzhalter blieb.

## Entscheidung

- **Der Job trägt das Produkt.** Der Drawer startet `site-extract-background` mit `extract_jobs.entity_id` = Produkt-ID. Nach dem Auslesen schreibt die Function selbst ins Produkt (`_shared/produkt-auslesen-anwenden.js`).
- **Gleiche Regeln wie im Browser.** Nur leere Spalten, ein Platzhalter-Name („Produkt von …“) gilt als leer, Bilder nur für ein Produkt ohne Bilder. `ProduktAuslesenServer.test.js` hält Server- und Browser-Fassung gleich.
- **Rechte über den Aufrufer.** Spalten schreibt ein Client mit dem JWT des Nutzers, der den Job gestartet hat, RLS entscheidet. Erst wenn dieses Update durchgeht, auch als leeres Update ohne Patch, verschiebt die Service-Rolle die Temp-Bilder und legt `produkt_bilder` an.
- **Vorschau ohne KI.** Vor dem Anlegen zeigt `produkt-link-vorschau` Name, Shop, Preis und Bildanzahl aus JSON-LD, OpenGraph und `<title>`, geladen per einfachem fetch. Blockt der Shop, steht nur die Domain da. Das volle Auslesen versucht es danach mit Browser.
- **Der Browser wartet nur noch für die Anzeige.** Solange der Job läuft, zeigt die Produkt-Pill einen Spinner. Ist er fertig, lädt die Tabelle den Namen nach.

## Verworfen

- **Anwenden weiter im Browser.** Das Befüllen hinge am offenen Tab, genau das soll der Hintergrund-Flow vermeiden.
- **Alles mit der Service-Rolle schreiben.** Das umginge RLS, und jeder mit Zugriff auf einen Job könnte fremde Produkte befüllen.
- **Vorschau mit dem vollen Auslesen.** Ein Durchlauf mit KI und Browser dauert Sekunden bis Minuten. Für eine Bestätigung „ist das der richtige Link?“ reicht ein Abruf.

## Folgen

- Das Briefing (ADR 0074) wendet weiter im Browser an. Stellt es auf `entity_id` um, entfällt `wendeAuslesenAn`.
- Bricht die Session des Aufrufers während des Jobs ab, schreibt der Server nichts (`grund` im Job-Ergebnis). Das Produkt bleibt mit Link und Platzhalter-Namen bestehen.
