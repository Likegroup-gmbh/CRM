// videoTableKostenZellen.js
// Kosten je Content-Stück (VK) und Extrakosten der Kooperation als Betragsfelder.
// Gespeichert wird über den generischen Feld-Handler (data-value-type="euro"),
// der Verkaufspreis läuft dort durch die Budget-Prüfung der Produktion.

import { escapeHtml } from '../../core/format.js';

const EURO = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Anzeige im Eingabefeld: "1.250,00", ohne Wert leer. */
export function formatEuroEingabe(wert) {
  if (wert === null || wert === undefined || wert === '') return '';
  const zahl = parseFloat(wert);
  return Number.isFinite(zahl) ? EURO.format(zahl) : '';
}

function lesetext(wert) {
  const text = formatEuroEingabe(wert);
  return text && parseFloat(wert) !== 0 ? `${text} €` : '—';
}

function betragsfeld({ entity, id, field, wert, kooperationId, editierbar, placeholder }) {
  if (!editierbar) return `<div class="video-vk-text">${lesetext(wert)}</div>`;
  return `<div class="euro-eingabe">
      <input type="text" inputmode="decimal" class="grid-input stacked-video-input euro-eingabe__input"
        data-entity="${entity}" data-id="${escapeHtml(id)}" data-field="${field}" data-value-type="euro"
        ${kooperationId ? `data-kooperation-id="${escapeHtml(kooperationId)}"` : ''}
        value="${escapeHtml(formatEuroEingabe(wert))}" placeholder="${placeholder}"/>
      <span class="euro-eingabe__zeichen" aria-hidden="true">€</span>
    </div>`;
}

export function renderKostenInner(ctx, video) {
  return betragsfeld({
    entity: 'video',
    id: video.id,
    field: 'verkaufspreis_netto',
    wert: video.verkaufspreis_netto,
    kooperationId: ctx.koop.id,
    editierbar: ctx.t.isFieldEditableForUser('video', 'verkaufspreis_netto'),
    placeholder: '0,00'
  });
}

/** EK je Content-Stück, nur Anzeige: die Summe der Kooperation pflegt das Formular. */
export function renderEkInner(video) {
  return `<div class="video-vk-text">${lesetext(video.einkaufspreis_netto)}</div>`;
}

export function renderExtraKostenEingabe(ctx) {
  return betragsfeld({
    entity: 'kooperation',
    id: ctx.koop.id,
    field: 'verkaufspreis_zusatzkosten',
    wert: ctx.koop.verkaufspreis_zusatzkosten,
    editierbar: ctx.t.isFieldEditableForUser('kooperation', 'verkaufspreis_zusatzkosten'),
    placeholder: '0,00'
  });
}
