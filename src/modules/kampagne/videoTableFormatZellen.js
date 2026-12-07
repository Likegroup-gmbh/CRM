// videoTableFormatZellen.js
// Content-Format (Mehrfachauswahl je Content-Stück, ADR 0089) und Anzahl gebuchter Videos
// (Stepper an der Kooperation) in der Kooperationstabelle.

import { escapeHtml } from '../../core/format.js';
import { renderTableSelect } from '../../core/components/TableSelect.js';
import { CONTENT_FORMATE, normalisiereContentFormat } from '../kooperation/contentFormatOptions.js';

/** Feldname im 'table-select-change'-Event (videoTableFormatAktionen.js). */
export const CONTENT_FORMAT_FIELD = 'content_format';

export function kannAnzahlAendern() {
  const ps = window.permissionSystem;
  return !!ps && (ps.canEditField?.('kooperation', 'videoanzahl') ?? false) && !ps.isInvestor;
}

/** Altwert aus content_art, solange kein Content-Format gesetzt ist. */
export function altesFormat(video) {
  if (normalisiereContentFormat(video?.content_format).length) return '';
  return String(video?.content_art || '').trim();
}

export function renderContentFormatInner(ctx, video) {
  const alt = altesFormat(video);
  const editierbar = ctx.t.isFieldEditableForUser('video', 'content_format');
  return renderTableSelect({
    field: CONTENT_FORMAT_FIELD,
    itemId: video.id,
    value: normalisiereContentFormat(video.content_format),
    options: CONTENT_FORMATE.map(f => ({ value: f, label: f })),
    multiple: true,
    placeholder: alt ? `${alt} (alt)` : (editierbar ? 'Format wählen' : '–'),
    hinweis: alt ? `Bisher „${alt}“ (alte Content-Art). Ab jetzt gelten diese Formate:` : '',
    disabled: !editierbar
  });
}

export function renderAnzahlStepper(ctx) {
  const koop = ctx.koop;
  const gebucht = Number(koop.videoanzahl) || 0;
  const angelegt = ctx.allVideosCount ?? (ctx.videos || []).length;
  const hinweis = angelegt !== gebucht ? ` title="${angelegt} Content-Stücke angelegt"` : '';
  if (!kannAnzahlAendern()) {
    return `<div class="anzahl-stepper anzahl-stepper--lesen"${hinweis}><span class="anzahl-stepper__wert">${gebucht}</span></div>`;
  }
  const id = escapeHtml(koop.id);
  return `<div class="anzahl-stepper"${hinweis}>
      <button type="button" class="anzahl-stepper__btn" data-action="anzahl-minus" data-kooperation-id="${id}"
        aria-label="Ein Video weniger"${gebucht <= 1 ? ' disabled' : ''}>−</button>
      <span class="anzahl-stepper__wert">${gebucht}</span>
      <button type="button" class="anzahl-stepper__btn" data-action="anzahl-plus" data-kooperation-id="${id}"
        aria-label="Ein Video mehr">+</button>
    </div>`;
}
