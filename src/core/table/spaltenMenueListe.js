// spaltenMenueListe.js
// Listenansicht des Spalten-Menüs: Kopf, Zeilen (Griff, Checkbox, Name, Stift), feste Aktion
// „Eigene Spalte hinzufügen“ unter der Liste. Nur die Liste scrollt.

import { escapeHtml } from '../format.js';
import { icon } from '../icons/IconSystem.js';

export const ZEILE = '.spalten-menue__zeile';
export const BEWEGLICHE_ZEILE = `${ZEILE}[data-beweglich]`;

/**
 * @typedef {object} SpaltenMenueEintrag
 * @property {string} id  Schlüssel der Sichtbarkeit und Reihenfolge
 * @property {string} label
 * @property {boolean} [beweglich=true]  false = steht fest (ohne Griff)
 * @property {string|null} [eigeneId]  ID der eigenen Spalte, zeigt den Stift
 * @property {string} [hinweis]  Tooltip am Namen
 */

function renderGriff(spalte, sortierbar) {
  if (!sortierbar) return '';
  if (spalte.beweglich === false) return '<span class="spalten-menue__griff is-leer" aria-hidden="true"></span>';
  return `<span class="spalten-menue__griff" data-spalte-griff title="Ziehen zum Sortieren" aria-hidden="true">${icon('griff')}</span>`;
}

function renderZeile(spalte, { istSichtbar, bereit, sortierbar, bearbeitbar }) {
  const id = escapeHtml(spalte.id);
  const label = escapeHtml(spalte.label);
  const beweglich = sortierbar && spalte.beweglich !== false;
  const hinweis = spalte.hinweis ? ` title="${escapeHtml(spalte.hinweis)}"` : '';
  const stift = bearbeitbar && spalte.eigeneId
    ? `<button type="button" class="spalten-menue__bearbeiten" data-spalte-bearbeiten="${escapeHtml(spalte.eigeneId)}" aria-label="${label} bearbeiten" title="Spalte bearbeiten">${icon('bearbeiten')}</button>`
    : '';
  return `
    <li class="spalten-menue__zeile" data-spalte="${id}"${beweglich ? ' data-beweglich draggable="false"' : ''}>
      ${renderGriff(spalte, sortierbar)}
      <label class="spalten-menue__wahl"${hinweis}>
        <input type="checkbox" class="spalten-menue__checkbox" data-spalte-toggle="${id}"${istSichtbar(spalte.id) ? ' checked' : ''}${bereit ? '' : ' disabled'}>
        <span class="spalten-menue__name">${label}</span>
      </label>
      ${stift}
    </li>`;
}

/**
 * @param {object} cfg
 * @param {string} cfg.titel
 * @param {SpaltenMenueEintrag[]} cfg.spalten
 * @param {(id: string) => boolean} cfg.istSichtbar
 * @param {boolean} cfg.bereit  false = Schalter gesperrt, bis der frische Stand geladen ist
 * @param {boolean} cfg.sortierbar
 * @param {boolean} cfg.bearbeitbar  eigene Spalten anlegen und bearbeiten
 * @param {string} [cfg.notiz]
 */
export function renderSpaltenListe({ titel, spalten, istSichtbar, bereit, sortierbar, bearbeitbar, notiz = '' }) {
  const zeilen = spalten.map(spalte => renderZeile(spalte, { istSichtbar, bereit, sortierbar, bearbeitbar })).join('');
  const hinzufuegen = bearbeitbar
    ? `<div class="spalten-menue__trenner" role="separator"></div>
       <button type="button" class="spalten-menue__hinzufuegen" data-spalte-hinzufuegen>${icon('hinzufuegen')}<span>Eigene Spalte hinzufügen</span></button>`
    : '';
  return `
    <div class="spalten-menue__kopf">
      <span id="spalten-menue-titel">${escapeHtml(titel)}</span>
      ${sortierbar ? '<span class="spalten-menue__hinweis">Ziehen zum Sortieren</span>' : ''}
    </div>
    <div class="spalten-menue__scroll"><ul class="spalten-menue__liste" aria-labelledby="spalten-menue-titel">${zeilen}</ul></div>
    ${notiz ? `<p class="spalten-menue__notiz">${escapeHtml(notiz)}</p>` : ''}
    ${hinzufuegen}`;
}

export function beweglicheReihenfolge(liste) {
  return [...(liste?.querySelectorAll(BEWEGLICHE_ZEILE) || [])].map(row => row.dataset.spalte);
}

export function stelleReihenfolgeHer(liste, ids) {
  if (!liste) return;
  const zeilen = new Map([...liste.querySelectorAll(BEWEGLICHE_ZEILE)].map(row => [row.dataset.spalte, row]));
  ids.forEach(id => {
    const row = zeilen.get(id);
    if (row) liste.appendChild(row);
  });
}
