# Plan: Rechnungsampel in der Auftragsdetails-Liste

## Ziel

Die Tabelle unter `/auftragsdetails` (Listenansicht und Grid-Ebene „Items“, z. B.
`/auftragsdetails?unternehmen=…&marke=…`) bekommt eine neue Spalte **„Rechnungen“**.
Sie zeigt je Auftragsdetail einen farbigen Punkt, der sagt, ob von den Creatorn
noch Rechnungen eingefordert werden müssen.

Nur interne Nutzer sehen die Spalte. Kunden-Logins (`list.isKunde`) sehen sie nicht.

## Fachregel (verbindlich)

Grundlage ist der Rechnungsstatus **je Kooperation** aus der vorhandenen Funktion
`buildKoopRechnungsStatusMap` in `src/core/budget/koopFakturierung.js`. Sie liefert
je Kooperation mit Rechnung `'Bezahlt'`, `'Teilweise bezahlt'` oder den Status der
neuesten Rechnung (`'Offen'`, `'Rückfrage'`, `'An Qonto gesendet'`, …).
Kooperationen ohne Rechnung fehlen in der Map.

| Farbe  | Bedingung |
|--------|-----------|
| Grau   | Das Auftragsdetail hat keine Kooperation. |
| Rot    | Es gibt Kooperationen, aber keine einzige davon hat eine Rechnung. |
| Grün   | Es gibt Kooperationen und **alle** haben den Status `'Bezahlt'`. |
| Orange | Alles andere: mindestens eine Kooperation hat eine Rechnung, aber nicht alle sind `'Bezahlt'` (z. B. einige ohne Rechnung, einige offen oder teilweise bezahlt). |

Die Prüfung läuft in dieser Reihenfolge: Grau, Rot, Grün, Orange.

Hinweise:
- Eine gestellte, aber noch nicht bezahlte Rechnung zählt als **Orange**, nicht als
  Rot. Die PMs sollen nur sehen, ob noch Rechnungen eingefordert werden müssen;
  offene Zahlungen verfolgt die Buchhaltung in ihrer eigenen Ansicht.
- „Teilweise bezahlt“ zählt nicht als bezahlt, ergibt also Orange.
- Rechnungen ohne `kooperation_id` werden ignoriert.

## Datenkette

```
auftrag_details.auftrag_id  (1:1, jeder Auftrag hat genau ein Auftragsdetail)
  -> kampagne.auftrag_id
    -> kooperationen.kampagne_id
      -> rechnung.kooperation_id
      -> kooperation_videos.kooperation_id   (nur für das Honorar-Soll)
```

`buildKoopRechnungsStatusMap` braucht die Videos, um „Bezahlt“ von „Teilweise
bezahlt“ zu unterscheiden (Soll aus Video-EK bzw. Kooperations-EK, ADR 0015).
Deshalb werden die Videos mitgeladen.

## Umsetzung in 5 Schritten

Jede neue Datei bleibt unter 400 Zeilen (Regel `.cursor/rules/dateigroesse.mdc`).
`src/modules/auftrag/AuftragsdetailsList.js` hat schon über 1000 Zeilen: dort nur die
wenigen unten genannten Zeilen ergänzen, keine neue Logik hineinschreiben.

### Schritt 1: Reine Logik (ohne Supabase, ohne DOM)

Neue Datei `src/core/budget/rechnungsAmpel.js`:

```js
import { buildKoopRechnungsStatusMap } from './koopFakturierung.js';

// Rueckgabe: { farbe: 'grau'|'rot'|'orange'|'gruen', anzahlKoops, anzahlBezahlt, anzahlOhneRechnung }
export function berechneRechnungsAmpel({ kooperationen = [], videos = [], rechnungen = [] } = {}) { … }

// kampagnen: [{ id, auftrag_id }]
// Rueckgabe: Map(auftragId -> Ergebnis von berechneRechnungsAmpel)
// Jede uebergebene auftragId bekommt einen Eintrag, auch ohne Kooperationen (dann grau).
export function rechnungsAmpelNachAuftrag({ auftragIds = [], kampagnen = [], kooperationen = [], videos = [], rechnungen = [] } = {}) { … }
```

Vorgehen in `berechneRechnungsAmpel`:
1. `anzahlKoops = kooperationen.length`. Bei 0 kommt `grau` zurück.
2. `statusMap = buildKoopRechnungsStatusMap({ kooperationen, videos, rechnungen })`.
3. `anzahlOhneRechnung` = Kooperationen, deren `id` nicht in `statusMap` steht.
4. `anzahlBezahlt` = Kooperationen mit `statusMap[id] === 'Bezahlt'`.
5. Ist `anzahlOhneRechnung === anzahlKoops`, ist die Farbe `rot`. Ist `anzahlBezahlt === anzahlKoops`, ist sie `gruen`. Sonst ist sie `orange`.

