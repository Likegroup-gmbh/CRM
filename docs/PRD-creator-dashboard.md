# PRD: Creator-Dashboard (Dezember-Update)

Begriffe wie im Glossar (`CONTEXT.md`), Grundsatzentscheidung in ADR 0105, offene Teamfragen in `docs/creator-dashboard-abstimmung.md`. Ziel-Branch: `update/2026-12`.

## Problem Statement

Creator und ihre Managements bekommen heute alles einzeln: Briefing, Vertrag und Skript als PDF per Anschreiben, einen eigenen Link für Rohmaterial, eine Konzept-Einladung im Casting. Fertige Videos, Raw Cuts, unterschriebene Verträge, Rechnungen und Insights kommen per Mail oder Chat zurück und werden vom Team von Hand ins CRM gelegt. Bei mehreren parallelen Kooperationen verliert der Creator den Überblick, das Team verliert Zeit, und Lieferungen kommen falsch benannt oder unvollständig an (z. B. Rohmaterial ohne Namen, Raw Cut fehlt trotz Vertrag).

## Solution

Ein **Creator-Dashboard** je Creator außerhalb des CRM, im LikeBase-CI. Das Team schaltet einzelne Kooperationen frei. Der Creator (oder sein Management) sieht je Kooperation Briefing, Produkte, Vertrag, Konzepte, Skripte, Content-Stücke, Insights und Rechnungen, lädt dort hoch und pflegt seine Stammdaten. Alles, was er liefert, prüft das Team im CRM, bevor es gilt oder der Kunde es sieht.

## Rollen und Einstieg

- **Creator**: sieht sein eigenes Dashboard.
- **Management**: ein Zugang für das ganze Management. Beim ersten Öffnen nennt die Person ihren Namen. Oben wählt sie den Creator (nur Creator mit aktiver Zuordnung), danach sieht sie dasselbe wie der Creator.
- **Teilen**: Das Team kann den Zugang per Mail aus dem CRM schicken oder Link und Code kopieren (WhatsApp, Chat). Widerrufen und neuen Code erzeugen geht je Zugang.
- Login über Link plus Code oder Konto ist offen (Abstimmungsrunde). Das Design zeigt den Weg mit Link plus Code und Namenseingabe.

## Screens im Creator-Dashboard

### 1. Einstieg

- Link öffnen, Code eingeben (6 Ziffern), beim Management-Zugang zusätzlich Name.
- Zustände: Code falsch, zu viele Versuche (15 Minuten warten), Zugang widerrufen, Link ungültig.
- Sprache DE / EN umschaltbar (wie die heutige Upload-Seite).

### 2. Übersicht

- Kopf: Name des Creators. Beim Management zusätzlich die Creator-Auswahl.
- Liste der laufenden Kooperationen: Unternehmen bzw. Marke, Titel der Linie, nächste Frist (Content-Abgabe), offene Aufgaben als Zähler, etwa „Vertrag unterschreiben“, „2 Content-Stücke offen“, „Überarbeitung angefragt“, „Rechnung möglich“.
- Darunter eingeklappt **Abgeschlossen**: Kooperationen mit bezahlter letzter Rechnung, nur lesbar.
- **Meine Daten** (Stammdaten): Menü am Namen oben rechts (Person mit Chevron), nicht eigener Haupt-Nav-Tab.
- Leerzustand: Noch keine Kooperation freigeschaltet.

### 3. Kooperation

Kopf wie im Dummy: Kicker „Unternehmen · Creator“, Titel der Kooperation. Darunter Tabs. Ein Tab erscheint nur, wenn es für diese Kooperation etwas gibt.

| Tab | erscheint, wenn |
|---|---|
| Briefing | immer |
| Vertrag | ein Vertrag deckt die Kooperation |
| Konzepte | der Casting-Eintrag hat eine Konzept-Einladung |
| Skripte | mindestens ein Skript mit Kundenfreigabe hängt an einem Content-Stück |
| Videos | immer (Content-Stücke) |
| Insights | die Linie erwartet Posts (nicht bei Briefing-Typ Paid) |
| Rechnungen | immer, ggf. gesperrt mit Grund |

#### 3.1 Briefing

