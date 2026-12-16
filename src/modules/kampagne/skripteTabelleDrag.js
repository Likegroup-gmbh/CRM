// skripteTabelleDrag.js
// Zeilen der Skripte-Tabelle am Griff ziehen. Gespeichert wird die sichtbare
// Reihenfolge der Linie (sortierung ab 0).
// Die Ziehvorschau teilt sich Skripte mit Casting und Konzept
// (core/list/zeilenZiehVorschau.js).

import { skripteService } from '../skripte/SkripteService.js';
import { bindZeilenZiehen, kopiereZelle } from '../../core/list/zeilenZiehVorschau.js';

const SKRIPTE_TAB = 'skripte';

function paneVon() {
  return document.getElementById(`workflow-pane-${SKRIPTE_TAB}`);
}

function zeilenIds(pane) {
  return [...pane.querySelectorAll('tr.skripte-row')].map((row) => row.dataset.id).filter(Boolean);
}

function schreibeZeilenNummern(pane) {
  [...pane.querySelectorAll('tr.skripte-row')].forEach((row, index) => {
    const zelle = row.querySelector('td.col-nr');
    if (zelle) zelle.textContent = String(index + 1);
  });
}

function setzeDomReihenfolge(pane, ids) {
  const tbody = pane.querySelector('tbody');
  if (!tbody) return;
  const zeilen = new Map([...tbody.querySelectorAll('tr.skripte-row')].map((row) => [row.dataset.id, row]));
  ids.forEach((id) => {
    const row = zeilen.get(id);
    if (row) tbody.appendChild(row);
  });
}

async function speichereReihenfolge(detail, pane) {
  const liste = detail._workflowData?.[SKRIPTE_TAB];
  const ids = zeilenIds(pane);
  if (!ids.length || !liste?.length) return;
  if (ids.join('|') === liste.map((s) => s.id).join('|')) return;
  if (detail._skriptSortBusy) {
    detail._skriptSortNochmal = true;
    return;
  }

  const vorher = liste.map((s) => s.id);
  const nachId = new Map(liste.map((s) => [s.id, s]));

  detail._skriptSortBusy = true;
  try {
    do {
      detail._skriptSortNochmal = false;
      const aktuell = zeilenIds(pane);
      schreibeZeilenNummern(pane);
      detail._workflowData[SKRIPTE_TAB] = aktuell
        .map((id, index) => (nachId.has(id) ? { ...nachId.get(id), sortierung: index, skript_nr: index + 1 } : null))
        .filter(Boolean);
      await skripteService.updateSkripteSortierung(aktuell);
    } while (detail._skriptSortNochmal);
    window.toastSystem?.show('Sortierung gespeichert', 'success');
  } catch (error) {
    console.error('Skript-Reihenfolge speichern fehlgeschlagen:', error);
    detail._workflowData[SKRIPTE_TAB] = vorher.map((id) => nachId.get(id)).filter(Boolean);
    setzeDomReihenfolge(pane, vorher);
    schreibeZeilenNummern(pane);
    window.toastSystem?.show('Fehler beim Speichern der Sortierung', 'error');
  } finally {
    detail._skriptSortBusy = false;
  }
}

/** Griff zieht die Zeile. Hängt am Pane, damit ein Neutext der Tabelle die Bindung behält. */
export function bindSkripteReihenfolge(detail) {
  const pane = paneVon();
  if (!pane) return;
  detail._skripteDragAbort?.abort();
  const abort = new AbortController();
  detail._skripteDragAbort = abort;
  const stop = bindZeilenZiehen(pane, {
    rowSelector: 'tr.skripte-row',
    vorschauKlasse: 'skripte-drag-vorschau',
    onVerschoben(gezogen, host) {
      schreibeZeilenNummern(pane);
      kopiereZelle(host, gezogen, 'td.col-nr');
    },
    onCommit() {
      void speichereReihenfolge(detail, pane);
    }
  });
  abort.signal.addEventListener('abort', stop);
}

export function loeseSkripteReihenfolge(detail) {
  if (!detail) return;
  detail._skripteDragAbort?.abort();
  detail._skripteDragAbort = null;
  document.querySelectorAll('tr.skripte-row.is-drag-placeholder').forEach((row) => {
    row.classList.remove('is-drag-placeholder');
  });
  document.querySelectorAll('.skripte-drag-vorschau').forEach((el) => el.remove());
}
