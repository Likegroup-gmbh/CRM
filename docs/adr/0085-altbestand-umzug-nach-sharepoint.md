# 0085 Altbestand wird nach SharePoint umgezogen

ADR 0082 ließ den Altbestand (`ablage = 'dropbox'`) als Link stehen. Den Umzug der Upload-Spalten hatte es verworfen, weil er den gerade entfernten Läufer mit Dropbox-API gebraucht hätte. Die Dateien aus eigenen Spalten (Fragebogen, Insights, Bestellung, Briefing, …) werden aber gebraucht und sollen wie neue Uploads unter `<Kooperation>/<Spaltenname>/` liegen. Mit der Kündigung von Dropbox wären die Links tot.

Stand beim Entscheid: 671 Spalten-Dateien (ca. 2 GB), dazu 49 Videos, 2 Storys, 8 Bilder, 19 Verträge, 9 unterschriebene Verträge und 8 Rechnungs-PDFs. Quellen sind Dropbox-Freigabelinks, 42 Freigabelinks aus persönlichen OneDrives und einzelne Supabase-Storage-Pfade.

## Entscheidung

- **Einmal-Skript statt Läufer.** `scripts/medienablage/altbestand-umziehen.mjs` läuft lokal mit `.env` (Service-Key, SharePoint-Konfiguration, Zertifikat aus dem Vault). Es gibt keine neue Tabelle, keine Function und keinen Zeitplan.
  - Standard ist der Trockenlauf. Er nennt je Zeile das Ziel und schreibt nichts. Geschrieben wird nur mit `--ausfuehren`.
  - Filter: `--typ`, `--id`, `--spalte`, `--limit`. `--links` fragt im Trockenlauf die Dropbox-Links an (Größe, tote Links).
  - `--parallel N` überträgt N Dateien gleichzeitig. Ordner werden nacheinander angelegt, damit keiner doppelt entsteht. Nur ein Prozess zur Zeit: Jeder Lauf lädt die offenen Zeilen einmal am Anfang.
  - Der Report liegt in `reports/altbestand-umzug/` (gitignored, enthält Dateinamen und Links von Kunden).
- **Dropbox ohne Token.** Ein Freigabelink mit `dl=1` liefert die Datei samt Range-Requests. Die Bytes gehen in 10-MiB-Stücken in eine Upload-Session mit `deferCommit`. Liefert der Link eine HTML-Seite, ist er tot (`dropbox_keine_datei`).
  - Toter Link mit `DROPBOX_*` in der Env-Datei: Die Dropbox-API sucht eine aktive Datei mit exakt demselben Namen. Nur bei genau einem Treffer wird von dort geladen (`dropbox_ersatz` im Report). Widerrufene Links auf verschobene Verträge und Videos kommen so noch mit.
  - OneDrive-Links: Kopie im Tenant (`freigabeAufloesen` + `kopieren`).
  - Supabase-Storage: ganz in den Speicher, dann in die Session.
- **Ziel aus den Fachspalten, nicht aus dem alten Dropbox-Pfad.** Es gelten dieselben Register-Funktionen wie beim Upload: `spalteZiel`, `zielOrdner` und `dokumentKette`. Spalten-Dateien landen also in `<Kooperation>/<Spaltenname>/[Video_<N>_<Thema>/]`, die Zelle zeigt danach den Ordner. Steht in der Zelle schon ein eigener Wert, bleibt er. Ein Dropbox-Link wird ersetzt.
- **Die Bestandszeile wird umgestellt, nicht neu angelegt.** `uploaded_by`, `created_at`, Titel und Kommentare bleiben. Promote-Finale ziehen mit (`asset.umstellen`).
- **Fortsetzbar, ohne Duplikate.**
  - Offen ist, was noch `ablage = 'dropbox'` hat.
  - Vor dem Commit steht eine `ablage_upload`-Zeile mit `kontext.altbestand = { tabelle, id }`. Der Abgleich wartet dann auf die Zeile (`upload_laeuft`), statt selbst ein Asset anzulegen.
  - Bricht ein Lauf nach dem Commit ab, findet der nächste Lauf die Datei über diese Zeile wieder. Mit gemerkter `item_id` ist sie sicher die eigene, sonst nur bei gleichem Namen im Zielordner und ohne andere Zeile.
  - War der Abgleich doch schneller (Unique-Konflikt auf `drive_id, item_id`), weicht seine Zeile.
  - Keine Größenprüfung nach dem Commit. SharePoint schreibt Metadaten in Office- und JPEG-Dateien, die gespeicherte Größe weicht dann ab. Vollständigkeit sichern die Längenprüfung je Stück und Graph, das eine Session nur komplett abschließt.
- **Waisen bleiben Link.** Das betrifft Spalten-Dateien mit gelöschter Kooperation oder gelöschtem Video, Spalten an einer Kooperation einer anderen Kampagne und Dokumente ohne Bezug. Sie stehen als `uebersprungen` im Report.
- Dropbox wird nur gelesen, es wird nichts gelöscht.

## Verworfen

- **Läufer als Background-Function wiederbeleben** (wie `ablage-umzug-background` vor ADR 0082). Für einmalig rund 2 GB wären Claim-Tabelle, Notschalter und Zeitplan zu viel. Das Skript ist beliebig oft startbar und braucht keinen Zustand außer den Zeilen.
- **Waisen in einen Ordner `Unzugeordnet/<Spalte>/` legen.** Ohne Kooperation gibt es keinen fachlichen Ort. Die Dateien würden im Finder herumliegen, ohne dass das CRM sie zeigt.

## Folgen

- Ablauf: Trockenlauf, dann `--limit 5 --ausfuehren` mit einem Kooperations- und einem Video-Spaltenfall, dann der volle Lauf, bei Fehlern erneut.
- Dropbox erst kündigen, wenn der Report keine Fehler mehr zeigt. Waisen und unlösbare Fehler bleiben tote Links, wie in ADR 0082 beschrieben.
- Löst in ADR 0082 den Punkt „Bestand der Upload-Spalten umziehen“ unter „Verworfen“ ab.
- Ergebnis 26./27.11.2026: 644 Spalten-Dateien, 15 Videos, 5 Bilder, 5 Verträge, 7 unterschriebene Verträge und 5 Rechnungen liegen in SharePoint. Offen bleiben 44 tote Quellen: 24 gelöschte Dropbox-Dateien, 18 widerrufene OneDrive-Freigaben und 2 fehlende Storage-Objekte. Übersprungen wurden 27 Spalten-Waisen und 13 OneDrive-Ordnerlinks.
- Nebenbefund: `bereinigen()` in `pfad.js` repariert falsch dekodiertes UTF-8 und entfernt C1-Steuerzeichen. Graph lehnte solche Namen ab („Name from path does not match name from body“). Das gilt auch für neue Uploads.
