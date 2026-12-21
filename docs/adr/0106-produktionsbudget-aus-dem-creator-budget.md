# 0106 Produktionsbudget aus dem Creator-Budget

> Teilweise ersetzt ADR 0035: gesetzte Produktionsbudgets summieren sich gegen das Creator-Budget, nicht mehr gegen das Volumen.

Bei Influencer-Kampagnen mit Agentur-Fee und KSK zeigte der Schritt „Produktion“ im Wizard das ganze Auftrags-Netto als frei (Shark Beauty: 520.736,47 € statt 456.699,29 €). Fee und KSK ließen sich so als Produktionsbudget vergeben. Produktionen ohne eigenes Budget rechneten dagegen schon gegen das Creator-Budget (ADR 0035, zweiter Absatz), die Kampagnenliste wieder gegen das Volumen, sobald die Kampagne kein eigenes Creator-Budget hatte. Drei Decken für denselben Topf.

## Entscheidung

- **Eine Decke: das Creator-Budget.** Reihenfolge überall: Creator-Budget der Kampagne, dann das des Auftrags, im Altbestand ohne Creator-Budget das Volumen, zuletzt das Auftrags-Netto. `kampagneCreatorDecke` und `kampagneBudgetPot` in `produktionsbudget.js` sind die Quelle; der Drawer „Produktionsbudget“, die Verbrauchsanzeige und `_budgetTotal` in `get_kampagnen_list` folgen ihr.
- **Wizard rechnet wie das Speichern.** `logic/creatorBudget.js` rechnet Netto minus Zusatzleistungen, Agentur-Fee und KSK (nur was eingeschaltet ist) und verteilt das auf die Kampagnen nach Volumen wie `allocateCreatorBudgets` beim Speichern. Persistence, Vorschau-Karte, Schritt „Produktion“ und Validator nutzen dieselbe Funktion.
- Hinweis im Schritt und im Drawer: „X von Y Creator-Budget vergeben, Rest Z“. Fehlermeldung: „Die Summe der Produktionsbudgets übersteigt das Creator-Budget der Kampagne“.

## Folgen

- Bestehende Daten bleiben gültig: zum Zeitpunkt der Änderung lag keine Kampagne mit Summe der Produktionsbudgets über dem Creator-Budget vor.
- Ohne Agenturleistungen ist das Creator-Budget das Netto; für diese Aufträge ändert sich nichts.
- Der Verbrauch (Verkaufspreis netto) bleibt wie er ist; ob Einkaufspreise oder Zusatzkosten mitzählen, ist eine eigene Frage.
- Rollout: Migration `20270125_budget_topf_creator_budget.sql` (ersetzt nur den COALESCE, Rest der Funktion bleibt) und Frontend sind unabhängig voneinander.