- Das Briefing der Linie in den drei Sektionen des Creator-Briefings (Kampagnenübersicht & Rahmen, Produkt & Kampagnenidee, Deine Aufgabe & Umsetzung). Altfelder nie.
- Produkte der Linie mit Name, Beschreibung, Link. Keine Personas.
- Rechts der Kampagnenrahmen (Plattformen, Seitenverhältnis, Videolänge), wie im Dummy.
- Briefing als PDF herunterladen.

#### 3.2 Vertrag

- Status in Creator-Sprache, Aktion daneben:

| Vertrag-Status | Anzeige für den Creator | Aktion |
|---|---|---|
| Erstellt / Gesendet / Verzögert | Bitte unterschreiben | PDF herunterladen, unterschriebenes PDF hochladen |
| Zur Prüfung | Wird geprüft | PDF ansehen |
| Gesendet nach Zurückweisung | Bitte erneut hochladen + Grund | hochladen |
| Unterschrieben | Unterschrieben | PDF herunterladen |

- Gebuchter Content als kleine Tabelle (Content-Stücke je Content-Format), Zahlungsziel, Lieferart (fertiges Video, Raw Cut oder Rohmaterial, dazu „Rohmaterial enthalten“, „Untertitel“).

#### 3.3 Konzepte

- Einreichungen der Konzept-Einladung mit Zustand: Eingereicht, In Abstimmung, Freigegeben, Abgelehnt (mit Kommentar des Teams).
- „Konzept einreichen“ öffnet das Creator-Sheet (01 Idee mit Arbeitstitel, 02 Einstieg / Hook, 03 Ablauf mit CTA, 04 Marke optional, eigenes Video, Referenzvideo, alternative Idee). Optional ein Content-Stück wählen.
- Kein Kundenfeedback sichtbar.

#### 3.4 Skripte

- Liste der Skripte mit Kundenfreigabe zu seinen Content-Stücken. Lesen im Dashboard und als PDF herunterladen. Interne Blöcke ausgeblendet.
- **Rückfrage** schreiben (am Skript, optional an einer Stelle). Er sieht nur seine eigenen Rückfragen und die Antworten des Teams, nie Kommentare des Kunden.

#### 3.5 Videos (Content-Stücke)

Eine Karte je Content-Stück: Video-Nr und Name, Content-Format, Content-Abgabe, Posting-Datum, Zustand, Upload-Felder nach Lieferart.

- **Upload-Felder**: fertiges Video oder Raw Cut (je nach Lieferart), Bilder. Bei Content-Stücken, die kein Story-Format haben, zusätzlich Stories. Rohmaterial, wenn die Lieferart es vorsieht oder „Rohmaterial enthalten“ angekreuzt ist.
- **Zustände je Content-Stück** (Anzeige für den Creator):

| Zustand | wann |
|---|---|
| Offen | noch nichts hochgeladen |
| In Sichtung | Datei liegt beim Team |
| Bitte neu hochladen | Team hat zurückgegeben, mit Rückmeldung |
| Beim Kunden | Team hat angenommen, Datei wartet auf den Kunden |
| Überarbeitung angefragt | Rückmeldung mit „Überarbeitung anfordern“, nächste Feedbackschleife offen |
| Freigegeben | Finale Version liegt vor |
| Raw Cut übernommen | Raw Cut angenommen, Schnitt beim Team |

- **Rückmeldung an Creator** steht unter der Karte, neueste oben, mit Datum.
- Ein Hinweis zeigt, was laut Lieferart noch fehlt (z. B. „Raw Cut fehlt“). Er sperrt nichts.
- **Rohmaterial**: Vor dem Upload wählt der Creator das Content-Stück (oder Allgemein) und optional eine Bezeichnung. Die Liste zeigt den neuen Namen (`Creator_Video-N_Bezeichnung_Laufnummer`) und den Originalnamen. Vom Team markierte Dateien stehen oben mit „Bitte ersetzen“, Grund und Button „Ersetzen“. Hinzufügen geht immer, Löschen nicht.
- Upload-Fortschritt, Fehler (Dateityp, zu groß, abgebrochen) wie auf der heutigen Upload-Seite. Max. 10 GB je Datei.

#### 3.6 Insights

- Je Content-Stück: Link zum Post eingeben oder Insights-Screenshots hochladen, auch mehrere (Instagram und TikTok). Bei Stories nur Screenshots.
- Zustand: Offen, Eingereicht, Bestätigt. Keine Zahlen der Auswertung.

#### 3.7 Rechnungen

