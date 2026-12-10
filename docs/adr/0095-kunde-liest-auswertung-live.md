# 0095 Der Kunde liest die Auswertung live, ohne zu erfassen

ADR 0077 und 0078 sahen vor, dass Kunde und Gast nie Live-Daten lesen, sondern einen eingefrorenen Stand nach der Report-Freigabe. Die Freigabe ist nicht gebaut („Folgt mit der Report-Freigabe“), und im Kampagnen-Überblick fehlte der Tab „Auswertung“ für Kunden ganz. Der Auftraggeber will, dass der Kunde dieselbe Auswertung sieht wie das Team.

## Entscheidung

- **Der Kunde sieht den Tab Auswertung** auf der Kampagnenseite (Sicht neben Produktionen und Kalender) und in der Produktion, mit demselben Report: Kennzahlen, Kategorien (Gesamt, Instagram, TikTok, Stories), Ebene (Linie, Produktion, Kampagne) und Tabelle der Posts samt Detail-Panel.
- **Nur lesend.** Der Kunde hat weder Unterreiter „Erfassen“ noch „Alle Videos neu abrufen“, „Für Kunden freigeben“, Teilen, CSV und Spiegeln. Den PDF-Export hat er wie das Team (ADR 0096). `?ansicht=erfassen` öffnet bei ihm den Report. Im Detail-Panel fehlen Herkunft (Link, KI, manuell) und Screenshots.
- **Nur bestätigte Posts.** Offene Zeilen („Zahlen fehlen“, „Zahlen prüfen“), KI-Entwürfe und Einheiten ohne Post gibt es für den Kunden nicht. Ohne bestätigten Post steht „Noch keine Zahlen“.
- **Preise bleiben an der Preis-Sicht.** Ist-CPM und „Kosten pro 1.000 Aufrufe“ hängen wie bisher an `canSeePricing`, der Kunde sieht sie nie. *Überholt durch ADR 0097: der Kunde sieht beides auf Basis des VK.*
- **Gäste (Freigabelink) bleiben beim Platzhalter „Auswertung folgt“.** `isKunde()` zählt Gäste mit, die Auswertung schließt sie aus.
- **Lesen über eine Function, nicht über die Tabelle.** `kunde_posts_lesen(kampagne, produktion)` (SECURITY DEFINER, Migration 20270112) liefert bestätigte Posts der eigenen Kooperationen (Rollen kunde und kunde_editor, ohne Testunternehmen) mit fester Spaltenliste ohne `api_raw`, Screenshot-Pfade, KI-Felder und Bestätiger. Die Tabelle `kooperation_post` bleibt für Kunden gesperrt.
- **Einheiten und Videos wie im Videos-Tab.** Der Kunde lädt den Video-Baum mit `team: false`, also ohne Rohmaterial, Videoideen und Team-Spalten. Die Kosten je Video (`verkaufspreis_netto`) lädt er gar nicht erst, sie speisen nur Ist-CPM und Kostenkachel. *Seit ADR 0097 lädt er sie.*

## Verworfen

- **SELECT-Policy auf `kooperation_post` für Kunden.** `post-link-abruf` und `post-screenshot-background` prüfen den Zugriff mit „Post unter RLS des Aufrufers sichtbar“, die Storage-Policies des Buckets `post-screenshots` ebenso. Eine Policy hätte Kunden Abruf (Meta/Apify-Kosten, Überschreiben bestätigter Zahlen), KI-Lauf und Screenshots geöffnet. Jede dieser Stellen bräuchte eine eigene Rollenprüfung, und die nächste neue Stelle würde sie vergessen.
- **Report-Freigabe mit eingefrorenem Stand (ADR 0077).** Bleibt die Option, wenn Kunden nicht mehr live lesen sollen. Dann ersetzt sie `kunde_posts_lesen`.

## Folgen

- Der Kunde sieht Zahlen, sobald ein Post bestätigt ist. Wer Zahlen noch zurückhalten will, lässt den Post offen oder im Entwurf.
- ADR 0077 und 0078 gelten für „Kunde sieht nie Live-Daten“ nicht mehr, die Freigabe pro Produktion bleibt als spätere Ausbaustufe.
- Deploy: erst die Migration, dann der Client. Ohne Migration bleibt der Report des Kunden leer („Noch keine Zahlen“), es bricht nichts.
