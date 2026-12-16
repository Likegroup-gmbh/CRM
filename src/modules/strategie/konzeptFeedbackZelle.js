// konzeptFeedbackZelle.js
// Spalte „Kundenfeedback“ (Entwurf O4): Kopf mit Status-Tag, Verlauf, Eingabezeile.
// Verlauf = strategie_item_feedback; die alte Einzel-Anmerkung (kunde_anmerkung)
// steht als erster Eintrag davor, damit nichts verschwindet.

import { escapeAttr } from '../../core/VideoUploadUtils.js';
import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { isVideoideeVorschlag } from './videoideeVorschlag.js';

const SICHTBAR_ZUGEKLAPPT = 3;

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

function zeitText(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function statusTag(item, kundenAnzahl) {
  if (item.skript_freigabe) {
    return '<span class="konzept-feedback__tag konzept-feedback__tag--freigegeben">Freigegeben</span>';
  }
  if (kundenAnzahl > 0) {
    return `<span class="konzept-feedback__tag konzept-feedback__tag--offen">${kundenAnzahl} Kunden-Feedback</span>`;
  }
  return '';
}

function darfLoeschen(detail, eintrag) {
  if (eintrag.altbestand) return false;
  if (!detail.isKunde && detail.canEdit) return true;
  const ich = window.currentUser?.id;
  return !!ich && eintrag.author_id === ich;
}

function renderEintrag(detail, eintrag) {
  const loeschen = darfLoeschen(detail, eintrag)
    ? `<button type="button" class="konzept-feedback__loeschen" data-feedback-id="${escapeAttr(eintrag.id)}"
        title="Feedback löschen" aria-label="Feedback löschen">${icon('x-mark')}</button>`
    : '';
  return `<div class="konzept-feedback__eintrag${eintrag.ist_kunde ? ' is-kunde' : ''}">
    <div class="konzept-feedback__autor">
      <span class="konzept-feedback__name">${escapeHtml(eintrag.author_name || 'Unbekannt')}</span>
      <span class="konzept-feedback__zeit">${escapeHtml(zeitText(eintrag.created_at))}</span>
      ${loeschen}
    </div>
    <div class="konzept-feedback__text">${escapeHtml(eintrag.text)}</div>
  </div>`;
}

function renderVerlauf(detail, item, eintraege) {
  if (!eintraege.length) return '<div class="konzept-feedback__leer">Noch kein Feedback</div>';
  const offen = detail._offenesFeedback?.has(item.id);
  const versteckt = offen ? 0 : Math.max(0, eintraege.length - SICHTBAR_ZUGEKLAPPT);
  const mehr = versteckt
    ? `<button type="button" class="konzept-feedback__mehr" data-item-id="${escapeAttr(item.id)}">+${versteckt} ${versteckt === 1 ? 'früheres' : 'frühere'} anzeigen</button>`
    : '';
  return `${mehr}${eintraege.slice(versteckt).map((eintrag) => renderEintrag(detail, eintrag)).join('')}`;
}

export function renderFeedbackZelle(detail, item) {
  if (isVideoideeVorschlag(item)) return '<td class="col-kundenfeedback"></td>';
  const eintraege = feedbackEintraegeVon(detail, item);
  const kundenAnzahl = eintraege.filter((eintrag) => eintrag.ist_kunde).length;
  const eingabe = feedbackSchreibbar(detail, item)
    ? `<div class="konzept-feedback__eingabe">
        <input type="text" class="konzept-feedback-input" data-item-id="${escapeAttr(item.id)}"
          placeholder="Feedback schreiben …" aria-label="Feedback schreiben" maxlength="4000"
          value="${escapeAttr(detail._feedbackEntwuerfe?.get(item.id) || '')}">
      </div>`
    : '';
  return `<td class="col-kundenfeedback">
    <div class="konzept-feedback">
      <div class="konzept-feedback__kopf"><span>Feedback</span>${statusTag(item, kundenAnzahl)}</div>
      <div class="konzept-feedback__verlauf">${renderVerlauf(detail, item, eintraege)}</div>
      ${eingabe}
    </div>
  </td>`;
}