- **Gesperrt**, solange der Vertrag nicht Unterschrieben ist oder nichts angeliefert ist (keine Datei an einem Content-Stück, auch In Sichtung, und kein Rohmaterial; Model-Verträge ausgenommen). Der Grund steht da („Dein Vertrag wird noch geprüft“, „Lade zuerst ein Video hoch“).
- **Checkliste der Rechnungsanforderungen** vor dem Upload, mit Werten zum Abschreiben: Empfänger LikeGroup GmbH, Jakob-Latscha-Straße 3, 60314 Frankfurt am Main; Brand; PO-Nummer; gebuchter Content; Kanalname; bei Management zusätzlich Agentur und Creator-Name. Hinweise zu Steuernummer/USt-ID, § 19 UStG, Zusatzkosten nur nach Absprache, KSK übernimmt LikeGroup.
- **Upload**: PDF, Liky liest es, der Creator prüft und korrigiert Rechnungsnummer, Rechnungsdatum, Nettobetrag, USt-Satz oder § 19, Zusatzkosten (getrennt), Skonto 3 % ja/nein. Angezeigte Fälligkeit: Zahlungsziel aus dem Vertrag, mit Skonto 7 Werktage.
- **Liste** der Rechnungen: Zur Prüfung, Zurückgewiesen (mit Grund, neu hochladen), Angenommen, Bezahlt. Mehrere Rechnungen je Kooperation möglich.

### 4. Meine Daten

- URL `?seite=daten`, Einstieg nur über das Menü an der Person (Creator: „Meine Daten“, Management: „Daten von …“ mit Name des gewählten Creators).
- Formular mit Speicherleiste unten (Ungespeicherte Änderungen / Alle Änderungen gespeichert · Zeitpunkt), Buttons Verwerfen und Speichern, keine Autosave. Geänderte Felder: Warn-Rand und „Noch nicht gespeichert“. Jeder Speichervorgang ist ein Eintrag im Änderungsprotokoll (Quelle Creator-Dashboard).
- **Bearbeitbar**: Mail, Telefon, Lieferadresse, Rechnungsadresse (Checkbox „Gleich wie Lieferadresse“), Geburtsdatum (freiwillig, TT.MM.JJJJ), Branchen (21 feste), Kinder (Ja/Nein, bei Ja Feld „Wie alt sind deine Kinder?“), Haustier (Ja/Nein, bei Ja „Welches Haustier?“), Besitz (Vorschläge oder freier Eintrag, Enter/„+ … als eigenen Eintrag hinzufügen“; neue Zeilen in `besitz` mit Kennzeichnung **eigener**), Instagram- und TikTok-Handle (ohne automatischen Profilabruf bei Änderung).
- **Vorschlag, noch abstimmen**: Vor- und Nachname (stehen im Vertrag), Sprachen, Portfolio-Link, Umsatzsteuerpflichtig.
- Bankdaten und Steuernummer gibt es im Creator-Datensatz nicht, sie stehen nur auf der Rechnung.
- **Nicht sichtbar**: Notizen, Rezension, Creator-Tags, Preise, Management- und Firmen-Zuordnung, Zahlen aus dem Profilabruf, Masterlisten, Creator-Typen, Hauptadresse (Vertrag).
- Verlassen mit offenen Änderungen: Dialog „Änderungen speichern?“ (Verwerfen, Speichern und verlassen); gilt für Zurück, Kooperations-Nav, Creator-Wechsel, Abmelden und Browser-Zurück.

## Gegenstücke im CRM

