// Bedienung des Kundenfeedbacks in der Masterliste per Delegation am Tabellenkörper:
// Enter sendet, Escape verwirft, „+N frühere“ klappt auf. Löschen gibt es nicht.
// Gleich im Team-Detail und in der Gast-Ansicht; host liefert { store, aktualisiere(memberId) }.

import { addMasterlisteFeedback } from './masterlisteFeedbackService.js';

async function senden(host, input) {
  const memberId = input.dataset.itemId;
  const text = input.value.trim();
  if (!memberId || !text || input.disabled) return;
  input.disabled = true;
  try {
    const eintrag = await addMasterlisteFeedback(memberId, text);
    host.store.merkeEntwurf(memberId, '');
    host.store.hinzufuegen(eintrag);
    host.aktualisiere(memberId);
  } catch (error) {
    input.disabled = false;
    console.error('Feedback speichern fehlgeschlagen:', error);
    window.toastSystem?.show(error.message || 'Feedback konnte nicht gespeichert werden', 'error');
  }
}

function onClick(host, e) {
  const mehr = e.target.closest('.konzept-feedback__mehr');
  if (mehr) {
    e.preventDefault();
    host.store.umschaltenOffen(mehr.dataset.itemId);
    host.aktualisiere(mehr.dataset.itemId);
  }
}

function onKeydown(host, e) {
  const input = e.target.closest?.('.konzept-feedback-input');
  if (!input) return;
  if (e.key === 'Enter' && !e.isComposing) {
    e.preventDefault();
    void senden(host, input);
  } else if (e.key === 'Escape') {
    input.value = '';
    host.store.merkeEntwurf(input.dataset.itemId, '');
    input.blur();
  }
}

function onInput(host, e) {
  const input = e.target.closest?.('.konzept-feedback-input');
  if (input) host.store.merkeEntwurf(input.dataset.itemId, input.value);
}

export function bindMasterlisteFeedbackEvents(wurzel, signal, host) {
  if (!wurzel) return;
  wurzel.addEventListener('click', (e) => onClick(host, e), { signal });
  wurzel.addEventListener('keydown', (e) => onKeydown(host, e), { signal });
  wurzel.addEventListener('input', (e) => onInput(host, e), { signal });
}
