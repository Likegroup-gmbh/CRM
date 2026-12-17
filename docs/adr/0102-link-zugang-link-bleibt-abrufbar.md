# 0102 Link-Zugang: der Link bleibt abrufbar, verschlüsselt statt nur gehasht

> Teilweise ersetzt ADR 0099: „Token nur als Hash“ und „Ein verlorener Link lässt sich nicht wieder anzeigen“.

Wer einen Link-Zugang schon verschickt hatte, konnte den Link nicht noch einmal kopieren (Chat, zweiter Empfänger, Nachfrage). Das ging nur mit „Neuen Link erzeugen“, und das macht den bereits versendeten Link ungültig. Für den Alltag war das die falsche Wahl: Kopieren darf nichts kaputt machen.

## Entscheidung

- **Der Link-Token liegt zusätzlich verschlüsselt in `list_shares.token_enc`** (`v1.<iv>.<ciphertext>`, AES-256-GCM, frischer IV je Wert). Der Schlüssel ist `SHA-256("share-link-key:" + JWT_SECRET)` und liegt nur im Secret der Edge Function `share-list`, nie in der DB (`_shared/zugang/linkSpeicher.ts`). Ein DB-Dump allein verrät keinen Link.
- **`token_hash` bleibt maßgeblich:** `share-view` prüft weiter nur den Hash. Ein entschlüsselter Token zählt nur, wenn sein Hash zu `token_hash` passt (`abrufbarerToken`); ein ersetzter oder veränderter Wert gilt als nicht abrufbar.
- **Neue Action `get_link`** (Staff, wie alle Zugangs-Aktionen durch `darfTeilen` geprüft) liefert den Link eines Zugangs noch einmal: Klartext-Token bei Code-Zugängen, entschlüsselter Token bei Link-Zugängen. Ist er nicht abrufbar, antwortet sie 409 mit `nichtAbrufbar`.
- **`rotate_link` schreibt Hash und `token_enc` zusammen.** `add_code` lässt beide stehen; der Link bleibt auch danach kopierbar. `resend` nimmt den Link aus der DB, der Client muss keinen frischen mehr mitsenden und erzeugt auch keinen neuen.
- **Staff liest nur `link_abrufbar`** (generierte Spalte, `token IS NOT NULL OR token_enc IS NOT NULL`), nie `token_enc`. Das Link-Icon in der Zeile hängt daran.
- **Der Code bleibt einmalig sichtbar.** Er wird weiter nur als Hash gespeichert; „Neuer Code“ ist der Weg, wenn er fehlt.

## Folgen

- Link-Zugänge, die vor Migration `20270121_link_zugang_link_abrufbar.sql` entstanden sind, haben kein `token_enc`. Ihre Zeile zeigt kein Link-Icon, bis einmal „Neuen Link erzeugen“ gelaufen ist (danach ist der neue Link abrufbar). Nachsenden erzeugt für sie wie bisher vorher einen neuen Link und warnt davor.
- Ändert sich `JWT_SECRET`, sind alle Codes ungültig (Hash enthält das Secret) und alle gespeicherten Links nicht mehr abrufbar. Die Links selbst bleiben gültig, weil `share-view` nur den Hash prüft; neue Links über „Neuen Link erzeugen“.
- Wer die Function samt Secret kontrolliert, kann Links lesen. Das war mit dem Klartext-Token der Code-Zugänge schon so und ist hier bewusst in Kauf genommen: Kopieren ist wichtiger als ein Link, den nicht einmal das Team wiederfindet.
- Rollout: erst Migration `20270121_link_zugang_link_abrufbar.sql`, dann `share-list` deployen, dann Frontend. Vor dem Deploy der Function darf die Spalte schon da sein; das Frontend fragt `link_abrufbar` ab und braucht die Migration.
