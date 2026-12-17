# 0101 Masterliste: Kundenfeedback als Verlauf je Eintrag, Zeilen-IDs nur für Feedback-Gäste

Die Masterliste bekommt eine Spalte „Kundenfeedback“: Kunden sagen je Creator, was sie davon halten, das Team antwortet. Das Konzept hat dafür schon einen Verlauf (`strategie_item_feedback`, ADR zur Konzept-Tabelle O4). Die Masterliste übernimmt Aufbau und Darstellung, nicht die Tabelle.

## Entscheidung

- **Eigene Tabelle `creator_list_member_feedback`** (je Eintrag `list_member_id`, dazu `list_id` per Trigger, `author_id`, `author_name`, `ist_kunde`, `text` bis 4000 Zeichen). Nur Lesen und Schreiben: Einträge lassen sich weder löschen noch bearbeiten (keine Policy, DELETE-Recht entzogen). Sie verschwinden nur mit dem Eintrag der Liste (`ON DELETE CASCADE`). Kein Realtime; die Spalte lädt beim Öffnen und zeigt eigene Einträge sofort.
- **RLS statt Client-Logik:** Lesen Admin/Mitarbeiter, Investor, Kunde des Unternehmens der Liste und Code-Gäste mit `rechte = 'feedback'` (`masterliste_feedback_gast_lesen`). Schreiben nur als man selbst (`author_id = auth.uid()`), als Team, Kunde des Unternehmens oder Gast mit Feedback-Recht (`gast_has_share(..., true)`). Agent, Archiv und Testunternehmen sind wie bei den anderen Tabellen gesperrt.
- **Gäste brauchen Zeilen-IDs, der Link-Zugang nie:** Feedback hängt am Eintrag der Liste, die gekürzte Zeile aus `share_liste_lesen` trug aber keine ID. Die Funktion bekommt `p_mit_zeilen_id` (Standard `false`); nur `masterliste_gast_lesen` setzt es, und nur wenn der Gast Feedback-Recht hat. `share-view` ruft den Leser ohne Flag auf, der Link-Zugang sieht also weiter keine IDs. Der Leser übernimmt die ID nur, wenn sie eine UUID ist.
- **Registry:** `ZUGANG_REGELN.creator_list.rechte` ist jetzt `['ansehen', 'feedback']`. Der Link-Zugang bleibt „Nur ansehen“ (ADR 0099).
- **Gemeinsamer Baustein:** Verlauf, Tag, „+N frühere“ und Eingabezeile stehen in `core/components/feedbackVerlauf.js` und werden von Konzept-Tabelle und Masterliste genutzt (gleiche Klassen `konzept-feedback*`). Der graue Kopf („Feedback“ + Tag „N Kunden-Feedback“) entfällt in der Masterliste (`kopf: false`): Spaltenkopf sowie Name und Zeit je Eintrag sagen schon alles. Die Konzept-Tabelle behält ihn, dort trägt er auch „Freigegeben“.

## Folgen

- Die Rolle Kunde hat in `PermissionSystem` noch keinen Zugriff auf Masterlisten. Die Policies sind für sie vorbereitet; sichtbar wird die Spalte für Kunden erst, wenn die Seite für sie freigeschaltet ist. Bis dahin schreiben Team und Code-Gäste.
- Team-Einträge sehen Kunden und Feedback-Gäste ebenfalls (ein Verlauf, kein interner Kanal).
- Wer nur „Ansehen“ hat, sieht das Feedback nicht, auch nicht über die API.
- Rollout: Migration `20270119_masterliste_kundenfeedback.sql`, dann `20270120_masterliste_gast_zeilen_id.sql`, dann `share-view` deployen, dann Frontend. Das Frontend lädt Feedback fehlertolerant (leer, wenn die Tabelle fehlt).
