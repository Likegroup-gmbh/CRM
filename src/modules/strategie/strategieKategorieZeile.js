// strategieKategorieZeile.js
// Trenner zwischen den Gruppen der Konzepte- und der Casting-Tabelle
// (Paper „06 Konzepte“, Kategorie-Zeile): Etikett aus Pille (Icon, Name, Anzahl),
// danach eine Haarlinie bis zum Tabellenrand. Kein grauer Balken.
// Die Optik steht in assets/styles/tabellen-kategorie-zeile.css.

import { escapeAttr } from '../../core/VideoUploadUtils.js';
import { icon } from '../../core/icons/IconSystem.js';

function pillIcon(vorschlag, abgelehnt) {
  if (vorschlag) return 'sparkles';
  if (abgelehnt) return 'x-circle';
  return 'tag';
}

/**
 * @param {object} p
 * @param {number} p.colCount         Spaltenzahl der Tabelle (colspan)
 * @param {string} p.kategorie        Name der Gruppe
 * @param {number} p.anzahl           Zeilen in der Gruppe
 * @param {boolean} [p.vorschlag]     KI-Vorschläge: orange, keine leere Gruppe
 * @param {boolean} [p.abgelehnt]     Nicht umsetzen: rot, keine leere Gruppe
 * @param {string} [p.groupKey]       data-group-key, Drop- und Auswahlziel im Casting
 * @param {string} [p.zusatzKlasse]   weitere Klasse, im Casting `kategorie-header-row`
 * @param {string} [p.checkboxHtml]   Gruppen-Checkbox, schon escaped
 * @param {string} [p.leerHinweis]    Text neben einer leeren Pille
 * @param {string} [p.rechtsHtml]     Inhalt am rechten Rand (Konzepte: Fortschritt), schon escaped
 */
export function renderKategorieZeile({
  colCount,
  kategorie,
  anzahl,
  vorschlag = false,
  abgelehnt = false,
  groupKey = '',
  zusatzKlasse = '',
  checkboxHtml = '',
  leerHinweis = 'Videos hierher ziehen',
  rechtsHtml = ''
}) {
  const leer = !vorschlag && !abgelehnt && anzahl === 0;
  const zeilenKlassen = [
    'category-header-row',
    zusatzKlasse,
    leer ? 'category-empty' : '',
    vorschlag ? 'category-header-row--vorschlag' : '',
    abgelehnt ? 'category-header-row--abgelehnt' : ''
  ].filter(Boolean).join(' ');
  const vorschlagAttr = vorschlag ? ' data-vorschlag-group="true"' : '';
  const abgelehntAttr = abgelehnt ? ' data-abgelehnt-group="true"' : '';
  const groupAttr = groupKey ? ` data-group-key="${escapeAttr(groupKey)}"` : '';

  return `
      <tr class="${zeilenKlassen}" data-kategorie="${escapeAttr(kategorie)}"${groupAttr}${vorschlagAttr}${abgelehntAttr}>
        <td colspan="${colCount}" class="category-header-cell">
          <div class="category-trenner">
            <div class="category-etikett">
              ${checkboxHtml}
              <span class="category-pill">
                ${icon(pillIcon(vorschlag, abgelehnt), { className: 'icon-16' })}
                <span class="category-name">${escapeAttr(kategorie)}</span>
                <span class="category-count">${anzahl}</span>
              </span>
              ${leer ? `<span class="category-empty-hint">${escapeAttr(leerHinweis)}</span>` : ''}
            </div>
            <span class="category-linie"></span>
            ${rechtsHtml ? `<div class="category-rechts">${rechtsHtml}</div>` : ''}
          </div>
        </td>
      </tr>`;
}
