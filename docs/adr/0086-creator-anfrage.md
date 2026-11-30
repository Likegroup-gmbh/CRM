# 0086 Creator-Anfrage geht vor dem Kundenfeedback raus

Das Team sucht Creator auf Instagram und TikTok und trägt sie ins Casting ein. Danach werden alle mit Adresse auf einmal angefragt, nicht erst nach Prio 1 oder Prio 2 vom Kunden. Hat ein Creator ein aktives Management, geht die Anfrage dorthin, eine Mail je Management für alle seine Creator im Casting. Die Mail hat einen eigenen Link ohne Anhang. Dort antwortet der Empfänger je Creator mit Interesse oder Kein Interesse. Die Antwort setzt den Status.

## Entscheidung

- **Empfänger je Casting-Eintrag**, die erste passende Regel gewinnt:
  1. Management am Eintrag (aus einer Bewerbung).
  2. Aktives Management des Creators, bei mehreren das zuletzt verknüpfte (im Drawer umstellbar).
  3. Mail des Creators.
  4. Mail am Casting-Eintrag.
- **Management-Mail an die allgemeine Adresse**, pro Management auf einen Ansprechpartner umstellbar. Die Wahl wird am Management gemerkt.
- **Vorausgewählt** sind Einträge mit Adresse, Status Offen, ohne bisherige Creator-Anfrage und ohne Kundenfeedback Abgelehnt.
- **Status**: Senden setzt Angefragt, Interesse setzt In Verhandlung, Kein Interesse setzt Abgesagt. Die Antwort ist änderbar, bis das Team den Status über In Verhandlung hinaus setzt.
- **Reply-To** ist der Mitarbeiter, der sendet. Er bekommt bei jeder Antwort eine kurze Mail.
- Eigene Tabellen `creator_anfrage` (je Mail) und `creator_anfrage_eintrag` (je Mail und Eintrag), nicht `anschreiben_log`. Das Log kennt nur Creator und Management mit ID, nicht den Casting-Eintrag.

## Verworfen

- **Erst nach Kundenfreigabe anfragen** (ADR 0057). Der Kunde soll eine Liste sehen, deren Creator schon Interesse gezeigt haben. Abgelehnte sind nie vorausgewählt.
- **Nur CRM-Datensätze als Empfänger** (ADR 0012). Die meisten gesourcten Einträge haben noch keinen Creator-Datensatz, nur eine Mail am Eintrag. Einen Datensatz nur für den Versand anzulegen, würde die Stammdaten mit Absagen füllen.
- **Eine Mail je Creator, auch beim Management.** Ein Management mit fünf Creatorn bekäme fünf fast gleiche Mails.

## Folgen

- Löst in ADR 0057 den Satz „Accounts von außen werden erst angefragt, wenn der Kunde freigibt“ ab.
- Ausnahme zu ADR 0012: Die Mail am Casting-Eintrag ist für die Creator-Anfrage ein gültiger Empfänger.
- Der Button im Casting heißt „Creator anschreiben“. Die Management-Anfrage steht im Toolbar-Menü.