| Ort im CRM | Neu |
|---|---|
| Kooperation (Detail und Zeile) | „Im Creator-Dashboard freischalten“ mit Empfänger-Wahl (Creator, Management, Link kopieren), Zustand „freigeschaltet“, „Sperren“ |
| Creator-Detail / Management-Detail | Dashboard-Zugang: Link kopieren, neuer Code, widerrufen, Teilnehmer (Namen) |
| Verträge | Zustand „Zur Prüfung“ mit „Unterschrift bestätigen“ und „Zurückweisen“ (Pflichtgrund) |
| Videos-Tab / Kooperationstabelle | Datei „In Sichtung“ (nur Team sichtbar) mit „Annehmen“ und „Zurück an Creator“ (Pflichtkommentar); „Rückmeldung an Creator“ schreiben, optional „Überarbeitung anfordern“ |
| Rohmaterial-Ordner | Datei mit „Bitte ersetzen“ markieren (Grund), Anzeige Original- und neuer Name |
| Skript-Editor | Rückfragen des Creators als eigener Typ, nur Team, mit Antwort |
| Konzepte (Creator-Ideen) | unverändert, Zustände fließen ins Dashboard |
| Auswertung | Post-Entwürfe aus dem Dashboard (Screenshot) zum Bestätigen, Link-Posts sofort bestätigt |
| Rechnungen | Zustand „Zur Prüfung“ mit „Bestätigen“ und „Zurückweisen“ (Grund, gern über die Checkliste) |
| Creator-Detail | Tab „Änderungsprotokoll“: gruppiert je Speichern (Zeit · Name · Quelle · Feldanzahl), Spalten Feld / Alt / Neu / Aktionen; Filter Alle, Creator-Dashboard, CRM; „Wiederherstellen“ je Feldzeile |
| Creator-Detail / Management-Detail | Tab „Dashboard-Zugang“ (nur intern). Zugangsleiste: aktiv (Link kopieren, „Code erstellt am“, Neuer Code, Zugang widerrufen), über Management (Hinweis, „Eigenen Zugang anlegen“), widerrufen („Widerrufen am“, „Neuen Zugang anlegen“ mit neuem Link und Code), keiner („Zugang anlegen“ mit Empfänger-Wahl wie beim Freischalten). Ein neuer Code beendet keine laufenden Sitzungen, Widerrufen schon. Darunter Kooperationen (Suche, Filter Freigeschaltet / Nicht freigeschaltet / Gesperrt, Freischalten / Sperren je Zeile; in der Management-Akte alle Creator mit aktiver Zuordnung, Spalte Creator) und Teilnehmer (Rolle, Zuletzt geöffnet = letzter Aufruf der Übersicht) |

## User Stories

1. Als Creator mit drei parallelen Kooperationen möchte ich eine Übersicht mit offenen Aufgaben je Kooperation, damit ich weiß, was als Nächstes dran ist.
2. Als Management möchte ich mit einem Link die Kooperationen aller meiner Creator sehen und zwischen ihnen wechseln.
3. Als Creator möchte ich Briefing und Produkte lesen und das Briefing als PDF laden.
4. Als Creator möchte ich meinen Vertrag herunterladen und unterschrieben hochladen und sehen, ob er bestätigt ist.
5. Als Team möchte ich eine hochgeladene Unterschrift bestätigen oder mit Grund zurückweisen.
6. Als Creator möchte ich je Content-Stück fertiges Video oder Raw Cut, Bilder und Stories hochladen und sehen, wo es gerade steht.
7. Als Team möchte ich Creator-Dateien sichten, bevor der Kunde sie sieht, und mit Kommentar zurückgeben, ohne eine Feedbackschleife zu verbrauchen.
8. Als Team möchte ich Kundenfeedback aus Kommentaren, Chat oder Meetings zusammenfassen und dem Creator als Rückmeldung geben.
9. Als Creator möchte ich Rohmaterial einem Content-Stück zuordnen und benennen, damit der Cutter es findet.
10. Als Team möchte ich einzelne Rohmaterial-Dateien zum Ersetzen markieren, und der Creator ersetzt sie unter demselben Namen.
11. Als Creator möchte ich Ideen über meine Konzept-Einladung auch im Dashboard einreichen und ihren Stand sehen.
12. Als Creator möchte ich freigegebene Skripte lesen, herunterladen und Rückfragen stellen, die nur das Team sieht.
13. Als Creator möchte ich je Content-Stück den Link zum Post oder Insights-Screenshots abgeben.
14. Als Creator möchte ich vor dem Rechnungs-Upload sehen, was auf die Rechnung muss, mit allen Werten zum Abschreiben.
15. Als Team möchte ich eingereichte Rechnungen prüfen, bevor sie als gestellt zählen.
16. Als Creator möchte ich meine Kontaktdaten, Adressen und Angaben wie Kinder, Haustier und Besitz selbst pflegen.
17. Als Team möchte ich jede gespeicherte Änderung an den Stammdaten nachvollziehen und einen früheren Stand wiederherstellen.

## Implementation Decisions

