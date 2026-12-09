# 0090 Feedback in der Kooperationstabelle hängt an der Datei

Die Kooperationstabelle hatte sechs Feedback-Spalten (LG Feedback 1–3, Kunde Feedback 1–3). Jede war eine Notiz je Video, Runde und Seite in `kooperation_video_comment`, ohne Bezug zur Datei. Mehrere Dateien einer Feedbackschleife teilten sich eine Notiz. Im Videos-Tab dagegen hängt jeder Video-Kommentar an genau einer Datei (`kooperation_video_zeitkommentar.asset_id`), optional mit Timecode.

## Entscheidung

- **Eine Spalte „Upload & Feedback“ statt sechs.** Sie zeigt die aktuelle Fassung (Feedbackschleife v1–v3), ihren Status (Wartet auf Kunde / Feedback erhalten), den letzten Kommentar und ein Feld, um einen Kommentar an genau diese Datei zu schreiben. Enter oder Verlassen des Feldes speichert, wie bei den alten Feedback-Spalten. Dazu kommt der Upload-Button mit dem bestehenden Drawer, der in `<Kooperation>/Videos/Video_N/Feedbackschleife_K` ablegt.
- **Feedback ist ein Video-Kommentar.** Tabelle, Player der Tabelle und Videos-Tab schreiben dieselbe Art Kommentar. Kunde und Team sehen dasselbe an derselben Stelle, auch die Teams-Meldung (ADR 0066) greift.
- **Alte Notizen bleiben lesbar.** Die sechs Spalten sind ausgeblendet, nicht gelöscht, und lassen sich über „Tabelle anpassen“ wieder einblenden. Die Status-Logik zählt sie weiter als Kundenfeedback.

## Verworfen

- **`asset_id` an die Runden-Notizen hängen.** Dann gäbe es zwei Kommentarsysteme mit Dateibezug.
- **Feedback-Spalten zusätzlich behalten.** Zwei Orte für dieselbe Rückmeldung, und keiner weiß, welcher gilt.

## Folgen

- Ein Kommentar aus der Tabelle hat keinen Timecode. Wer eine Stelle im Video meint, öffnet die Vollansicht.
- `VideoFeedbackRepository` schreibt keine neuen Runden-Notizen mehr aus der Tabelle. Die Tabelle `kooperation_video_comment` bleibt für den Altbestand.
