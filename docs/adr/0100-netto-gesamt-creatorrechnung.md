# Creatorrechnungen rechnen mit Netto gesamt, Zusatzkosten der Kooperation sind die Summe ihrer Rechnungen

Die Rechnungsliste zeigte in der Spalte „Nettobetrag“ nur das Honorar. Zusatzkosten standen nur im Formular („Netto gesamt vor Skonto“). Kundenrechnungen wurden nach der Liste gestellt und fielen zu niedrig aus (Alina Peper 1/1: 5.700 € statt 6.200 € gezahlt). Dazu kam der Sync Rechnung → Kooperation, der die VK-Zusatzkosten an drei Stellen verfälschte: Brutto-Zusatzkosten wurden auf netto zurückgerechnet, bei mehreren Rechnungen galt nur die zuletzt gespeicherte, und der VK-USt-Satz wurde aus einer USt abgeleitet, die die Zusatzkosten schon enthielt. Dadurch stieg der Satz mit jedem Sync (bis über 30 %). Verbrauchtes Budget und die Kundenrechnung lesen genau diese Felder.

Entscheidung:

- `rechnung.netto_gesamt` ist eine generated column: `nettobetrag + nettobetrag_steuerfrei + ksk_betrag + zusatzkosten`. Brutto erfasste Zusatzkosten zählen voll, sie sind ein durchlaufender Posten. Listen, Detailseiten, Kacheln, Dashboard-Creatorkarte und Berichtsstand lesen diesen Wert. Die Schlüssel im Berichtsstand bleiben stehen (`nettobetrag` trägt jetzt Netto gesamt), weil eingefrorene Stände sie so erwarten.
- Die Soll-Seite enthält dieselben Posten: Soll = Creatoranteil (EK) + EK-Zusatzkosten + KSK-Selbstzahler-Aufschlag. Das gilt für „Offen“ auf der Creatoranteil-Kachel, „Noch nicht gestellt“ im Investor-Dashboard und „Netto Creator Kosten“ in der Rechnungsliste.
- Der Restbetrag für Teilrechnungen bleibt beim reinen Honorar (ADR 0015). Zusatzkosten und KSK sperren keine weitere Teilrechnung.
- Der Sync setzt EK- und VK-Zusatzkosten der Kooperation auf die Summe der Zusatzkosten aller ihrer Rechnungen. Er läuft, sobald eine Rechnung der Kooperation Zusatzkosten hat, und übernimmt so auch Kürzungen. USt wird nur auf Netto-Zusatzkosten gerechnet, Brutto-Zusatzkosten gehen ohne Aufschlag ins Gesamt. Den bestehenden USt-Satz leitet er mit den Zusatzkosten in der Basis ab und rastet auf 19, 7 oder 0 % ein, wenn der Satz im möglichen Intervall liegt. Damit ändert ein erneuter Sync nichts mehr.
- Die Monatsauswertung nimmt bei KSK-Selbstzahlern den Aufschlag aus `rechnung.ksk_betrag`. Bisher stand dort 0. Das Formular setzt den Aufschlag auch dann, wenn nur der Creator Selbstzahler ist, deshalb entscheidet die Rechnung.
- `scripts/zusatzkosten-nachziehen.mjs` zieht die Bestandsdaten mit derselben Rechnung nach. Ohne `--apply` gibt es nur einen Report aus, mit der VK-Differenz je Auftrag als Grundlage für die Nachberechnung beim Kunden.

## Considered Options

- **Nur die Spalte umbenennen und Zusatzkosten daneben zeigen**: Behebt die Anzeige, aber Summen, „Offen“ und Verbrauchtes Budget bleiben falsch.
- **Brutto-Zusatzkosten auf netto zurückrechnen**: Steuerlich sauberer, entspricht aber nicht dem, was gezahlt und dem Kunden weiterberechnet wird. Entscheid: voll.
- **Soll ohne Zusatzkosten, Ist mit**: „Offen“ würde bei jeder Rechnung mit Zusatzkosten negativ.
- **netto_gesamt beim Speichern schreiben**: Altdaten blieben NULL, und jeder Schreibpfad müsste mitziehen. Die generated column ist sofort für alle 1.763 Rechnungen richtig.

## Consequences

- Der Dry-Run vom 16.12.2026 zeigt 33 Kooperationen mit falschen Zusatzkosten (VK zusammen rund 2.220 € zu wenig, Lascana allein rund 1.490 €) und 118 mit falscher USt bzw. falschem Gesamt aus der Satz-Drift. Einzelne Kooperationen werden kleiner (Antonia Hemmer 35/1: 500 € geplant, 398,20 € abgerechnet).
- `DASHBOARD_VERSION` steigt auf 4. Antwortet die Netlify-Function noch mit dem alten Stand, rechnet der Browser selbst.
- Contracting-Rechnungen haben keine Zusatzkosten und sind nicht betroffen.
- Wird eine Rechnung gelöscht, zieht der Sync nicht nach. Die nächste gespeicherte Rechnung der Kooperation oder ein erneuter Lauf des Skripts korrigiert das.
