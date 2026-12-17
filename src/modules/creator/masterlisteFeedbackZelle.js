// Spalte „Kundenfeedback“ der Masterliste: Verlauf und Eingabezeile, ohne grauen Kopf.
// Derselbe Baustein wie in der Konzept-Tabelle (core/components/feedbackVerlauf.js).

import {
  renderFeedbackEingabe,
  renderFeedbackKarte,
  renderFeedbackVerlauf
} from '../../core/components/feedbackVerlauf.js';
import { canManageMasterliste } from './masterliste.js';

/** Team mit Bearbeitungsrecht, Kunde, Code-Gast mit Recht „Ansehen + Feedback“ (nicht in der Vorschau). */
export function masterlisteFeedbackSchreibbar() {
  if (window.isGast?.()) return !window.isGastReadonly?.() && !window.guestShare?.vorschau;
  if (window.isKunde?.()) return true;
  return canManageMasterliste();
}

export function renderMasterlisteFeedbackInhalt(store, memberId) {
  const eintraege = store.eintraegeVon(memberId);
  const eingabeHtml = masterlisteFeedbackSchreibbar()
    ? renderFeedbackEingabe({ itemId: memberId, entwurf: store.entwuerfe.get(memberId) || '' })
    : '';
  return renderFeedbackKarte({
    kopf: false,
    verlaufHtml: renderFeedbackVerlauf(eintraege, {
      itemId: memberId,
      offen: store.offen.has(memberId)
    }),
    eingabeHtml
  });
}

export function renderMasterlisteFeedbackZelle(store, memberId) {
  return `<td class="ml-col-feedback">${renderMasterlisteFeedbackInhalt(store, memberId)}</td>`;
}
