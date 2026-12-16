// Kundenfeedback im Masterlisten-Detail (Team-Ansicht): laden, Events binden, einzelne Zelle neu zeichnen.
// Als Mixin an CreatorListDetail gehängt, damit die Klasse klein bleibt.

import { bindMasterlisteFeedbackEvents } from './masterlisteFeedbackEvents.js';
import { ladeMasterlisteFeedback } from './masterlisteFeedbackService.js';
import { renderMasterlisteFeedbackInhalt } from './masterlisteFeedbackZelle.js';

export function installMasterlisteFeedback(proto) {
  proto.ladeFeedback = async function ladeFeedback() {
    this.feedback.setze(await ladeMasterlisteFeedback(this.listId));
  };

  proto.bindFeedbackEvents = function bindFeedbackEvents(signal) {
    bindMasterlisteFeedbackEvents(document.getElementById('masterliste-body'), signal, {
      store: this.feedback,
      aktualisiere: (memberId) => this.aktualisiereFeedbackZelle(memberId)
    });
  };

  /** Nur die Feedback-Zelle der Zeile, damit angefangene Texte in anderen Zeilen bleiben. */
  proto.aktualisiereFeedbackZelle = function aktualisiereFeedbackZelle(memberId) {
    const zeile = [...document.querySelectorAll('#masterliste-body tr[data-member-id]')]
      .find((tr) => tr.dataset.memberId === memberId);
    const zelle = zeile?.querySelector('td.ml-col-feedback');
    if (zelle) zelle.innerHTML = renderMasterlisteFeedbackInhalt(this.feedback, memberId);
  };
}
