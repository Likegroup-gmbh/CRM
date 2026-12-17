# 0103 Masterliste: Gäste sehen die Spalten, die das Team eingestellt hat

> Teilweise ersetzt ADR 0099 und ADR 0101 bei der Masterliste: „feste Spaltenliste“ gilt nur noch für das Casting.

Geteilte Masterlisten (Link-Zugang und Code-Zugang) lieferten immer dieselben sechs Spalten, egal was das Team mit „Tabelle anpassen“ ein- oder ausgeblendet hat. Wer Ort und Branchen intern ausblendete, hatte sie im schon versendeten Link trotzdem noch drin; Mail und Telefon konnte man gar nicht freigeben.

## Entscheidung

- **Standardspalten folgen dem Team.** Was in `creator_list.hidden_columns` ausgeblendet ist, steht nicht in der Gast-Tabelle; was das Team einblendet, steht drin. Es gilt dieselbe Regel wie im Team („Eintrag schlägt Standard“, ADR 0098): ohne Eintrag sind Creator Art, Sprachen, Mail und Telefon aus, alles andere an. Das gilt sofort auch für schon versendete Links, weil die Gast-Ansicht bei jedem Aufruf frisch liest.
- **Ausgeblendete Felder verlassen die Datenbank nicht.** `masterliste_liste_lesen` baut die Zeile mit allen Feldern und entfernt die der ausgeblendeten Spalten (`- v_weg`), bevor sie antwortet. Das gilt für den Link-Zugang (über `share-view`) und den Code-Zugang (über `masterliste_gast_lesen`, dessen Antwort der Browser ungeprüft bekommt). Der Leser (`share-view/leser/`) prüft dieselbe Auswahl ein zweites Mal: Felder ohne sichtbare Spalte kommen auch dann nicht durch, wenn die Rohzeile sie trägt.
- **Eigene Spalten nur mit „Für Kunden sichtbar“.** Die Spalte hat den Schalter schon (`entity_custom_columns.visible_for_kunden`, Standard aus). Die Gast-Ansicht zeigt sie nur, wenn der Schalter an ist und das Team sie nicht ausgeblendet hat. Reihenfolge und Anker (`custom_column_order`) übernimmt sie vom Team; steht der Anker nicht in der Gast-Tabelle, kommt die Spalte ans Ende. Werte werden je Typ geprüft: Links nur http(s) ohne Zugangsdaten, Datum JJJJ-MM-TT, Haken `true`/`false`, Zahl, sonst Text bis 2000 Zeichen. Typ „Upload“ gibt es für Gäste nicht.
- **Instagram und TikTok bleiben je eine Zelle** mit Profil und Follower; sie steht da, sobald eines von beiden sichtbar ist. Die Reihenfolge der Gast-Tabelle bleibt wie bisher (Name, Instagram, TikTok, Engagement, Ort, Branchen), neu dahinter Creator Art, Sprachen, Mail, Telefon.
- **Kundenfeedback hängt am Recht, nicht an der Spaltenauswahl.** Wer „Ansehen + Feedback“ hat, behält die Spalte, auch wenn das Team „Kundenfeedback“ intern ausblendet; sonst könnte ein Klick im Team Kunden die Antwort nehmen.
- **Casting ändert sich nicht.** `share_liste_lesen` gibt das Casting wie vorher aus, der Leser kennt dafür weiter die festen Spalten und nie Mail oder Telefon.
- **Eine Quelle je Schicht, ein Test dazwischen.** Schlüssel und Standards stehen im Team (`MASTERLISTE_SPALTEN`), in der DB (`masterliste_gast_felder`) und im Leser (`spalten.ts`); `MasterlisteGastSpaltenMigration.test.js` hält sie gleich.
- Im Spalten-Menü der Masterliste steht ein Satz, dass geteilte Zugänge dieselben Standardspalten zeigen.

## Folgen

- **Mail und Telefon der Creator gehen über den Link, sobald das Team die Spalte einblendet.** Beim Link-Zugang ohne Code kann jeder, der den Link hat, sie lesen. Wer das nicht will, lässt die Spalten aus; ein Schalter pro Liste nur für Gäste gibt es bewusst nicht (eine Auswahl, kein zweiter Zustand).
- Neue Standardspalten der Masterliste erscheinen bei Gästen erst, wenn `masterliste_gast_felder`, `spalten.ts` und die Gast-Tabelle sie aufnehmen. Der Paritätstest schlägt vorher an.
- Das Team sieht in der Vorschau (Code-Gast mit „Ansehen“) dieselbe Auswahl wie der Kunde.
- Rollout: erst Migration `20270122_masterliste_gast_spalten.sql`, dann `share-view` deployen, dann Frontend. Zwischen Migration und Deploy zeigen die alten Gast-Seiten ausgeblendete Spalten schon leer (Strich), neue Spalten fehlen noch. Der neue Leser verträgt auch die alte DB-Funktion: fehlt `spalten` in der Antwort, gelten die festen Spalten von früher.
