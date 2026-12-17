# 0104 Ampel des Ist-CPM je Kampagne

Die Stufen des Ist-CPM (Top ≤ 20, Günstig ≤ 30, Üblich ≤ 50, Teuer ≤ 60, Sehr teuer) waren fest im Code. Was „günstig“ ist, hängt aber von Branche, Format und Kunde ab: 25 € je 1.000 Aufrufe ist bei einer Telekom-Kampagne gut, bei einer Nischenmarke schlecht. Der Paper-Entwurf „00 · Übersicht · Auswertung · Ampel bearbeiten offen“ zeigt dafür einen Knopf „Ampel anpassen“ im Kopf von Wirkung & Kosten.

## Entscheidung

- **Die Grenzen gehören zur Kampagne:** `kampagne.cpm_grenzen jsonb`, vier aufsteigende ganze Euro von 1 bis 999, NULL heißt Standard 20/30/50/60. Kein eigenes Objekt, keine Historie: die Ampel ist eine Lesehilfe, keine Kennzahl, die man nachvollziehen muss.
- **Gilt überall, wo der Ist-CPM steht:** Spalte und Kachel der Auswertung, Status-Tag im Gruppenkopf, Report-PDF; auf der Kampagnenseite und in jeder Produktion der Kampagne. `baueModell` trägt `cpmGrenzen`, `cpmStufen` und `cpmEigen`, alle Renderer nehmen die Stufen aus dem Modell statt aus `CPM_STUFEN`.
- **Anpassen nur auf der Kampagnenseite und nur das Team** (`darfErfassen() && darfKostenSehen()`). Die Datenbank prüft dasselbe per Trigger (`is_admin_or_mitarbeiter()`), weil Schreibrechte auf `kampagne` nicht spaltengenau sind und andere Rollen die Kampagne aktualisieren dürfen. Kunden sehen die neuen Grenzen beim nächsten Laden.
- **Entwurf im Popover, wirksam erst mit „Speichern“.** Keine Live-Vorschau im Report: der Report springt sonst bei jedem Klick auf Plus, und Kunden könnten einen halben Stand sehen. Abbrechen, Escape und Klick daneben verwerfen.
- **Kein Neuzeichnen nach dem Speichern.** Die Werte ändern sich nicht, nur ihre Einordnung. `auswertungAmpelMotion.js` stellt die vorhandenen Knoten über `data-cpm-*` um, alles in einer GSAP-Timeline: der Punkt gleitet, das Wort rollt aus und ein, Segmente und Status-Tag blenden per CSS über, die Grenzen unter der Kachel zählen. Bei reduzierter Bewegung steht sofort der Endstand. Danach rendern Kategorie, Filter und Sortierung mit dem neuen Modell.

## Folgen

- Migration `20270123_kampagne_cpm_grenzen.sql` muss vor dem Frontend live sein. Fehlt die Spalte, lädt der Report mit dem Standard weiter (`ladeAmpel` warnt nur).
- `CPM_STUFEN` bleibt als Standard für Aufrufer ohne Modell (Beispieldaten des PDF, Tests).
- RLS lässt ein verbotenes UPDATE ohne Fehler auf null Zeilen laufen; `speichereAmpel` liest deshalb die Zeile zurück und meldet sonst „keine Berechtigung“.
