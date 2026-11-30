# 0091 Finale Content-Freigabe in der Tabelle legt die Finale Version an

Ergänzt ADR 0072. Die Checkbox „Freigabe“ in der Kooperationstabelle setzte nur `kooperation_videos.freigabe`. Im Videos-Tab stand das Video danach weiter auf „Zu prüfen“, bis jemand die Finale Version nachzog: genau das Auseinanderlaufen, das ADR 0072 für die Kundenseite behoben hat.

## Entscheidung

- **Switch „Finale Content-Freigabe“ statt Checkbox.** Eingeschaltet gibt er die aktuelle Feedbackschleife frei: Aus jeder Datei im Standardformat wird eine Finale Version, und das Flag ist gesetzt. Für Team und Kundenseite gilt dieselbe RPC `freigeben_video_kunde` aus ADR 0072. Sie lässt beide Seiten zu. Das Seitenverhältnis kommt wie im Videos-Tab aus den Pixelmaßen.
- **Ausschalten wählt ab.** `freigabe_aufheben_video(p_video_id)` (nur Team) löscht die Finalen, deren Quelle in der freigegebenen Schleife liegt, und setzt das Flag zurück, in einer Transaktion. Direkt hochgeladene Finale (ohne Quelle) bleiben. Die Kundenseite nimmt wie bisher nur kurz nach der Freigabe zurück.
- **Ohne Datei in einer Schleife ist der Switch gesperrt.**

## Verworfen

- **Nur das Flag setzen wie bisher.** Status und Haken laufen auseinander.
- **Eigene Team-RPC fürs Freigeben.** Die vorhandene prüft Rechte, Schleife und Doppel-Freigabe schon für beide Seiten. Eine Kopie liefe auseinander.

## Folgen

- Die Spalte „Finale Version“ ist ausgeblendet. Was final ist, zeigt der Switch und die Vollansicht.
- Videos, deren Flag schon gesetzt ist, aber ohne Finale Version, zeigen den Switch an. Ein Aus und An legt die Finale nach.
