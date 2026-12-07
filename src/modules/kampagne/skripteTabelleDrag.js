// skripteTabelleDrag.js
// Zeilen der Skripte-Tabelle am Griff ziehen. Gespeichert wird die sichtbare
// Reihenfolge der Linie (sortierung ab 0).
//
// Das native Ziehbild des Browsers fliegt beim Loslassen an die Startposition
// zurück, auch wenn die Zeile im DOM schon umsortiert ist. Deshalb ist das
// Browser-Bild leer. Eine eigene Vorschau folgt dem Zeiger und rastet in die
// neue Lücke ein. Die anderen Zeilen gleiten per GSAP an ihren Platz.

import { skripteService } from '../skripte/SkripteService.js';
import { gsap, prefersReducedMotion } from '../../core/animation/gsap.js';

const SKRIPTE_TAB = 'skripte';
const GLEITEN = 0.18;
const EINRASTEN = 0.16;
const BLEIBT = Symbol('bleibt');

function paneVon(detail) {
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

function leereZiehbild(dataTransfer) {
  if (typeof dataTransfer?.setDragImage !== 'function') return false;
  const leer = document.createElement('canvas');
  leer.width = 1;
  leer.height = 1;
  dataTransfer.setDragImage(leer, 0, 0);
  return true;
}

function baueVorschau(row, event) {
  const rect = row.getBoundingClientRect();
  if (rect.height <= 0 || !leereZiehbild(event.dataTransfer)) return null;
  const tabelle = row.closest('table');
  const host = document.createElement('div');
  host.className = 'skripte-drag-vorschau';
  host.style.left = `${rect.left}px`;
  host.style.top = `${rect.top}px`;
  host.style.width = `${rect.width}px`;
  const table = document.createElement('table');
  table.className = tabelle?.className || 'data-table';
  table.style.width = `${rect.width}px`;
  const tbody = document.createElement('tbody');
  const klon = row.cloneNode(true);
  [...row.children].forEach((cell, index) => {
    if (klon.children[index]) klon.children[index].style.width = `${cell.getBoundingClientRect().width}px`;
  });
  tbody.appendChild(klon);
  table.appendChild(tbody);
  host.appendChild(table);
  document.body.appendChild(host);
  row.classList.add('is-drag-placeholder');
  return { host, x: event.clientX - rect.left, y: event.clientY - rect.top };
}

function folgeZeiger(host, offset, event) {
  if (!host || !offset || (!event.clientX && !event.clientY)) return;
  host.style.left = `${event.clientX - offset.x}px`;
  host.style.top = `${event.clientY - offset.y}px`;
}

function kopiereNummer(host, row) {
  const nr = row.querySelector('td.col-nr')?.textContent;
  const zelle = host?.querySelector('td.col-nr');
  if (zelle && nr) zelle.textContent = nr;
}

/** Anker für insertBefore, oder BLEIBT wenn die Zeile schon richtig liegt. */
function naechsterAnker(gezogen, row, clientY) {
  const kinder = [...row.parentNode.children];
  const von = kinder.indexOf(gezogen);
  const nach = kinder.indexOf(row);
  if (von < 0 || nach < 0) return BLEIBT;
  const box = row.getBoundingClientRect();
  let anker;
  if (box.height > 0) {
    const unten = clientY > box.top + box.height / 2;
    if (von < nach && !unten) return BLEIBT;
    if (von > nach && unten) return BLEIBT;
    anker = unten ? row.nextSibling : row;
  } else {
    anker = von < nach ? row.nextSibling : row;
  }
  if (anker === gezogen || gezogen.nextSibling === anker) return BLEIBT;
  return anker;
}

function gleiteNachbarn(rows, vorher) {
  if (prefersReducedMotion()) return;
  rows.forEach((row) => {
    const dy = vorher.get(row) - row.getBoundingClientRect().top;
    if (Math.abs(dy) < 1) return;
    gsap.fromTo(row.querySelectorAll('td'),
      { y: dy },
      { y: 0, duration: GLEITEN, ease: 'power2.out', overwrite: true, clearProps: 'transform' }
    );
  });
}

function verschiebeZeile(gezogen, row, event, pane, host) {
  const anker = naechsterAnker(gezogen, row, event.clientY);
  if (anker === BLEIBT) return;
  const andere = [...gezogen.parentNode.querySelectorAll('tr.skripte-row')].filter((r) => r !== gezogen);
  const vorher = new Map(andere.map((r) => [r, r.getBoundingClientRect().top]));
  andere.forEach((r) => {
    const zellen = r.querySelectorAll('td');
    gsap.killTweensOf(zellen);
    gsap.set(zellen, { clearProps: 'transform' });
  });
  gezogen.parentNode.insertBefore(gezogen, anker);
  schreibeZeilenNummern(pane);
  kopiereNummer(host, gezogen);
  gleiteNachbarn(andere, vorher);
}

function lasseLos(detail, row, host) {
  if (!host) {
    row?.classList.remove('is-drag-placeholder');
    return;
  }
  const ziel = row?.getBoundingClientRect();
  const jetzt = host.getBoundingClientRect();
  const nah = ziel && Math.abs(ziel.top - jetzt.top) < 2 && Math.abs(ziel.left - jetzt.left) < 2;
  const fertig = () => {
    if (detail._skriptDragHost === host) detail._skriptDragHost = null;
    host.remove();
    row?.classList.remove('is-drag-placeholder');
  };
  if (!ziel || ziel.height <= 0 || nah || prefersReducedMotion()) {
    fertig();
    return;
  }
  gsap.to(host, {
    left: ziel.left,
    top: ziel.top,
    duration: EINRASTEN,
    ease: 'power2.out',
    overwrite: true,
    onComplete: fertig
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
  const pane = paneVon(detail);
  if (!pane) return;
  detail._skripteDragAbort?.abort();
  const abort = new AbortController();
  detail._skripteDragAbort = abort;
  const { signal } = abort;

  pane.addEventListener('mousedown', (e) => {
    const handle = e.target.closest?.('.drag-handle');
    if (!handle || !pane.contains(handle)) return;
    const row = handle.closest('tr.skripte-row');
    if (row) row.draggable = true;
  }, { signal });

  document.addEventListener('mouseup', () => {
    pane.querySelectorAll('tr.skripte-row').forEach((row) => { row.draggable = false; });
  }, { signal });

  pane.addEventListener('dragstart', (e) => {
    const row = e.target.closest?.('tr.skripte-row');
    if (!row || !pane.contains(row) || !row.draggable) return;
    detail._skriptDragHost?.remove();
    detail._skriptDragRow = row;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', row.dataset.id || '');
    const vorschau = baueVorschau(row, e);
    detail._skriptDragHost = vorschau?.host || null;
    detail._skriptDragOffset = vorschau ? { x: vorschau.x, y: vorschau.y } : null;
  }, { signal });

  pane.addEventListener('dragover', (e) => {
    const gezogen = detail._skriptDragRow;
    if (!gezogen || !pane.contains(gezogen)) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    folgeZeiger(detail._skriptDragHost, detail._skriptDragOffset, e);
    const row = e.target.closest?.('tr.skripte-row');
    if (!row || row === gezogen || !pane.contains(row)) return;
    verschiebeZeile(gezogen, row, e, pane, detail._skriptDragHost);
  }, { signal });

  pane.addEventListener('dragend', () => {
    const row = detail._skriptDragRow;
    const host = detail._skriptDragHost;
    detail._skriptDragRow = null;
    if (row) row.draggable = false;
    lasseLos(detail, row, host);
    void speichereReihenfolge(detail, pane);
  }, { signal });
}

export function loeseSkripteReihenfolge(detail) {
  detail?._skripteDragAbort?.abort();
  if (!detail) return;
  detail._skriptDragHost?.remove();
  detail._skripteDragAbort = null;
  detail._skriptDragRow = null;
  detail._skriptDragHost = null;
  detail._skriptDragOffset = null;
  document.querySelectorAll('tr.skripte-row.is-drag-placeholder').forEach((row) => {
    row.classList.remove('is-drag-placeholder');
  });
}
