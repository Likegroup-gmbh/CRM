# Prompt: Creator-Dashboard in Paper entwerfen

Zum Einfügen in einen neuen Chat (Agent-Modus, Paper-Desktop geöffnet auf "Dashboard LikeBase").

---

Entwirf in Paper das **Creator-Dashboard** für das Dezember-Update.

**Lies zuerst, in dieser Reihenfolge:**
1. `docs/PRD-creator-dashboard.md`: Screens, Zustände, Gegenstücke im CRM. Das ist die Spezifikation.
2. `docs/adr/0094-creator-dashboard-je-creator.md` und die Glossar-Einträge in `CONTEXT.md` zu Creator-Dashboard, Dashboard-Zugang, Freischalten, Zur Prüfung, In Sichtung, Rückmeldung an Creator, Raw Cut, Lieferart, Content-Stück, Änderungsprotokoll, Rechnung. Labels im Entwurf folgen dem Glossar, nie den _Avoid_-Wörtern.
3. `.cursor/rules/paper-components.mdc`: Komponenten von der Seite "Components" klonen, nur Tokens (`get_tokens`), keine eigenen Hex-Werte, Schriftgrößen nur aus der Skala, Hugeicons. Fehlt ein Baustein, zuerst auf "Components" anlegen (`Typ / Variante`), dann klonen.
4. Paper: `get_guide({ topic: "paper-mcp-instructions" })`, `get_basic_info`, `get_font_family_info`.

**Ausgangslage:** Marcs Click-Dummy (Screenshots: Briefing, Vertrag, Konzepte, Videos, Performance, Rechnungen) ist nur ein grober Anhaltspunkt. Die Abweichungen stehen im PRD-Abschnitt „Abweichungen von Marcs Click-Dummy“. Übernimm aus dem Dummy den Kopf (Kicker „Unternehmen · Creator“, großer Titel) und die Tab-Idee, nicht die Inhalte.

**Rahmen:**
- Das Dashboard liegt außerhalb des CRM: keine Sidebar, keine Breadcrumb, kein Linien-Wechsler. LikeBase-CI wie im CRM (Buttons, Status Tags, Tabs, Drawer, Dialoge, Leerzustände aus "Components").
- Du-Form, Sprache wie in der heutigen Upload-Seite (`src/upload/creatorUploadSeite.js`). DE ist Standard, EN-Umschalter im Kopf.
- Je Screen Desktop 1728 × 900 und Mobil 390 × 844 (Höhe `fit-content`, wenn der Inhalt länger ist).
- Use Case: eine echte Kooperation aus der Datenbank mit Vertrag, mindestens drei Content-Stücken (eins davon Instagram Story) und Briefing. Gibt es keine passende, nimm Lumivo / Nilo Aven aus dem Dummy und vermerke im Screen „Beispieldaten“. Zahlen, Namen und Daten nie erfinden, ohne es zu markieren.

**Seiten anlegen** (Name „Bereich · Thema“, Aufbau wie die Kampagnen-Seiten: links Aktuelle Struktur mit Zuständen darunter, Mitte Dark Mode leer lassen, rechts Sandbox). Trag sie auch auf "Start · Struktur" ein.

1. `Creator-Dashboard · 01 Einstieg & Übersicht`: Code-Eingabe, Namenseingabe (Management), Fehlerzustände, Übersicht mit laufenden Kooperationen und Aufgaben-Zählern, „Abgeschlossen“ eingeklappt, Creator-Auswahl beim Management, Leerzustand.
2. `Creator-Dashboard · 02 Briefing`: drei Sektionen, Produkte, Kampagnenrahmen rechts, PDF-Download.
3. `Creator-Dashboard · 03 Vertrag`: alle vier Zustände aus der Tabelle im PRD, inkl. Zurückweisung mit Grund und Upload.
4. `Creator-Dashboard · 04 Konzepte & Skripte`: Einreichungen mit Zuständen, Creator-Sheet als Drawer, Skriptliste, Skript lesen mit Rückfrage.
5. `Creator-Dashboard · 05 Videos`: Karte je Content-Stück mit allen sieben Zuständen, Upload-Felder nach Lieferart (fertiges Video, Raw Cut, Rohmaterial), Rückmeldung an Creator, Hinweis „Raw Cut fehlt“, Rohmaterial-Upload mit Content-Stück-Wahl und Bezeichnung, Liste mit „Bitte ersetzen“, Upload-Fortschritt und Fehler.
6. `Creator-Dashboard · 06 Insights`: Link oder Screenshot je Content-Stück, Story nur Screenshot, Zustände.
7. `Creator-Dashboard · 07 Rechnungen`: gesperrt mit Grund, Checkliste der Rechnungsanforderungen mit vorausgefüllten Werten, Upload-Drawer mit Feldern und Fälligkeit, Liste mit Zuständen.
8. `Creator-Dashboard · 08 Meine Daten`: Formular mit Speichern, ungespeicherte Änderungen, gespeichert, Fehler.
9. `Creator-Dashboard · 09 CRM-Gegenstücke`: die Tabelle „Gegenstücke im CRM“ aus dem PRD als Zustände bestehender CRM-Screens (Kooperation freischalten, Unterschrift prüfen, Sichtung, Rückmeldung schreiben, Rohmaterial markieren, Rechnung prüfen, Änderungsprotokoll). Bestehende Screens duplizieren, nicht neu zeichnen.

**Arbeitsweise:**
- Fang mit Seite 01 und 05 an (Übersicht und Videos sind das Herz), zeig mir Screenshots und warte auf mein Feedback, bevor du die anderen Seiten baust.
- Je `write_html` eine visuelle Gruppe. Nach jedem Screen `get_screenshot` prüfen.
- Jeder Screen bekommt unten eine kurze Notiz „Befund und Annahmen“: was aus dem Code kommt, was Vorschlag ist, was erfunden ist.
- Zum Schluss `finish_working_on_nodes` und eine Liste aller neuen Komponenten auf "Components".
