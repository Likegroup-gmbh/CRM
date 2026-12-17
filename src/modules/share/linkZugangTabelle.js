// Tabelle einer geteilten Liste (Masterliste oder Casting), nur lesen.
// Die Spalten bestimmt linkZugangSpalten.js: Casting hat feste Spalten, die Masterliste folgt
// der Spaltenauswahl des Teams. Die Zeilen kommen bereits gekürzt aus share-view.

import { escapeHtml } from '../../core/format.js';
import { renderTableAvatar } from '../../core/format/tableIdentity.js';
import { gastSpalten } from './linkZugangSpalten.js';

export { sichereProfilUrl } from './linkZugangZellen.js';

export const ART_TEXT = { creator_list: 'Masterliste', sourcing: 'Casting' };

/** Nicht ladbare Profilbilder (abgelaufene CDN-Links) durch das Initial ersetzen. error bubbelt nicht, daher capture. */
export function profilbildFehlerAbfangen(root) {
  root?.addEventListener('error', (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || !img.matches('.link-zugang__identitaet .table-avatar-img')) return;
    const name = img.parentElement.querySelector('.link-zugang__name-text')?.textContent || '';
    img.outerHTML = renderTableAvatar({ name });
  }, true);
}

function kopfHtml(spalte) {
  return `<th${spalte.klasse ? ` class="${spalte.klasse}"` : ''}>${escapeHtml(spalte.kopf)}</th>`;
}

/**
 * @param {{ art: string, titel: string, beschreibung?: string|null, unternehmen?: string|null,
 *   spalten?: string[], eigene?: object[], zeilen: object[] }} liste
 * @param {{ feedbackHtml?: (zeile: object) => string }} [optionen] feedbackHtml: Inhalt der Spalte „Kundenfeedback“
 *   (nur der Code-Zugang der Masterliste mit Feedback-Recht; der Link-Zugang ruft ohne Optionen auf).
 */
export function linkZugangTabelleHtml(liste, { feedbackHtml = null } = {}) {
  const zeilen = Array.isArray(liste?.zeilen) ? liste.zeilen : [];
  const spalten = gastSpalten(liste, { feedbackHtml });
  const anzahl = zeilen.length === 1 ? '1 Creator' : `${zeilen.length} Creator`;
  return `
    <div class="link-zugang__intro">
      ${liste?.beschreibung ? `<p class="link-zugang__beschreibung">${escapeHtml(liste.beschreibung)}</p>` : ''}
      <p class="link-zugang__anzahl">${anzahl}</p>
    </div>
    <div class="link-zugang__tabelle-wrap">
      <table class="link-zugang__tabelle">
        <thead>
          <tr>${spalten.map(kopfHtml).join('')}</tr>
        </thead>
        <tbody>
          ${zeilen.length
    ? zeilen.map((zeile) => `<tr>${spalten.map((spalte) => spalte.td(zeile)).join('')}</tr>`).join('')
    : `<tr><td colspan="${spalten.length}" class="link-zugang__leer-zeile">Diese Liste ist noch leer.</td></tr>`}
        </tbody>
      </table>
    </div>`;
}
