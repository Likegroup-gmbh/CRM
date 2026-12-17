// konzeptFeedbackZelle.js
// Spalte „Kundenfeedback“ (Entwurf O4): Kopf mit Status-Tag, Verlauf, Eingabezeile.
// Verlauf = strategie_item_feedback; die alte Einzel-Anmerkung (kunde_anmerkung)
// steht als erster Eintrag davor, damit nichts verschwindet.
// Die Bausteine teilt sich die Zelle mit der Masterliste (core/components/feedbackVerlauf.js).

import {
  feedbackKundenAnzahl,
  feedbackKundenTag,
  renderFeedbackEingabe,
  renderFeedbackKarte,
  renderFeedbackVerlauf
} from '../../core/components/feedbackVerlauf.js';
import { isVideoideeVorschlag } from './videoideeVorschlag.js';

export function feedbackEintraegeVon(detail, item) {
  const eintraege = detail.feedbackByItem?.get(item.id) || [];
  const alt = String(item.kunde_anmerkung || '').trim();
  if (!alt) return eintraege;
  return [{
    id: `anmerkung:${item.id}`,
    author_name: item.kunde_anmerkung_author_name || 'Kunde',
    created_at: item.kunde_anmerkung_updated_at || null,
    text: alt,
    ist_kunde: true,
    altbestand: true
  }, ...eintraege];
}

/** Team mit Edit-Recht, Kunde und Gast mit Feedback-Recht. */
export function feedbackSchreibbar(detail, item) {
  if (isVideoideeVorschlag(item)) return false;
  if (window.isGastReadonly?.()) return false;
  return !!detail.isKunde || !!detail.canEdit;
}

function statusTag(item, kundenAnzahl) {
  if (item.skript_freigabe) {
    return '<span class="konzept-feedback__tag konzept-feedback__tag--freigegeben">Freigegeben</span>';
  }
  return feedbackKundenTag(kundenAnzahl);
}

function darfLoeschen(detail, eintrag) {
  if (eintrag.altbestand) return false;
  if (!detail.isKunde && detail.canEdit) return true;
  const ich = window.currentUser?.id;
  return !!ich && eintrag.author_id === ich;
}

export function renderFeedbackZelle(detail, item) {
  if (isVideoideeVorschlag(item)) return '<td class="col-kundenfeedback"></td>';
  const eintraege = feedbackEintraegeVon(detail, item);
  const eingabeHtml = feedbackSchreibbar(detail, item)
    ? renderFeedbackEingabe({ itemId: item.id, entwurf: detail._feedbackEntwuerfe?.get(item.id) || '' })
    : '';
  return `<td class="col-kundenfeedback">${renderFeedbackKarte({
    tagHtml: statusTag(item, feedbackKundenAnzahl(eintraege)),
    verlaufHtml: renderFeedbackVerlauf(eintraege, {
      itemId: item.id,
      offen: detail._offenesFeedback?.has(item.id),
      loeschbar: (eintrag) => darfLoeschen(detail, eintrag)
    }),
    eingabeHtml
  })}</td>`;
}