`rechnungsAmpelNachAuftrag` gruppiert Kooperationen über `kampagne_id` und dann
`auftrag_id`, gibt jeder Gruppe nur ihre eigenen Videos und Rechnungen (gefiltert über
`kooperation_id`) und ruft für jede Gruppe `berechneRechnungsAmpel` auf.

### Schritt 2: Laden aus Supabase

Neue Datei `src/modules/auftrag/rechnungsAmpelLaden.js`:

```js
// Rueckgabe: Map(auftragId -> Ampel). Bei Fehler: leere Map (Tabelle darf nicht brechen).
export async function ladeRechnungsAmpeln(auftragIds) { … }
```

Abfragen, in dieser Reihenfolge, jeweils nur mit den nötigen Spalten:
1. `kampagne`: `id, auftrag_id`, Filter `.in('auftrag_id', auftragIds)`
2. `kooperationen`: `id, kampagne_id, einkaufspreis_netto`, Filter `.in('kampagne_id', kampagneIds)`
3. `kooperation_videos`: `kooperation_id, einkaufspreis_netto`, Filter `.in('kooperation_id', koopIds)`
4. `rechnung`: `kooperation_id, status, nettobetrag, nettobetrag_steuerfrei, ist_schlussrechnung, created_at`, Filter `.in('kooperation_id', koopIds)`

Abfrage 3 und 4 laufen parallel mit `Promise.all`. Wenn eine Liste leer ist, wird die
Abfrage übersprungen (kein `.in(…, [])`).

Lange ID-Listen werden in Stücke zu 100 IDs aufgeteilt, und jedes Stück wird mit
`.range(offset, offset + 999)` geladen, bis weniger als 1000 Zeilen kommen (Supabase
liefert höchstens 1000 Zeilen pro Abfrage). Diese kleinen Helfer bleiben privat in der
Datei, es gibt keine gemeinsame `utils.js`.

Danach `rechnungsAmpelNachAuftrag(...)` aufrufen und das Ergebnis zurückgeben.
Bei jedem Fehler: `console.warn` und `new Map()` zurückgeben.

Geladen wird **nur für die gerade sichtbare Seite** (25 Zeilen), nicht für alle
Auftragsdetails im Grid.

### Schritt 3: Zelle rendern

Neue Datei `src/modules/auftrag/rechnungsAmpelZelle.js`:

```js
import { escapeHtml } from '../../core/format.js';

export function renderRechnungsAmpel(ampel) { … }
```

- Ohne `ampel` (Laden fehlgeschlagen): `'-'` zurückgeben.
- Sonst nur einen Punkt ohne Text ausgeben und die vorhandene Klasse
  `auftrag-ampel__dot` aus `assets/styles/components.css` wiederverwenden:

```html
<span class="rechnungs-ampel" title="…" aria-label="…">
  <span class="auftrag-ampel__dot" style="background:…;"></span>
</span>
```

Farben (CSS-Variablen aus `assets/styles/variables.css`):

| farbe  | Hintergrund            | Tooltip (`title` und `aria-label`) |
|--------|------------------------|-------------------------------------|
| grau   | `var(--gray-400)`      | `Noch keine Kooperation` |
| rot    | `var(--error-500)`     | `{n} Kooperation(en), noch keine Rechnung` |
| orange | `var(--orange-500)`    | `{bezahlt} von {n} bezahlt, {ohneRechnung} ohne Rechnung` |
| gruen  | `var(--success-500)`   | `Alle {n} Kooperationen bezahlt` |

Den Tooltip-Text mit `escapeHtml` ausgeben. Optional in `components.css` direkt unter
`.auftrag-ampel__dot` ergänzen: `.rechnungs-ampel { display: inline-flex; align-items: center; }`.

### Schritt 4: In die Tabelle einbauen

**`src/modules/auftrag/AuftragsdetailsFolderRenderer.js`**
1. Neue exportierte Funktion `tableColspan(list)`, die `'8'` für Kunden liefert,
   `'12'` mit Bulk-Delete und sonst `'11'` (bisher 8/11/10, interne Nutzer bekommen +1).
2. In `tableHtml` diese Funktion statt der bisherigen `colspan`-Zeile nutzen.
3. Im `<thead>` direkt **nach** `<th>Status</th>` einfügen:
   `${!list.isKunde ? '<th class="col-ad-rechnungen">Rechnungen</th>' : ''}`

