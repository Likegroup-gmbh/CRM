// Bausteine der randlosen Auswahl-Tabelle in Drawern (assets/styles/drawer-tabelle.css):
// Produkt hinzufügen, Videoidee verknüpfen, Skript verknüpfen.

import { escapeHtml as esc } from '../format.js';
import { renderVerknuepfungPill, renderVerknuepfungPillStatisch } from './verknuepfungPill.js';

export const BUTTON_SPINNER = `<svg class="mdc-spinner" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 50 50" width="16" height="16">
  <circle class="mdc-spinner-path" cx="25" cy="25" r="20" fill="none" stroke-width="5"/></svg>`;

/** Lade-, Leer- oder Fehlerhinweis über alle Spalten. */
export function hinweisZeile(text, spalten) {
  return `<tr><td colspan="${spalten}" class="drawer-tabelle__hinweis">${esc(text)}</td></tr>`;
}

/** Textzelle mit Tooltip für abgeschnittenen Text, leer als "-". */
export function textZelle(text, klasse = 'drawer-tabelle__neben') {
  const wert = String(text ?? '').trim();
  if (!wert) return '<td class="drawer-tabelle__leer-zelle">-</td>';
  return `<td class="${klasse}" title="${esc(wert)}">${esc(wert)}</td>`;
}

/** Produkt als Verknüpfungs-Pill wie in der Kooperationstabelle, Kunden ohne Link. */
export function produktZelle(produkt) {
  const name = String(produkt?.name || '').trim();
  if (!name) return textZelle('');
  const pill = !produkt.id || window.permissionSystem?.isKunde
    ? renderVerknuepfungPillStatisch({ kind: 'produkt', label: name })
    : renderVerknuepfungPill({ kind: 'produkt', label: name, href: `/produkt/${produkt.id}`, attrs: 'data-drawer-link' });
  return `<td class="drawer-tabelle__pill">${pill}</td>`;
}

/**
 * Klick auf eine Pill in der Tabelle: Drawer schließen und zum Datensatz, ohne die Zeile zu wählen.
 * @returns {boolean} ob der Klick ein Link war
 */
export function drawerLinkKlick(e, schliessen) {
  const link = e.target.closest('a[data-drawer-link]');
  if (!link) return false;
  e.preventDefault();
  schliessen();
  window.navigateTo?.(link.getAttribute('href'));
  return true;
}
