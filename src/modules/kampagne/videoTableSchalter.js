// videoTableSchalter.js
// System-Toggle (forms.css) für Zellen der Kooperationstabelle: Produkt versendet,
// Konzept und Skript freigegeben, Finale Content-Freigabe.

import { escapeHtml } from '../../core/format.js';

/**
 * @param {object} spec
 * @param {string} spec.attrs     data-Attribute für den Handler
 * @param {boolean} spec.an
 * @param {boolean} [spec.gesperrt]
 * @param {string} [spec.label]   Text rechts neben dem Schalter
 * @param {string} [spec.titel]   Tooltip, z. B. warum gesperrt
 * @param {string} [spec.klasse]  Zusatzklasse am Input
 */
export function renderTabellenSchalter({ attrs, an, gesperrt = false, label = '', titel = '', klasse = '' }) {
  const title = titel ? ` title="${escapeHtml(titel)}"` : '';
  return `<label class="koop-schalter${gesperrt ? ' is-gesperrt' : ''}"${title}>
      <span class="toggle-switch toggle-switch-small">
        <input type="checkbox" class="koop-schalter__input${klasse ? ` ${klasse}` : ''}" ${attrs}${an ? ' checked' : ''}${gesperrt ? ' disabled' : ''}>
        <span class="toggle-slider"></span>
      </span>
      ${label ? `<span class="koop-schalter__label">${escapeHtml(label)}</span>` : ''}
    </label>`;
}
