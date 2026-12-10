# 0096 Report-PDF drucken Team und Kunde

ADR 0080 ließ nur den Admin das Report-PDF drucken: Das View-Model kommt vom Client, und die Function kann es nicht gegen Daten prüfen. Mit ADR 0095 liest der Kunde die Auswertung, und er soll sie wie das Team als PDF exportieren. Den Knopf zeigte der Code Mitarbeitern schon, aber die Function lehnte sie mit 403 ab.

## Entscheidung

- **Der Knopf „PDF-Export“ steht für jeden, der die Auswertung sieht:** Admin, Mitarbeiter, Kunde und Kunde-Editor, im Produktions-Tab und auf der Kampagnenseite. Gäste sehen die Auswertung nicht und damit auch den Knopf nicht.
- **Das Popover und das PDF des Kunden sind das des Teams ohne Preis-Sicht:** kein Ist-CPM, keine Kosten, nur bestätigte Posts. Der Hinweis „Das PDF geht an den Kunden“ entfällt für ihn. *Seit ADR 0097 hat er den Schalter „Ist-CPM“ wie das Team.*
- **Die Function prüft die Rolle statt „nur Admin“:** `rollen` je Vorlage in `pdfVorlagen.js`. Das Report-PDF drucken `admin`, `mitarbeiter`, `kunde` und `kunde_editor`, das Kalender-PDF jeder freigeschaltete Nutzer. Die Tabellen `report_pdf_jobs` und der Bucket `report-pdfs` brauchten schon seit 20270109 keine Änderung: jeder legt Jobs an und liest nur seine eigenen PDFs.

## Warum das vertretbar ist

- Der Kunde druckt, was sein eigener Client gebaut hat. Sein Client lädt weder Kosten noch Posts anderer Kunden (ADR 0095), also kann auch ein manipuliertes View-Model nicht mehr enthalten, als er ohnehin sieht. Gefälscht werden könnte nur sein eigenes PDF.
- Chromium lädt in der Function nur eingebettete Daten und Signed URLs aus dem eigenen Storage. Poster kommen von `poster-urls` unter der RLS des Aufrufers.

## Verworfen

- **Die Function lädt die Daten selbst** (Folge in ADR 0080). Das wäre die saubere Lösung, bräuchte aber die ganze Auswertungs-Strecke (Einheiten, Posts, Modell, Filter) auf dem Server. Bleibt offen, falls das PDF je als Beleg gelten soll.
