# 0097 Kunde sieht Ist-CPM, Kostenkachel und Spiegelung

ADR 0095 und 0096 hängten Ist-CPM und „Kosten pro 1.000 Aufrufe“ an `canSeePricing`, also sah der Kunde beides nie: weder die Spalte „Ist-CPM“ noch die Kachel oben rechts in „Wirkung & Kosten“ (dort rückte Link-Klicks nach), und im PDF-Popover fehlte der Schalter „Ist-CPM“. Die Spiegelung zeigte ihm zwei normale Posts. Der Kunde soll die Auswertung aber so sehen wie das Team, nur lesend.

## Entscheidung

- **Ist-CPM und Kostenkachel sieht jeder, der die Auswertung liest** (`darfKostenSehen` in `auswertungRolle.js`): Preis-Sicht (Team, Investor) und Kunde bzw. Kunde-Editor. Gäste nie.
- **Grundlage bleibt nur der VK** (`kooperation_videos.verkaufspreis_netto`). Den sieht der Kunde seit der Spalte „Kosten“ in der Kooperationstabelle ohnehin, EK und Extrakosten lädt die Auswertung nicht. Der Client des Kunden lädt die Kosten jetzt mit, unter seiner RLS.
- **Das PDF des Kunden** bietet wie beim Team „Ist-CPM: Mit/Ohne“. Sein Hinweis nennt „Kosten je 1.000 Aufrufe“ statt „VK“.
- **Spiegelung:** Markierung („Spiegelung · …“, eingerückte Zeile) und die eine Ist-CPM-Zelle über Original und Spiegelung sieht auch der Kunde. Anlegen (Plus an der Zeile, Erfassen) bleibt beim Team, weil der Kunde `kooperation_post` nicht schreibt.

## Folgen

- In ADR 0095 und 0096 sind „Kunde sieht keine Kosten und keinen Ist-CPM“ und „Kunden sehen zwei normale Posts“ damit überholt.
