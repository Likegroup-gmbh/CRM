# 0089 Content-Format als Mehrfachauswahl neben der Kampagnenart

Am Kooperationsvideo gab es zwei Felder: die Kampagnenart (`kampagnenart`, in der Tabelle als „Typ“, nur lesbar) und die Content-Art (`content_art`, Paid/Organisch/Influencer/Videograph/Whitelisting/Spark-Ad/Partnership Ad). Das Team will stattdessen ein Feld, das sagt, was ein Content-Stück ist: Plattform-Format und Art zusammen, mehrfach wählbar.

## Entscheidung

- **Neues Feld `kooperation_videos.content_format text[]`.** Erlaubt sind genau Instagram Reel, Instagram Story, TikTok, YouTube Long, YouTube Short, Influencer, UGC, IGC und Partnership Ad. Ein CHECK in der Datenbank sichert die Liste.
- **Content-Art entfällt in Tabelle und Formular.** Die Spalte `content_art` bleibt als Altfeld in der Datenbank.
- **Keine Umrechnung alter Werte.** Kooperationen von vorher zeigen ihre Content-Art als grauen Chip „alt“, solange kein Content-Format gesetzt ist. Das Dropdown bietet nur die neuen Werte an. Wer eins wählt, ersetzt die Anzeige des Altwerts.
- **Kampagnenart bleibt.** Sie zählt gegen das Kontingent des Auftrags (`auftrag_kampagnenart_blocks.video_anzahl`) und wird weiter im Formular gesetzt. In der Tabelle ist die Spalte „Typ“ ausgeblendet.

## Verworfen

- **Kampagnenart durch das Content-Format ersetzen.** Kontingent, Budget-Blöcke und die Obergrenze im Stepper hängen an der Kampagnenart. Das Content-Format hat keine 1:1-Entsprechung (UGC Paid ↔ UGC + Partnership Ad?).
- **Alte Content-Art automatisch umrechnen** (Paid/Organisch → UGC usw.). Die Werte bedeuten Nutzung, nicht Format. Eine falsche Umrechnung sähe richtig aus und fiele niemandem auf.
- **Enum-Typ statt CHECK.** Eine neue Option wäre eine Typänderung mit Sperre, ein CHECK wird in einer Migration ersetzt.

## Folgen

- Der Stepper im Formular und in der Tabelle übernimmt für neue Zeilen das Content-Format der letzten Zeile.
- Auswertungen nach Content-Art sehen für neue Content-Stücke nichts mehr. Wer nach Format auswerten will, nimmt `content_format`.