**`src/modules/auftrag/AuftragsdetailsList.js`**, Methode `updateTable(details)`:
1. Imports ergänzen: `ladeRechnungsAmpeln`, `renderRechnungsAmpel`, `tableColspan`.
2. Im Konstruktor `this._ampelRequestId = 0;` ergänzen.
3. Am Anfang von `updateTable`, nach dem `tbody`-Check:
   ```js
   const ampelToken = ++this._ampelRequestId;
   const auftragIds = (details || []).map(d => d.auftrag_id).filter(Boolean);
   const ampeln = this.isKunde || auftragIds.length === 0
     ? new Map()
     : await ladeRechnungsAmpeln(auftragIds);
   if (ampelToken !== this._ampelRequestId) return;
   ```
   Der Token verhindert, dass bei schnellem Seitenwechsel eine veraltete Seite gerendert wird.
4. Im Empty-State die feste `colspan`-Berechnung durch `tableColspan(this)` ersetzen.
5. In der Zeile direkt nach `<td>${renderAuftragAmpel(auftrag.status)}</td>`:
   ```js
   ${!this.isKunde ? `<td class="col-ad-rechnungen">${renderRechnungsAmpel(ampeln.get(detail.auftrag_id))}</td>` : ''}
   ```

Sonst nichts an `AuftragsdetailsList.js` ändern.

### Schritt 5: Tests

1. **Neu: `src/__tests__/RechnungsAmpel.test.js`**, nur reine Logik aus Schritt 1.
   Muster für Testdaten: `src/__tests__/KoopAbrechenbarkeit.test.js`. Fälle:
   - keine Kooperation → grau
   - 2 Kooperationen, keine Rechnung → rot
   - 2 Kooperationen, beide mit bezahlter Rechnung in Höhe des Solls → grün
   - 2 Kooperationen, eine bezahlt, eine ohne Rechnung → orange
   - 2 Kooperationen, beide mit Rechnung `'Offen'` → orange
   - 1 Kooperation mit bezahlter Rechnung unter dem Soll (`'Teilweise bezahlt'`) → orange
   - Rechnung ohne `kooperation_id` ändert nichts (bleibt rot)
   - `rechnungsAmpelNachAuftrag`: zwei Aufträge werden getrennt bewertet, und ein Auftrag
     ohne Kampagnen bekommt trotzdem einen Eintrag (grau)
   - Zähler `anzahlKoops`, `anzahlBezahlt`, `anzahlOhneRechnung` stimmen
2. **Neu: `src/__tests__/RechnungsAmpelZelle.test.js`**: richtige Farbe und richtiger Tooltip
   je `farbe`, `'-'` bei `undefined`.
3. **Anpassen: `src/__tests__/AuftragsdetailsList.test.js`**: Der Test
   „rendert Auftrag als erste Inhaltsspalte …“ erwartet eine feste Kopfzeile. Dort
   `'Rechnungen'` nach `'Status'` einfügen. Falls es einen Kunden-Test für die
   Kopfzeile gibt, muss dort **keine** neue Spalte erscheinen.
4. Die neuen Dateinamen in `src/__tests__/Dateigroesse.test.js` aufnehmen, als Eintrag in
   `DATEI_MUSTER`, z. B. `{ ordner: 'src/modules/auftrag', muster: /^rechnungsAmpel/ }` und
   `{ ordner: 'src/core/budget', muster: /^rechnungsAmpel/ }`. Bei den Tests das Muster
   `RechnungsAmpel` in die große `src/__tests__`-Regex ergänzen.

Prüfen mit: `npx vitest run src/__tests__/RechnungsAmpel src/__tests__/AuftragsdetailsList src/__tests__/Dateigroesse src/__tests__/KoopAbrechenbarkeit`

## Abnahme im Browser

1. Als interner Nutzer `/auftragsdetails?unternehmen=f0e0bbef-4a27-48f4-afba-d584056e0c68&unternehmen_name=SharkNinja+Germany+GmbH&marke=2c99f6ea-b9b7-4834-8930-7af3140578e4&marke_name=Ninja` öffnen.
2. Die Spalte „Rechnungen“ steht rechts neben „Status“, und jede Zeile hat einen Punkt mit Tooltip.
3. Stichprobe: Ein Auftragsdetail öffnen und in der Kooperationsübersicht prüfen, ob der
   Rechnungsstatus der Kooperationen zur Farbe passt.
4. Seite wechseln (Pagination) und Listenansicht umschalten: Punkte werden neu geladen,
   ohne Fehler in der Konsole.
5. Als Kunde: Die Spalte fehlt, und der Leerzustand der Tabelle füllt die volle Breite.

## Nicht Teil dieser Aufgabe

- Filtern oder Sortieren nach Ampelfarbe.
- Automatisches Neuladen, wenn eine Rechnung in einem anderen Tab geändert wird
  (beim nächsten Öffnen der Liste ist der Stand aktuell).
- Ausgangsrechnungen an Kunden: Die Ampel betrachtet nur Creator-Rechnungen (Tabelle `rechnung`).
- Aufteilen von `AuftragsdetailsList.js` in kleinere Module (eigene Aufgabe).
