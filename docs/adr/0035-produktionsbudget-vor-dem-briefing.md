# Produktionsbudget vor dem Briefing

> Teilweise ersetzt durch ADR 0106: gesetzte Produktionsbudgets summieren sich gegen das Creator-Budget, nicht gegen das Volumen.

Eine Produktion darf schon mit dem Auftrag entstehen und ein Budget aus dem Volumen ihrer Kampagne halten, damit vor dem Briefing feststeht, womit diese Linie arbeitet. Hat keine Produktion der Kampagne ein Budget, legt das finalisierte Briefing die Produktion wie bisher an und alle teilen sich das Volumen. Sonst wählt das Briefing eine freie Produktion und bindet sie erst beim Finalisieren; Casting und Konzept entstehen dort, nicht schon beim Anlegen. Schränkt 0028 und 0029 ein: der Topf bleibt an der Kampagne, eine Linie darf ihn vorher reservieren.

Ohne eigenes Produktionsbudget zehrt eine Produktion am Creator-Budget ihrer Kampagne (sonst am Creator-Budget des Auftrags), nicht am Volumen. Nur im Altbestand ohne Creator-Budget gilt das Volumen. Gesetzte Produktionsbudgets bleiben gegen das Volumen summiert.

## Considered Options

- **Automatisch gleich aufteilen**: die Beträge setzt jemand selbst, Rest darf liegen bleiben.
- **Nur ein Plan ohne Zeile**: beim Briefing gäbe es nichts zu verbinden.
- **Creator-Budget als Decke**: der Topf ist das Kampagnen-Volumen, bei einem neuen Auftrag das Netto, nicht der Abzug der Agentur.
- **Altsplit aufs Auftrags-Netto legen**: jede Kampagne behält ihr Volumen.
