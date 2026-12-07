import { CONTENT_FORMATE, normalisiereContentFormat } from '../../../../modules/kooperation/contentFormatOptions.js';
import { escapeHtml as escAttr } from '../../../format.js';

export function setupVideosFields(form) {}

/** Content-Format als Checkboxen (ADR 0089). content_art bleibt als verstecktes Altfeld erhalten. */
export function contentFormatFeld(itemId, initial = {}) {
  const gewaehlt = normalisiereContentFormat(initial.content_format);
  const alt = !gewaehlt.length && initial.content_art
    ? `<span class="video-content-format-alt" title="Altwert aus Content-Art">Bisher: ${escAttr(initial.content_art)}</span>`
    : '';
  return `<div class="video-field video-field--content-format">
          <label>Content-Format</label>
          <input type="hidden" name="video_content_art_${itemId}" class="video-content-select" value="${escAttr(initial.content_art || '')}">
          <div class="video-content-format-optionen">
            ${CONTENT_FORMATE.map(f => `<label class="video-content-format-option">
              <input type="checkbox" name="video_content_format_${itemId}" class="video-content-format-input" value="${escAttr(f)}"${gewaehlt.includes(f) ? ' checked' : ''}>
              <span>${escAttr(f)}</span>
            </label>`).join('')}
          </div>
          ${alt}
        </div>`;
}

export function buildVideoSelectOptions(options = [], selectedValue = '') {
  const normalizedOptions = Array.from(new Set((options || []).filter(Boolean)));
  if (selectedValue && !normalizedOptions.includes(selectedValue)) {
    normalizedOptions.unshift(selectedValue);
  }

  return ['<option value="">Bitte wählen</option>']
    .concat(normalizedOptions.map(option => `<option value="${option}" ${selectedValue === option ? 'selected' : ''}>${option}</option>`))
    .join('');
}

function numericFieldValue(raw) {
  if (raw == null || raw === '') return '';
  const n = parseFloat(raw);
  return Number.isFinite(n) ? String(n) : '';
}

function inputValue(row, selector) {
  return row?.querySelector(selector)?.value ?? '';
}

/** Kampagnenart, Content-Format, EK und VK der untersten Zeile. Deadlines bleiben außen vor. */
export function carryOverFromLastVideo(list) {
  const last = list?.querySelector('.video-item:last-of-type');
  if (!last) return {};
  return {
    kampagnenart: inputValue(last, '.video-kampagnenart-select'),
    content_art: inputValue(last, '.video-content-select'),
    content_format: [...last.querySelectorAll('.video-content-format-input:checked')].map(i => i.value),
    einkaufspreis_netto: inputValue(last, '.video-ek-input'),
    verkaufspreis_netto: inputValue(last, '.video-vk-input')
  };
}

export function appendCarriedVideoRows(list, count, contentArtOptions, kampagnenartenOpts, onPriceChange) {
  for (let i = 0; i < count; i++) {
    addVideoRow(list, contentArtOptions, carryOverFromLastVideo(list), kampagnenartenOpts, onPriceChange);
  }
  if (count > 0) onPriceChange?.();
}

export function addVideoRow(list, contentArtOptions = [], initial = {}, kampagnenartenOpts = [], onPriceChange = null) {
  const itemId = initial.id || `video-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const videoNum = list.querySelectorAll('.video-item').length + 1;

  const kampagnenartHtml = buildVideoSelectOptions(kampagnenartenOpts, initial.kampagnenart || '');
  const ekValue = numericFieldValue(initial.einkaufspreis_netto);
  const vkValue = numericFieldValue(initial.verkaufspreis_netto);
  const skriptDeadlineValue = initial.skript_deadline || '';
  const contentDeadlineValue = initial.content_deadline || '';

  const html = `
    <div class="video-item" data-video-id="${itemId}">
      <div class="video-item-header">
        <span class="video-item-number">Video ${videoNum}</span>
        <button type="button" class="video-item-remove" title="Entfernen">&times;</button>
      </div>
      <div class="video-item-fields">
        <div class="video-field">
          <label>Kampagnenart</label>
          <select name="video_kampagnenart_${itemId}" class="video-kampagnenart-select" data-initial-value="${initial.kampagnenart || ''}">
            ${kampagnenartHtml}
          </select>
        </div>
        ${contentFormatFeld(itemId, initial)}
        <div class="video-field">
          <label>EK Netto (€)</label>
          <input type="number" name="video_ek_netto_${itemId}" class="video-ek-input" min="0" step="0.01" value="${ekValue}" placeholder="0,00">
        </div>
        <div class="video-field">
          <label>VK Netto (€)</label>
          <input type="number" name="video_vk_netto_${itemId}" class="video-vk-input" min="0" step="0.01" value="${vkValue}" placeholder="0,00">
        </div>
        <div class="video-field">
          <label>Skript Deadline</label>
          <input type="date" name="video_skript_deadline_${itemId}" class="video-skript-deadline-input" value="${skriptDeadlineValue}">
        </div>
        <div class="video-field">
          <label>Content Deadline</label>
          <input type="date" name="video_content_deadline_${itemId}" class="video-content-deadline-input" value="${contentDeadlineValue}">
        </div>
      </div>
    </div>`;
  list.insertAdjacentHTML('beforeend', html);

  const videoEl = list.querySelector(`.video-item[data-video-id="${itemId}"]`);
  if (videoEl && onPriceChange) {
    videoEl.querySelector('.video-ek-input')?.addEventListener('input', onPriceChange);
    videoEl.querySelector('.video-vk-input')?.addEventListener('input', onPriceChange);
  }
}
