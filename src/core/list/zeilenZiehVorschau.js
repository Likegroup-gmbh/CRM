// Zeile am Griff ziehen: das native Ziehbild des Browsers fliegt beim
// Loslassen an die Startposition zurück, auch wenn die Zeile im DOM schon
// umsortiert ist. Deshalb bleibt das Browser-Bild leer. Eine eigene Vorschau
// folgt dem Zeiger und rastet in die neue Lücke ein. Die Nachbarzeilen
// gleiten per GSAP an ihren Platz.
//
// Skripte, Casting und Konzept nutzen denselben Ablauf.

import { gsap, prefersReducedMotion } from '../animation/gsap.js';

const GLEITEN = 0.18;
const EINRASTEN = 0.16;
const BLEIBT = Symbol('bleibt');

function leereZiehbild(dataTransfer) {
  if (typeof dataTransfer?.setDragImage !== 'function') return false;
  try {
    const leer = document.createElement('canvas');
    leer.width = 1;
    leer.height = 1;
    dataTransfer.setDragImage(leer, 0, 0);
    return true;
  } catch {
    return false;
  }
}

/** Klon der Zeile, der dem Zeiger folgt. Null, wenn der Browser kein leeres Bild setzt. */
export function baueZeilenVorschau(row, event, klasse = 'zeilen-drag-vorschau') {
  const rect = row.getBoundingClientRect();
  if (rect.height <= 0 || !leereZiehbild(event.dataTransfer)) return null;
  const tabelle = row.closest('table');
  const host = document.createElement('div');
  host.className = klasse;
  host.style.left = `${rect.left}px`;
  host.style.top = `${rect.top}px`;
  host.style.width = `${rect.width}px`;
  const table = document.createElement('table');
  table.className = tabelle?.className || 'data-table';
  table.style.width = `${rect.width}px`;
  table.style.tableLayout = 'fixed';
  const tbody = document.createElement('tbody');
  const klon = row.cloneNode(true);
  klon.draggable = false;
  [...row.children].forEach((cell, index) => {
    const ziel = klon.children[index];
    if (!ziel) return;
    ziel.style.width = `${cell.getBoundingClientRect().width}px`;
    ziel.style.position = 'static';
    ziel.style.left = 'auto';
  });
  tbody.appendChild(klon);
  table.appendChild(tbody);
  host.appendChild(table);
  document.body.appendChild(host);
  row.classList.add('is-drag-placeholder');
  return { host, x: event.clientX - rect.left, y: event.clientY - rect.top };
}

export function folgeZeiger(host, offset, event) {
  if (!host || !offset || (!event.clientX && !event.clientY)) return;
  host.style.left = `${event.clientX - offset.x}px`;
  host.style.top = `${event.clientY - offset.y}px`;
}

export function kopiereZelle(host, row, selector) {
  if (!host || !selector) return;
  const text = row.querySelector(selector)?.textContent;
  const ziel = host.querySelector(selector);
  if (ziel && text) ziel.textContent = text;
}

/** Anker für insertBefore am Elternknoten der Zielzeile, oder BLEIBT. Null heißt ans Ende. */
export function naechsterAnker(gezogen, ziel, clientY) {
  const eltern = ziel.parentNode;
  if (!eltern || ziel === gezogen) return BLEIBT;
  const gleicherEltern = gezogen.parentNode === eltern;
  const kinder = [...eltern.children];
  const von = kinder.indexOf(gezogen);
  const nach = kinder.indexOf(ziel);
  if (nach < 0 || (gleicherEltern && von < 0)) return BLEIBT;

  const box = ziel.getBoundingClientRect();
  let anker;
  if (box.height > 0) {
    const unten = clientY > box.top + box.height / 2;
    if (gleicherEltern && von < nach && !unten) return BLEIBT;
    if (gleicherEltern && von > nach && unten) return BLEIBT;
    anker = unten ? ziel.nextSibling : ziel;
  } else if (gleicherEltern) {
    anker = von < nach ? ziel.nextSibling : ziel;
  } else {
    anker = ziel;
  }
  if (anker === gezogen || (gleicherEltern && gezogen.nextSibling === anker)) return BLEIBT;
  return anker;
}

function zellenVon(row) {
  return [...row.querySelectorAll('td')];
}

/**
 * Nur Zellen mit Inline-Transform anfassen: gsap.set liest je Zelle den
 * Computed Style und haengt abgeloeste Zellen dafuer kurz ins Dokument.
 * Ueber alle Zellen einer grossen Tabelle dauert das Sekunden.
 */
function loeseZellTransforms(zellen) {
  const betroffen = zellen.filter((zelle) => zelle.style.transform);
  if (!betroffen.length) return;
  gsap.killTweensOf(betroffen);
  gsap.set(betroffen, { clearProps: 'transform' });
}

function gleiteNachbarn(rows, vorher) {
  if (prefersReducedMotion()) return;
  rows.forEach((row) => {
    const alt = vorher.get(row);
    if (alt == null) return;
    const dy = alt - row.getBoundingClientRect().top;
    if (Math.abs(dy) < 1) return;
    const zellen = zellenVon(row);
    if (!zellen.length) return;
    gsap.fromTo(zellen,
      { y: dy },
      { y: 0, duration: GLEITEN, ease: 'power2.out', overwrite: true, clearProps: 'transform' }
    );
  });
}

