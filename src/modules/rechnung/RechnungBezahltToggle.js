import { istEingereicht } from './rechnungStatus.js';

/**
 * Rendert den Bezahlt-Toggle für eine Rechnung in der Tabellenansicht.
 * Eingereichte Rechnungen (Zur Prüfung, Zurückgewiesen) haben noch keine Beträge und bleiben gesperrt.
 * @param {object} rechnung - Das Rechnungs-Objekt mit mindestens { id, status }
 * @param {boolean} canEdit - Ob der aktuelle User den Status ändern darf
 * @returns {string} HTML-String mit Toggle-Switch
 */
export function renderBezahltToggle(rechnung, canEdit) {
  const checked = rechnung?.status === 'Bezahlt' ? 'checked' : '';
  const disabled = canEdit && !istEingereicht(rechnung) ? '' : 'disabled';
  const label = `Bezahlt-Status für ${rechnung?.rechnung_nr || rechnung?.id || 'Rechnung'}`;

  return `
    <label class="toggle-switch rechnung-bezahlt-toggle-wrapper">
      <input type="checkbox"
        class="rechnung-bezahlt-toggle"
        data-id="${rechnung?.id || ''}"
        aria-label="${label}"
        ${checked}
        ${disabled}>
      <span class="toggle-slider"></span>
    </label>
  `;
}

/**
 * Toggle umgelegt: Status speichern und entityUpdated melden, bei Fehler zurückdrehen.
 * @param {HTMLInputElement} input - .rechnung-bezahlt-toggle
 * @param {Set<string>} inFlight - IDs, deren Speichern noch läuft
 */
export async function speichereBezahltToggle(input, inFlight) {
  const id = input?.dataset?.id;
  if (!id || inFlight.has(id)) return;
  const newStatus = input.checked ? 'Bezahlt' : 'Offen';
  inFlight.add(id);
  input.disabled = true;
  try {
    const result = await window.dataService.updateEntity('rechnung', id, { status: newStatus });
    if (result?.error) throw new Error(result.error);
    window.dispatchEvent(new CustomEvent('entityUpdated', {
      detail: { entity: 'rechnung', id, action: 'updated', field: 'status', value: newStatus }
    }));
  } catch (err) {
    input.checked = !input.checked;
    window.toastSystem?.show?.('Fehler beim Ändern des Status', 'error');
    console.error('❌ Bezahlt-Toggle Fehler:', err);
  } finally {
    inFlight.delete(id);
    input.disabled = !window.isAdmin();
  }
}
