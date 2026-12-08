# 0094 TikTok-Link-Abruf per Apify und Kategorien im Report

Die Auswertung (ADR 0078, 0093) holte Zahlen per Link nur für Instagram. Ein TikTok-Link wurde abgelehnt („TikTok ist nicht angebunden“), obwohl der Apify-Scraper für TikTok schon im Casting läuft (ADR 0083). Im Report standen außerdem alle Plattformen in einer Tabelle, ein Vergleich Instagram gegen TikTok gegen Stories ging nur im Kopf.

## Entscheidung

### TikTok-Link-Abruf

- **Gleiche Function, gleiche Regeln.** `post-link-abruf` erkennt den TikTok-Link am Post und holt das Video mit `clockworks~tiktok-scraper` (ein Video, `maxTotalChargeUsd` 0,1). Aufrufe, Likes, Kommentare, Geteilt und Gespeichert landen im Post: `source = api`, bestätigt, Screenshot-Werte gewinnen. Account am Post ist der Autor des Videos, `api_raw.quelle` ist `apify`.
- **Polling statt Warten.** Ein TikTok-Lauf passt nicht verlässlich in die 26 s der Function. Sie antwortet `pending` mit `runId`, der Client fragt über `laufBisFertig` nach (Muster ADR 0083), höchstens 2 Minuten. Instagram bleibt synchron.
- **Gültig sind Video- und Kurzlinks** (`tiktok.com/@name/video/…`, `vm.tiktok.com/…`). Ein Profil-Link lässt sich speichern, aber nicht abrufen; der Hinweis nennt, was im Link fehlt. Dasselbe Verhalten hat der Live-Link in der Kooperationstabelle.

### Kategorien im Report

- **Umschalter „Gesamt | Instagram | TikTok | Stories“** im Report, zwischen Unterreitern und Inhalt. Gesamt ist Standard und das Modell selbst. Die anderen schneiden Posts, Kennzahlen, Stand und Rang auf ihre Plattformen zu (`auswertungKategorien.js`). Zustand in der URL (`kategorie=`), in Erfassen ausgeblendet.
- **Instagram = Reels und Posts.** Stories haben eigene Kennzahlen (Link-Klicks, Sticker) und eine eigene Kategorie.
- **„Fehlt“-Zeilen.** Eine Einheit ohne Post hat keine Plattform. Nur Stories erwarten eindeutig einen Story-Post und stehen in der Kategorie Stories auf „Fehlt“. Videos und Stills stehen nur in Gesamt auf „Fehlt“.
- **Kosten und Ziel nur in Gesamt.** Sie gehören zur ganzen Produktion. In einer Kategorie zeigt die Kachel „–“ und „nur in Gesamt“, statt den ganzen Verbrauch durch einen Teil der Aufrufe zu teilen.

## Verworfen

- **TikTok synchron wie Instagram.** Die Laufzeit eines Ein-Video-Laufs ist nicht gemessen und liegt bei kalten Actor-Starts über den 26 s. Ein Timeout hätte einen Lauf zurückgelassen, der weiter kostet.
- **Kategorie als weitere Filter-Auswahl.** Der Filter schneidet die Tabelle, nicht die Kacheln. Die Kacheln sollen mitziehen, das geht nur am Modell.
- **Kosten anteilig auf Plattformen verteilen.** Der Verbrauch ist nicht nach Plattform erfasst, jede Verteilung wäre geraten.

## Folgen

- Jeder TikTok-Abruf kostet einen Apify-Lauf (Deckel 0,1 USD). `APIFY_TOKEN` muss in Netlify stehen, sonst meldet der Abruf das.
- Ein privates oder gelöschtes Video liefert einen Fehler-Hinweis statt Zahlen; Screenshot und Handeingabe bleiben möglich.
- Gilt anstelle der Aussage „Stories und TikTok bleiben Screenshot oder von Hand“ aus ADR 0078 und 0093: nur Stories bleiben dabei.
- Die Zahlen einer Kategorie summieren sich in Gesamt nur, wenn alle Posts eine der drei Plattformen haben; Gesamt nimmt jeden Post, auch einer Plattform ohne eigene Kategorie (z. B. YouTube).