/** Schiebt die Zeile an die neue Lücke, wenn die Mitte der Zielzeile überschritten ist. */
export function verschiebeZeile(gezogen, ziel, clientY) {
  const anker = naechsterAnker(gezogen, ziel, clientY);
  if (anker === BLEIBT) return false;
  const tabelle = gezogen.closest('table') || ziel.parentNode;
  const andere = [...tabelle.querySelectorAll('tr')].filter((row) => row !== gezogen);
  const vorher = new Map(andere.map((row) => [row, row.getBoundingClientRect().top]));
  loeseZellTransforms(andere.flatMap(zellenVon));
  ziel.parentNode.insertBefore(gezogen, anker);
  gleiteNachbarn(andere, vorher);
  return true;
}

export function lasseLos(row, host, { onFertig } = {}) {
  const fertig = () => {
    host?.remove();
    row?.classList.remove('is-drag-placeholder');
    onFertig?.();
  };
  if (!host) {
    fertig();
    return;
  }
  const ziel = row?.getBoundingClientRect();
  const jetzt = host.getBoundingClientRect();
  const nah = ziel && Math.abs(ziel.top - jetzt.top) < 2 && Math.abs(ziel.left - jetzt.left) < 2;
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

function loeseTransforms(root) {
  loeseZellTransforms([...root.querySelectorAll('td')]);
}

/**
 * Griff zieht die Zeile. onCommit läuft beim Loslassen, ausser der Drop
 * landete auf einem Gruppenkopf (onHeaderDrop hat true geliefert).
 * Gibt die Aufräumfunktion zurück.
 */
export function bindZeilenZiehen(root, {
  rowSelector,
  handleSelector = '.drag-handle',
  headerSelector = 'tr.category-header-row',
  vorschauKlasse = 'zeilen-drag-vorschau',
  onVerschoben,
  onCommit,
  onHeaderDrop
} = {}) {
  const state = { zieht: false, row: null, host: null, offset: null, aufHeader: false };
  const cleanups = [];
  const add = (el, type, fn) => {
    el.addEventListener(type, fn);
    cleanups.push(() => el.removeEventListener(type, fn));
  };

  add(root, 'mousedown', (e) => {
    const handle = e.target.closest?.(handleSelector);
    if (!handle || !root.contains(handle)) return;
    const row = handle.closest(rowSelector);
    if (row) row.draggable = true;
  });

  add(document, 'mouseup', () => {
    root.querySelectorAll(rowSelector).forEach((row) => { row.draggable = false; });
  });

  add(root, 'dragstart', (e) => {
    const row = e.target.closest?.(rowSelector);
    if (!row || !root.contains(row) || !row.draggable) return;
    state.host?.remove();
    state.zieht = true;
    state.row = row;
    state.aufHeader = false;
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', row.dataset.itemId || row.dataset.id || ''); } catch { /* jsdom */ }
    }
    const vorschau = baueZeilenVorschau(row, e, vorschauKlasse);
    state.host = vorschau?.host || null;
    state.offset = vorschau ? { x: vorschau.x, y: vorschau.y } : null;
  });

  const folge = (e) => {
    if (!state.zieht) return;
    folgeZeiger(state.host, state.offset, e);
  };

  add(root, 'drag', folge);

  add(root, 'dragover', (e) => {
    const gezogen = state.row;
    if (!state.zieht || !gezogen || !root.contains(gezogen)) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    folge(e);
    if (onHeaderDrop && headerSelector) {
      const header = e.target.closest?.(headerSelector);
      root.querySelectorAll(`${headerSelector}.drag-over`).forEach((el) => {
        if (el !== header) el.classList.remove('drag-over');
      });
      if (header && root.contains(header)) header.classList.add('drag-over');
    }
    const row = e.target.closest?.(rowSelector);
    if (!row || row === gezogen || !root.contains(row)) return;
    if (verschiebeZeile(gezogen, row, e.clientY)) onVerschoben?.(gezogen, state.host, root);
  });

  add(root, 'drop', (e) => {
    if (!state.zieht || !state.row || !onHeaderDrop || !headerSelector) return;
    const header = e.target.closest?.(headerSelector);
    if (!header || !root.contains(header)) return;
    e.preventDefault();
    const itemId = state.row.dataset.itemId || state.row.dataset.id || '';
    if (onHeaderDrop(header, itemId) === false) return;
    state.aufHeader = true;
    header.classList.remove('drag-over');
  });

  add(root, 'dragend', () => {
    const row = state.row;
    const host = state.host;
    const aufHeader = state.aufHeader;
    state.zieht = false;
    state.row = null;
    state.aufHeader = false;
    if (!row) return;
    row.draggable = false;
    if (headerSelector) {
      root.querySelectorAll(`${headerSelector}.drag-over`).forEach((el) => el.classList.remove('drag-over'));
    }
    if (aufHeader) {
      loeseTransforms(root);
      host?.remove();
      state.host = null;
      row.classList.remove('is-drag-placeholder');
      return;
    }
    const einrasten = new Promise((resolve) => {
      lasseLos(row, host, {
        onFertig: () => {
          if (state.host === host) state.host = null;
          resolve();
        }
      });
    });
    onCommit?.({ row, einrasten, root });
  });

  let aktiv = true;
  return () => {
    if (!aktiv) return;
    aktiv = false;
    cleanups.forEach((fn) => fn());
    loeseTransforms(root);
    state.host?.remove();
    state.host = null;
    state.zieht = false;
    state.row?.classList.remove('is-drag-placeholder');
    state.row = null;
    root.querySelectorAll('tr.is-drag-placeholder').forEach((row) => {
      row.classList.remove('is-drag-placeholder');
      row.draggable = false;
    });
  };
}
