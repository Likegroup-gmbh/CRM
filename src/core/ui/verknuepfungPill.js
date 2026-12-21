// Verknuepfungs-Pill: die einheitliche Darstellung eines verlinkten Datensatzes
// in Tabellenzellen (Briefing, Persona, Produkt, Creator, Vertrag ...).
//
// Gleicher Look wie die Verknuepfungen im Konzept-Tab (.creator-cell-select):
// Rahmen, vorangestelltes Entity-Icon, Label mit Ellipsis. Das Icon kommt aus
// der Entity-Registry (entityIcons.js), nie von Hand pro Tabelle.
//
// Das Pill ist ein <a class="table-link ..."> und behaelt damit die bestehenden
// Klick-Handler der Seiten (.table-link[data-table][data-id]). Kinder tragen
// pointer-events:none, damit e.target im Handler immer der Anker selbst ist.
//
// Nicht fuer die Namensspalte (Hauptinhalt der Zeile) und nicht fuer
// Unternehmen/Marke - die haben eigene Icons und Bubbles.

import { entityIcon } from '../icons/entityIcons.js';
import { icon } from '../icons/IconSystem.js';
import { escapeHtml } from '../format.js';

function pillInhalt(iconHtml, text, trailingHtml = '') {
  return `${iconHtml}<span class="verknuepfung-pill__label">${text}</span>${trailingHtml}`;
}

/** Kürzt auf höchstens maxZeichen inklusive „…“; ohne Grenze unverändert. */
export function kuerzeLabel(text, maxZeichen) {
  const s = String(text ?? '').trim();
  if (!maxZeichen || s.length <= maxZeichen) return s;
  return `${s.slice(0, maxZeichen - 1).trimEnd()}…`;
}

/**
 * @param {object} spec
 * @param {string} spec.kind        Entity-Key fuer das Icon (briefing, persona, creator ...)
 * @param {string} [spec.label]     Klartext, wird escaped und dient als Tooltip
 * @param {string} [spec.labelHtml] Bereits escaptes Markup, wenn der Aufrufer nur das hat
 * @param {string} [spec.href]      Ziel, Standard '#'
 * @param {string} [spec.attrs]     Weitere Attribute (data-table, data-id, onclick ...)
 * @param {string} [spec.className] Zusaetzliche Klassen
 * @param {string} [spec.trailingHtml] Nachgestelltes Icon-Markup (z. B. external-link)
 * @param {number} [spec.maxZeichen] Label kürzen, der Tooltip behält den vollen Text
 */
export function renderVerknuepfungPill({
  kind,
  label,
  labelHtml,
  href = '#',
  attrs = '',
  className = '',
  trailingHtml = '',
  maxZeichen = 0
} = {}) {
  const text = labelHtml ?? escapeHtml(kuerzeLabel(label, maxZeichen));
  if (!text) return '';
  const title = label ? ` title="${escapeHtml(label)}"` : '';
  const klassen = ['table-link', 'verknuepfung-pill', className].filter(Boolean).join(' ');
  return `<a href="${escapeHtml(href)}" class="${klassen}"${title}${attrs ? ` ${attrs}` : ''}>`
    + `${pillInhalt(entityIcon(kind, { className: 'verknuepfung-pill__icon' }), text, trailingHtml)}</a>`;
}

/** Gleiche Optik ohne Ziel, wenn der Betrachter den Datensatz nicht öffnen darf (z. B. Share-Gäste). */
export function renderVerknuepfungPillStatisch({ kind, label, maxZeichen = 0 } = {}) {
  if (!label) return '';
  return `<span class="verknuepfung-pill verknuepfung-pill--statisch" title="${escapeHtml(label)}">`
    + `${pillInhalt(entityIcon(kind, { className: 'verknuepfung-pill__icon' }), escapeHtml(kuerzeLabel(label, maxZeichen)))}</span>`;
}

/**
 * Leere Verknüpfung: Pill mit Plus statt Entity-Icon. Ein <button>, weil sie eine
 * Aktion auslöst (Drawer, Auswahl) und zu keinem Datensatz führt.
 * @param {object} spec
 * @param {string} spec.label   z. B. 'Skript verknüpfen'
 * @param {string} [spec.attrs] data-action und Kontext-IDs für den Handler
 */
export function renderVerknuepfenPill({ label, attrs = '', className = '' } = {}) {
  if (!label) return '';
  const klassen = ['verknuepfung-pill', 'verknuepfung-pill--verknuepfen', className].filter(Boolean).join(' ');
  return `<button type="button" class="${klassen}"${attrs ? ` ${attrs}` : ''}>`
    + `${pillInhalt(icon('plus-sign', { className: 'verknuepfung-pill__icon' }), escapeHtml(label))}</button>`;
}

/** Mehrere Pills untereinander in einer Zelle. Ohne Inhalt der Strich. */
export function renderVerknuepfungStack(pillsHtml) {
  const html = (pillsHtml || []).filter(Boolean).join('');
  return html ? `<div class="table-link-stack">${html}</div>` : '-';
}
