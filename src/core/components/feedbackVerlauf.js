// feedbackVerlauf.js
// Kundenfeedback in einer Tabellenzelle: Kopf mit Tag, Verlauf mit Name und Zeit,
// „+N frühere“, Eingabezeile. Derselbe Baustein für die Konzept-Tabelle (O4) und die Masterliste;
// die Stile stehen in feedback-verlauf.css (Klassen konzept-feedback*).
// Der Aufrufer liefert die Einträge und entscheidet, wer schreiben und löschen darf.

import { escapeAttr } from '../VideoUploadUtils.js';
import { escapeHtml } from '../format.js';
import { icon } from '../icons/IconSystem.js';

/** Ab so vielen Einträgen klappt der Verlauf zu („+N frühere anzeigen“). */
export const SICHTBAR_ZUGEKLAPPT = 3;

export function feedbackZeitText(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function feedbackKundenAnzahl(eintraege) {
  return (eintraege || []).filter((eintrag) => eintrag.ist_kunde).length;
}

/** Amber „N Kunden-Feedback“, ohne Kundeneintrag kein Tag. */
export function feedbackKundenTag(kundenAnzahl) {
  if (!kundenAnzahl) return '';
  return `<span class="konzept-feedback__tag konzept-feedback__tag--offen">${kundenAnzahl} Kunden-Feedback</span>`;
}

export function renderFeedbackEintrag(eintrag, { loeschbar = false } = {}) {
  const loeschen = loeschbar
    ? `<button type="button" class="konzept-feedback__loeschen" data-feedback-id="${escapeAttr(eintrag.id)}"
        title="Feedback löschen" aria-label="Feedback löschen">${icon('x-mark')}</button>`
    : '';
  return `<div class="konzept-feedback__eintrag${eintrag.ist_kunde ? ' is-kunde' : ''}">
    <div class="konzept-feedback__autor">
      <span class="konzept-feedback__name">${escapeHtml(eintrag.author_name || 'Unbekannt')}</span>
      <span class="konzept-feedback__zeit">${escapeHtml(feedbackZeitText(eintrag.created_at))}</span>
      ${loeschen}
    </div>
    <div class="konzept-feedback__text">${escapeHtml(eintrag.text)}</div>
  </div>`;
}

/** offen: alle Einträge zeigen. loeschbar: (eintrag) => boolean. */
export function renderFeedbackVerlauf(eintraege, { itemId, offen = false, loeschbar = () => false } = {}) {
  if (!eintraege.length) return '<div class="konzept-feedback__leer">Noch kein Feedback</div>';
  const versteckt = offen ? 0 : Math.max(0, eintraege.length - SICHTBAR_ZUGEKLAPPT);
  const mehr = versteckt
    ? `<button type="button" class="konzept-feedback__mehr" data-item-id="${escapeAttr(itemId)}">+${versteckt} ${versteckt === 1 ? 'früheres' : 'frühere'} anzeigen</button>`
    : '';
  return `${mehr}${eintraege.slice(versteckt).map((eintrag) => renderFeedbackEintrag(eintrag, { loeschbar: loeschbar(eintrag) })).join('')}`;
}

export function renderFeedbackEingabe({ itemId, entwurf = '' }) {
  return `<div class="konzept-feedback__eingabe">
    <input type="text" class="konzept-feedback-input" data-item-id="${escapeAttr(itemId)}"
      placeholder="Feedback schreiben …" aria-label="Feedback schreiben" maxlength="4000"
      value="${escapeAttr(entwurf)}">
  </div>`;
}

/** `kopf: false` lässt den grauen Kopf weg (Masterliste: Spaltenkopf und Autor + Zeit sagen schon alles). */
export function renderFeedbackKarte({ tagHtml = '', verlaufHtml, eingabeHtml = '', kopf = true }) {
  return `<div class="konzept-feedback">
    ${kopf ? `<div class="konzept-feedback__kopf"><span>Feedback</span>${tagHtml}</div>` : ''}
    <div class="konzept-feedback__verlauf">${verlaufHtml}</div>
    ${eingabeHtml}
  </div>`;
}