- **Regeln** (alle im Glossar): Rechnung nur bei unterschriebenem Vertrag, für Team und Dashboard, Contracting ausgenommen. Bei im Dashboard freigeschalteten Kooperationen zusätzlich eine Anlieferung (Datei an einem Content-Stück oder Rohmaterial), Model-Verträge ausgenommen. Sperre in der Datenbank (`rechnung_sperren`). Eine Rechnung Zur Prüfung zählt weder als Unbezahlt noch als Offen, ihr Zahlungsziel läuft ab dem Rechnungsdatum. Bearbeitungsart folgt der Lieferart im Vertrag.
- **Vertrag-Status** bekommt „Zur Prüfung“. „Unterschrieben“ setzt nur noch das Bestätigen bzw. ein PDF, das das Team hochlädt.
- **Lieferart** bleibt Einfachauswahl im UGC-Vertrag. Influencer: fertiges Video. Videograph: Lieferumfang. Model: kein Upload.
- **Zugang** baut auf dem bestehenden Muster auf (`supabase/functions/_shared/zugang/`, Teilnehmer mit Namen wie `share_participants`).
- **Upload** nutzt den bestehenden Creator-Upload (`netlify/functions/_shared/creator-upload*.js`), der Video, Story, Bilder und Rohmaterial schon kennt. Neu sind der Zustand In Sichtung, Zuordnung und Benennung von Rohmaterial und das Ersetzen markierter Dateien. Die alte Upload-Seite bleibt für Kooperationen, die nicht freigeschaltet sind.
- **Insights** nutzen den Post-Ablauf aus ADR 0078.
- **Konzept** nutzt Konzept-Einladung, Einreichung und Creator-Sheet (ADR 0055, 0059).
- Dateien höchstens 400 Zeilen, Edge Functions mit `index.ts` als Router (Regel Dateigröße).

## Testing Decisions

- Rechnungssperre: Vertrag Zur Prüfung sperrt, Unterschrieben mit Anlieferung erlaubt, Rohmaterial allein reicht, ohne Dashboard-Freischaltung und bei Model reicht der Vertrag, Contracting ausgenommen.
- Sichtung: Zurückgeben verbraucht keine Feedbackschleife, angenommene Datei ist für die Kundenseite sichtbar, vorher nicht.
- Zugang: Management sieht nur Creator mit aktiver Zuordnung, gesperrte Kooperation ist unsichtbar.
- Änderungsprotokoll: Eintrag aus Dashboard und CRM; CRM-Merge innerhalb 30 s; Wiederherstellen je Feld mit neuem Protokolleintrag; Filter nach Quelle.
- Rohmaterial: Name aus Content-Stück, Bezeichnung und Laufnummer; Ersetzen nur bei markierten Dateien.
- Prior Art: `src/__tests__/CreatorUploadCopy.test.js`, `AuthServiceBoot.test.js`, Vitest mit gemockten Supabase-Clients.

## Out of Scope

- Benachrichtigung des Teams über Lieferungen (Teams-Meldung, Sammelansicht „Zu prüfen“): späteres Update.
- Creator-Portal mit Jobbörse.
- Dashboard im Casting vor der Buchung.
- Personas im Dashboard.
- Zahlen der Auswertung für den Creator.

## Abweichungen von Marcs Click-Dummy

- „Unterzeichnet“ heißt Unterschrieben.
- „V1 / V2“ sind Feedbackschleifen. Der Creator sieht den Zustand, keine Versionsnummer; interne Rückgaben zählen nicht.
- „Live-Link“ und „Link speichern“ werden zu Insights (Link oder Screenshot).
- Tab „Performance“ heißt Insights.
- „Zum Konzept“ / „Zum Video“ verlinken zwischen Konzepte- und Videos-Tab innerhalb der Kooperation.
- Die Konzepte-Tabelle mit Kunden-Status entfällt; der Creator sieht nur Zustände seiner Einreichungen.
- „Videos hochladen“ als Sammelbutton entfällt zugunsten von Upload-Feldern je Content-Stück.

## Offene Punkte

- Link plus Code oder Konto (Abstimmungsrunde).
- Rohmaterial je Content-Stück oder je Kooperation ablegen (Abstimmungsrunde). Die Zuordnung zum Content-Stück steht in beiden Fällen im Dateinamen.
- Wortlaut der Zustände im Dashboard (Vorschläge oben) mit dem Team abstimmen.
- Mobil: Creator öffnen Links meist am Handy. Die Entwürfe zeigen Desktop und Mobil, welche Ansicht führt, ist noch nicht entschieden.
