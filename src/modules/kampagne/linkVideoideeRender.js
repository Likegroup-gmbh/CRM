// Markup des Drawers "Videoidee verknüpfen": Suche, randlose Tabelle gruppiert nach
// Konzept-Freigabe, Footer mit Verknüpfen. Eine Videoidee je Content-Stück, die Checkboxen
// verhalten sich daher wie Radios. Tabellen-Look aus drawer-tabelle.css.

import { escapeHtml as esc } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { BUTTON_SPINNER, hinweisZeile as zeileUeberAlle, produktZelle } from '../../core/ui/drawerTabelle.js';

export const DRAWER_ID = 'link-videoidee-drawer';
const SPALTEN = 4;


export function geruestHtml() {
  return `
    <div class="drawer-header">
      <div class="drawer-header-left">
        <h2 class="drawer-title" id="${DRAWER_ID}-titel">Videoidee verknüpfen</h2>
        <p class="drawer-subtitle">Videoidee aus den Konzepten dieser Kampagne wählen</p>
      </div>
      <button type="button" class="drawer-close-btn" aria-label="Schließen">&times;</button>
    </div>
    <div class="drawer-body" data-body>
      <div class="drawer-tabelle-kopf">
        <input type="search" class="form-input" data-suche autocomplete="off"
               placeholder="Videoideen suchen …" aria-label="Videoideen durchsuchen">
        <p class="drawer-tabelle-kopf__meta" data-zaehler>Lade Videoideen …</p>
      </div>
      <div class="drawer-tabelle">
        <table aria-labelledby="${DRAWER_ID}-titel">
          <colgroup><col class="drawer-tabelle__auswahl"><col><col style="width: 240px"><col style="width: 200px"></colgroup>
          <thead>
            <tr>
              <th class="drawer-tabelle__auswahl" scope="col" aria-label="Auswahl"></th>
              <th scope="col">Videoidee</th>
              <th scope="col">Produkt</th>
              <th scope="col">Konzept</th>
            </tr>
          </thead>
          <tbody data-liste>${hinweisZeile('Lade Videoideen …')}</tbody>
        </table>
      </div>
    </div>
    <div class="drawer-footer drawer-tabelle-footer">
      <p class="drawer-tabelle-footer__status" role="status" data-status>Nichts ausgewählt</p>
      <button type="button" class="mdc-btn mdc-btn--cancel" data-action="close">
        <span class="mdc-btn__icon" aria-hidden="true">${icon('x-circle-filled')}</span>
        <span class="mdc-btn__label">Abbrechen</span>
      </button>
      <button type="button" class="mdc-btn mdc-btn--create" data-action="verknuepfen" disabled>
        <span class="mdc-btn__icon mdc-btn__icon--check" aria-hidden="true">${icon('check-filled')}</span>
        <span class="mdc-btn__spinner" aria-hidden="true">${BUTTON_SPINNER}</span>
        <span class="mdc-btn__label">Verknüpfen</span>
      </button>
    </div>`;
}

export function hinweisZeile(text) {
  return zeileUeberAlle(text, SPALTEN);
}

export function ideeText(idee) {
  return String(idee?.beschreibung || '').trim() || 'Videoidee ohne Beschreibung';
}

function gruppeHtml(titel, anzahl, frei) {
  return `
    <tr class="drawer-tabelle__gruppe">
      <td class="drawer-tabelle__auswahl">
        <span class="drawer-tabelle__punkt${frei ? ' drawer-tabelle__punkt--frei' : ''}" aria-hidden="true"></span>
      </td>
      <td colspan="${SPALTEN - 1}">
        <span class="drawer-tabelle__gruppe-titel">
          <span class="table-group-label">${esc(titel)}</span>
          <span class="table-group-count">${anzahl}</span>
        </span>
      </td>
    </tr>`;
}

function konzeptZelle(idee, { kannFreigeben, laufend }) {
  if (idee.skript_freigabe) {
    return '<td class="drawer-tabelle__aktion"><span class="status-badge success">Freigegeben</span></td>';
  }
  if (!kannFreigeben) return '<td class="drawer-tabelle__aktion drawer-tabelle__leer-zelle">-</td>';
  return `
    <td class="drawer-tabelle__aktion">
      <button type="button" class="mdc-btn mdc-btn--secondary mdc-btn--sm${laufend ? ' is-loading' : ''}"
              data-freigeben="${esc(idee.id)}"${laufend ? ' disabled' : ''}>
        <span class="mdc-btn__icon mdc-btn__icon--check" aria-hidden="true">${icon('skript-freigabe', { size: 14 })}</span>
        <span class="mdc-btn__spinner" aria-hidden="true">${BUTTON_SPINNER}</span>
        <span class="mdc-btn__label">Für Skript freigeben</span>
      </button>
    </td>`;
}

function zeileHtml(idee, { gewaehlt, kannFreigeben, laufend }) {
  const text = ideeText(idee);
  const an = idee.id === gewaehlt;
  const titel = [text, idee.strategie?.name].filter(Boolean).join(' · ');
  return `
    <tr class="drawer-tabelle__zeile${an ? ' is-gewaehlt' : ''}" data-idee-id="${esc(idee.id)}">
      <td class="drawer-tabelle__auswahl">
        <input type="checkbox" data-idee-wahl aria-label="Videoidee auswählen"${an ? ' checked' : ''}>
      </td>
      <td class="drawer-tabelle__name" title="${esc(titel)}">${esc(text)}</td>
      ${produktZelle(idee.produkt)}
      ${konzeptZelle(idee, { kannFreigeben, laufend: laufend.has(idee.id) })}
    </tr>`;
}

/**
 * @param {object[]} ideen sichtbare Videoideen
 * @param {{ gewaehlt: string|null, kannFreigeben: boolean, laufend: Set<string> }} zustand
 */
export function zeilenHtml(ideen, zustand) {
  const frei = ideen.filter(i => i.skript_freigabe);
  const offen = ideen.filter(i => !i.skript_freigabe);
  return [
    frei.length ? gruppeHtml('Konzept freigegeben', frei.length, true) : '',
    ...frei.map(i => zeileHtml(i, zustand)),
    offen.length ? gruppeHtml('Noch nicht freigegeben', offen.length, false) : '',
    ...offen.map(i => zeileHtml(i, zustand))
  ].join('');
}
