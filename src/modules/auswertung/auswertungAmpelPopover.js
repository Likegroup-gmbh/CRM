// auswertungAmpelPopover.js
// „Ampel anpassen“ (Paper „00 · Übersicht · Auswertung · Ampel bearbeiten offen“, ADR 0104): der Knopf
// im Kopf von Wirkung & Kosten, „Standard-Ampel“ an der Kennzahl und der Inhalt des Popovers. Nur
// HTML; Verhalten in auswertungAmpelBinden.js, Optik in auswertung-ampel.css.

import { icon } from '../../core/icons/IconSystem.js';
import { bereichText, grenzenSpanne, istStandard, zaehleAenderungen } from './auswertungAmpel.js';
import { cpmStufen } from './auswertungCpm.js';
import { esc } from './auswertungFormat.js';

export const AMPEL_KNOPF = 'data-auswertung-ampel';
export const AMPEL_TITEL_ID = 'auswertung-ampel-titel';

const HINWEIS_GRENZE = 'Ein Wert genau auf der Grenze zählt zur besseren Stufe: 30,00 € ist Günstig, 30,01 € ist Üblich. Jede Grenze bleibt über der vorigen, Minus stoppt dort. Ein Schritt ist 1 €, Standard ist 20, 30, 50 und 60 €.';
const HINWEIS_KUNDE = 'Kunden sehen Spalte und Kachel mit diesen Grenzen, sobald du speicherst.';

/** `Button SM / Ghost + Icon` „Ampel anpassen“ für Gruppe.aktionHtml. */
export function renderAmpelKnopf() {
  return `<button type="button" class="mdc-btn mdc-btn--ghost mdc-btn--sm kennzahl-gruppe__aktion auswertung-ampel-knopf" ${AMPEL_KNOPF} aria-haspopup="dialog" aria-expanded="false">${icon('ampel', { size: 16, className: 'auswertung-ampel-icon' })}<span>Ampel anpassen</span></button>`;
}

export const ampelLabelText = (eigen) => (eigen ? 'Eigene Ampel' : 'Standard-Ampel');

/** „Standard-Ampel“ oder „Eigene Ampel“ rechts in der Label-Zeile; der innere Span rollt beim Wechsel. */
export function renderAmpelLabel(eigen) {
  return `<span class="kennzahl__label-rechts" data-cpm-ampel-label><span>${esc(ampelLabelText(eigen))}</span></span>`;
}

export const aenderungenText = (n) => (n === 1 ? '1 Änderung' : `${n} Änderungen`);

function stepperHtml(stufe, grenzen, i) {
  const { min, max } = grenzenSpanne(grenzen, i);
  const wert = grenzen[i];
  const schritt = (delta, iconKey, text, aus) => `
        <button type="button" class="auswertung-ampel__schritt" data-ampel-schritt="${delta}" aria-label="${esc(`${stufe.label}: ${text}`)}"${aus ? ' disabled' : ''}>${icon(iconKey, { size: 14 })}</button>`;
  return `
      <div class="auswertung-ampel__stepper" data-ampel-stepper="${i}">
        ${schritt(-1, 'minus', 'Grenze um 1 € senken', wert <= min)}
        <label class="auswertung-ampel__feld">
          <input type="text" inputmode="numeric" autocomplete="off" class="auswertung-ampel__eingabe" data-ampel-eingabe="${i}" value="${wert}" aria-label="${esc(`${stufe.label} bis (inklusive) in Euro`)}">
          <span aria-hidden="true">€</span>
        </label>
        ${schritt(1, 'plus', 'Grenze um 1 € erhöhen', wert >= max)}
      </div>`;
}

function zeileHtml(stufe, grenzen, i) {
  const letzte = i === grenzen.length;
  return `
    <tr data-ampel-zeile="${i}">
      <td class="auswertung-ampel__stufe"><span class="status-badge kennzahl-gruppe__status--${stufe.ton}">${esc(stufe.label)}</span></td>
      <td class="auswertung-ampel__bis">${letzte ? '<span class="auswertung-ampel__ohne">kein Limit</span>' : stepperHtml(stufe, grenzen, i)}</td>
      <td class="auswertung-ampel__bereich" data-ampel-bereich="${i}">${esc(bereichText(grenzen, i))}</td>
    </tr>`;
}

/**
 * Inhalt des Popovers (die Hülle setzt oeffneLeistenPopover).
 * @param {number[]} entwurf - Grenzen im Popover
 * @param {number[]} gespeichert - Grenzen der Kampagne
 */
export function renderAmpelPopover(entwurf, gespeichert) {
  const stufen = cpmStufen(entwurf);
  const aenderungen = zaehleAenderungen(entwurf, gespeichert);
  return `
    <div class="kk-popover__kopf">
      <div class="kk-popover__titelblock">
        <h3 class="kk-popover__titel" id="${AMPEL_TITEL_ID}">Ampel anpassen</h3>
        <p class="kk-popover__text">Grenzen für den Ist-CPM · gilt für diese Kampagne</p>
      </div>
    </div>
    <div class="auswertung-ampel__inhalt">
      <table class="auswertung-ampel__tabelle">
        <thead><tr><th scope="col">Stufe</th><th scope="col">Bis (inklusive)</th><th scope="col">Bereich</th></tr></thead>
        <tbody>${stufen.map((s, i) => zeileHtml(s, entwurf, i)).join('')}</tbody>
      </table>
      <div class="auswertung-ampel__hinweise">
        <p>${esc(HINWEIS_GRENZE)}</p>
        <p class="auswertung-ampel__hinweis">${icon('information-circle', { size: 16 })}<span>${esc(HINWEIS_KUNDE)}</span></p>
      </div>
    </div>
    <div class="kk-popover__fuss auswertung-ampel__fuss">
      <button type="button" class="auswertung-ampel__zuruecksetzen" data-ampel-standard${istStandard(entwurf) ? ' disabled' : ''}>${icon('refresh', { size: 16 })}<span>Auf Standard zurücksetzen</span></button>
      <span class="auswertung-ampel__zaehler" data-ampel-zaehler aria-live="polite">${aenderungen ? esc(aenderungenText(aenderungen)) : ''}</span>
      <button type="button" class="mdc-btn mdc-btn--secondary" data-ampel-abbrechen>Abbrechen</button>
      <button type="button" class="mdc-btn mdc-btn--create" data-ampel-speichern${aenderungen ? '' : ' disabled'}>Speichern</button>
    </div>`;
}
