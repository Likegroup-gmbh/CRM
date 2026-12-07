// Markup des Drawers "Skript verknüpfen" aus der Kooperationstabelle: Suche, randlose Tabelle
// der Kampagnen-Skripte, Footer mit Entfernen und Verknüpfen. Ein Skript je Content-Stück,
// die Checkboxen verhalten sich daher wie Radios. Tabellen-Look aus drawer-tabelle.css.

import { escapeHtml as esc } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { BUTTON_SPINNER, hinweisZeile, produktZelle, textZelle } from '../../core/ui/drawerTabelle.js';
import { STATUS_LABELS, STATUS_TAG_VARIANT } from './SkripteUtils.js';
import { skriptNrLabel } from './skriptNummern.js';

export const DRAWER_ID = 'link-skript-drawer';
const SPALTEN = 5;

export function skriptTitel(skript) {
  return skript?.titel || skript?.hook?.slice(0, 50) || '(ohne Titel)';
}

export function leerZeile(text) {
  return hinweisZeile(text, SPALTEN);
}

/** @param {{ kontext: string, istVerknuepft: boolean, editorPfad: string }} opts */
export function geruestHtml({ kontext, istVerknuepft, editorPfad }) {
  return `
    <div class="drawer-header">
      <div class="drawer-header-left">
        <h2 class="drawer-title" id="${DRAWER_ID}-titel">Skript verknüpfen</h2>
        <p class="drawer-subtitle">${esc(kontext)}</p>
      </div>
      <button type="button" class="drawer-close-btn" aria-label="Schließen">&times;</button>
    </div>
    <div class="drawer-body">
      <div class="drawer-tabelle-kopf">
        <input type="search" class="form-input" data-suche autocomplete="off"
               placeholder="Skripte suchen …" aria-label="Skripte durchsuchen">
        <div class="drawer-tabelle-kopf__zeile">
          <p class="drawer-tabelle-kopf__meta" data-zaehler>Lade Skripte …</p>
          ${istVerknuepft
            ? `<a href="${esc(editorPfad)}" class="table-link drawer-tabelle-kopf__link" data-action="open-linked-skript">Verknüpftes Skript öffnen</a>`
            : ''}
        </div>
      </div>
      <div class="drawer-tabelle">
        <table aria-labelledby="${DRAWER_ID}-titel">
          <colgroup>
            <col class="drawer-tabelle__auswahl"><col><col style="width: 240px"><col style="width: 168px"><col style="width: 112px">
          </colgroup>
          <thead>
            <tr>
              <th class="drawer-tabelle__auswahl" scope="col" aria-label="Auswahl"></th>
              <th scope="col">Skript</th>
              <th scope="col">Produkt</th>
              <th scope="col">Status</th>
              <th scope="col">Verknüpft</th>
            </tr>
          </thead>
          <tbody data-liste>${leerZeile('Lade Skripte …')}</tbody>
        </table>
      </div>
    </div>
    <div class="drawer-footer drawer-tabelle-footer">
      <p class="drawer-tabelle-footer__status" role="status" data-status>Nichts ausgewählt</p>
      <button type="button" class="mdc-btn mdc-btn--cancel" data-action="close">
        <span class="mdc-btn__icon" aria-hidden="true">${icon('x-circle-filled')}</span>
        <span class="mdc-btn__label">Abbrechen</span>
      </button>
      ${istVerknuepft
        ? `<button type="button" class="mdc-btn mdc-btn--danger" data-action="entfernen">
            <span class="mdc-btn__label">Verknüpfung entfernen</span>
          </button>`
        : ''}
      <button type="button" class="mdc-btn mdc-btn--create" data-action="verknuepfen" disabled>
        <span class="mdc-btn__icon mdc-btn__icon--check" aria-hidden="true">${icon('check-filled')}</span>
        <span class="mdc-btn__spinner" aria-hidden="true">${BUTTON_SPINNER}</span>
        <span class="mdc-btn__label">Verknüpfen</span>
      </button>
    </div>`;
}

function statusZelle(status) {
  if (!status) return textZelle('');
  const label = STATUS_LABELS[status] || status;
  const variant = STATUS_TAG_VARIANT[status] || 'tag--type';
  return `<td><span class="tag tag--status ${variant}">${esc(label)}</span></td>`;
}

function verknuepftText(anzahl) {
  if (!anzahl) return '';
  return anzahl === 1 ? '1 Video' : `${anzahl} Videos`;
}

/**
 * @param {object[]} skripte sichtbare Skripte
 * @param {{ gewaehlt: string|null, verknuepft: Map<string, Set<string>> }} zustand
 */
export function zeilenHtml(skripte, { gewaehlt, verknuepft }) {
  return skripte.map((skript) => {
    const an = skript.id === gewaehlt;
    const titel = skriptTitel(skript);
    const tooltip = [skriptNrLabel(skript), titel, skript.strategie_item?.strategie?.name].filter(Boolean).join(' · ');
    return `
      <tr class="drawer-tabelle__zeile${an ? ' is-gewaehlt' : ''}" data-skript-id="${esc(skript.id)}">
        <td class="drawer-tabelle__auswahl">
          <input type="checkbox" data-skript-wahl aria-label="${esc(titel)} auswählen"${an ? ' checked' : ''}>
        </td>
        <td class="drawer-tabelle__name" title="${esc(tooltip)}">${esc(titel)}</td>
        ${produktZelle(skript.produkt)}
        ${statusZelle(skript.status)}
        ${textZelle(verknuepftText(verknuepft.get(skript.id)?.size || 0))}
      </tr>`;
  }).join('');
}
