// vertragPruefungMenue.js
// ⋯-Menüpunkte für Verträge im Status Zur Prüfung (Paper 09 · Vertrag zur Prüfung).
// Ausgeführt werden sie in vertragPruefung.js.

import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';

export const PRUEF_AKTIONEN = ['vertrag-bestaetigen', 'vertrag-eingereicht-ansehen', 'vertrag-zurueckweisen'];

export function pruefAktionenHtml(vertrag, canEdit) {
  if (vertrag?.status !== 'zur_pruefung' || !canEdit) return '';
  const punkt = (action, iconKey, text, extra = '') => `
      <a href="#" class="action-item${extra}" data-action="${action}" data-id="${escapeHtml(vertrag.id)}">
        ${icon(iconKey)}
        ${text}
      </a>`;
  return `
      ${punkt('vertrag-bestaetigen', 'check-circle', 'Unterschrift bestätigen')}
      ${punkt('vertrag-eingereicht-ansehen', 'eye-outline', 'PDF ansehen')}
      ${punkt('vertrag-zurueckweisen', 'x-circle', 'Zurückweisen', ' action-danger')}
      <div class="action-separator"></div>`;
}
