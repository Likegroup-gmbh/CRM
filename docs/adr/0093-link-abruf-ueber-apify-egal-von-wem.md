# 0093 Link-Abruf: Apify holt jeden Beitrag, egal wem er gehört

Der Link-Weg der Auswertung (ADR 0078) lief nur über Meta Business Discovery. Die API kennt keine Suche per Permalink: Der Einstieg ist ein Username, gematcht wird über den Shortcode in dessen Media-Liste. Das scheitert, sobald der Beitrag nicht unter dem Profil des Creators liegt (Marken-Post, Collab, falscher Link am Post), und bei Profilen ohne Business-/Creator-Konto. Der Abruf endete mit „Bei @… taucht der Beitrag nicht auf“.

## Entscheidung

- **Meta bleibt der erste Versuch.** Er kostet nichts. Findet er den Beitrag, ändert sich nichts.
- **Bei jedem Fehlschlag holt Apify die Zahlen per Link** (`apify/instagram-post-scraper`, Actor über `APIFY_INSTAGRAM_POST_ACTOR` tauschbar). Das gilt auch für Rate-Limit, abgelaufenen Token, nicht abrufbares Profil und fehlendes Creator-Profil. Ohne Meta-Env oder ohne Account geht der Abruf direkt über Apify.
- **Gleiche Felder, gleiche Regeln.** Aufrufe (`videoPlayCount`), Likes und Kommentare werden in ein Meta-förmiges Media-Objekt übersetzt, `apiPatch` behandelt beide Wege gleich: `source = api`, bestätigt, Screenshot-Werte gewinnen. Ausgeblendete Likes (Apify meldet -1) fehlen statt negativ zu zählen.
- **Account am Post = echter Besitzer.** Nach einem Apify-Abruf steht `ownerUsername` in `account_handle`. So sieht das Team in der Arbeitsliste, dass der Beitrag nicht vom Creator stammt. `api_raw.quelle` hält fest, ob `meta` oder `apify` geliefert hat.
- **Zeit und Kosten.** Ein Lauf dauert 6 bis 9 s und kostet wenige Cent, der Deckel liegt bei 0,1 USD je Lauf. Die Wartezeit richtet sich nach der Restzeit der Function (Timeout 26 s). Ist der Lauf nicht fertig, wird er abgebrochen, damit er nichts weiter kostet.
- **Scheitern beide Wege**, nennt der Hinweis den Meta-Grund und den Apify-Fehler.

## Verworfen

- **Besitzer aus der Instagram-Seite lesen (`og:url`) und dann Meta fragen.** Von einem Rechenzentrum aus liefert Instagram oft nur die Login-Wand, und Meta liefert auch dann nichts, wenn der Besitzer kein Business-Konto ist.
- **Apify immer zuerst.** Jeder Abruf würde Geld kosten, obwohl Meta den Normalfall (Beitrag des Creators) gratis löst.
- **`apify/instagram-scraper` mit `directUrls`.** Gleiche Felder, aber rund 11 s statt 6 bis 9 s, und die Function hat nur 26 s.

## Folgen

- Beiträge fremder Accounts landen in der Auswertung des Creators. Ob ein Post wirklich zu ihm gehört, prüft niemand mehr automatisch. Der Besitzer in `account_handle` ist der Hinweis dafür.
- `APIFY_TOKEN` muss in der Netlify-Umgebung stehen (tut er für die Scraper-Functions schon). Ohne ihn bleibt es beim Meta-Verhalten.
- Stories und TikTok bleiben wie in ADR 0078: Screenshot oder von Hand.
