// formVideoStepperDaten.js
// Liest die Video-Zeilen des Kooperationsformulars (Stepper) aus: je Content-Stück
// Kampagnenart, Content-Format, Altfeld Content-Art, EK, VK und Deadlines.

import { normalisiereContentFormat } from '../../../modules/kooperation/contentFormatOptions.js';

function zahl(raw) {
  return raw !== null && raw !== undefined && raw !== '' ? parseFloat(raw) : 0;
}

export function sammleStepperVideos(kooperationId, form) {
  const list = form?.querySelector('.videos-list');
  if (!list) return [];

  return Array.from(list.querySelectorAll('.video-item')).map((el, idx) => {
    const rawId = el.getAttribute('data-video-id');
    const id = rawId && !String(rawId).startsWith('video-') ? rawId : null;
    const key = rawId || '';
    const wert = (name) => form.querySelector(`[name="${name}_${key}"]`)?.value;
    const formate = [...form.querySelectorAll(`input[name="video_content_format_${key}"]:checked`)].map(i => i.value);
    return {
      id,
      kooperation_id: kooperationId,
      content_art: wert('video_content_art') || null,
      content_format: normalisiereContentFormat(formate),
      kampagnenart: wert('video_kampagnenart') || null,
      einkaufspreis_netto: zahl(wert('video_ek_netto')),
      verkaufspreis_netto: zahl(wert('video_vk_netto')),
      skript_deadline: wert('video_skript_deadline') || null,
      content_deadline: wert('video_content_deadline') || null,
      position: idx + 1
    };
  });
}

/** Gleiche Formate unabhängig von Reihenfolge und Doppelten? */
export function gleicheFormate(a, b) {
  return normalisiereContentFormat(a).join('|') === normalisiereContentFormat(b).join('|');
}
