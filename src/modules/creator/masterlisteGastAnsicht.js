// Masterliste für Code-Gäste (/share/:token → /creator-lists/:id).
// Gäste sehen keine Tabellen der Masterliste; die RPC masterliste_gast_lesen prüft den Gast-JWT
// (share_claim_has_access) und liefert dieselbe feste Spaltenliste wie der Link-Zugang.
// Gekürzt wird mit demselben Leser wie in share-view, dargestellt mit derselben Tabelle.
// Mit dem Recht „Ansehen + Feedback“ liefert die RPC zusätzlich die Zeilen-IDs, und die Tabelle
// bekommt die Spalte „Kundenfeedback“ (lesen und schreiben).

import { escapeHtml } from '../../core/format.js';
import { listeBereinigen } from '../../../supabase/functions/share-view/leser/liste.ts';
import { linkZugangTabelleHtml, profilbildFehlerAbfangen } from '../share/linkZugangTabelle.js';
import { bindMasterlisteFeedbackEvents } from './masterlisteFeedbackEvents.js';
import { ladeMasterlisteFeedback } from './masterlisteFeedbackService.js';
import { MasterlisteFeedbackStore } from './masterlisteFeedbackStore.js';
import { renderMasterlisteFeedbackInhalt } from './masterlisteFeedbackZelle.js';

export function istMasterlistenGast() {
  return window.guestShare?.entityType === 'creator_list';
}

/** Feedback sehen nur Gäste mit Feedback-Recht, nie die Vorschau (die läuft mit „Ansehen“). */
export function masterlistenGastMitFeedback() {
  return istMasterlistenGast() && window.guestShare?.rechte === 'feedback' && !window.guestShare?.vorschau;
}

export async function ladeMasterlisteAlsGast(listId, supabase = window.supabase) {
  const { data, error } = await supabase.rpc('masterliste_gast_lesen', { p_list_id: listId });
  if (error) {
    console.error('Masterliste (Gast) konnte nicht geladen werden:', error);
    return null;
  }
  return listeBereinigen('creator_list', data, { mitZeilenId: true });
}

function zelleVon(wurzel, memberId) {
  return [...wurzel.querySelectorAll('[data-feedback-zelle]')].find((td) => td.dataset.feedbackZelle === memberId);
}

function feedbackSpalte(store) {
  return (zeile) => (zeile.id
    ? `<div data-feedback-zelle="${escapeHtml(zeile.id)}">${renderMasterlisteFeedbackInhalt(store, zeile.id)}</div>`
    : '');
}

export async function renderMasterlisteGast(listId) {
  const liste = await ladeMasterlisteAlsGast(listId);
  window.setHeadline?.(liste?.titel || 'Masterliste');
  if (!liste) {
    window.setContentSafely(window.content, '<div class="error-message"><p>Die Masterliste konnte nicht geladen werden.</p></div>');
    return;
  }

  const store = new MasterlisteFeedbackStore();
  const mitFeedback = masterlistenGastMitFeedback();
  if (mitFeedback) store.setze(await ladeMasterlisteFeedback(listId));

  window.setContentSafely(window.content, `<div class="list-container masterliste-gast">${
    linkZugangTabelleHtml(liste, mitFeedback ? { feedbackHtml: feedbackSpalte(store) } : {})}</div>`);
  const wurzel = window.content?.querySelector('.masterliste-gast');
  profilbildFehlerAbfangen(wurzel);
  if (!mitFeedback || !wurzel) return;
  bindMasterlisteFeedbackEvents(wurzel, undefined, {
    store,
    aktualisiere: (memberId) => {
      const container = zelleVon(wurzel, memberId);
      if (container) container.innerHTML = renderMasterlisteFeedbackInhalt(store, memberId);
    }
  });
}
