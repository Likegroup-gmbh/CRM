# 0088 Content-Stück ist ein Kooperationsvideo, auch eine gebuchte Story

Die Kooperationstabelle bekommt pro gebuchter Lieferung einen eigenen Videonamen, einen eigenen Preis, eine eigene Content-Abgabe und ein eigenes Posting-Datum („Kosten pro Content-Stück – eigener Preis je Reel, Story oder Video“). Bisher war eine Story kein eigener Datensatz, sondern eine Datei an einem Kooperationsvideo (Ordner `Story_K` in der Feedbackschleife). Eine Story hatte damit weder Preis noch Posting-Datum.

## Entscheidung

- **Content-Stück = Kooperationsvideo.** Jede gebuchte Lieferung ist eine Zeile in `kooperation_videos`, auch eine Story. Was sie ist, sagt das Content-Format (ADR 0089), etwa „Instagram Story“.
- **„Anzahl gebuchter Videos“ zählt Content-Stücke.** Das Feld bleibt `kooperationen.videoanzahl`, das Label bleibt so, wie das Team es kennt.
- **Ablage unverändert.** Die Dateien einer Story-Zeile liegen wie bei jedem Video in `Video_N/Feedbackschleife_K` bzw. `Finale_Version`. Der Typ kommt aus der Dateiendung. Der Upload-Drawer blendet bei Zeilen mit Content-Format „Instagram Story“ den Story-Tab aus, damit keine Story an einer Story hängt.
- **Bestehende Story-Dateien bleiben**, wo sie sind: an ihrem Kooperationsvideo, im Videos-Tab unter „Stories“.

## Verworfen

- **Eigene Tabelle für Stories mit Preis.** Zwei Arten von Zeilen in einem Stack, zweimal Deadline, Posting-Datum, Freigabe und Post-Zuordnung. Der Videos-Tab, der Kalender und die Auswertung müssten beide kennen.
- **Preis nur je Video, Stories im Preis enthalten.** Das widerspricht der Anforderung „eigener Preis je Reel, Story oder Video“.
- **Eigener Ordner `Story_N` statt `Video_N` für Story-Zeilen.** Pfadlogik, Umzug und Gerüst müssten eine zweite Benennung kennen, ohne Mehrwert für den Kunden.

## Folgen

- Story-Zeilen erscheinen im Showcase, im Kalender (mit Posting-Datum) und in der Auswertung wie Videos.
- Eine Kooperation mit „3 Reels + 2 Stories“ hat 5 Kooperationsvideos. Das Auftragskontingent zählt weiter über die Kampagnenart jedes Content-Stücks.
