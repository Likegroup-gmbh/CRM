// videoTableUploadFeedbackZelle.js
// Spalte "Upload & Feedback" (ADR 0090): aktuelle Fassung des Content-Stücks mit Status, letztem
// Video-Kommentar und Schnell-Kommentar an genau dieser Datei. Hochladen geht über den
// Upload-Drawer (SharePoint-Ordner der Kooperation), der Klick auf den Kommentar öffnet die Datei
// im Videos-Tab. Die alten Feedback-Notizen bleiben in ihren ausgeblendeten Spalten lesbar.

import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { formatTimecode } from './videoTableZeitkommentare.js';

const KUERZEN_AB = 80;

/** Fassung, an der Feedback hängt: aktuelle Datei der jüngsten Feedbackschleife. */
export function aktuelleFassung(video) {
  const asset = video?.currentAsset;
  if (!asset?.id || asset.is_final) return null;
  return { assetId: asset.id, runde: Number(asset.version_number) || 1 };
}

function kommentareDesVideos(t, videoId) {
  return [...(t.zeitkommentare?.[videoId] || [])]
    .filter(c => !c.deleted_at && String(c.text || '').trim())
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
}

/** Kommentare an der aktuellen Fassung; ohne Fassung alle des Stücks. */
export function kommentareZurFassung(liste, fassung) {
  if (!fassung) return liste;
  return liste.filter(c => c.asset_id === fassung.assetId || (!c.asset_id && Number(c.runde) === fassung.runde));
}

export function feedbackStatus(video, fassung, kommentare) {
  if (video?.freigabe) return { key: 'freigegeben', label: 'Freigegeben' };
  if (!fassung) return { key: 'ausstehend', label: 'Noch keine Fassung' };
  const kunde = kommentare.filter(c => c.feedback_typ === 'kunde').length;
  if (kunde) return { key: 'feedback', label: `${kunde} Kunden-Feedback` };
  return { key: 'wartet', label: 'Wartet auf Feedback' };
}

function letzterKommentar(c, video) {
  if (!c) return '';
  const text = String(c.text).trim();
  const kurz = text.length > KUERZEN_AB ? `${text.slice(0, KUERZEN_AB - 1)}…` : text;
  const tc = formatTimecode(c.timecode_sec);
  return `<button type="button" class="upload-feedback__kommentar" data-action="open-zeitkommentar"
      data-video-id="${escapeHtml(video.id)}" data-kooperation-id="${escapeHtml(video.kooperation_id || '')}"
      data-runde="${escapeHtml(c.runde)}" data-asset-id="${escapeHtml(c.asset_id || '')}" title="${escapeHtml(text)}">
      <span class="upload-feedback__autor">${escapeHtml(c.author_name || '')}${tc ? ` · ${tc}` : ''}</span>
      <span class="upload-feedback__text">${escapeHtml(kurz)}</span>
    </button>`;
}

function kannKommentieren() {
  const ps = window.permissionSystem;
  return !!ps && !ps.isInvestor && !window.isGast?.();
}

export function renderUploadFeedbackZelle(ctx, video) {
  const koopId = ctx.koop.id;
  const fassung = aktuelleFassung(video);
  const alle = kommentareDesVideos(ctx.t, video.id);
  const zurFassung = kommentareZurFassung(alle, fassung);
  const status = feedbackStatus(video, fassung, zurFassung);
  const darfHochladen = window.canFeature?.('mediaUpload') ?? false;
  const ids = `data-video-id="${escapeHtml(video.id)}" data-kooperation-id="${escapeHtml(koopId)}"`;

  const kopf = fassung
    ? `<button type="button" class="upload-feedback__fassung" data-action="play-video" ${ids} title="Fassung abspielen">${icon('play-circle')}<span>V${fassung.runde}</span></button>`
    : '';
  const upload = darfHochladen
    ? `<button type="button" class="upload-feedback__upload video-upload-btn" ${ids} title="Neue Fassung hochladen">${icon('upload')}${fassung ? '' : '<span>Upload</span>'}</button>`
    : '';
  const eingabe = fassung && kannKommentieren()
    ? `<input type="text" class="upload-feedback__eingabe" data-action="feedback-schnell" ${ids}
        data-asset-id="${escapeHtml(fassung.assetId)}" data-runde="${fassung.runde}"
        placeholder="Feedback zu V${fassung.runde} …" aria-label="Feedback zu V${fassung.runde}" autocomplete="off">`
    : '';

  return `<div class="upload-feedback" data-status="${status.key}">
      <div class="upload-feedback__kopf">${kopf}<span class="upload-feedback__status">${escapeHtml(status.label)}</span>${upload}</div>
      ${letzterKommentar(zurFassung[zurFassung.length - 1], video)}
      ${eingabe}
    </div>`;
}

/** Nach dem Nachladen der Assets und Kommentare die gerenderten Zellen auffrischen. */
export function patchUploadFeedbackZellen(container, t) {
  if (!container) return;
  container.querySelectorAll('td[data-col-id="col-upload-feedback"] .video-field-wrapper[data-video-id]').forEach((el) => {
    if (el.contains(document.activeElement)) return;
    const koopId = el.closest('tr[data-kooperation-id]')?.dataset.kooperationId;
    const koop = t.kooperationen.find(k => k.id === koopId);
    const video = (t.videos?.[koopId] || []).find(v => v.id === el.dataset.videoId);
    if (koop && video) el.innerHTML = renderUploadFeedbackZelle({ t, koop }, video);
  });
}
