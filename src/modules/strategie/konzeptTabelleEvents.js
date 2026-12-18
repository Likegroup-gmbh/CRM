// konzeptTabelleEvents.js
// Interaktion der O4-Zellen per Delegation am Tabellen-Root: Varianten auf/zu,
// Entscheidung, „Alle offenen freigeben“, Feedback schreiben/löschen, Status-Reiter,
// Schnellerfassung und mitwachsende Textfelder. Wird bei jedem bindTableEvents neu gebunden.

import { fitTextareaHeight } from '../../core/table/fitTextareaHeight.js';
import { addStrategieFeedback, deleteStrategieFeedback } from './service/strategieFeedback.js';
import { ENTSCHEIDUNG, entscheideMehrere, entscheidungVon, handleEntscheidungKlick } from './konzeptEntscheidung.js';
import { setzeStatusTab } from './konzeptStatusTabs.js';
import { bindSchnellerfassung } from './konzeptSchnellerfassung.js';
import { bindKonzeptAuswahl } from './konzeptAuswahl.js';
import { OHNE_KATEGORIE } from './strategieGruppen.js';
import { splitVideoideeVorschlaege } from './videoideeVorschlag.js';

function umschalten(set, id) {
  if (set.has(id)) set.delete(id);
  else set.add(id);
}

function zeileNeu(detail, button, itemId) {
  button.blur();
  detail.updateItemRow(itemId);
}

/** Dieselbe Basis wie „N von M freigegeben“: Tabellenfilter ja, Reiter nein. */
function offeneDerKategorie(detail, kategorie) {
  const name = kategorie === OHNE_KATEGORIE ? null : kategorie;
  const konzepte = splitVideoideeVorschlaege(detail.items).rest;
  const basis = detail.tableFilter ? detail.tableFilter.apply(konzepte) : konzepte;
  return basis
    .filter((item) => (item.teilbereich || null) === name && entscheidungVon(item) === ENTSCHEIDUNG.OFFEN)
    .map((item) => item.id);
}

async function feedbackSenden(detail, input) {
  const itemId = input.dataset.itemId;
  const text = input.value.trim();
  if (!itemId || !text || input.disabled) return;
  input.disabled = true;
  try {
    const eintrag = await addStrategieFeedback(itemId, text);
    detail._feedbackEntwuerfe?.delete(itemId);
    detail.feedbackHinzufuegen(eintrag);
    input.value = '';
    input.disabled = false;
    input.blur();
    detail.updateItemRow(itemId);
  } catch (error) {
    input.disabled = false;
    console.error('Feedback speichern fehlgeschlagen:', error);
    window.toastSystem?.show(error.message || 'Feedback konnte nicht gespeichert werden', 'error');
  }
}

async function feedbackLoeschen(detail, button) {
  const id = button.dataset.feedbackId;
  if (!id) return;
  const result = await window.confirmationModal?.open({
    title: 'Feedback löschen?',
    message: 'Der Eintrag verschwindet für alle.',
    confirmText: 'Löschen',
    cancelText: 'Abbrechen',
    danger: true
  });
  if (!result?.confirmed) return;
  try {
    await deleteStrategieFeedback(id);
    const itemId = detail.feedbackEntfernen(id);
    if (itemId) detail.updateItemRow(itemId);
  } catch (error) {
    console.error('Feedback löschen fehlgeschlagen:', error);
    window.toastSystem?.show(error.message || 'Feedback konnte nicht gelöscht werden', 'error');
  }
}

function onClick(detail, e) {
  const tab = e.target.closest('[data-konzept-status-tab]');
  if (tab) {
    setzeStatusTab(detail, tab.dataset.konzeptStatusTab);
    return;
  }
  const entscheidung = e.target.closest('.konzept-segment__option[data-entscheidung]');
  if (entscheidung) {
    e.stopPropagation();
    if (!entscheidung.disabled) void handleEntscheidungKlick(detail, entscheidung.dataset.itemId, entscheidung.dataset.entscheidung);
    return;
  }
  const alle = e.target.closest('.konzept-alle-freigeben');
  if (alle) {
    e.stopPropagation();
    const ids = offeneDerKategorie(detail, alle.dataset.kategorie);
    if (ids.length) void entscheideMehrere(detail, ids, ENTSCHEIDUNG.FREIGEGEBEN);
    return;
  }
  const toggle = e.target.closest('.konzept-varianten-toggle');
  if (toggle) {
    if (!detail._offeneVarianten) detail._offeneVarianten = new Set();
    umschalten(detail._offeneVarianten, toggle.dataset.itemId);
    zeileNeu(detail, toggle, toggle.dataset.itemId);
    return;
  }
  const mehr = e.target.closest('.konzept-feedback__mehr');
  if (mehr) {
    if (!detail._offenesFeedback) detail._offenesFeedback = new Set();
    umschalten(detail._offenesFeedback, mehr.dataset.itemId);
    zeileNeu(detail, mehr, mehr.dataset.itemId);
    return;
  }
  const loeschen = e.target.closest('.konzept-feedback__loeschen');
  if (loeschen) void feedbackLoeschen(detail, loeschen);
}

function onKeydown(detail, e) {
  const input = e.target.closest?.('.konzept-feedback-input');
  if (!input) return;
  if (e.key === 'Enter' && !e.isComposing) {
    e.preventDefault();
    void feedbackSenden(detail, input);
  } else if (e.key === 'Escape') {
    input.value = '';
    detail._feedbackEntwuerfe?.delete(input.dataset.itemId);
    input.blur();
  }
}

function onInput(detail, e) {
  const target = e.target;
  if (target.matches?.('textarea.konzept-feld')) {
    fitTextareaHeight(target);
    return;
  }
  if (target.matches?.('.konzept-feedback-input')) {
    if (!detail._feedbackEntwuerfe) detail._feedbackEntwuerfe = new Map();
    if (target.value) detail._feedbackEntwuerfe.set(target.dataset.itemId, target.value);
    else detail._feedbackEntwuerfe.delete(target.dataset.itemId);
  }
}

export function bindKonzeptTabellenEvents(detail) {
  const root = detail._getRoot?.();
  if (!root) return;
  detail._konzeptEventsAbort?.abort();
  const controller = new AbortController();
  detail._konzeptEventsAbort = controller;
  const { signal } = controller;

  root.addEventListener('click', (e) => onClick(detail, e), { signal });
  root.addEventListener('keydown', (e) => onKeydown(detail, e), { signal });
  root.addEventListener('input', (e) => onInput(detail, e), { signal });
  bindSchnellerfassung(detail, root, signal);
  bindKonzeptAuswahl(detail, root);
  root.querySelectorAll('textarea.konzept-feld').forEach(fitTextareaHeight);
}

export function cleanupKonzeptTabellenEvents(detail) {
  detail._konzeptEventsAbort?.abort();
  detail._konzeptEventsAbort = null;
}
