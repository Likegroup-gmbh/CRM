// videoTableFeedbackAktion.js
// Schnell-Kommentar der Spalte "Upload & Feedback": Enter oder Verlassen des Feldes speichert einen
// Video-Kommentar an der aktuellen Fassung (kooperation_video_zeitkommentar mit asset_id), ohne Zeitstempel.

import { saveZeitkommentar } from '../video-browser/videoBrowserAdapterWrite.js';
import { applyZeitkommentarChange } from './videoTableZeitkommentare.js';
import { renderUploadFeedbackZelle } from './videoTableUploadFeedbackZelle.js';
import { findeVideo } from './videoTableStorePatch.js';

function uebernimm(t, videoId, row) {
  const liste = applyZeitkommentarChange(t.zeitkommentare?.[videoId], row);
  if (t.store?.updateZeitkommentare) t.store.updateZeitkommentare(videoId, liste);
  else if (t.zeitkommentare) t.zeitkommentare[videoId] = liste;
}

function zelleNeu(t, input) {
  const wrapper = input.closest('.video-field-wrapper');
  const treffer = findeVideo(t, input.dataset.videoId);
  const koop = t.kooperationen.find(k => k.id === input.dataset.kooperationId);
  if (wrapper && treffer && koop) wrapper.innerHTML = renderUploadFeedbackZelle({ t, koop }, treffer.video);
  t._rowHeightSync?.schedule();
}

async function sende(t, input) {
  const text = input.value.trim();
  if (!text || input.disabled) return;
  input.disabled = true;
  try {
    const row = await saveZeitkommentar({
      videoId: input.dataset.videoId,
      runde: Number(input.dataset.runde) || 1,
      assetId: input.dataset.assetId || null,
      assetType: 'video',
      text,
      isKunde: !!window.permissionSystem?.isKunde
    });
    uebernimm(t, input.dataset.videoId, row);
    zelleNeu(t, input);
  } catch (error) {
    console.error('Feedback nicht gespeichert:', error);
    window.toastSystem?.show(error.message || 'Feedback konnte nicht gespeichert werden', 'error');
    input.disabled = false;
  }
}

/** @returns {boolean} ob die Taste zum Schnell-Kommentar gehörte */
export function feedbackTaste(t, e) {
  if (e.target.dataset?.action !== 'feedback-schnell' || e.key !== 'Enter' || e.isComposing) return false;
  e.preventDefault();
  void sende(t, e.target);
  return true;
}

/** Ohne Enter ginge der Text beim nächsten Neuaufbau der Zelle verloren. */
export function feedbackVerlassen(t, e) {
  if (e.target.dataset?.action !== 'feedback-schnell') return false;
  void sende(t, e.target);
  return true;
}
