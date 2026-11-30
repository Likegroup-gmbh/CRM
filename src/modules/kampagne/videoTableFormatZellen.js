// videoTableFormatZellen.js
// Content-Format (Mehrfachauswahl je Content-Stück, ADR 0089) und Anzahl gebuchter Videos
// (Stepper an der Kooperation) in der Kooperationstabelle.

import { escapeHtml } from '../../core/format.js';
import { normalisiereContentFormat } from '../kooperation/contentFormatOptions.js';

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
  const formate = normalisiereContentFormat(video.content_format);
  const alt = altesFormat(video);
  const editierbar = ctx.t.isFieldEditableForUser('video', 'content_format');

  const chips = formate.map(f => `<span class="tag tag--content-format">${escapeHtml(f)}</span>`);
  if (alt) {
    chips.push(`<span class="tag tag--content-format is-alt" title="Altwert aus „Content/Art“ – neue Formate stehen zur Auswahl">${escapeHtml(alt)}</span>`);
  }
  const inhalt = chips.length ? chips.join('') : '<span class="content-format-leer">Format wählen</span>';

  if (!editierbar) {
    return `<div class="content-format-zelle">${chips.length ? chips.join('') : '<span class="stacked-video-empty">–</span>'}</div>`;
  }
  return `<button type="button" class="content-format-zelle content-format-zelle--edit" data-action="content-format"
      data-video-id="${escapeHtml(video.id)}" aria-haspopup="dialog" title="Content-Format wählen">${inhalt}</button>`;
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
